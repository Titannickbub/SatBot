const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { createRestartNoticeService } = require("../functions/restartNotice");

test("restart token survives a restart and notifies the original Telegram chat", async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "satbot-restart-notice-"));
    const filePath = path.join(directory, "restart-notice.json");
    const packagePath = path.join(directory, "package.json");
    fs.writeFileSync(packagePath, JSON.stringify({ version: "1.0.0" }));
    let sent;
    const service = createRestartNoticeService({
        filePath,
        packagePath,
        now: () => 1000,
        platformRegistry: () => ({
            telegram: {
                sendText: async (...args) => {
                    sent = args;
                }
            }
        })
    });

    try {
        const token = service.createToken({
            platform: "telegram",
            chatId: "-100123",
            threadId: "77"
        }, "restart");
        assert.equal(service.readPending().token, token);

        assert.equal(await service.notifyPending(), true);
        assert.deepEqual(sent, ["-100123", "77", "✅ Reinicialização concluída. O bot está pronto."]);
        assert.equal(service.readPending(), null);
    } finally {
        fs.rmSync(directory, { recursive: true, force: true });
    }
});

test("restart token reports an update when the package version changed", async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "satbot-restart-update-"));
    const filePath = path.join(directory, "restart-notice.json");
    const packagePath = path.join(directory, "package.json");
    fs.writeFileSync(packagePath, JSON.stringify({ version: "1.0.0" }));
    let sentText = "";
    const service = createRestartNoticeService({
        filePath,
        packagePath,
        now: () => 1000,
        platformRegistry: () => ({
            discord: {
                sendText: async (_chatId, _threadId, text) => {
                    sentText = text;
                }
            }
        })
    });

    try {
        service.createToken({
            platform: "discord",
            chatId: "discord-channel"
        }, "restart");
        fs.writeFileSync(packagePath, JSON.stringify({ version: "1.1.0" }));

        assert.equal(await service.notifyPending(), true);
        assert.match(sentText, /Atualização e reinicialização concluídas/);
    } finally {
        fs.rmSync(directory, { recursive: true, force: true });
    }
});
