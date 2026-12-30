#!/usr/bin/env gjs -m
/*
 * The RezMon test suite.
 *
 * Run it with "make test" or "gjs -m tests/run.js". The suite only needs GJS,
 * so it runs anywhere the extension itself can be built.
 */
import { run as runFormat } from './test-format.js';
import { run as runFormatters } from './test-formatters.js';
import { run as runMetrics } from './test-metrics.js';
import { run as runTurbo } from './test-turbo.js';

const results = [];

results.push(runFormat());
results.push(runFormatters());
results.push(runTurbo());
results.push(await runMetrics());

const failed = results.filter(ok => !ok).length;

print('');
print(`${results.length - failed}/${results.length} test groups passed`);

if (failed > 0)
    imports.system.exit(1);
