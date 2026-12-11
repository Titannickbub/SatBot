const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const battleModule = require("../functions/rpgBattle");

function makeAccounts() {
    const accounts = new Map();
    const platformIds = new Map();
    const addAccount = (centralId, platformId, name, characterId, agility, weakness, affinity) => {
        const central = {
            id: centralId,
            name,
            platformAccounts: [{
                platform: "discord",
                platformId,
                username: name.toLowerCase(),
                displayName: name
            }]
        };
        const profile = {
            xp: 0,
            ascensao: 0,
            battleRewardIds: [],
            globalCurrency: 0,
            initialCharacterId: characterId,
            teamCharacterIds: [characterId],
            characters: [{
                characterId,
                level: 1,
                learnedMoveIds: characterId === 0 ? [0, 1] : [1]
            }]
        };
        accounts.set(centralId, { central, profile });
        platformIds.set(platformId, central);
    };
    addAccount("central-a", "user-a", "Alpha", 0, 20, [], []);
    addAccount("central-b", "user-b", "Beta", 1, 10, [0, 1], []);
    addAccount("central-c", "user-c", "Gamma", 2, 5, [1], [0]);

    return {
        accounts,
        findByPlatform(platform, platformId) {
            return platform === "discord" ? platformIds.get(String(platformId)) || null : null;
        },
        getAllCentralAccounts() {
            return [...accounts.values()].map(entry => entry.central);
        },
        getCentralById(id) {
            return accounts.get(id)?.central || null;
        },
        getRpgProfile(id) {
            const profile = accounts.get(id)?.profile;
            if (!profile) throw new Error("central not found");
            return structuredClone(profile);
        },
        async updateRpgProfile(id, update) {
            const entry = accounts.get(id);
            if (!entry) throw new Error("central not found");
            entry.profile = update(structuredClone(entry.profile));
            return structuredClone(entry.profile);
        }
    };
}

function makeGroupStore(accounts) {
    return {
        getGroupKey(message) {
            return `${message.platform}:${message.raw.guildId}`;
        },
        forScope() {
            return {
                getRpgProfile(id) {
                    return structuredClone(accounts.accounts.get(id).profile);
                },
                async updateRpgProfile(id, update) {
                    const entry = accounts.accounts.get(id);
                    entry.profile = update(structuredClone(entry.profile));
                    return structuredClone(entry.profile);
                }
            };
        }
    };
}

function makeXpStore(accounts) {
    const appliedRewards = new Set();
    return {
        async addRewardXp(message, amount, rewardId) {
            const key = `${message.centralAccountId}:${rewardId}`;
            if (appliedRewards.has(key)) return { alreadyApplied: true };
            const profile = accounts.accounts.get(message.centralAccountId).profile;
            profile.xp += amount;
            appliedRewards.add(key);
            return { alreadyApplied: false };
        }
    };
}

function makeEconomyStore(initialRemaining = 5) {
    const accounts = new Map();
    return {
        RPG_BATTLE_REWARD_MIN: 5000,
        RPG_BATTLE_REWARD_MAX: 15000,
        claimRpgBattleReward(message, rewardId, amount) {
            const key = `${message.chatId}:${message.userId}`;
            if (!accounts.has(key)) {
                accounts.set(key, { remaining: initialRemaining, balance: 0, rewards: new Map() });
            }
            const account = accounts.get(key);
            if (account.rewards.has(rewardId)) {
                return { ...account.rewards.get(rewardId), alreadyApplied: true };
            }
            if (account.remaining === 0) {
                return { awarded: false, alreadyApplied: false, amount: 0, remaining: 0 };
            }
            account.remaining -= 1;
            account.balance += amount;
            const reward = {
                awarded: true,
                alreadyApplied: false,
                amount,
                remaining: account.remaining
            };
            account.rewards.set(rewardId, reward);
            return reward;
        }
    };
}

async function initializeStore(store, accounts, economyStore = makeEconomyStore()) {
    await store.init(
        undefined,
        accounts,
        makeGroupStore(accounts),
        makeXpStore(accounts),
        economyStore
    );
}

