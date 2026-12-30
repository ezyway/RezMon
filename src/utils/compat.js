/*
 * Version compatibility helpers for the GNOME Shell releases RezMon supports.
 *
 * This module is shell-only: it reads the shell's own resources and must never
 * be imported from prefs.js, which runs in a separate process without them.
 */
import Clutter from 'gi://Clutter';
import * as Config from 'resource:///org/gnome/shell/misc/config.js';

export const SHELL_VERSION = Number.parseInt(Config.PACKAGE_VERSION.split('.')[0], 10);

/**
 * Properties that lay out a St.BoxLayout vertically.
 *
 * GNOME Shell 48 deprecated St.BoxLayout:vertical in favour of :orientation,
 * and GNOME Shell 51 removed :vertical altogether. RezMon supports 45 through
 * 51, so the property that matches the running shell has to be chosen here
 * rather than at every call site.
 *
 * @returns {object} constructor properties for a vertical St.BoxLayout
 */
export function verticalBoxProps() {
    if (SHELL_VERSION >= 48)
        return { orientation: Clutter.Orientation.VERTICAL };

    return { vertical: true };
}
