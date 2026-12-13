const { fetchBuffer } = require("../../functions/api");
const { convertStickerToMedia } = require("../../functions/stickerMedia");

function extractCustomEmoji(text) {
    const match = String(text || "").match(/<(a)?:([a-zA-Z0-9_]+):(\d+)>/i);
    if (!match) return null;
    return {
        animated: Boolean(match[1]),
        url: `https://cdn.discordapp.com/emojis/${match[3]}.${match[1] ? "gif" : "png"}?size=512`
    };
}

function extractDiscordSticker(rawMessage) {
    const stickers = rawMessage?.stickerItems || rawMessage?.stickers;
    if (!stickers) return null;
    const sticker = typeof stickers.first === "function" ? stickers.first() : stickers[0];
    if (!sticker) return null;
    return {
        url: sticker.url || (sticker.id ? `https://cdn.discordapp.com/stickers/${sticker.id}.png` : null),
        name: sticker.name || "sticker"
    };
}

function getDiscordTexts(message) {
    return [
        message.raw?.content,
        message.text,
        message.quoted?.text,
        message.quoted?.raw?.content,
        ...(message.args || [])
    ].filter(Boolean).join(" ");
}

module.exports = {
    name: "toimg",
    aliases: ["togif", "stickerimg", "stickergif", "figimg", "figgif"],
    category: "sticker",
    platformSupport: {
        discord: "full",
        telegram: "full",
        whatsapp: "full"
    },
    description: `🖼️ Converte uma figurinha em GIF quando ela é animada ou em imagem PNG quando é estática.

Funciona no Discord, Telegram e WhatsApp. No Discord também aceita emojis personalizados.

Use respondendo a uma figurinha/emojis ou enviando a mídia na legenda:
{prefix}toimg
{prefix}togif`,
    usage: "{prefix}toimg @mensagem",
    examples: [
        "{prefix}toimg (respondendo a uma figurinha)",
        "{prefix}togif (respondendo a uma figurinha animada)",
        "{prefix}toimg <:emoji:1234567890>"
    ],

    async execute(message) {
        const mediaObj = message.media || message.quoted?.media || null;
        let sourceMedia = mediaObj;
        let sourceUrl = null;
        let sourceAnimated = false;

        if (!sourceMedia && message.platform === "discord") {
            const emoji = extractCustomEmoji(getDiscordTexts(message));
            if (emoji) {
                sourceUrl = emoji.url;
                sourceAnimated = emoji.animated;
            }
        }

        if (!sourceMedia && !sourceUrl && message.platform === "discord") {
            const sticker = extractDiscordSticker(message.raw) || extractDiscordSticker(message.quoted?.raw);
            sourceUrl = sticker?.url || null;
        }

        if (!sourceMedia && !sourceUrl) {
            return message.reply({
                text: "⚠️ Responda a uma figurinha ou envie uma figurinha na legenda do comando.\n" +
                    "No Discord, você também pode enviar um emoji personalizado."
            });
        }

        try {
            await message.react("⏳").catch(() => {});
            let buffer = null;

            if (sourceMedia && typeof sourceMedia.getBuffer === "function") {
                buffer = await sourceMedia.getBuffer();
            } else if (sourceUrl) {
                buffer = await fetchBuffer(sourceUrl);
            }

            if (!buffer || buffer.length === 0) {
                throw new Error("Não foi possível baixar a figurinha.");
            }

            const mediaInfo = sourceMedia || {
                type: sourceAnimated ? "video" : "image",
                mimeType: sourceAnimated ? "image/gif" : "image/png"
            };
            const converted = await convertStickerToMedia(buffer, mediaInfo);
            const caption = converted.animated
                ? "✅ Figurinha convertida para GIF."
                : "✅ Figurinha convertida para imagem.";

            if (typeof message.replyImg === "function") {
                await message.replyImg({ image: converted.buffer, caption });
            } else {
                await message.reply({ image: converted.buffer, caption });
            }

            await message.react("✅").catch(() => {});
        } catch (error) {
            console.error("[TOIMG_CMD] Falha ao converter figurinha:", error);
            await message.react("❌").catch(() => {});
            return message.reply({
                text: `❌ Não foi possível converter a figurinha: ${error.message || "erro desconhecido"}`
            });
        }
    }
};
