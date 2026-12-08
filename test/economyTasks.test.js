const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const test = require("node:test");
const economy = require("../functions/economy");
const tasksCommand = require("../commands/economia/tarefas");
const profitCommand = require("../commands/economia/lucro");
const dailyClaimCommand = require("../commands/economia/resgatar");
const casinoCommand = require("../commands/economia/cassino");
const { replyWorkActivity } = require("../functions/workActivityReply");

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

test("RPG battle SatCoins are capped by daily stock and resets can be bought after exhaustion", t => {
    const chatId = `rpg-battle-rewards-${process.pid}-${Date.now()}`;
    registerCleanup(t, "whatsapp", chatId);
    const message = createMessage("whatsapp", chatId, "rpg-battle-reward-user");
    economy.getAccount(message).account.balance = 100000;
    const item = economy.getStoreItems().find(entry => entry.key === "rpg_battle");
    assert.equal(item.price, 30000);
    assert.equal(economy.buyStoreItem(message, item.key).reason, "not_ready");

    const rewards = [];
    for (let index = 0; index < economy.RPG_BATTLE_REWARD_STOCK; index += 1) {
        rewards.push(economy.claimRpgBattleReward(message, `battle-${index}`, index === 1 ? 0 : 5000));
    }

    assert.deepEqual(rewards.map(reward => reward.remaining), [4, 3, 2, 1, 0]);
    assert.equal(rewards[1].awarded, true);
    assert.equal(economy.getBalance(message), 120000);
    assert.equal(economy.claimRpgBattleReward(message, "battle-over-limit", 10000).awarded, false);
    assert.equal(economy.claimRpgBattleReward(message, "battle-0", 12000).amount, 5000);
    assert.equal(economy.getBalance(message), 120000);

    const firstReset = economy.buyStoreItem(message, item.key);
    assert.equal(firstReset.purchased, true);
    assert.equal(firstReset.remaining, economy.RPG_BATTLE_REWARD_STOCK);
    assert.equal(firstReset.balance, 90000);
    assert.equal(economy.getDailyProfits(message).profits.rpgBattle, -10000);
    assert.equal(economy.buyStoreItem(message, item.key).reason, "not_ready");

    for (let index = 0; index < economy.RPG_BATTLE_REWARD_STOCK; index += 1) {
        economy.claimRpgBattleReward(message, `reset-battle-${index}`, 0);
    }
    assert.equal(economy.buyStoreItem(message, item.key).purchased, true);
    assert.equal(economy.getBalance(message), 60000);
    assert.equal(economy.getDailyProfits(message).profits.rpgBattle, -40000);
    assert.throws(() => economy.claimRpgBattleReward(message, "invalid-reward", 15001), /inválida/);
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

test("web economy tasks keep their cooldown and completed result in the account", t => {
    const chatId = `web-task-${process.pid}-${Date.now()}`;
    registerCleanup(t, "whatsapp", chatId);
    const message = createMessage("whatsapp", chatId, "web-task-user");
    const started = economy.startWebTask(message, "trabalho", 5000, 1000);

    assert.equal(started.status, "pending");
    assert.equal(started.completesAt, 6000);
    economy.invalidateScope("whatsapp", chatId);
    assert.equal(economy.getWebTaskState(message).id, started.id);

    const conflictingTask = economy.startWebTask(message, "pesca", 5000, 2000);
    assert.equal(conflictingTask.conflict, true);
    assert.equal(conflictingTask.id, started.id);

    const earlyCompletion = economy.completeWebTask(message, started.id, "Resultado", 5999);
    assert.equal(earlyCompletion.reason, "cooldown");
    assert.equal(earlyCompletion.remainingMs, 1);

    const completed = economy.completeWebTask(message, started.id, {
        type: "daily",
        title: "Resgate diário",
        message: "Recompensa recebida.",
        amountFormatted: "20.00💷",
        untrustedField: "ignored"
    }, 6000);
    assert.equal(completed.state.status, "completed");
    assert.deepEqual(economy.getWebTaskState(message).result, {
        type: "daily",
        title: "Resgate diário",
        message: "Recompensa recebida.",
        amountFormatted: "20.00💷"
    });
    assert.equal(economy.completeWebTask(message, started.id, "Outro resultado", 7000).replayed, true);
    assert.deepEqual(economy.getWebTaskState(message).result, completed.state.result);
});

test("casino task persists its wager and reuses the command result flow", async t => {
    const chatId = `web-casino-task-${process.pid}-${Date.now()}`;
    registerCleanup(t, "whatsapp", chatId);
    const message = createMessage("whatsapp", chatId, "web-casino-user");
    const account = economy.getAccount(message).account;
    account.balance = 100000;

    assert.deepEqual(casinoCommand.parseBet(["10.99"]), { valid: true, amount: 1099 });
    assert.equal(casinoCommand.parseBet(["0"]).valid, false);

    const task = economy.startWebTask(message, "cassino", 5000, 1000, { bet: 1099 });
    assert.equal(economy.getWebTaskState(message).bet, 1099);
    assert.throws(() => economy.startWebTask(message, "cassino", 5000, 2000), /Aposta inválida/);

    const results = [];
    message.args = ["10.99"];
    message.onWebTaskResult = result => results.push(result);
    await casinoCommand.execute(message);

    assert.equal(results.length, 1);
    assert.equal(results[0].type, "casino");
    assert.equal(results[0].icon, "🎰");
    assert.equal(typeof results[0].success, "boolean");
    assert.equal(results[0].remaining, economy.MAX_CASINO_PER_DAY - 1);
    assert.equal(economy.getWebTaskState(message).id, task.id);
});

test("basic economy task commands expose structured reward details to the web panel", async t => {
    const chatId = `web-task-result-${process.pid}-${Date.now()}`;
    registerCleanup(t, "whatsapp", chatId);
    const message = createMessage("whatsapp", chatId, "web-task-result-user");
    const results = [];
    message.onWebTaskResult = result => results.push(result);

    await dailyClaimCommand.execute(message);
    assert.equal(results[0].type, "daily");
    assert.equal(results[0].amountFormatted, economy.formatMoney(economy.DAILY_REWARD));
    assert.equal(results[0].success, true);

    await replyWorkActivity(message, {
        title: "PESCA",
        emoji: "🎣",
        status: "Uma boa pescaria.",
        amount: 1500,
        balance: 1500,
        remaining: 1,
        remainingLabel: "Pescarias",
        activityLabel: "pescarias",
        resultLabel: "Resultado",
        resultValue: "Peixe comum",
        xp: 2
    });
    assert.equal(results[1].type, "activity");
    assert.equal(results[1].amountFormatted, economy.formatMoney(1500));
    assert.equal(results[1].resultValue, "Peixe comum");
});

test("daily profit report labels each activity with its matching emoji", async t => {
    const chatId = `daily-profit-${process.pid}-${Date.now()}`;
    registerCleanup(t, "whatsapp", chatId);
    const message = createMessage("whatsapp", chatId, "profit-user");
    const response = await profitCommand.execute(message);

    for (const emoji of ["🎁", "💼", "🎣", "⛏️", "🎰", "📤", "📥", "🥷", "🚨", "⚔️", "🛒", "🔎", "🏦", "📈"]) {
        assert.ok(response.text.includes(emoji), `Expected profit output to include ${emoji}`);
    }
});
