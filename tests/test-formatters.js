/*
 * Tests for the panel text formatting.
 */
import { TestRunner } from './harness.js';
import {
    formatBATTERY,
    formatBatteryTime,
    formatCPU,
    formatDisk,
    formatGPU,
    formatMetric,
    formatNET,
    formatRAM,
    formatSWAP,
    formatTemperature,
    metricPercent,
    readOptions,
} from '../src/panel/formatters.js';

/**
 * A stand-in for Gio.Settings that returns fixed values.
 */
class FakeSettings {
    constructor(values = {}) {
        this.values = values;
    }

    get_boolean(key) {
        return this.values[key] ?? false;
    }

    get_int(key) {
        return this.values[key] ?? 0;
    }

    get_string(key) {
        return this.values[key] ?? '';
    }

    get_strv(key) {
        return this.values[key] ?? [];
    }
}

function defaultOptions() {
    return readOptions(new FakeSettings({
        'b-open': '(',
        'b-close': ')',
        'delimiter': '|',
        'spacing': 'normal',
        'compact-values': false,
        'label-style': 'text',
        'temp-unit': 'celsius',
        'gpu-device': 'auto',
        'net-interface': 'auto',
        'warn-threshold': 70,
        'crit-threshold': 90,
        'temp-warn-threshold': 75,
        'temp-crit-threshold': 85,
        'show-cpu': true,
        'show-gpu': true,
        'show-ram': true,
        'show-swap': true,
        'show-disk': true,
        'show-net': true,
        'show-battery': true,
        'battery-percent': true,
        'battery-time': true,
        'cpu-usage': true,
        'cpu-clock': true,
        'cpu-temp': true,
        'gpu-usage': true,
        'gpu-clock': true,
        'gpu-temp': true,
        'gpu-vram-used': true,
        'gpu-vram-free': true,
        'gpu-vram-percent': true,
        'ram-used': true,
        'ram-free': true,
        'ram-percent': true,
        'ram-free-percent': true,
        'swap-used': true,
        'swap-free': true,
        'swap-percent': true,
        'swap-free-percent': true,
        'disk-read': true,
        'disk-write': true,
        'disk-space-used': true,
        'disk-space-free': true,
        'disk-space-percent': true,
        'net-down': true,
        'net-up': true,
    }));
}

