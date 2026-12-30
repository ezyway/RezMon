/*
 * The turbo boost switch.
 *
 * Intel exposes the turbo boost as a single attribute in sysfs. With the
 * intel_pstate driver in active mode it is intel_pstate/no_turbo, with the
 * generic cpufreq driver it is cpufreq/boost. The attribute can be read by
 * anybody, but it belongs to root, so writing to it needs a privileged
 * process.
 */
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import { readFile } from '../utils/file.js';

/**
 * The attributes that switch the turbo boost, and the value each of them
 * expects. The first one that exists on the machine is the one that is used.
 *
 * The intel_pstate driver exposes its own switch in both of its modes, and
 * the generic cpufreq driver exposes one only when intel_pstate is not the
 * driver in charge.
 */
export const KNOBS = [
    {
        path: '/sys/devices/system/cpu/intel_pstate/no_turbo',
        on: '0',
        off: '1',
    },
    {
        path: '/sys/devices/system/cpu/cpufreq/boost',
        on: '1',
        off: '0',
    },
    {
        path: '/sys/devices/system/cpu/cpu0/cpufreq/boost',
        on: '1',
        off: '0',
    },
];

/**
 * The attribute that caps the performance the governor may ask for.
 */
export const PERFORMANCE_KNOB = '/sys/devices/system/cpu/intel_pstate/max_perf_pct';

/**
 * The performance caps that are offered in the menu.
 */
export const PERFORMANCE_PRESETS = [100, 75, 50, 25];

/**
 * The icons that mark a processor that is not running at full power.
 */
export const TURBO_OFF_ICON = 'media-playback-pause-symbolic';
export const PERFORMANCE_LIMITED_ICON = 'dialog-warning-symbolic';

/**
 * The icon that marks the current state of the processor.
 *
 * A processor that runs at full power is not marked at all, so that the
 * marker only shows up when something is restricted.
 *
 * @param {boolean|null} turboEnabled - whether the turbo boost is on
 * @param {number|null} performanceLimit - the performance cap, if there is one
 * @returns {string|null} the icon name, or null when there is nothing to mark
 */
export function markerIcon(turboEnabled, performanceLimit) {
    if (turboEnabled === false)
        return TURBO_OFF_ICON;

    if (Number.isFinite(performanceLimit) && performanceLimit < 100)
        return PERFORMANCE_LIMITED_ICON;

    return null;
}

export class TurboControl {
    constructor() {
        this._knob = null;
        this._proc = null;
    }

    /**
     * The attribute that switches the turbo boost on this machine.
     *
     * @returns {object|null} the knob, or null when there is none
     */
    detect() {
        if (this._knob)
            return this._knob;

        for (const knob of KNOBS) {
            if (GLib.file_test(knob.path, GLib.FileTest.EXISTS)) {
                this._knob = knob;
                return knob;
            }
        }

        return null;
    }

    /**
     * Whether this machine has a turbo boost that can be switched.
     *
     * @returns {boolean}
     */
    get supported() {
        return this.detect() !== null;
    }

    /**
     * Whether the performance of the processor can be capped.
     *
     * @returns {boolean}
     */
    get hasPerformanceLimit() {
        return GLib.file_test(PERFORMANCE_KNOB, GLib.FileTest.EXISTS);
    }

    /**
     * Read the turbo boost state and the performance cap together.
     *
     * @returns {Promise<{turbo: boolean|null, limit: number|null}>}
     */
    async readAll() {
        const [turbo, limit] = await Promise.all([
            this.readState(),
            this.readPerformanceLimit(),
        ]);

        return { turbo, limit };
    }

    /**
     * Read the performance cap.
     *
     * @returns {Promise<number|null>} the cap as a percentage
     */
    async readPerformanceLimit() {
        if (!this.hasPerformanceLimit)
            return null;

        const text = await readFile(PERFORMANCE_KNOB);
        if (text === null)
            return null;

        const value = parseInt(text.trim(), 10);
        return Number.isFinite(value) ? value : null;
    }

    /**
     * Read the current state of the switch.
     *
     * @returns {Promise<boolean|null>} true when turbo is enabled, false when
     *                                it is off, null when it cannot be read
     */
    async readState() {
        const knob = this.detect();
        if (!knob)
            return null;

        const text = await readFile(knob.path);
        if (text === null)
            return null;

        const value = text.trim();

        if (value === knob.on)
            return true;

        if (value === knob.off)
            return false;

        return null;
    }

    /**
     * Switch the turbo boost on or off.
     *
     * @param {boolean} enabled - whether the turbo boost should be on
     * @returns {Promise<{ok: boolean, error: string}>} the result of the write
     */
    writeState(enabled) {
        const knob = this.detect();
        if (!knob)
            return Promise.resolve({ ok: false, error: '' });

        return this._write(knob.path, enabled ? knob.on : knob.off);
    }

    /**
     * Set the performance cap.
     *
     * @param {number} percent - the highest performance the governor may ask
     *                           for, as a percentage
     * @returns {Promise<{ok: boolean, error: string}>} the result of the write
     */
    writePerformanceLimit(percent) {
        if (!this.hasPerformanceLimit)
            return Promise.resolve({ ok: false, error: '' });

        const value = Math.max(1, Math.min(100, Math.round(percent)));
        return this._write(PERFORMANCE_KNOB, String(value));
    }

    /**
     * Write a value into one of the kernel attributes.
     *
     * The attribute belongs to root, so the write is done by pkexec. The
     * command that is run is fixed: an absolute path to the shell, and a path
     * that comes from the list of knobs above, never from the user. No helper
     * script is used for it, because an extension is installed in a directory
     * that belongs to the user, and the review guidelines do not allow a
     * privileged script that a user could change.
     *
     * @param {string} path - the attribute to write to
     * @param {string} value - the value to write
     * @returns {Promise<{ok: boolean, error: string}>} the result of the write
     */
    _write(path, value) {
        const command = `echo ${value} > ${path}`;

        return new Promise((resolve) => {
            const proc = new Gio.Subprocess({
                argv: ['/usr/bin/pkexec', '/bin/sh', '-c', command],
                flags: Gio.SubprocessFlags.STDOUT_PIPE
                    | Gio.SubprocessFlags.STDERR_PIPE,
            });

            this._proc = proc;
            proc.init(null);

            proc.communicate_utf8_async(null, null, (source, result) => {
                let error = '';
                let ok = false;

                try {
                    const [, , stderr] = source.communicate_utf8_finish(result);
                    error = stderr ? stderr.trim() : '';
                    ok = source.get_exit_status() === 0;
                } catch {
                    ok = false;
                }

                this._proc = null;
                resolve({ ok, error });
            });
        });
    }

    /**
     * Stop a write that is still waiting for the user to authenticate.
     */
    cancel() {
        if (!this._proc)
            return;

        this._proc.force_exit();
        this._proc = null;
    }
}
