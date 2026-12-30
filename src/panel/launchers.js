/*
 * Discovery and launching of the system monitors that are installed on the
 * system. The dropdown menu only offers the monitors that are actually
 * present, so the list changes with the software the user has installed.
 */
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import { gettext as _ } from 'resource:///org/gnome/shell/extensions/extension.js';

const TERMINALS = [
    { bin: 'ptyxis', arg: '--' },
    { bin: 'kgx', arg: '-e' },
    { bin: 'gnome-terminal', arg: '--' },
    { bin: 'kitty', arg: '-e' },
    { bin: 'alacritty', arg: '-e' },
    { bin: 'wezterm', arg: 'start --' },
    { bin: 'foot', arg: '' },
    { bin: 'x-terminal-emulator', arg: '-e' },
    { bin: 'xterm', arg: '-e' },
];

/**
 * Start an application without blocking the shell.
 *
 * @param {string} command - the command line to run
 * @returns {boolean} whether the application was found and started
 */
export function launchApp(command) {
    try {
        const app = Gio.AppInfo.create_from_commandline(
            command,
            null,
            Gio.AppInfoCreateFlags.NONE);

        if (!app)
            return false;

        app.launch([], global.create_app_launch_context(0, -1));
        return true;
    } catch (error) {
        logError(error);
        return false;
    }
}

/**
 * Start a command inside the first terminal emulator that is installed.
 *
 * @param {string} command - the command to run
 * @returns {boolean} whether a terminal was found and started
 */
export function launchTerminal(command) {
    for (const terminal of TERMINALS) {
        if (!GLib.find_program_in_path(terminal.bin))
            continue;

        const commandLine = terminal.arg
            ? `${terminal.bin} ${terminal.arg} ${command}`
            : `${terminal.bin} ${command}`;

        return launchApp(commandLine);
    }

    return false;
}

/**
 * The system monitors that are available on this system.
 *
 * @returns {Array<{name: string, launch: function}>} the launchable monitors
 */
export function getAvailableMonitors() {
    const monitors = [];

    if (GLib.find_program_in_path('gnome-system-monitor')) {
        monitors.push({
            name: _('GNOME System Monitor'),
            launch: () => launchApp('gnome-system-monitor'),
        });
    }

    if (GLib.find_program_in_path('resources')) {
        monitors.push({
            name: _('Resources Monitor'),
            launch: () => launchApp('resources'),
        });
    }

    const missionCenter = GLib.find_program_in_path('mission-center')
        ?? GLib.find_program_in_path('io.missioncenter.MissionCenter');

    if (missionCenter) {
        monitors.push({
            name: _('Mission Center'),
            launch: () => launchApp(missionCenter),
        });
    }

    if (GLib.find_program_in_path('btop')) {
        monitors.push({
            name: _('btop (Terminal)'),
            launch: () => launchTerminal('btop'),
        });
    }

    if (GLib.find_program_in_path('htop')) {
        monitors.push({
            name: _('htop (Terminal)'),
            launch: () => launchTerminal('htop'),
        });
    }

    if (monitors.length === 0) {
        monitors.push({
            name: _('System Monitor'),
            launch: () => launchApp('gnome-system-monitor'),
        });
    }

    return monitors;
}
