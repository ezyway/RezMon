/*
 * The symbolic icons that can be picked for each metric.
 *
 * The values are icon names from the icon theme, not characters, so that the
 * panel can draw them as real icons.
 */
import { gettext as _ } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

export const DEFAULT_ICONS = {
    cpu: 'utilities-system-monitor-symbolic',
    gpu: 'video-display-symbolic',
    ram: 'computer-symbolic',
    swap: 'media-flash-symbolic',
    disk: 'drive-harddisk-symbolic',
    net: 'network-wired-symbolic',
    battery: 'battery-good-symbolic',
};

/**
 * The icons offered for a metric.
 *
 * The labels are translated when this is called, which happens after the
 * translations have been set up.
 *
 * @param {string} metric - the metric key
 * @returns {Array<[string, string]>} the label and icon name pairs
 */
export function iconPresets(metric) {
    switch (metric) {
    case 'cpu':
        return [
            [_('System Monitor'), 'utilities-system-monitor-symbolic'],
            [_('Computer'), 'computer-symbolic'],
            [_('Preferences'), 'preferences-system-symbolic'],
            [_('Drive'), 'drive-harddisk-symbolic'],
        ];
    case 'gpu':
        return [
            [_('Video Display'), 'video-display-symbolic'],
            [_('Video Devices'), 'video-devices-symbolic'],
            [_('Camera'), 'device-camera-symbolic'],
            [_('Headphones'), 'multimedia-headphones-symbolic'],
        ];
    case 'ram':
        return [
            [_('Computer'), 'computer-symbolic'],
            [_('Solid State Drive'), 'drive-harddisk-solidstate-symbolic'],
            [_('Flash Memory'), 'media-flash-symbolic'],
            [_('System Monitor'), 'utilities-system-monitor-symbolic'],
        ];
    case 'swap':
        return [
            [_('Flash Memory'), 'media-flash-symbolic'],
            [_('Removable Media'), 'drive-removable-media-symbolic'],
            [_('Edit Paste'), 'edit-paste-symbolic'],
        ];
    case 'disk':
        return [
            [_('Hard Disk'), 'drive-harddisk-symbolic'],
            [_('Removable Media'), 'drive-removable-media-symbolic'],
            [_('Folder'), 'folder-symbolic'],
        ];
    case 'net':
        return [
            [_('Wired Network'), 'network-wired-symbolic'],
            [_('Transmit Receive'), 'network-transmit-receive-symbolic'],
            [_('Workgroup'), 'network-workgroup-symbolic'],
        ];
    case 'battery':
        return [
            [_('Battery'), 'battery-good-symbolic'],
            [_('Charging'), 'battery-full-charging-symbolic'],
            [_('Full'), 'battery-full-symbolic'],
            [_('Low'), 'battery-empty-symbolic'],
        ];
    default:
        return [];
    }
}
