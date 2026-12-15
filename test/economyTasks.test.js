const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const test = require("node:test");
const economy = require("../functions/economy");
const config = require("../functions/config");
const tasksCommand = require("../commands/economia/tarefas");
const profitCommand = require("../commands/economia/lucro");
const dailyClaimCommand = require("../commands/economia/resgatar");
const casinoCommand = require("../commands/economia/cassino");
const workCommand = require("../commands/economia/trabalhar");
const economyTaskFlow = require("../functions/economyTaskFlow");
const antispamMiddleware = require("../middlewares/antispam");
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
            assert.equal(
                response.components.reduce((count, row) => count + row.components.length, 0),
                5
            );
            assert.equal(
                response.components[0].components[1].data.custom_id,
                `tarefas:run:${message.userId}:trabalho`
            );
        } else if (platform === "telegram") {
            assert.equal(response.parse_mode, "HTML");
            assert.match(response.text, /<b>📋 TAREFAS DIÁRIAS<\/b>/);
            assert.match(response.text, /💼 Trabalho/);
            assert.match(response.text, /Reset em \d+h \d+m \d+s/);
            assert.equal(
                response.reply_markup.inline_keyboard.reduce((count, row) => count + row.length, 0),
                5
            );
            assert.equal(
                response.reply_markup.inline_keyboard[0][1].callback_data,
                `tarefas:run:${message.userId}:trabalho`
            );
        } else {
            assert.match(response.text, /\*📋 TAREFAS DIÁRIAS\*/);
            assert.match(response.text, /\*💼 Trabalho\*/);
            assert.match(response.text, /Reset em \d+h \d+m \d+s/);
            assert.doesNotMatch(response.text, /Para iniciar|resultado chega/);
        }
    }
});

test("task buttons cannot be used by a different member", async () => {
    let response;
    const handled = await tasksCommand.handleInteraction(
        {
            customId: "tarefas:run:task-owner:trabalho",
            reply: async payload => {
                response = payload;
                return payload;
            }
        },
        { platform: "discord", userId: "another-member" }
    );

    assert.equal(handled, true);
    assert.equal(response.ephemeral, true);
    assert.match(response.content, /pertence a outra pessoa/i);
});

test("work result messages include a same-task repeat button on Telegram and Discord", async () => {
    for (const platform of ["telegram", "discord"]) {
        const message = createMessage(
            platform,
            `repeat-task-${platform}-${process.pid}-${Date.now()}`,
            "repeat-task-user"
        );
        message.taskAction = "trabalho";
        const response = await replyWorkActivity(message, {
            title: "TRABALHO",
            emoji: "💼",
            status: "Você trabalhou.",
            amount: 100,
            balance: 100,
            remaining: 1,
            remainingLabel: "Trabalhos",
            activityLabel: "trabalhos"
        });

        if (platform === "discord") {
            assert.equal(
                response.components[0].components[0].data.custom_id,
                `tarefas:run:${message.userId}:trabalho`
            );
            assert.equal(
                response.components[0].components[0].data.label,
                "Trabalhar de novo"
            );
        } else {
            assert.equal(
                response.reply_markup.inline_keyboard[0][0].callback_data,
                `tarefas:run:${message.userId}:trabalho`
            );
            assert.match(response.reply_markup.inline_keyboard[0][0].text, /Trabalhar de novo/);
        }
    }
});

test("work commands wait 5 seconds and execute once before antispam cooldown ends", async t => {
    const chatId = `scheduled-task-${process.pid}-${Date.now()}`;
    registerCleanup(t, "whatsapp", chatId);
    const message = createMessage("whatsapp", chatId, "scheduled-task-user");
    economy.setEnabled(message, true);
    const account = economy.getAccount(message).account;
    const replies = [];
    const reactions = [];
    let callback;
    let delayMs;
    let now = Date.now();
    let scheduleCalls = 0;
    message.target = { threadId: "123" };
    message.reply = async function (payload) {
        assert.equal(this.target.threadId, "123");
        replies.push(payload);
        return payload;
    };
    message.react = async (emoji, add) => reactions.push([emoji, add]);

    await economyTaskFlow.startTask(message, "trabalho", {
        now: () => now,
        schedule: (next, delay) => {
            scheduleCalls += 1;
            callback = next;
            delayMs = delay;
            return { scheduleCalls };
        }
    });

    assert.equal(delayMs, 5000);
    assert.equal(account.workCount, 0);
    assert.match(replies[0].text, /aguarde 5 segundos/i);
    assert.deepEqual(reactions, [["💼", true]]);

    await economyTaskFlow.startTask(message, "trabalho", {
        now: () => now,
        schedule: () => {
            scheduleCalls += 1;
            return { duplicate: true };
        }
    });
    assert.equal(scheduleCalls, 1);

    now += delayMs;
    await callback();

    assert.equal(account.workCount, 1);
    assert.equal(economy.getWebTaskState(message).status, "completed");
    assert.equal(replies.length, 3);
    assert.deepEqual(reactions.slice(1), [["💼", false], ["✅", true]]);
});

