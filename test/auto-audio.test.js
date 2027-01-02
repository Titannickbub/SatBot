const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const groupSettings = require("../functions/groupSettings");
const autoiaHelper = require("../functions/autoiaHelper");
const autorepoHelper = require("../functions/autorepoHelper");
const aiHelper = require("../functions/aiHelper");
const voiceMessage = require("../functions/voiceMessage");
const speechCalls = [];
const originalSendSpeech = voiceMessage.sendSpeech;
voiceMessage.sendSpeech = async (message, text, language) => {
    speechCalls.push({ message, text, language });
};
const autoiaMiddleware = require("../middlewares/autoia");
const autorespostaMiddleware = require("../middlewares/autoresposta");
voiceMessage.sendSpeech = originalSendSpeech;

function createMessage() {
    return {
        platform: "whatsapp",
        chatId: `audio_test_${process.pid}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        isPrivate: false,
        userId: "test-user"
    };
}

test("autoia audio preference persists and survives mode changes", () => {
    const message = createMessage();
    const filePath = path.join(__dirname, "..", "settings", "groups", `waG${message.chatId}.json`);
    try {
        assert.equal(autoiaHelper.getAutoIAAudioEnabled(message), false);
        autoiaHelper.setAutoIAMode(message, "mention");
        autoiaHelper.setAutoIAAudioEnabled(message, true);
        assert.equal(autoiaHelper.getAutoIAAudioEnabled(message), true);

        autoiaHelper.setAutoIAMode(message, "all");
        assert.equal(autoiaHelper.getAutoIAAudioEnabled(message), true);

        autoiaHelper.setAutoIAAudioEnabled(message, false);
        assert.equal(autoiaHelper.getAutoIAAudioEnabled(message), false);
    } finally {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }
});

test("autorepo audio preference persists in the group configuration", () => {
    const message = createMessage();
    const filePath = path.join(
        __dirname,
        "..",
        "settings",
        "autorepo",
        `${autorepoHelper.getChatKey(message)}`
    );
    try {
        const config = autorepoHelper.loadGroup(message);
        assert.equal(config.audioEnabled, false);
        assert.equal(autorepoHelper.saveGroup(message, { ...config, audioEnabled: true }), true);
        assert.equal(autorepoHelper.loadGroup(message).audioEnabled, true);
        assert.equal(autorepoHelper.saveGroup(message, { ...config, audioEnabled: false }), true);
        assert.equal(autorepoHelper.loadGroup(message).audioEnabled, false);
    } finally {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }
});

test("autoia middleware keeps text by default and switches to audio when enabled", async () => {
    const message = createMessage();
    const filePath = path.join(__dirname, "..", "settings", "groups", `waG${message.chatId}.json`);
    const textReplies = [];
    const originalChatAI = aiHelper.chatAI;
    speechCalls.length = 0;
    aiHelper.chatAI = async () => "Olá, mundo! 😊";
    message.prefix = "!";
    message.text = "oi";
    message.reply = async payload => textReplies.push(payload.text);
    message.react = async () => {};

    try {
        autoiaHelper.setAutoIAMode(message, "all");
        assert.equal(await autoiaMiddleware.execute(message), false);
        assert.deepEqual(textReplies, ["Olá, mundo! 😊"]);
        assert.equal(speechCalls.length, 0);

        autoiaHelper.setAutoIAAudioEnabled(message, true);
        assert.equal(await autoiaMiddleware.execute(message), false);
        assert.equal(speechCalls.length, 1);
        assert.equal(speechCalls[0].text, "Olá, mundo! 😊");
        assert.deepEqual(textReplies, ["Olá, mundo! 😊"]);
    } finally {
        aiHelper.chatAI = originalChatAI;
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }
});

test("autorepo middleware sends matching replies through audio when enabled", async () => {
    const message = createMessage();
    const filePath = path.join(
        __dirname,
        "..",
        "settings",
        "autorepo",
        `${autorepoHelper.getChatKey(message)}`
    );
    speechCalls.length = 0;
    message.prefix = "!";
    message.text = "oi";
    message.reply = async () => {};
    message.react = async () => {};

    try {
        const config = autorepoHelper.loadGroup(message);
        assert.equal(autorepoHelper.saveGroup(message, {
            ...config,
            enabled: true,
            audioEnabled: true
        }), true);
        autorepoHelper.addGroupResponse(message, {
            trigger: "oi",
            content: "Olá, mundo! 😊"
        });

        assert.equal(await autorespostaMiddleware.execute(message), false);
        assert.equal(speechCalls.length, 1);
        assert.equal(speechCalls[0].text, "Olá, mundo! 😊");
    } finally {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }
});
