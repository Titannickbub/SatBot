const assert = require("node:assert/strict");
const test = require("node:test");
const antiraid = require("../middlewares/antiraid");
const { readAntiRaid } = require("../functions/antiraidHelper");

test("repeated-message threshold follows the configured flood quantity", () => {
    const config = readAntiRaid({
        antiraid: {
            maxMessagesPerWindow: 8,
            repeatedMessageLimit: 4
        }
    });

    assert.equal(config.repeatedMessageLimit, config.maxMessagesPerWindow);
    assert.equal(config.repeatedMessageLimit, 8);
});

test("repeated-message count expires entries outside the configured rolling window", t => {
    const originalNow = Date.now;
    let now = 0;
    Date.now = () => now;
    t.after(() => {
        Date.now = originalNow;
    });

    const settings = { windowSeconds: 12 };
    const message = {
        platform: "whatsapp",
        chatId: "repeat-window-test@g.us",
        userId: "repeat-window-user",
        text: "!trabalhar"
    };

    assert.equal(antiraid.trackRepeatedMessage(message, settings).count, 1);
    now = 6_000;
    assert.equal(antiraid.trackRepeatedMessage(message, settings).count, 2);
    now = 12_000;
    assert.equal(antiraid.trackRepeatedMessage(message, settings).count, 3);
    now = 21_000;
    assert.equal(antiraid.trackRepeatedMessage(message, settings).count, 2);
});

test("repeated-message count reaches the limit when all messages fit in the window", t => {
    const originalNow = Date.now;
    let now = 100_000;
    Date.now = () => now;
    t.after(() => {
        Date.now = originalNow;
    });

    const settings = { windowSeconds: 12 };
    const message = {
        platform: "whatsapp",
        chatId: "repeat-limit-test@g.us",
        userId: "repeat-limit-user",
        text: "!trabalhar"
    };

    assert.equal(antiraid.trackRepeatedMessage(message, settings).count, 1);
    now = 103_000;
    assert.equal(antiraid.trackRepeatedMessage(message, settings).count, 2);
    now = 106_000;
    assert.equal(antiraid.trackRepeatedMessage(message, settings).count, 3);
    now = 111_000;
    assert.equal(antiraid.trackRepeatedMessage(message, settings).count, 4);
});
