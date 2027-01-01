const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const economy = require("./economy");
const rpgPlayer = require("./rpgPlayer");
const localXp = require("./xp");

const DEFAULT_FILE = path.join(__dirname, "..", "settings", "rpg", "batalhas.json");
const TURN_TIMEOUT_MS = 120_000;
const CHALLENGE_TIMEOUT_MS = 60_000;
const WEB_ROOM_TIMEOUT_MS = 30 * 60_000;
const WEB_RESULT_RETENTION_MS = 10 * 60_000;
const WINNER_XP = 10;
const LOSER_XP = 1;

function emptyData() {
    return { challenges: [], battles: [] };
}

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function assertGroup(message) {
    const groupScope = economy.getScope(message);
    if (!groupScope) throw new Error("As batalhas só podem ser iniciadas em grupos ou servidores.");
    if (!message.chatId) throw new Error("Não foi possível identificar este chat.");
    const chatId = String(message.threadId || message.chatId);
    return {
        id: `${message.platform}:${chatId}`,
        groupKey: `${groupScope.platform}:${groupScope.id}`,
        groupId: String(groupScope.id)
    };
}

function getTeamSnapshot(profile, catalog, characterIds = profile.teamCharacterIds) {
    if (!Array.isArray(characterIds) || characterIds.length < 1 || characterIds.length > 3) {
        throw new Error("Monte uma equipe com 1 a 3 personagens usando o comando equipe.");
    }
    if (new Set(characterIds).size !== characterIds.length) {
        throw new Error("A equipe não pode conter o mesmo personagem mais de uma vez.");
    }

    const team = characterIds.map(characterId => {
        const save = rpgPlayer.getCharacterSave(profile, characterId);
        const definition = catalog.personagens.find(entry => entry.id === characterId);
        if (!save || !definition) {
            throw new Error(`Você não possui o personagem ${characterId} ou ele não existe mais no catálogo.`);
        }
        const stats = rpgPlayer.getCharacterStats(definition, save);
        const moves = save.learnedMoveIds
            .map(moveId => catalog.golpes.find(move => move.id === moveId))
            .filter(move => move && move.nivelDesbloqueio <= save.level)
            .map(move => ({
                ...clone(move),
                efeitos: move.efeitos
                    .map(effectId => catalog.efeitos.find(effect => effect.id === effectId))
                    .filter(Boolean)
                    .map(effect => clone(effect))
            }));
        if (!moves.length) {
            throw new Error(`${definition.nome} não tem golpes disponíveis para a batalha.`);
        }
        return {
            characterId,
            name: definition.nome,
            level: save.level,
            maxHp: stats.hp,
            hp: stats.hp,
            maxMana: stats.mana,
            mana: stats.mana,
            maxStamina: stats.stamina,
            stamina: stats.stamina,
            agility: stats.agilidade,
            weaknesses: [...definition.fraquezas],
            affinities: [...(definition.afinidades || [])],
            passivas: clone(definition.passivas || []),
            usedPassives: [],
            furiaAteRodada: 0,
            chargedMultiplier: 1,
            shieldHp: 0,
            shieldAteRodada: 0,
            presenceEffects: (definition.efeitosPresenca || [])
                .map(effectId => catalog.efeitos.find(effect => effect.id === effectId))
                .filter(Boolean)
                .map(effect => clone(effect)),
            respawnLevel: definition.respawnLevel ?? null,
            effects: [],
            moves
        };
    });
    for (const fighter of team) {
        const synergyBonus = (fighter.passivas || [])
            .filter(passive => passive.tipo === "team_synergy" &&
                team.some(ally => ally.characterId === passive.aliadoId && ally.hp > 0))
            .reduce((total, passive) => total + (passive.bonusAgilidadePercent || 0), 0);
        fighter.agility = Math.floor(fighter.agility * (100 + synergyBonus) / 100);
    }
    return team;
}

function prepareBattleTeamSnapshot(profile, catalog, characterIds = null) {
    const workingProfile = clone(profile);
    const selectedIds = characterIds || workingProfile.teamCharacterIds;
    if (!Array.isArray(selectedIds) || selectedIds.length < 1 || selectedIds.length > 3) {
        throw new Error("Monte uma equipe com 1 a 3 personagens usando o comando equipe.");
    }
    const learnedMoveEvents = [];
    const pendingMoveEvents = [];
    let progressChanged = false;
    for (const characterId of selectedIds) {
        const save = rpgPlayer.getCharacterSave(workingProfile, characterId);
        const definition = catalog.personagens.find(entry => entry.id === characterId);
        if (!save || !definition) {
            throw new Error(`Você não possui o personagem ${characterId} ou ele não existe mais no catálogo.`);
        }
        const progress = rpgPlayer.processAvailableMoves(save, definition, catalog);
        if (progress.learnedMoves.length) {
            learnedMoveEvents.push(
                `Correção de golpes: ${definition.nome} aprendeu ${progress.learnedMoves.map(move => move.nome).join(", ")}.`
            );
            progressChanged = true;
        }
        if (progress.newlyPendingMoves.length) {
            pendingMoveEvents.push({
                characterId,
                characterName: definition.nome,
                moveNames: progress.newlyPendingMoves.map(move => move.nome)
            });
            progressChanged = true;
        }
    }

    return {
        profile: workingProfile,
        team: getTeamSnapshot(workingProfile, catalog, selectedIds),
        characterIds: selectedIds,
        learnedMoveEvents,
        pendingMoveEvents,
        progressChanged
    };
}

async function persistTeamMoveLearning(profiles, centralId, preparedTeam) {
    if (!preparedTeam.progressChanged) return;
    await profiles.updateRpgProfile(centralId, current => {
        for (const characterId of preparedTeam.characterIds) {
            const learnedSave = rpgPlayer.getCharacterSave(preparedTeam.profile, characterId);
            const currentSave = rpgPlayer.getCharacterSave(current, characterId);
            if (!learnedSave || !currentSave) {
                throw new Error(`Você não possui o personagem ${characterId} ou ele não existe mais no catálogo.`);
            }
            const currentMoveIds = new Set(currentSave.learnedMoveIds);
            for (const moveId of learnedSave.learnedMoveIds) {
                if (!currentMoveIds.has(moveId)) {
                    currentSave.learnedMoveIds.push(moveId);
                    currentMoveIds.add(moveId);
                }
            }
            currentSave.pendingMoveNoticeIds = currentSave.pendingMoveNoticeIds || [];
            const currentNoticeIds = new Set(currentSave.pendingMoveNoticeIds);
            for (const moveId of learnedSave.pendingMoveNoticeIds) {
                if (!currentNoticeIds.has(moveId)) {
                    currentSave.pendingMoveNoticeIds.push(moveId);
                    currentNoticeIds.add(moveId);
                }
            }
        }
        return current;
    });
}

function combinedMoveSupport(move, fighter, team) {
    if (move.personagemSecundarioId === null || move.personagemSecundarioId === undefined) {
        return { available: true, secondary: null };
    }
    const secondary = team.find(character =>
        character.characterId === move.personagemSecundarioId &&
        character.characterId !== fighter.characterId
    );
    return {
        available: Boolean(secondary &&
            secondary.hp > 0 &&
            secondary.level >= move.nivelDesbloqueio &&
            secondary.hp >= (move.custoSecundario?.hp || 0) &&
            secondary.mana >= (move.custoSecundario?.mana || 0) &&
            secondary.stamina >= (move.custoSecundario?.stamina || 0)),
        secondary
    };
}

function activeSynergies(fighter, team) {
    return (fighter.passivas || []).filter(passive =>
        passive.tipo === "team_synergy" &&
        team.some(ally => ally.characterId === passive.aliadoId && ally.hp > 0)
    );
}

