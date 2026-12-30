/*
 * The panel indicator: the row of metrics in the top bar and the dropdown
 * menu with the system overview card.
 */
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import { Button } from 'resource:///org/gnome/shell/ui/panelMenu.js';
import {
    Ornament,
    PopupBaseMenuItem,
    PopupMenuItem,
    PopupSeparatorMenuItem,
    PopupSubMenuMenuItem,
    PopupSwitchMenuItem,
} from 'resource:///org/gnome/shell/ui/popupMenu.js';
import { notify } from 'resource:///org/gnome/shell/ui/main.js';
import { gettext as _ } from 'resource:///org/gnome/shell/extensions/extension.js';

import { updateCPU } from '../metrics/cpu.js';
import { updateGPU } from '../metrics/gpu.js';
import { updateRAM } from '../metrics/ram.js';
import { updateSWAP } from '../metrics/swap.js';
import { updateDisk } from '../metrics/disk.js';
import { updateNET } from '../metrics/net.js';
import { updateBattery } from '../metrics/battery.js';
import { getTopProcesses } from '../metrics/top.js';
import { getCpuInfo } from '../metrics/cpuinfo.js';

import { Dashboard } from './dashboard.js';
import { getAvailableMonitors } from './launchers.js';
import { PowerControl } from './power.js';
import { PERFORMANCE_PRESETS, TurboControl, markerIcon } from './turbo.js';
import { METRICS, formatMetric, readOptions } from './formatters.js';

const DASHBOARD_WIDTH = 360;

const SPACING_PIXELS = {
    small: 4,
    normal: 8,
    wide: 16,
};

/**
 * The name to show for a power profile.
 *
 * @param {string} profile - the profile key
 * @returns {string}
 */
function profileLabel(profile) {
    switch (profile) {
    case 'power-saver':
        return _('Power Saver');
    case 'balanced':
        return _('Balanced');
    case 'performance':
        return _('Performance');
    default:
        return profile;
    }
}

export class RezMonIndicator extends Button {
    constructor(extension, settings) {
        super(0, 'RezMon', false);

        this._extension = extension;
        this._settings = settings;

        // Cancelled when the indicator is destroyed, so that pending reads and
        // subprocesses stop instead of touching widgets that are gone.
        this._cancellable = new Gio.Cancellable();

        // Previous sample counters, owned by the indicator and handed to the
        // metric providers so they can compute rates.
        this._state = {};

        // Latest sample per metric and the top process snapshot.
        this._metrics = {};
        this._topProcesses = null;
        this._cpuInfo = null;

        this._options = null;
        this._icons = {};
        this._metricOrder = [...METRICS];

        this._timeoutId = 0;
        this._settingsChangedId = 0;
        this._requestId = 0;
        this._menuTicks = 0;
        this._interval = 1;
        this._syncingTurbo = false;
        this._turboBusy = false;
        this._turboMarkerState = null;

        this._buildPanel();
        this._buildMenu();

        this._settingsChangedId = this._settings.connect('changed', () => {
            this._reloadSettings();
        });

        this._reloadSettings();

        getCpuInfo(this._cancellable).then(info => {
            if (!this._cancellable.is_cancelled())
                this._cpuInfo = info;
        });

        this._refreshTopProcesses();
        this._updateMetrics();
    }

    _buildPanel() {
        this._box = new St.BoxLayout({
            x_expand: false,
            style: 'margin-right: 12px;',
        });
        this.add_child(this._box);

        this._chips = {};

        for (const metric of METRICS) {
            const icon = new St.Icon({
                icon_size: 15,
                style: 'margin-right: 3px;',
            });

            const label = new St.Label({
                y_align: Clutter.ActorAlign.CENTER,
            });
            label.clutter_text.set_use_markup(true);

            const chip = new St.BoxLayout({ x_expand: false });
            chip.add_child(icon);
            chip.add_child(label);

            // The CPU chip carries a marker for a processor that is not
            // running at full power.
            if (metric === 'cpu') {
                this._turboMarker = new St.Icon({
                    icon_size: 13,
                    style: 'margin-left: 4px;',
                });
                this._turboMarker.hide();
                chip.add_child(this._turboMarker);
            }

            this._box.add_child(chip);

            this._chips[metric] = { icon, label, chip };
        }
    }

