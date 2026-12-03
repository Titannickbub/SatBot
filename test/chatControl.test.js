const test = require("node:test");
const assert = require("node:assert/strict");
const { isAutoOpenAt, parseIntervals } = require("../functions/chatControl");

test("auto schedule derives the current state from the active interval", () => {
    const config = {
        profiles: [{
            days: [4],
            intervals: parseIntervals("08:00-18:00")
        }]
    };

    assert.equal(isAutoOpenAt(config, new Date(2026, 11, 3, 8, 0)), true);
    assert.equal(isAutoOpenAt(config, new Date(2026, 11, 3, 18, 0)), false);
    assert.equal(isAutoOpenAt(config, new Date(2026, 11, 4, 10, 0)), false);
});

test("auto schedule includes the after-midnight portion of an overnight interval", () => {
    const config = {
        profiles: [{
            days: [5],
            intervals: parseIntervals("22:00-04:00")
        }]
    };

    assert.equal(isAutoOpenAt(config, new Date(2026, 11, 4, 23, 0)), true);
    assert.equal(isAutoOpenAt(config, new Date(2026, 11, 5, 3, 59)), true);
    assert.equal(isAutoOpenAt(config, new Date(2026, 11, 5, 4, 0)), false);
});
