const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const test = require("node:test");
const activity = require("../functions/activity");
const economy = require("../functions/economy");
const xp = require("../functions/xp");
const activityCommand = require("../commands/adm/configuracoes/atividade");
const economyCommand = require("../commands/adm/configuracoes/economia");
const xpCommand = require("../commands/adm/configuracoes/xpconfig");

test("counter metadata records creation and reset dates", async () => {
    const guildId = `counter-metadata-${crypto.randomUUID()}`;
    const message = {
        platform: "discord",
        chatId: "channel-1",
        chatType: "group",
        isPrivate: false,
        guildId,
        raw: { guildId },
        userId: "member-1"
    };
    const activityFile = path.join(__dirname, "..", "settings", "activity", `discord_${guildId}.json`);
    const economyFile = path.join(__dirname, "..", "settings", "economy", `discord_${guildId}.json`);
    const xpFile = xp.filePath(message);

    try {
        activity.configure(message, true);
        xp.configure(message, { enabled: true });
        economy.setEnabled(message, true);

        const activityData = activity.load(message);
        const xpData = xp.load(message);
        const economyMetadata = economy.getSystemMetadata(message);
        assert.equal(Number.isNaN(new Date(activityData.createdAt).getTime()), false);
        assert.equal(Number.isNaN(new Date(xpData.createdAt).getTime()), false);
        assert.equal(Number.isNaN(new Date(economyMetadata.createdAt).getTime()), false);
        assert.equal(activityData.resetAt, null);
        assert.equal(xpData.resetAt, null);
        assert.equal(economyMetadata.resetAt, null);

        activity.resetAll(message);
        xp.resetAll(message);
        economy.resetAllBalances(message);

        assert.equal(Number.isNaN(new Date(activity.load(message).resetAt).getTime()), false);
        assert.equal(Number.isNaN(new Date(xp.load(message).resetAt).getTime()), false);
        assert.equal(Number.isNaN(new Date(economy.getSystemMetadata(message).resetAt).getTime()), false);

        const replies = [];
        const statusMessage = {
            ...message,
            args: ["status"],
            prefix: "!",
            sender: { isAdmin: true },
            reply: async ({ text }) => replies.push(text)
        };
        await activityCommand.execute(statusMessage);
        await economyCommand.execute(statusMessage);
        await xpCommand.execute(statusMessage);
        assert.equal(replies.length, 3);
        for (const reply of replies) {
            assert.match(reply, /Contador criado em:/);
            assert.match(reply, /Último reset:/);
        }
    } finally {
        economy.invalidateScope(message.platform, guildId);
        await Promise.all([
            fs.rm(activityFile, { force: true }),
            fs.rm(economyFile, { force: true }),
            fs.rm(xpFile, { force: true })
        ]);
    }
});