function makeCatalog() {
    const moves = [
        {
            id: 0,
            nome: "Chama",
            frases: ["{personagem} atinge {alvo}"],
            dano: 10,
            custo: { mana: 2, stamina: 1, hp: 0 },
            tipoFraquezaId: 1,
            nivelDesbloqueio: 1,
            efeitos: [0]
        },
        {
            id: 1,
            nome: "Golpe neutro",
            frases: ["{personagem} atinge {alvo}"],
            dano: 1,
            custo: { mana: 0, stamina: 0, hp: 0 },
            tipoFraquezaId: null,
            nivelDesbloqueio: 1,
            efeitos: []
        }
    ];
    const makeCharacter = (id, name, agility, weaknesses, affinities) => ({
        id,
        nome: name,
        hp: 100,
        mana: 20,
        stamina: 20,
        agilidade: agility,
        fraquezas: weaknesses,
        afinidades: affinities,
        golpesPermanentes: id === 0 ? [0, 1] : [1]
    });
    return {
        fraquezas: [
            { id: 0, nome: "Gelo" },
            { id: 1, nome: "Fogo" }
        ],
        efeitos: [{
            id: 0,
            nome: "Congelado",
            afinidadeId: 0,
            danoPassivoPorRodada: 4
        }],
        golpes: moves,
        personagens: [
            makeCharacter(0, "Alpha", 20, [], []),
            makeCharacter(1, "Beta", 10, [0, 1], []),
            makeCharacter(2, "Gamma", 5, [1], [0])
        ]
    };
}

test("battle start learns overdue permanent moves only for the two selected teams and respects their cap", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-rpg-late-moves-"));
    const accounts = makeAccounts();
    const catalog = makeCatalog();
    catalog.golpes.push(
        {
            id: 2,
            nome: "Golpe nível dois",
            frases: ["{personagem} atinge {alvo}"],
            dano: 12,
            custo: { mana: 0, stamina: 0, hp: 0 },
            tipoFraquezaId: null,
            nivelDesbloqueio: 2,
            efeitos: []
        },
        {
            id: 3,
            nome: "Golpe nível quatro",
            frases: ["{personagem} atinge {alvo}"],
            dano: 16,
            custo: { mana: 0, stamina: 0, hp: 0 },
            tipoFraquezaId: null,
            nivelDesbloqueio: 4,
            efeitos: []
        }
    );
    catalog.personagens[0].golpesPermanentes = [0, 1, 2, 3];
    catalog.personagens[0].limiteGolpesAprendidos = 3;
    catalog.personagens[2].golpesPermanentes = [1, 2, 3];
    accounts.accounts.get("central-a").profile.characters[0] = {
        characterId: 0,
        level: 6,
        learnedMoveIds: [0]
    };
    accounts.accounts.get("central-c").profile.characters[0] = {
        characterId: 2,
        level: 6,
        learnedMoveIds: [1]
    };
    const store = battleModule.createBattleStore({
        filePath: path.join(directory, "batalhas.json"),
        scheduleTimers: false
    });
    await initializeStore(store, accounts);

    try {
        const challenge = store.createChallenge({
            message: makeMessage("user-a"),
            centralId: "central-a",
            centralName: "Alpha",
            opponentCentralId: "central-b",
            opponentPlatformId: "user-b",
            opponentName: "Beta",
            catalog
        });
        const battle = await store.acceptChallenge({
            challengeId: challenge.id,
            message: makeMessage("user-b"),
            centralId: "central-b",
            centralName: "Beta",
            catalog
        });

        assert.deepEqual(accounts.accounts.get("central-a").profile.characters[0].learnedMoveIds, [0, 1, 2]);
        assert.deepEqual(battle.players[0].team[0].moves.map(move => move.id), [0, 1, 2]);
        assert.deepEqual(battle.learnedMoveEvents, [
            "Correção de golpes: Alpha aprendeu Golpe neutro, Golpe nível dois."
        ]);
        assert.deepEqual(battle.pendingMoveEvents, [{
            characterId: 0,
            characterName: "Alpha",
            moveNames: ["Golpe nível quatro"]
        }]);
        assert.deepEqual(accounts.accounts.get("central-c").profile.characters[0].learnedMoveIds, [1]);
        assert.deepEqual(
            accounts.accounts.get("central-a").profile.characters[0].pendingMoveNoticeIds,
            [3]
        );
    } finally {
        store.stop();
        await fs.rm(directory, { recursive: true, force: true });
    }
});

