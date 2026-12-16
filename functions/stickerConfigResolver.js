const economy = require("./economy");
const stickerPreferences = require("./stickerPreferences");

function canUseCustomStickerTag(message) {
    if (message?.platform !== "whatsapp") return true;
    const communityVip = economy.getCommunityVip(message);
    return !communityVip?.customStickerTagVipOnly ||
        economy.isCommunityVipActive(message, String(message.userId || ""));
}

function resolveStickerConfig(message, baseConfig) {
    const resolved = { ...baseConfig };
    if (message?.platform !== "whatsapp" || !message.userId) return resolved;

    const communityVip = economy.getCommunityVip(message);
    const allowed = canUseCustomStickerTag(message);
    const personal = allowed ? stickerPreferences.get(message.userId) : {};
    return {
        ...resolved,
        packName: personal.description || resolved.packName,
        authorName: personal.authorName || resolved.authorName,
        description: personal.description || communityVip?.stickerDescription || resolved.description
    };
}

module.exports = {
    canUseCustomStickerTag,
    resolveStickerConfig
};
