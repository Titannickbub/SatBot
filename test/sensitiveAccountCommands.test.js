const assert = require("node:assert/strict");
const test = require("node:test");
const core = require("../core");
const mergeCommand = require("../commands/contas/conectar/unir_contas");

test("unir_contas is dispatched as sensitive and its arguments are not logged", async () => {
    const functions = core.getFunctions();
    const commands = core.getCommands();
    const previousConfig = functions.config;
    const previousAccounts = functions.centralAccounts;
    const previousCommand = commands.unir_contas;
    const previousStartedAt = core.status.startedAt;
    const previousInitialSetup = core.status.initialSetup;
    const originalLog = console.log;
    const logs = [];
    const replies = [];

    functions.config = { getConfig: () => ({ prefix: "!" }) };
    functions.centralAccounts = {
        getOrCreateByPlatform: async () => ({ id: "central-1" }),
        findByPlatform: () => ({ id: "central-1" }),
        generateMergeCode: async () => ({
            code: "SENSITIVE_CODE",
            expiresAt: "2026-12-10T00:00:00.000Z"
        })
    };
    commands.unir_contas = mergeCommand;
    core.status.startedAt = Date.now();
    core.status.initialSetup = true;
    console.log = (...args) => logs.push(args.join(" "));

    try {
        await core.handleMessage({
            platform: "whatsapp",
            chatId: "user@s.whatsapp.net",
            chatType: "private",
            isPrivate: true,
            userId: "user@s.whatsapp.net",
            text: "!unir_contas código",
            raw: {},
            reply: async payload => replies.push(payload.text)
        });

        assert.ok(replies[0].includes("SENSITIVE_CODE"));
        assert.ok(logs.some(line => line.includes("!unir_contas [dados sensíveis ocultos]")));
        assert.ok(logs.every(line => !line.includes("SENSITIVE_CODE")));
    } finally {
        if (previousConfig) functions.config = previousConfig;
        else delete functions.config;
        if (previousAccounts) functions.centralAccounts = previousAccounts;
        else delete functions.centralAccounts;
        if (previousCommand) commands.unir_contas = previousCommand;
        else delete commands.unir_contas;
        core.status.startedAt = previousStartedAt;
        core.status.initialSetup = previousInitialSetup;
        console.log = originalLog;
    }
});
