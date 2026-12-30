/*
 * GPU metrics for NVIDIA, AMD and Intel devices.
 *
 * Every backend is polled through sysfs where possible. NVIDIA is the
 * exception: its sysfs entries do not expose utilisation, so nvidia-smi is
 * asked instead. The query is spawned asynchronously and its result is cached,
 * so a slow nvidia-smi never blocks the panel.
 */
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

import { listDirectory } from '../utils/dirs.js';
import { readFile, readFileLines } from '../utils/file.js';

const DRM_PATH = '/sys/class/drm';

let detectedGPUs;
let cachedNvidiaStats;
let nvidiaQueryInFlight = false;

/**
 * Approximate the shared memory pool of a unified graphics system.
 *
 * @param {Gio.Cancellable|null} cancellable - cancels the pending read
 * @returns {Promise<{vramUsed: number|null, vramFree: number|null, vramPercent: number|null}>}
 */
async function getSharedVram(cancellable) {
    const lines = await readFileLines('/proc/meminfo', cancellable);

    let memTotalKb = 0;
    let shmemKb = 0;

    for (const line of lines) {
        if (line.startsWith('MemTotal:'))
            memTotalKb = parseInt(line.split(/\s+/)[1], 10) || 0;
        else if (line.startsWith('Shmem:'))
            shmemKb = parseInt(line.split(/\s+/)[1], 10) || 0;

        if (memTotalKb > 0 && shmemKb > 0)
            break;
    }

    if (memTotalKb <= 0)
        return { vramUsed: null, vramFree: null, vramPercent: null };

    // On a unified memory system the graphics driver can claim at most half
    // of the system memory, and shared memory is what it has actually used.
    const totalKb = memTotalKb / 2;
    const usedKb = shmemKb;
    const freeKb = Math.max(0, totalKb - usedKb);

    return {
        vramUsed: usedKb / (1024 * 1024),
        vramFree: freeKb / (1024 * 1024),
        vramPercent: (usedKb / totalKb) * 100,
    };
}

/**
 * Find the graphics cards that this system exposes.
 *
 * @param {Gio.Cancellable|null} cancellable - cancels the pending reads
 * @returns {Promise<object>} the detected cards per driver
 */
async function scanGPUs(cancellable) {
    if (detectedGPUs)
        return detectedGPUs;

    let nvidiaCard = null;
    let amdCard = null;
    let intelCard = null;

    for (const name of listDirectory(DRM_PATH)) {
        if (!/^card\d+$/.test(name))
            continue;

        const devPath = `${DRM_PATH}/${name}/device`;
        const uevent = await readFile(`${devPath}/uevent`, cancellable);
        let driver = '';

        if (uevent) {
            for (const line of uevent.split('\n')) {
                if (line.startsWith('DRIVER='))
                    driver = line.split('=')[1].trim().toLowerCase();
            }
        }

        if (driver === 'nvidia')
            nvidiaCard = { name, path: `${DRM_PATH}/${name}`, devPath, driver };
        else if (driver === 'amdgpu')
            amdCard = { name, path: `${DRM_PATH}/${name}`, devPath, driver };
        else if (driver === 'i915' || driver === 'xe')
            intelCard = { name, path: `${DRM_PATH}/${name}`, devPath, driver };
    }

    const hasNvidiaSmi = GLib.find_program_in_path('nvidia-smi') !== null;

    // A machine with an NVIDIA card that has no DRM node yet still needs to
    // be recognised, so the PCI driver directory is checked as well.
    if (!nvidiaCard && hasNvidiaSmi) {
        for (const name of listDirectory('/sys/bus/pci/drivers/nvidia')) {
            if (!/^[0-9a-fA-F]{4}:/.test(name))
                continue;

            nvidiaCard = {
                name,
                devPath: `/sys/bus/pci/drivers/nvidia/${name}`,
                driver: 'nvidia',
            };
            break;
        }
    }

    detectedGPUs = {
        nvidia: nvidiaCard ?? (hasNvidiaSmi ? { driver: 'nvidia' } : null),
        amd: amdCard,
        intel: intelCard,
        hasNvidiaSmi,
    };

    return detectedGPUs;
}

