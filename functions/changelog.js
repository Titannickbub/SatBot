const packageInfo = require("../package.json");

const releaseNotes = Object.freeze({
    features: Object.freeze([
        "Os status de atividade, XP e economia agora mostram a data de criação do contador e o último reset.",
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
        "Criado o RPG Maker; por padrão, nenhum personagem é carregado para manter o bot mais leve.",
        "Figurinhas podem usar autor e descrição personalizados por usuário, e grupos podem definir uma descrição local.",
        "VIP local pode seguir o VIP Global, com opção de exigir VIP para usar a tag personalizada nas figurinhas.",
        "VIP Global pode ser adquirido pelo painel web com planos temporários ou permanentes, por Mercado Pago ou Pix manual; Super Usuários também podem gerenciar o VIP pelo painel e comando."
    ]),
    fixes: Object.freeze([
        "Corrigido e validado o fluxo de união de Contas Centrais, preservando VIP, compras e pedidos pendentes após vincular plataformas.",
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
