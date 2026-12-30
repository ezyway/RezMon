/*
 * The processes that use the most CPU and memory.
 *
 * The numbers come straight from /proc, which means the CPU usage is the
 * one of the moment rather than the average since the process started, the
 * way ps reports it.
 */
import GLib from 'gi://GLib';

import { listDirectory } from '../utils/dirs.js';
import { readFile, readFileLines } from '../utils/file.js';

const RESULT_COUNT = 3;

// The unit the kernel counts the CPU time in.
const USER_HZ = 100;

// The fields of a /proc/<pid>/stat line that are used. The name of the
// process is in brackets and may hold spaces and brackets of its own, so
// the fields behind it are counted from the last bracket instead.
const FIELD_UTIME = 14;
const FIELD_STIME = 15;
const FIELD_STARTTIME = 22;
const FIELD_RSS = 24;

/**
 * Read the fields of a /proc/<pid>/stat line that are of interest.
 *
 * @param {string} line - the contents of the file
 * @returns {object|null} the fields, or null when the line cannot be read
 */
export function parseStatLine(line) {
    const open = line.indexOf('(');
    const close = line.lastIndexOf(')');

    if (open < 0 || close < open)
        return null;

    // The first field behind the bracket is the state, which is the third
    // field of the line.
    const fields = line.slice(close + 2).trim().split(/\s+/);

    const utime = parseInt(fields[FIELD_UTIME - 3], 10);
    const stime = parseInt(fields[FIELD_STIME - 3], 10);
    const starttime = parseInt(fields[FIELD_STARTTIME - 3], 10);
    const rss = parseInt(fields[FIELD_RSS - 3], 10);

    if (!Number.isFinite(utime) || !Number.isFinite(stime) || !Number.isFinite(rss))
        return null;

    return {
        name: line.slice(open + 1, close),
        utime,
        stime,
        starttime: Number.isFinite(starttime) ? starttime : 0,
        rss,
    };
}

/**
 * The size of a memory page, in bytes.
 *
 * The resident size in /proc/<pid>/stat is counted in pages, so the page
 * size is needed to turn it into bytes. It is read from this process, where
 * the same number is also available in kilobytes.
 *
 * @param {Gio.Cancellable|null} cancellable - cancels the pending reads
 * @returns {Promise<number>} the page size in bytes
 */
async function getPageSize(cancellable) {
    const [stat, status] = await Promise.all([
        readFile('/proc/self/stat', cancellable),
        readFile('/proc/self/status', cancellable),
    ]);

    const rss = stat ? parseStatLine(stat)?.rss : null;
    const match = status ? /VmRSS:\s+(\d+)\s+kB/.exec(status) : null;

    if (!rss || !match)
        return 4096;

    const kilobytes = parseInt(match[1], 10);
    if (!Number.isFinite(kilobytes) || kilobytes <= 0)
        return 4096;

    return Math.round((kilobytes * 1024) / rss);
}

/**
 * The amount of memory the machine has, in bytes.
 *
 * @param {Gio.Cancellable|null} cancellable - cancels the pending read
 * @returns {Promise<number>} the memory in bytes
 */
async function getTotalMemory(cancellable) {
    const lines = await readFileLines('/proc/meminfo', cancellable);

    for (const line of lines) {
        if (!line.startsWith('MemTotal:'))
            continue;

        const kilobytes = parseInt(line.split(/\s+/)[1], 10);
        return Number.isFinite(kilobytes) ? kilobytes * 1024 : 0;
    }

    return 0;
}

/**
 * The processes that use the most CPU and memory.
 *
 * The CPU usage is the share of one core that the process had in the time
 * since the last call. The first call has nothing to compare against yet,
 * so it reports the average since the process started instead.
 *
 * @param {object} state - previous sample counters, used for the CPU delta
 * @param {object} [options] - what to read
 * @param {Gio.Cancellable|null} [options.cancellable] - cancels the reads
 * @returns {Promise<{topCpu: Array, topMem: Array}>}
 */
export async function getTopProcesses(state, { cancellable = null } = {}) {
    const previous = state.process_ticks ?? new Map();
    const now = GLib.get_monotonic_time() / 1000000;
    const elapsed = state.process_time ? now - state.process_time : 0;

    const [pageSize, totalMemory, uptimeLines] = await Promise.all([
        getPageSize(cancellable),
        getTotalMemory(cancellable),
        readFileLines('/proc/uptime', cancellable),
    ]);

    const uptime = parseFloat(uptimeLines[0]) || 0;

    const ticks = new Map();
    const processes = [];

    for (const entry of listDirectory('/proc')) {
        if (!/^\d+$/.test(entry))
            continue;

        const line = await readFile(`/proc/${entry}/stat`, cancellable);
        if (!line)
            continue;

        const stat = parseStatLine(line);
        if (!stat)
            continue;

        const total = stat.utime + stat.stime;
        ticks.set(entry, total);

        let cpu = 0;
        const before = previous.get(entry);

        if (before !== undefined && elapsed > 0) {
            const delta = total - before;
            if (delta > 0)
                cpu = (delta / (elapsed * USER_HZ)) * 100;
        } else if (uptime > 0) {
            // Nothing to compare against yet, so the average since the
            // process started is used.
            const running = uptime - stat.starttime / USER_HZ;
            if (running > 0)
                cpu = (total / (running * USER_HZ)) * 100;
        }

        processes.push({
            pid: entry,
            name: stat.name,
            cpu: Math.min(cpu, 100 * 64),
            mem: totalMemory > 0 ? (stat.rss * pageSize * 100) / totalMemory : 0,
        });
    }

    state.process_ticks = ticks;
    state.process_time = now;

    const topCpu = [...processes]
        .sort((a, b) => b.cpu - a.cpu)
        .slice(0, RESULT_COUNT)
        .map(process => ({ pid: process.pid, name: process.name, cpu: process.cpu }));

    const topMem = [...processes]
        .sort((a, b) => b.mem - a.mem)
        .slice(0, RESULT_COUNT)
        .map(process => ({ pid: process.pid, name: process.name, mem: process.mem }));

    return { topCpu, topMem };
}
