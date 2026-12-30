/*
 * Swap metrics, read from /proc/meminfo.
 */
import { readFileLines } from '../utils/file.js';

/**
 * Read the swap metrics.
 *
 * @param {object} state - previous sample counters, unused by this provider
 * @param {object} [options] - what to read
 * @param {boolean} [options.enabled] - whether the swap metric is shown
 * @param {boolean} [options.force] - read even when the metric is hidden
 * @param {Gio.Cancellable|null} [options.cancellable] - cancels the read
 * @returns {Promise<object|null>} the swap sample, or null when hidden
 */
export async function updateSWAP(state, {
    enabled = true,
    force = false,
    cancellable = null,
} = {}) {
    if (!force && !enabled)
        return null;

    const lines = await readFileLines('/proc/meminfo', cancellable);

    let totalKb = 0;
    let freeKb = 0;
    let foundTotal = false;
    let foundFree = false;

    for (const line of lines) {
        if (line.startsWith('SwapTotal:')) {
            totalKb = parseInt(line.split(/\s+/)[1], 10) || 0;
            foundTotal = true;
        } else if (line.startsWith('SwapFree:')) {
            freeKb = parseInt(line.split(/\s+/)[1], 10) || 0;
            foundFree = true;
        }

        if (foundTotal && foundFree)
            break;
    }

    if (totalKb <= 0) {
        return {
            hasSwap: false,
            used: 0,
            free: 0,
            percent: 0,
            freePercent: 0,
            total: 0,
        };
    }

    const usedKb = Math.max(0, totalKb - freeKb);
    const usedPercent = (usedKb / totalKb) * 100;

    return {
        hasSwap: true,
        used: usedKb / (1024 * 1024),
        free: freeKb / (1024 * 1024),
        percent: usedPercent,
        freePercent: 100 - usedPercent,
        total: totalKb / (1024 * 1024),
    };
}
