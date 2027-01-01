const fs = require("fs");
const path = require("path");
const economy = require("./economy");

const GAME_KEYS = ["rpg", "velha", "forca", "roda_roda"];
const DEFAULT_DIR = path.join(__dirname, "..", "settings", "game-stats");

function createEmptyGameRecord(gameKey) {
    const base = {
        matches: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        streak: 0,
        bestStreak: 0,
        satcoinsEarned: 0,
        xpEarned: 0
    };
    if (gameKey === "velha") {
        base.pvpWins = 0;
        base.botWins = { facil: 0, medio: 0, dificil: 0 };
    } else if (gameKey === "forca") {
        base.winsNoHint = 0;
        base.winsWithHint = 0;
    } else if (gameKey === "roda_roda") {
        base.bestPoints = 0;
        base.solvedAllCount = 0;
    } else if (gameKey === "rpg") {
        base.surrenders = 0;
    }
    return base;
}

function createStatsStore(baseDir = DEFAULT_DIR) {
    const cache = new Map();

    function resolveScopeKey(platform, scopeId) {
        if (!platform || !scopeId) return null;
        return `${String(platform)}_${String(scopeId)}`.replace(/[\\/:*?"<>|]/g, "_");
    }

    function resolveScopeFromMessage(message) {
        const scope = economy.getScope(message);
        if (scope) return { platform: scope.platform, scopeId: String(scope.id) };
        if (message?.platform && message?.chatId) {
            return { platform: String(message.platform), scopeId: String(message.chatId) };
        }
        return null;
    }

    function loadScope(scopeKey) {
        if (cache.has(scopeKey)) return cache.get(scopeKey);
        const file = path.join(baseDir, `${scopeKey}.json`);
        let data = { players: {} };
        if (fs.existsSync(file)) {
            try {
                const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
                if (parsed && typeof parsed === "object" && parsed.players && typeof parsed.players === "object") {
                    data = parsed;
                }
            } catch {
                data = { players: {} };
            }
        }
        cache.set(scopeKey, data);
        return data;
    }

    function saveScope(scopeKey, data) {
        fs.mkdirSync(baseDir, { recursive: true });
        const file = path.join(baseDir, `${scopeKey}.json`);
        fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf8");
    }

    function ensurePlayer(data, userId, name = null) {
        const id = String(userId);
        if (!data.players[id]) {
            data.players[id] = {
                userId: id,
                name: name || id,
                games: {}
            };
        } else if (name && (!data.players[id].name || data.players[id].name === id)) {
            data.players[id].name = name;
        }
        for (const key of GAME_KEYS) {
            if (!data.players[id].games[key]) {
                data.players[id].games[key] = createEmptyGameRecord(key);
            }
        }
        return data.players[id];
    }

    function recordResult({
        platform,
        scopeId,
        userId,
        name = null,
        gameKey,
        outcome, // "win" | "loss" | "draw"
        satcoins = 0,
        xp = 0,
        extra = {}
    }) {
        if (!GAME_KEYS.includes(gameKey)) return null;
        const scopeKey = resolveScopeKey(platform, scopeId);
        if (!scopeKey || !userId) return null;

        const data = loadScope(scopeKey);
        const player = ensurePlayer(data, userId, name);
        const stats = player.games[gameKey];

        stats.matches += 1;
        if (outcome === "win") {
            stats.wins += 1;
            stats.streak += 1;
            if (stats.streak > stats.bestStreak) stats.bestStreak = stats.streak;
        } else if (outcome === "draw") {
            stats.draws += 1;
            stats.streak = 0;
        } else {
            stats.losses += 1;
            stats.streak = 0;
        }

        stats.satcoinsEarned += Math.max(0, Number(satcoins) || 0);
        stats.xpEarned += Math.max(0, Number(xp) || 0);

        if (gameKey === "velha" && outcome === "win") {
            if (extra.mode === "bot" && extra.difficulty && stats.botWins?.[extra.difficulty] !== undefined) {
                stats.botWins[extra.difficulty] += 1;
            } else if (extra.mode === "pvp") {
                stats.pvpWins = (stats.pvpWins || 0) + 1;
            }
        } else if (gameKey === "forca" && outcome === "win") {
            if (extra.hintRevealed) {
                stats.winsWithHint = (stats.winsWithHint || 0) + 1;
            } else {
                stats.winsNoHint = (stats.winsNoHint || 0) + 1;
            }
        } else if (gameKey === "roda_roda") {
            const pts = Number(extra.points) || 0;
            if (pts > (stats.bestPoints || 0)) stats.bestPoints = pts;
            if (extra.solvedAll) stats.solvedAllCount = (stats.solvedAllCount || 0) + 1;
        } else if (gameKey === "rpg" && extra.surrender) {
            stats.surrenders = (stats.surrenders || 0) + 1;
        }

        saveScope(scopeKey, data);
        return stats;
    }

    function getPlayerStats(message, targetUserId = null) {
        const scope = resolveScopeFromMessage(message);
        if (!scope) return null;
        const scopeKey = resolveScopeKey(scope.platform, scope.scopeId);
        const data = loadScope(scopeKey);
        const id = String(targetUserId || message.userId);
        const existing = data.players[id];
        if (!existing) {
            const emptyGames = {};
            for (const key of GAME_KEYS) emptyGames[key] = createEmptyGameRecord(key);
            return { userId: id, name: id, games: emptyGames };
        }
        return ensurePlayer(data, id);
    }

    function getLeaderboard(message, gameKey, limit = 5) {
        if (!GAME_KEYS.includes(gameKey)) return [];
        const scope = resolveScopeFromMessage(message);
        if (!scope) return [];
        const scopeKey = resolveScopeKey(scope.platform, scope.scopeId);
        const data = loadScope(scopeKey);
        return Object.values(data.players)
            .map(p => ({
                userId: p.userId,
                name: p.name || p.userId,
                ...(p.games?.[gameKey] || createEmptyGameRecord(gameKey))
            }))
            .filter(entry => entry.matches > 0)
            .sort((a, b) => b.wins - a.wins || b.bestStreak - a.bestStreak || a.losses - b.losses)
            .slice(0, limit);
    }

    return {
        GAME_KEYS,
        recordResult,
        getPlayerStats,
        getLeaderboard,
        _clearCache: () => cache.clear()
    };
}

const defaultStore = createStatsStore();
module.exports = defaultStore;
module.exports.createStatsStore = createStatsStore;
module.exports.GAME_KEYS = GAME_KEYS;
