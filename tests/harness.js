/*
 * A very small assertion helper, so that the test suite has no dependencies
 * beyond GJS itself.
 */
export class TestRunner {
    constructor(name) {
        this.name = name;
        this.passed = 0;
        this.failed = 0;
        this.failures = [];
    }

    /**
     * @param {string} description - what is being checked
     * @param {*} actual - the value that was produced
     * @param {*} expected - the value it should equal
     */
    equal(description, actual, expected) {
        if (Object.is(actual, expected)) {
            this.passed++;
            return;
        }

        this.failed++;
        this.failures.push(
            `${this.name}: ${description}\n    expected: ${JSON.stringify(expected)}\n    actual:   ${JSON.stringify(actual)}`);
    }

    /**
     * @param {string} description - what is being checked
     * @param {boolean} condition - the condition that has to hold
     */
    ok(description, condition) {
        if (condition) {
            this.passed++;
            return;
        }

        this.failed++;
        this.failures.push(`${this.name}: ${description}\n    expected the condition to hold`);
    }

    /**
     * @param {string} description - what is being checked
     * @param {number} actual - the value that was produced
     * @param {number} expected - the value it should be close to
     * @param {number} [tolerance] - how far the value may differ
     */
    close(description, actual, expected, tolerance = 0.5) {
        if (Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance) {
            this.passed++;
            return;
        }

        this.failed++;
        this.failures.push(
            `${this.name}: ${description}\n    expected: ${expected} (+/- ${tolerance})\n    actual:   ${actual}`);
    }

    report() {
        for (const failure of this.failures)
            print(`FAIL  ${failure}`);

        print(`${this.failed === 0 ? 'ok  ' : 'FAIL'} ${this.name}: ${this.passed} passed, ${this.failed} failed`);
        return this.failed === 0;
    }
}
