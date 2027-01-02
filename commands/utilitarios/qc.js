const {
    getQuotedAuthor,
    getQuotedContent,
    getQuotedTimestamp,
    resolveQuotedProfile,
    loadQuotedAvatar
} = require("../../functions/quoteMessage");
const { renderQuoteCard } = require("../../functions/quoteCard");
const { createStickerBuffer, formatStickerPlaceholders } = require("../../functions/stickerHelper");
const { resolveStickerConfig } = require("../../functions/stickerConfigResolver");

function getTextArgument(message) {
    if (typeof message.getArgText === "function") {
        return message.getArgText(1).trim();
    }
    return (message.args || []).slice(1).join(" ").trim();
}

module.exports = {
    name: "qc",
    category: "utilitarios",
    platformSupport: { whatsapp: "full", telegram: "none", discord: "none" },
    description: `🟩 Cria uma figurinha quadrada a partir da mensagem respondida ou de um texto.

Responda à mensagem desejada e envie:
{prefix}qc

Ou crie uma mensagem sua com:
{prefix}qc texto <mensagem>`,
    usage: "{prefix}qc (respondendo à mensagem) | {prefix}qc texto <mensagem>",
    examples: [
        "{prefix}qc (respondendo à mensagem)",
        "{prefix}qc texto Olá, pessoal!"
    ],
    async execute(message) {
        if (message.platform !== "whatsapp") {
            return message.reply({ text: "❌ O comando qc está disponível somente no WhatsApp." });
        }

        const args = Array.isArray(message.args) ? message.args : [];
        const textMode = String(args[0] || "").toLowerCase().replace(/:$/, "") === "texto";
        const ownText = textMode ? getTextArgument(message) : "";
        if (textMode && !ownText) {
            return message.reply({
                text: `❌ Informe o texto para criar a figurinha. Exemplo: \`${message.prefix || "!"}qc texto Olá, pessoal!\``
            });
        }

        const quoted = textMode
            ? {
                userId: message.userId,
                displayName: message.displayName || message.username,
                raw: message.raw,
                createdAt: message.createdAt,
                text: ownText
            }
            : message.quoted;
        if (!quoted) {
            return message.reply({
                text: `❌ Responda à mensagem desejada e use \`${message.prefix || "!"}qc\`, ou crie uma sua com \`${message.prefix || "!"}qc texto <mensagem>\`.`
            });
        }
        if (quoted.isViewOnce) {
            return message.reply({
                text: "❌ Não posso criar uma figurinha de uma mensagem de visualização única."
            });
        }

        const content = getQuotedContent(quoted);
        if (!content) {
            return message.reply({
                text: "❌ A mensagem citada não tem texto nem mídia compatível para incluir na figurinha."
            });
        }

        try {
            if (typeof message.react === "function") await message.react("⏳").catch(() => {});
            const config = message.functions?.config || require("../../functions/config");
            const defaultName = config.getBotName?.() || "Sat Bot";
            const baseConfig = typeof config.getStickerConfig === "function"
                ? config.getStickerConfig()
                : {
                    packName: defaultName,
                    authorName: defaultName,
                    description: "venha pro SatBot\nhttps://titannickbub.neocities.org/"
                };
            const stickerConfig = resolveStickerConfig(message, baseConfig);
            const packName = formatStickerPlaceholders(stickerConfig.packName, message, defaultName);
            const authorName = formatStickerPlaceholders(stickerConfig.authorName, message, defaultName);
            const description = formatStickerPlaceholders(stickerConfig.description, message, defaultName);
            const profile = await resolveQuotedProfile(message, quoted);
            const image = await renderQuoteCard({
                platform: "whatsapp",
                square: true,
                author: getQuotedAuthor(quoted, profile),
                text: content,
                timestamp: getQuotedTimestamp(quoted),
                avatar: await loadQuotedAvatar(profile)
            });
            const sticker = await createStickerBuffer(image, {
                mimeType: "image/png",
                type: "image",
                platform: "whatsapp",
                mode: "contain",
                addMetadata: true,
                packName,
                authorName,
                description,
                message
            });

            await message.replySticker(sticker);
            if (typeof message.react === "function") await message.react("✅").catch(() => {});
        } catch (error) {
            console.error("[QC] Falha ao gerar a figurinha da mensagem citada:", error);
            if (typeof message.react === "function") await message.react("❌").catch(() => {});
            return message.reply({
                text: error.code === "STICKER_SIZE_LIMIT"
                    ? "❌ A figurinha ficou grande demais para o WhatsApp."
                    : "❌ Não foi possível criar a figurinha dessa mensagem agora."
            });
        }
    }
};
