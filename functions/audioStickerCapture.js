const fs = require("fs");
const path = require("path");

const DEFAULT_OUTPUT_DIRECTORY = path.join(__dirname, "..", "settings", "audio-sticker-samples");

function findAudioSticker(message) {
    let current = message;
    for (let depth = 0; depth < 10 && current && typeof current === "object"; depth += 1) {
        const sticker = current.stickerMessage ||
            current.audioStickerMessage?.message?.stickerMessage;
        if (sticker?.audioMessage) {
            return { sticker, audio: sticker.audioMessage };
        }

        current = current.viewOnceMessage?.message ||
            current.viewOnceMessageV2?.message ||
            current.viewOnceMessageV2Extension?.message ||
            current.ephemeralMessage?.message ||
            current.documentWithCaptionMessage?.message ||
            current.editedMessage?.message?.protocolMessage?.editedMessage ||
            current.audioStickerMessage?.message ||
            null;
    }

    return null;
}

function serializeJsonSafe(value) {
    return JSON.stringify(value, (_key, item) => {
        if (item instanceof Uint8Array) {
            return { type: "Buffer", data: Buffer.from(item).toString("base64") };
        }
        if (item?.type === "Buffer" && Array.isArray(item.data)) {
            return { type: "Buffer", data: Buffer.from(item.data).toString("base64") };
        }
        return item;
    });
}

async function saveAudioStickerSample({
    message,
    getFileBuffer,
    outputDirectory = DEFAULT_OUTPUT_DIRECTORY
}) {
    const parts = findAudioSticker(message?.message);
    if (!parts) return null;
    if (typeof getFileBuffer !== "function") {
        throw new TypeError("A função para baixar as mídias da figurinha é obrigatória.");
    }

    const errors = {};
    const media = {};
    for (const [name, content, type] of [
        ["sticker", parts.sticker, "sticker"],
        ["audio", parts.audio, "audio"]
    ]) {
        try {
            const buffer = await getFileBuffer(content, type);
            if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
                throw new Error("O download não retornou um arquivo válido.");
            }
            media[name] = {
                mimetype: content.mimetype || null,
                base64: buffer.toString("base64")
            };
        } catch (error) {
            errors[name] = error.message || String(error);
        }
    }

    const sample = {
        capturedAt: new Date().toISOString(),
        complete: Object.keys(errors).length === 0,
        message: {
            key: message.key,
            timestamp: message.messageTimestamp,
            pushName: message.pushName,
            content: message.message
        },
        media,
        ...(Object.keys(errors).length ? { downloadErrors: errors } : {})
    };
    const fileName = `${Date.now()}_${String(message.key?.id || "message").replace(/[^a-zA-Z0-9_-]/g, "_")}.json`;
    const filePath = path.join(outputDirectory, fileName);
    fs.mkdirSync(outputDirectory, { recursive: true });
    const temporaryPath = `${filePath}.tmp`;
    try {
        fs.writeFileSync(temporaryPath, `${serializeJsonSafe(sample)}\n`, { flag: "wx" });
        fs.renameSync(temporaryPath, filePath);
    } catch (error) {
        try {
            if (fs.existsSync(temporaryPath)) fs.unlinkSync(temporaryPath);
        } catch (cleanupError) {
            console.error("[AUDIO_STICKER_CAPTURE] Falha ao remover arquivo temporário:", cleanupError);
        }
        throw error;
    }

    return { filePath, complete: sample.complete, errors };
}

module.exports = {
    findAudioSticker,
    saveAudioStickerSample
};