test("creating a challenge without a configured team explains the starter flow", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-rpg-no-team-"));
    const accounts = makeAccounts();
    accounts.accounts.get("central-a").profile.teamCharacterIds = [];
    const store = battleModule.createBattleStore({
        filePath: path.join(directory, "batalhas.json"),
        scheduleTimers: false
    });
    await initializeStore(store, accounts);

    try {
        assert.throws(() => store.createChallenge({
            message: makeMessage("user-a"),
            centralId: "central-a",
            centralName: "Alpha",
            opponentCentralId: "central-b",
            opponentPlatformId: "user-b",
            opponentName: "Beta",
            catalog: makeCatalog()
        }), /personagem inicial comum pelo catálogo e configure sua equipe/);
    } finally {
        await fs.rm(directory, { recursive: true, force: true });
    }
});

function makeMessage(userId) {
    return {
        platform: "discord",
        chatId: "channel-1",
        chatType: "group",
        isPrivate: false,
        userId,
        displayName: userId,
        raw: { guildId: "guild-1" }
    };
}

test("teams keep their selected order, apply damage and effects, and award battle XP once", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-rpg-battle-"));
    const accounts = makeAccounts();
    const catalog = makeCatalog();
    const store = battleModule.createBattleStore({
        filePath: path.join(directory, "batalhas.json"),
        scheduleTimers: false
    });
    await initializeStore(store, accounts);

    try {
        await store.setTeam("central-a", [0], catalog, "discord:guild-1");
        await store.setTeam("central-b", [1], catalog, "discord:guild-1");
        const challenge = store.createChallenge({
            message: makeMessage("user-a"),
            centralId: "central-a",
            centralName: "Alpha",
            opponentCentralId: "central-b",
            opponentPlatformId: "user-b",
            opponentName: "Beta",
            catalog
        });
        const battle = await store.acceptChallenge({
            challengeId: challenge.id,
            message: makeMessage("user-b"),
            centralId: "central-b",
            centralName: "Beta",
            catalog
        });

        assert.equal(battle.roundOrder[0].side, 0);
        assert.equal(battle.roundOrder[0].characterIndex, 0);
        const preview = store.getTurnState(battle);
        assert.equal(
            preview.availableMoves.find(move => move.id === 0).damageAtLevel,
            10
        );
        const leveledBattle = structuredClone(battle);
        leveledBattle.players[0].team[0].level = 3;
        assert.equal(
            store.getTurnState(leveledBattle).availableMoves.find(move => move.id === 0).damageAtLevel,
            11
        );
        await assert.rejects(store.attack({
            battleId: battle.id,
            centralId: "central-b",
            moveId: 1
        }), /Ainda não é o turno/);

        const attack = await store.attack({
            battleId: battle.id,
            centralId: "central-a",
            moveId: 0
        });
        assert.match(attack.events[0], /Dano: 20/);
        assert.match(attack.events[1], /afetado por Congelado/);
        assert.equal(attack.battle.players[1].team[0].hp, 80);
        assert.equal(attack.battle.players[1].team[0].effects.length, 1);

        const roundEnd = await store.attack({
            battleId: battle.id,
            centralId: "central-b",
            moveId: 1
        });
        assert.ok(roundEnd.events.some(event => /sofre 8 de dano de Congelado/.test(event)));
        assert.equal(roundEnd.battle.players[1].team[0].hp, 72);

        const completed = await store.surrender({
            battleId: battle.id,
            centralId: "central-b"
        });
        assert.equal(completed.status, "completed");
        assert.equal(accounts.accounts.get("central-a").profile.xp, 10);
        assert.equal(accounts.accounts.get("central-b").profile.xp, 1);
        assert.ok(completed.satcoinRewards[0].amount >= 5000);
        assert.ok(completed.satcoinRewards[0].amount <= 15000);
        assert.equal(completed.satcoinRewards[0].remaining, 4);
        assert.equal(completed.satcoinRewards[1].amount, 0);
        assert.equal(completed.satcoinRewards[1].remaining, 4);
        await store.recoverRewards();
        assert.equal(accounts.accounts.get("central-a").profile.xp, 10);
        assert.equal(accounts.accounts.get("central-b").profile.xp, 1);
    } finally {
        store.stop();
        await fs.rm(directory, { recursive: true, force: true });
    }
});

