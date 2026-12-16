const assert = require("node:assert/strict");
const test = require("node:test");
const sharp = require("sharp");
const commands = require("../functions/rpgBattleCommands");
const banner = require("../functions/rpgBattleBanner");

test("battle commands are registered separately and challenge targets support mentions and replies", () => {
    const commandNames = [
        "equipe",
        "desafiar",
        "aceitar_desafio",
        "recusar_desafio",
        "ataque",
        "desistir_desafio",
        "status_batalha"
    ];
    for (const name of commandNames) {
        const command = require(`../commands/economia/rpg/${name}`);
        assert.equal(command.name, name);
        assert.equal(typeof command.execute, "function");
        assert.match(command.usage, /^\{prefix\}/);
    }

    const getTarget = commands._internals.getChallengeTargetIdentifier;
    assert.equal(getTarget({
        platform: "discord",
        raw: { mentions: { users: { first: () => ({ id: "mentioned-user" }) } } },
        quoted: { userId: "quoted-user" },
        args: ["argument-user"]
    }), "mentioned-user");
    assert.equal(getTarget({
        platform: "whatsapp",
        quoted: { userId: "quoted-user" },
        args: []
    }), "quoted-user");
    assert.equal(getTarget({
        platform: "telegram",
        args: ["@target"]
    }), "@target");
});

test("admin RPG command cancels all current group battles and requires admin access", async () => {
    const command = require("../commands/adm/rpg/cancelar_batalhas");
    let cancellations = 0;
    const message = {
        sender: { isAdmin: true },
        functions: {
            rpgBattle: {
                cancelAllInGroup() {
                    cancellations += 1;
                    return { challenges: 2, battles: 1 };
                }
            }
        },
        reply: async payload => payload
    };

    const result = await command.execute(message);
    assert.match(result.text, /2 desafio\(s\) e 1 batalha\(s\) encerrados/);
    assert.equal(cancellations, 1);

    message.sender.isAdmin = false;
    assert.match((await command.execute(message)).text, /Apenas administradores/);
    assert.equal(cancellations, 1);
});

test("challenge payloads include the challenge banner and platform-specific formatting and controls", async () => {
    const challenge = {
        id: "challenge-1",
        challenger: {
            name: "Challenger",
            team: [{
                characterId: 0,
                name: "Fighter",
                level: 2,
                hp: 110,
                maxHp: 110,
                mana: 100,
                maxMana: 100,
                stamina: 75,
                maxStamina: 75,
                effects: []
            }]
        },
        opponent: {
            name: "Target",
            platformId: "123456"
        }
    };

    const discord = await commands._internals.makeChallengePayload({ platform: "discord", prefix: "?" }, challenge, { personagens: [] });
    assert.equal(discord.embed.title, "⚔️ Desafio de batalha RPG");
    assert.match(discord.embed.description, /<@123456>/);
    assert.match(discord.embed.description, /\?aceitar\\_desafio/);
    assert.equal(discord.embed.image.url, "attachment://desafio-challenge-1.png");
    assert.equal(discord.files[0].name, "desafio-challenge-1.png");
    assert.equal(Buffer.isBuffer(discord.files[0].attachment), true);
    const challengeMeta = await sharp(discord.files[0].attachment).metadata();
    assert.equal(challengeMeta.width, banner.BANNER_WIDTH);
    assert.equal(challengeMeta.height, banner.CHALLENGE_BANNER_HEIGHT);
    assert.equal(discord.text, undefined);
    assert.equal(discord.allowedMentions.users[0], "123456");
    assert.equal(discord.components.length, 1);
    assert.equal(discord.components[0].components.length, 2);

    const telegram = await commands._internals.makeChallengePayload({ platform: "telegram", prefix: "?" }, challenge, { personagens: [] });
    assert.equal(Buffer.isBuffer(telegram.image), true);
    assert.equal(telegram.parse_mode, "HTML");
    assert.match(telegram.caption, /tg:\/\/user\?id=123456/);
    assert.match(telegram.caption, /\?recusar_desafio/);
    assert.equal(telegram.reply_markup.inline_keyboard.length, 2);

    const whatsapp = await commands._internals.makeChallengePayload({ platform: "whatsapp" }, {
        ...challenge,
        opponent: { ...challenge.opponent, platformId: "123456@s.whatsapp.net" }
    }, { personagens: [] });
    assert.equal(Buffer.isBuffer(whatsapp.image), true);
    assert.match(whatsapp.caption, /@123456/);
    assert.deepEqual(whatsapp.mentions, ["123456@s.whatsapp.net"]);
});