function getEffectiveMoveCost(move, fighter, team, round = 1) {
    let manaReduction = 0;
    let staminaReduction = 0;
    let hpReduction = 0;
    for (const passive of activeSynergies(fighter, team)) {
        manaReduction += move.categoria === "invocacao"
            ? passive.reducaoInvocacaoPercent || 0
            : passive.reducaoManaPercent || 0;
    }
    if (move.categoria === "invocacao") {
        for (const passive of fighter.passivas || []) {
            if (passive.tipo === "invocation_mastery") {
                manaReduction += passive.reducaoManaPercent || 0;
                staminaReduction += passive.reducaoStaminaPercent || 0;
            }
        }
    }
    if (fighter.furiaAteRodada >= round) {
        const fury = (fighter.passivas || []).find(passive => passive.tipo === "furia");
        manaReduction += fury?.reducaoManaPercent ?? fury?.reducaoCustoPercent ?? 0;
        staminaReduction += fury?.reducaoStaminaPercent ?? fury?.reducaoCustoPercent ?? 0;
        hpReduction += fury?.reducaoHpPercent ?? fury?.reducaoCustoPercent ?? 0;
    }
    return {
        hp: Math.max(0, move.custo.hp * (100 - Math.min(100, hpReduction)) / 100),
        mana: Math.max(0, move.custo.mana * (100 - Math.min(100, manaReduction)) / 100),
        stamina: Math.max(0, move.custo.stamina * (100 - Math.min(100, staminaReduction)) / 100)
    };
}

function availableMoves(fighter, team, round = 1) {
    return fighter.moves.filter(move =>
        fighter.hp >= getEffectiveMoveCost(move, fighter, team, round).hp &&
        fighter.mana >= getEffectiveMoveCost(move, fighter, team, round).mana &&
        fighter.stamina >= getEffectiveMoveCost(move, fighter, team, round).stamina &&
        combinedMoveSupport(move, fighter, team).available
    );
}

function getActorWithAvailableMoves(actor, round = 1) {
    const team = actor.player.team;
    let firstLivingActor = null;
    for (let offset = 0; offset < team.length; offset += 1) {
        const characterIndex = (actor.characterIndex + offset) % team.length;
        const fighter = team[characterIndex];
        if (fighter.hp <= 0) continue;

        const candidate = { ...actor, characterIndex, fighter };
        if (!firstLivingActor) firstLivingActor = candidate;
        const moves = availableMoves(fighter, team, round);
        if (moves.length) return { actor: candidate, moves };
    }

    return {
        actor: firstLivingActor || actor,
        moves: []
    };
}

function damageForType(amount, typeId, target) {
    let multiplier = 1;
    if (typeId !== null && typeId !== undefined) {
        if (target.weaknesses.includes(typeId)) multiplier = 2;
        else if (target.affinities.includes(typeId)) multiplier = 0.5;
    }
    return Math.floor(amount * multiplier);
}

function getMoveDamageAtLevel(baseDamage, level) {
    const growthPercent = 100 + 5 * (level - 1);
    if (!Number.isSafeInteger(growthPercent)) {
        throw new Error("O nível do personagem ultrapassou o limite de cálculo de dano.");
    }
    const damage = Math.floor(baseDamage * growthPercent / 100);
    if (!Number.isSafeInteger(damage)) {
        throw new Error("O dano do golpe excede o limite de cálculo.");
    }
    return damage;
}

function frontCharacter(team) {
    return team.find(fighter => fighter.hp > 0) || null;
}

function aliveIndexes(team) {
    return team
        .map((fighter, index) => fighter.hp > 0 ? index : -1)
        .filter(index => index >= 0);
}

function nextAliveIndex(team, previousIndex = -1) {
    for (let offset = 1; offset <= team.length; offset += 1) {
        const index = (previousIndex + offset) % team.length;
        if (team[index].hp > 0) return index;
    }
    return null;
}

function createRoundOrder(battle, firstSide, firstActor = null) {
    const order = [];
    for (const side of [firstSide, 1 - firstSide]) {
        const team = battle.players[side].team;
        if (!aliveIndexes(team).length) continue;
        const characterIndex = firstActor?.side === side
            ? firstActor.characterIndex
            : nextAliveIndex(team, battle.nextCharacterIndexes?.[side] ?? -1);
        if (characterIndex !== null) order.push({ side, characterIndex });
    }
    return order;
}

function getOpeningTurn(players) {
    const side = players[0].team[0].agility >= players[1].team[0].agility ? 0 : 1;
    return { side, characterIndex: 0 };
}

function getCurrentActor(battle) {
    const turn = battle.roundOrder[battle.roundOrderIndex];
    if (!turn) return null;
    return {
        ...turn,
        player: battle.players[turn.side],
        fighter: battle.players[turn.side].team[turn.characterIndex]
    };
}

