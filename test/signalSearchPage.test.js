const assert = require("node:assert/strict");
const http = require("node:http");
const test = require("node:test");
const { once } = require("node:events");
const sharp = require("sharp");
const economy = require("../functions/economy");
const rpgMaker = require("../functions/rpgMaker");
const signalSearchBanner = require("../functions/signalSearchBanner");
const webServer = require("../functions/webServer");

test("signal search page shows both highlights and RPG characters without Recruit", () => {
    const character = rpgMaker.readCatalog().personagens[0];
    const tiers = Object.fromEntries(economy.LOCAL_SIGNAL_RARITIES.map(rarity => [rarity, {
        chance: rarity === character.raridade ? 100 : 0,
        guaranteeAfter: null,
        cashMin: null,
        cashMax: null,
        botItems: [],
        marketItems: [],
        backgrounds: [],
        outlines: [],
        characters: rarity === character.raridade ? [character.id] : []
    }]));
    const localSignalSearch = {
        enabled: true,
        specializedEnabled: false,
        price: 10000,
        tiers,
        featured: [{ type: "character", id: character.id }],
        marketItems: [],
        botItems: [],
        backgrounds: [],
        outlines: [],
        characters: [{ id: character.id, name: character.nome, rarity: character.raridade }],
        pullsUntilGuarantee: { [character.raridade]: 4 }
    };

    const html = webServer.renderSignalSearch({
        platform: "discord",
        groupId: "signal-search-test",
        groupName: "Signal search test",
        canManage: true,
        economyEnabled: true,
        account: { balance: 100000, monochromes: 3 },
        signalSearch: { levels: { especializada: { pullsUntilEpic: 10 } }, monochromes: 3 },
        localSignalSearch,
        specializedSignalSearchHighlight: {
            type: "character",
            id: character.id,
            name: character.nome,
            rarity: character.raridade
        },
        profileOutline: null
    });

    assert.doesNotMatch(html, /Busca Recruta|recruta/i);
    assert.equal(html.match(/Destaque da Busca Especializada/g)?.length, 1);
    assert.equal(html.match(/Destaque da Busca Local/g)?.length, 1);
    assert.match(html, new RegExp(`local-character-${character.id}`));
    const imageUrl = `/api/rpg/characters/${character.id}/image?v=${encodeURIComponent(character.media[0].file)}`;
    assert.ok(html.includes(imageUrl));
    assert.match(html, /characterImage\.src=reward\.imageUrl/);
    assert.match(html, /image\.src=reward\.imageUrl/);
    assert.match(html, /id="signalCharacterBackData"/);
    assert.match(html, /id="signalCharacterBackHp"/);
    assert.match(html, /function flipCharacterCard\(\)/);
    assert.match(html, /card\.classList\.toggle\("is-character-back",showBack\)/);
    assert.match(html, /card\.dataset\.canFlip!=="true"/);
    assert.ok(html.includes(`"hp":${character.hp}`));
    assert.ok(html.includes(`"agility":${character.agilidade}`));
    assert.match(html, /1 ponto de Ascensão/);
    assert.doesNotMatch(html, /Permitir Busca Especializada|specializedSignalEnabled/);
    const adminHtml = webServer.renderEconomyAdmin({
        platform: "discord",
        groupId: "signal-search-admin-test",
        groupName: "Signal search admin test"
    });
    assert.match(adminHtml, /Permitir Busca Especializada/);
    assert.match(html, /Monocromos: <strong id="signalMonochromes">3<\/strong>/);
    assert.match(html, /class="signal-topbar"/);
    assert.match(html, /class="signal-walletbar"/);
    assert.match(html, /class="signal-store-nav"/);
    assert.match(html, /id="signalTopBalance"/);
    assert.match(html, /aria-controls="signalEspecializadaCard"/);
    assert.match(html, /aria-controls="signalLocalCard"/);
    assert.match(html, /data-signal-featured-panel="local" hidden/);
    assert.match(html, /data-signal-level-card="local" hidden/);
    assert.equal(html.match(/<h3>✦ Probabilidades &amp; Garantias<\/h3>/g)?.length, 2);
    assert.match(html, /odds-money[^>]+>.*?SatCoins<\/strong><span>55%/);
    assert.match(html, /odds-reset[^>]+>.*?Resets<\/strong><span>20%/);
    assert.match(html, /Épico garantido em até 10 buscas/);
    assert.match(html, /class="signal-odds-card"/);
    assert.match(html, /class="signal-probability-list"/);
    assert.match(html, /garantido em até 4 buscas/);
    assert.match(html, /class="signal-prize-rarity"/);
    assert.match(html, /data-signal-cost="especializada:1">0\.00💷/);
    assert.match(html, /data-signal-cost="especializada:10">3 500\.00💷/);
    assert.match(html, /updateSignalCosts\(\)/);
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
    assert.ok(scripts.length > 0);
    for (const [, script] of scripts) assert.doesNotThrow(() => new Function(script));
});

test("RPG character image endpoint serves the catalog image", async t => {
    const character = rpgMaker.readCatalog().personagens[0];
    const server = webServer.start({ port: 0 });
    assert.ok(server);
    t.after(() => new Promise(resolve => server.close(resolve)));
    await once(server, "listening");

    const response = await new Promise((resolve, reject) => {
        const request = http.get({
            hostname: "127.0.0.1",
            port: server.address().port,
            path: `/api/rpg/characters/${character.id}/image`
        }, result => {
            const chunks = [];
            result.on("data", chunk => chunks.push(chunk));
            result.on("end", () => resolve({
                status: result.statusCode,
                contentType: result.headers["content-type"],
                body: Buffer.concat(chunks)
            }));
        });
        request.on("error", reject);
    });

    assert.equal(response.status, 200);
    assert.match(response.contentType, /^image\/(?:jpeg|png|gif|webp)$/);
    assert.ok(response.body.length > 0);
});

test("signal highlight fallback and result banners render as PNG", async () => {
    const character = rpgMaker.readCatalog().personagens[0];
    const defaultHighlights = await signalSearchBanner.renderHighlightsBanner({}, null, null);
    const highlights = await signalSearchBanner.renderHighlightsBanner({}, {
        type: "character",
        id: character.id,
        name: character.nome,
        rarity: character.raridade,
        detail: "Personagem RPG"
    }, {
        type: "character",
        characterId: character.id,
        name: character.nome,
        rarity: character.raridade,
        detail: "Personagem RPG"
    });
    const result = await signalSearchBanner.renderResultBanner({
        level: "especializada",
        quantity: 1,
        price: economy.SIGNAL_SEARCH_LEVELS.especializada.price,
        balance: 0,
        rewards: [{
            type: "character",
            characterId: character.id,
            name: character.nome,
            rarity: character.raridade,
            isNew: true
        }],
        state: { levels: { especializada: { pullsUntilEpic: 10 } } }
    }, {});

    assert.deepEqual(
        await Promise.all([highlights, result].map(async image => {
            const metadata = await sharp(image).metadata();
            return [metadata.width, metadata.height, metadata.format];
        })),
        [[1200, 760, "png"], [1200, 760, "png"]]
    );
    const defaultMetadata = await sharp(defaultHighlights).metadata();
    assert.deepEqual(
        [defaultMetadata.width, defaultMetadata.height, defaultMetadata.format],
        [1200, 760, "png"]
    );
});
