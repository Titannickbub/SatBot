const packageInfo = require("../package.json");

const releaseNotes = Object.freeze({
    features: Object.freeze([]),
    fixes: Object.freeze([
        "Reformulado o painel de batalha: equipes em lados opostos, personagem e turno destacados, golpes abaixo da arena e modais estilizados para turnos, resultados e confirmações.",
        "Corrigido o turno sem recursos: se o personagem escalado não puder usar golpes, outro aliado apto age; a equipe fica sem ações apenas quando nenhum personagem consegue executar um golpe."
    ]),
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
