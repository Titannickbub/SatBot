const assert = require("node:assert/strict");
const test = require("node:test");
const send = require("../functions/send");
const suggestionService = require("../functions/suggestionService");
const suggestionCommand = require("../commands/bug");

test("suggestion notifications append a custom message and escape Telegram HTML", async () => {
    const originalSendText = send.text;
    const sentMessages = [];
    send.text = async (...args) => sentMessages.push(args);

    try {
        await suggestionService.notifyAuthor({
            id: 12,
            platform: "whatsapp",
            userId: "123@s.whatsapp.net",
            chatId: "group@g.us"
        }, "accepted", "  Vamos avaliar isso.  ");
        assert.match(sentMessages[0][3], /foi aceita/);
        assert.match(sentMessages[0][3], /\n\nVamos avaliar isso\.$/);

        await suggestionService.notifyAuthor({
            id: 13,
            platform: "telegram",
            userId: "123",
            chatId: "group"
        }, "thanked", "<b>Mensagem</b>");
        assert.match(sentMessages[1][3], /\n\n&lt;b&gt;Mensagem&lt;\/b&gt;$/);
        assert.throws(
            () => suggestionService.normalizeResponseMessage("x".repeat(1001)),
            /até 1000 caracteres/
        );
    } finally {
        send.text = originalSendText;
    }
});

test("bug and suggestion aliases are stored under separate types", async () => {
    const originalSubmit = suggestionService.submit;
    const originalDeliver = suggestionService.deliver;
    const submittedTypes = [];
    suggestionService.submit = async (message, type) => {
        submittedTypes.push(type);
        return { id: submittedTypes.length };
    };
    suggestionService.deliver = async () => ({ sent: false });

    try {
        for (const command of ["bug", "report", "sugestao"]) {
            await suggestionCommand.execute({
                command,
                reply: async payload => payload
            });
        }
        assert.deepEqual(submittedTypes, ["bug", "bug", "suggestion"]);
    } finally {
        suggestionService.submit = originalSubmit;
        suggestionService.deliver = originalDeliver;
    }
});
