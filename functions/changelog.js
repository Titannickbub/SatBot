const packageInfo = require("../package.json");

const releaseNotes = Object.freeze({
    features: Object.freeze([
        "Painel web agora permite realizar as tarefas da economia.",
        "Comando perfil_text atualizado.",
        "Figurinhas com áudio pelos comandos sa, fa e ra validadas para iOS.",
        "Adicionados comandos para consultar tarefas.",
        "Adicionados comandos e tutoriais para o modo RPG.",
        "Migração parcial do bot para zapo.js para corrigir congelamentos.",
        "Painel de usuário acessível mesmo quando uma plataforma está desconectada.",
        "Logs agora identificam o tipo de mídia enviada.",
        "Painel administrativo recebeu uma nova estética.",
        "Adicionado um painel parcial de SU com algumas das opções mais complexas.",
        "Criado o RPG Maker; por padrão, nenhum personagem é carregado para manter o bot mais leve."
    ]),
    fixes: Object.freeze([
        "Corrigido e validado o fluxo de união de Contas Centrais, preservando o acesso e os dados da conta após vincular plataformas.",
        "Removida a busca de sinais de recruta.",
        "Corrigidas outras falhas no antiraid para evitar banimentos desnecessários.",
        "Corrigidos vários editores de áudio e vídeo para que não entreguem mais vídeos sem áudio."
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
