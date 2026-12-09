const fs = require("fs");
const path = require("path");

const file =
    path.join(
        __dirname,
        "..",
        "settings",
        "config.json"
    );

let cache = null;

const DEFAULT_CONFIG = {
    prefix: "!",
    botName: "Sat Bot",
    timezone: "America/Sao_Paulo",
    webDomain: null,
    webProtocol: "http",
    autoUpdate: false,
    platforms: {},
    uploads: {
        discordChannelId: null,
        telegramChatId: null
    },
    sticker: {
        packName: "Sat Bot",
        authorName: "Sat Bot",
        description: "venha pro SatBot\nhttps://titannickbub.neocities.org/"
    },
    botInfo: {
        description: "Um bot multi-plataforma para facilitar sua comunidade.",
        ownerName: "Dono do bot",
        ownerContacts: []
    },
    blockcmd_su: {
        enabled: false,
        action: "reply",
        message: null,
        blockedCommands: []
    },
    antispam: {
        enabled: false,
        seconds: 10,
        notify: true
    },
    showIncompatibleMenuCommands: false
};

function isValidTimezone(tz) {
    if (!tz || typeof tz !== "string") return false;
    try {
        Intl.DateTimeFormat(undefined, { timeZone: tz.trim() });
        return true;
    } catch {
        return false;
    }
}

function normalizeTimezone(tz) {
    if (!tz || typeof tz !== "string") return null;
    const clean = tz.trim();
    if (typeof Intl.supportedValuesOf === "function") {
        const supported = Intl.supportedValuesOf("timeZone");
        const lower = clean.toLowerCase();
        const found = supported.find(item => item.toLowerCase() === lower);
        if (found) return found;
    }
    if (clean.toUpperCase() === "UTC" || clean.toUpperCase() === "GMT") {
        return clean.toUpperCase();
    }
    if (isValidTimezone(clean)) {
        return clean;
    }
    return null;
}

function normalizeConfig(data) {
    const source = data && typeof data === "object" ? data : {};
    const normalized = {
        ...DEFAULT_CONFIG,
        ...source,
        platforms: {
            ...DEFAULT_CONFIG.platforms,
            ...(source.platforms && typeof source.platforms === "object" ? source.platforms : {})
        },
        uploads: {
            ...DEFAULT_CONFIG.uploads,
            ...(source.uploads && typeof source.uploads === "object" ? source.uploads : {})
        },
        sticker: {
            ...DEFAULT_CONFIG.sticker,
            ...(source.sticker && typeof source.sticker === "object" ? source.sticker : {})
        },
        botInfo: {
            description: typeof source.botInfo?.description === "string"
                ? source.botInfo.description
                : DEFAULT_CONFIG.botInfo.description,
            ownerName: typeof source.botInfo?.ownerName === "string"
                ? source.botInfo.ownerName
                : DEFAULT_CONFIG.botInfo.ownerName,
            ownerContacts: Array.isArray(source.botInfo?.ownerContacts)
                ? source.botInfo.ownerContacts.filter(contact => typeof contact === "string" && contact.trim())
                : DEFAULT_CONFIG.botInfo.ownerContacts
        },
        blockcmd_su: {
            enabled: source.blockcmd_su?.enabled === true,
            action: source.blockcmd_su?.action || "reply",
            message: source.blockcmd_su?.message || null,
            blockedCommands: Array.isArray(source.blockcmd_su?.blockedCommands) ? source.blockcmd_su.blockedCommands : []
        },
        antispam: {
            enabled: source.antispam?.enabled === true,
            seconds: Number.isSafeInteger(source.antispam?.seconds) && source.antispam.seconds >= 1
                ? source.antispam.seconds
                : DEFAULT_CONFIG.antispam.seconds,
            notify: source.antispam?.notify !== false
        },
        showIncompatibleMenuCommands: source.showIncompatibleMenuCommands === true
    };

    if (typeof normalized.prefix !== "string" || !normalized.prefix.trim()) {
        normalized.prefix = DEFAULT_CONFIG.prefix;
    } else {
        normalized.prefix = normalized.prefix.trim();
    }

    if (typeof normalized.botName !== "string" || !normalized.botName.trim()) {
        normalized.botName = DEFAULT_CONFIG.botName;
    } else {
        normalized.botName = normalized.botName.trim();
    }

    const resolvedTimezone = normalizeTimezone(normalized.timezone);
    if (!resolvedTimezone) {
        normalized.timezone = DEFAULT_CONFIG.timezone;
    } else {
        normalized.timezone = resolvedTimezone;
    }

    if (normalized.webDomain !== null && typeof normalized.webDomain !== "string") {
        normalized.webDomain = null;
    } else if (typeof normalized.webDomain === "string") {
        normalized.webDomain = normalized.webDomain.trim() || null;
    }

    normalized.webProtocol = normalized.webProtocol === "https" ? "https" : "http";

    return normalized;
}

