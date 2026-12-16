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
        respawnLevel: id === 0 ? 1 : null,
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

async function makePresenceBattle({
    addSecondAura = false,
    sourceRespawnLevel = 1,
    opponentMoveDamage = 1
} = {}) {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-rpg-presence-"));
    const accounts = makeAccounts();
    const catalog = makeCatalog();
    catalog.efeitos.push({
        id: 1,
        nome: "Miasma da Bruxa",
        afinidadeId: null,
        danoPassivoPorRodada: 3
    });
    catalog.personagens[0].efeitosPresenca = [1];
    catalog.personagens[0].respawnLevel = sourceRespawnLevel;
    if (addSecondAura) catalog.personagens[1].efeitosPresenca = [1];
    catalog.golpes[1].dano = opponentMoveDamage;
    const store = battleModule.createBattleStore({
        filePath: path.join(directory, "batalhas.json"),
        scheduleTimers: false
    });

    try {
        await initializeStore(store, accounts);
        await accounts.updateRpgProfile("central-a", current => {
            current.characters.push({
                characterId: 1,
                level: 1,
                learnedMoveIds: [1]
            });
            return current;
        });
        await store.setTeam("central-a", [0, 1], catalog, "discord:guild-1");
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
        return { directory, store, battle };
    } catch (error) {
        store.stop();
        await fs.rm(directory, { recursive: true, force: true });
        throw error;
    }
}

test("presence effects damage the opposing team once per round without stacking", async () => {
    const { directory, store, battle } = await makePresenceBattle({
        addSecondAura: true
    });

    try {
        const firstTurn = store.getTurnState(battle);
        assert.equal(firstTurn.actor.player.centralId, "central-a");
        assert.equal(battle.players[0].team[0].presenceEffects[0].id, 1);
        assert.equal(battle.players[0].team[1].presenceEffects[0].id, 1);

        const firstAttack = await store.attack({
            battleId: battle.id,
            centralId: firstTurn.actor.player.centralId,
            moveId: 1
        });
        const nextTurn = store.getTurnState(firstAttack.battle);
        const roundEnd = await store.attack({
            battleId: battle.id,
            centralId: nextTurn.actor.player.centralId,
            moveId: 1
        });

        assert.equal(roundEnd.battle.players[1].team[0].hp, 96);
        assert.equal(
            roundEnd.battle.players[0].team.reduce((total, fighter) => total + fighter.hp, 0),
            199
        );
        assert.ok(roundEnd.events.some(event => /3 de dano de Miasma da Bruxa/.test(event)));
    } finally {
        store.stop();
        await fs.rm(directory, { recursive: true, force: true });
    }
});

