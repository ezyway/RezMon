/*
 * Tests for the number and unit formatting.
 */
import { TestRunner } from './harness.js';
import {
    clampPercent,
    convertTemperature,
    formatDiskSpace,
    formatDuration,
    formatMemory,
    formatRate,
    formatRateText,
    temperatureUnit,
} from '../src/utils/format.js';

export function run() {
    const t = new TestRunner('utils/format.js');

    // Rates
    t.equal('zero rate', formatRate(0).value, '0');
    t.equal('zero rate unit', formatRate(0).unit, 'B/s');
    t.equal('compact zero rate', formatRate(0, { compact: true }).value, '0');
    t.equal('bytes stay in bytes', formatRate(512).unit, 'B/s');
    t.equal('1024 bytes becomes kilobytes', formatRate(1024).unit, 'KB/s');
    t.equal('1024 bytes value', formatRate(1024).value, '1');
    t.equal('1536 bytes keeps a decimal', formatRate(1536).value, '1.5');
    t.equal('1536 bytes unit', formatRate(1536).unit, 'KB/s');
    t.equal('999 bytes does not scale', formatRate(999).unit, 'B/s');
    t.equal('megabytes', formatRate(5 * 1024 * 1024).unit, 'MB/s');
    t.equal('gigabytes', formatRate(5 * 1024 * 1024 * 1024).unit, 'GB/s');
    t.equal('negative rates are treated as zero', formatRate(-5).value, '0');
    t.equal('not a number is treated as zero', formatRate(NaN).value, '0');
    t.equal('compact rate drops the trailing zero', formatRate(1024, { compact: true }).value, '1');
    t.equal('compact rate text', formatRateText(1024, { compact: true }), '1K');
    t.equal('rate text with a space', formatRateText(1024), '1 KB/s');
    t.equal('a tenth of a kilobyte keeps its bytes', formatRate(100).value, '100');

    // Memory
    t.equal('memory keeps one decimal', formatMemory(1.54), '1.5G');
    t.equal('compact memory drops the trailing zero', formatMemory(1.0, { compact: true }), '1G');
    t.equal('compact memory rounds large values', formatMemory(150.4, { compact: true }), '150G');
    t.equal('memory is not a number', formatMemory(NaN), '0G');

    // Storage
    t.equal('storage switches to terabytes', formatDiskSpace(2048), '2.0T');
    t.equal('compact storage', formatDiskSpace(2048, { compact: true }), '2T');
    t.equal('storage below a terabyte stays in gibibytes', formatDiskSpace(500), '500.0G');

    // Temperature
    t.equal('celsius stays celsius', convertTemperature(100, 'celsius'), 100);
    t.equal('celsius becomes fahrenheit', convertTemperature(100, 'fahrenheit'), 212);
    t.equal('celsius symbol', temperatureUnit('celsius'), '℃');
    t.equal('fahrenheit symbol', temperatureUnit('fahrenheit'), '℉');

    // Percentages
    t.equal('percentages are clamped at the top', clampPercent(120), 100);
    t.equal('percentages are clamped at the bottom', clampPercent(-4), 0);
    t.equal('percentages pass through', clampPercent(42.5), 42.5);

    // Durations
    t.equal('a duration of zero is empty', formatDuration(0), '');
    t.equal('a negative duration is empty', formatDuration(-10), '');
    t.equal('a missing duration is empty', formatDuration(NaN), '');
    t.equal('seconds become minutes', formatDuration(45 * 60), '45m');
    t.equal('minutes are rounded', formatDuration(90), '2m');
    t.equal('a whole hour', formatDuration(3600), '1h');
    t.equal('hours and minutes', formatDuration(3600 + 25 * 60), '1h 25m');
    t.equal('a long duration', formatDuration(2 * 3600 + 30 * 60), '2h 30m');

    return t.report();
}