function createDefault() {
    const data = normalizeConfig(DEFAULT_CONFIG);
    save(data);
    return data;
}

function load() {

    if (cache) {

        return cache;

    }

    if (!fs.existsSync(file)) {

        return createDefault();

    }

    try {

        cache = normalizeConfig(
            JSON.parse(
                fs.readFileSync(
                    file,
                    "utf8"
                )
            )
        );

    } catch {

        cache =
            createDefault();

    }

    return cache;

}

function save(data) {

    cache = normalizeConfig(data);

    // Ensure the settings directory exists before writing the file (fresh installs)
    const dir = path.dirname(file);
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }

    fs.writeFileSync(
        file,
        JSON.stringify(
            cache,
            null,
            4
        )
    );

}

function getConfig() {

    return load();

}

function getWebDomain() {
    return load().webDomain;
}

function getWebProtocol() {
    return load().webProtocol;
}

function setWebDomain(domain) {
    const data = load();
    data.webDomain = domain === null ? null : String(domain).trim() || null;
    save(data);
    return data.webDomain;
}

function setWebProtocol(protocol) {
    const data = load();
    data.webProtocol = String(protocol).toLowerCase() === "https" ? "https" : "http";
    save(data);
    return data.webProtocol;
}

function getPrefix() {

    return load().prefix;

}

function setPrefix(prefix) {

    const data = load();

    data.prefix =
        String(prefix).trim();

    save(data);

}

function getTimezone() {
    const tz = load().timezone;
    const normalized = normalizeTimezone(tz);
    return normalized || DEFAULT_CONFIG.timezone;
}

function setTimezone(tz) {
    const normalized = normalizeTimezone(tz);
    if (!normalized) {
        return null;
    }
    const data = load();
    data.timezone = normalized;
    save(data);
    process.env.TZ = normalized;
    return normalized;
}

function getAutoUpdateEnabled() {
    return load().autoUpdate === true;
}

function setAutoUpdateEnabled(enabled) {
    const data = load();
    data.autoUpdate = !!enabled;
    save(data);
    return data.autoUpdate;
}

function getPlatforms() {

    return load().platforms;

}

function setPlatform(
    platform,
    enabled
) {

    const data = load();

    data.platforms[
        platform.toLowerCase()
    ] = !!enabled;

    save(data);

}

function getUploadConfig() {
    const data = load();
    return data.uploads || {
        discordChannelId: null,
        telegramChatId: null
    };
}

function setUploadChannel(
    platform,
    channelId
) {
    const data = load();
    data.uploads = data.uploads || {
        discordChannelId: null,
        telegramChatId: null
    };

    if (platform.toLowerCase() === "discord") {
        data.uploads.discordChannelId = channelId ? String(channelId) : null;
    } else if (platform.toLowerCase() === "telegram") {
        data.uploads.telegramChatId = channelId ? String(channelId) : null;
    }

    save(data);
}

function syncPlatforms() {

    const data = load();

    const platformsDir =
        path.join(
            __dirname,
            "..",
            "platforms"
        );

    if (
        !fs.existsSync(
            platformsDir
        )
    ) {

        return;

    }

    const files =
        fs.readdirSync(
            platformsDir
        )
        .filter(
            file =>
                file.endsWith(".js")
        );

    const foundPlatforms = [];

    for (const file of files) {

        const name =
            file.replace(
                ".js",
                ""
            );

        foundPlatforms.push(
            name
        );

        if (
            typeof data.platforms[
                name
            ] === "undefined"
        ) {

            data.platforms[
                name
            ] = true;

        }

    }

    for (
        const platform
        of Object.keys(
            data.platforms
        )
    ) {

        if (
            !foundPlatforms.includes(
                platform
            )
        ) {

            delete data.platforms[
                platform
            ];

        }

    }

    save(data);

}

function isPlatformEnabled(
    platform
) {

    const data = load();

    return data.platforms[
        platform.toLowerCase()
    ] === true;

}

function getDefaultAutoDownloadConfig() {
    return {
        enabled: true,
        allowGroups: false,
        allowPrivate: true,
        supportedOnly: true
    };
}

function getAutoDownloadConfig() {
    const data = load();
    const defaults = getDefaultAutoDownloadConfig();
    if (!data.autodownload) {
        data.autodownload = defaults;
        save(data);
        return data.autodownload;
    }
    return {
        ...defaults,
        ...data.autodownload
    };
}

