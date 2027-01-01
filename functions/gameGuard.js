const centralAccounts = require("./centralAccounts");

function resolveCentralId(platform, userId, explicitCentralId = null, centralStore = centralAccounts) {
    if (explicitCentralId) return String(explicitCentralId);
    try {
        return centralStore.findByPlatform?.(platform, String(userId))?.id || null;
    } catch {
        return null;
    }
}

function isPlayerInRpg(platform, scopeId, userId, centralId = null, rpgBattleProvider = () => global.rpgBattle || null) {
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

function getOtherActiveGame(platform, scopeId, userId, centralId = null, exclude = null, providers = {}) {
    if (exclude !== "rpg" && isPlayerInRpg(platform, scopeId, userId, centralId, providers.rpgBattleProvider)) {
        return "uma batalha RPG";
    }
    if (exclude !== "velha") {
        const velha = providers.velhaStore || require("./velha");
        if (velha.getActiveMatchForPlayer(platform, scopeId, userId, centralId) ||
            velha.getPendingChallengeForPlayer(platform, scopeId, userId, centralId)) {
            return "um Jogo da Velha";
        }
    }
    if (exclude !== "forca") {
        const forca = providers.forcaStore || require("./forca");
        if (forca.getActiveGameForPlayer(platform, scopeId, userId, centralId)) {
            return "um Jogo da Forca";
        }
    }
    if (exclude !== "roda_roda") {
        const roda = providers.rodaStore || require("./rodaRoda");
        if (roda.getActiveGameForPlayer(platform, scopeId, userId, centralId) ||
            roda.getPendingChallengeForPlayer(platform, scopeId, userId, centralId)) {
            return "um Roda a Roda";
        }
    }
    return null;
}

function assertNoOtherGame(platform, scopeId, userId, centralId = null, exclude = null, label = "Você", providers = {}) {
    const active = getOtherActiveGame(platform, scopeId, userId, centralId, exclude, providers);
    if (active) {
        throw new Error(`${label} já está em ${active}. Termine a partida atual antes de iniciar outro jogo.`);
    }
}

module.exports = {
    resolveCentralId,
    isPlayerInRpg,
    getOtherActiveGame,
    assertNoOtherGame
};
