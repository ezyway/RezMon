/*
 * Text formatting for the top panel.
 *
 * Every function here is pure: it takes the latest sample and the current
 * user options and returns a string. Nothing in this module touches widgets,
 * so the panel rendering stays separate from the number formatting.
 */
import GLib from 'gi://GLib';

import {
    clampPercent,
    convertTemperature,
    formatDiskSpace,
    formatDuration,
    formatMemory,
    formatRate,
    temperatureUnit,
} from '../utils/format.js';

export const METRICS = ['cpu', 'gpu', 'ram', 'swap', 'disk', 'net', 'battery'];

const METRIC_NAMES = {
    cpu: 'CPU',
    gpu: 'GPU',
    ram: 'RAM',
    swap: 'SWAP',
    disk: 'DISK',
    net: 'NET',
    battery: 'BAT',
};

const WARNING_COLOR = '#f1c40f';
const CRITICAL_COLOR = '#ff5555';

/**
 * Read every setting the panel needs into a single plain object.
 *
 * Reading them in one place keeps the formatting functions free of GSettings
 * and makes the options easy to inspect and to test.
 *
 * @param {Gio.Settings} settings - the extension settings
 * @returns {object} the options used by the formatters
 */
export function readOptions(settings) {
    return {
        brackets: {
            open: GLib.markup_escape_text(settings.get_string('b-open') || '', -1),
            close: GLib.markup_escape_text(settings.get_string('b-close') || '', -1),
        },
        delimiter: GLib.markup_escape_text(settings.get_string('delimiter') || '', -1),
        spacing: settings.get_string('spacing') || 'normal',
        compact: settings.get_boolean('compact-values'),
        labelStyle: settings.get_string('label-style') || 'text',
        tempUnit: settings.get_string('temp-unit') || 'celsius',
        gpuDevice: settings.get_string('gpu-device') || 'auto',
        netInterface: settings.get_string('net-interface') || 'auto',
        thresholds: {
            warn: settings.get_int('warn-threshold') || 70,
            crit: settings.get_int('crit-threshold') || 90,
            tempWarn: settings.get_int('temp-warn-threshold') || 75,
            tempCrit: settings.get_int('temp-crit-threshold') || 85,
        },
        visible: {
            cpu: settings.get_boolean('show-cpu'),
            gpu: settings.get_boolean('show-gpu'),
            ram: settings.get_boolean('show-ram'),
            swap: settings.get_boolean('show-swap'),
            disk: settings.get_boolean('show-disk'),
            net: settings.get_boolean('show-net'),
            battery: settings.get_boolean('show-battery'),
        },
        cpu: {
            usage: settings.get_boolean('cpu-usage'),
            clock: settings.get_boolean('cpu-clock'),
            temp: settings.get_boolean('cpu-temp'),
        },
        gpu: {
            usage: settings.get_boolean('gpu-usage'),
            clock: settings.get_boolean('gpu-clock'),
            temp: settings.get_boolean('gpu-temp'),
            vramUsed: settings.get_boolean('gpu-vram-used'),
            vramFree: settings.get_boolean('gpu-vram-free'),
            vramPercent: settings.get_boolean('gpu-vram-percent'),
        },
        ram: {
            used: settings.get_boolean('ram-used'),
            free: settings.get_boolean('ram-free'),
            percent: settings.get_boolean('ram-percent'),
            freePercent: settings.get_boolean('ram-free-percent'),
        },
        swap: {
            used: settings.get_boolean('swap-used'),
            free: settings.get_boolean('swap-free'),
            percent: settings.get_boolean('swap-percent'),
            freePercent: settings.get_boolean('swap-free-percent'),
        },
        disk: {
            read: settings.get_boolean('disk-read'),
            write: settings.get_boolean('disk-write'),
            spaceUsed: settings.get_boolean('disk-space-used'),
            spaceFree: settings.get_boolean('disk-space-free'),
            spacePercent: settings.get_boolean('disk-space-percent'),
        },
        net: {
            down: settings.get_boolean('net-down'),
            up: settings.get_boolean('net-up'),
        },
        battery: {
            percent: settings.get_boolean('battery-percent'),
            time: settings.get_boolean('battery-time'),
        },
    };
}

/**
 * The colour a usage value should be drawn in.
 *
 * @param {number|null} value - the measured value
 * @param {object} thresholds - the warn and crit thresholds
 * @returns {string|null} a colour, or null when the value is normal
 */
function usageColor(value, thresholds) {
    if (!Number.isFinite(value))
        return null;

    if (value >= thresholds.crit)
        return CRITICAL_COLOR;

    if (value >= thresholds.warn)
        return WARNING_COLOR;

    return null;
}