function setAutoDownloadEnabled(enabled) {
    const data = load();
    data.autodownload = getAutoDownloadConfig();
    data.autodownload.enabled = !!enabled;
    save(data);
    return data.autodownload.enabled;
}

function getDefaultAntiPVConfig() {
    return {
        enabled: false,
        mode: "ignore",
        message: "⚠️ O atendimento no PV está desativado no momento.",
        media: null,
        commandWhitelist: [],
        userWhitelist: []
    };
}

function getAntiPVConfig() {
    const data = load();
    const defaults = getDefaultAntiPVConfig();
    if (!data.antipv) {
        data.antipv = defaults;
        save(data);
        return data.antipv;
    }
    return {
        ...defaults,
        ...data.antipv,
        commandWhitelist: Array.isArray(data.antipv.commandWhitelist) ? data.antipv.commandWhitelist : [],
        userWhitelist: Array.isArray(data.antipv.userWhitelist) ? data.antipv.userWhitelist : []
    };
}

function setAntiPVEnabled(enabled) {
    const data = load();
    data.antipv = getAntiPVConfig();
    data.antipv.enabled = !!enabled;
    save(data);
    return data.antipv.enabled;
}

function setAntiPVMode(mode) {
    const data = load();
    data.antipv = getAntiPVConfig();
    const validModes = ["ignore", "reply", "mensagem"];
    const normalizedMode = mode ? String(mode).toLowerCase() : "ignore";
    data.antipv.mode = (normalizedMode === "reply" || normalizedMode === "mensagem") ? "reply" : "ignore";
    save(data);
    return data.antipv.mode;
}

function setAntiPVMessage(text) {
    const data = load();
    data.antipv = getAntiPVConfig();
    data.antipv.message = text ? String(text) : "";
    save(data);
    return data.antipv.message;
}

function setAntiPVMedia(mediaObj) {
    const data = load();
    data.antipv = getAntiPVConfig();
    data.antipv.media = mediaObj || null;
    save(data);
    return data.antipv.media;
}

function addAntiPVCommand(commandName) {
    const data = load();
    data.antipv = getAntiPVConfig();
    const cmd = String(commandName).toLowerCase().trim();
    if (!cmd) return false;
    if (!data.antipv.commandWhitelist.includes(cmd)) {
        data.antipv.commandWhitelist.push(cmd);
        save(data);
        return true;
    }
    return false;
}

function removeAntiPVCommand(commandName) {
    const data = load();
    data.antipv = getAntiPVConfig();
    const cmd = String(commandName).toLowerCase().trim();
    const initialLen = data.antipv.commandWhitelist.length;
    data.antipv.commandWhitelist = data.antipv.commandWhitelist.filter(c => c.toLowerCase() !== cmd);
    if (data.antipv.commandWhitelist.length !== initialLen) {
        save(data);
        return true;
    }
    return false;
}

function addAntiPVUser(userId) {
    const data = load();
    data.antipv = getAntiPVConfig();
    const id = String(userId).trim();
    if (!id) return false;
    if (!data.antipv.userWhitelist.includes(id)) {
        data.antipv.userWhitelist.push(id);
        save(data);
        return true;
    }
    return false;
}

function removeAntiPVUser(userId) {
    const data = load();
    data.antipv = getAntiPVConfig();
    const id = String(userId).trim();
    const initialLen = data.antipv.userWhitelist.length;
    data.antipv.userWhitelist = data.antipv.userWhitelist.filter(u => u !== id);
    if (data.antipv.userWhitelist.length !== initialLen) {
        save(data);
        return true;
    }
    return false;
}

function getDefaultVipConfig() {
    return {
        vipCommands: [],
        pvBypass: {},
        vipOnly: {
            enabled: false,
            mode: "ignore",
            message: "⚠️ Este chat é exclusivo para membros VIP.",
            whitelist: {
                servers: [],
                categories: [],
                chats: []
            }
        }
    };
}

function getVipConfig() {
    const data = load();
    const defaults = getDefaultVipConfig();
    if (!data.vip) {
        data.vip = defaults;
        save(data);
        return data.vip;
    }
    return {
        ...defaults,
        ...data.vip,
        vipCommands: Array.isArray(data.vip.vipCommands) ? data.vip.vipCommands : [],
        pvBypass: data.vip.pvBypass && typeof data.vip.pvBypass === 'object' ? data.vip.pvBypass : {},
        vipOnly: {
            enabled: !!data.vip.vipOnly?.enabled,
            mode: data.vip.vipOnly?.mode === 'reply' ? 'reply' : 'ignore',
            message: data.vip.vipOnly?.message || defaults.vipOnly.message,
            whitelist: {
                servers: Array.isArray(data.vip.vipOnly?.whitelist?.servers) ? data.vip.vipOnly.whitelist.servers : [],
                categories: Array.isArray(data.vip.vipOnly?.whitelist?.categories) ? data.vip.vipOnly.whitelist.categories : [],
                chats: Array.isArray(data.vip.vipOnly?.whitelist?.chats) ? data.vip.vipOnly.whitelist.chats : []
            }
        }
    };
}