    _buildMenu() {
        this.menu.removeAll();

        this._dashboard = new Dashboard();
        this._dashboardItem = new PopupBaseMenuItem({
            reactive: false,
            can_focus: false,
            style_class: 'rezmon-menu-dashboard',
        });
        this._dashboardItem.set_style(
            `width: ${DASHBOARD_WIDTH}px; min-width: ${DASHBOARD_WIDTH}px; max-width: ${DASHBOARD_WIDTH}px;`);
        this._dashboardItem.add_child(this._dashboard.widget);
        this.menu.addMenuItem(this._dashboardItem);

        this.menu.addMenuItem(new PopupSeparatorMenuItem());

        this._buildPowerMenu();
        this._buildTurboMenu();

        for (const monitor of getAvailableMonitors()) {
            const item = new PopupMenuItem(monitor.name);
            item.connect('activate', () => monitor.launch());
            this.menu.addMenuItem(item);
        }

        const settingsItem = new PopupMenuItem(_('Open Settings'));
        settingsItem.connect('activate', () => {
            this._extension.openPreferences();
        });
        this.menu.addMenuItem(settingsItem);

        this.menu.connectObject('open-state-changed', (menu, isOpen) => {
            this._menuTicks = 0;

            if (isOpen) {
                this._updateMetrics();
                this._refreshTopProcesses();
                this._refreshTurboState();
                this._refreshPowerState();
                this._restartLoop(1);
            } else {
                this._restartLoop(this._interval);
            }
        }, this);
    }

    /**
     * Add the power mode control to the menu.
     *
     * The profiles are asked from power-profiles-daemon, so the control is
     * only added when the daemon is there to answer.
     */
    _buildPowerMenu() {
        this._power = new PowerControl();
        this._powerBusy = false;

        this._power.read().then(info => {
            if (!info || this._cancellable.is_cancelled())
                return;

            this._powerItem = new PopupSubMenuMenuItem(_('Power Mode'));
            this._powerItems = new Map();

            for (const profile of info.profiles) {
                const item = new PopupMenuItem(profileLabel(profile));
                item.connect('activate', () => this._setPowerProfile(profile));
                this._powerItem.menu.addMenuItem(item);
                this._powerItems.set(profile, item);
            }

            this._powerActive = info.active;
            this._updatePowerOrnament();

            this.menu.addMenuItem(this._powerItem, 2);
            this.menu.addMenuItem(new PopupSeparatorMenuItem(), 3);
        });
    }

    /**
     * Refresh the power mode that the daemon reports.
     */
    _refreshPowerState() {
        if (!this._powerItem)
            return;

        this._power.read().then(info => {
            if (!info || this._cancellable.is_cancelled())
                return;

            this._powerActive = info.active;
            this._updatePowerOrnament();
        });
    }

    /**
     * Mark the power mode that is in use.
     */
    _updatePowerOrnament() {
        if (!this._powerItems)
            return;

        for (const [profile, item] of this._powerItems)
            item.setOrnament(profile === this._powerActive ? Ornament.CHECK : Ornament.NONE);
    }

    /**
     * Switch to a power mode.
     *
     * @param {string} profile - the profile key to switch to
     */
    _setPowerProfile(profile) {
        if (this._powerBusy)
            return;

        this._powerBusy = true;

        this._power.setActive(profile).then(({ ok, error }) => {
            this._powerBusy = false;

            if (this._cancellable.is_cancelled())
                return;

            if (ok) {
                this._refreshPowerState();
                return;
            }

            notify(_('The power mode was not changed'), error);
        });
    }

    /**
     * Add the turbo boost controls to the menu.
     *
     * The controls are only added on a machine that has them, so the menu
     * looks the same everywhere else.
     */
    _buildTurboMenu() {
        this._turbo = new TurboControl();

        if (!this._turbo.supported)
            return;

        this._turboItem = new PopupSwitchMenuItem(_('Turbo Boost'), false);
        this._turboItem.connect('toggled', (item, enabled) => {
            this._setTurboState(enabled);
        });
        this.menu.addMenuItem(this._turboItem);

        if (this._turbo.hasPerformanceLimit)
            this._buildPerformanceLimitMenu();

        this.menu.addMenuItem(new PopupSeparatorMenuItem());

        this._refreshTurboState();
    }

    /**
     * Add the menu that caps the performance of the processor.
     */
    _buildPerformanceLimitMenu() {
        this._performanceItems = new Map();

        this._performanceItem = new PopupSubMenuMenuItem(_('Maximum Performance'));

        for (const percent of PERFORMANCE_PRESETS) {
            const item = new PopupMenuItem(`${percent}%`);
            item.connect('activate', () => this._setPerformanceLimit(percent));
            this._performanceItem.menu.addMenuItem(item);
            this._performanceItems.set(percent, item);
        }

        this.menu.addMenuItem(this._performanceItem);
    }

