const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const test = require("node:test");
const economy = require("../functions/economy");
const webServer = require("../functions/webServer");
const signalSearchCommand = require("../commands/economia/buscasinais");
const buyCommand = require("../commands/economia/comprar");
const storeCommand = require("../commands/economia/loja");

function createMessage(chatId, userId) {
    return {
        platform: "whatsapp",
        chatId,
        chatType: "group",
        isPrivate: false,
        userId,
        displayName: userId,
        prefix: "!",
        args: [],
        functions: { rpgGroupStore: { isEnabled: () => false } },
        reply: async payload => payload
    };
}

function createSignalTiers() {
    return Object.fromEntries(economy.LOCAL_SIGNAL_RARITIES.map((rarity, index) => [rarity, {
        chance: index === 0 ? 100 : 0,
        guaranteeAfter: null,
        cashMin: index === 0 ? 1 : null,
        cashMax: index === 0 ? 1 : null,
        botItems: [],
        marketItems: [],
        backgrounds: [],
        outlines: [],
        characters: []
    }]));
}

function enableSignalSearch(message, specializedEnabled = true) {
    economy.setEnabled(message, true);
    const updated = economy.updateLocalSignalSearch(message, {
        enabled: false,
        specializedEnabled,
        price: 10000,
        tiers: createSignalTiers(),
        featured: []
    });
    assert.ok(updated);
}

function registerCleanup(t, chatId) {
    const economyFile = path.join(__dirname, "..", "settings", "economy", `whatsapp_${chatId}.json`);
    t.after(async () => {
        economy.invalidateScope("whatsapp", chatId);
        await fs.rm(economyFile, { force: true });
    });
}

test("the plain buscasinais command displays the current monochrome balance", async t => {
    const chatId = `monochrome-display-${process.pid}-${Date.now()}`;
    registerCleanup(t, chatId);
    const message = createMessage(chatId, "display-user");
    const account = economy.getAccount(message).account;
    account.monochromes = 4;
    let response;
    message.replyImg = async payload => {
        response = payload;
        return payload;
    };

    await signalSearchCommand.execute(message);
    assert.match(response.caption, /Monocromos: 4/);
    assert.match(response.caption, /💰 0\.00 SatCoins/);

    message.args = ["help"];
    const help = await signalSearchCommand.execute(message);
    assert.match(help.text, /Especializada: 0\.00 SatCoins por busca/);
    assert.match(help.text, /x10: 3 000\.00 SatCoins/);
});

test("Telegram economy store escapes angle-bracket command placeholders in HTML", async t => {
    const chatId = `telegram-store-html-${process.pid}-${Date.now()}`;
    const economyFile = path.join(__dirname, "..", "settings", "economy", `telegram_${chatId}.json`);
    t.after(async () => {
        economy.invalidateScope("telegram", chatId);
        await fs.rm(economyFile, { force: true });
    });

    const message = createMessage(chatId, "store-html-user");
    message.platform = "telegram";
    message.chatType = "supergroup";
    const response = await storeCommand.execute(message);

    assert.equal(response.parse_mode, "HTML");
    assert.match(response.text, /monocromos &lt;quantidade&gt;/);
    assert.doesNotMatch(response.text, /monocromos <quantidade>/);
    assert.match(response.text, /\nPreço:/);
    assert.match(response.text, /\nRaridade:/);
});

test("specialized searches spend monochromes first and preserve them when SatCoins are insufficient", async t => {
    const chatId = `monochrome-search-${process.pid}-${Date.now()}`;
    registerCleanup(t, chatId);
    const message = createMessage(chatId, "search-user");
    enableSignalSearch(message);
    const account = economy.getAccount(message).account;

    account.monochromes = 1;
    economy.adjustBalance(message, { userId: message.userId }, 123456, "set");
    const single = await economy.searchSignals(message, "especializada", 1);
    assert.equal(single.searched, true);
    assert.equal(single.price, 0);
    assert.equal(single.monochromesUsed, 1);
    assert.equal(single.monochromes, 0);

    account.monochromes = 2;
    economy.adjustBalance(message, { userId: message.userId }, 400000, "set");
    const batch = await economy.searchSignals(message, "especializada", 10);
    assert.equal(batch.searched, true);
    assert.equal(batch.fullPrice, 500000);
    assert.equal(batch.price, 400000);
    assert.equal(batch.monochromesUsed, 2);
    assert.equal(batch.monochromes, 0);

    account.monochromes = 1;
    economy.adjustBalance(message, { userId: message.userId }, 0, "set");
    const insufficient = await economy.searchSignals(message, "especializada", 10);
    assert.equal(insufficient.searched, false);
    assert.equal(insufficient.price, 450000);
    assert.equal(insufficient.monochromesUsed, 1);
    assert.equal(economy.getAccount(message).account.monochromes, 1);
});

