/*
 * The system overview card shown inside the dropdown menu.
 *
 * The card is built from real widgets rather than a single markup string:
 * progress is drawn with the shell's own BarLevel component and the values
 * are updated in place, so refreshing the card does not rebuild the markup
 * on every tick.
 */
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import { BarLevel } from 'resource:///org/gnome/shell/ui/barLevel.js';

import { gettext as _ } from 'resource:///org/gnome/shell/extensions/extension.js';

import { verticalBoxProps } from '../utils/compat.js';
import { clampPercent, formatDiskSpace, formatMemory, formatRateText } from '../utils/format.js';
import { formatBatteryTime, formatTemperature } from './formatters.js';

const ROW_WIDTH = 360;
const BAR_WIDTH = 92;
const NAME_WIDTH = 74;
const PROCESS_COUNT = 3;

const BAR_ROWS = ['cpu', 'ram', 'swap', 'gpu', 'disk', 'battery'];

/**
 * One labelled metric row: icon, name, progress bar and value.
 */
class DashboardRow {
    /**
     * @param {string} name - the metric name
     * @param {boolean} withBar - whether the row shows a progress bar
     */
    constructor(name, withBar) {
        this._box = new St.BoxLayout({
            x_expand: true,
            style: 'spacing: 6px;',
        });

        this._icon = new St.Icon({
            icon_size: 14,
            style: 'padding-top: 1px;',
        });
        this._box.add_child(this._icon);

        this._name = new St.Label({
            text: name,
            style: `width: ${NAME_WIDTH}px;`,
            x_align: Clutter.ActorAlign.START,
        });
        this._box.add_child(this._name);

        if (withBar) {
            this._bar = new BarLevel({
                value: 0,
                style: `width: ${BAR_WIDTH}px; height: 8px;`,
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
            });
            this._box.add_child(this._bar);
        }

        this._value = new St.Label({
            style: 'x-expand: true;',
            x_align: Clutter.ActorAlign.START,
        });
        this._value.clutter_text.set_use_markup(true);
        this._box.add_child(this._value);
    }

    get widget() {
        return this._box;
    }

    /**
     * @param {string} iconName - symbolic icon name for the metric
     */
    setIcon(iconName) {
        this._icon.icon_name = iconName;
    }

    /**
     * @param {string} text - the value, as Pango markup
     */
    setValue(text) {
        this._value.clutter_text.set_markup(text);
    }

    /**
     * @param {number} percent - how full the bar should be
     */
    setPercent(percent) {
        if (this._bar)
            this._bar.value = clampPercent(percent) / 100;
    }

    /**
     * @param {boolean} visible - whether the row is shown
     */
    setVisible(visible) {
        this._box.visible = visible;
    }
}

export class Dashboard {
    constructor() {
        this._box = new St.BoxLayout({
            ...verticalBoxProps(),
            style: `padding: 6px 10px; width: ${ROW_WIDTH}px;`,
            x_expand: true,
        });

        this._title = new St.Label({
            text: '<b><big>System Status Overview</big></b>',
        });
        this._title.clutter_text.set_use_markup(true);
        this._box.add_child(this._title);

        this._subtitle = new St.Label({
            style: 'padding-bottom: 4px;',
        });
        this._subtitle.clutter_text.set_use_markup(true);
        this._box.add_child(this._subtitle);

        this._rows = {};
        for (const metric of BAR_ROWS) {
            const row = new DashboardRow(metric.toUpperCase(), true);
            this._rows[metric] = row;
            this._box.add_child(row.widget);
        }

        this._netRow = new DashboardRow('NETWORK', false);
        this._rows.net = this._netRow;
        this._box.add_child(this._netRow.widget);

        this._processTitle = new St.Label({
            text: '<b>Active Processes</b>',
            style: 'padding-top: 6px;',
        });
        this._processTitle.clutter_text.set_use_markup(true);
        this._box.add_child(this._processTitle);

        this._processHeaders = {};
        this._processLabels = {};

        for (const kind of ['cpu', 'mem']) {
            const header = new St.Label({
                text: kind === 'cpu'
                    ? '<span alpha="70%">Top CPU:</span>'
                    : '<span alpha="70%">Top Memory:</span>',
            });
            header.clutter_text.set_use_markup(true);
            this._box.add_child(header);
            this._processHeaders[kind] = header;

            const labels = [];
            for (let i = 0; i < PROCESS_COUNT; i++) {
                const label = new St.Label({ style: 'font-family: monospace;' });
                label.clutter_text.set_use_markup(true);
                this._box.add_child(label);
                labels.push(label);
            }
            this._processLabels[kind] = labels;
        }
    }

    get widget() {
        return this._box;
    }

    /**
     * Refresh the card with the latest samples.
     *
     * @param {object} metrics - the latest sample per metric
     * @param {object|null} topProcesses - the top CPU and memory consumers
     * @param {object} options - the panel options
     * @param {object} icons - the symbolic icon name per metric
     * @param {object} cpuInfo - the CPU model name and core count
     */
    update(metrics, topProcesses, options, icons, cpuInfo) {
        for (const metric of BAR_ROWS)
            this._rows[metric].setIcon(icons[metric] || '');

        this._netRow.setIcon(icons.net || '');

        const model = cpuInfo?.model || 'CPU';
        this._subtitle.clutter_text.set_markup(`<span alpha="70%">${GLib.markup_escape_text(model, -1)}</span>`);

        this._updateCpu(metrics.cpu, options);
        this._updateRam(metrics.ram);
        this._updateSwap(metrics.swap);
        this._updateGpu(metrics.gpu, options);
        this._updateDisk(metrics.disk);
        this._updateBattery(metrics.battery);
        this._updateNet(metrics.net);
        this._updateProcesses(topProcesses);
    }