test("battles past the SatCoins stock still award XP to both players", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-rpg-battle-friendly-"));
    const accounts = makeAccounts();
    const store = battleModule.createBattleStore({
        filePath: path.join(directory, "batalhas.json"),
        scheduleTimers: false
    });
    await initializeStore(store, accounts, makeEconomyStore(0));

    try {
        const catalog = makeCatalog();
        const challenge = store.createChallenge({
            message: makeMessage("user-a"),
            centralId: "central-a",
            centralName: "Alpha",
            opponentCentralId: "central-b",
            opponentPlatformId: "user-b",
            opponentName: "Beta",
            catalog
        });
        const battle = await store.acceptChallenge({
            challengeId: challenge.id,
            message: makeMessage("user-b"),
            centralId: "central-b",
            centralName: "Beta",
            catalog
        });
        const completed = await store.surrender({
            battleId: battle.id,
            centralId: "central-b"
        });

        assert.equal(accounts.accounts.get("central-a").profile.xp, 10);
        assert.equal(accounts.accounts.get("central-b").profile.xp, 1);
        assert.deepEqual(completed.satcoinRewards.map(reward => reward.amount), [0, 0]);
        assert.deepEqual(completed.satcoinRewards.map(reward => reward.remaining), [0, 0]);
    } finally {
        store.stop();
        await fs.rm(directory, { recursive: true, force: true });
    }
});

test("battle move damage grows by five percent per level above level one", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-rpg-level-damage-"));
    const accounts = makeAccounts();
    accounts.accounts.get("central-a").profile.characters[0].level = 3;
    const catalog = makeCatalog();
    const store = battleModule.createBattleStore({
        filePath: path.join(directory, "batalhas.json"),
        scheduleTimers: false
    });
    await initializeStore(store, accounts);

    try {
        await store.setTeam("central-a", [0], catalog, "discord:guild-1");
        await store.setTeam("central-b", [1], catalog, "discord:guild-1");
        const challenge = store.createChallenge({
            message: makeMessage("user-a"),
            centralId: "central-a",
            centralName: "Alpha",
            opponentCentralId: "central-b",
            opponentPlatformId: "user-b",
            opponentName: "Beta",
            catalog
        });
        const battle = await store.acceptChallenge({
            challengeId: challenge.id,
            message: makeMessage("user-b"),
            centralId: "central-b",
            centralName: "Beta",
            catalog
        });

        assert.equal(
            store.getTurnState(battle).availableMoves.find(move => move.id === 0).damageAtLevel,
            11
        );
        const attack = await store.attack({
            battleId: battle.id,
            centralId: "central-a",
            moveId: 0
        });
        assert.match(attack.events[0], /Dano: 22/);
    } finally {
        store.stop();
        await fs.rm(directory, { recursive: true, force: true });
    }
});