test("team command banner shows the saved formation and provides platform-specific edit controls", async () => {
    const profile = {
        teamCharacterIds: [0],
        characters: [{ characterId: 0, level: 2, learnedMoveIds: [] }]
    };
    const catalog = {
        personagens: [{
            id: 0,
            nome: "Fighter",
            hp: 100,
            mana: 80,
            stamina: 60,
            agilidade: 10,
            media: []
        }]
    };
    const discord = await commands._internals.makeCurrentTeamPayload(
        { platform: "discord", prefix: "?" },
        profile,
        catalog
    );
    assert.equal(discord.embed.title, "🧩 Sua equipe RPG");
    assert.match(discord.embed.description, /Formação atual: 1\/3/);
    assert.equal(discord.files[0].name, "equipe-rpg.png");
    assert.ok(discord.components.flatMap(row => row.components).some(button =>
        button.data.custom_id === "equipe:open"
    ));
    const metadata = await sharp(discord.files[0].attachment).metadata();
    assert.equal(metadata.width, banner.BANNER_WIDTH);
    assert.equal(metadata.height, banner.TEAM_BANNER_HEIGHT);

    const whatsapp = await commands._internals.makeCurrentTeamPayload(
        { platform: "whatsapp", prefix: "!" },
        profile,
        catalog
    );
    assert.match(whatsapp.caption, /SUA EQUIPE RPG/);
    assert.match(whatsapp.caption, /!equipe <id1>/);
    assert.equal(Buffer.isBuffer(whatsapp.image), true);

    const saved = await commands._internals.makeCurrentTeamPayload(
        { platform: "whatsapp", prefix: "!" },
        profile,
        catalog,
        { saved: true }
    );
    assert.match(saved.caption, /Equipe salva/);
    assert.match(saved.caption, /0 · Fighter/);

    const slot = banner._internals.renderFighterSlot({
        characterId: 0,
        name: "Fighter",
        level: 1,
        hp: 100,
        maxHp: 100,
        mana: 50,
        maxMana: 50,
        stamina: 50,
        maxStamina: 50
    }, {
        x: 0,
        y: 0,
        slotNumber: 1,
        sideColor: "#5aa9f5",
        isActor: false,
        isTarget: false,
        isWinner: false,
        hasPortrait: false
    });
    assert.match(slot, /ID 0/);
});

