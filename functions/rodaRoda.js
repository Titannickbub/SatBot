const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const economy = require("./economy");
const xp = require("./xp");
const centralAccounts = require("./centralAccounts");
const gameGuard = require("./gameGuard");

const DEFAULT_WORDS_PATH = path.join(__dirname, "..", "commands", "diversao", "forca.json");
const CHALLENGE_TIMEOUT_MS = 60 * 1000;
const TURN_TIMEOUT_MS = 90 * 1000;
const MIN_LETTERS_BEFORE_GUESS = 4;
const MISS_PENALTY = 100;
const WINNER_XP = 10;
const DRAW_XP = 5;
const LOSER_XP = 1;

const WHEEL_SEGMENTS = [
    { type: "points", value: 100, label: "100 pts" },
    { type: "points", value: 200, label: "200 pts" },
    { type: "points", value: 300, label: "300 pts" },
    { type: "points", value: 400, label: "400 pts" },
    { type: "points", value: 500, label: "500 pts" },
    { type: "points", value: 600, label: "600 pts" },
    { type: "points", value: 800, label: "800 pts" },
    { type: "points", value: 1000, label: "1.000 pts" },
    { type: "pass", value: 0, label: "PASSA A VEZ" },
    { type: "bankrupt", value: 0, label: "PERDEU TUDO" }
];