export function run() {
    const t = new TestRunner('panel/formatters.js');
    const options = defaultOptions();

    // Options
    t.equal('brackets are read', options.brackets.open, '(');
    t.equal('delimiter is read', options.delimiter, '|');
    t.equal('thresholds are read', options.thresholds.warn, 70);

    // CPU
    t.equal('cpu usage', formatCPU({ usage: 12.4, clock: 3.5, temp: 45 }, options),
        'CPU(12% | 3.50GHz | 45℃)');
    t.equal('cpu without a sample', formatCPU(null, options), '');
    t.equal('cpu usage only',
        formatCPU({ usage: 12.4, clock: 3.5, temp: 45 }, { ...options, cpu: { usage: true, clock: false, temp: false } }),
        'CPU(12%)');
    t.ok('cpu above the warning threshold is coloured',
        formatCPU({ usage: 80, clock: null, temp: null }, { ...options, cpu: { usage: true, clock: false, temp: false } })
            .includes('#f1c40f'));
    t.ok('cpu above the critical threshold is coloured',
        formatCPU({ usage: 95, clock: null, temp: null }, { ...options, cpu: { usage: true, clock: false, temp: false } })
            .includes('#ff5555'));

    // Temperature
    t.equal('temperature in celsius', formatTemperature(45, options), '45℃');
    t.equal('temperature in fahrenheit', formatTemperature(20, { ...options, tempUnit: 'fahrenheit' }), '68℉');
    t.equal('temperature that is missing', formatTemperature(null, options), null);
    t.ok('a hot temperature is coloured',
        formatTemperature(95, options).includes('#ff5555'));

    // GPU
    t.equal('a sleeping gpu says so', formatGPU({ sleeping: true }, options), 'GPU(Sleep)');
    t.equal('gpu values', formatGPU({ usage: 30, clock: 1500, temp: 60, vramUsed: 2, vramFree: 6, vramPercent: 25 }, options),
        'GPU(30% | 1.50GHz | 60℃ | 2.0G | 6.0G | 25%)');
    t.equal('a gpu without readings is named',
        formatGPU({ name: 'NVIDIA', clock: null, temp: null },
            { ...options, gpu: { usage: false, clock: true, temp: true, vramUsed: false, vramFree: false, vramPercent: false } }),
        'GPU(NVIDIA)');

    // RAM and SWAP
    t.equal('ram values', formatRAM({ used: 8.2, free: 7.8, percent: 51, freePercent: 49 }, options),
        'RAM(8.2G | 7.8G | 51% | 49%)');
    t.equal('swap without swap', formatSWAP({ hasSwap: false }, options), '');
    t.equal('swap values', formatSWAP({ hasSwap: true, used: 1, free: 3, percent: 25, freePercent: 75 }, options),
        'SWAP(1.0G | 3.0G | 25% | 75%)');
    t.ok('the free share wears the colour of the used share',
        formatRAM({ used: 8, free: 2, percent: 80, freePercent: 20 }, options).includes('#f1c40f'));

    // Disk
    t.equal('disk throughput and space', formatDisk({ read: 1024, write: 2048, spaceUsed: 100, spaceFree: 400, spacePercent: 20 }, options),
        'DISK(R: 1 KB/s | W: 2 KB/s | 100.0G | 400.0G | 20%)');

    // Network
    t.equal('network with both directions',
        formatNET({ down: 1024, up: 2048 }, options),
        'NET(↓ 1 KB/s | ↑ 2 KB/s)');
    t.equal('network with only the download',
        formatNET({ down: 1024, up: 2048 }, { ...options, net: { down: true, up: false } }),
        'NET(↓ 1 KB/s)');
    t.equal('network with different units',
        formatNET({ down: 1024, up: 5 * 1024 * 1024 }, options),
        'NET(↓ 1 KB/s | ↑ 5 MB/s)');
    t.equal('compact network',
        formatNET({ down: 1024, up: 2048 }, { ...options, compact: true }),
        'NET(↓1K|↑2K)');

    // Battery
    t.equal('battery while discharging',
        formatBATTERY({ percent: 85, state: 'discharging', timeToEmpty: 5400, timeToFull: null }, options),
        'BAT(85% | 1h 30m)');
    t.equal('battery while charging',
        formatBATTERY({ percent: 40, state: 'charging', timeToEmpty: null, timeToFull: 1800 }, options),
        'BAT(40% | 30m)');
    t.equal('a full battery has no time',
        formatBATTERY({ percent: 100, state: 'full', timeToEmpty: null, timeToFull: null }, options),
        'BAT(100%)');
    t.equal('battery percentage only',
        formatBATTERY({ percent: 85, state: 'discharging', timeToEmpty: 5400 },
            { ...options, battery: { percent: true, time: false } }),
        'BAT(85%)');
    t.equal('battery time only',
        formatBATTERY({ percent: 85, state: 'discharging', timeToEmpty: 5400 },
            { ...options, battery: { percent: false, time: true } }),
        'BAT(1h 30m)');
    t.equal('battery with no sample', formatBATTERY(null, options), '');
    t.equal('battery time while discharging',
        formatBatteryTime({ state: 'discharging', timeToEmpty: 600 }), '10m');
    t.equal('battery time while charging',
        formatBatteryTime({ state: 'charging', timeToFull: 1200 }), '20m');
    t.equal('a full battery has no time to show',
        formatBatteryTime({ state: 'full', timeToEmpty: 600, timeToFull: 600 }), '');
    t.equal('a missing battery has no time to show', formatBatteryTime(null), '');

    // Label styles
    t.equal('the icon style drops the metric name',
        formatCPU({ usage: 10, clock: null, temp: null }, { ...options, labelStyle: 'symbol' }),
        '(10%)');
    t.equal('the none style drops the metric name',
        formatCPU({ usage: 10, clock: null, temp: null }, { ...options, labelStyle: 'none' }),
        '(10%)');
    t.equal('the both style keeps the metric name',
        formatCPU({ usage: 10, clock: null, temp: null }, { ...options, labelStyle: 'both' }),
        'CPU(10%)');

    // Dispatch
    t.equal('the dispatcher picks the cpu formatter',
        formatMetric('cpu', { usage: 10, clock: null, temp: null }, options), 'CPU(10%)');
    t.equal('the dispatcher picks the battery formatter',
        formatMetric('battery', { percent: 50, state: 'discharging', timeToEmpty: 300 }, options),
        'BAT(50% | 5m)');
    t.equal('the dispatcher ignores unknown metrics',
        formatMetric('unknown', {}, options), '');

    // Progress bars
    t.equal('cpu percentage for the bar', metricPercent('cpu', { usage: 42 }), 42);
    t.equal('a sleeping gpu has no bar', metricPercent('gpu', { sleeping: true, usage: 90 }), 0);
    t.equal('ram percentage for the bar', metricPercent('ram', { percent: 51 }), 51);
    t.equal('battery percentage for the bar', metricPercent('battery', { percent: 42 }), 42);

    return t.report();
}
