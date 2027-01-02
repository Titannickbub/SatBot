const {
    getQuotedAuthor,
    getQuotedContent,
    getQuotedRoleColor,
    getQuotedTimestamp,
    resolveQuotedProfile,
    loadQuotedAvatar
} = require("../../functions/quoteMessage");
const { renderQuoteCard } = require("../../functions/quoteCard");

module.exports = {
    name: "print",
    aliases: ["quote", "citar", "citacao", "printmsg"],
    category: "utilitarios",
    description: `🖼️ Gera uma imagem da mensagem respondida, com a aparência da plataforma.

Responda à mensagem desejada e envie:
{prefix}print
{prefix}citar`,
    usage: "{prefix}print (respondendo à mensagem)",
    examples: [
        "{prefix}print (respondendo à mensagem)",
        "{prefix}citar (respondendo à mensagem)"
    ],

    async execute(message) {
        const quoted = message.quoted;
        if (!quoted) {
            return message.reply({
                text: `❌ Responda à mensagem que deseja transformar em imagem e use \`${message.prefix || "!"}print\`.`
            });
        }
        if (quoted.isViewOnce) {
            return message.reply({
                text: "❌ Não posso gerar uma imagem de uma mensagem de visualização única."
            });
        }

        const content = getQuotedContent(quoted);
        if (!content) {
            return message.reply({
                text: "❌ A mensagem citada não tem texto nem mídia compatível para incluir na imagem."
            });
        }

        try {
            const profile = await resolveQuotedProfile(message, quoted);
            const author = getQuotedAuthor(quoted, profile);
            const avatar = await loadQuotedAvatar(profile);
            const image = await renderQuoteCard({
                platform: message.platform,
                author,
                text: content,
                timestamp: getQuotedTimestamp(quoted),
                accentColor: message.platform === "discord" ? getQuotedRoleColor(quoted) : null,
                avatar
            });
            return message.replyImg({
                image,
                fileName: "mensagem-citada.png"
            });
        } catch (error) {
            console.error("[PRINT] Falha ao gerar a imagem da mensagem citada:", error);
            return message.reply({
                text: "❌ Não foi possível gerar a imagem dessa mensagem agora."
            });
        }
    },

    _internals: {
        getRoleColor: getQuotedRoleColor,
        getTimestamp: getQuotedTimestamp
    }
};
