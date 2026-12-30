/*
 * Memory metrics, read from /proc/meminfo.
 */
import { readFileLines } from '../utils/file.js';

/**
 * Read the memory metrics.
 *
 * "Free" is the kernel's MemAvailable, which is the amount of memory that
 * can be handed out to new processes without swapping.
 *
 * @param {object} state - previous sample counters, unused by this provider
 * @param {object} [options] - what to read
 * @param {Gio.Cancellable|null} [options.cancellable] - cancels the read
 * @returns {Promise<object|null>} the memory sample, or null when unreadable
 */
export async function updateRAM(state, { cancellable = null } = {}) {
    const lines = await readFileLines('/proc/meminfo', cancellable);

    let total = null;
    let available = null;

    for (const line of lines) {
        const [key, value] = line.split(':');

        if (key === 'MemTotal')
            total = parseInt(value.trim(), 10);
        else if (key === 'MemAvailable')
            available = parseInt(value.trim(), 10);

        if (total !== null && available !== null)
            break;
    }

    if (total === null || available === null || total <= 0)
        return null;

    const used = Math.max(0, total - available);
    const usedPercent = (used / total) * 100;

    return {
        used: used / (1024 * 1024),
        free: available / (1024 * 1024),
        percent: usedPercent,
        freePercent: 100 - usedPercent,
    };
}
