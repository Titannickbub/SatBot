const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const economy = require("./economy");
const xp = require("./xp");
const centralAccounts = require("./centralAccounts");
const gameGuard = require("./gameGuard");

const DEFAULT_WORDS_PATH = path.join(__dirname, "..", "commands", "diversao", "forca.json");
const TURN_TIMEOUT_MS = 180 * 1000;
const MAX_ERRORS = 6;
const WINNER_XP = 10;
const LOSER_XP = 1;

function normalizeText(value) {
    return String(value || "")
        .trim()
        .toUpperCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

function loadWordBank(wordsPath = DEFAULT_WORDS_PATH) {
    const raw = fs.readFileSync(wordsPath, "utf8");
    const parsed = JSON.parse(raw);
    const categories = Array.isArray(parsed?.categorias) ? parsed.categorias : [];
    const entries = [];
    for (const cat of categories) {
        const categoryName = String(cat?.categoria || "Geral");
        const words = Array.isArray(cat?.palavras) ? cat.palavras : [];
        for (const item of words) {
            const word = normalizeText(item?.palavra);
            const hint = String(item?.dica || "").trim();
            if (!word || !hint) continue;
            entries.push({
                categoria: categoryName,
                palavra: word,
                dica: hint,
                somenteForca: Boolean(item?.somenteForca)
            });
        }
    }
    return entries;
}

function maskWord(word, guessedLetters) {
    const guessed = new Set(guessedLetters);
    return word.split("").map(ch => {
        if (ch === " " || ch === "-") return ch === " " ? " / " : "-";
        return guessed.has(ch) ? ch : "_";
    }).join(" ");
}

function isWordSolved(word, guessedLetters) {
    const guessed = new Set(guessedLetters);
    return word.split("").every(ch => ch === " " || ch === "-" || guessed.has(ch));
}

function createForcaStore({
    economyStore = economy,
    xpStore = xp,
    centralStore = centralAccounts,
    wordsPath = DEFAULT_WORDS_PATH,
    guardProviders = {},
    statsStore = require("./gameStats")
} = {}) {
    const games = new Map();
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
            if (samePlayer(game.player, platform, scopeId, userId, resolved)) return game;
        }
        return null;
    }

    function assertChatAvailable(platform, chatId) {
        if (platform !== "whatsapp") return;
        const active = [...games.values()].some(game =>
            game.status === "active" &&
            game.platform === platform &&
            game.chatId === String(chatId)
        );
        if (active) {
            throw new Error("Já existe uma partida de Jogo da Forca ativa neste chat.");
        }
    }

    function makeRewardMessage(game) {
        return {
            platform: game.platform,
            chatId: game.chatId,
            threadId: game.threadId || null,
            userId: game.player.userId,
            username: game.player.username || null,
            displayName: game.player.name,
            centralAccountId: game.player.centralId || null,
            guildId: game.platform === "discord" ? game.scopeId : null,
            raw: game.platform === "discord" ? { guildId: game.scopeId } : {},
            functions: { centralAccounts: centralStore }
        };
    }

    async function applyRewards(game) {
        if (game.rewardsApplied || game.status !== "completed") return;
        game.rewardsApplied = true;

        const msg = makeRewardMessage(game);
        const canEconomy = Boolean(economyStore.getScope(msg) && economyStore.isEnabled?.(msg));
        const canXp = Boolean(economyStore.getScope(msg) && xpStore.load?.(msg)?.enabled === true);

        const xpAmount = game.won ? WINNER_XP : LOSER_XP;
        const baseSatcoins = canEconomy && game.won
            ? crypto.randomInt(economyStore.FORCA_REWARD_MIN, economyStore.FORCA_REWARD_MAX + 1)
            : 0;
        const satcoinsAmount = game.hintRevealed ? Math.floor(baseSatcoins / 2) : baseSatcoins;

        let xpResult = null;
        if (canXp && xpAmount > 0 && typeof xpStore.addRewardXp === "function") {
            try {
                xpResult = await xpStore.addRewardXp(msg, xpAmount, `forca:${game.id}`);
            } catch (err) {
                console.error("[forca] Falha ao aplicar XP:", err);
            }
        }

        let satcoinResult = null;
        if (canEconomy && typeof economyStore.claimForcaReward === "function") {
            try {
                satcoinResult = await economyStore.claimForcaReward(msg, `forca:${game.id}`, satcoinsAmount);
            } catch (err) {
                console.error("[forca] Falha ao aplicar SatCoins:", err);
            }
        }

        game.reward = {
            xp: xpResult ? xpResult.amount : 0,
            levelUp: xpResult?.levelUps > 0 ? xpResult.level : null,
            satcoins: satcoinResult?.awarded ? satcoinResult.amount : 0,
            remuneratedRemaining: satcoinResult ? satcoinResult.remaining : null,
            quotaExhausted: Boolean(satcoinResult && !satcoinResult.awarded && satcoinResult.remaining === 0)
        };

        if (statsStore && typeof statsStore.recordResult === "function") {
            try {
                statsStore.recordResult({
                    platform: game.platform,
                    scopeId: game.scopeId,
                    userId: game.player.userId,
                    name: game.player.name,
                    gameKey: "forca",
                    outcome: game.won ? "win" : "loss",
                    satcoins: game.reward.satcoins,
                    xp: game.reward.xp,
                    extra: { hintRevealed: game.hintRevealed }
                });
            } catch (err) {
                console.error("[forca] Falha ao registrar estatísticas:", err);
            }
        }
    }

    function scheduleTimeout(game, onTimeout) {
        clearTimer(game.id);
        const timer = setTimeout(async () => {
            timers.delete(game.id);
            if (game.status !== "active") return;
            game.status = "completed";
            game.won = false;
            game.finishReason = "timeout";
            game.finishedAt = Date.now();
            await applyRewards(game);
            if (typeof onTimeout === "function") {
                await onTimeout(game).catch(() => {});
            }
        }, TURN_TIMEOUT_MS);
        if (typeof timer.unref === "function") timer.unref();
        timers.set(game.id, timer);
    }

    function startGame({ message, player, onTimeout }) {
        const scope = resolveScope(message);
        if (!scope) {
            throw new Error("A Forca só pode ser iniciada em chats válidos.");
        }
        assertChatAvailable(scope.platform, message.chatId);
        const resolvedCentral = gameGuard.resolveCentralId(scope.platform, player.userId, player.centralId, centralStore);
        if (getActiveGameForPlayer(scope.platform, scope.scopeId, player.userId, resolvedCentral)) {
            throw new Error("Você já está em uma partida de Jogo da Forca ativa.");
        }
        gameGuard.assertNoOtherGame(scope.platform, scope.scopeId, player.userId, resolvedCentral, "forca", "Você", guardProviders);

        const bank = loadWordBank(wordsPath);
        if (!bank.length) {
            throw new Error("O banco de palavras da Forca está vazio.");
        }
        const picked = bank[crypto.randomInt(0, bank.length)];

        const id = crypto.randomBytes(4).toString("hex");
        const game = {
            id,
            platform: scope.platform,
            scopeId: scope.scopeId,
            chatId: String(message.chatId),
            threadId: message.threadId || null,
            status: "active",
            categoria: picked.categoria,
            palavra: picked.palavra,
            dica: picked.dica,
            hintRevealed: false,
            guessedLetters: [],
            wrongLetters: [],
            errors: 0,
            maxErrors: MAX_ERRORS,
            won: false,
            finishReason: null,
            rewardsApplied: false,
            reward: null,
            player: {
                platform: scope.platform,
                scopeId: scope.scopeId,
                userId: String(player.userId),
                centralId: resolvedCentral,
                username: player.username || null,
                name: player.name || String(player.userId)
            },
            createdAt: Date.now(),
            finishedAt: null
        };
        games.set(id, game);
        scheduleTimeout(game, onTimeout);
        return game;
    }

    async function guess({ gameId, userId, centralId = null, input, onTimeout }) {
        const game = games.get(gameId);
        if (!game || game.status !== "active") {
            throw new Error("Esta partida de Forca não está mais ativa.");
        }
        const resolvedCentral = gameGuard.resolveCentralId(game.platform, userId, centralId, centralStore);
        if (!samePlayer(game.player, game.platform, game.scopeId, userId, resolvedCentral)) {
            throw new Error("Essa partida pertence a outro jogador.");
        }

        const clean = normalizeText(input);
        if (!clean || !/^[A-Z\s-]+$/.test(clean)) {
            throw new Error("Digite uma letra (A-Z) ou tente a palavra inteira.");
        }

        if (clean.length === 1) {
            if (game.guessedLetters.includes(clean)) {
                throw new Error(`Você já tentou a letra ${clean}.`);
            }
            game.guessedLetters.push(clean);
            if (!game.palavra.includes(clean)) {
                game.wrongLetters.push(clean);
                game.errors += 1;
            }

            if (isWordSolved(game.palavra, game.guessedLetters)) {
                game.status = "completed";
                game.won = false;
                game.finishReason = "letters_exhausted";
                game.finishedAt = Date.now();
                clearTimer(game.id);
                await applyRewards(game);
                return { game, hit: true };
            }

            if (game.errors >= game.maxErrors) {
                game.status = "completed";
                game.won = false;
                game.finishReason = "hanged";
                game.finishedAt = Date.now();
                clearTimer(game.id);
                await applyRewards(game);
                return { game, hit: false };
            }

            scheduleTimeout(game, onTimeout);
            return { game, hit: game.palavra.includes(clean) };
        }

        if (clean === game.palavra) {
            for (const ch of game.palavra) {
                if (ch !== " " && ch !== "-" && !game.guessedLetters.includes(ch)) {
                    game.guessedLetters.push(ch);
                }
            }
            game.status = "completed";
            game.won = true;
            game.finishReason = "word_guess";
            game.finishedAt = Date.now();
            clearTimer(game.id);
            await applyRewards(game);
            return { game, hit: true };
        }

        game.errors += 1;
        if (game.errors >= game.maxErrors) {
            game.status = "completed";
            game.won = false;
            game.finishReason = "hanged";
            game.finishedAt = Date.now();
            clearTimer(game.id);
            await applyRewards(game);
            return { game, hit: false };
        }

        scheduleTimeout(game, onTimeout);
        return { game, hit: false };
    }

    function revealHint({ gameId, userId, centralId = null }) {
        const game = games.get(gameId);
        if (!game || game.status !== "active") {
            throw new Error("Esta partida de Forca não está mais ativa.");
        }
        const resolvedCentral = gameGuard.resolveCentralId(game.platform, userId, centralId, centralStore);
        if (!samePlayer(game.player, game.platform, game.scopeId, userId, resolvedCentral)) {
            throw new Error("Essa partida pertence a outro jogador.");
        }
        game.hintRevealed = true;
        return game;
    }

    async function surrender({ gameId, userId, centralId = null }) {
        const game = games.get(gameId);
        if (!game || game.status !== "active") {
            throw new Error("Nenhuma partida de Forca ativa.");
        }
        const resolvedCentral = gameGuard.resolveCentralId(game.platform, userId, centralId, centralStore);
        if (!samePlayer(game.player, game.platform, game.scopeId, userId, resolvedCentral)) {
            throw new Error("Essa partida pertence a outro jogador.");
        }
        game.status = "completed";
        game.won = false;
        game.finishReason = "surrender";
        game.finishedAt = Date.now();
        clearTimer(game.id);
        await applyRewards(game);
        return game;
    }

    function stop() {
        for (const timer of timers.values()) clearTimeout(timer);
        timers.clear();
    }

    return {
        MAX_ERRORS,
        WINNER_XP,
        LOSER_XP,
        normalizeText,
        loadWordBank,
        maskWord,
        getActiveGameForPlayer,
        startGame,
        guess,
        revealHint,
        surrender,
        getGame: id => games.get(id) || null,
        stop
    };
}

const defaultStore = createForcaStore();
module.exports = defaultStore;
module.exports.createForcaStore = createForcaStore;