function getVipCommands() {
    const config = getVipConfig();
    return Array.isArray(config.vipCommands) ? config.vipCommands : [];
}

function addVipCommand(commandName) {
    const data = load();
    data.vip = getVipConfig();
    const cmd = String(commandName || '').trim().toLowerCase();
    if (!cmd) return false;
    if (!Array.isArray(data.vip.vipCommands)) data.vip.vipCommands = [];
    if (!data.vip.vipCommands.includes(cmd)) {
        data.vip.vipCommands.push(cmd);
        save(data);
        return true;
    }
    return false;
}

function removeVipCommand(commandName) {
    const data = load();
    data.vip = getVipConfig();
    const cmd = String(commandName || '').trim().toLowerCase();
    if (!cmd || !Array.isArray(data.vip.vipCommands)) return false;
    const initialLen = data.vip.vipCommands.length;
    data.vip.vipCommands = data.vip.vipCommands.filter(item => item !== cmd);
    if (data.vip.vipCommands.length !== initialLen) {
        save(data);
        return true;
    }
    return false;
}

function setVipPvPlatform(platform, enabled) {
    const data = load();
    data.vip = getVipConfig();
    const key = String(platform || '').trim().toLowerCase();
    if (!key) return false;
    data.vip.pvBypass = data.vip.pvBypass || {};
    data.vip.pvBypass[key] = !!enabled;
    save(data);
    return !!enabled;
}

function setVipOnlyEnabled(enabled) {
    const data = load();
    data.vip = getVipConfig();
    data.vip.vipOnly = data.vip.vipOnly || getDefaultVipConfig().vipOnly;
    data.vip.vipOnly.enabled = !!enabled;
    save(data);
    return data.vip.vipOnly.enabled;
}

function setVipOnlyMode(mode) {
    const data = load();
    data.vip = getVipConfig();
    const normalized = String(mode || '').trim().toLowerCase();
    data.vip.vipOnly = data.vip.vipOnly || getDefaultVipConfig().vipOnly;
    data.vip.vipOnly.mode = normalized === 'reply' ? 'reply' : 'ignore';
    save(data);
    return data.vip.vipOnly.mode;
}

function setVipOnlyMessage(text) {
    const data = load();
    data.vip = getVipConfig();
    data.vip.vipOnly = data.vip.vipOnly || getDefaultVipConfig().vipOnly;
    data.vip.vipOnly.message = text ? String(text).trim() : '⚠️ Este chat é exclusivo para membros VIP.';
    save(data);
    return data.vip.vipOnly.message;
}

function addVipOnlyItem(type, id) {
    const data = load();
    data.vip = getVipConfig();
    const key = String(type || '').trim().toLowerCase();
    const itemId = String(id || '').trim();
    if (!itemId) return false;
    data.vip.vipOnly = data.vip.vipOnly || getDefaultVipConfig().vipOnly;
    data.vip.vipOnly.whitelist = data.vip.vipOnly.whitelist || { servers: [], categories: [], chats: [] };
    const bucket = key === 'server' || key === 'servers' ? 'servers' : key === 'categorie' || key === 'categories' || key === 'category' ? 'categories' : key === 'chat' || key === 'chats' ? 'chats' : null;
    if (!bucket) return false;
    if (!Array.isArray(data.vip.vipOnly.whitelist[bucket])) data.vip.vipOnly.whitelist[bucket] = [];
    if (!data.vip.vipOnly.whitelist[bucket].includes(itemId)) {
        data.vip.vipOnly.whitelist[bucket].push(itemId);
        save(data);
        return true;
    }
    return false;
}

function removeVipOnlyItem(type, id) {
    const data = load();
    data.vip = getVipConfig();
    const key = String(type || '').trim().toLowerCase();
    const itemId = String(id || '').trim();
    if (!itemId) return false;
    data.vip.vipOnly = data.vip.vipOnly || getDefaultVipConfig().vipOnly;
    data.vip.vipOnly.whitelist = data.vip.vipOnly.whitelist || { servers: [], categories: [], chats: [] };
    const bucket = key === 'server' || key === 'servers' ? 'servers' : key === 'categorie' || key === 'categories' || key === 'category' ? 'categories' : key === 'chat' || key === 'chats' ? 'chats' : null;
    if (!bucket || !Array.isArray(data.vip.vipOnly.whitelist[bucket])) return false;
    const before = data.vip.vipOnly.whitelist[bucket].length;
    data.vip.vipOnly.whitelist[bucket] = data.vip.vipOnly.whitelist[bucket].filter(item => item !== itemId);
    if (data.vip.vipOnly.whitelist[bucket].length !== before) {
        save(data);
        return true;
    }
    return false;
}