    _updateCpu(cpu, options) {
        const row = this._rows.cpu;
        row.setPercent(cpu?.usage ?? 0);

        const parts = [];
        if (Number.isFinite(cpu?.usage))
            parts.push(`${Math.round(cpu.usage)}%`);

        if (Number.isFinite(cpu?.clock))
            parts.push(`${cpu.clock.toFixed(2)} GHz`);

        const temperature = formatTemperature(cpu?.temp, options);
        if (temperature)
            parts.push(temperature);

        row.setValue(parts.join(' │ '));
    }

    _updateRam(ram) {
        const row = this._rows.ram;
        row.setPercent(ram?.percent ?? 0);

        if (!ram) {
            row.setValue('');
            return;
        }

        const used = formatMemory(ram.used);
        const total = formatMemory(ram.used + ram.free);
        const free = formatMemory(ram.free);
        const parts = [`<b>${used}</b> / ${total}`];

        if (Number.isFinite(ram.freePercent))
            parts.push(`<b>${Math.round(ram.freePercent)}%</b> free`);

        row.setValue(`${parts.join(' ')} (<span alpha="70%">Free: ${free}</span>)`);
    }

    _updateSwap(swap) {
        const row = this._rows.swap;
        row.setVisible(!!swap?.hasSwap);

        if (!swap?.hasSwap) {
            row.setValue('');
            return;
        }

        row.setPercent(swap.percent);
        const used = formatMemory(swap.used);
        const total = formatMemory(swap.used + swap.free);
        const parts = [`<b>${used}</b> / ${total}`];

        if (Number.isFinite(swap.freePercent))
            parts.push(`<b>${Math.round(swap.freePercent)}%</b> free`);

        row.setValue(parts.join(' '));
    }

    _updateGpu(gpu, options) {
        const row = this._rows.gpu;
        row.setVisible(!!gpu);
        row.setPercent(gpu?.usage ?? 0);

        if (!gpu) {
            row.setValue('');
            return;
        }

        if (gpu.sleeping) {
            row.setValue('Sleep');
            return;
        }

        const parts = [];
        if (Number.isFinite(gpu.usage))
            parts.push(`${Math.round(gpu.usage)}%`);

        const temperature = formatTemperature(gpu.temp, options);
        if (temperature)
            parts.push(temperature);

        if (Number.isFinite(gpu.vramUsed))
            parts.push(`VRAM: <b>${gpu.vramUsed.toFixed(1)}G</b>`);

        row.setValue(parts.join(' │ '));
    }

    _updateDisk(disk) {
        const row = this._rows.disk;
        row.setVisible(!!disk);
        row.setPercent(disk?.spacePercent ?? 0);

        if (!disk) {
            row.setValue('');
            return;
        }

        const used = formatDiskSpace(disk.spaceUsed || 0);
        const total = formatDiskSpace((disk.spaceUsed || 0) + (disk.spaceFree || 0));
        const read = formatRateText(disk.read || 0);
        const write = formatRateText(disk.write || 0);
        row.setValue(`<b>${used}</b> / ${total} │ R ${read} W ${write}`);
    }

    _updateNet(net) {
        const row = this._rows.net;
        row.setVisible(!!net);

        if (!net) {
            row.setValue('');
            return;
        }

        const down = formatRateText(net.down || 0);
        const up = formatRateText(net.up || 0);
        const iface = net.interface || 'Active';
        row.setValue(`${iface} ↓ <b>${down}</b> │ ↑ <b>${up}</b>`);
    }

    _updateBattery(battery) {
        const row = this._rows.battery;
        row.setVisible(!!battery);
        row.setPercent(battery?.percent ?? 0);

        if (!battery) {
            row.setValue('');
            return;
        }

        const parts = [`<b>${Math.round(battery.percent)}%</b>`];
        const time = formatBatteryTime(battery);

        if (time)
            parts.push(time);
        else if (battery.state === 'charging')
            parts.push(_('Charging'));
        else if (battery.state === 'full')
            parts.push(_('Full'));

        row.setValue(parts.join(' │ '));
    }

    _updateProcesses(topProcesses) {
        const lists = {
            cpu: topProcesses?.topCpu ?? [],
            mem: topProcesses?.topMem ?? [],
        };

        for (const kind of ['cpu', 'mem']) {
            const entries = lists[kind];
            const labels = this._processLabels[kind];

            this._processHeaders[kind].visible = entries.length > 0;

            for (let i = 0; i < PROCESS_COUNT; i++) {
                const label = labels[i];
                const entry = entries[i];

                if (!entry) {
                    label.visible = false;
                    continue;
                }

                const name = entry.name.length > 18
                    ? `${entry.name.substring(0, 17)}…`
                    : entry.name;
                const paddedName = name.padEnd(19, ' ');
                const value = kind === 'cpu'
                    ? `${Math.round(entry.cpu)}%`.padStart(4, ' ')
                    : `${entry.mem.toFixed(1)}%`.padStart(5, ' ');

                label.visible = true;
                label.clutter_text.set_markup(
                    `• ${GLib.markup_escape_text(paddedName, -1)} <b>${value}</b>`);
            }
        }
    }

    destroy() {
        this._box.destroy_all_children();
    }
}
