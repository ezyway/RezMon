/*
 * Tests for the turbo boost switch.
 */
import { TestRunner } from './harness.js';
import { KNOBS, TurboControl } from '../src/panel/turbo.js';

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

    return t.report();
}