test("signal search API v2 exposes monochromes and numeric prices", () => {
    const payload = webServer.buildSignalSearchApiPayload({
        platform: "discord",
        data: {
            groupId: "signal-api-group",
            groupName: "Signal API",
            platformId: "signal-api-user",
            userName: "API User",
            economyEnabled: true
        },
        searchState: {
            balance: 123456,
            monochromes: 3,
            levels: {
                especializada: {
                    label: "Especializada",
                    price: 50000,
                    pullsUntilEpic: 7
                }
            }
        },
        localSearch: {
            enabled: true,
            specializedEnabled: true,
            rpgEnabled: true,
            price: 10000,
            tiers: {},
            featured: [],
            pullsUntilGuarantee: {},
            marketItems: [],
            botItems: [],
            backgrounds: [],
            outlines: [],
            characters: []
        }
    });

    assert.equal(payload.apiVersion, 2);
    assert.equal(payload.monochromes, 3);
    assert.equal(payload.monochromePriceMinorUnits, 50000);
    assert.equal(payload.monochromePurchase.discountPercent, 10);
    assert.equal(payload.monochromePurchase.minimumQuantityForDiscount, 10);
    assert.equal(payload.levels.especializada.priceMinorUnits, 50000);
    assert.equal(payload.levels.especializada.monochromeEligible, true);
    assert.equal(payload.local.specializedEnabled, true);
    assert.equal(payload.local.rpgEnabled, true);
});

test("daily claims and level-ups grant monochromes only while specialized search is enabled", async t => {
    const chatId = `monochrome-rewards-${process.pid}-${Date.now()}`;
    registerCleanup(t, chatId);
    const message = createMessage(chatId, "daily-user");
    enableSignalSearch(message);

    const dailyUser = createMessage(chatId, "daily-user");
    const daily = economy.claimDaily(dailyUser);
    assert.equal(daily.monochromeGranted, true);
    assert.equal(daily.monochromes, 1);

    const stockedUser = createMessage(chatId, "stocked-user");
    economy.getAccount(stockedUser).account.monochromes = 3;
    const stockedDaily = economy.claimDaily(stockedUser);
    assert.equal(stockedDaily.monochromeGranted, false);
    assert.equal(stockedDaily.monochromes, 3);

    const levelUser = createMessage(chatId, "level-user");
    economy.getAccount(levelUser).account.monochromes = 5;
    const levelReward = economy.rewardLevelUp(levelUser, 7);
    assert.equal(levelReward.monochromeGranted, true);
    assert.equal(levelReward.monochromesGranted, 1);
    assert.equal(levelReward.monochromes, 6);
    const multiLevelReward = economy.rewardLevelUp(levelUser, 9, 3);
    assert.equal(multiLevelReward.monochromesGranted, 3);
    assert.equal(multiLevelReward.monochromes, 9);

    const tiers = createSignalTiers();
    assert.ok(economy.updateLocalSignalSearch(message, {
        enabled: false,
        specializedEnabled: false,
        price: 10000,
        tiers,
        featured: []
    }));
    const disabledUser = createMessage(chatId, "disabled-user");
    const disabledDaily = economy.claimDaily(disabledUser);
    assert.equal(disabledDaily.monochromeGranted, false);
    assert.equal(disabledDaily.monochromes, 0);
    const disabledLevel = economy.rewardLevelUp(disabledUser, 1);
    assert.equal(disabledLevel.monochromeGranted, false);
    assert.equal(disabledLevel.monochromes, 0);
});

test("the Bot Shop sells one monochrome at the specialized-search price", async t => {
    const chatId = `monochrome-shop-${process.pid}-${Date.now()}`;
    registerCleanup(t, chatId);
    const message = createMessage(chatId, "shop-user");
    economy.setEnabled(message, true);
    const item = economy.getStoreItems().find(candidate => candidate.key === "monocromo");
    assert.ok(item);
    assert.equal(item.price, economy.SIGNAL_SEARCH_LEVELS.especializada.price);
    economy.getAccount(message);
    const economyFile = path.join(__dirname, "..", "settings", "economy", `whatsapp_${chatId}.json`);
    const storedData = JSON.parse(await fs.readFile(economyFile, "utf8"));
    delete storedData.accounts[message.userId].monochromes;
    await fs.writeFile(economyFile, JSON.stringify(storedData), "utf8");
    economy.invalidateScope("whatsapp", chatId);
    assert.equal(economy.getAccount(message).account.monochromes, 0);
    economy.adjustBalance(message, { userId: message.userId }, item.price, "set");

    const purchase = economy.buyStoreItem(message, "monocromo");
    assert.equal(purchase.purchased, true);
    assert.equal(purchase.balance, 0);
    assert.equal(purchase.monochromes, 1);
    const persistedData = JSON.parse(await fs.readFile(economyFile, "utf8"));
    assert.equal(persistedData.accounts[message.userId].monochromes, 1);

    const html = webServer.renderShopCatalog({
        platform: "whatsapp",
        groupId: chatId,
        groupName: "Monochrome shop",
        balance: item.price,
        account: { balance: item.price, monochromes: purchase.monochromes },
        items: economy.getStoreItems(),
        shieldCharges: 0
    }, "bot");
    assert.match(html, /Monocromos: <strong id="shopMonochromes">1<\/strong>/);
    assert.match(html, /data-shop-purchase="monocromo"/);
    assert.match(html, /id="monochromeQuantityInput"[^>]*type="number"/);
    assert.match(html, /body:JSON\.stringify\(\{\.\.\.shopContext,selection,quantity\}\)/);
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
    for (const [, script] of scripts) assert.doesNotThrow(() => new Function(script));
});