test("battle payload marks and mentions the player whose turn it is per platform", async () => {
    const battle = {
        id: "battle-1",
        round: 1,
        status: "active",
        platform: "discord",
        chatId: "group-1",
        threadId: null,
        players: [
            {
                name: "Player One",
                platformId: "123456",
                team: [{
                    characterId: 0,
                    name: "Fighter",
                    level: 3,
                    hp: 80,
                    maxHp: 100,
                    mana: 45,
                    maxMana: 100,
                    stamina: 30,
                    maxStamina: 75,
                    effects: []
                }]
            },
            {
                name: "Player Two",
                platformId: "654321",
                team: [{
                    characterId: 0,
                    name: "Target",
                    level: 1,
                    hp: 60,
                    maxHp: 110,
                    mana: 90,
                    maxMana: 100,
                    stamina: 70,
                    maxStamina: 75,
                    effects: []
                }]
            }
        ]
    };
    const store = {
        getTurnState: () => ({
            actor: {
                side: 0,
                characterIndex: 0,
                player: battle.players[0],
                fighter: battle.players[0].team[0]
            },
            availableTargets: [{
                targetIndex: 1,
                characterIndex: 0,
                characterId: 0,
                name: "Target",
                hp: 60,
                maxHp: 110
            }],
            availableMoves: [{
                id: 7,
                nome: "Corte de vento",
                dano: 20,
                damageAtLevel: 22,
                custo: { mana: 3, stamina: 2, hp: 1 }
            }, {
                id: 8,
                nome: "Golpe extra",
                dano: 4,
                damageAtLevel: 4,
                custo: { mana: 1, stamina: 1, hp: 0 }
            }]
        })
    };
    const makePayload = platform => commands._internals.makeBattlePayload(
        { platform, prefix: "?" },
        battle,
        store,
        [
            "Correção de golpes: Fighter aprendeu Corte de vento.",
            "Fighter atingiu Target. Dano: 18."
        ],
        { personagens: [] }
    );
    const pendingEvents = commands._internals.getMoveProgressEvents(
        { prefix: "?" },
        {
            learnedMoveEvents: [],
            pendingMoveEvents: [{
                characterId: 8,
                characterName: "Fighter",
                moveNames: ["Golpe novo"]
            }]
        }
    );
    assert.match(pendingEvents[0], /Golpe novo/);
    assert.match(pendingEvents[0], /\?golpes 8/);

    const discord = await makePayload("discord");
    assert.match(discord.embed.description, /🔔 Vez de <@123456>/);
    assert.match(discord.embed.description, /Atacante: Fighter/);
    assert.match(discord.embed.description, /Alvo: aleatório se não informar/);
    assert.match(discord.embed.description, /🔹 1 · Target \\\(ID 0\\\) — 60\/110 HP/);
    assert.match(discord.embed.description, /\*\*📜 Ações da rodada\*\*/);
    assert.match(discord.embed.description, /\*\*⚔️ Golpes disponíveis\*\*/);
    assert.match(
        discord.embed.description,
        /Corte de vento\n💥 Dano ajustado ao nível 3: 22\n🔷 Mana: 3\n🟡 Stamina: 2\n❤️ HP: 1\n\n🔹 8 · Golpe extra\n💥 Dano ajustado ao nível 3: 4/
    );
    assert.doesNotMatch(discord.embed.description, /💥 Dano: 20/);
    assert.match(discord.embed.description, /🔷 Mana: 3/);
    assert.match(discord.embed.description, /Correção de golpes: Fighter aprendeu Corte de vento/);
    assert.match(discord.embed.description, /✨ Fighter atingiu Target/);
    assert.doesNotMatch(discord.embed.description, /HP 80\/100/);
    assert.doesNotMatch(discord.embed.description, /Rodada 1/);
    assert.equal(discord.text, undefined);
    assert.equal(discord.embed.image.url, "attachment://batalha-battle-1.png");
    assert.equal(discord.files[0].name, "batalha-battle-1.png");
    assert.equal(Buffer.isBuffer(discord.files[0].attachment), true);
    const discordMeta = await sharp(discord.files[0].attachment).metadata();
    assert.equal(discordMeta.format, "png");
    assert.equal(discordMeta.width, banner.BANNER_WIDTH);
    assert.equal(discordMeta.height, banner.BANNER_HEIGHT);
    assert.deepEqual(discord.allowedMentions, { users: ["123456"] });

    const telegram = await makePayload("telegram");
    assert.equal(Buffer.isBuffer(telegram.image), true);
    assert.match(telegram.caption, /<a href="tg:\/\/user\?id=123456">Player One<\/a>/);
    assert.match(telegram.caption, /Atacante: Fighter/);
    assert.match(telegram.caption, /Alvo: aleatório se não informar/);
    assert.match(telegram.caption, /1 · Target \(ID 0\) — 60\/110 HP/);
    assert.match(telegram.caption, /<b>📜 Ações da rodada<\/b>/);
    assert.match(telegram.caption, /<b>⚔️ Golpes disponíveis<\/b>/);
    assert.match(telegram.caption, /Dano ajustado ao nível 3: 22\n🔷 Mana: 3\n🟡 Stamina: 2\n❤️ HP: 1\n\n🔹 8 · Golpe extra/);
    assert.match(telegram.caption, /🔷 Mana: 3/);
    assert.match(telegram.caption, /Correção de golpes: Fighter aprendeu Corte de vento/);
    assert.match(telegram.caption, /✨ Fighter atingiu Target/);

    battle.players[0].platformId = "123456@s.whatsapp.net";
    const whatsapp = await makePayload("whatsapp");
    assert.equal(Buffer.isBuffer(whatsapp.image), true);
    assert.match(whatsapp.caption, /Vez de @123456/);
    assert.match(whatsapp.caption, /\*📜 Ações da rodada\*/);
    assert.match(whatsapp.caption, /\*🔢 Ações disponíveis\*/);
    assert.match(whatsapp.caption, /1\. ⚔️ Corte de vento \(ID 7\)/);
    assert.match(whatsapp.caption, /1\. 👤 Target \(ID 0\) — 60\/110 HP/);
    assert.match(whatsapp.caption, /0\. 🏳️ Desistir da batalha/);
    assert.match(whatsapp.caption, /Apenas quem está na vez pode agir/);
    assert.match(whatsapp.caption, /em até 2 minutos/);
    assert.match(whatsapp.caption, /ataque <nome ou id>/);
    assert.match(whatsapp.caption, /Envie o número do golpe e o número do alvo\./);
    assert.match(whatsapp.caption, /Exemplo: 1 2/);
    assert.match(whatsapp.caption, /O primeiro número é o golpe; o segundo é o alvo\./);
    assert.match(whatsapp.caption, /curas usam alguém da sua equipe; ataques, um adversário/);
    assert.match(whatsapp.caption, /somente o número do golpe, o alvo será escolhido aleatoriamente/);
    assert.match(whatsapp.caption, /Consulte as ações novamente com .*status_batalha/);
    assert.match(
        whatsapp.caption,
        /Corte de vento \(ID 7\)\n💥 Dano ajustado ao nível 3: 22\n🔷 Mana: 3\n🟡 Stamina: 2\n❤️ HP: 1\n\n2\. ⚔️ Golpe extra/
    );
    assert.doesNotMatch(whatsapp.caption, /💥 Dano: 20/);
    assert.match(whatsapp.caption, /🔷 Mana: 3/);
    assert.match(whatsapp.caption, /Correção de golpes: Fighter aprendeu Corte de vento/);
    assert.match(whatsapp.caption, /✨ Fighter atingiu Target/);
    assert.deepEqual(whatsapp.mentions, ["123456@s.whatsapp.net"]);

    battle.players[0].platformId = "123456";
    const previousRegistry = global.platformRegistry;
    let sent;
    global.platformRegistry = {
        discord: {
            sendText: async (...args) => {
                sent = args;
                return "message-1";
            }
        }
    };
    try {
        await commands._internals.sendPublicUpdate(
            { platform: "discord", prefix: "?" },
            battle,
            store,
            [],
            { personagens: [] }
        );
        assert.match(sent[2], /🔔 Vez de <@123456>/);
        assert.equal(sent[3].content, undefined);
        assert.deepEqual(sent[3].allowedMentions, { users: ["123456"] });
        assert.equal(sent[3].files[0].name, "batalha-battle-1.png");
        assert.equal(sent[3].embed.image.url, "attachment://batalha-battle-1.png");
    } finally {
        global.platformRegistry = previousRegistry;
    }
});