    /**
     * Show the state that the kernel reports for the turbo boost and the
     * performance cap.
     */
    _refreshTurboState() {
        if (!this._turboItem)
            return;

        this._turbo.readAll().then(({ turbo, limit }) => {
            if (this._cancellable.is_cancelled())
                return;

            if (turbo !== null) {
                this._syncingTurbo = true;
                this._turboItem.setToggleState(turbo);
                this._syncingTurbo = false;
            }

            this._updateTurboMarker(turbo, limit);
            this._updatePerformanceOrnament(limit);
        });
    }

    /**
     * Mark the CPU chip when the processor is not running at full power.
     *
     * @param {boolean|null} turbo - whether the turbo boost is on
     * @param {number|null} limit - the performance cap, if there is one
     */
    _updateTurboMarker(turbo, limit) {
        if (!this._turboMarker)
            return;

        const icon = markerIcon(turbo, limit);

        if (this._turboMarkerState === icon)
            return;

        this._turboMarkerState = icon;

        if (!icon) {
            this._turboMarker.hide();
            return;
        }

        this._turboMarker.icon_name = icon;
        this._turboMarker.show();
    }

    /**
     * Mark the performance cap that is in use.
     *
     * @param {number|null} limit - the performance cap
     */
    _updatePerformanceOrnament(limit) {
        if (!this._performanceItems)
            return;

        for (const [value, item] of this._performanceItems)
            item.setOrnament(value === limit ? Ornament.CHECK : Ornament.NONE);
    }

    /**
     * Switch the turbo boost on or off.
     *
     * @param {boolean} enabled - whether the turbo boost should be on
     */
    _setTurboState(enabled) {
        // Setting the switch ourselves raises the same signal, and that must
        // not start another write.
        if (this._syncingTurbo || this._turboBusy)
            return;

        this._turboBusy = true;
        this._turboItem.setStatus(_('Waiting for authentication…'));

        this._turbo.writeState(enabled).then(({ ok, error }) => {
            this._turboBusy = false;

            if (this._cancellable.is_cancelled())
                return;

            this._turboItem.setStatus(null);

            if (ok) {
                this._refreshTurboState();
                return;
            }

            // The switch did not change, so it has to be put back.
            this._refreshTurboState();

            notify(_('Turbo Boost was not changed'), error);
        });
    }

    /**
     * Cap the performance of the processor.
     *
     * @param {number} percent - the highest performance the governor may ask
     *                           for, as a percentage
     */
    _setPerformanceLimit(percent) {
        if (this._turboBusy)
            return;

        this._turboBusy = true;

        this._turbo.writePerformanceLimit(percent).then(({ ok, error }) => {
            this._turboBusy = false;

            if (this._cancellable.is_cancelled())
                return;

            if (ok) {
                this._refreshTurboState();
                return;
            }

            notify(_('The performance limit was not changed'), error);
        });
    }

    _reloadSettings() {
        this._options = readOptions(this._settings);
        this._interval = this._settings.get_int('update-interval') || 1;

        for (const metric of METRICS)
            this._icons[metric] = this._settings.get_string(`symbol-${metric}`) || '';

        const savedOrder = this._settings.get_strv('metric-order');
        const order = savedOrder.length > 0 ? [...savedOrder] : [...METRICS];

        for (const metric of METRICS) {
            if (!order.includes(metric))
                order.push(metric);
        }

        this._metricOrder = order.filter(metric => METRICS.includes(metric));

        this._applyPanelStyle();
        this._applyOrder();
        this._updatePanel();

        if (this.menu.isOpen)
            this._restartLoop(1);
        else
            this._restartLoop(this._interval);
    }

    _applyPanelStyle() {
        const size = this._settings.get_int('panel-font-size')
            || (this._options.compact ? 8 : 0);

        let style = 'margin-right: 12px;';
        if (size > 0)
            style += ` font-size: ${size}pt;`;

        this._box.set_style(style);

        const padding = this._options.compact
            ? 2
            : (SPACING_PIXELS[this._options.spacing] ?? SPACING_PIXELS.normal);

        for (const metric of METRICS)
            this._chips[metric].chip.set_style(`padding-right: ${padding}px;`);
    }

    _applyOrder() {
        this._metricOrder.forEach((metric, index) => {
            const chip = this._chips[metric];
            if (chip)
                this._box.set_child_at_index(chip.chip, index);
        });
    }

