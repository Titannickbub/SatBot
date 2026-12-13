const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const sharp = require("sharp");
const economy = require("../functions/economy");
const centralAccounts = require("../functions/centralAccounts");
const vipHelper = require("../functions/vipHelper");
const preferences = require("../functions/stickerPreferences");
const { resolveStickerConfig } = require("../functions/stickerConfigResolver");
const stickerConfigCommand = require("../commands/sticker/configurar");
const stickerCommand = require("../commands/sticker/sticker");

test("WhatsApp sticker preferences persist per user and can be reset independently", t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "satbot-sticker-prefs-"));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const filePath = path.join(directory, "preferences.json");
    const store = preferences.createStickerPreferencesStore(filePath);

    assert.deepEqual(store.get("whatsapp-user"), { authorName: null, description: null });
    store.set("whatsapp-user", "authorName", "Meu nome");
    store.set("whatsapp-user", "description", "Minha descrição");

    const reloaded = preferences.createStickerPreferencesStore(filePath);
    assert.deepEqual(reloaded.get("whatsapp-user"), {
        authorName: "Meu nome",
        description: "Minha descrição"
    });
    assert.deepEqual(reloaded.setMany("whatsapp-user", {
        authorName: "Outro nome",
        description: "Outra descrição"
    }), {
        authorName: "Outro nome",
        description: "Outra descrição"
    });
    assert.equal(reloaded.reset("whatsapp-user", "description"), true);
    assert.deepEqual(reloaded.get("whatsapp-user"), {
        authorName: "Outro nome",
        description: null
    });
    assert.throws(() => reloaded.set("whatsapp-user", "description", "x".repeat(501)), /500 caracteres/);
});

test("sticker preference reads reflect updates made by another store instance", t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "satbot-sticker-prefs-"));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const filePath = path.join(directory, "preferences.json");
    const commandStore = preferences.createStickerPreferencesStore(filePath);
    const stickerStore = preferences.createStickerPreferencesStore(filePath);

    assert.deepEqual(stickerStore.get("whatsapp-user"), {
        authorName: null,
        description: null
    });
    commandStore.setMany("whatsapp-user", {
        authorName: "<autor>",
        description: "<descrição>"
    });

    assert.deepEqual(stickerStore.get("whatsapp-user"), {
        authorName: "<autor>",
        description: "<descrição>"
    });
});

test("normal sticker creation uses both personal values saved by another store instance", async t => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "satbot-sticker-prefs-"));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const filePath = path.join(directory, "preferences.json");
    const commandStore = preferences.createStickerPreferencesStore(filePath);
    const stickerStore = preferences.createStickerPreferencesStore(filePath);
    const originalGetPreferences = preferences.get;
    const originalGetCommunityVip = economy.getCommunityVip;
    t.after(() => {
        preferences.get = originalGetPreferences;
        economy.getCommunityVip = originalGetCommunityVip;
    });

    assert.deepEqual(stickerStore.get("wa-user"), {
        authorName: null,
        description: null
    });
    commandStore.setMany("wa-user", {
        authorName: "<autor>",
        description: "<descrição>"
    });
    preferences.get = stickerStore.get;
    economy.getCommunityVip = () => ({ customStickerTagVipOnly: false });

    const imageBuffer = await sharp({
        create: {
            width: 64,
            height: 64,
            channels: 4,
            background: "#00ff00"
        }
    }).png().toBuffer();
    let sentSticker = null;
    await stickerCommand.execute({
        platform: "whatsapp",
        command: "s",
        prefix: "!",
        userId: "wa-user",
        chatId: "chat@g.us",
        media: {
            type: "image",
            mimeType: "image/png",
            getBuffer: async () => imageBuffer
        },
        functions: {
            config: {
                getStickerConfig: () => ({
                    packName: "SatBot",
                    authorName: "SatBot",
                    description: "Descrição genérica"
                })
            }
        },
        react: async () => {},
        replySticker: async sticker => { sentSticker = sticker; },
        reply: async () => {}
    });

    assert.ok(Buffer.isBuffer(sentSticker));
    const webpmux = require("node-webpmux");
    const img = new webpmux.Image();
    await img.load(sentSticker);
    const parsedExif = JSON.parse(img.exif.subarray(img.exif.indexOf("{")).toString("utf8"));
    assert.equal(parsedExif["sticker-pack-publisher"], "<autor>");
    assert.equal(parsedExif["sticker-pack-description"], "<descrição>");
});

test("sticker configuration command preserves multiline descriptions", async t => {
    const originalSet = preferences.set;
    t.after(() => {
        preferences.set = originalSet;
    });
    let saved = null;
    let response = null;
    preferences.set = (userId, field, value) => {
        saved = { userId, field, value };
        return { authorName: null, description: value };
    };
    await stickerConfigCommand.execute({
        platform: "whatsapp",
        userId: "wa-user",
        prefix: "!",
        getArgText: () => "descricao Linha 1\nLinha 2",
        reply: async payload => { response = payload.text; }
    });

    assert.deepEqual(saved, {
        userId: "wa-user",
        field: "description",
        value: "Linha 1\nLinha 2"
    });
    assert.match(response, /Linha 1\nLinha 2/);
});

