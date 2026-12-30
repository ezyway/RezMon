/*
 * The Quick Settings tile for the turbo boost.
 *
 * The tile is an ordinary Quick Settings toggle: it shows whether the turbo
 * boost is on and switches it when clicked, through the same TurboControl the
 * extension menu uses. It is only added on a machine that has the attribute
 * for it, so machines without one do not get an empty indicator.
 */
import GObject from 'gi://GObject';

import {
    QuickToggle,
    SystemIndicator,
} from 'resource:///org/gnome/shell/ui/quickSettings.js';
import { notify } from 'resource:///org/gnome/shell/ui/main.js';
import { gettext as _ } from 'resource:///org/gnome/shell/extensions/extension.js';

import { TurboControl } from './turbo.js';

const TurboToggle = GObject.registerClass(
class TurboToggle extends QuickToggle {
    _init() {
        super._init({
            title: _('Turbo Boost'),
            iconName: 'utilities-system-monitor-symbolic',
        });

        this._turbo = new TurboControl();
        this._busy = false;

        this.connect('clicked', () => this._onClicked());

        this.refresh();
    }

    _onClicked() {
        // A write is still waiting for the password, so the state is not ours
        // to change yet.
        if (this._busy)
            return;

        this._busy = true;

        this._turbo.writeState(!this.checked).then(({ ok, error }) => {
            this._busy = false;

            if (!ok)
                notify(_('Turbo Boost was not changed'), error);

            // Read the state back, so the tile shows what the kernel really
            // does, whether the write worked or not.
            this.refresh();
        });
    }

    /**
     * Read the state of the turbo boost and show it.
     */
    refresh() {
        this._turbo.readState().then(state => {
            if (state !== null)
                this.set({ checked: state });
        });
    }
});

export const RezMonQuickSettings = GObject.registerClass(
class RezMonQuickSettings extends SystemIndicator {
    constructor() {
        super();

        this._turbo = new TurboControl();

        if (this._turbo.supported) {
            this._toggle = new TurboToggle();
            this.quickSettingsItems.push(this._toggle);
        }
    }

    /**
     * Read the state of the turbo boost again.
     */
    refresh() {
        if (this._toggle)
            this._toggle.refresh();
    }
});
