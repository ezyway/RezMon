import { readFileLines } from '../utils/file.js';

/**
 * Read the CPU model name and core count from /proc/cpuinfo.
 *
 * @param {Gio.Cancellable|null} [cancellable] - cancels the pending read
 * @returns {Promise<{model: string, cores: number}>}
 */
export async function getCpuInfo(cancellable = null) {
    let model = 'CPU';
    let cores = 0;

    const lines = await readFileLines('/proc/cpuinfo', cancellable);

    for (const line of lines) {
        if (model === 'CPU' && line.startsWith('model name')) {
            const parts = line.split(':');

            if (!parts[1])
                continue;

            model = parts[1]
                .trim()
                .replace(/\(R\)|\(TM\)/gi, '')
                .replace(/\s+CPU\s*@.*/gi, '')
                .replace(/\s+Processor\s*@.*/gi, '')
                .replace(/\s+\d+-Core Processor.*/gi, '')
                .replace(/\s+/g, ' ')
                .trim();

            if (model.length > 25)
                model = `${model.substring(0, 24)}…`;
        } else if (line.startsWith('processor')) {
            cores++;
        }
    }

    return { model: model || 'CPU', cores: cores || 1 };
}