test("sticker configuration command accepts author and description separated by a pipe", async t => {
    const originalSetMany = preferences.setMany;
    t.after(() => {
        preferences.setMany = originalSetMany;
    });
    let saved = null;
    let response = null;
    preferences.setMany = (userId, values) => {
        saved = { userId, ...values };
        return values;
    };
    await stickerConfigCommand.execute({
        platform: "whatsapp",
        userId: "wa-user",
        prefix: "!",
        getArgText: () => "Meu autor | Minha descrição\nsegunda linha",
        reply: async payload => { response = payload.text; }
    });

    assert.deepEqual(saved, {
        userId: "wa-user",
        authorName: "Meu autor",
        description: "Minha descrição\nsegunda linha"
    });
    assert.match(response, /Autor e descrição pessoais atualizados/);
});

test("sticker configuration command displays the full tutorial on help", async () => {
    let response = "";
    await stickerConfigCommand.execute({
        platform: "whatsapp",
        userId: "wa-user",
        prefix: "!",
        getArgText: () => "help",
        reply: async payload => { response = payload.text; }
    });

    assert.match(response, /1\. Defina somente o autor/);
    assert.match(response, /2\. Defina somente a descrição/);
    assert.match(response, /3\. Defina autor e descrição de uma vez/);
    assert.match(response, /4\. Consulte sua configuração atual/);
    assert.match(response, /!stickerconfig Meu nome \| Minha descrição/);
});

test("VIPG grants local VIP benefits only when the group follows global VIP", t => {
    const groupId = `sticker-follow-vip-${crypto.randomUUID()}@g.us`;
    const message = { platform: "whatsapp", chatId: groupId, chatType: "group" };
    const dataPath = path.join(__dirname, "..", "settings", "economy", `whatsapp_${groupId}.json`);
    const originalFindByPlatform = centralAccounts.findByPlatform;
    const originalHasVip = vipHelper.hasVip;
    t.after(() => {
        centralAccounts.findByPlatform = originalFindByPlatform;
        vipHelper.hasVip = originalHasVip;
        fs.rmSync(dataPath, { force: true });
    });
    centralAccounts.findByPlatform = (platform, id) => {
        assert.equal(platform, "whatsapp");
        assert.equal(id, "wa-user");
        return { id: "central-account" };
    };
    let globalVipActive = true;
    vipHelper.hasVip = id => id === "central-account" && globalVipActive;

    economy.updateCommunityVipSettings(message, { followGlobalVip: false });
    assert.equal(economy.isCommunityVipActive(message, "wa-user"), false);

    economy.updateCommunityVipSettings(message, { followGlobalVip: true });
    assert.equal(economy.isCommunityVipActive(message, "wa-user"), true);
    globalVipActive = false;
    assert.equal(economy.isCommunityVipActive(message, "wa-user"), false);
});

test("local VIP sticker settings are persisted and normalized", t => {
    const groupId = `sticker-settings-${crypto.randomUUID()}@g.us`;
    const message = { platform: "whatsapp", chatId: groupId, chatType: "group" };
    const dataPath = path.join(__dirname, "..", "settings", "economy", `whatsapp_${groupId}.json`);
    t.after(() => fs.rmSync(dataPath, { force: true }));

    economy.updateCommunityVipSettings(message, {
        followGlobalVip: true,
        stickerDescription: "Descrição do grupo",
        customStickerTagVipOnly: true
    });
    assert.deepEqual(
        (({ followGlobalVip, stickerDescription, customStickerTagVipOnly }) =>
            ({ followGlobalVip, stickerDescription, customStickerTagVipOnly }))(economy.getCommunityVip(message)),
        {
            followGlobalVip: true,
            stickerDescription: "Descrição do grupo",
            customStickerTagVipOnly: true
        }
    );
    assert.equal(economy.updateCommunityVipSettings(message, { stickerDescription: "x".repeat(501) }), null);
});

test("sticker metadata uses the personal tag only when eligible, then local and global defaults", t => {
    const originalGetCommunityVip = economy.getCommunityVip;
    const originalIsVip = economy.isCommunityVipActive;
    const originalGetPreferences = preferences.get;
    t.after(() => {
        economy.getCommunityVip = originalGetCommunityVip;
        economy.isCommunityVipActive = originalIsVip;
        preferences.get = originalGetPreferences;
    });
    const message = { platform: "whatsapp", userId: "wa-user", chatId: "group@g.us" };
    const baseConfig = { packName: "Global Pack", authorName: "Global Author", description: "Global description" };
    preferences.get = () => ({ authorName: "Personal Author", description: "Personal description" });
    economy.isCommunityVipActive = () => false;
    economy.getCommunityVip = () => ({
        stickerDescription: "Local description",
        customStickerTagVipOnly: false
    });

    assert.deepEqual(resolveStickerConfig(message, baseConfig), {
        packName: "Global Pack",
        authorName: "Personal Author",
        description: "Personal description"
    });

    economy.getCommunityVip = () => ({
        stickerDescription: "Local description",
        customStickerTagVipOnly: true
    });
    assert.deepEqual(resolveStickerConfig(message, baseConfig), {
        packName: "Global Pack",
        authorName: "Global Author",
        description: "Local description"
    });

    economy.isCommunityVipActive = () => true;
    assert.deepEqual(resolveStickerConfig(message, baseConfig), {
        packName: "Global Pack",
        authorName: "Personal Author",
        description: "Personal description"
    });
    assert.deepEqual(resolveStickerConfig({ ...message, platform: "telegram" }, baseConfig), baseConfig);
});