test("battle target selectors are available on Discord and Telegram", () => {
    const battle = { id: "battle-1" };
    const store = {
        getTurnState: () => ({
            availableMoves: [{ id: 7, nome: "Corte de vento" }],
            availableTargets: [
                { targetIndex: 1, characterId: 2, name: "Beta", hp: 80, maxHp: 100 },
                { targetIndex: 2, characterId: 3, name: "Gamma", hp: 60, maxHp: 90 }
            ]
        })
    };
    const discord = commands._internals.makeTargetSelectionPayload(
        { platform: "discord" },
        battle,
        store,
        7
    );
    const menu = discord.components[0].components[0].toJSON();
    assert.equal(menu.custom_id, "equipe:target:battle-1:7");
    assert.deepEqual(menu.options.map(option => option.value), ["0", "1", "2"]);

    const telegram = commands._internals.makeTargetSelectionPayload(
        { platform: "telegram" },
        battle,
        store,
        7
    );
    assert.deepEqual(
        telegram.reply_markup.inline_keyboard.flat().map(button => button.callback_data),
        [
            "equipe:target:battle-1:7:0",
            "equipe:target:battle-1:7:1",
            "equipe:target:battle-1:7:2"
        ]
    );
});

test("Discord and Telegram battle buttons open target selection and execute the selected target", async () => {
    const battle = { id: "battle-1" };
    const turn = {
        actor: {
            player: { centralId: "central-1" }
        },
        availableMoves: [{ id: 7, nome: "Corte de vento" }],
        availableTargets: [
            { targetIndex: 1, characterId: 2, name: "Beta", hp: 80, maxHp: 100 },
            { targetIndex: 2, characterId: 3, name: "Gamma", hp: 60, maxHp: 90 }
        ]
    };
    const attacks = [];
    const store = {
        getBattleForPlayer: () => battle,
        getTurnState: () => turn,
        async attack(input) {
            attacks.push(input);
            return { expired: true };
        }
    };
    const centralAccounts = {
        findByPlatform: () => ({ id: "central-1", name: "Player" })
    };
    const makeContext = platform => ({
        platform,
        chatId: "group-1",
        chatType: "group",
        isPrivate: false,
        userId: "user-1",
        prefix: "?",
        raw: platform === "discord" ? { guildId: "guild-1" } : { chat: { id: "group-1" } },
        functions: { centralAccounts, rpgBattle: store }
    });

    const discordUpdates = [];
    const discordAttack = {
        customId: "equipe:attack:battle-1:7",
        update: async payload => discordUpdates.push(payload)
    };
    discordAttack[Symbol.for("satbot.componentMessageContext")] = makeContext("discord");
    assert.equal(await commands.handleInteraction(discordAttack), true);
    assert.equal(discordUpdates[0].components[0].components[0].data.custom_id,
        "equipe:target:battle-1:7");

    const discordTarget = {
        customId: "equipe:target:battle-1:7",
        values: ["2"],
        reply: async () => {}
    };
    discordTarget[Symbol.for("satbot.componentMessageContext")] = makeContext("discord");
    assert.equal(await commands.handleInteraction(discordTarget), true);

    const telegramEdits = [];
    const telegramAttack = {
        callbackQuery: { data: "equipe:attack:battle-1:7" },
        answerCbQuery: async () => {},
        editMessageCaption: async (text, options) => telegramEdits.push({ text, options })
    };
    telegramAttack[Symbol.for("satbot.componentMessageContext")] = makeContext("telegram");
    assert.equal(await commands.handleInteraction(telegramAttack), true);
    assert.deepEqual(
        telegramEdits[0].options.reply_markup.inline_keyboard.flat().map(button =>
            button.callback_data
        ),
        [
            "equipe:target:battle-1:7:0",
            "equipe:target:battle-1:7:1",
            "equipe:target:battle-1:7:2"
        ]
    );

    const telegramTarget = {
        callbackQuery: { data: "equipe:target:battle-1:7:2" },
        answerCbQuery: async () => {},
        telegram: { sendMessage: async () => {} }
    };
    telegramTarget[Symbol.for("satbot.componentMessageContext")] = makeContext("telegram");
    assert.equal(await commands.handleInteraction(telegramTarget), true);
    assert.deepEqual(attacks, [
        {
            battleId: "battle-1",
            centralId: "central-1",
            moveId: "7",
            targetIndex: 2
        },
        {
            battleId: "battle-1",
            centralId: "central-1",
            moveId: "7",
            targetIndex: 2
        }
    ]);
});