test("presence effects stop when every source on the team is defeated", async () => {
    const { directory, store, battle } = await makePresenceBattle({
        sourceRespawnLevel: null,
        opponentMoveDamage: 100
    });

    try {
        const firstTurn = store.getTurnState(battle);
        assert.equal(firstTurn.actor.player.centralId, "central-a");
        const firstAttack = await store.attack({
            battleId: battle.id,
            centralId: firstTurn.actor.player.centralId,
            moveId: 0
        });
        const nextTurn = store.getTurnState(firstAttack.battle);
        const roundEnd = await store.attack({
            battleId: battle.id,
            centralId: nextTurn.actor.player.centralId,
            moveId: 1,
            targetIndex: 1
        });

        assert.equal(roundEnd.battle.players[0].team[0].hp, 0);
        assert.ok(roundEnd.battle.players[0].team[1].hp > 0);
        assert.ok(!roundEnd.events.some(event => /Miasma da Bruxa/.test(event)));
    } finally {
        store.stop();
        await fs.rm(directory, { recursive: true, force: true });
    }
});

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

    test("combined moves require the secondary character level and consume both characters' resources", async () => {
        const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-rpg-combined-"));
        const accounts = makeAccounts();
        const catalog = makeCatalog();
        catalog.golpes[0].personagemSecundarioId = 1;
        catalog.golpes[0].custoSecundario = { mana: 3, stamina: 2, hp: 5 };
        const store = battleModule.createBattleStore({
            filePath: path.join(directory, "batalhas.json"),
            scheduleTimers: false
        });

        test("healing moves target the own team and automatically choose the member needing most HP", async () => {
            const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-rpg-heal-"));
            const accounts = makeAccounts();
            const catalog = makeCatalog();
            catalog.golpes[0].personagemSecundarioId = 1;
            catalog.golpes[0].custoSecundario = { mana: 0, stamina: 0, hp: 30 };
            catalog.golpes[1].tipoAcao = "cura";
            catalog.golpes[1].dano = 15;
            const store = battleModule.createBattleStore({
                filePath: path.join(directory, "batalhas.json"),
                scheduleTimers: false
            });

            await initializeStore(store, accounts);

            try {
                await accounts.updateRpgProfile("central-a", current => {
                    current.characters.push({
                        characterId: 1,
                        level: 1,
                        learnedMoveIds: [1]
                    });
                    return current;
                });
                await store.setTeam("central-a", [0, 1], catalog, "discord:guild-1");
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

                const turn = store.getTurnState(battle);
                assert.deepEqual(
                    turn.availableHealingTargets.map(target => target.targetIndex),
                    [1, 2]
                );

                await store.attack({
                    battleId: battle.id,
                    centralId: "central-a",
                    moveId: 0
                });
                await store.attack({
                    battleId: battle.id,
                    centralId: "central-c",
                    moveId: 1
                });
                const healed = await store.attack({
                    battleId: battle.id,
                    centralId: "central-a",
                    moveId: 1
                });

                assert.equal(healed.battle.players[0].team[0].hp, 100);
                assert.equal(healed.battle.players[0].team[1].hp, 85);
                assert.match(healed.events[0], /Cura: 15/);

                await store.attack({
                    battleId: battle.id,
                    centralId: "central-c",
                    moveId: 1
                });
                const manuallyHealed = await store.attack({
                    battleId: battle.id,
                    centralId: "central-a",
                    moveId: 1,
                    targetIndex: 2
                });
                assert.equal(manuallyHealed.battle.players[0].team[1].hp, 100);
            } finally {
                await fs.rm(directory, { recursive: true, force: true });
            }
        });

        await initializeStore(store, accounts);

        try {
            await accounts.updateRpgProfile("central-a", current => {
                current.characters.push({
                    characterId: 1,
                    level: 1,
                    learnedMoveIds: [1]
                });
                return current;
            });
            await store.setTeam("central-a", [0, 1], catalog, "discord:guild-1");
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

            const turn = store.getTurnState(battle);
            assert.equal(turn.availableMoves.find(move => move.id === 0).personagemSecundarioNome, "Beta");

            const lowLevelBattle = structuredClone(battle);
            lowLevelBattle.players[0].team[1].level = 0;
            assert.equal(
                store.getTurnState(lowLevelBattle).availableMoves.some(move => move.id === 0),
                false
            );

            const attack = await store.attack({
                battleId: battle.id,
                centralId: "central-a",
                moveId: 0
            });
            assert.equal(attack.battle.players[0].team[0].mana, 18);
            assert.equal(attack.battle.players[0].team[0].stamina, 19);
            assert.equal(attack.battle.players[0].team[1].mana, 17);
            assert.equal(attack.battle.players[0].team[1].stamina, 18);
            assert.equal(attack.battle.players[0].team[1].hp, 95);
        } finally {
            await fs.rm(directory, { recursive: true, force: true });
        }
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
        assert.equal(store.data.battles.length, 0);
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

test("initialization removes completed battles and expired challenges", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-rpg-battle-prune-"));
    const filePath = path.join(directory, "batalhas.json");
    const accounts = makeAccounts();
    const completed = Array.from({ length: 105 }, (_, index) => ({
        id: `battle-${index}`,
        status: "completed",
        profileScopeId: "discord:guild-1",
        endedAt: new Date(Date.now() - index * 1000).toISOString(),
        rewardsApplied: true
    }));
    const active = {
        id: "active-battle",
        status: "active",
        profileScopeId: "discord:guild-1",
        platform: "discord",
        scopeId: "discord:channel-1",
        turnDeadlineAt: new Date(Date.now() + 60000).toISOString(),
        nextCharacterIndexes: [-1, -1],
        roundStartSide: 0,
        roundOrder: [{ side: 0, characterIndex: 0 }],
        roundOrderIndex: 0,
        players: [
            { centralId: "central-a", team: [{ characterId: 0, hp: 10 }] },
            { centralId: "central-b", team: [{ characterId: 1, hp: 10 }] }
        ]
    };
    await fs.writeFile(filePath, JSON.stringify({
        challenges: [{
            id: "expired-challenge",
            profileScopeId: "discord:guild-1",
            expiresAt: new Date(Date.now() - 1000).toISOString()
        }],
        battles: [...completed, active]
    }), "utf8");
    const store = battleModule.createBattleStore({ filePath, scheduleTimers: false });

    try {
        await initializeStore(store, accounts);
        assert.equal(store.data.challenges.length, 0);
        assert.equal(store.data.battles.filter(battle => battle.status === "completed").length, 0);
        assert.ok(store.data.battles.some(battle => battle.id === "active-battle"));
        const saved = JSON.parse(await fs.readFile(filePath, "utf8"));
        assert.equal(saved.challenges.length, 0);
        assert.equal(saved.battles.filter(battle => battle.status === "completed").length, 0);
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

test("battle attacks can select a living target or choose one randomly", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-rpg-targets-"));
    const accounts = makeAccounts();
    const catalog = makeCatalog();
    const store = battleModule.createBattleStore({
        filePath: path.join(directory, "batalhas.json"),
        scheduleTimers: false
    });
    await initializeStore(store, accounts);

    try {
        accounts.accounts.get("central-b").profile.characters.push({
            characterId: 2,
            level: 1,
            learnedMoveIds: [1]
        });
        await store.setTeam("central-a", [0], catalog, "discord:guild-1");
        await store.setTeam("central-b", [1, 2], catalog, "discord:guild-1");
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

        const turn = store.getTurnState(battle);
        assert.deepEqual(
            turn.availableTargets.map(target => target.targetIndex),
            [1, 2]
        );
        const selected = await store.attack({
            battleId: battle.id,
            centralId: "central-a",
            moveId: 0,
            targetIndex: 2
        });
        assert.equal(selected.battle.players[1].team[0].hp, 100);
        assert.equal(selected.battle.players[1].team[1].hp, 80);

        const randomChallengeMessage = makeMessage("user-a");
        randomChallengeMessage.chatId = "channel-2";
        const randomOpponentMessage = makeMessage("user-b");
        randomOpponentMessage.chatId = "channel-2";
        const randomBattle = await store.acceptChallenge({
            challengeId: store.createChallenge({
                message: randomChallengeMessage,
                centralId: "central-a",
                centralName: "Alpha",
                opponentCentralId: "central-b",
                opponentPlatformId: "user-b",
                opponentName: "Beta",
                catalog
            }).id,
            message: randomOpponentMessage,
            centralId: "central-b",
            centralName: "Beta",
            catalog
        });
        const randomAttack = await store.attack({
            battleId: randomBattle.id,
            centralId: "central-a",
            moveId: 0
        });
        assert.equal(
            randomAttack.battle.players[1].team.filter(fighter => fighter.hp < fighter.maxHp).length,
            1
        );
    } finally {
        await fs.rm(directory, { recursive: true, force: true });
    }
});

test("a character respawns with its own maximum status when another teammate is alive", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-rpg-respawn-"));
    const accounts = makeAccounts();
    const catalog = makeCatalog();
    catalog.golpes[1].dano = 100;
    accounts.accounts.get("central-a").profile.characters.push({
        characterId: 1,
        level: 1,
        learnedMoveIds: [1]
    });
    accounts.accounts.get("central-b").profile.characters.push({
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
        await store.setTeam("central-a", [0, 1], catalog, "discord:guild-1");
        await store.setTeam("central-b", [1, 2], catalog, "discord:guild-1");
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

        await store.attack({
            battleId: battle.id,
            centralId: "central-a",
            moveId: 0,
            targetIndex: 1
        });
        const respawn = await store.attack({
            battleId: battle.id,
            centralId: "central-b",
            moveId: 1,
            targetIndex: 1
        });

        assert.equal(respawn.battle.status, "active");
        assert.equal(respawn.battle.players[0].team[0].hp, 100);
        assert.equal(respawn.battle.players[0].team[0].mana, 20);
        assert.equal(respawn.battle.players[0].team[0].stamina, 20);
        assert.deepEqual(respawn.battle.players[0].team[0].effects, []);
        assert.ok(respawn.events.some(event => /respawnou/.test(event)));

        catalog.personagens[0].respawnLevel = 2;
        await store.setTeam("central-a", [0, 1], catalog, "discord:guild-1");
        await store.setTeam("central-b", [1, 2], catalog, "discord:guild-1");
        const gatedChallengeMessage = makeMessage("user-a");
        gatedChallengeMessage.chatId = "channel-3";
        const gatedOpponentMessage = makeMessage("user-b");
        gatedOpponentMessage.chatId = "channel-3";
        const gatedChallenge = store.createChallenge({
            message: gatedChallengeMessage,
            centralId: "central-a",
            centralName: "Alpha",
            opponentCentralId: "central-b",
            opponentPlatformId: "user-b",
            opponentName: "Beta",
            catalog
        });
        const gatedBattle = await store.acceptChallenge({
            challengeId: gatedChallenge.id,
            message: gatedOpponentMessage,
            centralId: "central-b",
            centralName: "Beta",
            catalog
        });
        await store.attack({
            battleId: gatedBattle.id,
            centralId: "central-a",
            moveId: 0,
            targetIndex: 1
        });
        const gatedRespawn = await store.attack({
            battleId: gatedBattle.id,
            centralId: "central-b",
            moveId: 1,
            targetIndex: 1
        });
        assert.equal(gatedRespawn.battle.players[0].team[0].hp, 0);
        assert.equal(gatedRespawn.battle.status, "active");
        assert.doesNotMatch(gatedRespawn.events.join("\n"), /respawnou/);

        catalog.personagens[0].respawnLevel = 1;
        await store.setTeam("central-a", [0], catalog, "discord:guild-1");
        const soloChallengeMessage = makeMessage("user-a");
        soloChallengeMessage.chatId = "channel-4";
        const soloOpponentMessage = makeMessage("user-b");
        soloOpponentMessage.chatId = "channel-4";
        const soloChallenge = store.createChallenge({
            message: soloChallengeMessage,
            centralId: "central-a",
            centralName: "Alpha",
            opponentCentralId: "central-b",
            opponentPlatformId: "user-b",
            opponentName: "Beta",
            catalog
        });
        const soloBattle = await store.acceptChallenge({
            challengeId: soloChallenge.id,
            message: soloOpponentMessage,
            centralId: "central-b",
            centralName: "Beta",
            catalog
        });
        await store.attack({
            battleId: soloBattle.id,
            centralId: "central-a",
            moveId: 0,
            targetIndex: 1
        });
        const soloRespawn = await store.attack({
            battleId: soloBattle.id,
            centralId: "central-b",
            moveId: 1,
            targetIndex: 1
        });
        assert.equal(soloRespawn.battle.players[0].team[0].hp, 0);
        assert.doesNotMatch(soloRespawn.events.join("\n"), /respawnou/);
    } finally {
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

test("web rooms can coexist in a group, stay isolated from platform challenges, and allow one active match per player", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-rpg-web-rooms-"));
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
        const firstRoom = store.createWebRoom({
            message: makeMessage("user-a"),
            centralId: "central-a",
            centralName: "Alpha",
            catalog
        });
        const secondRoom = store.createWebRoom({
            message: makeMessage("user-c"),
            centralId: "central-c",
            centralName: "Gamma",
            catalog
        });
        const platformChallenge = store.createChallenge({
            message: makeMessage("user-a"),
            centralId: "central-a",
            opponentCentralId: "central-b",
            opponentPlatformId: "user-b",
            catalog
        });

        assert.equal(firstRoom.mode, "web");
        assert.equal(secondRoom.mode, "web");
        assert.equal(store.getWebRooms(makeMessage("user-a")).length, 2);
        assert.equal(store.data.challenges.some(entry => entry.id === platformChallenge.id), true);

        const battle = await store.joinWebRoom({
            roomId: firstRoom.id,
            message: makeMessage("user-b"),
            centralId: "central-b",
            centralName: "Beta",
            catalog
        });
        assert.equal(battle.mode, "web");
        assert.equal(store.getWebBattleForPlayer("central-a").id, battle.id);
        assert.equal(store.getBattleForPlayer("central-a", "discord", firstRoom.scopeId), null);
        assert.deepEqual(store.cancelAllInGroup(makeMessage("admin")), {
            challenges: 1,
            battles: 0
        });
        assert.equal(store.data.challenges.some(entry => entry.id === secondRoom.id), true);
        assert.equal(store.getWebBattleForPlayer("central-a").id, battle.id);
        assert.throws(() => store.cancelWebRoom({
            roomId: secondRoom.id,
            message: { ...makeMessage("user-c"), chatId: "channel-2" },
            centralId: "central-c"
        }), /não é o criador|Sala não encontrada/);
        assert.throws(() => store.createWebRoom({
            message: makeMessage("user-b"),
            centralId: "central-b",
            catalog
        }), /batalha web ativa/);
        await assert.rejects(store.joinWebRoom({
            roomId: secondRoom.id,
            message: makeMessage("user-b"),
            centralId: "central-b",
            catalog
        }), /batalha web ativa/);
        assert.equal(battleModule.TURN_TIMEOUT_MS, 120_000);
        assert.equal(battleModule.CHALLENGE_TIMEOUT_MS, 60_000);
    } finally {
        store.stop();
        await fs.rm(directory, { recursive: true, force: true });
    }
});

test("web rooms expire without sending messages to platform groups", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-rpg-web-room-expiry-"));
    const accounts = makeAccounts();
    const catalog = makeCatalog();
    const store = battleModule.createBattleStore({
        filePath: path.join(directory, "batalhas.json"),
        webRoomTimeoutMs: 20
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
        const room = store.createWebRoom({
            message: makeMessage("user-a"),
            centralId: "central-a",
            catalog
        });
        await new Promise(resolve => setTimeout(resolve, 60));
        assert.equal(store.data.challenges.some(entry => entry.id === room.id), false);
        assert.equal(sentMessages.length, 0);
    } finally {
        store.stop();
        global.platformRegistry = previousRegistry;
        await fs.rm(directory, { recursive: true, force: true });
    }
});

test("a web room cannot be cancelled or joined twice while a player is entering", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-rpg-web-room-race-"));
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
        const room = store.createWebRoom({
            message: makeMessage("user-a"),
            centralId: "central-a",
            catalog
        });
        const firstJoin = store.joinWebRoom({
            roomId: room.id,
            message: makeMessage("user-b"),
            centralId: "central-b",
            catalog
        });
        const secondJoin = store.joinWebRoom({
            roomId: room.id,
            message: makeMessage("user-c"),
            centralId: "central-c",
            catalog
        });

        assert.throws(() => store.cancelWebRoom({
            roomId: room.id,
            message: makeMessage("user-a"),
            centralId: "central-a"
        }), /entrando nessa sala/);
        const results = await Promise.allSettled([firstJoin, secondJoin]);
        assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
        assert.equal(results.filter(result => result.status === "rejected").length, 1);
        assert.equal(store.data.battles.filter(battle => battle.mode === "web").length, 1);
        assert.equal(store.data.challenges.some(challenge => challenge.id === room.id), false);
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

test("the 2-minute turn timeout ends the match and grants the configured XP", async () => {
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
