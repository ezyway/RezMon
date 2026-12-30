/*
 * The preferences window of RezMon.
 */
import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import { ExtensionPreferences, gettext as _ } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import { getAvailableInterfaces } from './metrics/net.js';
import {
    createComboRow,
    createIconRow,
    createOrderRows,
    createSpinRow,
    createSwitchRow,
} from './prefs/rows.js';
import { DEFAULT_ICONS, iconPresets } from './prefs/symbols.js';

const METRIC_ORDER = ['cpu', 'gpu', 'ram', 'swap', 'disk', 'net', 'battery'];

export default class RezMonPreferences extends ExtensionPreferences {
    async fillPreferencesWindow(window) {
        this.initTranslations();

        const settings = this.getSettings();

        this._addGeneralPage(window, settings);
        this._addMetricPage(window, settings, _('CPU'), 'utilities-system-monitor-symbolic', 'cpu', [
            [_('Usage %'), 'cpu-usage'],
            [_('Clock'), 'cpu-clock'],
            [_('Temperature'), 'cpu-temp'],
        ]);

        this._addMetricPage(window, settings, _('GPU'), 'video-display-symbolic', 'gpu', [
            [_('Usage %'), 'gpu-usage'],
            [_('Clock'), 'gpu-clock'],
            [_('Temperature'), 'gpu-temp'],
            [_('VRAM Used'), 'gpu-vram-used'],
            [_('VRAM Free'), 'gpu-vram-free'],
            [_('VRAM Percent'), 'gpu-vram-percent'],
        ]);

        this._addMetricPage(window, settings, _('RAM'), 'computer-symbolic', 'ram', [
            [_('Used'), 'ram-used'],
            [_('Free'), 'ram-free'],
            [_('Used %'), 'ram-percent'],
            [_('Free %'), 'ram-free-percent'],
        ]);

        this._addMetricPage(window, settings, _('SWAP'), 'media-flash-symbolic', 'swap', [
            [_('Used'), 'swap-used'],
            [_('Free'), 'swap-free'],
            [_('Used %'), 'swap-percent'],
            [_('Free %'), 'swap-free-percent'],
        ]);

        this._addMetricPage(window, settings, _('Disk'), 'drive-harddisk-symbolic', 'disk', [
            [_('Read Rate'), 'disk-read'],
            [_('Write Rate'), 'disk-write'],
            [_('Space Used'), 'disk-space-used'],
            [_('Space Free'), 'disk-space-free'],
            [_('Space %'), 'disk-space-percent'],
        ]);

        this._addMetricPage(window, settings, _('Battery'), 'battery-good-symbolic', 'battery', [
            [_('Percentage'), 'battery-percent'],
            [_('Time Remaining'), 'battery-time'],
        ]);

        await this._addNetworkPage(window, settings);
        this._addAppearancePage(window, settings);
        this._addMiscPage(window, settings);
    }

    _addGeneralPage(window, settings) {
        const page = new Adw.PreferencesPage({
            title: _('General'),
            icon_name: 'preferences-system-symbolic',
        });
        window.add(page);

        const group = new Adw.PreferencesGroup({ title: _('Toggle Components') });
        page.add(group);

        group.add(createSwitchRow(_('Show CPU'), settings, 'show-cpu'));
        group.add(createSwitchRow(_('Show GPU'), settings, 'show-gpu'));
        group.add(createSwitchRow(_('Show RAM'), settings, 'show-ram'));
        group.add(createSwitchRow(_('Show SWAP'), settings, 'show-swap'));
        group.add(createSwitchRow(_('Show DISK'), settings, 'show-disk'));
        group.add(createSwitchRow(_('Show NET'), settings, 'show-net'));
        group.add(createSwitchRow(_('Show Battery'), settings, 'show-battery'));

        const orderGroup = new Adw.PreferencesGroup({
            title: _('Metric Display Order'),
            description: _('Reorder how the metrics appear in the top panel'),
        });
        page.add(orderGroup);

        createOrderRows(orderGroup, settings, METRIC_ORDER, {
            cpu: _('CPU'),
            gpu: _('GPU'),
            ram: _('RAM'),
            swap: _('SWAP'),
            disk: _('Disk'),
            net: _('Network'),
            battery: _('Battery'),
        });
    }

