/*
 * RezMon - a resource monitor for the GNOME Shell top panel.
 *
 * Author: AZZlOl
 * GitHub: https://github.com/ezyway/RezMon
 *
 * Credits: Michael Knap - System Monitor Tray Indicator
 *          https://github.com/michaelknap/gnome-system-monitor-indicator
 * License: MIT License
 */
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import { panel } from 'resource:///org/gnome/shell/ui/main.js';

import { RezMonIndicator } from './panel/indicator.js';
import { RezMonQuickSettings } from './panel/quickSettings.js';

const DEFAULT_ICONS = {
    'symbol-cpu': 'utilities-system-monitor-symbolic',
    'symbol-gpu': 'video-display-symbolic',
    'symbol-ram': 'computer-symbolic',
    'symbol-swap': 'media-flash-symbolic',
    'symbol-disk': 'drive-harddisk-symbolic',
    'symbol-net': 'network-wired-symbolic',
    'symbol-battery': 'battery-good-symbolic',
};

export default class RezMonExtension extends Extension {
    enable() {
        this.initTranslations();

        this._settings = this.getSettings();
        this._settingsSignals = [];
        this._clockPlacement = null;

        this._migrateIcons();

        this._indicator = new RezMonIndicator(this, this._settings);

        // Remember where the clock lives before anything moves it, so that it
        // can be put back when the extension is disabled.
        this._captureClockPlacement();

        const position = this._settings.get_string('panel-position') || 'right';
        const priority = this._settings.get_int('panel-priority');

        panel.addToStatusArea('RezMon', this._indicator, priority, position);

        this._quickSettings = new RezMonQuickSettings();
        this._quickSettingsMenuOpenId = 0;

        if (this._quickSettings.quickSettingsItems.length > 0) {
            panel.statusArea.quickSettings.addExternalIndicator(this._quickSettings);

            this._quickSettingsMenuOpenId = panel.statusArea.quickSettings.menu.connect(
                'open-state-changed', (menu, isOpen) => {
                    if (isOpen)
                        this._quickSettings.refresh();
                });
        }

        this._applyClockPlacement();

        this._settingsSignals.push(
            this._settings.connect('changed::panel-position', () => this._applyIndicatorPosition()),
            this._settings.connect('changed::panel-priority', () => this._applyIndicatorPosition()),
            this._settings.connect('changed::reposition-clock', () => this._applyClockPlacement()),
            this._settings.connect('changed::clock-position', () => this._applyClockPlacement()),
        );
    }

    disable() {
        for (const id of this._settingsSignals)
            this._settings.disconnect(id);

        this._settingsSignals = [];

        if (this._quickSettingsMenuOpenId) {
            panel.statusArea.quickSettings.menu.disconnect(this._quickSettingsMenuOpenId);
            this._quickSettingsMenuOpenId = 0;
        }

        if (this._quickSettings) {
            this._quickSettings.quickSettingsItems.forEach(item => item.destroy());
            this._quickSettings.destroy();
            this._quickSettings = null;
        }

        this._restoreClockPlacement();

        this._indicator.destroy();
        this._indicator = null;

        this._settings = null;
    }

    /**
     * Replace metric icons that are not symbolic icon names.
     *
     * Earlier releases stored emoji in these keys, which the panel cannot
     * draw as an icon, so anything that is not an icon name is reset.
     */
    _migrateIcons() {
        for (const [key, fallback] of Object.entries(DEFAULT_ICONS)) {
            const value = this._settings.get_string(key);

            if (!/^[a-z0-9-]+-symbolic$/.test(value))
                this._settings.set_string(key, fallback);
        }
    }

    /**
     * Move the indicator to the panel box the user picked.
     */
    _applyIndicatorPosition() {
        if (!this._indicator?.container)
            return;

        const position = this._settings.get_string('panel-position') || 'right';
        const priority = this._settings.get_int('panel-priority');

        const boxes = {
            left: panel._leftBox,
            center: panel._centerBox,
            right: panel._rightBox,
        };
        const target = boxes[position] ?? panel._rightBox;
        const container = this._indicator.container;
        const current = container.get_parent();

        if (current === target && priority === 0)
            return;

        if (current)
            current.remove_child(container);

        const index = Math.min(Math.max(0, priority), target.get_n_children());
        target.insert_child_at_index(container, index);
    }

    /**
     * Record where the system clock currently sits in the panel.
     */
    _captureClockPlacement() {
        const dateMenu = panel.statusArea.dateMenu;
        const container = dateMenu?.container;

        if (!container)
            return;

        const parent = container.get_parent();
        if (!parent)
            return;

        this._clockPlacement = {
            parent,
            index: parent.get_children().indexOf(container),
        };
    }

    /**
     * Put the system clock back where it was found.
     */
    _restoreClockPlacement() {
        const placement = this._clockPlacement;
        this._clockPlacement = null;

        if (!placement)
            return;

        const dateMenu = panel.statusArea.dateMenu;
        const container = dateMenu?.container;

        if (!container)
            return;

        const current = container.get_parent();
        if (current === placement.parent)
            return;

        if (current)
            current.remove_child(container);

        const index = Math.min(placement.index, placement.parent.get_n_children());
        placement.parent.insert_child_at_index(container, index);
    }

    /**
     * Move the system clock, if the user asked for it.
     *
     * Repositioning the clock is off by default, because it changes a part of
     * the shell that belongs to GNOME rather than to this extension.
     */
    _applyClockPlacement() {
        if (!this._settings.get_boolean('reposition-clock')) {
            this._restoreClockPlacement();
            return;
        }

        if (!this._clockPlacement)
            this._captureClockPlacement();

        const dateMenu = panel.statusArea.dateMenu;
        const container = dateMenu?.container;

        if (!container)
            return;

        const position = this._settings.get_string('clock-position') || 'center';

        const boxes = {
            left: panel._leftBox,
            center: panel._centerBox,
            right: panel._rightBox,
        };
        const target = boxes[position] ?? panel._centerBox;
        const current = container.get_parent();

        if (current === target)
            return;

        if (current)
            current.remove_child(container);

        // On the left the clock goes after the activities button, so that it
        // does not cover it.
        const index = position === 'left' && target.get_n_children() > 0 ? 1 : 0;
        target.insert_child_at_index(container, index);
    }
}
