/*
 * Unit and number formatting shared by the panel and the dashboard.
 *
 * Everything in this module is a pure function: no GI imports, no widgets.
 * That keeps it usable from the shell process, from prefs.js and from tests.
 */

const MEMORY_UNITS = ['B', 'K', 'M', 'G', 'T'];

function scale(value, units) {
    let index = 0;
    let scaled = value;

    while (scaled > 999 && index < units.length - 1) {
        scaled /= 1024;
        index++;
    }

    return { value: scaled, unit: units[index] };
}

/**
 * Format a transfer rate in bytes per second.
 *
 * @param {number} bytesPerSecond - rate in bytes per second
 * @param {object} [options] - formatting options
 * @param {boolean} [options.compact] - use short units without a space
 * @returns {{value: string, unit: string}} the numeric part and its unit
 */
export function formatRate(bytesPerSecond, { compact = false } = {}) {
    if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0)
        return compact ? { value: '0', unit: 'B' } : { value: '0', unit: 'B/s' };

    const units = compact ? MEMORY_UNITS : ['B/s', 'KB/s', 'MB/s', 'GB/s'];
    const scaled = scale(bytesPerSecond, units);

    // Values below ten keep a decimal so that a slow transfer does not read
    // as a round number it is not.
    const text = scaled.value < 10 && scaled.unit !== units[0]
        ? scaled.value.toFixed(1).replace(/\.0$/, '')
        : scaled.value.toFixed(0);

    return { value: text, unit: scaled.unit };
}

/**
 * Format a rate as a single string, for example "1.5 MB/s".
 *
 * @param {number} bytesPerSecond - rate in bytes per second
 * @param {object} [options] - formatting options
 * @param {boolean} [options.compact] - use short units without a space
 * @returns {string}
 */
export function formatRateText(bytesPerSecond, options = {}) {
    const rate = formatRate(bytesPerSecond, options);
    return options.compact ? `${rate.value}${rate.unit}` : `${rate.value} ${rate.unit}`;
}

/**
 * Format a memory amount in gibibytes.
 *
 * @param {number} gib - amount in GiB
 * @param {object} [options] - formatting options
 * @param {boolean} [options.compact] - drop trailing zeros
 * @returns {string}
 */
export function formatMemory(gib, { compact = false } = {}) {
    if (!Number.isFinite(gib))
        return '0G';

    if (!compact)
        return `${gib.toFixed(1)}G`;

    if (gib >= 100)
        return `${Math.round(gib)}G`;

    return `${gib.toFixed(1).replace(/\.0$/, '')}G`;
}

/**
 * Format a storage amount, switching to terabytes past 1024 GiB.
 *
 * @param {number} gib - amount in GiB
 * @param {object} [options] - formatting options
 * @param {boolean} [options.compact] - drop trailing zeros
 * @returns {string}
 */
export function formatDiskSpace(gib, { compact = false } = {}) {
    if (!Number.isFinite(gib))
        return '0G';

    if (gib >= 1024) {
        const tb = gib / 1024;
        return compact ? `${tb.toFixed(1).replace(/\.0$/, '')}T` : `${tb.toFixed(1)}T`;
    }

    return formatMemory(gib, { compact });
}

/**
 * Convert a Celsius reading into the unit the user picked.
 *
 * @param {number} celsius - temperature in degrees Celsius
 * @param {string} unit - "celsius" or "fahrenheit"
 * @returns {number} the temperature in the requested unit
 */
export function convertTemperature(celsius, unit) {
    if (unit === 'fahrenheit')
        return (celsius * 9 / 5) + 32;

    return celsius;
}

/**
 * The unit symbol that matches a temperature unit.
 *
 * @param {string} unit - "celsius" or "fahrenheit"
 * @returns {string}
 */
export function temperatureUnit(unit) {
    return unit === 'fahrenheit' ? '℉' : '℃';
}

/**
 * Clamp a percentage into the 0..100 range.
 *
 * @param {number} value - raw percentage
 * @returns {number}
 */
export function clampPercent(value) {
    if (!Number.isFinite(value))
        return 0;

    return Math.max(0, Math.min(100, value));
}

/**
 * Format a length of time in seconds as hours and minutes.
 *
 * @param {number} seconds - the length of time
 * @returns {string} the time, or an empty string when there is nothing to show
 */
export function formatDuration(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0)
        return '';

    const totalMinutes = Math.round(seconds / 60);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    if (hours === 0)
        return `${minutes}m`;

    if (minutes === 0)
        return `${hours}h`;

    return `${hours}h ${minutes}m`;
}
