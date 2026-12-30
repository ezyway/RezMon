/*
 * Tests for the turbo boost switch.
 */
import { TestRunner } from './harness.js';
import {
    KNOBS,
    PERFORMANCE_LIMITED_ICON,
    PERFORMANCE_PRESETS,
    TURBO_OFF_ICON,
    TurboControl,
    markerIcon,
} from '../src/panel/turbo.js';

export function run() {
    const t = new TestRunner('panel/turbo.js');

    // The list of attributes has to cover the two drivers that expose the
    // turbo boost, and every one of them has to say which value turns it on.
    t.ok('there is at least one knob', KNOBS.length > 0);

    for (const knob of KNOBS) {
        t.ok(`${knob.path} has an on value`, typeof knob.on === 'string' && knob.on.length > 0);
        t.ok(`${knob.path} has an off value`, typeof knob.off === 'string' && knob.off.length > 0);
        t.ok(`${knob.path} uses different values for on and off`, knob.on !== knob.off);
        t.ok(`${knob.path} is an absolute path`, knob.path.startsWith('/'));
        t.ok(`${knob.path} is inside sysfs`, knob.path.startsWith('/sys/'));
    }

    // intel_pstate counts the turbo down, the generic driver counts it up.
    const noTurbo = KNOBS.find(knob => knob.path.endsWith('no_turbo'));
    const boost = KNOBS.find(knob => knob.path.endsWith('/boost'));
    t.ok('the intel_pstate knob is known', noTurbo !== undefined);
    t.ok('the cpufreq knob is known', boost !== undefined);
    t.equal('no_turbo is turned off with a one', noTurbo.off, '1');
    t.equal('no_turbo is turned on with a zero', noTurbo.on, '0');
    t.equal('boost is turned on with a one', boost.on, '1');
    t.equal('boost is turned off with a zero', boost.off, '0');

    // Reading the state of a machine that has the knob.
    const control = new TurboControl();
    t.ok('the machine reports whether it has a turbo boost',
        typeof control.supported === 'boolean');

    if (control.supported) {
        const knob = control.detect();
        t.ok('a knob was found', knob !== null);
        t.equal('the same knob is found twice', control.detect(), knob);
    } else {
        t.equal('no knob is found on a machine without one', control.detect(), null);
    }

    // The marker in the panel
    t.equal('a processor at full power is not marked', markerIcon(true, 100), null);
    t.equal('a processor at full power without a cap is not marked',
        markerIcon(true, null), null);
    t.equal('a processor with the turbo off is marked', markerIcon(false, null), TURBO_OFF_ICON);
    t.equal('a capped processor is marked', markerIcon(true, 50), PERFORMANCE_LIMITED_ICON);
    t.equal('the turbo off wins over the cap', markerIcon(false, 50), TURBO_OFF_ICON);
    t.equal('a cap of a hundred is not a limit', markerIcon(true, 100), null);
    t.equal('an unknown state is not marked', markerIcon(null, null), null);
    t.ok('the two markers are different icons', TURBO_OFF_ICON !== PERFORMANCE_LIMITED_ICON);

    // The performance presets
    t.ok('the presets start at the full performance', PERFORMANCE_PRESETS[0] === 100);
    t.ok('the presets go down from there',
        PERFORMANCE_PRESETS.every((value, index) => index === 0 || value < PERFORMANCE_PRESETS[index - 1]));
    t.ok('the presets stay in a sensible range',
        PERFORMANCE_PRESETS.every(value => value > 0 && value <= 100));

    return t.report();
}