/**
 * The metric name that precedes the values.
 *
 * The 'symbol' and 'none' styles leave the name out; the icon takes its place
 * in the panel, and in 'none' style there is no icon either.
 *
 * @param {string} metric - metric key
 * @param {string} labelStyle - the configured label style
 * @returns {string}
 */
function metricPrefix(metric, labelStyle) {
    if (labelStyle === 'none' || labelStyle === 'symbol')
        return '';

    return METRIC_NAMES[metric] || '';
}

/**
 * Join the values of one metric with the configured delimiter.
 *
 * @param {string[]} values - the formatted values
 * @param {object} options - the panel options
 * @returns {string}
 */
function joinValues(values, options) {
    if (!options.compact)
        return values.join(` ${options.delimiter} `);

    if (!options.delimiter || !options.delimiter.trim())
        return values.join(' ');

    return values.join(options.delimiter);
}

/**
 * Wrap the values of one metric in the configured brackets.
 *
 * @param {string} metric - metric key
 * @param {string[]} values - the formatted values
 * @param {object} options - the panel options
 * @returns {string}
 */
function wrap(metric, values, options) {
    if (values.length === 0)
        return '';

    const prefix = metricPrefix(metric, options.labelStyle);
    return `${prefix}${options.brackets.open}${joinValues(values, options)}${options.brackets.close}`;
}

/**
 * Format a temperature, colouring it when it crosses a threshold.
 *
 * The thresholds are expressed in Celsius, so the comparison happens before
 * the value is converted for display.
 *
 * @param {number} celsius - temperature in degrees Celsius
 * @param {object} options - the panel options
 * @returns {string|null}
 */
export function formatTemperature(celsius, options) {
    if (!Number.isFinite(celsius))
        return null;

    const color = usageColor(celsius, {
        warn: options.thresholds.tempWarn,
        crit: options.thresholds.tempCrit,
    });
    const value = convertTemperature(celsius, options.tempUnit);
    const text = `${value.toFixed(0)}${temperatureUnit(options.tempUnit)}`;

    if (color)
        return `<span foreground="${color}">${text}</span>`;

    return text;
}

/**
 * Format a percentage, colouring it when it crosses a threshold.
 *
 * @param {number} value - percentage
 * @param {object} options - the panel options
 * @returns {string}
 */
function formatPercent(value, options) {
    return formatPercentWith(value, usageColor(value, options.thresholds));
}

/**
 * Format a percentage in a colour that was decided elsewhere.
 *
 * The free share of a metric wears the colour of the used share, so that the
 * whole metric reads as one warning rather than two contradictory ones.
 *
 * @param {number} value - percentage
 * @param {string|null} color - the colour to use
 * @returns {string}
 */
function formatPercentWith(value, color) {
    const text = `${value.toFixed(0)}%`;

    if (color)
        return `<span foreground="${color}">${text}</span>`;

    return text;
}

/**
 * Format the CPU metric.
 *
 * @param {object} cpu - the CPU sample
 * @param {object} options - the panel options
 * @returns {string}
 */
export function formatCPU(cpu, options) {
    if (!cpu)
        return '';

    const values = [];

    if (options.cpu.usage && Number.isFinite(cpu.usage))
        values.push(formatPercent(cpu.usage, options));

    if (options.cpu.clock && Number.isFinite(cpu.clock)) {
        if (options.compact)
            values.push(`${cpu.clock.toFixed(1).replace(/\.0$/, '')}G`);
        else
            values.push(`${cpu.clock.toFixed(2)}GHz`);
    }

    if (options.cpu.temp) {
        const temperature = formatTemperature(cpu.temp, options);
        if (temperature)
            values.push(temperature);
    }

    return wrap('cpu', values, options);
}

/**
 * Format the GPU metric.
 *
 * @param {object} gpu - the GPU sample
 * @param {object} options - the panel options
 * @returns {string}
 */
