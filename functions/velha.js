const crypto = require("crypto");
const economy = require("./economy");
const xp = require("./xp");
const centralAccounts = require("./centralAccounts");

const CHALLENGE_TIMEOUT_MS = 60 * 1000;
const TURN_TIMEOUT_MS = 90 * 1000;
const WINNER_XP = 10;
const DRAW_XP = 5;
const LOSER_XP = 1;

const WIN_LINES = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6]
];

const DIFFICULTIES = {
    facil: { key: "facil", label: "Fácil" },
    medio: { key: "medio", label: "Médio" },
    dificil: { key: "dificil", label: "Difícil" }
};

function normalizeDifficulty(raw) {
    const token = String(raw || "")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
    if (!token) return null;
    if (["facil", "easy", "f", "1"].includes(token)) return "facil";
    if (["medio", "normal", "medium", "m", "2"].includes(token)) return "medio";
    if (["dificil", "hard", "impossivel", "d", "3"].includes(token)) return "dificil";
    return undefined;
}

function pickRandomDifficulty() {
    const keys = Object.keys(DIFFICULTIES);
    return keys[crypto.randomInt(0, keys.length)];
}

function checkBoardState(board) {
    for (const line of WIN_LINES) {
        const [a, b, c] = line;
        if (board[a] && board[a] === board[b] && board[a] === board[c]) {
            return { winner: board[a], line };
        }
    }
    if (board.every(cell => cell !== null)) {
        return { draw: true };
    }
    return null;
}

function availableMoves(board) {
    const moves = [];
    for (let i = 0; i < board.length; i += 1) {
        if (board[i] === null) moves.push(i);
    }
    return moves;
}

function findImmediateWinningMove(board, symbol) {
    for (const idx of availableMoves(board)) {
        board[idx] = symbol;
        const result = checkBoardState(board);
        board[idx] = null;
        if (result?.winner === symbol) return idx;
    }
    return -1;
}

function minimax(board, isMaximizing, aiSymbol, humanSymbol, depth) {
    const state = checkBoardState(board);
    if (state?.winner === aiSymbol) return 10 - depth;
    if (state?.winner === humanSymbol) return depth - 10;
    if (state?.draw) return 0;

    const moves = availableMoves(board);
    if (isMaximizing) {
        let best = -Infinity;
        for (const idx of moves) {
            board[idx] = aiSymbol;
            const score = minimax(board, false, aiSymbol, humanSymbol, depth + 1);
            board[idx] = null;
            if (score > best) best = score;
        }
        return best;
    }

    let best = Infinity;
    for (const idx of moves) {
        board[idx] = humanSymbol;
        const score = minimax(board, true, aiSymbol, humanSymbol, depth + 1);
        board[idx] = null;
        if (score < best) best = score;
    }
    return best;
}

function chooseBotMove(board, difficulty, aiSymbol = "O", humanSymbol = "X") {
    const moves = availableMoves(board);
    if (!moves.length) return -1;

    if (difficulty === "facil") {
        return moves[crypto.randomInt(0, moves.length)];
    }

    const winMove = findImmediateWinningMove(board, aiSymbol);
    if (winMove !== -1) return winMove;

    if (difficulty === "medio") {
        const blockMove = findImmediateWinningMove(board, humanSymbol);
        if (blockMove !== -1 && crypto.randomInt(0, 100) < 75) {
            return blockMove;
        }
        return moves[crypto.randomInt(0, moves.length)];
    }

    let bestScore = -Infinity;
    let bestMoves = [];
    for (const idx of moves) {
        board[idx] = aiSymbol;
        const score = minimax(board, false, aiSymbol, humanSymbol, 0);
        board[idx] = null;
        if (score > bestScore) {
            bestScore = score;
            bestMoves = [idx];
        } else if (score === bestScore) {
            bestMoves.push(idx);
        }
    }
    return bestMoves[crypto.randomInt(0, bestMoves.length)];
}

