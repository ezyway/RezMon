/*
 * The power mode control.
 *
 * power-profiles-daemon exposes the power mode as the ActiveProfile property
 * of org.freedesktop.UPower.PowerProfiles on the system bus: power-saver,
 * balanced or performance. The daemon owns the list of profiles it offers,
 * so the menu is built from what it reports rather than from a fixed list.
 */
import GLib from 'gi://GLib';

import { callSystem, getAllProperties } from '../utils/dbus.js';

const BUS_NAME = 'org.freedesktop.UPower.PowerProfiles';
const OBJECT_PATH = '/org/freedesktop/UPower/PowerProfiles';
const PROFILE_IFACE = 'org.freedesktop.UPower.PowerProfiles';

export class PowerControl {
    /**
     * Read the power mode that is active and the modes that are offered.
     *
     * @returns {Promise<{active: string, profiles: string[]}|null>} the modes,
     *          or null when power-profiles-daemon is not available
     */
    async read() {
        const properties = await getAllProperties(BUS_NAME, OBJECT_PATH, PROFILE_IFACE);

        if (!properties)
            return null;

        const profiles = Array.isArray(properties.Profiles)
            ? properties.Profiles.map(profile => profile.Profile).filter(Boolean)
            : [];

        if (profiles.length === 0)
            return null;

        return {
            active: properties.ActiveProfile ?? null,
            profiles,
        };
    }

    /**
     * Switch to a power mode.
     *
     * @param {string} profile - the profile key to switch to
     * @returns {Promise<{ok: boolean, error: string}>} the result of the write
     */
    async setActive(profile) {
        const result = await callSystem({
            busName: BUS_NAME,
            objectPath: OBJECT_PATH,
            interfaceName: 'org.freedesktop.DBus.Properties',
            methodName: 'Set',
            parameters: new GLib.Variant('(ssv)', [
                PROFILE_IFACE,
                'ActiveProfile',
                new GLib.Variant('s', profile),
            ]),
            replyType: null,
        });

        return { ok: result.ok, error: result.error };
    }
}
