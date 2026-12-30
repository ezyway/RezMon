/*
 * Battery state, read from UPower over the system bus.
 *
 * UPower's DisplayDevice is the battery as the desktop sees it: on a machine
 * with more than one battery it is the combined view, and on a machine
 * without one it reports that nothing is present.
 */
import { getAllProperties } from '../utils/dbus.js';

const BUS_NAME = 'org.freedesktop.UPower';
const OBJECT_PATH = '/org/freedesktop/UPower/devices/DisplayDevice';
const DEVICE_IFACE = 'org.freedesktop.UPower.Device';

// The states UPower reports in the State property.
const STATE_NAMES = {
    1: 'charging',
    2: 'discharging',
    3: 'empty',
    4: 'full',
    5: 'pending-charge',
    6: 'pending-discharge',
};

/**
 * Read the battery state.
 *
 * @param {object} state - previous sample counters, unused by this provider
 * @param {object} [options] - what to read
 * @param {Gio.Cancellable|null} [options.cancellable] - cancels the call
 * @returns {Promise<object|null>} the battery sample, or null when there is
 *                                no battery to report
 */
export async function updateBattery(state = {}, { cancellable = null } = {}) {
    const properties = await getAllProperties(BUS_NAME, OBJECT_PATH, DEVICE_IFACE, cancellable);

    if (!properties || !properties.IsPresent)
        return null;

    const percent = Number(properties.Percentage);
    if (!Number.isFinite(percent))
        return null;

    return {
        percent,
        state: STATE_NAMES[Number(properties.State)] ?? 'unknown',
        timeToEmpty: Number(properties.TimeToEmpty) || null,
        timeToFull: Number(properties.TimeToFull) || null,
    };
}