function createVelhaStore({
    economyStore = economy,
    xpStore = xp,
    centralStore = centralAccounts,
    rpgBattleProvider = () => global.rpgBattle || null,
    statsStore = require("./gameStats")
} = {}) {
    const matches = new Map();
    const challenges = new Map();
    const timers = new Map();

    function clearTimer(id) {
        const timer = timers.get(id);
        if (timer) {
            clearTimeout(timer);
            timers.delete(id);
        }
    }

    function resolveScope(message) {
        const scope = economyStore.getScope(message);
        if (scope) {
            return { platform: scope.platform, scopeId: String(scope.id) };
        }
        if (message?.platform && message?.chatId) {
            return { platform: String(message.platform), scopeId: String(message.chatId) };
        }
        return null;
    }

    function resolveCentralId(platform, userId, explicitCentralId = null) {
        if (explicitCentralId) return String(explicitCentralId);
        try {
            return centralStore.findByPlatform?.(platform, String(userId))?.id || null;
        } catch {
            return null;
        }
    }

    function samePlayer(player, platform, scopeId, userId, centralId) {
        if (!player || player.isBot) return false;
        if (player.platform !== platform || player.scopeId !== scopeId) return false;
        if (String(player.userId) === String(userId)) return true;
        if (centralId && player.centralId && String(player.centralId) === String(centralId)) return true;
        return false;
    }

    function getActiveMatchForPlayer(platform, scopeId, userId, centralId = null) {
        const resolvedCentralId = resolveCentralId(platform, userId, centralId);
        for (const match of matches.values()) {
            if (match.status !== "active") continue;
            if (match.players.some(p => samePlayer(p, platform, scopeId, userId, resolvedCentralId))) {
                return match;
            }
        }
        return null;
    }

    function getPendingChallengeForPlayer(platform, scopeId, userId, centralId = null) {
        const resolvedCentralId = resolveCentralId(platform, userId, centralId);
        for (const challenge of challenges.values()) {
            if (
                samePlayer(challenge.challenger, platform, scopeId, userId, resolvedCentralId) ||
                samePlayer(challenge.opponent, platform, scopeId, userId, resolvedCentralId)
            ) {
                return challenge;
            }
        }
        return null;
    }

    function assertChatAvailable(platform, chatId) {
        if (platform !== "whatsapp") return;
        const hasActiveMatch = [...matches.values()].some(match =>
            match.status === "active" &&
            match.platform === platform &&
            match.chatId === String(chatId)
        );
        const hasPendingChallenge = [...challenges.values()].some(challenge =>
            challenge.platform === platform &&
            challenge.chatId === String(chatId)
        );
        if (hasActiveMatch || hasPendingChallenge) {
            throw new Error("Já existe uma partida ou desafio de Jogo da Velha neste chat.");
        }
    }

    function isPlayerInRpg(platform, scopeId, userId, centralId = null) {
        const rpgBattle = typeof rpgBattleProvider === "function" ? rpgBattleProvider() : rpgBattleProvider;
        const battles = rpgBattle?.data?.battles;
        if (!Array.isArray(battles)) return false;
        const resolvedCentralId = resolveCentralId(platform, userId, centralId);
        return battles.some(battle =>
            battle.status === "active" &&
            battle.platform === platform &&
            String(battle.scopeId) === String(scopeId) &&
            Array.isArray(battle.players) &&
            battle.players.some(player =>
                String(player.platformId || player.userId || "") === String(userId) ||
                (resolvedCentralId && String(player.centralId || "") === String(resolvedCentralId))
            )
        );
    }

    function assertPlayerAvailable(platform, scopeId, userId, centralId = null, label = "Você") {
        if (isPlayerInRpg(platform, scopeId, userId, centralId)) {
            throw new Error(`${label} já está em uma batalha RPG ativa. Termine a partida atual antes de iniciar o Jogo da Velha.`);
        }
        if (getActiveMatchForPlayer(platform, scopeId, userId, centralId)) {
            throw new Error(`${label} já está em uma partida de Jogo da Velha ativa.`);
        }
        const pending = getPendingChallengeForPlayer(platform, scopeId, userId, centralId);
        if (pending) {
            throw new Error(`${label} já tem um desafio de Jogo da Velha pendente.`);
        }
        const gameGuard = require("./gameGuard");
        gameGuard.assertNoOtherGame(platform, scopeId, userId, centralId, "velha", label, { rpgBattleProvider });
    }

    function makeRewardMessage(match, player) {
        return {
            platform: match.platform,
            chatId: match.chatId,
            threadId: match.threadId || null,
            userId: player.userId,
            username: player.username || null,
            displayName: player.name,
            centralAccountId: player.centralId || null,
            guildId: match.platform === "discord" ? match.scopeId : null,
            raw: match.platform === "discord" ? { guildId: match.scopeId } : {},
            functions: { centralAccounts: centralStore }
        };
    }

    async function applyRewards(match) {
        if (match.rewardsApplied || match.status !== "completed") return;
        match.rewardsApplied = true;

        const firstHuman = match.players.find(p => !p.isBot);
        if (!firstHuman) return;

        const sampleMsg = makeRewardMessage(match, firstHuman);
        const canEconomy = Boolean(economyStore.getScope(sampleMsg) && economyStore.isEnabled?.(sampleMsg));
        const canXp = Boolean(economyStore.getScope(sampleMsg) && xpStore.load?.(sampleMsg)?.enabled === true);

        const baseSatcoins = canEconomy
            ? crypto.randomInt(economyStore.VELHA_REWARD_MIN, economyStore.VELHA_REWARD_MAX + 1)
            : 0;

        match.rewards = [null, null];

        for (let side = 0; side < match.players.length; side += 1) {
            const player = match.players[side];
            if (player.isBot) continue;

            const rewardMsg = makeRewardMessage(match, player);
            let xpAmount = 0;
            let satcoinsAmount = 0;

            if (match.isDraw) {
                xpAmount = DRAW_XP;
                satcoinsAmount = Math.floor(baseSatcoins / 2);
            } else if (side === match.winnerSide) {
                xpAmount = WINNER_XP;
                satcoinsAmount = baseSatcoins;
            } else {
                xpAmount = LOSER_XP;
                satcoinsAmount = 0;
            }

            let xpResult = null;
            if (canXp && xpAmount > 0 && typeof xpStore.addRewardXp === "function") {
                try {
                    xpResult = await xpStore.addRewardXp(
                        rewardMsg,
                        xpAmount,
                        `velha:${match.id}:${side}`
                    );
                } catch (err) {
                    console.error("[velha] Falha ao aplicar XP:", err);
                }
            }

            let satcoinResult = null;
            if (canEconomy && typeof economyStore.claimVelhaReward === "function") {
                try {
                    satcoinResult = await economyStore.claimVelhaReward(
                        rewardMsg,
                        `velha:${match.id}:${side}`,
                        satcoinsAmount
                    );
                } catch (err) {
                    console.error("[velha] Falha ao aplicar SatCoins:", err);
                }
            }

            match.rewards[side] = {
                xp: xpResult ? xpResult.amount : 0,
                levelUp: xpResult?.levelUps > 0 ? xpResult.level : null,
                satcoins: satcoinResult?.awarded ? satcoinResult.amount : 0,
                remuneratedRemaining: satcoinResult ? satcoinResult.remaining : null,
                quotaExhausted: Boolean(satcoinResult && !satcoinResult.awarded && satcoinResult.remaining === 0)
            };

            if (statsStore && typeof statsStore.recordResult === "function") {
                try {
                    const outcome = match.isDraw ? "draw" : side === match.winnerSide ? "win" : "loss";
                    statsStore.recordResult({
                        platform: match.platform,
                        scopeId: match.scopeId,
                        userId: player.userId,
                        name: player.name,
                        gameKey: "velha",
                        outcome,
                        satcoins: match.rewards[side].satcoins,
                        xp: match.rewards[side].xp,
                        extra: { mode: match.mode, difficulty: match.difficulty }
                    });
                } catch (err) {
                    console.error("[velha] Falha ao registrar estatísticas:", err);
                }
            }
        }
    }

    function scheduleTurnTimeout(match, onTimeout) {
        clearTimer(match.id);
        const timer = setTimeout(async () => {
            timers.delete(match.id);
            if (match.status !== "active") return;
            await finishByTimeout(match);
            if (typeof onTimeout === "function") {
                await onTimeout(match).catch(() => {});
            }
        }, TURN_TIMEOUT_MS);
        if (typeof timer.unref === "function") timer.unref();
        timers.set(match.id, timer);
    }

    async function finishByTimeout(match) {
        if (match.status !== "active") return match;
        match.status = "completed";
        match.winnerSide = match.turnSide === 0 ? 1 : 0;
        match.isDraw = false;
        match.winLine = null;
        match.finishReason = "timeout";
        match.finishedAt = Date.now();
        clearTimer(match.id);
        await applyRewards(match);
        return match;
    }

    function createChallenge({ message, challenger, opponent, onExpire }) {
        const scope = resolveScope(message);
        if (!scope) {
            throw new Error("O Jogo da Velha só pode ser iniciado em chats válidos.");
        }
        if (String(challenger.userId) === String(opponent.userId)) {
            throw new Error("Você não pode desafiar a si mesmo.");
        }
        assertChatAvailable(scope.platform, message.chatId);

        const cCentral = resolveCentralId(scope.platform, challenger.userId, challenger.centralId);
        const oCentral = resolveCentralId(scope.platform, opponent.userId, opponent.centralId);

        assertPlayerAvailable(scope.platform, scope.scopeId, challenger.userId, cCentral, "Você");
        assertPlayerAvailable(scope.platform, scope.scopeId, opponent.userId, oCentral, opponent.name || "Esse jogador");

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
        if (!challenge) {
            throw new Error("Esse desafio não existe mais ou já expirou.");
        }
        if (Date.now() > challenge.expiresAt) {
            clearTimer(`challenge:${challengeId}`);
            challenges.delete(challengeId);
            throw new Error("Esse desafio expirou por falta de resposta.");
        }

        const resolvedCentral = resolveCentralId(challenge.platform, userId, centralId);
        if (!samePlayer(challenge.opponent, challenge.platform, challenge.scopeId, userId, resolvedCentral)) {
            throw new Error("Somente o jogador desafiado pode aceitar este convite.");
        }

        clearTimer(`challenge:${challengeId}`);
        challenges.delete(challengeId);

        assertPlayerAvailable(
            challenge.platform,
            challenge.scopeId,
            challenge.challenger.userId,
            challenge.challenger.centralId,
            challenge.challenger.name
        );
        assertPlayerAvailable(
            challenge.platform,
            challenge.scopeId,
            challenge.opponent.userId,
            challenge.opponent.centralId,
            challenge.opponent.name
        );

        const matchId = crypto.randomBytes(4).toString("hex");
        const match = {
            id: matchId,
            mode: "pvp",
            difficulty: null,
            platform: challenge.platform,
            scopeId: challenge.scopeId,
            chatId: challenge.chatId,
            threadId: challenge.threadId,
            status: "active",
            board: Array(9).fill(null),
            players: [
                { ...challenge.challenger, symbol: "X", isBot: false },
                { ...challenge.opponent, symbol: "O", isBot: false }
            ],
            turnSide: 0,
            winnerSide: null,
            isDraw: false,
            winLine: null,
            finishReason: null,
            rewardsApplied: false,
            rewards: [null, null],
            createdAt: Date.now(),
            finishedAt: null
        };
        matches.set(matchId, match);
        scheduleTurnTimeout(match, onTimeout);
        return match;
    }

    function declineChallenge({ challengeId, userId, centralId = null }) {
        const challenge = challenges.get(challengeId);
        if (!challenge) {
            throw new Error("Esse desafio não existe mais ou já expirou.");
        }
        const resolvedCentral = resolveCentralId(challenge.platform, userId, centralId);
        const isOpponent = samePlayer(challenge.opponent, challenge.platform, challenge.scopeId, userId, resolvedCentral);
        const isChallenger = samePlayer(challenge.challenger, challenge.platform, challenge.scopeId, userId, resolvedCentral);
        if (!isOpponent && !isChallenger) {
            throw new Error("Somente os participantes podem cancelar ou recusar este desafio.");
        }
        clearTimer(`challenge:${challengeId}`);
        challenges.delete(challengeId);
        return { challenge, cancelledByChallenger: isChallenger && !isOpponent };
    }

    function startBotMatch({ message, player, difficulty = null, onTimeout }) {
        const scope = resolveScope(message);
        if (!scope) {
            throw new Error("O Jogo da Velha só pode ser iniciado em chats válidos.");
        }
        assertChatAvailable(scope.platform, message.chatId);
        const resolvedCentral = resolveCentralId(scope.platform, player.userId, player.centralId);
        assertPlayerAvailable(scope.platform, scope.scopeId, player.userId, resolvedCentral, "Você");

        const diffKey = difficulty || pickRandomDifficulty();
        const matchId = crypto.randomBytes(4).toString("hex");
        const match = {
            id: matchId,
            mode: "bot",
            difficulty: diffKey,
            platform: scope.platform,
            scopeId: scope.scopeId,
            chatId: String(message.chatId),
            threadId: message.threadId || null,
            status: "active",
            board: Array(9).fill(null),
            players: [
                {
                    platform: scope.platform,
                    scopeId: scope.scopeId,
                    userId: String(player.userId),
                    centralId: resolvedCentral,
                    username: player.username || null,
                    name: player.name || String(player.userId),
                    symbol: "X",
                    isBot: false
                },
                {
                    platform: scope.platform,
                    scopeId: scope.scopeId,
                    userId: "satbot",
                    centralId: null,
                    username: "satbot",
                    name: `SatBot (${DIFFICULTIES[diffKey].label})`,
                    symbol: "O",
                    isBot: true
                }
            ],
            turnSide: 0,
            winnerSide: null,
            isDraw: false,
            winLine: null,
            finishReason: null,
            rewardsApplied: false,
            rewards: [null, null],
            createdAt: Date.now(),
            finishedAt: null
        };
        matches.set(matchId, match);
        scheduleTurnTimeout(match, onTimeout);
        return match;
    }

    async function makeMove({ matchId, userId, centralId = null, position, onTimeout }) {
        const match = matches.get(matchId);
        if (!match || match.status !== "active") {
            throw new Error("Esta partida não está mais ativa.");
        }

        const currentPlayer = match.players[match.turnSide];
        const resolvedCentral = resolveCentralId(match.platform, userId, centralId);
        const isParticipant = match.players.some(p =>
            samePlayer(p, match.platform, match.scopeId, userId, resolvedCentral)
        );
        if (!isParticipant) {
            throw new Error("Você não está participando desta partida.");
        }
        if (!samePlayer(currentPlayer, match.platform, match.scopeId, userId, resolvedCentral)) {
            throw new Error("Ainda não é a sua vez!");
        }

        const idx = Number(position);
        if (!Number.isInteger(idx) || idx < 0 || idx > 8) {
            throw new Error("Posição inválida. Escolha um número de 1 a 9.");
        }
        if (match.board[idx] !== null) {
            throw new Error("Essa casa já está ocupada! Escolha outra.");
        }

        match.board[idx] = currentPlayer.symbol;

        let boardResult = checkBoardState(match.board);
        if (boardResult) {
            match.status = "completed";
            match.isDraw = Boolean(boardResult.draw);
            match.winnerSide = boardResult.winner ? match.turnSide : null;
            match.winLine = boardResult.line || null;
            match.finishReason = boardResult.draw ? "draw" : "win";
            match.finishedAt = Date.now();
            clearTimer(match.id);
            await applyRewards(match);
            return match;
        }

        match.turnSide = match.turnSide === 0 ? 1 : 0;

        if (match.mode === "bot" && match.players[match.turnSide].isBot) {
            const botMove = chooseBotMove(match.board, match.difficulty, "O", "X");
            if (botMove !== -1) {
                match.board[botMove] = "O";
            }
            boardResult = checkBoardState(match.board);
            if (boardResult) {
                match.status = "completed";
                match.isDraw = Boolean(boardResult.draw);
                match.winnerSide = boardResult.winner ? 1 : null;
                match.winLine = boardResult.line || null;
                match.finishReason = boardResult.draw ? "draw" : "win";
                match.finishedAt = Date.now();
                clearTimer(match.id);
                await applyRewards(match);
                return match;
            }
            match.turnSide = 0;
        }

        scheduleTurnTimeout(match, onTimeout);
        return match;
    }

    async function surrender({ matchId, userId, centralId = null }) {
        const match = matches.get(matchId);
        if (!match || match.status !== "active") {
            throw new Error("Nenhuma partida ativa encontrada.");
        }
        const resolvedCentral = resolveCentralId(match.platform, userId, centralId);
        const side = match.players.findIndex(p =>
            samePlayer(p, match.platform, match.scopeId, userId, resolvedCentral)
        );
        if (side === -1) {
            throw new Error("Você não está participando desta partida.");
        }

        match.status = "completed";
        match.winnerSide = side === 0 ? 1 : 0;
        match.isDraw = false;
        match.winLine = null;
        match.finishReason = "surrender";
        match.finishedAt = Date.now();
        clearTimer(match.id);
        await applyRewards(match);
        return match;
    }

    function stop() {
        for (const timer of timers.values()) clearTimeout(timer);
        timers.clear();
    }

    return {
        DIFFICULTIES,
        WINNER_XP,
        DRAW_XP,
        LOSER_XP,
        normalizeDifficulty,
        checkBoardState,
        chooseBotMove,
        getActiveMatchForPlayer,
        getPendingChallengeForPlayer,
        isPlayerInRpg,
        createChallenge,
        acceptChallenge,
        declineChallenge,
        startBotMatch,
        makeMove,
        surrender,
        getMatch: id => matches.get(id) || null,
        getChallenge: id => challenges.get(id) || null,
        stop
    };
}

const defaultStore = createVelhaStore();
module.exports = defaultStore;
module.exports.createVelhaStore = createVelhaStore;
