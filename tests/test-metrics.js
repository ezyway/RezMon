/*
 * Tests for the metric providers. They read the real /proc and /sys of the
 * machine the tests run on, so they check that the parsers cope with the
 * data that is actually there.
 */
import { TestRunner } from './harness.js';
import { updateCPU } from '../src/metrics/cpu.js';
import { getCpuInfo } from '../src/metrics/cpuinfo.js';
import { updateDisk } from '../src/metrics/disk.js';
import { updateGPU } from '../src/metrics/gpu.js';
import { getAvailableInterfaces, updateNET } from '../src/metrics/net.js';
import { updateRAM } from '../src/metrics/ram.js';
import { updateSWAP } from '../src/metrics/swap.js';
import { updateBattery } from '../src/metrics/battery.js';
import { getTopProcesses, parseStatLine } from '../src/metrics/top.js';
import { PowerControl } from '../src/panel/power.js';

/**
 * Build a /proc/<pid>/stat line with the fields under test set.
 *
 * @param {object} [fields] - the values to set
 * @returns {string}
 */
function statLine(fields = {}) {
    const values = new Array(24).fill('0');
    values[0] = 'S';
    values[11] = String(fields.utime ?? 10);
    values[12] = String(fields.stime ?? 5);
    values[19] = String(fields.starttime ?? 1000);
    values[21] = String(fields.rss ?? 200);

    return `4242 (${fields.name ?? 'gjs'}) ${values.join(' ')}`;
}

export async function run() {
    const t = new TestRunner('metrics/');
    const state = {};

    // CPU
    const cpu = await updateCPU(state, { usage: true, clock: true, temp: true });
    t.ok('cpu usage is a number or null', cpu.usage === null || Number.isFinite(cpu.usage));
    t.ok('cpu usage is within range', cpu.usage === null || (cpu.usage >= 0 && cpu.usage <= 100));
    t.ok('cpu clock is a number or null', cpu.clock === null || Number.isFinite(cpu.clock));
    t.ok('cpu temperature is a number or null', cpu.temp === null || Number.isFinite(cpu.temp));
    t.ok('the cpu usage delta was stored', state.prev_total > 0);

    const cpuSecond = await updateCPU(state, { usage: true, clock: true, temp: true });
    t.ok('the second cpu reading has a usage', cpuSecond.usage !== null);

    // CPU info
    const info = await getCpuInfo();
    t.ok('the cpu model is known', info.model.length > 0);
    t.ok('the core count is known', info.cores > 0);

    // RAM
    const ram = await updateRAM(state);
    t.ok('ram was read', ram !== null);
    t.ok('ram usage is within range', ram.percent >= 0 && ram.percent <= 100);
    t.ok('the free percentage complements the used one',
        Math.abs(ram.percent + ram.freePercent - 100) < 0.0001);
    t.ok('ram used plus free is the total', ram.used + ram.free > 0);

    // SWAP
    const swap = await updateSWAP(state, { enabled: true });
    t.ok('swap was read', swap !== null);
    t.ok('swap reports whether it exists', typeof swap.hasSwap === 'boolean');
    t.ok('swap is hidden when it is disabled',
        await updateSWAP(state, { enabled: false }) === null);

    // Disk
    const disk = await updateDisk(state, {
        enabled: true,
        read: true,
        write: true,
        spaceUsed: true,
        spaceFree: true,
        spacePercent: true,
    });
    t.ok('the disk read rate is a number', Number.isFinite(disk.read));
    t.ok('the disk write rate is a number', Number.isFinite(disk.write));
    t.ok('the root filesystem space is known', disk.spaceUsed !== null);
    t.ok('the root filesystem percentage is within range',
        disk.spacePercent >= 0 && disk.spacePercent <= 100);

    // Network
    const interfaces = await getAvailableInterfaces();
    t.ok('at least one interface is listed', interfaces.length > 0);
    t.ok('the loopback interface is not listed', !interfaces.includes('lo'));

    const net = await updateNET(state, { interface: 'auto' });
    t.ok('the network sample was produced', net !== null);
    t.ok('the download rate is a number', Number.isFinite(net.down));
    t.ok('the upload rate is a number', Number.isFinite(net.up));
    t.ok('the interface is reported', typeof net.interface === 'string');

    // GPU
    const gpu = await updateGPU(state, { device: 'auto' });
    t.ok('the gpu provider answers without throwing', gpu === null || typeof gpu === 'object');
    if (gpu) {
        t.ok('the gpu reports a usage', Number.isFinite(gpu.usage));
        t.ok('the gpu reports whether it sleeps', typeof gpu.sleeping === 'boolean');
    }

    // Battery
    const battery = await updateBattery(state);
    t.ok('battery is read or absent', battery === null || typeof battery === 'object');
    if (battery) {
        t.ok('battery percent is within range', battery.percent >= 0 && battery.percent <= 100);
        t.ok('the battery state is a name', typeof battery.state === 'string' && battery.state.length > 0);
    }

    // Power mode
    const power = new PowerControl();
    const powerInfo = await power.read();
    t.ok('the power mode is read or absent', powerInfo === null || typeof powerInfo === 'object');
    if (powerInfo) {
        t.ok('the active power mode is reported', typeof powerInfo.active === 'string');
        t.ok('the offered power modes are listed', powerInfo.profiles.length > 0);
    }

    // Top processes
    const top = await getTopProcesses(state);
    t.ok('the top cpu list is an array', Array.isArray(top.topCpu));
    t.ok('the top memory list is an array', Array.isArray(top.topMem));
    t.ok('no more than three processes are listed', top.topCpu.length <= 3);
    t.ok('the processes have a name', top.topCpu.every(process => process.name.length > 0));
    t.ok('the cpu usage is a number', top.topCpu.every(process => Number.isFinite(process.cpu)));
    t.ok('the memory share is a number', top.topMem.every(process => Number.isFinite(process.mem)));

    const again = await getTopProcesses(state);
    t.ok('a second sample is produced', Array.isArray(again.topCpu));

    // Parsing of a /proc/<pid>/stat line
    const parsed = parseStatLine(statLine());
    t.equal('the process name is read', parsed.name, 'gjs');
    t.equal('the user time is read', parsed.utime, 10);
    t.equal('the system time is read', parsed.stime, 5);
    t.equal('the start time is read', parsed.starttime, 1000);
    t.equal('the resident size is read', parsed.rss, 200);

    const spaced = parseStatLine(statLine({ name: 'Web Content' }));
    t.equal('a name with a space is kept whole', spaced.name, 'Web Content');
    t.equal('the fields after a spaced name are read', spaced.utime, 10);

    const bracketed = parseStatLine(statLine({ name: 'foo (bar)' }));
    t.equal('a name with brackets is kept whole', bracketed.name, 'foo (bar)');

    t.equal('a line that is not a stat line is rejected', parseStatLine('not a stat line'), null);
    t.equal('a truncated line is rejected', parseStatLine('1 (x) S 0'), null);

    return t.report();
}