test("the buy command accepts a quantity by item name or shop position", async t => {
    const chatId = `monochrome-quantity-${process.pid}-${Date.now()}`;
    registerCleanup(t, chatId);
    const item = economy.getStoreItems().find(candidate => candidate.key === "monocromo");
    const namedMessage = createMessage(chatId, "named-buyer");
    const numberedMessage = createMessage(chatId, "numbered-buyer");
    economy.setEnabled(namedMessage, true);
    economy.getAccount(namedMessage);
    economy.getAccount(numberedMessage);

    for (const [message, args] of [
        [namedMessage, ["monocromos", "2"]],
        [numberedMessage, [String(item.position), "2"]]
    ]) {
        economy.adjustBalance(message, { userId: message.userId }, item.price * 2, "set");
        message.command = "comprar";
        message.args = args;
        const response = await buyCommand.execute(message);
        assert.match(response.text, /2 Monocromos comprados/);
        assert.equal(economy.getAccount(message).account.monochromes, 2);
        assert.equal(economy.getAccount(message).account.balance, 0);
    }
});

test("buying at least ten Monochromes gives a 10% discount", async t => {
    const chatId = `monochrome-discount-${process.pid}-${Date.now()}`;
    registerCleanup(t, chatId);
    const item = economy.getStoreItems().find(candidate => candidate.key === "monocromo");
    const nineBuyer = createMessage(chatId, "nine-buyer");
    const tenBuyer = createMessage(chatId, "ten-buyer");
    economy.setEnabled(nineBuyer, true);

    for (const [message, quantity] of [[nineBuyer, 9], [tenBuyer, 10]]) {
        economy.getAccount(message);
        const total = economy.getMonochromePurchaseTotal(quantity, item.price);
        economy.adjustBalance(message, { userId: message.userId }, total, "set");
        const purchase = economy.buyStoreItem(message, "monocromo", quantity);

        assert.equal(purchase.purchased, true);
        assert.equal(purchase.totalPrice, total);
        assert.equal(purchase.discount || 0, quantity >= 10 ? 10 : 0);
        assert.equal(purchase.balance, 0);
        assert.equal(purchase.monochromes, quantity);
    }

    assert.equal(economy.getMonochromePurchaseTotal(9, item.price), item.price * 9);
    assert.equal(economy.getMonochromePurchaseTotal(10, item.price), item.price * 9);
});

test("Discord quantity picker offers 1x, 5x, 10x, and the amount needed to complete ten", async t => {
    const chatId = `monochrome-picker-${process.pid}-${Date.now()}`;
    const economyFile = path.join(__dirname, "..", "settings", "economy", `discord_${chatId}.json`);
    t.after(async () => {
        economy.invalidateScope("discord", chatId);
        await fs.rm(economyFile, { force: true });
    });
    const message = {
        platform: "discord",
        chatId,
        guildId: chatId,
        chatType: "group",
        isPrivate: false,
        userId: "picker-buyer",
        prefix: "!"
    };
    economy.setEnabled(message, true);
    economy.getAccount(message);
    economy.adjustBalance(message, { userId: message.userId }, 2 * economy.SIGNAL_SEARCH_LEVELS.especializada.price, "set");
    economy.getAccount(message).account.monochromes = 8;

    const createInteraction = customId => ({
        customId,
        channelId: chatId,
        guildId: chatId,
        user: { id: message.userId, username: message.userId },
        member: { displayName: message.userId },
        isButton: () => true,
        reply: async payload => payload,
        update: async payload => payload
    });
    const picker = await buyCommand.beginPurchase(createInteraction(), "monocromo");
    const pickerButtons = picker.components[0].components.map(button => button.data);
    assert.deepEqual(pickerButtons.map(button => button.label), [
        "1x",
        "5x",
        "10x",
        "Completar x10 (2x)",
        "Cancelar"
    ]);

    const confirmation = await buyCommand.handleInteraction(
        createInteraction(`comprar:discord:monoqty:${message.userId}:2`)
    );
    assert.match(confirmation.content, /2 monocromos/i);
    const completed = await buyCommand.handleInteraction(
        createInteraction(`comprar:discord:confirm:${message.userId}:monocromo:2`)
    );
    assert.match(completed.content, /2 Monocromos comprados/);
    assert.equal(economy.getAccount(message).account.monochromes, 10);
    assert.equal(economy.getAccount(message).account.balance, 0);
});
