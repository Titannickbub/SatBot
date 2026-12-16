const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const sharp = require("sharp");
const test = require("node:test");
const rpgCommands = require("../functions/rpgUserCommands");
const catalogStore = require("../functions/rpgMaker");
const rpgPlayer = require("../functions/rpgPlayer");
const xp = require("../functions/xp");

const catalog = {
    fraquezas: [
        { id: 0, nome: "Gelo" },
        { id: 1, nome: "Fogo" }
    ],
    efeitos: [{ id: 0, nome: "Congelado" }],
    golpes: [
        {
            id: 0, nome: "Estilhaço de Geada", nivelDesbloqueio: 1
        },
        {
            id: 1, nome: "Névoa Entorpecente", nivelDesbloqueio: 3
        }
    ],
    personagens: [
        {
            id: 0,
            nome: "Bruxa Gélida",
            base: "REZERO",
            sexo: "feminino",
            raridade: "comum",
            media: [{ type: "photo", file: "0.jpg" }],
            hp: 110,
            mana: 100,
            stamina: 75,
            agilidade: 12,
            fraquezas: [1],
            afinidades: [0],
            podeClonarGolpes: false,
            golpesPermanentes: [0, 1],
            limiteGolpesAprendidos: 4
        }
    ]
};

test("catalog entries include the respawn at its unlock level and keep it visible on crowded cards", () => {
    const character = {
        ...catalog.personagens[0],
        respawnLevel: 3,
        respawnName: "Retorno",
        golpesPermanentes: [0, 1, 2, 3, 4]
    };
    const moveCatalog = {
        ...catalog,
        golpes: [
            { id: 0, nome: "Golpe 1", nivelDesbloqueio: 1 },
            { id: 1, nome: "Golpe 2", nivelDesbloqueio: 2 },
            { id: 2, nome: "Golpe 3", nivelDesbloqueio: 4 },
            { id: 3, nome: "Golpe 4", nivelDesbloqueio: 5 },
            { id: 4, nome: "Golpe 5", nivelDesbloqueio: 6 }
        ]
    };

    const entries = rpgCommands._internals.getCatalogEntries(character, moveCatalog);
    assert.deepEqual(entries.map(entry => [entry.nome, entry.nivelDesbloqueio]), [
        ["Golpe 1", 1],
        ["Golpe 2", 2],
        ["Retorno", 3],
        ["Golpe 3", 4],
        ["Golpe 4", 5],
        ["Golpe 5", 6]
    ]);

    const displayed = rpgCommands._internals.getDisplayedCatalogEntries(character, moveCatalog);
    assert.deepEqual(displayed.map(entry => entry.nome), [
        "Golpe 1",
        "Golpe 2",
        "Retorno",
        "Golpe 3"
    ]);
});

test("character card renders game stats and portrait into a PNG banner", async () => {
    const portrait = await sharp({
        create: {
            width: 80,
            height: 120,
            channels: 3,
            background: "#d8efff"
        }
    }).jpeg().toBuffer();

    const card = await rpgCommands._internals.renderCharacterCard(
        catalog.personagens[0],
        catalog,
        portrait
    );
    const metadata = await sharp(card).metadata();

    assert.equal(metadata.format, "png");
    assert.equal(metadata.width, 1200);
    assert.equal(metadata.height, 675);

    const { data, info } = await sharp(card).raw().toBuffer({ resolveWithObject: true });
    const pixelAt = (x, y) => [...data.subarray((y * info.width + x) * info.channels,
        (y * info.width + x) * info.channels + 3)];
    const background = pixelAt(10, 10);
    assert.ok(background[0] > background[1] && background[2] > background[1]);
    const statBars = [
        pixelAt(570, 283),
        pixelAt(864, 283),
        pixelAt(570, 385),
        pixelAt(864, 385)
    ];
    assert.equal(new Set(statBars.map(pixel => pixel.join(","))).size, 4);
});

