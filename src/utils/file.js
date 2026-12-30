import Gio from 'gi://Gio';

const decoder = new TextDecoder('utf-8');

/**
 * Read a text file without blocking the shell.
 *
 * Failures are reported as a null result rather than an exception, because
 * most of the files read here (/proc and /sys entries) legitimately disappear
 * between listing and reading them.
 *
 * @param {string} filePath - absolute path of the file to read
 * @param {Gio.Cancellable|null} [cancellable] - cancels the pending read
 * @returns {Promise<string|null>} the file contents, or null on failure
 */
export function readFile(filePath, cancellable = null) {
    return new Promise((resolve) => {
        const file = Gio.File.new_for_path(filePath);

        file.load_contents_async(cancellable, (source, result) => {
            let contents = null;

            try {
                const [ok, data] = source.load_contents_finish(result);
                if (ok && data)
                    contents = decoder.decode(data);
            } catch {
                contents = null;
            }

            resolve(contents);
        });
    });
}

/**
 * Read a text file and split it into lines.
 *
 * @param {string} filePath - absolute path of the file to read
 * @param {Gio.Cancellable|null} [cancellable] - cancels the pending read
 * @returns {Promise<string[]>} the lines, or an empty array on failure
 */
export async function readFileLines(filePath, cancellable = null) {
    const content = await readFile(filePath, cancellable);
    if (!content)
        return [];

    return content.split('\n');
}