test("WhatsApp numeric battle input uses the selected action and ignores messages outside the player's turn", async () => {
    let attack;
    const battle = {
        id: "battle-numeric",
        players: [{ name: "Player One", platformId: "123@s.whatsapp.net" }]
    };
    const message = {
        platform: "whatsapp",
        chatId: "group-1@g.us",
        chatType: "group",
        isPrivate: false,
        userId: "123@s.whatsapp.net",
        text: "1",
        raw: { groupId: "group-1@g.us" },
        functions: {
            centralAccounts: {
                findByPlatform: (_platform, id) => ({ id: `central-${id}`, name: "Player One" })
            },
            rpgBattle: {
                getBattleForPlayer: () => battle,
                getTurnState: () => ({
                    actor: { player: { centralId: "central-123@s.whatsapp.net" } },
                    availableMoves: [{ id: 17 }]
                }),
                async attack(input) {
                    attack = input;
                    return { expired: true };
                }
            }
        },
        reply: async payload => payload
    };

    assert.equal(await commands.handleWhatsAppTurnInput(message), true);
    assert.deepEqual(attack, {
        battleId: "battle-numeric",
        centralId: "central-123@s.whatsapp.net",
        moveId: 17,
        targetIndex: null
    });

    test("text attack command parses an explicit target and keeps the target optional", async () => {
        const catalogStore = require("../functions/rpgMaker");
        const previousReadCatalog = catalogStore.readCatalog;
        const attacks = [];
        const message = {
            platform: "discord",
            chatId: "group-1",
            chatType: "group",
            isPrivate: false,
            userId: "user-1",
            prefix: "?",
            raw: { guildId: "guild-1" },
            functions: {
                centralAccounts: {
                    findByPlatform: () => ({ id: "central-1", name: "Player" })
                },
                rpgBattle: {
                    getBattleForPlayer: () => ({ id: "battle-1" }),
                    async attack(input) {
                        attacks.push(input);
                        return { expired: true };
                    }
                }
            },
            reply: async payload => payload
        };
        catalogStore.readCatalog = () => ({
            personagens: [],
            golpes: [{ id: 7, nome: "Corte de vento" }]
        });

        try {
            await commands.executeAction(message, "attack", ["7", "2"]);
            await commands.executeAction(message, "attack", ["Corte", "de", "vento", "2"]);
            await commands.executeAction(message, "attack", ["Corte", "de", "vento"]);
            assert.deepEqual(attacks, [
                {
                    battleId: "battle-1",
                    centralId: "central-1",
                    moveId: 7,
                    targetIndex: 2
                },
                {
                    battleId: "battle-1",
                    centralId: "central-1",
                    moveId: 7,
                    targetIndex: 2
                },
                {
                    battleId: "battle-1",
                    centralId: "central-1",
                    moveId: 7,
                    targetIndex: null
                }
            ]);
        } finally {
            catalogStore.readCatalog = previousReadCatalog;
        }
    });

    attack = null;
    message.text = "1 2";
    assert.equal(await commands.handleWhatsAppTurnInput(message), true);
    assert.deepEqual(attack, {
        battleId: "battle-numeric",
        centralId: "central-123@s.whatsapp.net",
        moveId: 17,
        targetIndex: 2
    });

    attack = null;
    message.userId = "456@s.whatsapp.net";
    assert.equal(await commands.handleWhatsAppTurnInput(message), false);
    assert.equal(attack, null);
});

test("core routes plain WhatsApp numeric messages to the battle handler", async () => {
    const core = require("../core");
    const functions = core.getFunctions();
    const previousHandler = functions.rpgBattleCommands;
    const previousCentralAccounts = functions.centralAccounts;
    const previousStartedAt = core.status.startedAt;
    const previousInitialSetup = core.status.initialSetup;
    const inputs = [];
    functions.rpgBattleCommands = {
        async handleWhatsAppTurnInput(message) {
            inputs.push(message.text);
            return true;
        }
    };
    functions.centralAccounts = {
        async getOrCreateByPlatform() {
            return { id: "central-player" };
        }
    };
    core.status.startedAt = Date.now();
    core.status.initialSetup = true;

    try {
        await core.handleMessage({
            platform: "whatsapp",
            chatId: "group-1@g.us",
            chatType: "group",
            isPrivate: false,
            userId: "player@s.whatsapp.net",
            text: "1 1",
            raw: {},
            reply: async () => {}
        });

        for (const text of ["1 2", "2 1", "2"]) {
            await core.handleMessage({
                platform: "whatsapp",
                chatId: "group-1@g.us",
                chatType: "group",
                isPrivate: false,
                userId: "player@s.whatsapp.net",
                text,
                raw: {},
                reply: async () => {}
            });
        }

        assert.deepEqual(inputs, ["1 1", "1 2", "2 1", "2"]);
    } finally {
        if (previousHandler) functions.rpgBattleCommands = previousHandler;
        else delete functions.rpgBattleCommands;
        if (previousCentralAccounts) functions.centralAccounts = previousCentralAccounts;
        else delete functions.centralAccounts;
        core.status.startedAt = previousStartedAt;
        core.status.initialSetup = previousInitialSetup;
    }
});