test("the text !trabalhar command starts the five-second wait before applying rewards", async t => {
    const chatId = `text-work-delay-${process.pid}-${Date.now()}`;
    registerCleanup(t, "whatsapp", chatId);
    const message = createMessage("whatsapp", chatId, "text-work-user");
    economy.setEnabled(message, true);
    const account = economy.getAccount(message).account;
    const replies = [];
    message.reply = async payload => {
        replies.push(payload);
        return payload;
    };

    const originalSetTimeout = global.setTimeout;
    const originalNow = Date.now;
    let callback;
    let delayMs;
    let now = originalNow();
    global.setTimeout = (next, delay) => {
        callback = next;
        delayMs = delay;
        return { timer: true };
    };
    Date.now = () => now;
    try {
        await workCommand.execute(message);
        assert.equal(delayMs, 5000);
        assert.equal(account.workCount, 0);
        now += 5000;
        await callback();
    } finally {
        global.setTimeout = originalSetTimeout;
        Date.now = originalNow;
    }

    assert.equal(account.workCount, 1);
    assert.equal(economy.getWebTaskState(message).status, "completed");
    assert.equal(replies.length, 2);
});

test("antispam applies the configured cooldown to task buttons after their 5-second wait", async t => {
    const previousConfig = config.getAntiSpamConfig();
    const originalNow = Date.now;
    config.setAntiSpamConfig({ enabled: true, seconds: 10, notify: true });
    t.after(() => {
        Date.now = originalNow;
        config.setAntiSpamConfig(previousConfig);
    });

    let now = originalNow();
    Date.now = () => now;
    const replies = [];
    const message = {
        platform: "discord",
        chatId: `antispam-task-${process.pid}-${now}`,
        userId: "antispam-task-user",
        command: "tarefas",
        isComponentInteraction: true,
        sender: {},
        reply: async payload => {
            replies.push(payload);
            return payload;
        }
    };

    assert.equal(await antispamMiddleware.execute(message), true);
    now += 5000;
    assert.equal(await antispamMiddleware.execute(message), false);
    assert.match(replies[0].text, /5s/);
    now += 5000;
    assert.equal(await antispamMiddleware.execute(message), true);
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

test("robbery web task persists a local wallet target and returns victim details", async t => {
    const chatId = `web-robbery-task-${process.pid}-${Date.now()}`;
    registerCleanup(t, "whatsapp", chatId);
    const message = createMessage("whatsapp", chatId, "web-robber");
    const victimMessage = {
        ...message,
        userId: "web-robbery-victim",
        displayName: "Vítima de teste"
    };
    economy.getAccount(message).account.balance = 100000;
    economy.getAccount(victimMessage).account.balance = 100000;

    const task = economy.startWebTask(message, "roubo", 7000, 1000, {
        targetId: victimMessage.userId
    });
    assert.equal(task.targetId, victimMessage.userId);
    assert.throws(() => economy.startWebTask(message, "roubo", 7000, 2000, {
        targetId: "missing-wallet"
    }), /vítima com carteira/i);
    assert.throws(() => economy.startWebTask(message, "roubo", 7000, 2000, {
        targetId: message.userId
    }), /não pode roubar a si mesmo/i);

    const originalRandom = Math.random;
    Math.random = () => 0;
    try {
        const result = await economyTaskFlow.executeTask(message, null, task, 8000);
        assert.equal(result.state.status, "completed");
        assert.equal(result.state.result.type, "robbery");
        assert.match(result.state.result.resultValue, /Vítima de teste/);
        assert.match(result.state.result.resultValue, new RegExp(victimMessage.userId));
        assert.equal(result.state.result.remaining, economy.MAX_ROBBERIES_PER_DAY - 1);
        assert.match(result.replyPayload.text, /web-robbery-victim/);
    } finally {
        Math.random = originalRandom;
    }
});

test("scheduled casino sends the result message after the five-second wait", async t => {
    const chatId = `scheduled-casino-${process.pid}-${Date.now()}`;
    registerCleanup(t, "whatsapp", chatId);
    const message = createMessage("whatsapp", chatId, "scheduled-casino-user");
    economy.setEnabled(message, true);
    const account = economy.getAccount(message).account;
    account.balance = 100000;

    const replies = [];
    const reactions = [];
    let callback;
    let delayMs;
    let now = Date.now();
    message.args = ["10"];
    message.reply = async payload => {
        replies.push(payload);
        return payload;
    };
    message.react = async (emoji, add) => reactions.push([emoji, add]);

    await economyTaskFlow.startTask(message, "cassino", {
        now: () => now,
        schedule: (next, delay) => {
            callback = next;
            delayMs = delay;
            return { timer: true };
        }
    });

    assert.equal(delayMs, 5000);
    assert.match(replies[0].text, /aguarde 5 segundos/i);
    assert.equal(account.casinoCount, 0);

    now += delayMs;
    await callback();

    assert.equal(account.casinoCount, 1);
    assert.equal(replies.length, 2);
    assert.match(replies[1].text, /🎰 CASSINO/i);
    assert.deepEqual(reactions.slice(1), [["🎰", false], ["✅", true]]);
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
