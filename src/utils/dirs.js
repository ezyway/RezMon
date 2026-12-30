import Gio from 'gi://Gio';

/**
 * List the names of the entries in a directory.
 *
 * Reading a directory through this helper keeps the enumerator handling in
 * one place: the enumerator is always closed, and a directory that cannot be
 * read yields an empty list instead of an error.
 *
 * @param {string} path - absolute path of the directory
 * @returns {string[]} the entry names
 */
export function listDirectory(path) {
    const dir = Gio.File.new_for_path(path);

    try {
        if (!dir.query_exists(null))
            return [];

        const enumerator = dir.enumerate_children(
            'standard::name',
            Gio.FileQueryInfoFlags.NONE,
            null);

        const names = [];

        try {
            let info;
            while ((info = enumerator.next_file(null)) !== null)
                names.push(info.get_name());
        } finally {
            enumerator.close(null);
        }

        return names;
    } catch (error) {
        logError(error);
        return [];
    }
}