test("battle banner renders 3-character teams and proportional HP, mana, and stamina bars", async () => {
    const statBarFull = banner._internals.renderStatBar("HP", 100, 100, "#f07178", 0, 20, 400);
    const statBarHalf = banner._internals.renderStatBar("HP", 50, 100, "#f07178", 0, 20, 400);
    const statBarEmpty = banner._internals.renderStatBar("HP", 0, 100, "#f07178", 0, 20, 400);
    assert.match(statBarFull, /100\/100/);
    assert.match(statBarFull, /width="190"/);
    assert.match(statBarHalf, /50\/100/);
    assert.match(statBarHalf, /width="95"/);
    assert.match(statBarEmpty, /0\/100/);
    assert.doesNotMatch(statBarEmpty, /fill="#f07178"\/>/);

    const battle = {
        id: "3v3-test",
        round: 4,
        status: "active",
        players: [
            {
                name: "Titannickbub",
                team: [
                    { characterId: 0, name: "Bruxa Gélida", level: 5, hp: 105, maxHp: 132, mana: 92, maxMana: 120, stamina: 78, maxStamina: 90, effects: [] },
                    { characterId: 1, name: "Guardião", level: 4, hp: 0, maxHp: 140, mana: 20, maxMana: 80, stamina: 0, maxStamina: 100, effects: [] },
                    { characterId: 2, name: "Oráculo", level: 3, hp: 70, maxHp: 100, mana: 40, maxMana: 150, stamina: 55, maxStamina: 80, effects: [{ name: "Congelado" }] }
                ]
            },
            {
                name: "titannickbub<teste>",
                team: [
                    { characterId: 0, name: "Bruxa Gélida", level: 1, hp: 74, maxHp: 110, mana: 79, maxMana: 100, stamina: 66, maxStamina: 75, effects: [] },
                    { characterId: 3, name: "Sentinela", level: 2, hp: 120, maxHp: 120, mana: 60, maxMana: 60, stamina: 90, maxStamina: 90, effects: [] }
                ]
            }
        ]
    };
    const png = await banner.renderBattleBanner(battle, {
        turn: {
            actor: { side: 1, characterIndex: 0, fighter: battle.players[1].team[0] },
            target: battle.players[0].team[0],
            availableMoves: [
                { id: 7, nome: "Corte de vento" },
                { id: 8, nome: "Impacto solar" }
            ]
        },
        catalog: { personagens: [] }
    });
    const meta = await sharp(png).metadata();
    assert.equal(meta.format, "png");
    assert.equal(meta.width, 860);
    assert.equal(meta.height, 760);

    const completedBattle = {
        ...battle,
        status: "completed",
        winnerSide: 0,
        reason: "team_defeated",
        xpRewards: [{ amount: 10 }, { amount: 1 }],
        satcoinRewards: [{ amount: 7500, remaining: 4 }, { amount: 0, remaining: 3 }],
        players: [
            { ...battle.players[0], platformId: "111222" },
            { ...battle.players[1], platformId: "333444" }
        ]
    };
    const victoryPayload = await commands._internals.makeBattlePayload(
        { platform: "discord", prefix: "?" },
        completedBattle,
        { getTurnState: () => { throw new Error("should not be called"); } },
        ["Golpe final!"],
        { personagens: [] }
    );
    assert.equal(victoryPayload.embed.title, "🏁 Batalha encerrada");
    assert.equal(victoryPayload.embed.image.url, "attachment://vitoria-3v3-test.png");
    assert.equal(victoryPayload.files[0].name, "vitoria-3v3-test.png");
    assert.match(victoryPayload.embed.description, /🏆 <@111222> venceu!/);
    assert.match(victoryPayload.embed.description, /SatCoins:/);
    assert.ok(victoryPayload.embed.description.includes("75\\.00"));
    assert.match(victoryPayload.embed.description, /3 batalhas recompensadas restantes/);
    const victoryMeta = await sharp(victoryPayload.files[0].attachment).metadata();
    assert.equal(victoryMeta.width, banner.BANNER_WIDTH);
    assert.equal(victoryMeta.height, banner.VICTORY_BANNER_HEIGHT);
});

test("RPG battle, team, challenge, and victory banners use purple-themed backgrounds", async () => {
    const images = await Promise.all([
        banner.renderBattleBanner({ players: [] }),
        banner.renderTeamBanner([]),
        banner.renderChallengeBanner({}),
        banner.renderVictoryBanner({ players: [] })
    ]);

    for (const image of images) {
        const { data } = await sharp(image).raw().toBuffer({ resolveWithObject: true });
        assert.ok(data[0] > data[1] && data[2] > data[1]);
    }
});

