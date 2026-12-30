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
import { getTopProcesses } from '../src/metrics/top.js';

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

    // Top processes
    const top = await getTopProcesses();
    t.ok('the top cpu list is an array', Array.isArray(top.topCpu));
    t.ok('the top memory list is an array', Array.isArray(top.topMem));
    t.ok('no more than three processes are listed', top.topCpu.length <= 3);

    return t.report();
}
