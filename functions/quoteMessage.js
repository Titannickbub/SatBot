const { fetchBuffer } = require("./api");
const { resolvePlatformProfile } = require("./profiles");

const MEDIA_LABELS = {
    audio: "Áudio",
    document: "Anexo",
    file: "Anexo",
    image: "Imagem",
    photo: "Imagem",
    sticker: "Figurinha",
    video: "Vídeo",
    voice: "Áudio"
};

function getQuotedContent(quoted) {
    const text = String(quoted?.text || "").trim();
    const mediaType = String(quoted?.media?.type || "").toLowerCase();
    const mediaLabel = MEDIA_LABELS[mediaType];
    return [text, mediaLabel ? `[${mediaLabel}]` : ""].filter(Boolean).join("\n");
}

function getQuotedAuthor(quoted) {
    return quoted?.displayName ||
        quoted?.raw?.member?.displayName ||
        quoted?.raw?.pushName ||
        quoted?.raw?.author?.globalName ||
        quoted?.raw?.author?.username ||
        quoted?.username ||
        "Usuário";
}

function getQuotedTimestamp(quoted) {
    const raw = quoted?.raw || {};
    if (quoted?.createdAt) return quoted.createdAt;
    if (raw.createdTimestamp) return raw.createdTimestamp;
    if (raw.messageTimestamp) {
        const timestamp = Number(raw.messageTimestamp);
        if (Number.isFinite(timestamp) && timestamp > 0) return timestamp * 1000;
    }
    if (raw.date) return raw.date * 1000;
    return null;
}

function getQuotedRoleColor(quoted) {
    const member = quoted?.raw?.member;
    const highestRole = member?.roles?.highest;
    const color = Number(member?.displayColor ?? highestRole?.color);
    return Number.isInteger(color) && color > 0
        ? `#${color.toString(16).padStart(6, "0").slice(-6)}`
        : null;
}

async function loadQuotedAvatar(message, quoted) {
    if (!quoted?.userId) return null;
    try {
        const profile = await resolvePlatformProfile(message.platform, quoted.userId, {
            raw: quoted.raw,
            username: quoted.displayName || quoted.username
        });
        if (!profile?.avatarUrl) return null;
        return await fetchBuffer(profile.avatarUrl, { timeout: 10000 });
    } catch (error) {
        console.warn("[QUOTE] Não foi possível carregar o avatar da mensagem citada:", error.message || error);
        return null;
    }
}

module.exports = {
    getQuotedAuthor,
    getQuotedContent,
    getQuotedRoleColor,
    getQuotedTimestamp,
    loadQuotedAvatar
};
