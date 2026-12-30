/*
 * CPU metrics: overall usage, average core clock and package temperature.
 */
import GLib from 'gi://GLib';

import { listDirectory } from '../utils/dirs.js';
import { readFile, readFileLines } from '../utils/file.js';

const THERMAL_BASE = '/sys/class/thermal';
const HWMON_BASE = '/sys/class/hwmon';

const PREFERRED_THERMAL_TYPES = [
    'x86_pkg_temp',
    'coretemp',
    'k10temp',
    'cpu_thermal',
    'cpu-thermal',
    'soc_thermal',
];

let cachedThermalPath;

/**
 * Find the sysfs file that holds the CPU package temperature.
 *
 * @param {Gio.Cancellable|null} cancellable - cancels the pending reads
 * @returns {Promise<string|null>} the path of the temperature file
 */
async function findThermalPath(cancellable) {
    const zones = listDirectory(THERMAL_BASE)
        .filter(name => name.startsWith('thermal_zone'))
        .sort((a, b) => {
            const first = parseInt(a.replace('thermal_zone', ''), 10) || 0;
            const second = parseInt(b.replace('thermal_zone', ''), 10) || 0;
            return first - second;
        });

    for (const preferred of PREFERRED_THERMAL_TYPES) {
        for (const zone of zones) {
            const type = await readFile(`${THERMAL_BASE}/${zone}/type`, cancellable);
            if (!type || type.trim().toLowerCase() !== preferred)
                continue;

            const path = `${THERMAL_BASE}/${zone}/temp`;
            if (GLib.file_test(path, GLib.FileTest.EXISTS))
                return path;
        }
    }

    for (const zone of zones) {
        const path = `${THERMAL_BASE}/${zone}/temp`;
        if (GLib.file_test(path, GLib.FileTest.EXISTS))
            return path;
    }

    const hwmon = listDirectory(HWMON_BASE).filter(name => name.startsWith('hwmon'));

    for (const name of hwmon) {
        const device = await readFile(`${HWMON_BASE}/${name}/name`, cancellable);
        if (!device)
            continue;

        const deviceName = device.trim().toLowerCase();
        if (!['coretemp', 'k10temp', 'cpu'].some(part => deviceName.includes(part)))
            continue;

        for (let input = 1; input <= 5; input++) {
            const path = `${HWMON_BASE}/${name}/temp${input}_input`;
            if (GLib.file_test(path, GLib.FileTest.EXISTS))
                return path;
        }
    }

    const fallback = `${THERMAL_BASE}/thermal_zone0/temp`;
    if (GLib.file_test(fallback, GLib.FileTest.EXISTS))
        return fallback;

    return null;
}

/**
 * Get the path of the CPU temperature file, caching the lookup.
 *
 * @param {Gio.Cancellable|null} cancellable - cancels the pending reads
 * @returns {Promise<string|null>} the path of the temperature file
 */
async function getThermalPath(cancellable) {
    if (cachedThermalPath === undefined)
        cachedThermalPath = await findThermalPath(cancellable);

    return cachedThermalPath;
}

/**
 * Read the current CPU clock in GHz.
 *
 * @param {Gio.Cancellable|null} cancellable - cancels the pending reads
 * @returns {Promise<number|null>} the clock speed in GHz
 */
async function getCPUClock(cancellable) {
    const frequencyPaths = [
        '/sys/devices/system/cpu/cpu0/cpufreq/scaling_cur_freq',
        '/sys/devices/system/cpu/cpufreq/policy0/scaling_cur_freq',
    ];

    for (const path of frequencyPaths) {
        if (!GLib.file_test(path, GLib.FileTest.EXISTS))
            continue;

        const text = await readFile(path, cancellable);
        if (!text || text.trim() === '')
            continue;

        const khz = parseInt(text.trim(), 10);
        if (Number.isFinite(khz) && khz > 0)
            return khz / 1000000;
    }

    const lines = await readFileLines('/proc/cpuinfo', cancellable);
    let totalMhz = 0;
    let count = 0;

    for (const line of lines) {
        const fields = line.trim().split(/\s+/);
        if (fields[0] !== 'cpu' || fields[1] !== 'MHz' || fields.length < 4)
            continue;

        const value = parseFloat(fields[3]);
        if (Number.isFinite(value)) {
            totalMhz += value;
            count++;
        }
    }

    if (count === 0)
        return null;

    return (totalMhz / count) / 1000;
}

/**
 * Read the CPU metrics.
 *
 * @param {object} state - previous sample counters, used for the usage delta
 * @param {object} [options] - what to read and how
 * @param {boolean} [options.usage] - read the usage percentage
 * @param {boolean} [options.clock] - read the clock speed
 * @param {boolean} [options.temp] - read the temperature
 * @param {boolean} [options.force] - read everything, ignore the flags
 * @param {Gio.Cancellable|null} [options.cancellable] - cancels the reads
 * @returns {Promise<{usage: number|null, clock: number|null, temp: number|null}>}
 */
export async function updateCPU(state, {
    usage = true,
    clock = true,
    temp = true,
    force = false,
    cancellable = null,
} = {}) {
    let cpuUsage = null;
    let cpuClock = null;
    let cpuTemp = null;

    if (force || usage) {
        const lines = await readFileLines('/proc/stat', cancellable);

        for (const line of lines) {
            const fields = line.trim().split(/\s+/);
            if (fields[0] !== 'cpu')
                continue;

            const numbers = fields.slice(1).map(Number);
            const total = numbers.reduce((sum, value) => sum + value, 0);
            const idle = numbers[3] + (numbers[4] || 0);
            const used = total - idle;

            const totalDelta = total - state.prev_total;
            const usedDelta = used - state.prev_used;

            if (totalDelta > 0) {
                const percentage = (usedDelta / totalDelta) * 100;
                if (Number.isFinite(percentage))
                    cpuUsage = Math.max(0, Math.min(100, percentage));
            }

            state.prev_total = total;
            state.prev_used = used;
            break;
        }
    }

    if (force || clock)
        cpuClock = await getCPUClock(cancellable);

    if (force || temp) {
        const path = await getThermalPath(cancellable);

        if (path) {
            const text = await readFile(path, cancellable);

            if (text && text.trim() !== '') {
                const raw = parseInt(text.trim(), 10);
                if (Number.isFinite(raw))
                    cpuTemp = raw / 1000;
            }
        }
    }

    return { usage: cpuUsage, clock: cpuClock, temp: cpuTemp };
}