function saveAntiPVMediaLocally(buffer, fileName = "antipv_media", mimeType = "") {
    const antipvUploadDir = path.join(__dirname, "..", "settings", "uploads", "antipv");
    if (!fs.existsSync(antipvUploadDir)) {
        fs.mkdirSync(antipvUploadDir, { recursive: true });
    }
    let ext = ".bin";
    const lowerFile = String(fileName || "").toLowerCase();
    const lowerMime = String(mimeType || "").toLowerCase();

    if (lowerFile.endsWith(".mp4") || lowerMime.includes("mp4") || lowerMime.includes("video")) ext = ".mp4";
    else if (lowerFile.endsWith(".gif") || lowerMime.includes("gif")) ext = ".gif";
    else if (lowerFile.endsWith(".webp") || lowerMime.includes("webp")) ext = ".webp";
    else if (lowerFile.endsWith(".jpg") || lowerFile.endsWith(".jpeg") || lowerMime.includes("jpeg") || lowerMime.includes("jpg")) ext = ".jpg";
    else if (lowerFile.endsWith(".png") || lowerMime.includes("png")) ext = ".png";
    else if (lowerFile.endsWith(".mp3") || lowerMime.includes("audio") || lowerMime.includes("mp3")) ext = ".mp3";

    const safeName = `antipv_${Date.now()}${ext}`;
    const filePath = path.join(antipvUploadDir, safeName);
    fs.writeFileSync(filePath, buffer);

    let type = "photo";
    if (ext === ".mp4") type = "video";
    else if (ext === ".mp3" || lowerMime.includes("audio")) type = "audio";
    else if (ext === ".bin") type = "document";

    return {
        path: filePath,
        mimeType: mimeType || "application/octet-stream",
        type,
        fileName: safeName
    };
}

function parseTimeString(timeStr) {
    if (typeof timeStr === "number") {
        return timeStr >= 0 ? timeStr : null;
    }
    if (!timeStr || (typeof timeStr !== "string" && typeof timeStr !== "number")) {
        return null;
    }

    const str = String(timeStr).trim().toLowerCase();
    const match = str.match(/^(\d+)\s*([a-z]*)$/);
    if (!match) {
        return null;
    }

    const num = parseInt(match[1], 10);
    const unit = match[2];

    if (isNaN(num) || num < 0) {
        return null;
    }

    if (!unit || unit === "s" || unit === "sec" || unit === "seg" || unit === "segundos" || unit === "seconds") {
        return num;
    }
    if (unit === "m" || unit === "min" || unit === "minutos" || unit === "minutes") {
        return num * 60;
    }
    if (unit === "h" || unit === "hr" || unit === "horas" || unit === "hours") {
        return num * 3600;
    }

    return null;
}

function formatTimeString(seconds) {
    const sec = parseInt(seconds, 10);
    if (isNaN(sec) || sec < 0) {
        return "30s";
    }
    if (sec >= 3600 && sec % 3600 === 0) {
        return `${sec / 3600}h (${sec}s)`;
    }
    if (sec >= 60 && sec % 60 === 0) {
        return `${sec / 60}m (${sec}s)`;
    }
    return `${sec}s`;
}

function getIgnoreInitialSeconds() {
    const data = load();
    return typeof data.ignoreInitialSeconds === "number" ? data.ignoreInitialSeconds : 30;
}

function setIgnoreInitialSeconds(secondsInput) {
    const parsed = parseTimeString(secondsInput);
    if (parsed === null) {
        return false;
    }
    const data = load();
    data.ignoreInitialSeconds = parsed;
    save(data);
    return parsed;
}

function getBotName() {
    const data = load();
    if (data && typeof data === "object" && typeof data.botName === "string" && data.botName.trim()) {
        return data.botName.trim();
    }

    return DEFAULT_CONFIG.botName;
}

function setBotName(name) {
    const data = load();
    const previousName = getBotName();
    data.botName = name ? String(name).trim() : "";
    const updatedName = getBotName();

    if (data.sticker) {
        if (!data.sticker.packName || data.sticker.packName === previousName || data.sticker.packName === "Sat Bot") {
            data.sticker.packName = updatedName;
        }
        if (!data.sticker.authorName || data.sticker.authorName === previousName || data.sticker.authorName === "Satela") {
            data.sticker.authorName = updatedName;
        }
    }

    save(data);
    return updatedName;
}