export function formatGPU(gpu, options) {
    if (!gpu)
        return '';

    if (gpu.sleeping)
        return wrap('gpu', ['Sleep'], options);

    const values = [];

    if (options.gpu.usage)
        values.push(formatPercent(Number.isFinite(gpu.usage) ? gpu.usage : 0, options));

    if (options.gpu.clock && Number.isFinite(gpu.clock)) {
        if (options.compact) {
            if (gpu.clock >= 1000)
                values.push(`${(gpu.clock / 1000).toFixed(1).replace(/\.0$/, '')}G`);
            else
                values.push(`${gpu.clock.toFixed(0)}M`);
        } else if (gpu.clock >= 1000) {
            values.push(`${(gpu.clock / 1000).toFixed(2)}GHz`);
        } else {
            values.push(`${gpu.clock.toFixed(0)}MHz`);
        }
    }

    if (options.gpu.temp) {
        const temperature = formatTemperature(gpu.temp, options);
        if (temperature)
            values.push(temperature);
    }

    const vramColor = Number.isFinite(gpu.vramPercent)
        ? usageColor(gpu.vramPercent, options.thresholds)
        : null;

    if (options.gpu.vramUsed && Number.isFinite(gpu.vramUsed)) {
        const used = formatMemory(gpu.vramUsed, { compact: options.compact });
        if (vramColor && !options.gpu.vramPercent)
            values.push(`<span foreground="${vramColor}">${used}</span>`);
        else
            values.push(used);
    }

    if (options.gpu.vramFree && Number.isFinite(gpu.vramFree))
        values.push(formatMemory(gpu.vramFree, { compact: options.compact }));

    if (options.gpu.vramPercent && Number.isFinite(gpu.vramPercent))
        values.push(formatPercent(gpu.vramPercent, options));

    if (values.length === 0) {
        if (options.gpu.vramUsed || options.gpu.vramFree || options.gpu.vramPercent)
            return wrap('gpu', ['Shared'], options);

        if (options.gpu.usage || options.gpu.clock || options.gpu.temp)
            return wrap('gpu', [GLib.markup_escape_text(gpu.name || 'Active', -1)], options);

        return '';
    }

    return wrap('gpu', values, options);
}

/**
 * Format the RAM metric.
 *
 * @param {object} ram - the RAM sample
 * @param {object} options - the panel options
 * @returns {string}
 */
export function formatRAM(ram, options) {
    if (!ram)
        return '';

    const values = [];
    const color = Number.isFinite(ram.percent)
        ? usageColor(ram.percent, options.thresholds)
        : null;

    if (options.ram.used && Number.isFinite(ram.used)) {
        const used = formatMemory(ram.used, { compact: options.compact });
        if (color && !options.ram.percent)
            values.push(`<span foreground="${color}">${used}</span>`);
        else
            values.push(used);
    }

    if (options.ram.free && Number.isFinite(ram.free))
        values.push(formatMemory(ram.free, { compact: options.compact }));

    if (options.ram.percent && Number.isFinite(ram.percent))
        values.push(formatPercent(ram.percent, options));

    if (options.ram.freePercent && Number.isFinite(ram.freePercent))
        values.push(formatPercentWith(ram.freePercent, color));

    return wrap('ram', values, options);
}

/**
 * Format the SWAP metric.
 *
 * @param {object} swap - the SWAP sample
 * @param {object} options - the panel options
 * @returns {string}
 */
export function formatSWAP(swap, options) {
    if (!swap || !swap.hasSwap)
        return '';

    const values = [];
    const color = Number.isFinite(swap.percent)
        ? usageColor(swap.percent, options.thresholds)
        : null;

    if (options.swap.used && Number.isFinite(swap.used)) {
        const used = formatMemory(swap.used, { compact: options.compact });
        if (color && !options.swap.percent)
            values.push(`<span foreground="${color}">${used}</span>`);
        else
            values.push(used);
    }

    if (options.swap.free && Number.isFinite(swap.free))
        values.push(formatMemory(swap.free, { compact: options.compact }));

    if (options.swap.percent && Number.isFinite(swap.percent))
        values.push(formatPercent(swap.percent, options));

    if (options.swap.freePercent && Number.isFinite(swap.freePercent))
        values.push(formatPercentWith(swap.freePercent, color));

    return wrap('swap', values, options);
}

/**
 * Format the disk metric.
 *
 * @param {object} disk - the disk sample
 * @param {object} options - the panel options
 * @returns {string}
 */
export function formatDisk(disk, options) {
    if (!disk)
        return '';

    const values = [];

    if (options.disk.read) {
        const rate = formatRate(disk.read || 0, { compact: options.compact });
        values.push(options.compact ? `R:${rate.value}${rate.unit}` : `R: ${rate.value} ${rate.unit}`);
    }

    if (options.disk.write) {
        const rate = formatRate(disk.write || 0, { compact: options.compact });
        values.push(options.compact ? `W:${rate.value}${rate.unit}` : `W: ${rate.value} ${rate.unit}`);
    }

    const color = Number.isFinite(disk.spacePercent)
        ? usageColor(disk.spacePercent, options.thresholds)
        : null;

    if (options.disk.spaceUsed && Number.isFinite(disk.spaceUsed)) {
        const used = formatDiskSpace(disk.spaceUsed, { compact: options.compact });
        if (color && !options.disk.spacePercent)
            values.push(`<span foreground="${color}">${used}</span>`);
        else
            values.push(used);
    }

    if (options.disk.spaceFree && Number.isFinite(disk.spaceFree))
        values.push(formatDiskSpace(disk.spaceFree, { compact: options.compact }));

    if (options.disk.spacePercent && Number.isFinite(disk.spacePercent))
        values.push(formatPercent(disk.spacePercent, options));

    return wrap('disk', values, options);
}