/**
 * A sample that describes a GPU that is present but idle.
 *
 * @param {string} name - the GPU name
 * @returns {object}
 */
function idleSample(name) {
    return {
        sleeping: false,
        name,
        usage: 0,
        clock: null,
        temp: null,
        vramUsed: null,
        vramFree: null,
        vramPercent: null,
    };
}

/**
 * Read the temperature of a GPU from its hwmon directory.
 *
 * @param {string} hwmonPath - the path of the hwmon directory
 * @param {Gio.Cancellable|null} cancellable - cancels the pending read
 * @returns {Promise<number|null>} the temperature in degrees Celsius
 */
async function readHwmonTemperature(hwmonPath, cancellable) {
    for (const name of listDirectory(hwmonPath)) {
        const text = await readFile(`${hwmonPath}/${name}/temp1_input`, cancellable);
        if (!text)
            continue;

        const raw = parseFloat(text.trim());
        if (Number.isFinite(raw))
            return raw / 1000;
    }

    return null;
}

/**
 * Whether the GPU is suspended, so that it can be left asleep.
 *
 * @param {object} gpu - the detected card
 * @param {Gio.Cancellable|null} cancellable - cancels the pending read
 * @returns {Promise<boolean>}
 */
async function isSuspended(gpu, cancellable) {
    if (!gpu.devPath)
        return false;

    const status = await readFile(`${gpu.devPath}/power/runtime_status`, cancellable);
    return !!status && status.trim().toLowerCase() === 'suspended';
}

/**
 * A sample that describes a GPU that is suspended.
 *
 * @param {string} name - the GPU name
 * @returns {object}
 */
function sleepingSample(name) {
    return {
        sleeping: true,
        name,
        usage: 0,
        clock: 0,
        temp: null,
        vramUsed: 0,
        vramFree: 0,
        vramPercent: 0,
    };
}

/**
 * Query an NVIDIA GPU.
 *
 * @param {object} gpus - the detected cards
 * @param {Gio.Cancellable|null} cancellable - cancels the pending read
 * @returns {Promise<object|null>} the GPU sample
 */
async function queryNvidia(gpus, cancellable) {
    if (!gpus.nvidia)
        return null;

    // Waking a suspended discrete GPU just to read its load defeats the
    // point of it going to sleep, so the runtime status is checked first.
    if (await isSuspended(gpus.nvidia, cancellable))
        return sleepingSample('NVIDIA');

    if (!gpus.hasNvidiaSmi)
        return null;

    if (!nvidiaQueryInFlight) {
        nvidiaQueryInFlight = true;

        const argv = [
            'nvidia-smi',
            '--query-gpu=utilization.gpu,temperature.gpu,clocks.current.graphics,memory.used,memory.total',
            '--format=csv,noheader,nounits',
        ];
        const flags = Gio.SubprocessFlags.STDOUT_PIPE
            | Gio.SubprocessFlags.STDERR_SILENCE;

        const proc = new Gio.Subprocess({ argv, flags });
        proc.init(cancellable);

        proc.communicate_utf8_async(null, cancellable, (source, result) => {
            nvidiaQueryInFlight = false;

            let stdout = null;
            try {
                [, stdout] = source.communicate_utf8_finish(result);
            } catch {
                stdout = null;
            }

            if (!stdout)
                return;

            const parts = stdout.trim().split(',').map(value => value.trim());
            if (parts.length < 5)
                return;

            const usage = parseFloat(parts[0]);
            const temp = parseFloat(parts[1]);
            const clockMhz = parseFloat(parts[2]);
            const memoryUsedMib = parseFloat(parts[3]);
            const memoryTotalMib = parseFloat(parts[4]);

            const vramUsedG = memoryUsedMib / 1024;
            const vramTotalG = memoryTotalMib / 1024;

            cachedNvidiaStats = {
                sleeping: false,
                name: 'NVIDIA',
                usage: Number.isFinite(usage) ? usage : 0,
                temp: Number.isFinite(temp) ? temp : null,
                clock: Number.isFinite(clockMhz) ? clockMhz : null,
                vramUsed: Number.isFinite(vramUsedG) ? vramUsedG : null,
                vramFree: Number.isFinite(vramTotalG)
                    ? Math.max(0, vramTotalG - vramUsedG)
                    : null,
                vramPercent: memoryTotalMib > 0
                    ? (memoryUsedMib / memoryTotalMib) * 100
                    : 0,
            };
        });
    }

    return cachedNvidiaStats ?? idleSample('NVIDIA');
}