    _restartLoop(interval) {
        if (this._timeoutId) {
            GLib.Source.remove(this._timeoutId);
            this._timeoutId = null;
        }

        const seconds = Math.max(1, interval || 1);

        this._timeoutId = GLib.timeout_add_seconds(
            GLib.PRIORITY_DEFAULT_IDLE,
            seconds,
            () => {
                if (this.menu.isOpen) {
                    this._menuTicks++;
                    if (this._menuTicks % 3 === 0)
                        this._refreshTopProcesses();
                }

                this._updateMetrics();
                return GLib.SOURCE_CONTINUE;
            });
    }

    async _updateMetrics() {
        const requestId = ++this._requestId;
        const force = this.menu.isOpen;
        const visible = this._options.visible;
        const cancellable = this._cancellable;

        try {
            const [cpu, gpu, ram, swap, disk, net, battery] = await Promise.all([
                force || visible.cpu
                    ? updateCPU(this._state, {
                        usage: this._options.cpu.usage,
                        clock: this._options.cpu.clock,
                        temp: this._options.cpu.temp,
                        force,
                        cancellable,
                    })
                    : null,
                force || visible.gpu
                    ? updateGPU(this._state, {
                        device: this._options.gpuDevice,
                        cancellable,
                    })
                    : null,
                force || visible.ram
                    ? updateRAM(this._state, { cancellable })
                    : null,
                force || visible.swap
                    ? updateSWAP(this._state, {
                        enabled: visible.swap,
                        force,
                        cancellable,
                    })
                    : null,
                force || visible.disk
                    ? updateDisk(this._state, {
                        enabled: visible.disk,
                        read: this._options.disk.read,
                        write: this._options.disk.write,
                        spaceUsed: this._options.disk.spaceUsed,
                        spaceFree: this._options.disk.spaceFree,
                        spacePercent: this._options.disk.spacePercent,
                        force,
                        cancellable,
                    })
                    : null,
                force || visible.net
                    ? updateNET(this._state, {
                        interface: this._options.netInterface,
                        cancellable,
                    })
                    : null,
                force || visible.battery
                    ? updateBattery(this._state, { cancellable })
                    : null,
            ]);

            // A newer update may have started while this one was reading, and
            // the indicator may have been destroyed in the meantime.
            if (requestId !== this._requestId || cancellable.is_cancelled())
                return;

            if (cpu)
                this._metrics.cpu = cpu;
            if (gpu)
                this._metrics.gpu = gpu;
            if (ram)
                this._metrics.ram = ram;
            if (swap)
                this._metrics.swap = swap;
            if (disk)
                this._metrics.disk = disk;
            if (net)
                this._metrics.net = net;
            if (battery)
                this._metrics.battery = battery;

            this._updatePanel();

            // The processor marker follows the state of the turbo boost, so
            // it is only worth reading while the CPU is on the panel.
            if (this._options.visible.cpu)
                this._refreshTurboState();

            if (this.menu.isOpen)
                this._updateDashboard();
        } catch (error) {
            logError(error);
        }
    }

    _updatePanel() {
        const showIcons = this._options.labelStyle === 'symbol'
            || this._options.labelStyle === 'both';

        const summary = [];

        for (const metric of this._metricOrder) {
            const chip = this._chips[metric];
            const enabled = this._options.visible[metric];

            chip.chip.visible = enabled;

            if (!enabled)
                continue;

            const text = formatMetric(metric, this._metrics[metric], this._options);
            chip.label.clutter_text.set_markup(text);

            chip.icon.visible = showIcons;
            chip.icon.icon_name = this._icons[metric];

            if (text)
                summary.push(`${text.replace(/<[^>]*>/g, '')}`);
        }

        this.accessible_name = summary.length > 0 ? summary.join(', ') : 'Resource Monitor';
    }

    _updateDashboard() {
        this._dashboard.update(
            this._metrics,
            this._topProcesses,
            this._options,
            this._icons,
            this._cpuInfo);
    }

    _refreshTopProcesses() {
        getTopProcesses(this._state, { cancellable: this._cancellable }).then(top => {
            if (this._cancellable.is_cancelled())
                return;

            this._topProcesses = top;

            if (this.menu.isOpen)
                this._updateDashboard();
        });
    }

    destroy() {
        if (this._timeoutId) {
            GLib.Source.remove(this._timeoutId);
            this._timeoutId = null;
        }

        this._cancellable.cancel();

        if (this._settingsChangedId) {
            this._settings.disconnect(this._settingsChangedId);
            this._settingsChangedId = null;
        }

        this.menu.disconnectObject(this);
        this._turbo.cancel();
        this._dashboard.destroy();

        super.destroy();
    }
}

GObject.registerClass({ GTypeName: 'RezMonIndicator' }, RezMonIndicator);