/**
 * Format the network metric.
 *
 * @param {object} net - the network sample
 * @param {object} options - the panel options
 * @returns {string}
 */
export function formatNET(net, options) {
    if (!net)
        return '';

    const down = formatRate(Number.isFinite(net.down) ? Math.max(0, net.down) : 0, {
        compact: options.compact,
    });
    const up = formatRate(Number.isFinite(net.up) ? Math.max(0, net.up) : 0, {
        compact: options.compact,
    });
    const prefix = metricPrefix('net', options.labelStyle);
    const { open, close } = options.brackets;

    if (options.compact) {
        if (options.net.down && options.net.up) {
            const values = joinValues([
                `↓${down.value}${down.unit}`,
                `↑${up.value}${up.unit}`,
            ], options);
            return `${prefix}${open}${values}${close}`;
        }

        if (options.net.down)
            return `${prefix}${open}↓${down.value}${down.unit}${close}`;

        if (options.net.up)
            return `${prefix}${open}↑${up.value}${up.unit}${close}`;

        return '';
    }

    if (options.net.down && options.net.up) {
        if (down.unit === up.unit)
            return `${prefix}${open}↓ ${down.value} ${down.unit} ${options.delimiter} ↑ ${up.value} ${up.unit}${close}`;

        return `${prefix}${open}↓ ${down.value} ${down.unit} ${options.delimiter} ↑ ${up.value} ${up.unit}${close}`;
    }

    if (options.net.down)
        return `${prefix}${open}↓ ${down.value} ${down.unit}${close}`;

    if (options.net.up)
        return `${prefix}${open}↑ ${up.value} ${up.unit}${close}`;

    return '';
}

/**
 * Format how long the battery has left, or how long it needs to charge.
 *
 * @param {object} battery - the battery sample
 * @returns {string} the time, or an empty string when there is none to show
 */
export function formatBatteryTime(battery) {
    if (!battery)
        return '';

    if (battery.state === 'charging')
        return formatDuration(battery.timeToFull);

    if (battery.state === 'discharging')
        return formatDuration(battery.timeToEmpty);

    return '';
}

/**
 * Format the battery metric.
 *
 * @param {object} battery - the battery sample
 * @param {object} options - the panel options
 * @returns {string}
 */
export function formatBATTERY(battery, options) {
    if (!battery)
        return '';

    const values = [];

    if (options.battery.percent && Number.isFinite(battery.percent))
        values.push(`${battery.percent.toFixed(0)}%`);

    if (options.battery.time) {
        const time = formatBatteryTime(battery);
        if (time)
            values.push(time);
    }

    return wrap('battery', values, options);
}

/**
 * Format one metric, dispatching on the metric key.
 *
 * @param {string} metric - metric key
 * @param {object} data - the latest sample for that metric
 * @param {object} options - the panel options
 * @returns {string}
 */
export function formatMetric(metric, data, options) {
    switch (metric) {
    case 'cpu':
        return formatCPU(data, options);
    case 'gpu':
        return formatGPU(data, options);
    case 'ram':
        return formatRAM(data, options);
    case 'swap':
        return formatSWAP(data, options);
    case 'disk':
        return formatDisk(data, options);
    case 'net':
        return formatNET(data, options);
    case 'battery':
        return formatBATTERY(data, options);
    default:
        return '';
    }
}

/**
 * The percentage a progress bar should show for a sample.
 *
 * @param {object} data - the latest sample for that metric
 * @returns {number} a value between 0 and 100
 */
export function metricPercent(metric, data) {
    if (!data)
        return 0;

    switch (metric) {
    case 'cpu':
        return clampPercent(data.usage);
    case 'gpu':
        return data.sleeping ? 0 : clampPercent(data.usage);
    case 'ram':
        return clampPercent(data.percent);
    case 'swap':
        return clampPercent(data.percent);
    case 'disk':
        return clampPercent(data.spacePercent);
    case 'battery':
        return clampPercent(data.percent);
    default:
        return 0;
    }
}