test("owned character cards show level growth as a separate stat bar segment", async () => {
    const portrait = await sharp({
        create: {
            width: 80,
            height: 120,
            channels: 3,
            background: "#d8efff"
        }
    }).jpeg().toBuffer();
    const character = {
        ...catalog.personagens[0],
        hp: 100,
        mana: 80,
        stamina: 75,
        agilidade: 0
    };
    const ownedCharacter = { characterId: character.id, level: 5 };
    const stats = rpgPlayer.getCharacterStats(character, ownedCharacter);
    const card = await rpgCommands._internals.renderCharacterCard(
        character,
        catalog,
        portrait,
        stats,
        ownedCharacter
    );
    const { data, info } = await sharp(card).raw().toBuffer({ resolveWithObject: true });
    const pixelAt = (x, y) => [...data.subarray((y * info.width + x) * info.channels,
        (y * info.width + x) * info.channels + 3)];

    assert.equal(stats.hp, 120);
    assert.deepEqual(pixelAt(570, 283), [240, 113, 120]);
    assert.deepEqual(pixelAt(760, 283), [59, 130, 246]);
    assert.deepEqual(pixelAt(860, 385), [58, 42, 75]);
});

test("character cards return to their source base and offer initial choice when eligible", () => {
    const character = catalog.personagens[0];
    const discord = rpgCommands._internals.makeCardComponents(
        "discord",
        character,
        "rpgcatalogo",
        3,
        true,
        { returnBaseIndex: 2, basesPage: 1 }
    );
    const telegram = rpgCommands._internals.makeCardComponents(
        "telegram",
        character,
        "rpgcatalogo",
        3,
        true,
        { returnBaseIndex: 2, basesPage: 1 }
    );
    const whatsapp = rpgCommands._internals.makeCardComponents(
        "whatsapp",
        character,
        "rpgcatalogo",
        3,
        true
    );

    assert.equal(
        discord.components[0].components[0].data.custom_id,
        "catalogo:backbase:2:3:1"
    );
    assert.equal(
        discord.components[1].components[0].data.custom_id,
        "catalogo:initial:0"
    );
    assert.equal(telegram.reply_markup.inline_keyboard[0][0].callback_data, "catalogo:backbase:2:3:1");
    assert.equal(telegram.reply_markup.inline_keyboard[1][0].callback_data, "catalogo:initial:0");
    assert.deepEqual(whatsapp, {});
});

test("character lookup accepts accent-insensitive names and reports ambiguous matches", () => {
    assert.equal(
        rpgCommands._internals.findCharacter(catalog, "bruxa gelida").id,
        0
    );
    assert.throws(
        () => rpgCommands._internals.findCharacter({
            ...catalog,
            personagens: [
                ...catalog.personagens,
                { ...catalog.personagens[0], id: 1, nome: "Bruxa Gélida Sombria" }
            ]
        }, "bruxa"),
        /vários personagens/
    );
});

test("RPG user actions are registered as separate commands", () => {
    const commands = [
        require("../commands/economia/rpg/rpg"),
        require("../commands/economia/rpg/rpgpersonagens"),
        require("../commands/economia/rpg/rpgcatalogo"),
        require("../commands/economia/rpg/personagem"),
        require("../commands/economia/rpg/rpgver"),
        require("../commands/economia/rpg/ascensao"),
        require("../commands/economia/rpg/golpes")
    ];

    assert.deepEqual(commands.map(command => command.name), [
        "rpg",
        "meus_personagens",
        "catalogo",
        "personagem",
        "rpgver",
        "ascensao",
        "golpes"
    ]);
    assert.ok(commands.every(command => command.usage.startsWith("{prefix}")));
});

test("RPG command displays one profile and catalog help describes the selection flow", async () => {
    let payload;
    const central = { id: "profile-test", name: "Jogador" };
    const message = {
        platform: "whatsapp",
        userId: "123",
        prefix: "?",
        args: [],
        functions: {
            centralAccounts: {
                findByPlatform: () => central,
                getRpgProfile: () => ({
                    xp: 42,
                    ascensao: 0,
                    globalCurrency: 0,
                    initialCharacterId: null,
                    characters: []
                })
            },
            xp: {
                getUserById: () => ({ xp: 42 }),
                levelForXp: xp.levelForXp
            }
        },
        reply: async value => {
            payload = value;
            return value;
        }
    };

    await require("../commands/economia/rpg/rpg").execute(message);
    assert.match(payload.text, /PERFIL RPG/);
    assert.match(payload.text, /XP local: 42/);
    assert.match(payload.text, /Nível RPG neste grupo: 1/);
    assert.match(payload.text, /Ascensão: 0 ponto/);
    assert.match(payload.text, /Personagem inicial/);

    await rpgCommands._internals.executeAction(message, "catalog", ["help"]);
    assert.match(payload.text, /COMO USAR O CATÁLOGO RPG/);
    assert.match(payload.text, /\?catalogo base/);
    assert.match(payload.text, /\?personagem/);
    assert.match(payload.text, /consultar qualquer personagem do catálogo/);
});

