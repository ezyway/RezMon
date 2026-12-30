/*
 * The rows used to build the preferences window.
 *
 * Every builder takes the GSettings object it writes to, so that the pages
 * in prefs.js only have to describe what they want to show.
 */
import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import { gettext as _ } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

/**
 * A row with a switch that is bound to a boolean setting.
 *
 * @param {string} title - the row title
 * @param {Gio.Settings} settings - the settings to bind to
 * @param {string} key - the boolean setting key
 * @param {string} [description] - optional subtitle
 * @returns {Adw.SwitchRow}
 */
export function createSwitchRow(title, settings, key, description = null) {
    const row = new Adw.SwitchRow({ title });

    if (description)
        row.subtitle = description;

    settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
    return row;
}

/**
 * A row with a spin button that is bound to an integer setting.
 *
 * @param {string} title - the row title
 * @param {Gio.Settings} settings - the settings to bind to
 * @param {string} key - the integer setting key
 * @param {number} lower - the lowest allowed value
 * @param {number} upper - the highest allowed value
 * @param {number} step - the step between values
 * @returns {Adw.SpinRow}
 */
export function createSpinRow(title, settings, key, lower, upper, step) {
    const adjustment = new Gtk.Adjustment({
        lower,
        upper,
        step_increment: step,
        page_increment: step * 5,
    });

    const row = new Adw.SpinRow({
        title,
        adjustment,
        numeric: true,
    });

    settings.bind(key, row, 'value', Gio.SettingsBindFlags.DEFAULT);
    return row;
}

/**
 * A row with a drop down that picks one of a list of values.
 *
 * @param {string} title - the row title
 * @param {string[]} labels - the labels to show
 * @param {Array<string|number>} values - the values behind the labels
 * @param {function} onChange - called with the chosen value
 * @param {function} getValue - returns the currently stored value
 * @returns {Adw.ComboRow}
 */
export function createComboRow(title, labels, values, onChange, getValue) {
    const row = new Adw.ComboRow({ title });
    const model = new Gtk.StringList();

    for (const label of labels)
        model.append(label);

    row.model = model;

    const selectCurrent = () => {
        const index = values.indexOf(getValue());
        row.selected = index >= 0 ? index : 0;
    };

    selectCurrent();
    row.connect('notify::selected', () => onChange(values[row.selected]));

    return row;
}

/**
 * A row that picks the symbolic icon of a metric.
 *
 * The drop down offers the curated icons and a preview of the current choice
 * is shown next to the title. Choosing the last entry reveals a field where
 * any icon name from the icon theme can be typed.
 *
 * @param {string} title - the row title
 * @param {string} key - the string setting key that holds the icon name
 * @param {Array<[string, string]>} presets - the curated icons
 * @param {string} fallback - the icon name used when the setting is empty
 * @param {Gio.Settings} settings - the settings to write to
 * @returns {{row: Adw.ComboRow, entryRow: Adw.EntryRow, refresh: function}}
 */
export function createIconRow(title, key, presets, fallback, settings) {
    const values = presets.map(([, value]) => value);
    const labels = presets.map(([label]) => label);

    const row = new Adw.ComboRow({ title });
    const model = new Gtk.StringList();

    for (const label of labels)
        model.append(label);

    model.append(_('Custom…'));
    row.model = model;

    const preview = new Gtk.Image({ pixel_size: 20 });
    row.add_suffix(preview);

    const entryRow = new Adw.EntryRow({
        title: `${title} ` + _('(Custom Icon Name)'),
        show_apply_button: true,
    });

    const entryPreview = new Gtk.Image({ pixel_size: 20 });
    entryRow.add_suffix(entryPreview);

    const currentValue = () => settings.get_string(key) || fallback;

    const refresh = () => {
        const value = currentValue();
        const presetIndex = values.indexOf(value);

        preview.icon_name = value;
        entryPreview.icon_name = value;
        entryRow.text = value;

        if (presetIndex >= 0) {
            row.selected = presetIndex;
            entryRow.set_visible(false);
        } else {
            row.selected = values.length;
            entryRow.set_visible(true);
        }
    };

    refresh();

    row.connect('notify::selected', () => {
        if (row.selected >= values.length) {
            entryRow.set_visible(true);
            return;
        }

        settings.set_string(key, values[row.selected]);
        entryRow.set_visible(false);
        refresh();
    });

    entryRow.connect('apply', () => {
        const value = entryRow.text.trim();
        if (value)
            settings.set_string(key, value);

        refresh();
    });

    return { row, entryRow, refresh };
}

/**
 * The rows that let the user reorder the metrics in the panel.
 *
 * @param {Adw.PreferencesGroup} group - the group to fill
 * @param {Gio.Settings} settings - the settings to write to
 * @param {string[]} defaultOrder - the order to fall back to
 * @param {object} labels - the display name of each metric
 * @returns {function} a function that rebuilds the rows
 */
export function createOrderRows(group, settings, defaultOrder, labels) {
    const rows = [];

    const build = () => {
        for (const row of rows)
            group.remove(row);

        rows.length = 0;

        let order = settings.get_strv('metric-order');
        if (!order || order.length === 0)
            order = [...defaultOrder];

        for (const metric of defaultOrder) {
            if (!order.includes(metric))
                order.push(metric);
        }

        order.forEach((metric, index) => {
            const row = new Adw.ActionRow({
                title: `${index + 1}.  ${labels[metric] || metric.toUpperCase()}`,
            });

            const upButton = new Gtk.Button({
                icon_name: 'go-up-symbolic',
                valign: Gtk.Align.CENTER,
                css_classes: ['flat'],
                sensitive: index > 0,
            });

            upButton.connect('clicked', () => {
                const next = [...order];
                [next[index], next[index - 1]] = [next[index - 1], next[index]];
                settings.set_strv('metric-order', next);
                build();
            });

            const downButton = new Gtk.Button({
                icon_name: 'go-down-symbolic',
                valign: Gtk.Align.CENTER,
                css_classes: ['flat'],
                sensitive: index < order.length - 1,
            });

            downButton.connect('clicked', () => {
                const next = [...order];
                [next[index], next[index + 1]] = [next[index + 1], next[index]];
                settings.set_strv('metric-order', next);
                build();
            });

            row.add_suffix(upButton);
            row.add_suffix(downButton);
            group.add(row);
            rows.push(row);
        });

        const resetRow = new Adw.ActionRow({ title: _('Reset to Default Order') });
        const resetButton = new Gtk.Button({
            label: _('Reset'),
            valign: Gtk.Align.CENTER,
        });

        resetButton.connect('clicked', () => {
            settings.set_strv('metric-order', defaultOrder);
            build();
        });

        resetRow.add_suffix(resetButton);
        group.add(resetRow);
        rows.push(resetRow);
    };

    build();
    return build;
}
