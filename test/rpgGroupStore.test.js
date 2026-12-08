const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { createRpgGroupStore } = require("../functions/rpgGroupStore");

test("RPG progress and settings are isolated by group and survive restart", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-rpg-groups-"));
    const filePath = path.join(directory, "grupos.json");
    const firstGroup = {
        platform: "whatsapp",
        chatId: "group-a@g.us",
        chatType: "group",
        isPrivate: false
    };
    const secondGroup = { ...firstGroup, chatId: "group-b@g.us" };
    const store = createRpgGroupStore({ filePath });
    await store.init();

    try {
        const firstScope = store.getGroupKey(firstGroup);
        const secondScope = store.getGroupKey(secondGroup);
        await store.forScope(firstScope).updateRpgProfile("player-1", profile => {
            profile.initialCharacterId = 7;
            profile.characters.push({
                characterId: 7,
                level: 1,
                learnedMoveIds: [2]
            });
            return profile;
        });
        store.setEnabled(firstGroup, true);

        const firstProfile = store.forScope(firstScope).getRpgProfile("player-1");
        assert.equal(firstProfile.initialCharacterId, 7);
        assert.deepEqual(firstProfile.characters[0].forgottenMoveIds, []);
        assert.deepEqual(firstProfile.characters[0].pendingMoveNoticeIds, []);
        assert.equal(firstProfile.rpgCurrency, undefined);
        assert.equal(firstProfile.globalCurrency, undefined);
        assert.equal(store.forScope(secondScope).getRpgProfile("player-1").initialCharacterId, null);
        assert.equal(store.isEnabled(firstGroup), true);
        assert.equal(store.isEnabled(secondGroup), false);

        const restarted = createRpgGroupStore({ filePath });
        await restarted.init();
        assert.equal(restarted.forScope(firstScope).getRpgProfile("player-1").characters[0].characterId, 7);
        assert.equal(restarted.forScope(secondScope).getRpgProfile("player-1").characters.length, 0);
        assert.equal(restarted.isEnabled(firstGroup), true);
        assert.equal(restarted.isEnabled(secondGroup), false);
    } finally {
        await fs.rm(directory, { recursive: true, force: true });
    }
});

test("Discord RPG data is keyed to the server rather than individual channels", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-rpg-server-"));
    const store = createRpgGroupStore({ filePath: path.join(directory, "grupos.json") });
    await store.init();
    const firstChannel = {
        platform: "discord",
        chatId: "channel-1",
        guildId: "guild-1",
        raw: { guildId: "guild-1" }
    };
    const secondChannel = { ...firstChannel, chatId: "channel-2" };

    try {
        assert.equal(store.getGroupKey(firstChannel), store.getGroupKey(secondChannel));
    } finally {
        await fs.rm(directory, { recursive: true, force: true });
    }
});

test("rpgconfig lets group admins inspect and toggle the local RPG", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-rpg-config-"));
    const store = createRpgGroupStore({ filePath: path.join(directory, "grupos.json") });
    await store.init();
    const message = {
        platform: "whatsapp",
        chatId: "config-group@g.us",
        chatType: "group",
        isPrivate: false,
        sender: { isAdmin: true },
        args: ["status"],
        functions: { rpgGroupStore: store },
        reply: async payload => payload
    };
    const command = require("../commands/adm/rpg/rpgconfig");

    try {
        assert.match((await command.execute(message)).text, /RPG: desativado/);
        message.args = ["desativar"];
        assert.match((await command.execute(message)).text, /RPG desativado/);
        assert.equal(store.isEnabled(message), false);
        message.args = ["ativar"];
        await command.execute(message);
        assert.equal(store.isEnabled(message), true);
    } finally {
        await fs.rm(directory, { recursive: true, force: true });
    }
});