    _addMetricPage(window, settings, title, iconName, metric, rows) {
        const page = new Adw.PreferencesPage({ title, icon_name: iconName });
        window.add(page);

        const group = new Adw.PreferencesGroup({ title: `${title} Settings` });
        page.add(group);

        for (const [label, key] of rows)
            group.add(createSwitchRow(label, settings, key));
    }

    async _addNetworkPage(window, settings) {
        const page = new Adw.PreferencesPage({
            title: _('Network'),
            icon_name: 'network-workgroup-symbolic',
        });
        window.add(page);

        const group = new Adw.PreferencesGroup({ title: _('Network Settings') });
        page.add(group);

        const interfaces = ['auto'];
        const labels = [_('Auto (Default Route)')];

        for (const name of await getAvailableInterfaces()) {
            interfaces.push(name);
            labels.push(name);
        }

        const saved = settings.get_string('net-interface');
        if (saved && !interfaces.includes(saved)) {
            interfaces.push(saved);
            labels.push(`${saved} ` + _('(Offline)'));
        }

        group.add(createComboRow(
            _('Monitored Interface'),
            labels,
            interfaces,
            value => settings.set_string('net-interface', value),
            () => settings.get_string('net-interface')));

        group.add(createSwitchRow(_('Download'), settings, 'net-down'));
        group.add(createSwitchRow(_('Upload'), settings, 'net-up'));
    }

    _addAppearancePage(window, settings) {
        const page = new Adw.PreferencesPage({
            title: _('Appearance'),
            icon_name: 'preferences-desktop-theme-symbolic',
        });
        window.add(page);

        const group = new Adw.PreferencesGroup({ title: _('Appearance Settings') });
        page.add(group);

        group.add(createComboRow(
            _('Brackets'),
            ['( )', '[ ]', '{ }'],
            ['()', '[]', '{}'],
            value => {
                settings.set_string('b-open', value[0]);
                settings.set_string('b-close', value[1]);
            },
            () => settings.get_string('b-open') + settings.get_string('b-close')));

        group.add(createComboRow(
            _('Delimiter'),
            ['|', '-', '~', '/', '\\', ':', ';', '+', '=', _('space')],
            ['|', '-', '~', '/', '\\', ':', ';', '+', '=', ' '],
            value => settings.set_string('delimiter', value),
            () => settings.get_string('delimiter')));

        group.add(createComboRow(
            _('Spacing'),
            [_('Small'), _('Normal'), _('Wide')],
            ['small', 'normal', 'wide'],
            value => settings.set_string('spacing', value),
            () => settings.get_string('spacing')));

        group.add(createComboRow(
            _('Temperature Unit'),
            [_('Celsius (°C)'), _('Fahrenheit (°F)')],
            ['celsius', 'fahrenheit'],
            value => settings.set_string('temp-unit', value),
            () => settings.get_string('temp-unit')));

        group.add(createComboRow(
            _('Label Style'),
            [
                _('Icons Only'),
                _('Text Only (CPU, GPU, RAM, ...)'),
                _('Icons & Text'),
                _('None (Value Only)'),
            ],
            ['symbol', 'text', 'both', 'none'],
            value => settings.set_string('label-style', value),
            () => settings.get_string('label-style')));

        const fitGroup = new Adw.PreferencesGroup({
            title: _('Panel Fit'),
            description: _('GNOME limits each side of the panel to about half the screen width. Use compact values or a smaller text size to show every metric.'),
        });
        page.add(fitGroup);

        fitGroup.add(createSwitchRow(
            _('Compact Panel (Fit All Metrics)'),
            settings,
            'compact-values',
            _('Abbreviate units, tighten spacing, and use 8 pt text by default so every metric fits within the panel width limit.')));

        fitGroup.add(createSpinRow(
            _('Panel Text Size (pt, 0 = auto)'),
            settings,
            'panel-font-size',
            0, 16, 1));

        const iconGroup = new Adw.PreferencesGroup({
            title: _('Metric Icons'),
            description: _('Pick the icon that marks each metric in the top panel'),
        });
        page.add(iconGroup);

        const iconRows = [];

        for (const metric of METRIC_ORDER) {
            const iconRow = createIconRow(
                `${_('Icon for')} ${metric.toUpperCase()}`,
                `symbol-${metric}`,
                iconPresets(metric),
                DEFAULT_ICONS[metric],
                settings);

            iconGroup.add(iconRow.row);
            iconGroup.add(iconRow.entryRow);
            iconRows.push(iconRow);
        }

        const resetRow = new Adw.ActionRow({
            title: _('Reset Icons to Defaults'),
            subtitle: _('Use the default icon for every metric'),
        });

        const resetButton = new Gtk.Button({
            label: _('Reset'),
            valign: Gtk.Align.CENTER,
            css_classes: ['destructive-action'],
        });

        resetButton.connect('clicked', () => {
            for (const metric of METRIC_ORDER)
                settings.set_string(`symbol-${metric}`, DEFAULT_ICONS[metric]);

            for (const iconRow of iconRows)
                iconRow.refresh();
        });

        resetRow.add_suffix(resetButton);
        iconGroup.add(resetRow);
    }

