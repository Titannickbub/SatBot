const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const test = require("node:test");
const economy = require("../functions/economy");
const robberyHistoryCommand = require("../commands/economia/roubos");

function createMessage(platform, chatId, userId, args = []) {
    return {
        platform,
        chatId,
        chatType: "group",
        guildId: platform === "discord" ? chatId : undefined,
        isPrivate: false,
        userId,
        displayName: userId,
        username: userId,
        prefix: "!",
        args,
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

test("robbery history records both participants and expires at the local day boundary", t => {
    const chatId = `robbery-history-${process.pid}-${Date.now()}`;
    registerCleanup(t, "whatsapp", chatId);
    const thiefMessage = createMessage("whatsapp", chatId, "thief");
    const victimMessage = createMessage("whatsapp", chatId, "victim");
    thiefMessage.displayName = "Ladrão";
    victimMessage.displayName = "Vítima";
    economy.getAccount(thiefMessage);
    const victim = economy.getAccount(victimMessage).account;
    victim.shieldCharges = 1;

    const result = economy.rob(thiefMessage, victim.userId);
    assert.equal(result.outcome, "shield");
    assert.deepEqual(
        economy.getRobberyHistory(thiefMessage, "outgoing").map(entry => entry.name),
        ["Vítima"]
    );
    assert.deepEqual(
        economy.getRobberyHistory(victimMessage, "incoming").map(entry => entry.name),
        ["Ladrão"]
    );
    assert.equal(economy.rob(thiefMessage, victim.userId).outcome, "already_targeted");

    const thief = economy.getAccount(thiefMessage).account;
    thief.robberyDate = "2000-01-01";
    thief.robbedUserIds = [victim.userId];
    victim.robberyReceivedDate = "2000-01-01";
    victim.robbedByUserIds = [thief.userId];
    assert.deepEqual(economy.getRobberyHistory(thiefMessage, "outgoing"), []);
    assert.deepEqual(economy.getRobberyHistory(victimMessage, "incoming"), []);
});

test("robbery history command provides text options on every platform and buttons where supported", async t => {
    for (const platform of ["whatsapp", "telegram", "discord"]) {
        const chatId = `robbery-command-${platform}-${process.pid}-${Date.now()}`;
        registerCleanup(t, platform, chatId);
        const thief = createMessage(platform, chatId, `thief-${platform}`);
        const victim = createMessage(platform, chatId, `victim-${platform}`);
        thief.displayName = "Tentador";
        victim.displayName = "Alvo";
        economy.getAccount(thief);
        const victimAccount = economy.getAccount(victim).account;
        victimAccount.shieldCharges = 1;
        economy.rob(thief, victim.userId);

        const help = await robberyHistoryCommand.execute(thief);
        if (platform === "discord") {
            assert.match(help.embed.description, /roubos sofridos/);
            assert.equal(help.components[0].components.length, 3);
        } else if (platform === "telegram") {
            assert.match(help.text, /roubos sofridos/);
            assert.equal(help.reply_markup.inline_keyboard.length, 2);
        } else {
            assert.match(help.text, /roubos sofridos/);
        }

        const received = await robberyHistoryCommand.execute({
            ...victim,
            args: ["sofridos"]
        });
        const content = platform === "discord" ? received.embed.description : received.text;
        assert.match(content, /Tentador/);

        const attempted = await robberyHistoryCommand.execute({
            ...thief,
            args: ["vítimas"]
        });
        const attemptedContent = platform === "discord" ? attempted.embed.description : attempted.text;
        assert.match(attemptedContent, /Alvo/);
    }
});

test("robbery history buttons render the selected list on Telegram and Discord", async t => {
    for (const platform of ["telegram", "discord"]) {
        const chatId = `robbery-buttons-${platform}-${process.pid}-${Date.now()}`;
        registerCleanup(t, platform, chatId);
        const thief = createMessage(platform, chatId, `button-thief-${platform}`);
        const victim = createMessage(platform, chatId, `button-victim-${platform}`);
        thief.displayName = "Tentador";
        economy.getAccount(thief);
        economy.getAccount(victim).account.shieldCharges = 1;
        economy.rob(thief, victim.userId);

        let updatedPayload;
        let acknowledged = false;
        const interaction = platform === "telegram"
            ? {
                callbackQuery: { data: `roubos:view:${victim.userId}:incoming` },
                answerCbQuery: async () => { acknowledged = true; },
                editMessageText: async text => { updatedPayload = text; }
            }
            : {
                customId: `roubos:view:${victim.userId}:incoming`,
                update: async payload => { updatedPayload = payload; }
            };
        await robberyHistoryCommand.handleInteraction(interaction, victim);

        if (platform === "telegram") {
            assert.equal(acknowledged, true);
            assert.match(updatedPayload, /Tentador/);
        } else {
            assert.match(updatedPayload.embeds[0].description, /Tentador/);
        }
    }
});
