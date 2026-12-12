const test = require("node:test");
const assert = require("node:assert/strict");
const owners = require("../functions/owners");
const autoUpdate = require("../functions/autoUpdate");
const restartNotice = require("../functions/restartNotice");

const commandPath = require.resolve("../commands/system/atualizar");

function loadCommand() {
    delete require.cache[commandPath];
    return require(commandPath);
}

test("manual update command is restricted to superusers", async () => {
    const originalIsOwner = owners.isOwner;
    const originalRunUpdater = autoUpdate.runUpdater;
    const originalCreateToken = restartNotice.createToken;
    const originalClearPending = restartNotice.clearPending;
    let replyText = "";

    try {
        owners.isOwner = () => false;
        autoUpdate.runUpdater = () => assert.fail("Updater must not run for non-SU");
        const command = loadCommand();

        await command.execute({
            args: [],
            reply: async (payload) => { replyText = payload.text; }
        });

        assert.match(replyText, /Apenas superusuários/);
    } finally {
        owners.isOwner = originalIsOwner;
        autoUpdate.runUpdater = originalRunUpdater;
        delete require.cache[commandPath];
    }
});

test("manual update command selects stable or beta and restarts after success", async () => {
    const originalIsOwner = owners.isOwner;
    const originalRunUpdater = autoUpdate.runUpdater;
    const originalCreateToken = restartNotice.createToken;
    const originalClearPending = restartNotice.clearPending;
    const originalExit = process.exit;
    const originalUpdateFlag = global.__manualUpdateInProgress;
    const channels = [];
    const replies = [];
    const exitCodes = [];

    try {
        owners.isOwner = () => true;
        autoUpdate.runUpdater = (channel) => channels.push(channel);
        restartNotice.createToken = () => "restart-token";
        restartNotice.clearPending = () => {};
        process.exit = (code) => exitCodes.push(code);
        const command = loadCommand();

        await command.execute({
            args: [],
            reply: async (payload) => { replies.push(payload.text); }
        });
        global.__manualUpdateInProgress = false;
        await command.execute({
            args: ["beta"],
            reply: async (payload) => { replies.push(payload.text); }
        });

        assert.deepEqual(channels, ["main", "beta"]);
        assert.deepEqual(exitCodes, [0, 0]);
        assert.match(replies[0], /atualização estável/);
        assert.match(replies[1], /Atualização concluída/);
        assert.match(replies[2], /beta \(instável\)/);
        assert.match(replies[3], /Atualização concluída/);
    } finally {
        owners.isOwner = originalIsOwner;
        autoUpdate.runUpdater = originalRunUpdater;
        restartNotice.createToken = originalCreateToken;
        restartNotice.clearPending = originalClearPending;
        process.exit = originalExit;
        if (originalUpdateFlag === undefined) {
            delete global.__manualUpdateInProgress;
        } else {
            global.__manualUpdateInProgress = originalUpdateFlag;
        }
        delete require.cache[commandPath];
    }
});

test("manual update command restarts the runner after an updater failure", async () => {
    const originalIsOwner = owners.isOwner;
    const originalRunUpdater = autoUpdate.runUpdater;
    const originalCreateToken = restartNotice.createToken;
    const originalClearPending = restartNotice.clearPending;
    const originalExit = process.exit;
    const originalConsoleError = console.error;
    const originalUpdateFlag = global.__manualUpdateInProgress;
    const replies = [];
    const exitCodes = [];

    try {
        owners.isOwner = () => true;
        autoUpdate.runUpdater = () => { throw new Error("clone failed"); };
        restartNotice.createToken = () => "restart-token";
        restartNotice.clearPending = () => {};
        process.exit = (code) => exitCodes.push(code);
        console.error = () => {};
        const command = loadCommand();

        await command.execute({
            args: [],
            reply: async (payload) => { replies.push(payload.text); }
        });

        assert.deepEqual(exitCodes, [1]);
        assert.match(replies[1], /clone failed/);
    } finally {
        owners.isOwner = originalIsOwner;
        autoUpdate.runUpdater = originalRunUpdater;
        restartNotice.createToken = originalCreateToken;
        restartNotice.clearPending = originalClearPending;
        process.exit = originalExit;
        console.error = originalConsoleError;
        if (originalUpdateFlag === undefined) {
            delete global.__manualUpdateInProgress;
        } else {
            global.__manualUpdateInProgress = originalUpdateFlag;
        }
        delete require.cache[commandPath];
    }
});