function normalizeText(value) {
    return String(value || "")
        .trim()
        .toUpperCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

function pickThreeWords(wordsPath = DEFAULT_WORDS_PATH) {
    const raw = fs.readFileSync(wordsPath, "utf8");
    const parsed = JSON.parse(raw);
    const categories = (Array.isArray(parsed?.categorias) ? parsed.categorias : [])
        .map(cat => ({
            categoria: String(cat?.categoria || "Geral"),
            palavras: (Array.isArray(cat?.palavras) ? cat.palavras : [])
                .map(item => normalizeText(item?.palavra))
                .filter(Boolean)
        }))
        .filter(cat => cat.palavras.length >= 3);

    if (!categories.length) {
        throw new Error("Não há categorias suficientes com 3 palavras para o Roda a Roda.");
    }

    const cat = categories[crypto.randomInt(0, categories.length)];
    const pool = [...cat.palavras];
    const picked = [];
    for (let i = 0; i < 3; i += 1) {
        const idx = crypto.randomInt(0, pool.length);
        picked.push(pool.splice(idx, 1)[0]);
    }
    return { categoria: cat.categoria, words: picked };
}

function maskWord(word, revealedLetters) {
    const set = new Set(revealedLetters);
    return word.split("").map(ch => {
        if (ch === " ") return " / ";
        if (ch === "-") return "-";
        return set.has(ch) ? ch : "_";
    }).join(" ");
}

function isWordComplete(word, revealedLetters) {
    const set = new Set(revealedLetters);
    return word.split("").every(ch => ch === " " || ch === "-" || set.has(ch));
}

function areAllWordsComplete(words, revealedLetters) {
    return words.every(w => isWordComplete(w, revealedLetters));
}

function spinWheel() {
    return WHEEL_SEGMENTS[crypto.randomInt(0, WHEEL_SEGMENTS.length)];
}

function createRodaRodaStore({
    economyStore = economy,
    xpStore = xp,
    centralStore = centralAccounts,
    wordsPath = DEFAULT_WORDS_PATH,
    guardProviders = {},
    statsStore = require("./gameStats"),
    spinWheelFn = spinWheel
} = {}) {
    const games = new Map();
    const challenges = new Map();
    const timers = new Map();

    function clearTimer(id) {
        const t = timers.get(id);
        if (t) {
            clearTimeout(t);
            timers.delete(id);
        }
    }

    function resolveScope(message) {
        const scope = economyStore.getScope(message);
        if (scope) return { platform: scope.platform, scopeId: String(scope.id) };
        if (message?.platform && message?.chatId) {
            return { platform: String(message.platform), scopeId: String(message.chatId) };
        }
        return null;
    }

    function samePlayer(player, platform, scopeId, userId, centralId) {
        if (!player) return false;
        if (player.platform !== platform || player.scopeId !== scopeId) return false;
        if (String(player.userId) === String(userId)) return true;
        if (centralId && player.centralId && String(player.centralId) === String(centralId)) return true;
        return false;
    }

    function getActiveGameForPlayer(platform, scopeId, userId, centralId = null) {
        const resolved = gameGuard.resolveCentralId(platform, userId, centralId, centralStore);
        for (const game of games.values()) {
            if (game.status !== "active") continue;
            if (game.players.some(p => samePlayer(p, platform, scopeId, userId, resolved))) return game;
        }
        return null;
    }

    function getPendingChallengeForPlayer(platform, scopeId, userId, centralId = null) {
        const resolved = gameGuard.resolveCentralId(platform, userId, centralId, centralStore);
        for (const ch of challenges.values()) {
            if (samePlayer(ch.challenger, platform, scopeId, userId, resolved) ||
                samePlayer(ch.opponent, platform, scopeId, userId, resolved)) {
                return ch;
            }
        }
        return null;
    }

    function assertChatAvailable(platform, chatId) {
        if (platform !== "whatsapp") return;
        const hasActiveGame = [...games.values()].some(game =>
            game.status === "active" &&
            game.platform === platform &&
            game.chatId === String(chatId)
        );
        const hasPendingChallenge = [...challenges.values()].some(challenge =>
            challenge.platform === platform &&
            challenge.chatId === String(chatId)
        );
        if (hasActiveGame || hasPendingChallenge) {
            throw new Error("Já existe uma partida ou convite de Roda a Roda neste chat.");
        }
    }

    function assertAvailable(platform, scopeId, userId, centralId, label = "Você") {
        if (getActiveGameForPlayer(platform, scopeId, userId, centralId)) {
            throw new Error(`${label} já está em uma partida de Roda a Roda ativa.`);
        }
        if (getPendingChallengeForPlayer(platform, scopeId, userId, centralId)) {
            throw new Error(`${label} já tem um convite de Roda a Roda pendente.`);
        }
        gameGuard.assertNoOtherGame(platform, scopeId, userId, centralId, "roda_roda", label, guardProviders);
    }

    function makeRewardMessage(game, player) {
        return {
            platform: game.platform,
            chatId: game.chatId,
            threadId: game.threadId || null,
            userId: player.userId,
            username: player.username || null,
            displayName: player.name,
            centralAccountId: player.centralId || null,
            guildId: game.platform === "discord" ? game.scopeId : null,
            raw: game.platform === "discord" ? { guildId: game.scopeId } : {},
            functions: { centralAccounts: centralStore }
        };
    }

    async function applyRewards(game) {
        if (game.rewardsApplied || game.status !== "completed") return;
        game.rewardsApplied = true;

        const firstPlayer = game.players[0];
        if (!firstPlayer) return;
        const sampleMsg = makeRewardMessage(game, firstPlayer);
        const canEconomy = Boolean(economyStore.getScope(sampleMsg) && economyStore.isEnabled?.(sampleMsg));
        const canXp = Boolean(economyStore.getScope(sampleMsg) && xpStore.load?.(sampleMsg)?.enabled === true);
        const baseSatcoins = canEconomy
            ? crypto.randomInt(economyStore.RODA_RODA_REWARD_MIN, economyStore.RODA_RODA_REWARD_MAX + 1)
            : 0;

        game.rewards = game.players.map(() => null);

        for (let side = 0; side < game.players.length; side += 1) {
            const player = game.players[side];
            const msg = makeRewardMessage(game, player);

            let xpAmount = 0;
            let satcoinsAmount = 0;

            if (game.isDraw) {
                xpAmount = DRAW_XP;
                satcoinsAmount = Math.floor(baseSatcoins / 2);
            } else if (side === game.winnerSide) {
                xpAmount = WINNER_XP;
                satcoinsAmount = baseSatcoins;
            } else {
                xpAmount = LOSER_XP;
                satcoinsAmount = 0;
            }

            let xpResult = null;
            if (canXp && xpAmount > 0 && typeof xpStore.addRewardXp === "function") {
                try {
                    xpResult = await xpStore.addRewardXp(msg, xpAmount, `roda_roda:${game.id}:${side}`);
                } catch (err) {
                    console.error("[rodaRoda] Falha ao aplicar XP:", err);
                }
            }

            let satcoinResult = null;
            if (canEconomy && typeof economyStore.claimRodaRodaReward === "function") {
                try {
                    satcoinResult = await economyStore.claimRodaRodaReward(msg, `roda_roda:${game.id}:${side}`, satcoinsAmount);
                } catch (err) {
                    console.error("[rodaRoda] Falha ao aplicar SatCoins:", err);
                }
            }

            game.rewards[side] = {
                xp: xpResult ? xpResult.amount : 0,
                levelUp: xpResult?.levelUps > 0 ? xpResult.level : null,
                satcoins: satcoinResult?.awarded ? satcoinResult.amount : 0,
                remuneratedRemaining: satcoinResult ? satcoinResult.remaining : null,
                quotaExhausted: Boolean(satcoinResult && !satcoinResult.awarded && satcoinResult.remaining === 0)
            };

            if (statsStore && typeof statsStore.recordResult === "function") {
                try {
                    const outcome = game.isDraw ? "draw" : side === game.winnerSide ? "win" : "loss";
                    statsStore.recordResult({
                        platform: game.platform,
                        scopeId: game.scopeId,
                        userId: player.userId,
                        name: player.name,
                        gameKey: "roda_roda",
                        outcome,
                        satcoins: game.rewards[side].satcoins,
                        xp: game.rewards[side].xp,
                        extra: {
                            points: player.points,
                            solvedAll: outcome === "win" && game.finishReason === "solved_all"
                        }
                    });
                } catch (err) {
                    console.error("[rodaRoda] Falha ao registrar estatísticas:", err);
                }
            }
        }
    }

    function scheduleTurnTimeout(game, onTimeout) {
        clearTimer(game.id);
        const timer = setTimeout(async () => {
            timers.delete(game.id);
            if (game.status !== "active") return;
            game.status = "completed";
            game.finishReason = "timeout";
            game.finishedAt = Date.now();
            if (game.players.length === 1) {
                game.winnerSide = null;
                game.isDraw = false;
            } else {
                game.winnerSide = game.turnSide === 0 ? 1 : 0;
                game.isDraw = false;
            }
            await applyRewards(game);
            if (typeof onTimeout === "function") {
                await onTimeout(game).catch(() => {});
            }
        }, TURN_TIMEOUT_MS);
        if (typeof timer.unref === "function") timer.unref();
        timers.set(game.id, timer);
    }

    function createGameObject({ scope, message, players, mode }) {
        const { categoria, words } = pickThreeWords(wordsPath);
        const id = crypto.randomBytes(4).toString("hex");
        return {
            id,
            mode,
            platform: scope.platform,
            scopeId: scope.scopeId,
            chatId: String(message.chatId),
            threadId: message.threadId || null,
            status: "active",
            categoria,
            words,
            revealedLetters: [],
            players: players.map(p => ({ ...p, points: 0 })),
            turnSide: 0,
            lastEvent: "Partida iniciada! Chute uma letra para girar a roleta.",
            winnerSide: null,
            isDraw: false,
            finishReason: null,
            rewardsApplied: false,
            rewards: [],
            createdAt: Date.now(),
            finishedAt: null
        };
    }

    function startSolo({ message, player, onTimeout }) {
        const scope = resolveScope(message);
        if (!scope) throw new Error("O Roda a Roda só pode ser iniciado em chats válidos.");
        assertChatAvailable(scope.platform, message.chatId);
        const resolved = gameGuard.resolveCentralId(scope.platform, player.userId, player.centralId, centralStore);
        assertAvailable(scope.platform, scope.scopeId, player.userId, resolved, "Você");

        const game = createGameObject({
            scope,
            message,
            mode: "solo",
            players: [{
                platform: scope.platform,
                scopeId: scope.scopeId,
                userId: String(player.userId),
                centralId: resolved,
                username: player.username || null,
                name: player.name || String(player.userId)
            }]
        });
        games.set(game.id, game);
        scheduleTurnTimeout(game, onTimeout);
        return game;
    }

    function createChallenge({ message, challenger, opponent, onExpire }) {
        const scope = resolveScope(message);
        if (!scope) throw new Error("O Roda a Roda só pode ser iniciado em chats válidos.");
        if (String(challenger.userId) === String(opponent.userId)) {
            throw new Error("Você não pode desafiar a si mesmo.");
        }
        assertChatAvailable(scope.platform, message.chatId);
        const cCentral = gameGuard.resolveCentralId(scope.platform, challenger.userId, challenger.centralId, centralStore);
        const oCentral = gameGuard.resolveCentralId(scope.platform, opponent.userId, opponent.centralId, centralStore);
        assertAvailable(scope.platform, scope.scopeId, challenger.userId, cCentral, "Você");
        assertAvailable(scope.platform, scope.scopeId, opponent.userId, oCentral, opponent.name || "Esse jogador");

        const id = crypto.randomBytes(4).toString("hex");
        const challenge = {
            id,
            platform: scope.platform,
            scopeId: scope.scopeId,
            chatId: String(message.chatId),
            threadId: message.threadId || null,
            challenger: {
                platform: scope.platform,
                scopeId: scope.scopeId,
                userId: String(challenger.userId),
                centralId: cCentral,
                username: challenger.username || null,
                name: challenger.name || String(challenger.userId)
            },
            opponent: {
                platform: scope.platform,
                scopeId: scope.scopeId,
                userId: String(opponent.userId),
                centralId: oCentral,
                username: opponent.username || null,
                name: opponent.name || String(opponent.userId)
            },
            createdAt: Date.now(),
            expiresAt: Date.now() + CHALLENGE_TIMEOUT_MS
        };
        challenges.set(id, challenge);
        const timer = setTimeout(() => {
            timers.delete(`challenge:${id}`);
            if (challenges.delete(id) && typeof onExpire === "function") {
                Promise.resolve(onExpire(challenge)).catch(() => {});
            }
        }, CHALLENGE_TIMEOUT_MS);
        if (typeof timer.unref === "function") timer.unref();
        timers.set(`challenge:${id}`, timer);
        return challenge;
    }

    function acceptChallenge({ challengeId, userId, centralId = null, onTimeout }) {
        const challenge = challenges.get(challengeId);
        if (!challenge) throw new Error("Esse convite não existe mais ou já expirou.");
        if (Date.now() > challenge.expiresAt) {
            clearTimer(`challenge:${challengeId}`);
            challenges.delete(challengeId);
            throw new Error("Esse convite expirou por falta de resposta.");
        }
        const resolved = gameGuard.resolveCentralId(challenge.platform, userId, centralId, centralStore);
        if (!samePlayer(challenge.opponent, challenge.platform, challenge.scopeId, userId, resolved)) {
            throw new Error("Somente o jogador desafiado pode aceitar.");
        }
        clearTimer(`challenge:${challengeId}`);
        challenges.delete(challengeId);

        assertAvailable(challenge.platform, challenge.scopeId, challenge.challenger.userId, challenge.challenger.centralId, challenge.challenger.name);
        assertAvailable(challenge.platform, challenge.scopeId, challenge.opponent.userId, challenge.opponent.centralId, challenge.opponent.name);

        const game = createGameObject({
            scope: { platform: challenge.platform, scopeId: challenge.scopeId },
            message: { chatId: challenge.chatId, threadId: challenge.threadId },
            mode: "pvp",
            players: [challenge.challenger, challenge.opponent]
        });
        games.set(game.id, game);
        scheduleTurnTimeout(game, onTimeout);
        return game;
    }

    function declineChallenge({ challengeId, userId, centralId = null }) {
        const challenge = challenges.get(challengeId);
        if (!challenge) throw new Error("Esse convite não existe mais ou já expirou.");
        const resolved = gameGuard.resolveCentralId(challenge.platform, userId, centralId, centralStore);
        const isOpponent = samePlayer(challenge.opponent, challenge.platform, challenge.scopeId, userId, resolved);
        const isChallenger = samePlayer(challenge.challenger, challenge.platform, challenge.scopeId, userId, resolved);
        if (!isOpponent && !isChallenger) {
            throw new Error("Somente os participantes podem recusar ou cancelar este convite.");
        }
        clearTimer(`challenge:${challengeId}`);
        challenges.delete(challengeId);
        return { challenge, cancelledByChallenger: isChallenger && !isOpponent };
    }

    function decideWinnerByPoints(game) {
        if (game.players.length === 1) {
            game.winnerSide = 0;
            game.isDraw = false;
            return;
        }
        const [p0, p1] = game.players;
        if (p0.points === p1.points) {
            game.winnerSide = null;
            game.isDraw = true;
        } else {
            game.winnerSide = p0.points > p1.points ? 0 : 1;
            game.isDraw = false;
        }
    }

    function passTurn(game) {
        if (game.players.length > 1) game.turnSide = game.turnSide === 0 ? 1 : 0;
    }

    function deductMissPenalty(player) {
        const penalty = Math.min(player.points, MISS_PENALTY);
        player.points -= penalty;
        return penalty;
    }

    async function play({ gameId, userId, centralId = null, input, onTimeout }) {
        const game = games.get(gameId);
        if (!game || game.status !== "active") {
            throw new Error("Esta partida de Roda a Roda não está mais ativa.");
        }
        const resolved = gameGuard.resolveCentralId(game.platform, userId, centralId, centralStore);
        const isParticipant = game.players.some(p => samePlayer(p, game.platform, game.scopeId, userId, resolved));
        if (!isParticipant) throw new Error("Você não está participando desta partida.");

        const current = game.players[game.turnSide];
        if (!samePlayer(current, game.platform, game.scopeId, userId, resolved)) {
            throw new Error("Ainda não é a sua vez!");
        }

        const rawInput = String(input || "").trim();
        if (!rawInput) throw new Error("Informe uma letra ou as palavras do painel.");

        const cleanSingle = normalizeText(rawInput);
        if (/^[A-Z]$/.test(cleanSingle)) {
            if (game.revealedLetters.includes(cleanSingle)) {
                const penalty = deductMissPenalty(current);
                game.lastEvent = `❌ ${current.name} repetiu a letra **${cleanSingle}** (-${penalty} pts) e passou a vez!`;
                passTurn(game);
                scheduleTurnTimeout(game, onTimeout);
                return game;
            }

            const spin = spinWheelFn();
            if (spin.type === "bankrupt") {
                current.points = 0;
                game.lastEvent = `🎡 Roleta: **PERDEU TUDO**! ${current.name} zerou os pontos e passou a vez.`;
                passTurn(game);
                scheduleTurnTimeout(game, onTimeout);
                return game;
            }
            if (spin.type === "pass") {
                game.lastEvent = `🎡 Roleta: **PASSA A VEZ**! ${current.name} perdeu a vez.`;
                passTurn(game);
                scheduleTurnTimeout(game, onTimeout);
                return game;
            }

            game.revealedLetters.push(cleanSingle);
            let hits = 0;
            for (const word of game.words) {
                for (const ch of word) {
                    if (ch === cleanSingle) hits += 1;
                }
            }

            if (hits > 0) {
                const earned = hits * spin.value;
                current.points += earned;
                game.lastEvent = `🎡 Roleta: ${spin.label} · Letra **${cleanSingle}** apareceu ${hits}x (+${earned} pts para ${current.name})!`;

                if (areAllWordsComplete(game.words, game.revealedLetters)) {
                    game.status = "completed";
                    game.finishReason = "completed";
                    game.finishedAt = Date.now();
                    decideWinnerByPoints(game);
                    clearTimer(game.id);
                    await applyRewards(game);
                    return game;
                }
            } else {
                const penalty = deductMissPenalty(current);
                game.lastEvent = `🎡 Roleta: ${spin.label} · Não existe a letra **${cleanSingle}** (-${penalty} pts). Passou a vez!`;
            }

            passTurn(game);
            scheduleTurnTimeout(game, onTimeout);
            return game;
        }

        if (game.revealedLetters.length < MIN_LETTERS_BEFORE_GUESS) {
            throw new Error(
                `🔒 O chute das 3 palavras só libera após ${MIN_LETTERS_BEFORE_GUESS} letras tentadas (${game.revealedLetters.length}/${MIN_LETTERS_BEFORE_GUESS}). Chute apenas uma letra!`
            );
        }

        // Chute das 3 palavras na mesma linha (separadas por vírgula/ponto e vírgula, ou por espaço para palavras simples)
        const commaTokens = rawInput
            .split(/[,;]+/)
            .map(normalizeText)
            .filter(Boolean);
        const spaceTokens = rawInput
            .split(/[,;\s]+/)
            .map(normalizeText)
            .filter(Boolean);

        const matchedAllByComma = commaTokens.length >= game.words.length &&
            game.words.every(w => commaTokens.includes(w));
        const matchedAllBySpace = spaceTokens.length >= game.words.length &&
            game.words.every(w => spaceTokens.includes(w));

        if (matchedAllByComma || matchedAllBySpace) {
            for (const word of game.words) {
                for (const ch of word) {
                    if (ch !== " " && ch !== "-" && !game.revealedLetters.includes(ch)) {
                        game.revealedLetters.push(ch);
                    }
                }
            }
            current.points += 1000;
            game.status = "completed";
            game.winnerSide = game.turnSide;
            game.isDraw = false;
            game.finishReason = "solved_all";
            game.lastEvent = `🎉 ${current.name} acertou todas as 3 palavras (+1.000 pts de bônus)!`;
            game.finishedAt = Date.now();
            clearTimer(game.id);
            await applyRewards(game);
            return game;
        }

        const penalty = deductMissPenalty(current);
        game.lastEvent = `❌ ${current.name} errou o palpite das 3 palavras (-${penalty} pts) e passou a vez!`;
        passTurn(game);
        scheduleTurnTimeout(game, onTimeout);
        return game;
    }

    async function surrender({ gameId, userId, centralId = null }) {
        const game = games.get(gameId);
        if (!game || game.status !== "active") throw new Error("Nenhuma partida de Roda a Roda ativa.");
        const resolved = gameGuard.resolveCentralId(game.platform, userId, centralId, centralStore);
        const side = game.players.findIndex(p => samePlayer(p, game.platform, game.scopeId, userId, resolved));
        if (side === -1) throw new Error("Você não está participando desta partida.");

        game.status = "completed";
        game.finishReason = "surrender";
        game.finishedAt = Date.now();
        if (game.players.length === 1) {
            game.winnerSide = null;
            game.isDraw = false;
        } else {
            game.winnerSide = side === 0 ? 1 : 0;
            game.isDraw = false;
        }
        clearTimer(game.id);
        await applyRewards(game);
        return game;
    }

    function stop() {
        for (const timer of timers.values()) clearTimeout(timer);
        timers.clear();
    }

    return {
        MIN_LETTERS_BEFORE_GUESS,
        WINNER_XP,
        DRAW_XP,
        LOSER_XP,
        normalizeText,
        pickThreeWords,
        maskWord,
        getActiveGameForPlayer,
        getPendingChallengeForPlayer,
        startSolo,
        createChallenge,
        acceptChallenge,
        declineChallenge,
        play,
        surrender,
        getGame: id => games.get(id) || null,
        stop
    };
}

const defaultStore = createRodaRodaStore();
module.exports = defaultStore;
module.exports.createRodaRodaStore = createRodaRodaStore;
