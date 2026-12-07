const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const test = require("node:test");
const economy = require("../functions/economy");
const tasksCommand = require("../commands/economia/tarefas");
const profitCommand = require("../commands/economia/lucro");

function createMessage(platform, chatId, userId) {
    return {
        platform,
        chatId,
        chatType: "group",
        guildId: platform === "discord" ? chatId : undefined,
        isPrivate: false,
        userId,
        displayName: userId,
        prefix: "!",
        args: [],
        reply: async payload => payload
    };
}

function registerCleanup(t, platform, chatId) {
    const economyFile = path.join(__dirname, "..", "settings", "economy", `${platform}_${chatId}.json`);
    t.after(async () => {
        economy.invalidateScope(platform, chatId);
        await fs.rm(economyFile, { force: true });
    });
}

test("daily task statuses use the same local-day caps and ignore stale counters", t => {
    const chatId = `daily-task-status-${process.pid}-${Date.now()}`;
    registerCleanup(t, "whatsapp", chatId);
    const message = createMessage("whatsapp", chatId, "status-user");
    const account = economy.getAccount(message).account;
    const today = economy.getLocalDate();

    account.lastClaimDate = today;
    account.workDate = today;
    account.workCount = 1;
    account.fishingDate = today;
    account.fishingCount = 2;
    account.miningDate = "2000-01-01";
    account.miningCount = 2;
    account.casinoDate = today;
    account.casinoCount = 5;
    account.transferDate = today;
    account.transferCount = 3;
    account.robberyDate = today;
    account.robberyCount = 1;

    const statuses = economy.getDailyTaskStatuses(message);
    const byKey = Object.fromEntries(statuses.map(task => [task.key, task]));

    assert.equal(byKey.resgate.available, false);
    assert.equal(byKey.trabalho.remaining, 1);
    assert.equal(byKey.pesca.available, false);
    assert.equal(byKey.mineracao.remaining, 2);
    assert.equal(byKey.cassino.available, false);
    assert.equal(byKey.transferencia.available, false);
    assert.equal(byKey.roubo.remaining, 2);
    assert.ok(statuses.every(task => task.secondsUntilReset > 0));
    assert.ok(statuses.every(task => task.secondsUntilReset === statuses[0].secondsUntilReset));
});

test("task status command formats WhatsApp, Telegram, and Discord responses", async t => {
    assert.ok(tasksCommand.aliases.includes("trabalhos"));

    for (const platform of ["whatsapp", "telegram", "discord"]) {
        const chatId = `daily-task-${platform}-${process.pid}-${Date.now()}`;
        registerCleanup(t, platform, chatId);
        const message = createMessage(platform, chatId, "format-user");
        const response = await tasksCommand.execute(message);

        if (platform === "discord") {
            assert.match(response.embed.title, /Tarefas diárias/);
            assert.equal(response.embed.fields.length, 7);
            assert.ok(response.embed.fields.some(field => field.name === "💼 Trabalho" && field.value.includes("2/2 usos restantes")));
        } else if (platform === "telegram") {
            assert.equal(response.parse_mode, "HTML");
            assert.match(response.text, /<b>📋 TAREFAS DIÁRIAS<\/b>/);
            assert.match(response.text, /💼 Trabalho/);
            assert.match(response.text, /Reset em \d+h \d+m \d+s/);
        } else {
            assert.match(response.text, /\*📋 TAREFAS DIÁRIAS\*/);
            assert.match(response.text, /\*💼 Trabalho\*/);
            assert.match(response.text, /Reset em \d+h \d+m \d+s/);
        }
    }
});

test("daily profit report labels each activity with its matching emoji", async t => {
    const chatId = `daily-profit-${process.pid}-${Date.now()}`;
    registerCleanup(t, "whatsapp", chatId);
    const message = createMessage("whatsapp", chatId, "profit-user");
    const response = await profitCommand.execute(message);

    for (const emoji of ["🎁", "💼", "🎣", "⛏️", "🎰", "📤", "📥", "🥷", "🚨", "🛒", "🔎", "🏦", "📈"]) {
        assert.ok(response.text.includes(emoji), `Expected profit output to include ${emoji}`);
    }
});