test("battle alternates one action per player and rotates through each team's characters", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-rpg-battle-turns-"));
    const accounts = makeAccounts();
    const catalog = makeCatalog();
    accounts.accounts.get("central-a").profile.characters.push({
        characterId: 2,
        level: 1,
        learnedMoveIds: [1]
    });
    const store = battleModule.createBattleStore({
        filePath: path.join(directory, "batalhas.json"),
        scheduleTimers: false
    });
    await initializeStore(store, accounts);

    try {
        await store.setTeam("central-a", [0, 2], catalog, "discord:guild-1");
        await store.setTeam("central-b", [1], catalog, "discord:guild-1");
        const challenge = store.createChallenge({
            message: makeMessage("user-a"),
            centralId: "central-a",
            centralName: "Alpha",
            opponentCentralId: "central-b",
            opponentPlatformId: "user-b",
            opponentName: "Beta",
            catalog
        });
        const battle = await store.acceptChallenge({
            challengeId: challenge.id,
            message: makeMessage("user-b"),
            centralId: "central-b",
            centralName: "Beta",
            catalog
        });

        assert.deepEqual(battle.roundOrder, [
            { side: 0, characterIndex: 0 },
            { side: 1, characterIndex: 0 }
        ]);
        const firstAction = await store.attack({
            battleId: battle.id,
            centralId: "central-a",
            moveId: 1
        });
        assert.equal(store.getTurnState(firstAction.battle).actor.side, 1);

        const secondAction = await store.attack({
            battleId: battle.id,
            centralId: "central-b",
            moveId: 1
        });
        assert.equal(secondAction.battle.round, 2);
        assert.deepEqual(secondAction.battle.roundOrder, [
            { side: 0, characterIndex: 1 },
            { side: 1, characterIndex: 0 }
        ]);
        assert.equal(store.getTurnState(secondAction.battle).actor.fighter.name, "Gamma");

        const thirdAction = await store.attack({
            battleId: battle.id,
            centralId: "central-a",
            moveId: 1
        });
        assert.equal(store.getTurnState(thirdAction.battle).actor.side, 1);
        await assert.rejects(store.attack({
            battleId: battle.id,
            centralId: "central-a",
            moveId: 1
        }), /Ainda não é o turno/);
    } finally {
        store.stop();
        await fs.rm(directory, { recursive: true, force: true });
    }
});

test("active battles migrate old per-character turn orders to alternating player turns", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-rpg-battle-migration-"));
    const filePath = path.join(directory, "batalhas.json");
    const accounts = makeAccounts();
    const catalog = makeCatalog();
    accounts.accounts.get("central-a").profile.characters.push({
        characterId: 2,
        level: 1,
        learnedMoveIds: [1]
    });
    const store = battleModule.createBattleStore({ filePath, scheduleTimers: false });
    await initializeStore(store, accounts);

    try {
        await store.setTeam("central-a", [0, 2], catalog, "discord:guild-1");
        await store.setTeam("central-b", [1], catalog, "discord:guild-1");
        const challenge = store.createChallenge({
            message: makeMessage("user-a"),
            centralId: "central-a",
            centralName: "Alpha",
            opponentCentralId: "central-b",
            opponentPlatformId: "user-b",
            opponentName: "Beta",
            catalog
        });
        const battle = await store.acceptChallenge({
            challengeId: challenge.id,
            message: makeMessage("user-b"),
            centralId: "central-b",
            centralName: "Beta",
            catalog
        });
        const saved = JSON.parse(await fs.readFile(filePath, "utf8"));
        delete saved.battles[0].nextCharacterIndexes;
        saved.battles[0].roundOrder = [
            { side: 0, characterIndex: 0 },
            { side: 1, characterIndex: 0 },
            { side: 0, characterIndex: 1 }
        ];
        saved.battles[0].roundOrderIndex = 1;
        await fs.writeFile(filePath, JSON.stringify(saved), "utf8");

        await initializeStore(store, accounts);
        const migrated = store.getBattleForPlayer("central-a", "discord", "discord:channel-1");
        assert.deepEqual(migrated.roundOrder, [
            { side: 1, characterIndex: 0 },
            { side: 0, characterIndex: 1 }
        ]);
        assert.equal(store.getTurnState(migrated).actor.side, 1);
        assert.equal(migrated.id, battle.id);
    } finally {
        store.stop();
        await fs.rm(directory, { recursive: true, force: true });
    }
});

