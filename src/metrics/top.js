/*
 * The processes that use the most CPU and memory.
 */
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const RESULT_COUNT = 3;
const TIMEOUT_SECONDS = 2;

/**
 * An empty result.
 *
 * @returns {{topCpu: Array, topMem: Array}}
 */
function emptyResult() {
    return { topCpu: [], topMem: [] };
}

/**
 * Rank the collected processes.
 *
 * @param {Array<object>} processes - the parsed process list
 * @returns {{topCpu: Array, topMem: Array}} the three heaviest processes
 */
function rank(processes) {
    const topCpu = [...processes]
        .sort((a, b) => b.cpu - a.cpu)
        .slice(0, RESULT_COUNT)
        .map(process => ({ pid: process.pid, name: process.name, cpu: process.cpu }));

    const topMem = [...processes]
        .sort((a, b) => b.mem - a.mem)
        .slice(0, RESULT_COUNT)
        .map(process => ({ pid: process.pid, name: process.name, mem: process.mem }));

    return { topCpu, topMem };
}

/**
 * Read the top resource consumers.
 *
 * The query is run asynchronously and is abandoned after two seconds, so a
 * stalled process table cannot hold up the menu.
 *
 * @param {Gio.Cancellable|null} [cancellable] - cancels the pending query
 * @returns {Promise<{topCpu: Array, topMem: Array}>}
 */
export function getTopProcesses(cancellable = null) {
    return new Promise((resolve) => {
        let settled = false;
        let timeoutId = 0;
        let proc = null;

        const finish = (result) => {
            if (settled)
                return;

            settled = true;

            if (timeoutId) {
                GLib.Source.remove(timeoutId);
                timeoutId = 0;
            }

            resolve(result);
        };

        timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, TIMEOUT_SECONDS, () => {
            timeoutId = 0;

            if (proc)
                proc.force_exit();

            finish(emptyResult());
            return GLib.SOURCE_REMOVE;
        });

        try {
            proc = new Gio.Subprocess({
                argv: ['ps', '-eo', 'pid,comm,%cpu,%mem', '--no-headers'],
                flags: Gio.SubprocessFlags.STDOUT_PIPE
                    | Gio.SubprocessFlags.STDERR_SILENCE,
            });

            proc.init(cancellable);

            proc.communicate_utf8_async(null, cancellable, (source, result) => {
                let stdout = null;

                try {
                    [, stdout] = source.communicate_utf8_finish(result);
                } catch {
                    stdout = null;
                }

                if (!stdout) {
                    finish(emptyResult());
                    return;
                }

                const processes = [];

                for (const line of stdout.split('\n')) {
                    const parts = line.trim().split(/\s+/);
                    if (parts.length < 4)
                        continue;

                    processes.push({
                        pid: parts[0],
                        name: parts.slice(1, parts.length - 2).join(' '),
                        cpu: parseFloat(parts[parts.length - 2]) || 0,
                        mem: parseFloat(parts[parts.length - 1]) || 0,
                    });
                }

                finish(rank(processes));
            });
        } catch {
            finish(emptyResult());
        }
    });
}