    _addMiscPage(window, settings) {
        const page = new Adw.PreferencesPage({
            title: _('Misc'),
            icon_name: 'applications-system-symbolic',
        });
        window.add(page);

        const group = new Adw.PreferencesGroup({ title: _('Misc Settings') });
        page.add(group);

        group.add(createComboRow(
            _('Update Interval (sec)'),
            ['1', '2', '3', '4', '5'],
            [1, 2, 3, 4, 5],
            value => settings.set_int('update-interval', value),
            () => settings.get_int('update-interval')));

        const positionGroup = new Adw.PreferencesGroup({
            title: _('Panel Position'),
            description: _('Customize where RezMon sits in the top panel'),
        });
        page.add(positionGroup);

        positionGroup.add(createComboRow(
            _('Panel Position'),
            [_('Right (Default)'), _('Center'), _('Left')],
            ['right', 'center', 'left'],
            value => settings.set_string('panel-position', value),
            () => settings.get_string('panel-position')));

        positionGroup.add(createSpinRow(
            _('Panel Order Index'),
            settings,
            'panel-priority',
            0, 30, 1));

        const clockGroup = new Adw.PreferencesGroup({
            title: _('System Clock Position'),
            description: _('RezMon does not move the clock unless this is turned on.'),
        });
        page.add(clockGroup);

        clockGroup.add(createSwitchRow(
            _('Reposition the System Clock'),
            settings,
            'reposition-clock'));

        clockGroup.add(createComboRow(
            _('Clock Position'),
            [_('Center'), _('Right'), _('Left')],
            ['center', 'right', 'left'],
            value => settings.set_string('clock-position', value),
            () => settings.get_string('clock-position')));

        const alertGroup = new Adw.PreferencesGroup({ title: _('Alert Thresholds') });
        page.add(alertGroup);

        alertGroup.add(createSpinRow(
            _('Usage Warning Threshold (%)'),
            settings,
            'warn-threshold',
            1, 100, 1));

        alertGroup.add(createSpinRow(
            _('Usage Critical Threshold (%)'),
            settings,
            'crit-threshold',
            1, 100, 1));

        alertGroup.add(createSpinRow(
            _('Temperature Warning Threshold (°C)'),
            settings,
            'temp-warn-threshold',
            30, 120, 1));

        alertGroup.add(createSpinRow(
            _('Temperature Critical Threshold (°C)'),
            settings,
            'temp-crit-threshold',
            30, 120, 1));
    }
}
