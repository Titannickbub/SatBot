const assert = require("node:assert/strict");
const test = require("node:test");
const { getIncomingLogScope, formatIncomingLog } = require("../core");

test("incoming log scope includes only group or server name and ID", () => {
    assert.equal(getIncomingLogScope({
        platform: "whatsapp",
        chatId: "123@g.us",
        groupName: "Grupo SatBot",
        chatType: "group",
        isPrivate: false
    }), "Grupo SatBot (123@g.us)");

    assert.equal(getIncomingLogScope({
        platform: "discord",
        chatId: "channel-id",
        chatType: "group",
        isPrivate: false,
        raw: {
            guild: { id: "guild-id", name: "Servidor SatBot" },
            channel: { id: "channel-id", name: "categoria-canal" }
        }
    }), "Servidor SatBot (guild-id)");

    assert.equal(getIncomingLogScope({
        platform: "telegram",
        chatId: "-100123",
        threadId: "42",
        chatType: "supergroup",
        isPrivate: false,
        raw: {
            chat: { id: -100123, title: "Grupo Telegram" },
            message: { message_thread_id: 42 }
        }
    }), "Grupo Telegram (-100123)");

    assert.equal(getIncomingLogScope({
        platform: "whatsapp",
        chatId: "user@s.whatsapp.net",
        chatType: "private",
        isPrivate: true
    }), null);
});

test("incoming log follows platform, scope, user, media and text order", () => {
    const message = {
        platform: "whatsapp",
        chatId: "123@g.us",
        groupName: "Grupo SatBot",
        chatType: "group",
        isPrivate: false,
        username: "mente",
        userId: "150835543703683@lid"
    };

    assert.equal(
        formatIncomingLog(message, "Ata", "image"),
        "📩[whatsapp] [Grupo SatBot (123@g.us)] mente (150835543703683@lid) [mídia: image]: Ata"
    );

    assert.equal(
        formatIncomingLog({ ...message, isPrivate: true, chatType: "private" }, "Olá", null),
        "📩[whatsapp] mente (150835543703683@lid): Olá"
    );
});
