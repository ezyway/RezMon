/*
 * Disk metrics: throughput across the physical block devices and the space
 * used on the root filesystem.
 */
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

import { listDirectory } from '../utils/dirs.js';
import { readFileLines } from '../utils/file.js';

const SECTOR_SIZE = 512;

let cachedDisks;

/**
 * The physical block devices of this system.
 *
 * Loop, ram and zram devices are skipped: they report throughput that the
 * user does not think of as disk activity.
 *
 * @returns {Set<string>} the device names
 */
function getPhysicalDisks() {
    if (cachedDisks)
        return cachedDisks;

    const disks = new Set();

    for (const name of listDirectory('/sys/block')) {
        if (name.startsWith('loop') || name.startsWith('ram') || name.startsWith('zram'))
            continue;

        disks.add(name);
    }

    cachedDisks = disks;
    return cachedDisks;
}

/**
 * Read the disk metrics.
 *
 * @param {object} state - previous sample counters, used for the rate delta
 * @param {object} [options] - what to read
 * @param {boolean} [options.enabled] - whether the disk metric is shown
 * @param {boolean} [options.read] - read the read throughput
 * @param {boolean} [options.write] - read the write throughput
 * @param {boolean} [options.spaceUsed] - read the space used on the root
 * @param {boolean} [options.spaceFree] - read the space free on the root
 * @param {boolean} [options.spacePercent] - read the space used percentage
 * @param {boolean} [options.force] - read everything, ignore the flags
 * @param {Gio.Cancellable|null} [options.cancellable] - cancels the reads
 * @returns {Promise<object>} the disk sample
 */
export async function updateDisk(state, {
    enabled = true,
    read = true,
    write = true,
    spaceUsed = false,
    spaceFree = false,
    spacePercent = false,
    force = false,
    cancellable = null,
} = {}) {
    if (!force && !enabled)
        return null;

    let readRate = 0;
    let writeRate = 0;
    let spaceUsedG = null;
    let spaceFreeG = null;
    let spaceUsedPercent = null;

    if (force || read || write) {
        const disks = getPhysicalDisks();
        const lines = await readFileLines('/proc/diskstats', cancellable);

        let readBytes = 0;
        let writeBytes = 0;

        for (const line of lines) {
            const parts = line.trim().split(/\s+/);
            if (parts.length < 14 || !disks.has(parts[2]))
                continue;

            readBytes += (parseInt(parts[5], 10) || 0) * SECTOR_SIZE;
            writeBytes += (parseInt(parts[9], 10) || 0) * SECTOR_SIZE;
        }

        const now = GLib.get_monotonic_time() / 1000;

        if (state.prev_disk_time !== undefined) {
            const seconds = (now - state.prev_disk_time) / 1000;
            if (seconds > 0) {
                readRate = Math.max(0, readBytes - state.prev_disk_read) / seconds;
                writeRate = Math.max(0, writeBytes - state.prev_disk_write) / seconds;
            }
        }

        state.prev_disk_time = now;
        state.prev_disk_read = readBytes;
        state.prev_disk_write = writeBytes;
    }

    if (force || spaceUsed || spaceFree || spacePercent) {
        // query_filesystem_info() can fail on filesystems that do not report
        // their size, so the lookup is guarded rather than assumed to work.
        try {
            const root = Gio.File.new_for_path('/');
            const info = root.query_filesystem_info('filesystem::free,filesystem::size', null);

            if (info) {
                const freeBytes = info.get_attribute_uint64('filesystem::free');
                const sizeBytes = info.get_attribute_uint64('filesystem::size');

                if (sizeBytes > 0) {
                    const usedBytes = Math.max(0, sizeBytes - freeBytes);
                    spaceUsedG = usedBytes / (1024 * 1024 * 1024);
                    spaceFreeG = freeBytes / (1024 * 1024 * 1024);
                    spaceUsedPercent = (usedBytes / sizeBytes) * 100;
                }
            }
        } catch (error) {
            logError(error);
        }
    }

    return {
        read: readRate,
        write: writeRate,
        spaceUsed: spaceUsedG,
        spaceFree: spaceFreeG,
        spacePercent: spaceUsedPercent,
    };
}