test("owned character cards offer Ascensão and the command spends a point", async () => {
    const card = rpgCommands._internals.makeCardComponents(
        "discord",
        { id: 8, nome: "Personagem" },
        "rpgpersonagens",
        1,
        false,
        { canAscend: true }
    );
    assert.equal(card.components[0].components[1].data.custom_id, "meus_personagens:ascend:8");

    let payload;
    const profile = {
        xp: 0,
        ascensao: 1,
        globalCurrency: 0,
        initialCharacterId: null,
        characters: [{ characterId: 8, level: 2, learnedMoveIds: [] }]
    };
    const central = { id: "ascension-test", name: "Jogador" };
    const message = {
        platform: "whatsapp",
        userId: "123",
        args: ["8"],
        functions: {
            centralAccounts: {
                findByPlatform: () => central,
                getRpgProfile: () => profile,
                updateRpgProfile: async (id, update) => update(profile)
            }
        },
        reply: async value => {
            payload = value;
            return value;
        }
    };

    const originalReadCatalog = catalogStore.readCatalog;
    catalogStore.readCatalog = () => ({
        fraquezas: [],
        efeitos: [],
        golpes: [],
        personagens: [{
            id: 8,
            nome: "Personagem",
            podeClonarGolpes: false,
            golpesPermanentes: [],
            limiteGolpesAprendidos: null
        }]
    });
    try {
        await require("../commands/economia/rpg/ascensao").execute(message);
    } finally {
        catalogStore.readCatalog = originalReadCatalog;
    }
    assert.match(payload.text, /agora está no nível 3/);
    assert.match(payload.text, /Pontos de Ascensão restantes: 0/);
});