/**
 * Query an AMD GPU through the amdgpu sysfs interface.
 *
 * @param {object} gpus - the detected cards
 * @param {Gio.Cancellable|null} cancellable - cancels the pending reads
 * @returns {Promise<object|null>} the GPU sample
 */
async function queryAmd(gpus, cancellable) {
    if (!gpus.amd)
        return null;

    const { devPath, path } = gpus.amd;

    if (await isSuspended(gpus.amd, cancellable))
        return sleepingSample('AMD');

    let usage = null;
    const busy = await readFile(`${devPath}/gpu_busy_percent`, cancellable)
        ?? await readFile(`${path}/gpu_busy_percent`, cancellable);

    if (busy) {
        const value = parseFloat(busy.trim());
        if (Number.isFinite(value))
            usage = Math.min(100, Math.max(0, value));
    }

    let clock = null;
    const clockText = await readFile(`${devPath}/current_gfxclk`, cancellable)
        ?? await readFile(`${path}/current_gfxclk`, cancellable);

    if (clockText) {
        const value = parseFloat(clockText.trim());
        if (Number.isFinite(value))
            clock = value;
    }

    const temp = await readHwmonTemperature(`${devPath}/hwmon`, cancellable);

    let vramUsed = null;
    let vramFree = null;
    let vramPercent = null;

    const usedText = await readFile(`${devPath}/mem_info_vram_used`, cancellable);
    const totalText = await readFile(`${devPath}/mem_info_vram_total`, cancellable);

    if (usedText && totalText) {
        const used = parseFloat(usedText.trim());
        const total = parseFloat(totalText.trim());

        if (Number.isFinite(used) && Number.isFinite(total) && total > 0) {
            vramUsed = used / (1024 * 1024 * 1024);
            vramFree = Math.max(0, total / (1024 * 1024 * 1024) - vramUsed);
            vramPercent = (used / total) * 100;
        }
    } else {
        const shared = await getSharedVram(cancellable);
        vramUsed = shared.vramUsed;
        vramFree = shared.vramFree;
        vramPercent = shared.vramPercent;
    }

    return {
        sleeping: false,
        name: 'AMD',
        usage: usage ?? 0,
        clock,
        temp,
        vramUsed,
        vramFree,
        vramPercent,
    };
}

/**
 * Query an Intel GPU.
 *
 * Intel does not report a utilisation counter, so the active time is
 * derived from how long the RC6 idle state has not been entered.
 *
 * @param {object} gpus - the detected cards
 * @param {object} state - previous sample counters
 * @param {Gio.Cancellable|null} cancellable - cancels the pending reads
 * @returns {Promise<object|null>} the GPU sample
 */