test("team setup directs new players to the catalog and gives owned characters platform controls", () => {
    const guideDiscord = commands._internals.makeInitialCharacterGuide({
        platform: "discord",
        prefix: "?"
    });
    const guideTelegram = commands._internals.makeInitialCharacterGuide({
        platform: "telegram",
        prefix: "?"
    });
    const guideWhatsApp = commands._internals.makeInitialCharacterGuide({
        platform: "whatsapp",
        prefix: "?"
    });
    assert.match(guideDiscord.embed.description, /\?catalogo/);
    assert.equal(guideDiscord.components[0].components[0].data.custom_id, "catalogo:page:1");
    assert.equal(guideTelegram.reply_markup.inline_keyboard[0][0].callback_data, "catalogo:page:1");
    assert.match(guideWhatsApp.text, /\?catalogo/);
    assert.match(guideWhatsApp.text, /\?equipe <id>/);

    const catalog = {
        personagens: [
            { id: 2, nome: "Bruxa Gélida" },
            { id: 3, nome: "Guardião" },
            { id: 4, nome: "Oráculo" },
            { id: 5, nome: "Sentinela" }
        ]
    };
    const profile = {
        teamCharacterIds: [2],
        characters: catalog.personagens.map(character => ({
            characterId: character.id,
            level: 1
        }))
    };
    const discord = commands._internals.makeTeamWizardPayload(
        { platform: "discord", prefix: "?" },
        profile,
        catalog,
        [2]
    );
    const telegram = commands._internals.makeTeamWizardPayload(
        { platform: "telegram", prefix: "?" },
        profile,
        catalog,
        [2]
    );
    const whatsapp = commands._internals.makeTeamWizardPayload(
        { platform: "whatsapp", prefix: "?" },
        profile,
        catalog,
        [2]
    );
    assert.match(discord.embed.description, /1\\. 2 · Bruxa Gélida/);
    assert.ok(discord.components[0].components.some(button =>
        button.data.custom_id === "equipe:save:2"
    ));
    assert.equal(telegram.reply_markup.inline_keyboard[0][0].callback_data, "equipe:pick:2:2:1");
    assert.match(whatsapp.text, /\?equipe <id1> \[id2\] \[id3\]/);
    assert.deepEqual(commands._internals.decodeTeamIds(commands._internals.encodeTeamIds([2, 36, 1296])), [2, 36, 1296]);
});

test("team buttons preserve selections across pages and save the selected order", async () => {
    const catalogStore = require("../functions/rpgMaker");
    const previous = {
        centralAccounts: global.centralAccounts,
        rpgBattle: global.rpgBattle,
        readCatalog: catalogStore.readCatalog
    };
    const catalog = {
        personagens: Array.from({ length: 21 }, (_, index) => ({
            id: index + 1,
            nome: `Personagem ${index + 1}`
        }))
    };
    const profile = {
        teamCharacterIds: [1],
        characters: catalog.personagens.map(character => ({
            characterId: character.id,
            level: 1
        }))
    };
    const savedTeams = [];
    global.centralAccounts = {
        findByPlatform: () => ({ id: "central-player", name: "Player" }),
        getRpgProfile: () => profile
    };
    global.rpgBattle = {
        setTeam: async (_centralId, ids) => {
            savedTeams.push(ids);
            return ids;
        }
    };
    catalogStore.readCatalog = () => catalog;

    const makeInteraction = data => {
        const updates = [];
        const interaction = {
            callbackQuery: { data },
            answerCbQuery: async () => {},
            editMessageText: async (text, options) => updates.push({ text, options })
        };
        interaction[Symbol.for("satbot.componentMessageContext")] = {
            platform: "telegram",
            chatId: "group-1",
            userId: "user-1",
            prefix: "?"
        };
        return { interaction, updates };
    };

    try {
        const page = makeInteraction("equipe:page:2:1");
        assert.equal(await commands.handleInteraction(page.interaction), true);
        assert.ok(page.updates[0].options.reply_markup.inline_keyboard.flat().some(button =>
            button.callback_data === "equipe:pick:l:1:2"
        ));

        const pick = makeInteraction("equipe:pick:2:1:1");
        assert.equal(await commands.handleInteraction(pick.interaction), true);
        assert.ok(pick.updates[0].options.reply_markup.inline_keyboard.flat().some(button =>
            button.callback_data === "equipe:pick:2:1,2:1"
        ));

        const save = makeInteraction("equipe:save:1,2");
        assert.equal(await commands.handleInteraction(save.interaction), true);
        assert.deepEqual(savedTeams, [[1, 2]]);
        assert.deepEqual(save.updates[0].options.reply_markup, { inline_keyboard: [] });
    } finally {
        global.centralAccounts = previous.centralAccounts;
        global.rpgBattle = previous.rpgBattle;
        catalogStore.readCatalog = previous.readCatalog;
    }
});