test("golpes command lists pending moves and supports reversible replacements", async () => {
    const originalReadCatalog = catalogStore.readCatalog;
    let profile = {
        ascensao: 0,
        initialCharacterId: 8,
        characters: [{
            characterId: 8,
            level: 4,
            learnedMoveIds: [0, 1],
            forgottenMoveIds: [],
            pendingMoveNoticeIds: []
        }]
    };
    const central = { id: "move-command-test", name: "Jogador" };
    const catalogWithMoves = {
        fraquezas: [],
        efeitos: [],
        golpes: [
            { id: 0, nome: "Golpe um", nivelDesbloqueio: 1 },
            { id: 1, nome: "Golpe dois", nivelDesbloqueio: 2 },
            { id: 2, nome: "Golpe três", nivelDesbloqueio: 4 }
        ],
        personagens: [{
            id: 8,
            nome: "Personagem",
            podeClonarGolpes: false,
            golpesPermanentes: [0, 1, 2],
            limiteGolpesAprendidos: 2
        }]
    };
    const message = {
        platform: "whatsapp",
        userId: "123",
        prefix: "?",
        functions: {
            centralAccounts: {
                findByPlatform: () => central,
                getRpgProfile: () => profile,
                updateRpgProfile: async (id, update) => {
                    profile = update(structuredClone(profile));
                    return profile;
                }
            },
            rpgGroupStore: {
                getGroupKey: () => "whatsapp:test",
                isEnabled: () => true,
                forScope: () => message.functions.centralAccounts
            },
            xp: { getUserById: () => ({ xp: 0 }) }
        },
        reply: async value => value
    };
    catalogStore.readCatalog = () => catalogWithMoves;
    try {
        const command = require("../commands/economia/rpg/golpes");
        message.args = ["8"];
        const listing = await command.execute(message);
        assert.match(listing.text, /2 · Golpe três/);
        assert.match(listing.text, /\?golpes 8 aprender/);
        const discordPayload = rpgCommands._internals.makeMoveManagementPayload(
            { platform: "discord", prefix: "?" },
            profile,
            8,
            catalogWithMoves
        );
        assert.equal(
            discordPayload.components[0].components[0].data.custom_id,
            "golpes:learn:8"
        );
        const telegramPayload = rpgCommands._internals.makeMoveManagementPayload(
            { platform: "telegram", prefix: "?" },
            profile,
            8,
            catalogWithMoves
        );
        assert.equal(
            telegramPayload.reply_markup.inline_keyboard[0][0].callback_data,
            "golpes:learn:8:2"
        );
        const forgetSelection = rpgCommands._internals.makeMoveManagementPayload(
            { platform: "discord", prefix: "?" },
            profile,
            8,
            catalogWithMoves,
            { selectedMoveId: 2 }
        );
        assert.equal(
            forgetSelection.components[0].components[0].data.custom_id,
            "golpes:forget:8:2"
        );

        const contextKey = Symbol.for("satbot.componentMessageContext");
        let discordUpdate;
        const discordInteraction = {
            customId: "golpes:learn:8",
            values: ["2"],
            [contextKey]: { ...message, platform: "discord" },
            update: async payload => {
                discordUpdate = payload;
                return payload;
            }
        };
        await command.handleInteraction(discordInteraction);
        assert.equal(
            discordUpdate.components[0].components[0].data.custom_id,
            "golpes:forget:8:2"
        );
        discordInteraction.customId = "golpes:forget:8:2";
        discordInteraction.values = ["0"];
        await command.handleInteraction(discordInteraction);
        assert.deepEqual(profile.characters[0].learnedMoveIds, [1, 2]);
        assert.deepEqual(profile.characters[0].forgottenMoveIds, [0]);

        profile = {
            ascensao: 0,
            initialCharacterId: 8,
            characters: [{
                characterId: 8,
                level: 4,
                learnedMoveIds: [0, 1],
                forgottenMoveIds: [],
                pendingMoveNoticeIds: []
            }]
        };
        let telegramUpdate;
        const telegramInteraction = {
            callbackQuery: { data: "golpes:learn:8:2" },
            [contextKey]: { ...message, platform: "telegram" },
            answerCbQuery: async () => {},
            editMessageText: async (text, options) => {
                telegramUpdate = { text, ...options };
                return telegramUpdate;
            }
        };
        await command.handleInteraction(telegramInteraction);
        assert.equal(
            telegramUpdate.reply_markup.inline_keyboard[0][0].callback_data,
            "golpes:forget:8:2:0"
        );
        telegramInteraction.callbackQuery.data = "golpes:forget:8:2:0";
        await command.handleInteraction(telegramInteraction);
        assert.deepEqual(profile.characters[0].learnedMoveIds, [1, 2]);
        assert.deepEqual(profile.characters[0].forgottenMoveIds, [0]);

        profile = {
            ascensao: 0,
            initialCharacterId: 8,
            characters: [{
                characterId: 8,
                level: 4,
                learnedMoveIds: [0, 1],
                forgottenMoveIds: [],
                pendingMoveNoticeIds: []
            }]
        };
        message.args = ["8", "aprender", "2", "esquecer", "0"];
        const firstSwap = await command.execute(message);
        assert.match(firstSwap.text, /aprendeu Golpe três/);
        assert.match(firstSwap.text, /pode reaprend/);
        assert.deepEqual(profile.characters[0].learnedMoveIds, [1, 2]);
        assert.deepEqual(profile.characters[0].forgottenMoveIds, [0]);

        message.args = ["8", "aprender", "0", "esquecer", "1"];
        await command.execute(message);
        assert.deepEqual(profile.characters[0].learnedMoveIds, [2, 0]);
        assert.deepEqual(profile.characters[0].forgottenMoveIds, [1]);
    } finally {
        catalogStore.readCatalog = originalReadCatalog;
    }
});

