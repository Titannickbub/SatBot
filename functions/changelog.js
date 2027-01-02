const packageInfo = require("../package.json");

const releaseNotes = Object.freeze({
    features: Object.freeze([
        "Adicionado o comando !gtts para transformar texto em áudio e consultar os idiomas disponíveis, com envio em formato de mensagem de voz quando a plataforma oferece suporte.",
        "Adicionadas respostas em áudio configuráveis por grupo para !autoia e !autorepo, removendo emojis e símbolos e preservando a pontuação antes da síntese."
    ]),
    fixes: Object.freeze([]),
    platformSummaries: Object.freeze({})
});

function getCurrentChangelog() {
    return {
        version: String(packageInfo.version || "desconhecida"),
        features: [...releaseNotes.features],
        fixes: [...releaseNotes.fixes],
        platformSummaries: { ...releaseNotes.platformSummaries }
    };
}

module.exports = { getCurrentChangelog };