test("team recovery button opens the team wizard or character catalog guide", async () => {
    const catalogStore = require("../functions/rpgMaker");
    const previous = {
        centralAccounts: global.centralAccounts,
        rpgBattle: global.rpgBattle,
        rpgGroupStore: global.rpgGroupStore,
        readCatalog: catalogStore.readCatalog
    };
    const catalog = {
        personagens: [{ id: 2, nome: "Bruxa Gélida" }]
    };
    let profile = {
        teamCharacterIds: [],
        characters: [{ characterId: 2, level: 1 }]
    };
    global.centralAccounts = {
        findByPlatform: () => ({ id: "central-player", name: "Player" }),
        getRpgProfile: () => profile
    };
    global.rpgBattle = {};
    global.rpgGroupStore = undefined;
    catalogStore.readCatalog = () => catalog;

    const openButton = async () => {
        const updates = [];
        const interaction = {
            callbackQuery: { data: "equipe:open" },
            answerCbQuery: async () => {},
            editMessageText: async (text, options) => updates.push({ text, options })
        };
        interaction[Symbol.for("satbot.componentMessageContext")] = {
            platform: "telegram",
            prefix: "?",
            chatId: "group-1",
            userId: "user-1",
            functions: {
                centralAccounts: global.centralAccounts,
                rpgBattle: global.rpgBattle
            }
        };
        assert.equal(await commands.handleInteraction(interaction), true);
        return updates[0];
    };

    try {
        const teamWizard = await openButton();
        assert.match(teamWizard.text, /MONTE SUA EQUIPE RPG/);
        assert.ok(teamWizard.options.reply_markup.inline_keyboard.flat().some(button =>
            button.callback_data.startsWith("equipe:pick:")
        ));

        profile = { teamCharacterIds: [], characters: [] };
        const characterGuide = await openButton();
        assert.match(characterGuide.text, /Primeiro, escolha seu personagem/);
        assert.equal(
            characterGuide.options.reply_markup.inline_keyboard[0][0].callback_data,
            "catalogo:page:1"
        );
    } finally {
        global.centralAccounts = previous.centralAccounts;
        global.rpgBattle = previous.rpgBattle;
        global.rpgGroupStore = previous.rpgGroupStore;
        catalogStore.readCatalog = previous.readCatalog;
    }
});

test("Telegram battle buttons are acknowledged only once if publishing the update fails", async () => {
    const previous = {
        centralAccounts: global.centralAccounts,
        rpgBattle: global.rpgBattle,
        platformRegistry: global.platformRegistry,
        consoleError: console.error
    };
    const account = { id: "central-player", name: "Player" };
    let acknowledgments = 0;
    let sends = 0;
    let loggedError;
    const store = {
        acceptChallenge: async () => ({
            id: "battle-1",
            platform: "telegram",
            chatId: "group-1",
            threadId: null,
            status: "active",
            round: 1,
            roundStartSide: 0,
            roundOrder: [{ characterIndex: 0 }],
            players: [
                {
                    name: "Player",
                    team: [{
                        name: "A",
                        level: 1,
                        hp: 100,
                        maxHp: 100,
                        mana: 10,
                        maxMana: 10,
                        stamina: 10,
                        maxStamina: 10,
                        effects: []
                    }]
                },
                {
                    name: "Opponent",
                    team: [{
                        name: "B",
                        level: 1,
                        hp: 100,
                        maxHp: 100,
                        mana: 10,
                        maxMana: 10,
                        stamina: 10,
                        maxStamina: 10,
                        effects: []
                    }]
                }
            ]
        }),
        getTurnState: () => ({
            actor: {
                player: { name: "Player" },
                fighter: { name: "A" }
            },
            target: { name: "B" },
            availableMoves: []
        })
    };
    global.centralAccounts = {
        findByPlatform: () => account
    };
    global.rpgBattle = store;
    global.platformRegistry = {
        telegram: {
            sendImg: async () => {
                sends += 1;
                throw new Error("send failure");
            }
        }
    };
    console.error = (...args) => {
        loggedError = args;
    };

    const message = {
        platform: "telegram",
        chatId: "group-1",
        chatType: "group",
        isPrivate: false,
        userId: "user-1",
        displayName: "Player",
        functions: {
            centralAccounts: global.centralAccounts,
            rpgBattle: store
        },
        raw: { chat: { id: "group-1" } }
    };
    const interaction = {
        callbackQuery: { data: "equipe:accept:challenge-1" },
        answerCbQuery: async () => {
            acknowledgments += 1;
        }
    };
    interaction[Symbol.for("satbot.componentMessageContext")] = message;

    try {
        assert.equal(await commands.handleInteraction(interaction), true);
        assert.equal(acknowledgments, 1);
        assert.equal(sends, 1, loggedError?.[1]?.stack || String(loggedError?.[1] || ""));
    } finally {
        global.centralAccounts = previous.centralAccounts;
        global.rpgBattle = previous.rpgBattle;
        global.platformRegistry = previous.platformRegistry;
        console.error = previous.consoleError;
    }
});