function getBotInfo() {
    const info = load().botInfo || {};
    return {
        description: info.description || DEFAULT_CONFIG.botInfo.description,
        ownerName: info.ownerName || DEFAULT_CONFIG.botInfo.ownerName,
        ownerContacts: Array.isArray(info.ownerContacts) ? info.ownerContacts : []
    };
}

function setBotInfo(updates) {
    const data = load();
    const source = updates && typeof updates === "object" ? updates : {};
    data.botInfo = {
        ...getBotInfo(),
        ...(typeof source.description === "string" ? { description: source.description } : {}),
        ...(typeof source.ownerName === "string" ? { ownerName: source.ownerName } : {}),
        ...(Array.isArray(source.ownerContacts) ? {
            ownerContacts: source.ownerContacts.filter(contact => typeof contact === "string" && contact.trim())
        } : {})
    };
    save(data);
    return data.botInfo;
}

function getDefaultOnlyChatsConfig() {
    return {
        enabled: false,
        mode: "ignore",
        message: "⚠️ Este bot está configurado em modo exclusivo (onlychats) e não está autorizado a responder neste chat/servidor.",
        whitelist: {
            servers: [],
            categories: [],
            chats: [],
            topics: [],
            commands: []
        }
    };
}

function getOnlyChatsItemId(item, key) {
    const rawId = typeof item === "object" && item !== null ? item.id : item;
    if (rawId === undefined || rawId === null) return "";
    const id = String(rawId).trim();
    return key === "commands" ? id.toLowerCase().replace(/^!/, "") : id;
}

function dedupeOnlyChatsItems(items, key) {
    const seen = new Set();
    return items.filter(item => {
        const id = getOnlyChatsItemId(item, key);
        if (!id) return true;
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
    });
}

function getOnlyChatsConfig() {
    const data = load();
    const defaults = getDefaultOnlyChatsConfig();
    if (!data.onlychats) {
        data.onlychats = defaults;
        save(data);
        return data.onlychats;
    }
    let removedDuplicates = false;
    const whitelist = {};
    for (const key of Object.keys(defaults.whitelist)) {
        const list = Array.isArray(data.onlychats?.whitelist?.[key])
            ? data.onlychats.whitelist[key]
            : [];
        whitelist[key] = dedupeOnlyChatsItems(list, key);
        if (whitelist[key].length !== list.length) {
            removedDuplicates = true;
        }
    }

    const onlyChatsConfig = {
        ...defaults,
        ...data.onlychats,
        whitelist
    };
    if (removedDuplicates) {
        data.onlychats = onlyChatsConfig;
        save(data);
    }
    return onlyChatsConfig;
}

function setOnlyChatsEnabled(enabled) {
    const data = load();
    data.onlychats = getOnlyChatsConfig();
    data.onlychats.enabled = !!enabled;
    save(data);
    return data.onlychats.enabled;
}

function setOnlyChatsMode(mode) {
    const data = load();
    data.onlychats = getOnlyChatsConfig();
    const normalizedMode = mode ? String(mode).toLowerCase().trim() : "ignore";
    data.onlychats.mode = normalizedMode === "reply" || normalizedMode === "mensagem" ? "reply" : "ignore";
    save(data);
    return data.onlychats.mode;
}

function setOnlyChatsMessage(text) {
    const data = load();
    data.onlychats = getOnlyChatsConfig();
    data.onlychats.message = text ? String(text).trim() : "";
    save(data);
    return data.onlychats.message;
}

function normalizeOnlyChatsKey(type) {
    if (!type) return null;
    const t = String(type).toLowerCase().trim();
    if (t === "server" || t === "servers" || t === "servidor" || t === "servidores") return "servers";
    if (t === "categoria" || t === "categorias" || t === "category" || t === "categories") return "categories";
    if (t === "chat" || t === "chats" || t === "canal" || t === "canais" || t === "grupo" || t === "grupos") return "chats";
    if (t === "topico" || t === "topicos" || t === "topic" || t === "topics" || t === "thread" || t === "threads") return "topics";
    if (t === "comando" || t === "comandos" || t === "command" || t === "commands" || t === "cmd" || t === "cmds") return "commands";
    return null;
}

function addOnlyChatsItem(type, id, name) {
    const key = normalizeOnlyChatsKey(type);
    if (!key) return false;
    let itemId = String(id).trim();
    if (key === "commands") {
        itemId = itemId.toLowerCase().replace(/^!/, "");
    }
    if (!itemId) return false;

    const data = load();
    data.onlychats = getOnlyChatsConfig();

    const list = data.onlychats.whitelist[key];
    const index = list.findIndex(item => getOnlyChatsItemId(item, key) === itemId);

    const newItem = { id: itemId, name: name ? String(name).trim() : itemId };

    if (index >= 0) {
        list[index] = newItem;
    } else {
        list.push(newItem);
    }

    save(data);
    return true;
}