function createBattleStore({
    filePath = DEFAULT_FILE,
    scheduleTimers = true,
    challengeTimeoutMs = CHALLENGE_TIMEOUT_MS,
    webRoomTimeoutMs = WEB_ROOM_TIMEOUT_MS,
    now = () => Date.now(),
    random = Math.random
} = {}) {
    let data = emptyData();
    let initialized = false;
    let centralAccounts = null;
    let rpgGroupStore = null;
    let xpStore = localXp;
    let economyStore = economy;
    const timers = new Map();
    const joiningRooms = new Set();

    function profilesForScope(scopeId) {
        if (!rpgGroupStore || !scopeId) {
            throw new Error("Armazenamento RPG dos grupos indisponível.");
        }
        return rpgGroupStore.forScope(scopeId);
    }

    function save() {
        if (!filePath) throw new Error("Caminho dos dados de batalha não configurado.");
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        const temporaryPath = `${filePath}.${process.pid}.tmp`;
        fs.writeFileSync(temporaryPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
        fs.renameSync(temporaryPath, filePath);
    }

    function ensureInitialized() {
        if (!initialized) throw new Error("O sistema de batalhas RPG ainda não foi inicializado.");
    }

    function findBattle(battleId) {
        return data.battles.find(entry => entry.id === battleId) || null;
    }

    function clearTimer(timerId) {
        const timer = timers.get(timerId);
        if (timer) clearTimeout(timer);
        timers.delete(timerId);
    }

    function clearBattleTimer(battleId) {
        clearTimer(`battle:${battleId}`);
    }

    function clearChallengeTimer(challengeId) {
        clearTimer(`challenge:${challengeId}`);
    }

    function recordMatchesMode(record, mode = "platform") {
        return (record.mode || "platform") === mode;
    }

    function appendBattleEvents(battle, events) {
        const history = [...(battle.events || []), ...events];
        battle.events = recordMatchesMode(battle, "web") ? history : history.slice(-50);
    }

    function activeBattleForPlayer(centralId, platform, scopeId, mode = "platform") {
        return data.battles.find(battle =>
            battle.status === "active" &&
            recordMatchesMode(battle, mode) &&
            battle.platform === platform &&
            battle.scopeId === scopeId &&
            battle.players.some(player => player.centralId === centralId)
        ) || null;
    }

    function activeWebBattleForPlayer(centralId) {
        return data.battles.find(battle =>
            battle.status === "active" &&
            recordMatchesMode(battle, "web") &&
            battle.players.some(player => player.centralId === centralId)
        ) || null;
    }

    function activeBattleForScope(platform, scopeId, mode = "platform") {
        return data.battles.find(battle =>
            battle.status === "active" &&
            recordMatchesMode(battle, mode) &&
            battle.platform === platform &&
            battle.scopeId === scopeId
        ) || null;
    }

    function pendingChallengeForScope(platform, scopeId, mode = "platform") {
        return data.challenges.find(challenge =>
            recordMatchesMode(challenge, mode) &&
            challenge.platform === platform &&
            challenge.scopeId === scopeId
        ) || null;
    }

    function hasPendingChallenge(centralId, platform, scopeId, mode = "platform") {
        return data.challenges.some(challenge =>
            recordMatchesMode(challenge, mode) &&
            challenge.platform === platform &&
            challenge.scopeId === scopeId &&
            [challenge.challenger?.centralId, challenge.opponent?.centralId].includes(centralId)
        );
    }

    function scheduleTimeout(battle) {
        const timerId = `battle:${battle.id}`;
        clearTimer(timerId);
        if (!scheduleTimers || battle.status !== "active") return;
        const delay = Math.max(0, Date.parse(battle.turnDeadlineAt) - now());
        const timer = setTimeout(() => {
            expireBattle(battle.id).catch(error => {
                console.error("[rpgBattle] Falha ao processar o tempo limite:", error);
            });
        }, delay);
        timer.unref?.();
        timers.set(timerId, timer);
    }

    function scheduleChallengeTimeout(challenge) {
        const timerId = `challenge:${challenge.id}`;
        clearTimer(timerId);
        if (!scheduleTimers) return;
        const delay = Math.max(0, Date.parse(challenge.expiresAt) - now());
        const timer = setTimeout(() => {
            expireChallenge(challenge.id).catch(error => {
                console.error("[rpgBattle] Falha ao cancelar desafio expirado:", error);
            });
        }, delay);
        timer.unref?.();
        timers.set(timerId, timer);
    }

    function pruneBattleHistory() {
        data.battles = data.battles.filter(entry => {
            if (entry?.status !== "completed" || !entry.rewardsApplied) return true;
            if (!recordMatchesMode(entry, "web")) return false;
            const endedAt = Date.parse(entry.endedAt);
            return Number.isFinite(endedAt) && now() - endedAt <= WEB_RESULT_RETENTION_MS;
        });
    }

    function pruneExpiredChallenges() {
        const expiredIds = new Set();
        data.challenges = data.challenges.filter(challenge => {
            if (Date.parse(challenge.expiresAt) <= now()) {
                expiredIds.add(challenge.id);
                return false;
            }
            return true;
        });
        for (const challengeId of expiredIds) clearChallengeTimer(challengeId);
    }

    function rememberBattle(battle) {
        data.battles.push(battle);
        pruneBattleHistory();
    }

    function makeRewardMessage(battle, player) {
        return {
            platform: battle.platform,
            chatId: battle.chatId,
            threadId: battle.threadId,
            chatType: "group",
            isPrivate: false,
            userId: player.platformId,
            displayName: player.name,
            centralAccountId: player.centralId,
            guildId: battle.platform === "discord" ? battle.groupId : null,
            raw: battle.platform === "discord" ? { guildId: battle.groupId } : {},
            functions: { centralAccounts, rpgGroupStore }
        };
    }

    async function awardBattleSatcoins(battle) {
        if (!economyStore || typeof economyStore.claimRpgBattleReward !== "function") {
            throw new Error("A economia não está disponível para conceder SatCoins de batalha.");
        }
        if (!Array.isArray(battle.satcoinRewards)) battle.satcoinRewards = [null, null];
        for (let side = 0; side < battle.players.length; side += 1) {
            if (battle.satcoinRewards[side]) continue;
            const player = battle.players[side];
            const amount = side === battle.winnerSide
                ? crypto.randomInt(
                    economyStore.RPG_BATTLE_REWARD_MIN,
                    economyStore.RPG_BATTLE_REWARD_MAX + 1
                )
                : 0;
            const reward = await economyStore.claimRpgBattleReward(
                makeRewardMessage(battle, player),
                `${battle.id}:${side}`,
                amount
            );
            battle.satcoinRewards[side] = {
                amount: reward.amount,
                awarded: reward.awarded,
                remaining: reward.remaining
            };
            save();
        }
    }

    async function awardBattleXp(battle) {
        if (battle.status !== "completed" || battle.rewardsApplied) return;
        if (!rpgGroupStore || !xpStore || typeof xpStore.addRewardXp !== "function") {
            throw new Error("XP local indisponível para conceder a recompensa de batalha.");
        }
        for (let side = 0; side < battle.players.length; side += 1) {
            const player = battle.players[side];
            const amount = side === battle.winnerSide ? WINNER_XP : LOSER_XP;
            await xpStore.addRewardXp(makeRewardMessage(battle, player), amount, `${battle.id}:${side}`);
        }
        await awardBattleSatcoins(battle);
        battle.rewardsApplied = true;
        save();
    }

    function hasInvocationImmunity(target) {
        return (target.passivas || []).some(passive =>
            passive.tipo === "invocation_guard" && passive.imuneProprio
        );
    }

    function invocationReductionPercent(team) {
        return Math.max(0, ...team
            .filter(fighter => fighter.hp > 0)
            .flatMap(fighter => (fighter.passivas || [])
                .filter(passive => passive.tipo === "invocation_guard")
                .map(passive => passive.reducaoAliadosPercent || 0)));
    }

    function applyEffect(target, effect, targetTeam) {
        if (target.hp <= 0) return { applied: false, reason: "defeated" };
        const affinityId = effect.afinidadeId;
        if (affinityId !== null && target.affinities.includes(affinityId)) {
            return { applied: false, reason: "immune" };
        }
        if (effect.categoria === "invocacao" &&
            (hasInvocationImmunity(target) || invocationReductionPercent(targetTeam) >= 100)) {
            return { applied: false, reason: "invocation_immune" };
        }
        for (let index = 0; index < (target.passivas || []).length; index += 1) {
            if (target.passivas[index].tipo === "first_effect_immunity" &&
                markPassiveUsed(target, "first_effect_immunity", index)) {
                return { applied: false, reason: "passive_immune" };
            }
        }
        if (target.effects.some(entry => entry.id === effect.id)) {
            return { applied: false, reason: "already_active" };
        }
        target.effects.push({
            id: effect.id,
            name: effect.nome,
            afinidadeId: affinityId,
            danoPassivoPorRodada: effect.danoPassivoPorRodada,
            categoria: effect.categoria || "normal"
        });
        return { applied: true };
    }

    function calculateEffectDamage(target, effect, targetTeam) {
        if (effect.afinidadeId !== null && target.affinities.includes(effect.afinidadeId)) return 0;
        if (effect.categoria === "invocacao" && hasInvocationImmunity(target)) return 0;
        let damage = effect.danoPassivoPorRodada;
        if (effect.afinidadeId !== null && target.weaknesses.includes(effect.afinidadeId)) {
            damage *= 2;
        }
        if (effect.categoria === "invocacao") {
            damage *= (100 - invocationReductionPercent(targetTeam)) / 100;
        }
        return Math.min(target.hp, Math.floor(damage));
    }

    function markPassiveUsed(fighter, type, index) {
        if (!Array.isArray(fighter.usedPassives)) fighter.usedPassives = [];
        const key = `${type}:${index}`;
        if (fighter.usedPassives.includes(key)) return false;
        fighter.usedPassives.push(key);
        return true;
    }

    function activateFury(fighter, round, events, trigger = "hp_below_percent", move = null) {
        if (fighter.hp <= 0) return;
        for (let index = 0; index < (fighter.passivas || []).length; index += 1) {
            const passive = fighter.passivas[index];
            if (passive.tipo !== "furia" || passive.gatilho !== trigger) continue;
            if (trigger === "hp_below_percent" &&
                fighter.hp / fighter.maxHp * 100 > passive.limiteHpPercent) continue;
            if (trigger === "golpe_usado" && move?.id !== passive.golpeId) continue;
            if (trigger === "invocacao_usada" && move?.categoria !== "invocacao") continue;
            if (!markPassiveUsed(fighter, "furia", index)) continue;
            fighter.furiaAteRodada = round + passive.duracaoRodadas - 1;
            events.push(`${fighter.name} entrou em Fúria por ${passive.duracaoRodadas} rodada(s)!`);
        }
    }

    function resolveDirectDamage(amount, move, attacker, target, targetTeam, round) {
        let damage = amount;
        if (attacker.chargedMultiplier > 1) {
            damage = Math.floor(damage * attacker.chargedMultiplier);
            attacker.chargedMultiplier = 1;
        }
        if (attacker.furiaAteRodada >= round) {
            const fury = (attacker.passivas || []).find(passive => passive.tipo === "furia");
            damage = Math.floor(damage * (100 + (fury?.bonusDanoPercent || 0)) / 100);
        }
        let critical = false;
        for (const passive of attacker.passivas || []) {
            if (passive.tipo === "critical" && random() * 100 < passive.chancePercent) {
                damage = Math.floor(damage * passive.multiplicador);
                critical = true;
                break;
            }
        }
        damage = damageForType(damage, move.tipoFraquezaId, target);
        if (target.furiaAteRodada >= round) {
            const fury = (target.passivas || []).find(passive => passive.tipo === "furia");
            damage = Math.floor(damage * (100 - (fury?.reducaoDanoPercent || 0)) / 100);
        }
        for (let index = 0; index < (target.passivas || []).length; index += 1) {
            const passive = target.passivas[index];
            const matchesFirstType = passive.tipo === "first_type_resistance" &&
                passive.atributoId === move.tipoFraquezaId;
            const matchesFirstHit = passive.tipo === "first_hit_resistance";
            if ((matchesFirstType || matchesFirstHit) &&
                !target.usedPassives?.includes(`${passive.tipo}:${index}`) && damage > 0) {
                damage = Math.floor(damage * (100 - passive.reducaoPercent) / 100);
                markPassiveUsed(target, passive.tipo, index);
            }
        }
        const guards = invocationReductionPercent(targetTeam);
        const invocationBlocked = move.categoria === "invocacao" &&
            (hasInvocationImmunity(target) || guards >= 100);
        if (invocationBlocked) {
            damage = 0;
        } else if (move.categoria === "invocacao" && guards > 0) {
            damage = Math.floor(damage * (100 - guards) / 100);
        }
        damage = Math.max(0, damage);
        const shieldAbsorbed = Math.min(target.shieldHp || 0, damage);
        target.shieldHp = Math.max(0, (target.shieldHp || 0) - shieldAbsorbed);
        const hpDamage = Math.min(target.hp, damage - shieldAbsorbed);
        target.hp -= hpDamage;
        return { damage: hpDamage, shieldAbsorbed, critical, invocationBlocked };
    }

    function tickPresenceEffects(battle) {
        const events = [];
        for (let side = 0; side < battle.players.length; side += 1) {
            const sources = new Map();
            for (const fighter of battle.players[side].team) {
                if (fighter.hp <= 0) continue;
                for (const effect of fighter.presenceEffects || []) {
                    if (!sources.has(effect.id)) sources.set(effect.id, { effect, fighter });
                }
            }
            for (const { effect, fighter: source } of sources.values()) {
                for (const target of battle.players[1 - side].team) {
                    if (target.hp <= 0) continue;
                    const damage = calculateEffectDamage(target, effect, battle.players[1 - side].team);
                    if (damage <= 0) continue;
                    const shieldAbsorbed = Math.min(target.shieldHp || 0, damage);
                    target.shieldHp = Math.max(0, (target.shieldHp || 0) - shieldAbsorbed);
                    const hpDamage = Math.min(target.hp, damage - shieldAbsorbed);
                    target.hp -= hpDamage;
                    events.push(
                        `${target.name} sofre ${hpDamage} de dano de ${effect.nome} pela presença de ${source.name}${shieldAbsorbed ? ` (${shieldAbsorbed} absorvido pelo escudo)` : ""} (HP ${target.hp}/${target.maxHp}).`
                    );
                }
            }
        }
        return events;
    }

    function tickEffects(battle) {
        const events = [];
        for (const player of battle.players) {
            for (const fighter of player.team) {
                if (fighter.hp <= 0) continue;
                for (const effect of fighter.effects) {
                    const damage = calculateEffectDamage(fighter, effect, player.team);
                    const shieldAbsorbed = Math.min(fighter.shieldHp || 0, damage);
                    fighter.shieldHp = Math.max(0, (fighter.shieldHp || 0) - shieldAbsorbed);
                    const hpDamage = Math.min(fighter.hp, damage - shieldAbsorbed);
                    fighter.hp -= hpDamage;
                    events.push(
                        damage > 0
                            ? `${fighter.name} sofre ${hpDamage} de dano de ${effect.name}${shieldAbsorbed ? ` (${shieldAbsorbed} absorvido pelo escudo)` : ""} (HP ${fighter.hp}/${fighter.maxHp}).`
                            : `${effect.name} continua afetando ${fighter.name}.`
                    );
                }
                if (fighter.furiaAteRodada > 0 && fighter.furiaAteRodada <= battle.round) {
                    fighter.furiaAteRodada = 0;
                    events.push(`A Fúria de ${fighter.name} terminou.`);
                }
                if (fighter.shieldHp > 0 && fighter.shieldAteRodada <= battle.round) {
                    fighter.shieldHp = 0;
                    fighter.shieldAteRodada = 0;
                    events.push(`O escudo de ${fighter.name} expirou.`);
                }
            }
        }
        events.push(...tickPresenceEffects(battle));
        return events;
    }

    function processRespawns(battle, events) {
        for (const player of battle.players) {
            for (const fighter of player.team) {
                if (fighter.hp > 0 ||
                    fighter.respawnLevel === null ||
                    fighter.respawnLevel === undefined ||
                    fighter.level < fighter.respawnLevel) {
                    continue;
                }
                const otherAlive = player.team.some(other =>
                    other !== fighter && other.hp > 0
                );
                if (!otherAlive) continue;
                fighter.hp = fighter.maxHp;
                fighter.mana = fighter.maxMana;
                fighter.stamina = fighter.maxStamina;
                fighter.effects = [];
                fighter.chargedMultiplier = 1;
                fighter.shieldHp = 0;
                fighter.shieldAteRodada = 0;
                fighter.furiaAteRodada = 0;
                events.push(`${fighter.name} respawnou com HP, mana e stamina máximos.`);
            }
        }
    }

    async function finishBattle(battle, winnerSide, reason) {
        clearBattleTimer(battle.id);
        battle.status = "completed";
        battle.winnerSide = winnerSide;
        battle.reason = reason;
        battle.endedAt = new Date(now()).toISOString();
        battle.rewardsApplied = false;
        battle.xpRewards = battle.players.map((player, side) => ({
            centralId: player.centralId,
            amount: side === winnerSide ? WINNER_XP : LOSER_XP
        }));
        battle.satcoinRewards = [null, null];
        save();
        await awardBattleXp(battle);
        try {
            const gameStats = require("./gameStats");
            for (let side = 0; side < battle.players.length; side += 1) {
                const player = battle.players[side];
                const isWinner = side === winnerSide;
                gameStats.recordResult({
                    platform: battle.platform,
                    scopeId: battle.scopeId,
                    userId: player.platformId || player.centralId,
                    name: player.name,
                    gameKey: "rpg",
                    outcome: isWinner ? "win" : "loss",
                    satcoins: battle.satcoinRewards?.[side]?.awarded ? battle.satcoinRewards[side].amount : 0,
                    xp: battle.xpRewards?.[side]?.amount || 0,
                    extra: { surrender: !isWinner && reason === "desistencia" }
                });
            }
        } catch (err) {
            console.error("[rpgBattle] Falha ao registrar estatísticas:", err);
        }
        pruneBattleHistory();
        save();
    }

    async function init(
        nextFilePath = filePath,
        accounts = centralAccounts,
        groupStore = rpgGroupStore,
        nextXpStore = xpStore,
        nextEconomyStore = economyStore
    ) {
        if (!nextFilePath) throw new Error("Caminho dos dados de batalha não configurado.");
        filePath = nextFilePath;
        centralAccounts = accounts;
        rpgGroupStore = groupStore;
        xpStore = nextXpStore;
        economyStore = nextEconomyStore;
        try {
            const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
            if (!parsed || typeof parsed !== "object" ||
                !Array.isArray(parsed.challenges) || !Array.isArray(parsed.battles)) {
                throw new Error("Arquivo de batalhas RPG inválido.");
            }
            data = parsed;
        } catch (error) {
            if (error.code !== "ENOENT") throw error;
            data = emptyData();
            save();
        }
        const originalChallengeCount = data.challenges.length;
        const originalBattleCount = data.battles.length;
        data.challenges = data.challenges.filter(challenge => Boolean(challenge.profileScopeId));
        data.battles = data.battles.filter(battle => Boolean(battle.profileScopeId));
        initialized = true;
        let migratedTurns = false;
        let migratedChallenges = false;
        for (const challenge of data.challenges) {
            if (!Number.isFinite(Date.parse(challenge.expiresAt))) {
                const createdAt = Date.parse(challenge.createdAt);
                challenge.expiresAt = new Date(
                    (Number.isFinite(createdAt) ? createdAt : now()) + challengeTimeoutMs
                ).toISOString();
                migratedChallenges = true;
            }
            scheduleChallengeTimeout(challenge);
        }
        pruneExpiredChallenges();
        for (const battle of data.battles) {
            if (battle.status === "active") {
                if (!Array.isArray(battle.nextCharacterIndexes)) {
                    const current = battle.roundOrder?.[battle.roundOrderIndex];
                    const pointers = [-1, -1];
                    for (const turn of battle.roundOrder?.slice(0, battle.roundOrderIndex) || []) {
                        pointers[turn.side] = turn.characterIndex;
                    }
                    battle.nextCharacterIndexes = pointers;
                    battle.roundStartSide = current?.side ?? battle.roundStartSide ?? 0;
                    battle.roundOrder = createRoundOrder(
                        battle,
                        battle.roundStartSide,
                        current || null
                    );
                    battle.roundOrderIndex = 0;
                    migratedTurns = true;
                }
                scheduleTimeout(battle);
            }
            if (battle.status === "completed" && !battle.rewardsApplied) {
                await awardBattleXp(battle);
            }
        }
        pruneBattleHistory();
        if (migratedTurns || migratedChallenges ||
            originalChallengeCount !== data.challenges.length ||
            originalBattleCount !== data.battles.length) save();
        return data;
    }

    async function setTeam(centralId, characterIds, catalog, profileScopeId) {
        ensureInitialized();
        if (!Array.isArray(characterIds) || characterIds.length < 1 || characterIds.length > 3) {
            throw new Error("Escolha de 1 a 3 personagens para sua equipe.");
        }
        const ids = characterIds.map(value => {
            const id = Number(value);
            if (!Number.isSafeInteger(id) || id < 0) throw new Error(`ID de personagem inválido: ${value}.`);
            return id;
        });
        if (new Set(ids).size !== ids.length) {
            throw new Error("A equipe não pode conter o mesmo personagem mais de uma vez.");
        }
        const profiles = profilesForScope(profileScopeId);
        if (!profiles) throw new Error("Armazenamento RPG indisponível.");
        const profile = await profiles.updateRpgProfile(centralId, current => {
            for (const id of ids) {
                if (!rpgPlayer.getCharacterSave(current, id)) {
                    throw new Error(`Você não possui o personagem ${id}.`);
                }
            }
            getTeamSnapshot(current, catalog, ids);
            current.teamCharacterIds = ids;
            return current;
        });
        return profile.teamCharacterIds;
    }

    async function clearTeam(centralId, profileScopeId) {
        ensureInitialized();
        const profiles = profilesForScope(profileScopeId);
        const profile = await profiles.updateRpgProfile(centralId, current => {
            current.teamCharacterIds = [];
            return current;
        });
        return profile.teamCharacterIds;
    }

    function createChallenge({
        message,
        centralId,
        centralName,
        opponentCentralId,
        opponentPlatformId,
        opponentName,
        catalog
    }) {
        ensureInitialized();
        const scope = assertGroup(message);
        if (!centralId || !opponentCentralId || centralId === opponentCentralId) {
            throw new Error("Escolha outro usuário que tenha uma Conta Central.");
        }
        if (activeBattleForScope(message.platform, scope.id) ||
            pendingChallengeForScope(message.platform, scope.id)) {
            throw new Error("Já existe um desafio pendente ou uma batalha ativa neste chat.");
        }
        if (activeBattleForPlayer(centralId, message.platform, scope.id) ||
            activeBattleForPlayer(opponentCentralId, message.platform, scope.id) ||
            hasPendingChallenge(centralId, message.platform, scope.id) ||
            hasPendingChallenge(opponentCentralId, message.platform, scope.id)) {
            throw new Error("Um dos jogadores já está em uma batalha ou tem um desafio pendente neste grupo.");
        }
        const gameGuard = require("./gameGuard");
        gameGuard.assertNoOtherGame(message.platform, scope.id, String(message.userId), centralId, "rpg", "Você");
        gameGuard.assertNoOtherGame(message.platform, scope.id, String(opponentPlatformId || ""), opponentCentralId, "rpg", opponentName || "Esse jogador");
        const challengerAccount = centralAccounts.getCentralById(centralId);
        const profiles = profilesForScope(scope.groupKey);
        if (!profiles) throw new Error("Armazenamento RPG indisponível.");
        const challengerProfile = profiles.getRpgProfile(centralId);
        let challengerTeam;
        try {
            challengerTeam = getTeamSnapshot(challengerProfile, catalog);
        } catch (error) {
            if (/^Monte uma equipe com 1 a 3 personagens/.test(error.message)) {
                throw new Error("Você ainda não possui uma equipe configurada. Escolha um personagem inicial comum pelo catálogo e configure sua equipe antes de batalhar.");
            }
            throw error;
        }
        if (!challengerAccount) throw new Error("Conta Central do desafiante não encontrada.");

        const id = crypto.randomUUID().replace(/-/g, "").slice(0, 10);
        const createdAt = now();
        const challenge = {
            id,
            mode: "platform",
            platform: message.platform,
            chatId: String(message.chatId),
            threadId: message.threadId || null,
            scopeId: scope.id,
            groupId: scope.groupId,
            profileScopeId: scope.groupKey,
            createdAt: new Date(createdAt).toISOString(),
            expiresAt: new Date(createdAt + challengeTimeoutMs).toISOString(),
            challenger: {
                centralId,
                platformId: String(message.userId),
                name: centralName || message.displayName || message.username || String(message.userId),
                team: challengerTeam
            },
            opponent: {
                centralId: opponentCentralId,
                platformId: String(opponentPlatformId),
                name: opponentName || String(opponentPlatformId)
            }
        };
        data.challenges.push(challenge);
        save();
        scheduleChallengeTimeout(challenge);
        return clone(challenge);
    }

    async function expireChallenge(challengeId) {
        ensureInitialized();
        const challengeIndex = data.challenges.findIndex(entry => entry.id === challengeId);
        const challenge = data.challenges[challengeIndex];
        if (!challenge) return null;
        if (Date.parse(challenge.expiresAt) > now()) {
            scheduleChallengeTimeout(challenge);
            return null;
        }
        data.challenges.splice(challengeIndex, 1);
        clearChallengeTimer(challenge.id);
        save();
        if (recordMatchesMode(challenge, "web")) return clone(challenge);
        const send = require("./send");
        await send.text(
            challenge.platform,
            challenge.chatId,
            challenge.threadId,
            `⏰ O desafio de ${challenge.challenger.name} para ${challenge.opponent.name} foi cancelado porque não houve resposta em 1 minuto.`
        );
        return clone(challenge);
    }

    async function acceptChallenge({
        challengeId,
        message,
        centralId,
        centralName,
        catalog,
        mode = "platform"
    }) {
        ensureInitialized();
        const scope = assertGroup(message);
        let challengeIndex = data.challenges.findIndex(entry => entry.id === challengeId);
        const challenge = data.challenges[challengeIndex];
        if (!challenge) throw new Error("Desafio não encontrado ou já respondido.");
        if (!recordMatchesMode(challenge, mode)) {
            throw new Error("Esse desafio pertence a outro modo de batalha.");
        }
        if (challenge.platform !== message.platform || challenge.scopeId !== scope.id) {
            throw new Error("Esse desafio pertence a outro grupo ou plataforma.");
        }
        if (challenge.opponent?.centralId !== centralId) {
            throw new Error("Somente o usuário desafiado pode aceitar.");
        }
        if (Date.parse(challenge.expiresAt) <= now()) {
            await expireChallenge(challenge.id);
            throw new Error("Esse desafio expirou por falta de resposta.");
        }
        if (mode !== "web" && activeBattleForScope(message.platform, scope.id, mode)) {
            throw new Error("Já existe uma batalha ativa neste chat.");
        }
        if (mode === "web" && [challenge.challenger.centralId, centralId].some(activeWebBattleForPlayer)) {
            throw new Error("Um dos jogadores já está em uma batalha web ativa.");
        }
        if (mode !== "web" && [challenge.challenger.centralId, centralId].some(playerId =>
            activeBattleForPlayer(playerId, message.platform, scope.id, mode)
        )) {
            throw new Error("Um dos jogadores já está em uma batalha neste grupo.");
        }
        if (mode !== "web") {
            const gameGuard = require("./gameGuard");
            gameGuard.assertNoOtherGame(message.platform, scope.id, challenge.challenger.platformId, challenge.challenger.centralId, "rpg", challenge.challenger.name);
            gameGuard.assertNoOtherGame(message.platform, scope.id, String(message.userId), centralId, "rpg", centralName || "Você");
        }
        const profiles = profilesForScope(challenge.profileScopeId || scope.groupKey);
        if (!profiles) throw new Error("Armazenamento RPG indisponível.");
        const challengerTeamState = prepareBattleTeamSnapshot(
            profiles.getRpgProfile(challenge.challenger.centralId),
            catalog,
            challenge.challenger.team.map(fighter => fighter.characterId)
        );
        const opponentTeamState = prepareBattleTeamSnapshot(
            profiles.getRpgProfile(centralId),
            catalog
        );
        const players = [
            {
                centralId: challenge.challenger.centralId,
                platformId: challenge.challenger.platformId,
                name: challenge.challenger.name,
                team: challengerTeamState.team
            },
            {
                centralId,
                platformId: String(message.userId),
                name: centralName || message.displayName || message.username || String(message.userId),
                team: opponentTeamState.team
            }
        ];
        const openingTurn = getOpeningTurn(players);
        const id = crypto.randomUUID().replace(/-/g, "").slice(0, 10);
        const battle = {
            id,
            challengeId,
            mode,
            platform: message.platform,
            chatId: challenge.chatId,
            threadId: challenge.threadId,
            scopeId: scope.id,
            groupId: challenge.groupId || scope.groupId,
            profileScopeId: challenge.profileScopeId || scope.groupKey,
            status: "active",
            players,
            round: 1,
            roundStartSide: openingTurn.side,
            nextCharacterIndexes: [-1, -1],
            roundOrder: [],
            roundOrderIndex: 0,
            turnDeadlineAt: new Date(now() + TURN_TIMEOUT_MS).toISOString(),
            startedAt: new Date(now()).toISOString(),
            rewardsApplied: false
        };
        battle.roundOrder = createRoundOrder(
            battle,
            openingTurn.side,
            openingTurn
        );
        await persistTeamMoveLearning(profiles, challenge.challenger.centralId, challengerTeamState);
        await persistTeamMoveLearning(profiles, centralId, opponentTeamState);
        challengeIndex = data.challenges.findIndex(entry => entry.id === challenge.id);
        if (challengeIndex < 0) throw new Error("Desafio não encontrado ou já respondido.");
        data.challenges.splice(challengeIndex, 1);
        clearChallengeTimer(challenge.id);
        rememberBattle(battle);
        save();
        scheduleTimeout(battle);
        return {
            ...clone(battle),
            learnedMoveEvents: [
                ...challengerTeamState.learnedMoveEvents,
                ...opponentTeamState.learnedMoveEvents
            ],
            pendingMoveEvents: [
                ...challengerTeamState.pendingMoveEvents,
                ...opponentTeamState.pendingMoveEvents
            ]
        };
    }

    function declineChallenge({ challengeId, message, centralId }) {
        ensureInitialized();
        const scope = assertGroup(message);
        const index = data.challenges.findIndex(entry => entry.id === challengeId);
        const challenge = data.challenges[index];
        if (!challenge) throw new Error("Desafio não encontrado ou já respondido.");
        if (challenge.platform !== message.platform || challenge.scopeId !== scope.id) {
            throw new Error("Esse desafio pertence a outro grupo ou plataforma.");
        }
        if (challenge.opponent.centralId !== centralId) {
            throw new Error("Somente o usuário desafiado pode recusar.");
        }
        data.challenges.splice(index, 1);
        clearChallengeTimer(challenge.id);
        save();
        return clone(challenge);
    }

    function cancelAllInGroup(message) {
        ensureInitialized();
        const scope = assertGroup(message);
        const challenges = data.challenges.filter(challenge =>
            recordMatchesMode(challenge, "platform") &&
            challenge.platform === message.platform &&
            challenge.groupId === scope.groupId
        );
        const battles = data.battles.filter(battle =>
            battle.status === "active" &&
            recordMatchesMode(battle, "platform") &&
            battle.platform === message.platform &&
            battle.groupId === scope.groupId
        );
        const challengeIds = new Set(challenges.map(challenge => challenge.id));
        const battleIds = new Set(battles.map(battle => battle.id));
        data.challenges = data.challenges.filter(challenge => !challengeIds.has(challenge.id));
        data.battles = data.battles.filter(battle => !battleIds.has(battle.id));
        for (const challenge of challenges) clearChallengeTimer(challenge.id);
        for (const battle of battles) clearBattleTimer(battle.id);
        if (challenges.length || battles.length) save();
        return { challenges: challenges.length, battles: battles.length };
    }

    function getBattleForPlayer(centralId, platform, scopeId) {
        const battle = activeBattleForPlayer(centralId, platform, scopeId);
        return battle ? clone(battle) : null;
    }

    function getWebBattleForPlayer(centralId) {
        const battle = activeWebBattleForPlayer(centralId);
        return battle ? clone(battle) : null;
    }

    function getRecentCompletedWebBattleForPlayer(centralId) {
        const battle = data.battles
            .filter(entry =>
                entry.status === "completed" &&
                recordMatchesMode(entry, "web") &&
                entry.players.some(player => player.centralId === centralId) &&
                Number.isFinite(Date.parse(entry.endedAt)) &&
                now() - Date.parse(entry.endedAt) <= WEB_RESULT_RETENTION_MS
            )
            .sort((left, right) => Date.parse(right.endedAt) - Date.parse(left.endedAt))[0];
        return battle ? clone(battle) : null;
    }

    function getWebRooms(message) {
        ensureInitialized();
        const scope = assertGroup(message);
        return clone(data.challenges.filter(challenge =>
            recordMatchesMode(challenge, "web") &&
            challenge.platform === message.platform &&
            challenge.scopeId === scope.id
        ));
    }

    function createWebRoom({ message, centralId, centralName, catalog }) {
        ensureInitialized();
        const scope = assertGroup(message);
        if (!centralId) throw new Error("Conta Central não identificada.");
        if (activeWebBattleForPlayer(centralId)) {
            throw new Error("Você já está em uma batalha web ativa.");
        }
        const account = centralAccounts.getCentralById(centralId);
        if (!account) throw new Error("Conta Central do jogador não encontrada.");
        const profiles = profilesForScope(scope.groupKey);
        if (!profiles) throw new Error("Armazenamento RPG indisponível.");
        const profile = profiles.getRpgProfile(centralId);
        let team;
        try {
            team = getTeamSnapshot(profile, catalog);
        } catch (error) {
            if (/^Monte uma equipe com 1 a 3 personagens/.test(error.message)) {
                throw new Error("Você ainda não possui uma equipe configurada. Escolha um personagem inicial comum e configure sua equipe antes de batalhar.");
            }
            throw error;
        }

        const createdAt = now();
        const room = {
            id: crypto.randomUUID().replace(/-/g, "").slice(0, 10),
            mode: "web",
            platform: message.platform,
            chatId: String(message.chatId),
            threadId: message.threadId || null,
            scopeId: scope.id,
            groupId: scope.groupId,
            profileScopeId: scope.groupKey,
            createdAt: new Date(createdAt).toISOString(),
            expiresAt: new Date(createdAt + webRoomTimeoutMs).toISOString(),
            challenger: {
                centralId,
                platformId: String(message.userId),
                name: centralName || message.displayName || message.username || String(message.userId),
                team
            },
            opponent: null
        };
        data.challenges.push(room);
        save();
        scheduleChallengeTimeout(room);
        return clone(room);
    }

    async function joinWebRoom({ roomId, message, centralId, centralName, catalog }) {
        ensureInitialized();
        const scope = assertGroup(message);
        if (!centralId) throw new Error("Conta Central não identificada.");
        if (activeWebBattleForPlayer(centralId)) {
            throw new Error("Você já está em uma batalha web ativa.");
        }
        const room = data.challenges.find(challenge =>
            recordMatchesMode(challenge, "web") && challenge.id === roomId
        );
        if (!room || room.platform !== message.platform || room.scopeId !== scope.id) {
            throw new Error("Sala não encontrada neste grupo ou já encerrada.");
        }
        if (room.challenger.centralId === centralId) {
            throw new Error("Você não pode entrar na própria sala.");
        }
        if (Date.parse(room.expiresAt) <= now()) {
            await expireChallenge(room.id);
            throw new Error("Essa sala expirou.");
        }
        if (joiningRooms.has(room.id)) throw new Error("Outro jogador já está entrando nessa sala.");
        joiningRooms.add(room.id);
        clearChallengeTimer(room.id);
        room.opponent = {
            centralId,
            platformId: String(message.userId),
            name: centralName || message.displayName || message.username || String(message.userId)
        };
        try {
            return await acceptChallenge({
                challengeId: room.id,
                message,
                centralId,
                centralName,
                catalog,
                mode: "web"
            });
        } catch (error) {
            if (data.challenges.includes(room)) {
                room.opponent = null;
                save();
                scheduleChallengeTimeout(room);
            }
            throw error;
        } finally {
            joiningRooms.delete(room.id);
        }
    }

    function cancelWebRoom({ roomId, message, centralId }) {
        ensureInitialized();
        const scope = assertGroup(message);
        if (joiningRooms.has(roomId)) throw new Error("Outro jogador já está entrando nessa sala.");
        const index = data.challenges.findIndex(challenge =>
            recordMatchesMode(challenge, "web") &&
            challenge.id === roomId &&
            challenge.platform === message.platform &&
            challenge.scopeId === scope.id &&
            challenge.challenger?.centralId === centralId
        );
        if (index < 0) throw new Error("Sala não encontrada ou você não é o criador.");
        const [room] = data.challenges.splice(index, 1);
        clearChallengeTimer(room.id);
        save();
        return clone(room);
    }

    function getTurnState(battle) {
        const currentActor = getCurrentActor(battle);
        if (!currentActor) throw new Error("A batalha não tem um turno válido.");
        const { actor, moves } = getActorWithAvailableMoves(currentActor, battle.round);
        const availableTargets = battle.players[1 - actor.side].team
            .map((fighter, characterIndex) => ({ fighter, characterIndex }))
            .filter(entry => entry.fighter.hp > 0)
            .map((entry, targetIndex) => ({
                targetIndex: targetIndex + 1,
                characterIndex: entry.characterIndex,
                characterId: entry.fighter.characterId,
                name: entry.fighter.name,
                hp: entry.fighter.hp,
                maxHp: entry.fighter.maxHp
            }));
        const availableHealingTargets = actor.player.team
            .map((fighter, characterIndex) => ({ fighter, characterIndex }))
            .filter(entry => entry.fighter.hp > 0)
            .map((entry, targetIndex) => ({
                targetIndex: targetIndex + 1,
                characterIndex: entry.characterIndex,
                characterId: entry.fighter.characterId,
                name: entry.fighter.name,
                hp: entry.fighter.hp,
                maxHp: entry.fighter.maxHp
            }));
        if (!availableTargets.length) {
            throw new Error("Não há personagem adversário disponível.");
        }
        return {
            actor,
            availableTargets,
            availableHealingTargets,
            availableMoves: moves.map(move => ({
                ...move,
                custo: getEffectiveMoveCost(move, actor.fighter, actor.player.team, battle.round),
                damageAtLevel: getMoveDamageAtLevel(move.dano, actor.fighter.level),
                personagemSecundarioNome: combinedMoveSupport(move, actor.fighter, actor.player.team).secondary?.name || null
            }))
        };
    }

    async function advanceAfterAction(battle, events) {
        processRespawns(battle, events);
        const defeatedSide = battle.players.findIndex(player => !frontCharacter(player.team));
        if (defeatedSide >= 0) {
            await finishBattle(battle, 1 - defeatedSide, "team_defeated");
            return { completed: true, events };
        }
        const currentTurn = battle.roundOrder[battle.roundOrderIndex];
        battle.nextCharacterIndexes[currentTurn.side] = currentTurn.characterIndex;
        battle.roundOrderIndex += 1;
        if (battle.roundOrderIndex >= battle.roundOrder.length) {
            events.push(...tickEffects(battle));
            processRespawns(battle, events);
            const afterEffectsDefeatedSide = battle.players.findIndex(player => !frontCharacter(player.team));
            if (afterEffectsDefeatedSide >= 0) {
                await finishBattle(battle, 1 - afterEffectsDefeatedSide, "effect_damage");
                return { completed: true, events };
            }
            battle.round += 1;
            battle.roundOrder = createRoundOrder(battle, battle.roundStartSide);
            battle.roundOrderIndex = 0;
        }
        battle.turnDeadlineAt = new Date(now() + TURN_TIMEOUT_MS).toISOString();
        save();
        scheduleTimeout(battle);
        return { completed: false, events };
    }

    async function attack({ battleId, centralId, moveId, targetIndex = null }) {
        ensureInitialized();
        const battle = findBattle(battleId);
        if (!battle || battle.status !== "active") throw new Error("Batalha não encontrada ou já encerrada.");
        if (Date.parse(battle.turnDeadlineAt) <= now()) {
            await expireBattle(battle.id);
            return { expired: true, battle: clone(battle) };
        }
        const state = getTurnState(battle);
        if (state.actor.player.centralId !== centralId) {
            throw new Error("Ainda não é o turno da sua equipe.");
        }
        const id = Number(moveId);
        if (!Number.isSafeInteger(id) || id < 0) throw new Error("Informe um ID de golpe válido.");
        const move = state.actor.fighter.moves.find(entry => entry.id === id);
        if (!move) throw new Error(`${state.actor.fighter.name} não conhece esse golpe.`);
        if (!state.availableMoves.some(entry => entry.id === id)) {
            throw new Error("Esse golpe não pode ser usado: faltam HP, mana ou stamina.");
        }

        const attacker = state.actor.fighter;
        const secondarySupport = combinedMoveSupport(move, attacker, state.actor.player.team);
        const secondary = secondarySupport.secondary;
        const isHealing = move.tipoAcao === "cura";
        const isShield = move.tipoAcao === "escudo";
        const isConcentrating = move.tipoAcao === "concentrar";
        const targetPool = isHealing || isShield ? state.availableHealingTargets : state.availableTargets;
        const selectedTarget = isConcentrating ? null : targetIndex === null
            ? isHealing
                ? targetPool.reduce((current, candidate) =>
                    candidate.maxHp - candidate.hp > current.maxHp - current.hp ? candidate : current
                )
                : isShield
                    ? targetPool.find(candidate => candidate.characterIndex === state.actor.characterIndex)
                        || targetPool[0]
                    : targetPool[crypto.randomInt(targetPool.length)]
            : targetPool[targetIndex - 1];
        if (!isConcentrating && !selectedTarget) {
            throw new Error(`Alvo inválido. Escolha um número de 1 a ${targetPool.length}.`);
        }
        battle.roundOrder[battle.roundOrderIndex] = {
            side: state.actor.side,
            characterIndex: state.actor.characterIndex
        };
        const targetTeam = isHealing || isShield
            ? state.actor.player.team
            : battle.players[1 - state.actor.side].team;
        const target = selectedTarget ? targetTeam[selectedTarget.characterIndex] : null;
        const effectiveCost = getEffectiveMoveCost(move, attacker, state.actor.player.team, battle.round);
        attacker.hp = Math.max(0, attacker.hp - effectiveCost.hp);
        attacker.mana -= effectiveCost.mana;
        attacker.stamina -= effectiveCost.stamina;
        if (secondary) {
            secondary.hp = Math.max(0, secondary.hp - (move.custoSecundario?.hp || 0));
            secondary.mana -= move.custoSecundario?.mana || 0;
            secondary.stamina -= move.custoSecundario?.stamina || 0;
        }
        const events = [];
        activateFury(attacker, battle.round, events);
        let damage = 0;
        if (isConcentrating) {
            attacker.chargedMultiplier = move.multiplicadorCarga;
            events.push(`${attacker.name} concentrou energia. O próximo golpe causará ${Math.round((move.multiplicadorCarga - 1) * 100)}% a mais de dano.`);
        } else if (isShield) {
            target.shieldHp = (target.shieldHp || 0) + move.escudoHp;
            target.shieldAteRodada = Math.max(target.shieldAteRodada || 0, battle.round + move.escudoRodadas - 1);
            events.push(`${attacker.name} protegeu ${target.name} com um escudo de ${move.escudoHp} HP por ${move.escudoRodadas} rodada(s).`);
        } else {
            const amount = getMoveDamageAtLevel(move.dano, attacker.level);
            if (isHealing) {
                damage = Math.min(target.maxHp - target.hp, amount);
                target.hp += damage;
            } else {
                const hit = resolveDirectDamage(
                    amount,
                    move,
                    attacker,
                    target,
                    targetTeam,
                    battle.round
                );
                damage = hit.damage;
                const phrase = move.frases[Math.floor(random() * move.frases.length)]
                    .replace(/\{personagem\}/g, attacker.name)
                    .replace(/\{alvo\}/g, target.name);
                events.push(`${phrase} Dano: ${damage}${hit.critical ? " (CRÍTICO)" : ""}${hit.shieldAbsorbed ? ` · Escudo absorveu ${hit.shieldAbsorbed}` : ""}${hit.invocationBlocked ? " · Invocação anulada pela especialidade" : ""}. ${target.name}: ${target.hp}/${target.maxHp} HP.`);
            }
            if (isHealing) {
                const phrase = move.frases[Math.floor(random() * move.frases.length)]
                    .replace(/\{personagem\}/g, attacker.name)
                    .replace(/\{alvo\}/g, target.name);
                events.push(`${phrase} Cura: ${damage}. ${target.name}: ${target.hp}/${target.maxHp} HP.`);
            }
        }
        activateFury(attacker, battle.round, events);
        activateFury(attacker, battle.round, events, "golpe_usado", move);
        if (move.categoria === "invocacao") {
            activateFury(attacker, battle.round, events, "invocacao_usada", move);
        }
        if (target && target.hp > 0) activateFury(target, battle.round, events);
        if (attacker.hp === 0) events.push(`${attacker.name} foi derrotado pelo custo de HP do golpe.`);
        if (secondary?.hp === 0) {
            events.push(`${secondary.name} foi derrotado pelo custo de HP do golpe.`);
        }

        if (target && target.hp > 0 && !isHealing && !isShield) {
            for (const effect of move.efeitos) {
                const outcome = applyEffect(target, effect, targetTeam);
                if (outcome.applied) {
                    events.push(`${target.name} foi afetado por ${effect.nome}.`);
                } else if (outcome.reason === "immune") {
                    events.push(`${target.name} é imune ao efeito ${effect.nome} por sua afinidade.`);
                } else if (outcome.reason === "invocation_immune") {
                    events.push(`${target.name} é imune ao efeito de invocação ${effect.nome}.`);
                } else if (outcome.reason === "passive_immune") {
                    events.push(`${target.name} bloqueou o primeiro efeito recebido.`);
                } else if (outcome.reason === "already_active") {
                    events.push(`${target.name} já está afetado por ${effect.nome}; o efeito não acumula.`);
                }
            }
        }

        const result = await advanceAfterAction(battle, events);
        appendBattleEvents(battle, events);
        save();
        return { battle: clone(battle), ...result };
    }

    async function passTurn({ battleId, centralId }) {
        ensureInitialized();
        const battle = findBattle(battleId);
        if (!battle || battle.status !== "active" || !recordMatchesMode(battle, "web")) {
            throw new Error("Batalha web não encontrada ou já encerrada.");
        }
        if (Date.parse(battle.turnDeadlineAt) <= now()) {
            await expireBattle(battle.id);
            return { expired: true, battle: clone(battle), events: [] };
        }
        const state = getTurnState(battle);
        if (state.actor.player.centralId !== centralId) {
            throw new Error("Ainda não é o turno da sua equipe.");
        }
        const events = [`${state.actor.player.name} passou a vez.`];
        const result = await advanceAfterAction(battle, events);
        appendBattleEvents(battle, events);
        save();
        return { battle: clone(battle), ...result };
    }

    async function surrender({ battleId, centralId }) {
        ensureInitialized();
        const battle = findBattle(battleId);
        if (!battle || battle.status !== "active") throw new Error("Batalha não encontrada ou já encerrada.");
        const side = battle.players.findIndex(player => player.centralId === centralId);
        if (side < 0) throw new Error("Você não participa desta batalha.");
        appendBattleEvents(battle, [`${battle.players[side].name} desistiu da batalha.`]);
        await finishBattle(battle, 1 - side, "surrender");
        return clone(battle);
    }

    async function expireBattle(battleId) {
        ensureInitialized();
        const battle = findBattle(battleId);
        if (!battle || battle.status !== "active") return null;
        if (Date.parse(battle.turnDeadlineAt) > now()) {
            scheduleTimeout(battle);
            return null;
        }
        const actor = getCurrentActor(battle);
        if (!actor) throw new Error("Não há turno ativo para expirar.");
        appendBattleEvents(battle, [`${actor.player.name} não agiu no tempo limite.`]);
        await finishBattle(battle, 1 - actor.side, "timeout");
        const send = require("./send");
        const winner = battle.players[battle.winnerSide];
        const loser = battle.players[1 - battle.winnerSide];
        if (recordMatchesMode(battle, "web")) return clone(battle);
        const summary = `⏰ ${loser.name} não agiu em 2 minutos. ${winner.name} venceu por tempo. XP: ${WINNER_XP} para o vencedor e ${LOSER_XP} para o perdedor.`;
        const { renderVictoryBanner } = require("./rpgBattleBanner");
        const bannerBuffer = await renderVictoryBanner(battle).catch(() => null);
        if (bannerBuffer && battle.platform === "discord") {
            const escapeMd = value => String(value ?? "").replace(/[\\`*_{}\[\]()#+\-.!<>|~]/g, "\\$&");
            const fileName = `vitoria-${battle.id}.png`;
            const winnerId = String(winner.platformId || "");
            const winnerMention = /^\d+$/.test(winnerId) ? `<@${winnerId}>` : escapeMd(winner.name);
            await send.text(
                battle.platform,
                battle.chatId,
                battle.threadId,
                summary,
                {
                    embed: {
                        color: 0x28a879,
                        title: "🏁 Batalha encerrada",
                        description: `⏰ ${escapeMd(loser.name)} não agiu em 2 minutos.\n🏆 ${winnerMention} venceu por tempo! (+${WINNER_XP} XP / ${escapeMd(loser.name)}: +${LOSER_XP} XP)`,
                        image: { url: `attachment://${fileName}` }
                    },
                    files: [{ attachment: bannerBuffer, name: fileName }],
                    ...(/^\d+$/.test(winnerId) ? { allowedMentions: { users: [winnerId] } } : {})
                }
            );
        } else if (bannerBuffer && typeof global.platformRegistry?.[battle.platform]?.sendImg === "function") {
            await send.image(
                battle.platform,
                battle.chatId,
                battle.threadId,
                bannerBuffer,
                summary
            );
        } else {
            await send.text(
                battle.platform,
                battle.chatId,
                battle.threadId,
                summary
            );
        }
        return clone(battle);
    }

    async function recoverRewards() {
        ensureInitialized();
        for (const battle of data.battles) {
            if (battle.status === "completed" && !battle.rewardsApplied) {
                await awardBattleXp(battle);
            }
        }
        pruneBattleHistory();
        save();
    }

    function stop() {
        for (const timer of timers.values()) clearTimeout(timer);
        timers.clear();
    }

    return {
        init,
        setTeam,
        clearTeam,
        createChallenge,
        createWebRoom,
        getWebRooms,
        joinWebRoom,
        cancelWebRoom,
        acceptChallenge,
        declineChallenge,
        expireChallenge,
        cancelAllInGroup,
        getBattleForPlayer,
        getWebBattleForPlayer,
        getRecentCompletedWebBattleForPlayer,
        getTurnState,
        attack,
        passTurn,
        surrender,
        expireBattle,
        recoverRewards,
        stop,
        get data() {
            return clone(data);
        },
        _internals: {
            getTeamSnapshot,
            availableMoves,
            getEffectiveMoveCost,
            damageForType,
            resolveDirectDamage,
            calculateEffectDamage,
            applyEffect,
            activateFury,
            createRoundOrder,
            getOpeningTurn,
            tickEffects,
            findBattle
        }
    };
}

const defaultStore = createBattleStore();
module.exports = defaultStore;
module.exports.createBattleStore = createBattleStore;
module.exports.getBattleScope = assertGroup;
module.exports.TURN_TIMEOUT_MS = TURN_TIMEOUT_MS;
module.exports.CHALLENGE_TIMEOUT_MS = CHALLENGE_TIMEOUT_MS;
module.exports.WINNER_XP = WINNER_XP;
module.exports.LOSER_XP = LOSER_XP;