async function queryIntel(gpus, state, cancellable) {
    if (!gpus.intel)
        return null;

    const { path, devPath } = gpus.intel;

    let clock = null;
    const clockText = await readFile(`${path}/gt_act_freq_mhz`, cancellable)
        ?? await readFile(`${path}/gt_cur_freq_mhz`, cancellable)
        ?? await readFile(`${devPath}/gt_act_freq_mhz`, cancellable);

    if (clockText) {
        const value = parseFloat(clockText.trim());
        if (Number.isFinite(value))
            clock = value;
    }

    let usage = null;
    const rc6Text = await readFile(`${path}/power/rc6_residency_ms`, cancellable)
        ?? await readFile(`${path}/gt/gt0/rc6_residency_ms`, cancellable)
        ?? await readFile(`${devPath}/power/rc6_residency_ms`, cancellable);

    const now = GLib.get_monotonic_time() / 1000;

    if (rc6Text) {
        const rc6 = parseInt(rc6Text.trim(), 10);

        if (Number.isFinite(rc6)) {
            if (state.prev_intel_rc6 !== undefined && state.prev_intel_time) {
                const elapsed = now - state.prev_intel_time;
                const idleDelta = rc6 - state.prev_intel_rc6;

                if (elapsed > 0 && idleDelta >= 0) {
                    const activeMs = Math.max(0, elapsed - idleDelta);
                    usage = Math.min(100, Math.max(0, (activeMs / elapsed) * 100));
                }
            } else {
                usage = 0;
            }

            state.prev_intel_rc6 = rc6;
            state.prev_intel_time = now;
        }
    }

    const temp = devPath
        ? await readHwmonTemperature(`${devPath}/hwmon`, cancellable)
        : null;

    let vramUsed = null;
    let vramFree = null;
    let vramPercent = null;

    const totalText = await readFile(`${devPath}/lmem_total_bytes`, cancellable)
        ?? await readFile(`${path}/lmem_total_bytes`, cancellable);
    const availableText = await readFile(`${devPath}/lmem_avail_bytes`, cancellable)
        ?? await readFile(`${path}/lmem_avail_bytes`, cancellable);

    if (totalText && availableText) {
        const total = parseFloat(totalText.trim());
        const available = parseFloat(availableText.trim());

        if (Number.isFinite(total) && Number.isFinite(available) && total > 0) {
            const used = Math.max(0, total - available);
            vramUsed = used / (1024 * 1024 * 1024);
            vramFree = available / (1024 * 1024 * 1024);
            vramPercent = (used / total) * 100;
        }
    } else {
        const shared = await getSharedVram(cancellable);
        vramUsed = shared.vramUsed;
        vramFree = shared.vramFree;
        vramPercent = shared.vramPercent;
    }

    return {
        sleeping: false,
        name: 'Intel',
        usage: usage ?? 0,
        clock,
        temp,
        vramUsed,
        vramFree,
        vramPercent,
    };
}

/**
 * Read the GPU metrics.
 *
 * @param {object} state - previous sample counters, used by the Intel backend
 * @param {object} [options] - what to read
 * @param {string} [options.device] - "auto", "dedicated" or "integrated"
 * @param {Gio.Cancellable|null} [options.cancellable] - cancels the reads
 * @returns {Promise<object|null>} the GPU sample
 */
export async function updateGPU(state, {
    device = 'auto',
    cancellable = null,
} = {}) {
    const gpus = await scanGPUs(cancellable);

    if (device === 'integrated') {
        if (gpus.intel)
            return queryIntel(gpus, state, cancellable);
        if (gpus.amd)
            return queryAmd(gpus, cancellable);
        return null;
    }

    if (device === 'dedicated') {
        if (gpus.nvidia)
            return queryNvidia(gpus, cancellable);
        if (gpus.amd)
            return queryAmd(gpus, cancellable);
        return null;
    }

    // In automatic mode the dedicated GPU is preferred. When it is asleep the
    // sleep state is reported rather than falling back to the integrated GPU,
    // so that the user can see that the discrete card went to sleep.
    if (gpus.nvidia) {
        const dedicated = await queryNvidia(gpus, cancellable);
        if (dedicated)
            return dedicated;
    }

    if (gpus.amd) {
        const dedicated = await queryAmd(gpus, cancellable);
        if (dedicated)
            return dedicated;
    }

    if (gpus.intel)
        return queryIntel(gpus, state, cancellable);

    return null;
}
