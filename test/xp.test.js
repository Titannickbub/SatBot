const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const test = require("node:test");
const xp = require("../functions/xp");
const { createRpgGroupStore } = require("../functions/rpgGroupStore");

test("battle rewards use group-local XP and grant ascension only once", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-local-xp-"));
    const groupStore = createRpgGroupStore({
        filePath: path.join(directory, "grupos.json")
    });

    test("the existing local message XP also advances the RPG's group-local ascension", async () => {
        const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-message-xp-"));
        const groupStore = createRpgGroupStore({
            filePath: path.join(directory, "grupos.json")
        });
        await groupStore.init();
        const guildId = `message-xp-${crypto.randomUUID()}`;
        const message = {
            platform: "discord",
            chatId: "channel-1",
            chatType: "group",
            isPrivate: false,
            userId: "message-user",
            centralAccountId: "central-message-user",
            guildId,
            raw: { guildId },
            functions: {
                rpgGroupStore: groupStore,
                centralAccounts: {
                    findByPlatform: () => ({ id: "central-message-user" })
                }
            }
        };
        groupStore.setEnabled(message, true);
        const xpFile = xp.filePath(message);

        try {
            xp.configure(message, { enabled: true });
            for (let count = 0; count < 100; count += 1) {
                await xp.addMessageXp(message);
            }
            assert.equal(xp.getUserById(message, message.userId).xp, 100);
            assert.equal(groupStore.forScope(`discord:${guildId}`)
                .getRpgProfile("central-message-user").ascensao, 1);
        } finally {
            await fs.rm(xpFile, { force: true });
            await fs.rm(directory, { recursive: true, force: true });
        }
    });
    await groupStore.init();
    const guildId = `xp-test-${crypto.randomUUID()}`;
    const message = {
        platform: "discord",
        chatId: "channel-1",
        chatType: "group",
        isPrivate: false,
        userId: "platform-user",
        centralAccountId: "central-user",
        guildId,
        raw: { guildId },
        functions: {
            rpgGroupStore: groupStore,
            centralAccounts: {
                findByPlatform: () => ({ id: "central-user" })
            }
        }
    };
    groupStore.setEnabled(message, true);
    const xpFile = xp.filePath(message);

    try {
        const first = await xp.addRewardXp(message, 100, "battle:test:0");
        assert.equal(first.xp, 100);
        assert.equal(first.level, 2);
        assert.equal(first.levelUps, 1);
        assert.equal(first.alreadyApplied, false);

        const duplicate = await xp.addRewardXp(message, 100, "battle:test:0");
        assert.equal(duplicate.xp, 100);
        assert.equal(duplicate.alreadyApplied, true);
        assert.equal(groupStore.forScope(`discord:${guildId}`)
            .getRpgProfile("central-user").ascensao, 1);

        const otherGroup = { ...message, guildId: `${guildId}-other`, raw: { guildId: `${guildId}-other` } };
        await xp.addRewardXp(otherGroup, 50, "battle:test:0");
        assert.equal(xp.getUserById(otherGroup, message.userId).xp, 50);
        assert.equal(xp.getUserById(message, message.userId).xp, 100);
        assert.equal(groupStore.forScope(`discord:${guildId}-other`)
            .getRpgProfile("central-user").ascensao, 0);
    } finally {
        await fs.rm(xpFile, { force: true });
        await fs.rm(xp.filePath({
            ...message,
            guildId: `${guildId}-other`,
            raw: { guildId: `${guildId}-other` }
        }), { force: true });
        await fs.rm(directory, { recursive: true, force: true });
    }
});