test("character lists paginate ten items and expose previous and next buttons", () => {
    const items = Array.from({ length: 21 }, (_, id) => ({ id, nome: `Personagem ${id}` }));
    const firstPage = rpgCommands._internals.makePagedResponse({
        platform: "discord",
        commandName: "catalogo",
        title: "Catálogo",
        items,
        page: 1,
        renderItem: character => `${character.id} · ${character.nome}`,
        viewableCharacters: items.slice(0, 10)
    });
    const middlePage = rpgCommands._internals.makePagedResponse({
        platform: "telegram",
        commandName: "catalogo",
        title: "Catálogo",
        items,
        page: 2,
        renderItem: character => `${character.id} · ${character.nome}`
    });

    assert.match(firstPage.text, /Personagem 9/);
    assert.doesNotMatch(firstPage.text, /Personagem 10/);
    assert.equal(firstPage.components[0].components[0].data.custom_id, "catalogo:view:0:1");
    assert.equal(firstPage.components[2].components[0].data.custom_id, "catalogo:page:2");
    assert.deepEqual(
        middlePage.reply_markup.inline_keyboard.at(-1).map(button => button.callback_data),
        ["catalogo:page:1", "catalogo:page:3"]
    );
    assert.equal(rpgCommands._internals.parsePage([]), 1);
    assert.equal(rpgCommands._internals.parsePage(["pagina", "3"]), 3);
    assert.throws(() => rpgCommands._internals.parsePage(["0"]), /página válido/);
});

