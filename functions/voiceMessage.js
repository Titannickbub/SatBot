const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");
const googleTTS = require("google-tts-api");

const execFileAsync = promisify(execFile);
const MAX_SPEECH_TEXT_LENGTH = 5000;

function sanitizeSpeechText(text) {
    if (typeof text !== "string") return "";
    return text
        .normalize("NFC")
        .replace(/[^\p{L}\p{N}\s.,!?;:…¿¡"'“”‘’()—–-]/gu, " ")
        .replace(/\s+/g, " ")
        .replace(/\s+([.,!?;:…])/g, "$1")
        .trim();
}

function mergeAudioParts(parts) {
    if (!Array.isArray(parts) || parts.length === 0) {
        throw new Error("O serviço não retornou áudio.");
    }

    const buffers = parts.map(part => {
        if (typeof part?.base64 !== "string" || !part.base64) {
            throw new Error("O serviço retornou um trecho de áudio inválido.");
        }
        return Buffer.from(part.base64, "base64");
    });
    const audio = Buffer.concat(buffers);
    if (!audio.length) {
        throw new Error("O áudio gerado está vazio.");
    }
    return audio;
}

async function synthesizeSpeech(text, language = "pt") {
    const speechText = sanitizeSpeechText(text);
    if (!speechText) {
        throw new Error("O texto não contém palavras ou números para falar.");
    }
    if (speechText.length > MAX_SPEECH_TEXT_LENGTH) {
        throw new Error(`O texto pode ter no máximo ${MAX_SPEECH_TEXT_LENGTH} caracteres.`);
    }

    const parts = await googleTTS.getAllAudioBase64(speechText, {
        lang: language,
        timeout: 15000
    });
    return mergeAudioParts(parts);
}

function getFfmpegPath() {
    try {
        return require("@ffmpeg-installer/ffmpeg").path;
    } catch {
        return "ffmpeg";
    }
}

async function toOggOpus(inputBuffer) {
    if (!Buffer.isBuffer(inputBuffer) || inputBuffer.length === 0) {
        throw new TypeError("O áudio para a mensagem de voz está vazio ou inválido.");
    }

    const tempId = `voice_message_${process.pid}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const inputPath = path.join(os.tmpdir(), `${tempId}.input`);
    const outputPath = path.join(os.tmpdir(), `${tempId}.ogg`);

    try {
        fs.writeFileSync(inputPath, inputBuffer);
        await execFileAsync(getFfmpegPath(), [
            "-y",
            "-v", "error",
            "-i", inputPath,
            "-vn",
            "-ac", "1",
            "-ar", "48000",
            "-c:a", "libopus",
            "-b:a", "32k",
            "-vbr", "on",
            "-application", "voip",
            "-map_metadata", "-1",
            "-f", "ogg",
            outputPath
        ], { timeout: 120000, windowsHide: true });

        const outputBuffer = fs.readFileSync(outputPath);
        if (!outputBuffer.length) {
            throw new Error("O FFmpeg gerou uma mensagem de voz vazia.");
        }
        return outputBuffer;
    } finally {
        for (const filePath of [inputPath, outputPath]) {
            try {
                fs.unlinkSync(filePath);
            } catch (error) {
                if (error.code !== "ENOENT") throw error;
            }
        }
    }
}

async function sendSpeech(message, text, language = "pt") {
    if (typeof message?.replyAudio !== "function") {
        throw new TypeError("Esta plataforma não oferece envio de áudio.");
    }

    const audio = await synthesizeSpeech(text, language);
    const asVoiceMessage = ["whatsapp", "telegram"].includes(message.platform);
    const outputAudio = asVoiceMessage ? await toOggOpus(audio) : audio;
    return message.replyAudio({
        audio: outputAudio,
        filename: `gtts-${language}.${asVoiceMessage ? "ogg" : "mp3"}`,
        ptt: asVoiceMessage
    });
}

module.exports = {
    MAX_SPEECH_TEXT_LENGTH,
    mergeAudioParts,
    sanitizeSpeechText,
    sendSpeech,
    synthesizeSpeech,
    toOggOpus
};
