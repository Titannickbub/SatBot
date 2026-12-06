const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const economy = require("../functions/economy");
const rpgMaker = require("../functions/rpgMaker");
const { createRpgGroupStore } = require("../functions/rpgGroupStore");
const signalSearchCommand = require("../commands/economia/buscasinais");
const webServer = require("../functions/webServer");

test("disabled RPG characters are omitted from prize lists and both search pools", async t => {
    const character = rpgMaker.readCatalog().personagens[0];
    const chatId = `signal-rpg-${process.pid}-${Date.now()}`;
    const economyFile = path.join(__dirname, "..", "settings", "economy", `whatsapp_${chatId}.json`);
    const rpgDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-rpg-signal-"));
    const rpgStore = createRpgGroupStore({ filePath: path.join(rpgDirectory, "groups.json") });
    await rpgStore.init();
    const message = {
        platform: "whatsapp",
        chatId,
        chatType: "group",
        isPrivate: false,
        userId: "signal-search-user",
        displayName: "Signal search user",
        prefix: "!",
        args: [],
        sender: { isAdmin: true },
        functions: { rpgGroupStore: rpgStore },
        reply: async payload => payload
    };

    t.after(async () => {
        economy.invalidateScope("whatsapp", chatId);
        await fs.rm(economyFile, { force: true });
        await fs.rm(rpgDirectory, { recursive: true, force: true });
    });

    economy.getAccount(message);
    economy.adjustBalance(message, { userId: message.userId }, 2_000_000, "set");
    const tiers = Object.fromEntries(economy.LOCAL_SIGNAL_RARITIES.map(rarity => [rarity, {
        chance: 0,
        guaranteeAfter: null,
        cashMin: null,
        cashMax: null,
        botItems: [],
        marketItems: [],
        backgrounds: [],
        outlines: [],
        characters: []
    }]));
    const characterTier = tiers[character.raridade];
    characterTier.chance = 100;
    characterTier.cashMin = 100;
    characterTier.cashMax = 100;
    characterTier.characters = [character.id];
    assert.ok(economy.updateLocalSignalSearch(message, {
        enabled: true,
        specializedEnabled: true,
        price: 10000,
        tiers,
        featured: [{ type: "character", id: character.id }]
    }));

    const localConfig = economy.getLocalSignalSearch(message);
    assert.equal(localConfig.rpgEnabled, false);
    const html = webServer.renderSignalSearch({
        platform: "whatsapp",
        groupId: chatId,
        groupName: "Signal RPG gate",
        canManage: false,
        economyEnabled: true,
        account: { balance: 2_000_000 },
        signalSearch: economy.getSignalSearchState(message),
        localSignalSearch: localConfig,
        specializedSignalSearchHighlight: {
            type: "character",
            id: character.id,
            name: character.nome,
            rarity: character.raridade
        },
        profileOutline: null
    });
    assert.doesNotMatch(html, new RegExp(`/api/rpg/characters/${character.id}/image`));
    assert.doesNotMatch(html, new RegExp(character.nome));

    const catalogMessages = [];
    message.args = ["itens"];
    message.reply = async payload => {
        catalogMessages.push(payload);
        return payload;
    };
    await signalSearchCommand.execute(message);
    const catalogText = catalogMessages
        .map(payload => payload.embed?.description || payload.text || "")
        .join("\n");
    assert.doesNotMatch(catalogText, new RegExp(character.nome));

    const originalRandom = Math.random;
    Math.random = () => 0.999999;
    try {
        const localResult = await economy.searchLocalSignals(message, 1);
        assert.equal(localResult.searched, true);
        assert.equal(localResult.rewards[0].type, "money");

        const regularResult = await economy.searchSignals(message, "especializada", 1);
        assert.equal(regularResult.searched, true);
        assert.notEqual(regularResult.rewards[0].type, "character");

        const account = economy.getAccount(message).account;
        account.signalSearch = {
            ...(account.signalSearch || {}),
            especializada: { totalPulls: 9, pullsSinceEpic: 9 }
        };
        economy.adjustBalance(message, { userId: message.userId }, account.balance, "set");
        const guaranteedResult = await economy.searchSignals(message, "especializada", 1);
        assert.equal(guaranteedResult.rewards[0].guarantee, "epic");
        assert.notEqual(guaranteedResult.rewards[0].type, "character");
    } finally {
        Math.random = originalRandom;
    }
});