test("only one challenge or active battle can occupy a chat at a time", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-rpg-battle-scope-"));
    const accounts = makeAccounts();
    const catalog = makeCatalog();
    const store = battleModule.createBattleStore({
        filePath: path.join(directory, "batalhas.json"),
        scheduleTimers: false
    });
    await initializeStore(store, accounts);

    try {
        await store.setTeam("central-a", [0], catalog, "discord:guild-1");
        await store.setTeam("central-b", [1], catalog, "discord:guild-1");
        await store.setTeam("central-c", [2], catalog, "discord:guild-1");
        const challenge = store.createChallenge({
            message: makeMessage("user-a"),
            centralId: "central-a",
            opponentCentralId: "central-b",
            opponentPlatformId: "user-b",
            catalog
        });

        assert.throws(() => store.createChallenge({
            message: makeMessage("user-c"),
            centralId: "central-c",
            opponentCentralId: "central-b",
            opponentPlatformId: "user-b",
            catalog
        }), /desafio pendente.*batalha ativa neste chat/);

        const otherChat = { ...makeMessage("user-c"), chatId: "channel-2" };
        const otherChallenge = store.createChallenge({
            message: otherChat,
            centralId: "central-c",
            opponentCentralId: "central-b",
            opponentPlatformId: "user-b",
            catalog
        });
        assert.notEqual(challenge.scopeId, otherChallenge.scopeId);

        await store.acceptChallenge({
            challengeId: challenge.id,
            message: makeMessage("user-b"),
            centralId: "central-b",
            catalog
        });
        assert.throws(() => store.createChallenge({
            message: makeMessage("user-c"),
            centralId: "central-c",
            opponentCentralId: "central-b",
            opponentPlatformId: "user-b",
            catalog
        }), /batalha ativa neste chat/);
    } finally {
        store.stop();
        await fs.rm(directory, { recursive: true, force: true });
    }
});

test("pending challenges expire after one minute and notify the group", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-rpg-challenge-timeout-"));
    const accounts = makeAccounts();
    const catalog = makeCatalog();
    const store = battleModule.createBattleStore({
        filePath: path.join(directory, "batalhas.json"),
        challengeTimeoutMs: 20
    });
    const previousRegistry = global.platformRegistry;
    const sentMessages = [];
    global.platformRegistry = {
        discord: {
            async sendText(...args) {
                sentMessages.push(args);
            }
        }
    };
    await initializeStore(store, accounts);

    try {
        await store.setTeam("central-a", [0], catalog, "discord:guild-1");
        const challenge = store.createChallenge({
            message: makeMessage("user-a"),
            centralId: "central-a",
            centralName: "Alpha",
            opponentCentralId: "central-b",
            opponentPlatformId: "user-b",
            opponentName: "Beta",
            catalog
        });

        await new Promise(resolve => setTimeout(resolve, 60));

        assert.equal(store.data.challenges.some(entry => entry.id === challenge.id), false);
        assert.equal(sentMessages.length, 1);
        assert.match(sentMessages[0][2], /cancelado porque não houve resposta em 1 minuto/);
    } finally {
        store.stop();
        global.platformRegistry = previousRegistry;
        await fs.rm(directory, { recursive: true, force: true });
    }
});

test("admin cancellation removes every pending challenge and active battle in the group without XP", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-rpg-admin-cancel-"));
    const accounts = makeAccounts();
    const catalog = makeCatalog();
    const store = battleModule.createBattleStore({
        filePath: path.join(directory, "batalhas.json"),
        scheduleTimers: false
    });
    await initializeStore(store, accounts);

    try {
        await store.setTeam("central-a", [0], catalog, "discord:guild-1");
        await store.setTeam("central-b", [1], catalog, "discord:guild-1");
        await store.setTeam("central-c", [2], catalog, "discord:guild-1");
        const firstChallenge = store.createChallenge({
            message: makeMessage("user-a"),
            centralId: "central-a",
            opponentCentralId: "central-b",
            opponentPlatformId: "user-b",
            catalog
        });
        const battle = await store.acceptChallenge({
            challengeId: firstChallenge.id,
            message: makeMessage("user-b"),
            centralId: "central-b",
            catalog
        });
        store.createChallenge({
            message: { ...makeMessage("user-c"), chatId: "channel-2" },
            centralId: "central-c",
            opponentCentralId: "central-a",
            opponentPlatformId: "user-a",
            catalog
        });

        const result = store.cancelAllInGroup(makeMessage("admin"));

        assert.deepEqual(result, { challenges: 1, battles: 1 });
        assert.equal(store.data.challenges.length, 0);
        assert.equal(store.data.battles.some(entry => entry.id === battle.id), false);
        assert.equal(accounts.accounts.get("central-a").profile.xp, 0);
        assert.equal(accounts.accounts.get("central-b").profile.xp, 0);
    } finally {
        store.stop();
        await fs.rm(directory, { recursive: true, force: true });
    }
});