function removeOnlyChatsItem(type, id) {
    const key = normalizeOnlyChatsKey(type);
    if (!key) return false;
    let itemId = String(id).trim();
    if (key === "commands") {
        itemId = itemId.toLowerCase().replace(/^!/, "");
    }
    if (!itemId) return false;

    const data = load();
    data.onlychats = getOnlyChatsConfig();

    const list = data.onlychats.whitelist[key];
    const initialLen = list.length;
    data.onlychats.whitelist[key] = list.filter(item => getOnlyChatsItemId(item, key) !== itemId);

    if (data.onlychats.whitelist[key].length !== initialLen) {
        save(data);
        return true;
    }
    return false;
}

function isIdInWhitelist(whitelistArray, idList) {
    if (!Array.isArray(whitelistArray) || !whitelistArray.length) return false;
    if (!Array.isArray(idList) || !idList.length) return false;

    return whitelistArray.some(item => {
        const itemId = typeof item === "object" && item !== null ? String(item.id) : String(item);
        return idList.includes(itemId);
    });
}

function isOnlyChatsContextWhitelisted(message) {
    if (!message || message.isPrivate) return false;
    const { whitelist } = getOnlyChatsConfig();
    const raw = message.raw || {};

    const serverId = message.serverId || message.guildId || raw.guild?.id || raw.communityId || message.communityId;
    if (serverId && isIdInWhitelist(whitelist.servers, [String(serverId)])) {
        return true;
    }

    let categoryId = message.categoryId;
    if (!categoryId && raw.channel) {
        if (typeof raw.channel.isThread === "function" && raw.channel.isThread()) {
            categoryId = raw.channel.parent?.parentId || raw.channel.parent?.parent?.id;
        } else {
            categoryId = raw.channel.parentId || raw.channel.parent?.id;
        }
    }
    if (categoryId && isIdInWhitelist(whitelist.categories, [String(categoryId)])) {
        return true;
    }

    const chatIds = [];
    const mainChatId = message.chatId || message.target?.chatId || raw.channel?.id || (raw.chat ? raw.chat.id : null);
    if (mainChatId) chatIds.push(String(mainChatId));
    if (raw.channel && typeof raw.channel.isThread === "function" && raw.channel.isThread() && raw.channel.parentId) {
        chatIds.push(String(raw.channel.parentId));
    }
    if (chatIds.length && isIdInWhitelist(whitelist.chats, chatIds)) {
        return true;
    }

    const topicId = message.threadId || message.topicId || raw.message_thread_id ||
        (raw.channel && typeof raw.channel.isThread === "function" && raw.channel.isThread() ? raw.channel.id : null);
    return Boolean(topicId && isIdInWhitelist(whitelist.topics, [String(topicId)]));
}

function isChatAllowedByOnlyChats(message) {
    if (!message) return true;
    if (message.isPrivate) return true;

    const onlychatsConfig = getOnlyChatsConfig();
    if (!onlychatsConfig || !onlychatsConfig.enabled) {
        return true;
    }

    const { whitelist } = onlychatsConfig;

    // 1. Check Whitelisted Commands (bypass restriction for specific commands)
    const text = message.text ? String(message.text).trim() : "";
    const prefix = message.prefix || "!";
    if (text.startsWith(prefix)) {
        const commandName = text.split(/\s+/)[0].substring(prefix.length).toLowerCase();
        if (commandName && isIdInWhitelist(whitelist.commands, [commandName])) {
            return true;
        }
    }

    return isOnlyChatsContextWhitelisted(message);
}

function getStickerConfig() {
    const data = load();
    const botName = getBotName() || "Sat Bot";
    const defaults = {
        packName: botName,
        authorName: botName,
        description: DEFAULT_CONFIG.sticker.description
    };
    if (!data.sticker) {
        data.sticker = defaults;
        save(data);
        return data.sticker;
    }
    return {
        packName: data.sticker.packName || defaults.packName,
        authorName: !data.sticker.authorName || data.sticker.authorName === "Satela"
            ? defaults.authorName
            : data.sticker.authorName,
        description: typeof data.sticker.description === "string"
            ? data.sticker.description
            : defaults.description
    };
}

function _normalizeStickerText(val) {
    if (typeof val !== "string" || !val) return "";
    return val
        .replace(/\r\n/g, "\n")
        .replace(/\r/g, "\n")
        .replace(/\\r\\n/g, "\n")
        .replace(/\\n/g, "\n")
        .trim();
}

