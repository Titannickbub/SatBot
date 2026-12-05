const test = require("node:test");
const assert = require("node:assert/strict");

const settingsStore = new Map();
const settingsPath = require.resolve("../functions/groupSettings");
require.cache[settingsPath] = {
    id: settingsPath,
    filename: settingsPath,
    loaded: true,
    exports: {
        loadSettings(platform, chatId) {
            return settingsStore.get(`${platform}:${chatId}`) || { settings: {} };
        },
        saveSettings(platform, chatId, _type, data) {
            settingsStore.set(`${platform}:${chatId}`, data);
        }
    }
};

const autoAccept = require("../functions/autoAccept");

test("WhatsApp keeps existing requests pending at capacity and approves them after a member leaves", async () => {
    const chatId = "whatsapp-limit-test";
    let memberCount = 2;
    const approvals = [];
    const sock = {
        groupRequestParticipantsList: async () => [
            { jid: "old-requester@s.whatsapp.net" },
            { jid: "next-requester@s.whatsapp.net" }
        ],
        groupMetadata: async () => ({ participants: Array(memberCount).fill({}) }),
        groupRequestParticipantsUpdate: async (id, participants, action) => {
            approvals.push({ id, participants, action });
        }
    };

    autoAccept.saveConfig(
        { platform: "whatsapp", chatId },
        { ...autoAccept.defaultConfig(), enabled: true, intervalSeconds: 0, maxMembers: 2 }
    );

    await autoAccept.processWhatsAppPending(sock, chatId);
    assert.deepEqual(approvals, []);

    memberCount = 1;
    await autoAccept.processWhatsAppPending(sock, chatId);
    assert.deepEqual(approvals, [{
        id: chatId,
        participants: ["old-requester@s.whatsapp.net"],
        action: "approve"
    }]);

    memberCount = 1;
    await autoAccept.processWhatsAppPending(sock, chatId);
    assert.deepEqual(approvals, [
        {
            id: chatId,
            participants: ["old-requester@s.whatsapp.net"],
            action: "approve"
        },
        {
            id: chatId,
            participants: ["next-requester@s.whatsapp.net"],
            action: "approve"
        }
    ]);
});

test("Telegram defers a join request at capacity and retries it after a member leaves", async () => {
    const chatId = "telegram-limit-test";
    let memberCount = 1;
    const approvals = [];
    const ctx = {
        chat: { id: chatId },
        chatJoinRequest: {
            chat: { id: chatId },
            from: { id: 42, first_name: "Requester" }
        },
        telegram: {
            getChatMemberCount: async () => memberCount,
            approveChatJoinRequest: async (groupId, userId) => approvals.push([groupId, userId])
        }
    };

    autoAccept.saveConfig(
        { platform: "telegram", chatId, raw: ctx },
        { ...autoAccept.defaultConfig(), enabled: true, intervalSeconds: 0, maxMembers: 1 }
    );

    await autoAccept.approveTelegram(ctx);
    assert.deepEqual(approvals, []);

    memberCount = 0;
    await autoAccept.retryTelegramPending(ctx);
    assert.deepEqual(approvals, [[chatId, 42]]);
});

test("zero member limit leaves capacity unrestricted", () => {
    assert.equal(autoAccept.isMemberLimitReached({ maxMembers: 0 }, 500), false);
});
