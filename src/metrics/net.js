/*
 * Network metrics: the throughput of the monitored interface.
 */
import GLib from 'gi://GLib';

import { readFileLines } from '../utils/file.js';

/**
 * The interface that carries the default route.
 *
 * The route with the lowest metric wins, which is how the kernel picks the
 * interface for outgoing traffic.
 *
 * @param {Gio.Cancellable|null} cancellable - cancels the pending read
 * @returns {Promise<string>} the interface name, empty when there is none
 */
async function getDefaultInterface(cancellable) {
    const lines = await readFileLines('/proc/net/route', cancellable);

    let bestInterface = '';
    let lowestMetric = Infinity;

    for (let i = 1; i < lines.length; i++) {
        const fields = lines[i].trim().split(/\s+/);
        if (fields.length < 7 || fields[1] !== '00000000')
            continue;

        const flags = parseInt(fields[3], 16);
        if ((flags & 0x2) === 0) {
            if (!bestInterface)
                bestInterface = fields[0];
            continue;
        }

        const metric = parseInt(fields[6], 10) || 0;
        if (metric < lowestMetric) {
            lowestMetric = metric;
            bestInterface = fields[0];
        }
    }

    return bestInterface;
}

/**
 * The network interfaces that are currently present.
 *
 * @param {Gio.Cancellable|null} cancellable - cancels the pending read
 * @returns {Promise<string[]>} the interface names
 */
export async function getAvailableInterfaces(cancellable = null) {
    const lines = await readFileLines('/proc/net/dev', cancellable);
    const interfaces = [];

    for (let i = 2; i < lines.length; i++) {
        const line = lines[i].trim();
        const separator = line.indexOf(':');
        if (separator <= 0)
            continue;

        const name = line.substring(0, separator).trim();
        if (name && name !== 'lo')
            interfaces.push(name);
    }

    return interfaces;
}

/**
 * Read the network metrics.
 *
 * @param {object} state - previous sample counters, used for the rate delta
 * @param {object} [options] - what to read
 * @param {string} [options.interface] - the interface to watch, or "auto"
 * @param {Gio.Cancellable|null} [options.cancellable] - cancels the reads
 * @returns {Promise<object|null>} the network sample
 */
export async function updateNET(state, {
    interface: selected = 'auto',
    cancellable = null,
} = {}) {
    let name = '';

    if (selected !== 'auto') {
        const available = await getAvailableInterfaces(cancellable);
        name = available.includes(selected)
            ? selected
            : await getDefaultInterface(cancellable);
    } else {
        name = await getDefaultInterface(cancellable);
    }

    if (!name) {
        state.prev_iface = '';
        return { down: 0, up: 0, interface: '' };
    }

    const lines = await readFileLines('/proc/net/dev', cancellable);

    let received = 0;
    let transmitted = 0;

    for (let i = 2; i < lines.length; i++) {
        const line = lines[i].trim();
        const separator = line.indexOf(':');
        if (separator === -1 || line.substring(0, separator).trim() !== name)
            continue;

        const counters = line.substring(separator + 1).trim().split(/\s+/);
        received = parseInt(counters[0], 10) || 0;
        transmitted = parseInt(counters[8], 10) || 0;
        break;
    }

    const now = GLib.get_monotonic_time() / 1000000;
    const elapsed = state.prev_time ? now - state.prev_time : 0;

    if (!state.prev_time || state.prev_iface !== name || elapsed <= 0) {
        state.prev_tx_bytes = transmitted;
        state.prev_rx_bytes = received;
        state.prev_time = now;
        state.prev_iface = name;
        return { down: 0, up: 0, interface: name };
    }

    const up = transmitted >= state.prev_tx_bytes
        ? (transmitted - state.prev_tx_bytes) / elapsed
        : 0;
    const down = received >= state.prev_rx_bytes
        ? (received - state.prev_rx_bytes) / elapsed
        : 0;

    state.prev_tx_bytes = transmitted;
    state.prev_rx_bytes = received;
    state.prev_time = now;
    state.prev_iface = name;

    return { down, up, interface: name };
}