test("battle scope distinguishes Discord channels and Telegram topics", () => {
    const discordFirst = battleModule.getBattleScope(makeMessage("user-a"));
    const discordSecond = battleModule.getBattleScope({
        ...makeMessage("user-a"),
        chatId: "channel-2"
    });
    const telegramBase = {
        platform: "telegram",
        chatId: "-100123",
        chatType: "group",
        isPrivate: false,
        userId: "user-a"
    };
    const topicOne = battleModule.getBattleScope({ ...telegramBase, threadId: "topic-1" });
    const topicTwo = battleModule.getBattleScope({ ...telegramBase, threadId: "topic-2" });

    assert.notEqual(discordFirst.id, discordSecond.id);
    assert.notEqual(topicOne.id, topicTwo.id);
    assert.equal(topicOne.groupKey, topicTwo.groupKey);
});

test("effect affinity blocks status while still allowing immediate weakness damage", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-rpg-battle-immunity-"));
    const previousRegistry = global.platformRegistry;
    global.platformRegistry = {
        discord: { sendText: async () => "sent" }
    };
    const accounts = makeAccounts();
    const catalog = makeCatalog();
    const store = battleModule.createBattleStore({
        filePath: path.join(directory, "batalhas.json"),
        scheduleTimers: false
    });
    await initializeStore(store, accounts);

    try {
        await store.setTeam("central-a", [0], catalog, "discord:guild-1");
        await store.setTeam("central-c", [2], catalog, "discord:guild-1");
        const challenge = store.createChallenge({
            message: makeMessage("user-a"),
            centralId: "central-a",
            centralName: "Alpha",
            opponentCentralId: "central-c",
            opponentPlatformId: "user-c",
            opponentName: "Gamma",
            catalog
        });
        const battle = await store.acceptChallenge({
            challengeId: challenge.id,
            message: makeMessage("user-c"),
            centralId: "central-c",
            centralName: "Gamma",
            catalog
        });
        const attack = await store.attack({
            battleId: battle.id,
            centralId: "central-a",
            moveId: 0
        });
        assert.match(attack.events[0], /Dano: 20/);
        assert.match(attack.events[1], /imune ao efeito Congelado/);
        assert.equal(attack.battle.players[1].team[0].effects.length, 0);
        assert.equal(attack.battle.players[1].team[0].hp, 80);
    } finally {
        store.stop();
        global.platformRegistry = previousRegistry;
        await fs.rm(directory, { recursive: true, force: true });
    }
});

test("the 60-second turn timeout ends the match and grants the configured XP", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-rpg-battle-timeout-"));
    const previousRegistry = global.platformRegistry;
    global.platformRegistry = {
        discord: { sendText: async () => "sent" }
    };
    const accounts = makeAccounts();
    const catalog = makeCatalog();
    let timestamp = Date.now();
    const store = battleModule.createBattleStore({
        filePath: path.join(directory, "batalhas.json"),
        scheduleTimers: false,
        now: () => timestamp
    });
    await initializeStore(store, accounts);

    try {
        const challenge = store.createChallenge({
            message: makeMessage("user-a"),
            centralId: "central-a",
            centralName: "Alpha",
            opponentCentralId: "central-b",
            opponentPlatformId: "user-b",
            opponentName: "Beta",
            catalog
        });
        const battle = await store.acceptChallenge({
            challengeId: challenge.id,
            message: makeMessage("user-b"),
            centralId: "central-b",
            centralName: "Beta",
            catalog
        });
        timestamp += battleModule.TURN_TIMEOUT_MS + 1;
        const expired = await store.expireBattle(battle.id);
        assert.equal(expired.status, "completed");
        assert.equal(expired.reason, "timeout");
        assert.equal(accounts.accounts.get("central-a").profile.xp, 1);
        assert.equal(accounts.accounts.get("central-b").profile.xp, 10);
    } finally {
        store.stop();
        global.platformRegistry = previousRegistry;
        await fs.rm(directory, { recursive: true, force: true });
    }
});
