const { createAttpPng } = require("../../functions/attp");
const { createStickerBuffer, formatStickerPlaceholders } = require("../../functions/stickerHelper");
const { resolveStickerConfig } = require("../../functions/stickerConfigResolver");

function getInputText(message) {
    if (typeof message.getArgText === "function") {
        return message.getArgText(0).trim();
    }
    return (message.args || []).join(" ").trim();
}

module.exports = {
    name: "attp2",
    category: "utilitarios",
    platformSupport: { whatsapp: "full", telegram: "none", discord: "none" },
    description: `🌈 Cria uma figurinha estática com fundo transparente e texto em gradiente RGB.

Uso:
{prefix}attp2 <texto>`,
    usage: "{prefix}attp2 <texto>",
    examples: ["{prefix}attp2 Olá, pessoal!"],

    async execute(message) {
        if (message.platform !== "whatsapp") {
            return message.reply({ text: "❌ O comando attp2 está disponível somente no WhatsApp." });
        }

        const text = getInputText(message);
        if (!text) {
            return message.reply({
                text: `❌ Informe o texto. Exemplo: \`${message.prefix || "!"}attp2 Olá, pessoal!\``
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
            const png = await createAttpPng(text);
            const sticker = await createStickerBuffer(png, {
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
            console.error("[ATTP2] Falha ao criar a figurinha RGB:", error);
            if (typeof message.react === "function") await message.react("❌").catch(() => {});
            return message.reply({
                text: error.code === "STICKER_SIZE_LIMIT"
                    ? "❌ A figurinha ficou grande demais para o WhatsApp."
                    : `❌ ${error.message || "Não foi possível criar a figurinha agora."}`
            });
        }
    }
};