function setStickerPack(packName) {
    const data = load();
    data.sticker = getStickerConfig();
    const cleanPack = _normalizeStickerText(packName);
    data.sticker.packName = cleanPack || getBotName();
    save(data);
    return data.sticker;
}

function setStickerAuthor(authorName) {
    const data = load();
    data.sticker = getStickerConfig();
    const cleanAuthor = _normalizeStickerText(authorName);
    data.sticker.authorName = cleanAuthor || getBotName();
    save(data);
    return data.sticker;
}

function setStickerDescription(description) {
    const data = load();
    data.sticker = getStickerConfig();
    const cleanDescription = _normalizeStickerText(description);
    data.sticker.description = cleanDescription || DEFAULT_CONFIG.sticker.description;
    save(data);
    return data.sticker;
}

function setStickerConfig(packName, authorName, description) {
    const data = load();
    data.sticker = getStickerConfig();
    if (typeof packName === "string" && packName.trim()) {
        data.sticker.packName = _normalizeStickerText(packName);
    }
    if (typeof authorName === "string" && authorName.trim()) {
        data.sticker.authorName = _normalizeStickerText(authorName);
    }
    if (typeof description === "string") {
        const cleanDescription = _normalizeStickerText(description);
        data.sticker.description = cleanDescription || DEFAULT_CONFIG.sticker.description;
    }
    save(data);
    return data.sticker;
}

function getGlobalBlockcmd() {
    const conf = getConfig();
    const bc = conf.blockcmd_su || {};
    return {
        enabled: bc.enabled === true,
        action: bc.action || "reply",
        message: bc.message || null,
        blockedCommands: Array.isArray(bc.blockedCommands) ? bc.blockedCommands : []
    };
}

function setGlobalBlockcmd(newConfig) {
    const current = getGlobalBlockcmd();
    const updated = {
        ...current,
        ...newConfig
    };
    return updateConfig({ blockcmd_su: updated });
}

function getAntiSpamConfig() {
    const config = load().antispam;
    return {
        enabled: config.enabled === true,
        seconds: config.seconds,
        notify: config.notify !== false
    };
}

function setAntiSpamConfig(newConfig) {
    const data = load();
    data.antispam = {
        ...getAntiSpamConfig(),
        ...newConfig
    };
    save(data);
    return getAntiSpamConfig();
}

function setShowIncompatibleMenuCommands(enabled) {
    const data = load();
    data.showIncompatibleMenuCommands = enabled === true;
    save(data);
    return data.showIncompatibleMenuCommands;
}

module.exports = {
    getConfig,
    getWebDomain,
    getWebProtocol,
    setWebDomain,
    setWebProtocol,
    getPrefix,
    setPrefix,
    getTimezone,
    setTimezone,
    isValidTimezone,
    normalizeTimezone,
    getAutoUpdateEnabled,
    setAutoUpdateEnabled,
    getPlatforms,
    setPlatform,
    getUploadConfig,
    setUploadChannel,
    isPlatformEnabled,
    syncPlatforms,
    getDefaultAutoDownloadConfig,
    getAutoDownloadConfig,
    setAutoDownloadEnabled,
    getAntiPVConfig,
    setAntiPVEnabled,
    setAntiPVMode,
    setAntiPVMessage,
    setAntiPVMedia,
    addAntiPVCommand,
    removeAntiPVCommand,
    addAntiPVUser,
    removeAntiPVUser,
    getDefaultVipConfig,
    getVipConfig,
    getVipCommands,
    addVipCommand,
    removeVipCommand,
    setVipPvPlatform,
    setVipOnlyEnabled,
    setVipOnlyMode,
    setVipOnlyMessage,
    addVipOnlyItem,
    removeVipOnlyItem,
    saveAntiPVMediaLocally,
    getIgnoreInitialSeconds,
    setIgnoreInitialSeconds,
    parseTimeString,
    formatTimeString,
    getBotName,
    setBotName,
    getBotInfo,
    setBotInfo,
    getDefaultOnlyChatsConfig,
    getOnlyChatsConfig,
    dedupeOnlyChatsItems,
    isOnlyChatsContextWhitelisted,
    setOnlyChatsEnabled,
    setOnlyChatsMode,
    setOnlyChatsMessage,
    addOnlyChatsItem,
    removeOnlyChatsItem,
    isChatAllowedByOnlyChats,
    getStickerConfig,
    setStickerPack,
    setStickerAuthor,
    setStickerDescription,
    setStickerConfig,
    getGlobalBlockcmd,
    setGlobalBlockcmd,
    getAntiSpamConfig,
    setAntiSpamConfig,
    setShowIncompatibleMenuCommands
};