test("catalog starts with base buttons and only lists characters after a base is selected", async () => {
    const originalReadCatalog = catalogStore.readCatalog;
    catalogStore.readCatalog = () => ({
        ...catalog,
        personagens: [
            catalog.personagens[0],
            { ...catalog.personagens[0], id: 1, nome: "Personagem Original", base: "ORIGINAL <&>" }
        ]
    });

    try {
        let payload;
        const central = { id: "catalog-bases-test" };
        const profile = {
            xp: 0,
            globalCurrency: 0,
            initialCharacterId: null,
            characters: []
        };
        const message = {
            platform: "discord",
            userId: "123",
            functions: {
                centralAccounts: {
                    findByPlatform: () => central,
                    getRpgProfile: () => profile
                }
            },
            reply: async value => {
                payload = value;
            }
        };

        await rpgCommands._internals.executeAction(message, "catalog");
        assert.match(payload.embed.title, /BASES DO CATÁLOGO RPG/);
        assert.match(payload.embed.description, /Base 1 · ORIGINAL/);
        assert.match(payload.embed.description, /Base 2 · REZERO/);
        assert.match(payload.embed.description, /Sem personagens ainda\? Escolha um comum como inicial/);
        assert.doesNotMatch(payload.embed.description, /Bruxa Gélida|Personagem Original/);
        assert.equal(payload.components[0].components[0].data.custom_id, "catalogo:base:1:1");

        profile.characters.push({ characterId: 1, level: 1, learnedMoveIds: [] });
        await rpgCommands._internals.executeAction(message, "catalog");
        assert.doesNotMatch(payload.embed.description, /Você ainda não possui personagens/);

        profile.characters.length = 0;
        message.platform = "telegram";
        await rpgCommands._internals.executeAction(message, "catalog");
        assert.equal(payload.parse_mode, "HTML");
        assert.match(payload.text, /<b>📚 BASES DO CATÁLOGO RPG<\/b>/);
        assert.match(payload.text, /🎬 <b>Base 1 · ORIGINAL &lt;&amp;&gt;<\/b>/);

        message.platform = "discord";
        await rpgCommands._internals.executeAction(message, "catalog", ["base", "2"]);
        assert.equal(payload.embed.title, "🎴 REZERO");
        assert.match(payload.embed.description, /🎴 \*\*#0 Bruxa Gélida\*\* · ✨ Comum/);
        assert.doesNotMatch(payload.embed.description, /HP \d|Mana \d|Stamina \d|Agilidade \d/);
        assert.match(payload.embed.description, /Bruxa Gélida/);
        assert.doesNotMatch(payload.embed.description, /Personagem Original/);
        assert.equal(payload.components[0].components[0].data.custom_id, "catalogo:view:0:1:2:1");
        assert.equal(payload.components.at(-1).components[0].data.custom_id, "catalogo:basespage:1");
    } finally {
        catalogStore.readCatalog = originalReadCatalog;
    }
});

test("Discord and Telegram catalog buttons open a character card with return and initial actions", async () => {
    const originalReadCatalog = catalogStore.readCatalog;
    const originalMediaDir = catalogStore.MEDIA_DIR;
    const mediaDir = await fs.mkdtemp(path.join(os.tmpdir(), "rpg-catalog-"));
    const portrait = await sharp({
        create: {
            width: 80,
            height: 120,
            channels: 3,
            background: "#d8efff"
        }
    }).jpeg().toBuffer();
    await fs.writeFile(path.join(mediaDir, "0.jpg"), portrait);
    catalogStore.MEDIA_DIR = mediaDir;
    catalogStore.readCatalog = () => catalog;

    const central = { id: "catalog-button-test", name: "Jogador" };
    const profile = {
        xp: 0,
        globalCurrency: 0,
        initialCharacterId: null,
        characters: []
    };
    const makeMessage = platform => ({
        platform,
        userId: "123",
        functions: {
            centralAccounts: {
                findByPlatform: () => central,
                getRpgProfile: () => profile
            }
        }
    });

    try {
        profile.characters.push({ characterId: 0, level: 2, learnedMoveIds: [0] });
        const ownedMessage = {
            ...makeMessage("discord"),
            reply: async payload => payload
        };
        const ownedList = await rpgCommands._internals.executeAction(ownedMessage, "personagens");
        assert.equal(
            ownedList.components[0].components[0].data.custom_id,
            "meus_personagens:view:0:1"
        );

        let ownedCard;
        const ownedView = {
            customId: "meus_personagens:view:0:1",
            [Symbol.for("satbot.componentMessageContext")]: makeMessage("discord"),
            reply: async payload => {
                ownedCard = payload;
            }
        };
        await rpgCommands.handleInteraction(ownedView, ["meus_personagens"]);
        assert.deepEqual(
            ownedCard.components.map(row => row.components[0].data.custom_id),
            ["meus_personagens:back:1", "catalogo:initial:0"]
        );

        let ownedListPage;
        const ownedBack = {
            customId: "meus_personagens:back:1",
            [Symbol.for("satbot.componentMessageContext")]: makeMessage("discord"),
            update: async payload => {
                ownedListPage = payload;
            }
        };
        await rpgCommands.handleInteraction(ownedBack, ["meus_personagens"]);
        assert.equal(
            ownedListPage.components[0].components[0].data.custom_id,
            "meus_personagens:view:0:1"
        );

        profile.characters = [];
        let discordCharacterList;
        const discordBase = {
            customId: "catalogo:base:1:1",
            [Symbol.for("satbot.componentMessageContext")]: makeMessage("discord"),
            update: async payload => {
                discordCharacterList = payload;
            }
        };
        await rpgCommands.handleInteraction(discordBase, ["catalogo"]);
        assert.equal(discordCharacterList.embeds[0].data.title, "🎴 REZERO");
        assert.match(discordCharacterList.embeds[0].data.description, /🎴 \*\*#0 Bruxa Gélida\*\* · ✨ Comum/);
        assert.doesNotMatch(discordCharacterList.embeds[0].data.description, /HP \d|Mana \d|Stamina \d|Agilidade \d/);
        assert.equal(
            discordCharacterList.components[0].components[0].data.custom_id,
            "catalogo:view:0:1:1:1"
        );

        let discordPayload;
        const discordInteraction = {
            customId: "catalogo:view:0:1:1:1",
            [Symbol.for("satbot.componentMessageContext")]: makeMessage("discord"),
            reply: async payload => {
                discordPayload = payload;
            }
        };
        await rpgCommands.handleInteraction(discordInteraction, ["catalogo"]);

        assert.equal(discordPayload.files[0].name, "rpg-personagem-0.png");
        assert.equal(discordPayload.embeds[0].data.title, "Bruxa Gélida");
        assert.equal(typeof discordPayload.embeds[0].data.color, "number");
        assert.deepEqual(
            discordPayload.components.map(row => row.components[0].data.custom_id),
            ["catalogo:backbase:1:1:1", "catalogo:initial:0"]
        );

        let telegramCharacterList;
        const telegramBase = {
            callbackQuery: {
                data: "catalogo:base:1:1",
                message: {}
            },
            [Symbol.for("satbot.componentMessageContext")]: makeMessage("telegram"),
            answerCbQuery: async () => {},
            editMessageText: async (text, options) => {
                telegramCharacterList = { text, options };
            }
        };
        await rpgCommands.handleInteraction(telegramBase, ["catalogo"]);
        assert.equal(
            telegramCharacterList.options.reply_markup.inline_keyboard[0][0].callback_data,
            "catalogo:view:0:1:1:1"
        );
        assert.equal(telegramCharacterList.options.parse_mode, "HTML");
        assert.match(telegramCharacterList.text, /<b>🎴 REZERO<\/b>/);
        assert.match(telegramCharacterList.text, /🎴 <b>#0 Bruxa Gélida<\/b> · ✨ Comum/);
        assert.doesNotMatch(telegramCharacterList.text, /HP \d|Mana \d|Stamina \d|Agilidade \d/);

        let telegramPhotoOptions;
        const telegramInteraction = {
            callbackQuery: {
                data: "catalogo:view:0:1:1:1",
                message: {}
            },
            [Symbol.for("satbot.componentMessageContext")]: makeMessage("telegram"),
            answerCbQuery: async () => {},
            replyWithPhoto: async (_photo, options) => {
                telegramPhotoOptions = options;
            }
        };
        await rpgCommands.handleInteraction(telegramInteraction, ["catalogo"]);

        assert.deepEqual(
            telegramPhotoOptions.reply_markup.inline_keyboard.map(row => row[0].callback_data),
            ["catalogo:backbase:1:1:1", "catalogo:initial:0"]
        );
        assert.equal(telegramPhotoOptions.parse_mode, "HTML");
        assert.match(telegramPhotoOptions.caption, /<b>Bruxa Gélida<\/b>/);

        let discordList;
        const discordBack = {
            customId: "catalogo:backbase:1:1:1",
            [Symbol.for("satbot.componentMessageContext")]: makeMessage("discord"),
            update: async payload => {
                discordList = payload;
            }
        };
        await rpgCommands.handleInteraction(discordBack, ["catalogo"]);
        assert.equal(discordList.embeds[0].data.title, "🎴 REZERO");
        assert.match(discordList.embeds[0].data.description, /🎴 \*\*#0 Bruxa Gélida\*\* · ✨ Comum/);
        assert.equal(discordList.components[0].components[0].data.custom_id, "catalogo:view:0:1:1:1");

        let telegramList;
        const telegramBack = {
            callbackQuery: {
                data: "catalogo:backbase:1:1:1",
                message: { chat: { id: 123 }, message_id: 456, photo: [{}] }
            },
            [Symbol.for("satbot.componentMessageContext")]: makeMessage("telegram"),
            answerCbQuery: async () => {},
            editMessageCaption: async () => {},
            telegram: {
                sendMessage: async (_chatId, text, options) => {
                    telegramList = { text, options };
                }
            }
        };
        await rpgCommands.handleInteraction(telegramBack, ["catalogo"]);
        assert.match(telegramList.text, /<b>🎴 REZERO<\/b>/);
        assert.match(telegramList.text, /🎴 <b>#0 Bruxa Gélida<\/b> · ✨ Comum/);
        assert.equal(
            telegramList.options.reply_markup.inline_keyboard[0][0].callback_data,
            "catalogo:view:0:1:1:1"
        );
    } finally {
        catalogStore.readCatalog = originalReadCatalog;
        catalogStore.MEDIA_DIR = originalMediaDir;
        await fs.rm(mediaDir, { recursive: true, force: true });
    }
});

test("WhatsApp catalog lists bases first and pages characters only within a selected base", async () => {
    const originalReadCatalog = catalogStore.readCatalog;
    const originalMediaDir = catalogStore.MEDIA_DIR;
    const mediaDir = await fs.mkdtemp(path.join(os.tmpdir(), "rpg-whatsapp-catalog-"));
    const portrait = await sharp({
        create: {
            width: 80,
            height: 120,
            channels: 3,
            background: "#d8efff"
        }
    }).jpeg().toBuffer();
    await fs.writeFile(path.join(mediaDir, "0.jpg"), portrait);
    catalogStore.MEDIA_DIR = mediaDir;
    const characters = [
        ...Array.from({ length: 11 }, (_, id) => ({
            ...catalog.personagens[0],
            id,
            nome: `Personagem ${id}`,
            base: "REZERO"
        })),
        ...Array.from({ length: 11 }, (_, id) => ({
            ...catalog.personagens[0],
            id: id + 11,
            nome: `Base ${id}`,
            base: `BASE ${id}`
        }))
    ];
    catalogStore.readCatalog = () => ({
        ...catalog,
        personagens: characters
    });

    try {
        const central = { id: "whatsapp-test", name: "Jogador" };
        const message = {
            platform: "whatsapp",
            userId: "123",
            prefix: "?",
            functions: {
                centralAccounts: {
                    findByPlatform: () => central,
                    getRpgProfile: () => ({
                        xp: 0,
                        globalCurrency: 0,
                        initialCharacterId: null,
                        characters: []
                    })
                }
            },
            reply: async payload => payload,
            replyImg: async payload => payload
        };

        const baseList = await rpgCommands._internals.executeAction(message, "catalog");
        const secondBasePage = await rpgCommands._internals.executeAction(message, "catalog", ["2"]);
        const selectedBase = await rpgCommands._internals.executeAction(message, "catalog", ["base", "12"]);
        const secondCharacterPage = await rpgCommands._internals.executeAction(message, "catalog", ["base", "12", "2"]);
        await assert.rejects(
            rpgCommands._internals.executeAction(message, "view", ["0"]),
            /Você não possui Personagem 0/
        );
        const unownedError = await rpgCommands.execute(message, "view", ["0"]);
        assert.match(unownedError.text, /Você não possui Personagem 0/);
        assert.match(unownedError.text, /\?personagem 0/);
        const oldCharacterCommand = await rpgCommands._internals.executeAction(message, "catalog", [
            "personagem", "0"
        ]);
        const characterCard = await rpgCommands._internals.executeAction(message, "catalog-character", ["0"]);

        assert.match(baseList.text, /\*📚 BASES DO CATÁLOGO RPG\*/);
        assert.match(baseList.text, /Sem personagens ainda\? Escolha um comum como inicial/);
        assert.match(baseList.text, /BASE 0/);
        assert.doesNotMatch(baseList.text, /Personagem 0/);
        assert.match(secondBasePage.text, /Página 2\/2/);
        assert.match(secondBasePage.text, /\*Base 12:\* REZERO/);
        assert.match(selectedBase.text, /\*📄 1\/2\*/);
        assert.match(selectedBase.text, /\*🎴 REZERO\*/);
        assert.match(selectedBase.text, /🎴 \*#9 Personagem 9\* · ✨ Comum/);
        assert.match(selectedBase.text, /📄 Página: \?catalogo base 12 <n>/);
        assert.match(selectedBase.text, /🎴 Card: \?personagem <id ou nome>/);
        assert.doesNotMatch(selectedBase.text, /HP \d|Mana \d|Stamina \d|Agilidade \d/);
        assert.doesNotMatch(selectedBase.text, /Personagem 10|BASE 0/);
        assert.match(secondCharacterPage.text, /\*📄 2\/2\*/);
        assert.match(secondCharacterPage.text, /Personagem 10/);
        assert.match(oldCharacterCommand.text, /use \?personagem/);
        assert.match(oldCharacterCommand.text, /id ou nome/);
        assert.match(characterCard.caption, /↩️ \*Voltar:\* `\?catalogo 1`/);
        assert.match(characterCard.caption, /\?catalogo escolher 0/);
    } finally {
        catalogStore.readCatalog = originalReadCatalog;
        catalogStore.MEDIA_DIR = originalMediaDir;
        await fs.rm(mediaDir, { recursive: true, force: true });
    }
});
