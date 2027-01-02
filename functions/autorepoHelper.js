const fs = require("fs");
const path = require("path");
const configFn = require("./config");

const SETTINGS_DIR = path.join(__dirname, "..", "settings");
const GLOBAL_FILE = path.join(SETTINGS_DIR, "autorepo-global.json");
const LEARNING_FILE = path.join(SETTINGS_DIR, "autorepo-learning.json");
const REZERO_RESPONSES = require("./rezeroResponses.json");
const REZERO_SEED_VERSION = 2;
const GREETING_RESPONSE_MATCH_TYPES = new Map([
    ["global_bom_dia", "starts"],
    ["global_boa_tarde", "starts"],
    ["global_boa_noite", "starts"]
]);
const GROUPS_DIR = path.join(SETTINGS_DIR, "autorepo");
const LEGACY_GLOBAL_FILES = [
    path.join(__dirname, "..", "commands", "system", "configurações", "autorepo_G.json"),
    path.join(SETTINGS_DIR, "autorepo.json")
];

// Cooldown cache em memória por chat + gatilho (para evitar spam/loops)
const cooldownCache = new Map();

/**
 * Garante que as pastas necessárias existam.
 */
function ensureDirectories() {
    if (!fs.existsSync(SETTINGS_DIR)) {
        fs.mkdirSync(SETTINGS_DIR, { recursive: true });
    }
    if (!fs.existsSync(GROUPS_DIR)) {
        fs.mkdirSync(GROUPS_DIR, { recursive: true });
    }
}

/**
 * Sanitiza o ID do chat para nome de arquivo seguro no Windows.
 */
function sanitizeFilename(id) {
    if (typeof id !== "string") return String(id || "");
    return id.replace(/[\\/:*?"<>|]/g, "_");
}

/**
 * Gera a chave/nome de arquivo único para o grupo baseado na plataforma.
 * No WhatsApp: por grupo
 * No Discord: por servidor (guild)
 * No Telegram: por grupo (com ou sem tópicos)
 * Comunidades e PVs retornam null.
 */
function getChatKey(message) {
    if (!message) return null;
    if (message.isPrivate) return null;
    if (message.isCommunity) return null;

    const platform = String(message.platform || "").toLowerCase();

    if (platform === "discord") {
        const guildId = message.guildId || message.raw?.guildId || message.raw?.guild?.id;
        if (!guildId) return null;
        return `discord_${sanitizeFilename(guildId)}.json`;
    }

    if (platform === "whatsapp") {
        const chatId = message.chatId || message.groupId || message.from;
        if (!chatId) return null;
        return `whatsapp_${sanitizeFilename(chatId)}.json`;
    }

    if (platform === "telegram") {
        const chatId = message.chatId || message.groupId || message.raw?.chat?.id;
        if (!chatId) return null;
        return `telegram_${sanitizeFilename(chatId)}.json`;
    }

    const genericId = message.guildId || message.chatId || message.groupId;
    if (!genericId) return null;
    return `${platform || "chat"}_${sanitizeFilename(genericId)}.json`;
}

/**
 * Respostas globais padrão que já saem de fábrica com o bot.
 */
const DEFAULT_GLOBAL_RESPONSES = [
    {
        id: "global_bom_dia",
        trigger: "bom dia",
        matchType: "starts",
        action: "reply",
        content: "{saudacao}, {user}! {emoji_saudacao} (Agora são {hora})",
        cooldown: 5
    },
    {
        id: "global_boa_tarde",
        trigger: "boa tarde",
        matchType: "starts",
        action: "reply",
        content: "{saudacao}, {user}! {emoji_saudacao} (Agora são {hora})",
        cooldown: 5
    },
    {
        id: "global_boa_noite",
        trigger: "boa noite",
        matchType: "starts",
        action: "reply",
        content: "{saudacao}, {user}! {emoji_saudacao} (Agora são {hora})",
        cooldown: 5
    },
    {
        id: "global_boa_madrugada",
        trigger: "boa madrugada",
        matchType: "exact",
        action: "reply",
        content: "{saudacao}, {user}! {emoji_saudacao} (Agora são {hora})",
        cooldown: 5
    },
    {
        id: "global_salve",
        trigger: "salve",
        matchType: "exact",
        action: "reply",
        content: "Salve, {user}! {saudacao}! Tmj 👊",
        cooldown: 5
    },
    {
        id: "global_oi",
        trigger: "oi",
        matchType: "exact",
        action: "reply",
        content: "Olá, {user}! {saudacao}! {emoji_saudacao} Tudo bem com você? (Agora são {hora})",
        cooldown: 5
    },
    {
        id: "global_ola",
        trigger: "ola",
        matchType: "exact",
        action: "reply",
        content: "Olá, {user}! {saudacao}! {emoji_saudacao} (Agora são {hora})",
        cooldown: 5
    },
    {
        id: "global_olá",
        trigger: "olá",
        matchType: "exact",
        action: "reply",
        content: "Olá, {user}! {saudacao}! {emoji_saudacao} (Agora são {hora})",
        cooldown: 5
    },
    {
        id: "global_que_horas",
        trigger: "que horas sao",
        matchType: "exact",
        action: "reply",
        content: "🕒 Olá, {user}! Agora são exatamente {hora} de {dia_semana}, {data}.",
        cooldown: 5
    },
    {
        id: "global_que_horas_acento",
        trigger: "que horas são",
        matchType: "exact",
        action: "reply",
        content: "🕒 Olá, {user}! Agora são exatamente {hora} de {dia_semana}, {data}.",
        cooldown: 5
    },
    {
        id: "global_certeza",
        trigger: "certeza",
        matchType: "contains",
        action: "react",
        content: "🤔",
        cooldown: 3
    },
    {
        id: "global_garanto",
        trigger: "garanto",
        matchType: "contains",
        action: "react",
        content: "🤔",
        cooldown: 3
    },
    {
        id: "global_to_falando",
        trigger: "to falando",
        matchType: "contains",
        action: "react",
        content: "🤔",
        cooldown: 3
    },
    {
        id: "global_e_vdd",
        trigger: "e vdd",
        matchType: "contains",
        action: "react",
        content: "🤔",
        cooldown: 3
    },
    {
        id: "global_e_verdade",
        trigger: "e verdade",
        matchType: "contains",
        action: "react",
        content: "🤔",
        cooldown: 3
    }
];

const DEFAULT_GLOBAL_DATA = {
    responses: [...DEFAULT_GLOBAL_RESPONSES],
    learnedResponses: [],
    learningEnabled: false,
    staticPhraseSeedVersion: 0
};

let globalCache = null;

function normalizeLearningData(data) {
    return {
        learnedResponses: Array.isArray(data?.learnedResponses) ? [...data.learnedResponses] : [],
        learningEnabled: data?.learningEnabled === true
    };
}

function normalizeGlobalData(data, learningData = data) {
    return {
        ...data,
        responses: Array.isArray(data?.responses) ? [...data.responses] : [],
        ...normalizeLearningData(learningData),
        staticPhraseSeedVersion: Number.isSafeInteger(data?.staticPhraseSeedVersion)
            ? data.staticPhraseSeedVersion
            : 0
    };
}

function seedReZeroResponses(data) {
    if (data.staticPhraseSeedVersion >= REZERO_SEED_VERSION) return false;

    for (const response of data.responses) {
        const matchType = GREETING_RESPONSE_MATCH_TYPES.get(response?.id);
        if (matchType && response.matchType !== matchType) {
            response.matchType = matchType;
        }
    }

    const knownIds = new Set(data.responses.map(item => item?.id).filter(Boolean));
    data.responses.push(...REZERO_RESPONSES.filter(item => !knownIds.has(item.id)));
    data.staticPhraseSeedVersion = REZERO_SEED_VERSION;
    return true;
}

/**
 * Carrega o catálogo global de respostas oficiais.
 */
function loadGlobal() {
    if (globalCache) return globalCache;
    ensureDirectories();

    let parsed;
    let needsSave = false;
    if (!fs.existsSync(GLOBAL_FILE)) {
        const legacyFile = LEGACY_GLOBAL_FILES.find(file => fs.existsSync(file));
        if (legacyFile) {
            try {
                const legacyRaw = fs.readFileSync(legacyFile, "utf8");
                parsed = JSON.parse(legacyRaw);
            } catch (error) {
                console.error(`[AUTOREPO] Não foi possível migrar o catálogo global ${legacyFile}:`, error);
                parsed = DEFAULT_GLOBAL_DATA;
            }
        } else {
            parsed = DEFAULT_GLOBAL_DATA;
        }
        needsSave = true;
    } else {
        try {
            const raw = fs.readFileSync(GLOBAL_FILE, "utf8");
            parsed = JSON.parse(raw);
        } catch (error) {
            console.error(`[AUTOREPO] Não foi possível carregar o catálogo global ${GLOBAL_FILE}:`, error);
            parsed = DEFAULT_GLOBAL_DATA;
            needsSave = true;
        }
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        parsed = DEFAULT_GLOBAL_DATA;
        needsSave = true;
    }

    const hasLegacyLearningData =
        Object.prototype.hasOwnProperty.call(parsed, "learnedResponses") ||
        Object.prototype.hasOwnProperty.call(parsed, "learningEnabled");
    let learningData;

    if (fs.existsSync(LEARNING_FILE)) {
        try {
            const learningRaw = fs.readFileSync(LEARNING_FILE, "utf8");
            const learningParsed = JSON.parse(learningRaw);
            if (!learningParsed || typeof learningParsed !== "object" || Array.isArray(learningParsed)) {
                throw new Error("O arquivo deve conter um objeto JSON.");
            }
            learningData = normalizeLearningData(learningParsed);
        } catch (error) {
            console.error(`[AUTOREPO] Não foi possível carregar o aprendizado ${LEARNING_FILE}:`, error);
            throw error;
        }
    } else {
        learningData = normalizeLearningData(parsed);
        needsSave = true;
    }

    const normalizedData = normalizeGlobalData(parsed, learningData);
    if (seedReZeroResponses(normalizedData) || hasLegacyLearningData) {
        needsSave = true;
    }
    if (needsSave) {
        return saveGlobal(normalizedData);
    }

    globalCache = normalizedData;
    return globalCache;
}

/**
 * Salva o catálogo global de respostas oficiais.
 */
function saveGlobal(data) {
    ensureDirectories();
    const nextGlobalData = normalizeGlobalData(data, data);
    nextGlobalData.staticPhraseSeedVersion = Number.isSafeInteger(data.staticPhraseSeedVersion)
        ? data.staticPhraseSeedVersion
        : REZERO_SEED_VERSION;
    const globalFileData = { ...nextGlobalData };
    delete globalFileData.learnedResponses;
    delete globalFileData.learningEnabled;

    const learningFileData = normalizeLearningData(nextGlobalData);
    fs.writeFileSync(LEARNING_FILE, JSON.stringify(learningFileData, null, 4), "utf8");
    fs.writeFileSync(GLOBAL_FILE, JSON.stringify(globalFileData, null, 4), "utf8");
    globalCache = nextGlobalData;
    return globalCache;
}

/**
 * Carrega a configuração local do grupo.
 */
function loadGroup(message) {
    const key = getChatKey(message);
    if (!key) return null;

    ensureDirectories();
    const filePath = path.join(GROUPS_DIR, key);

    if (!fs.existsSync(filePath)) {
        return {
            enabled: false,
            useGlobal: true,
            learningEnabled: false,
            audioEnabled: false,
            responses: []
        };
    }

    try {
        const raw = fs.readFileSync(filePath, "utf8");
        const parsed = JSON.parse(raw);
        return {
            enabled: parsed.enabled === true,
            useGlobal: parsed.useGlobal !== false,
            learningEnabled: parsed.learningEnabled === true,
            audioEnabled: parsed.audioEnabled === true,
            responses: Array.isArray(parsed.responses) ? parsed.responses : []
        };
    } catch {
        return {
            enabled: false,
            useGlobal: true,
            learningEnabled: false,
            audioEnabled: false,
            responses: []
        };
    }
}

/**
 * Salva a configuração local do grupo.
 */
function saveGroup(message, data) {
    const key = getChatKey(message);
    if (!key) return false;

    ensureDirectories();
    const filePath = path.join(GROUPS_DIR, key);

    const payload = {
        enabled: data.enabled === true,
        useGlobal: data.useGlobal !== false,
        learningEnabled: data.learningEnabled === true,
        audioEnabled: data.audioEnabled === true,
        responses: Array.isArray(data.responses) ? data.responses : []
    };

    fs.writeFileSync(filePath, JSON.stringify(payload, null, 4), "utf8");
    return true;
}

/**
 * Normaliza o texto para comparação (remover acentos, espaços extras, minúsculas).
 */
function normalizeText(text) {
    if (!text || typeof text !== "string") return "";
    return text
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim()
        .replace(/\s+/g, " ");
}

/**
 * Verifica se o texto da mensagem casa com o gatilho.
 */
function matchTrigger(messageText, triggerText, matchType = "exact") {
    const normMsg = normalizeText(messageText);
    const normTrig = normalizeText(triggerText);

    if (!normMsg || !normTrig) return false;

    if (matchType === "exact") {
        return normMsg === normTrig;
    }

    if (matchType === "starts") {
        return normMsg.startsWith(normTrig);
    }

    if (matchType === "ends") {
        return normMsg.endsWith(normTrig);
    }

    if (matchType === "contains") {
        // Se for contém, verifica se a palavra/frase está presente
        if (normMsg === normTrig) return true;
        const escaped = normTrig.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const regex = new RegExp(`(^|\\s|[.,!?;:])(${escaped})($|\\s|[.,!?;:])`, "i");
        return regex.test(normMsg) || normMsg.includes(normTrig);
    }

    return false;
}

const MATCH_PRIORITY = {
    exact: 3,
    starts: 2,
    ends: 2,
    contains: 1
};

function findBestMatchGroups(text, responses) {
    let bestScore = null;
    let candidates = [];

    for (const item of responses) {
        if (!item || !item.trigger || !item.content) continue;
        const matchType = item.matchType || "exact";
        if (!matchTrigger(text, item.trigger, matchType)) continue;

        const score = [MATCH_PRIORITY[matchType] || 0, normalizeText(item.trigger).length];
        if (!bestScore || score[0] > bestScore[0] ||
            (score[0] === bestScore[0] && score[1] > bestScore[1])) {
            bestScore = score;
            candidates = [item];
        } else if (score[0] === bestScore[0] && score[1] === bestScore[1]) {
            candidates.push(item);
        }
    }

    const groups = new Map();
    for (const item of candidates) {
        const key = `${item.matchType || "exact"}:${normalizeText(item.trigger)}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(item);
    }

    return [...groups.values()];
}

function chooseRandomMatch(groups, isEligible = () => true) {
    const availableGroups = groups
        .map(group => group.filter(isEligible))
        .filter(group => group.length);
    if (!availableGroups.length) return null;

    const selectedGroup = availableGroups[Math.floor(Math.random() * availableGroups.length)];
    return selectedGroup[Math.floor(Math.random() * selectedGroup.length)];
}

function findBestMatch(text, responses, isEligible) {
    return chooseRandomMatch(findBestMatchGroups(text, responses), isEligible);
}

function normalizeMediaType(media) {
    const type = String(media?.type || "").toLowerCase();
    if (["image", "photo", "picture"].includes(type)) return "image";
    if (["video", "gif", "animation"].includes(type)) return "video";
    if (["audio", "voice", "music"].includes(type)) return "audio";
    if (type === "sticker") return "sticker";
    if (["file", "document"].includes(type)) return "file";
    return null;
}

function getLearnedTrigger(kind, trigger) {
    return kind === "text" ? normalizeText(trigger) : "";
}

function recordLearnedResponse(data, { kind, trigger, content }) {
    const cleanContent = String(content || "").trim();
    const triggerKey = getLearnedTrigger(kind, trigger);
    if (!cleanContent || !["text", "image", "video", "audio", "file", "sticker"].includes(kind) ||
        (kind === "text" && !triggerKey)) {
        return false;
    }

    let learned = data.learnedResponses.find(item =>
        item.kind === kind && getLearnedTrigger(item.kind, item.trigger) === triggerKey
    );
    if (!learned) {
        learned = { kind, trigger: kind === "text" ? String(trigger).trim() : "", responses: [] };
        data.learnedResponses.push(learned);
    }

    let response = learned.responses.find(item => item.content === cleanContent);
    if (response) {
        response.uses = (Number(response.uses) || 0) + 1;
    } else {
        learned.responses.push({ content: cleanContent, uses: 1 });
    }
    return true;
}

function findLearnedResponse(data, kind, trigger) {
    const triggerKey = getLearnedTrigger(kind, trigger);
    const learned = data.learnedResponses.find(item =>
        item.kind === kind && getLearnedTrigger(item.kind, item.trigger) === triggerKey
    );
    if (!learned?.responses?.length) return null;

    const candidates = learned.responses.filter(item => item?.content);
    const totalWeight = candidates.reduce((sum, item) => sum + Math.min(Math.max(1, Number(item.uses) || 1), 5), 0);
    let choice = Math.random() * totalWeight;
    for (const response of candidates) {
        choice -= Math.min(Math.max(1, Number(response.uses) || 1), 5);
        if (choice < 0) return response;
    }
    return candidates[candidates.length - 1] || null;
}

function addMentionName(mentionNames, id, name) {
    const cleanName = String(name || "").trim().replace(/^@/, "");
    if (!id || !cleanName) return;
    const key = String(id);
    mentionNames.set(key, cleanName);
    const numericId = key.replace(/\D/g, "");
    if (numericId) mentionNames.set(numericId, cleanName);
}

function normalizeLearnedResponseMentions(message, content) {
    const mentionNames = new Map();
    for (const mention of message?.mentionedUsers || []) {
        addMentionName(mentionNames, mention?.id, mention?.name || mention?.displayName || mention?.username);
    }

    const discordUsers = message?.raw?.mentions?.users;
    if (discordUsers && typeof discordUsers.values === "function") {
        for (const user of discordUsers.values()) {
            const member = message.raw.mentions.members?.get?.(String(user.id));
            addMentionName(
                mentionNames,
                user.id,
                member?.displayName || user.globalName || user.username
            );
        }
    }

    const telegramEntities = message?.raw?.message?.entities || message?.raw?.message?.caption_entities || [];
    for (const entity of telegramEntities) {
        if (entity.type !== "text_mention" || !entity.user) continue;
        const name = [entity.user.first_name, entity.user.last_name].filter(Boolean).join(" ") ||
            entity.user.username;
        addMentionName(mentionNames, entity.user.id, name);
    }

    const centralAccounts = message?.functions?.centralAccounts || global.centralAccounts;
    if (typeof centralAccounts?.findByPlatform === "function") {
        for (const id of message?.mentionedJids || []) {
            const rawId = String(id);
            const numericId = rawId.replace(/\D/g, "");
            const candidates = [...new Set([rawId, numericId, numericId ? `${numericId}@s.whatsapp.net` : ""])]
                .filter(Boolean);
            for (const candidate of candidates) {
                const account = centralAccounts.findByPlatform(message.platform, candidate);
                if (!account) continue;
                const platformAccount = account.platformAccounts?.find(item =>
                    item.platform === message.platform &&
                    candidates.includes(String(item.platformId))
                );
                addMentionName(
                    mentionNames,
                    rawId,
                    account.name || platformAccount?.displayName || platformAccount?.username
                );
                break;
            }
        }
    }

    return String(content || "").replace(/<@!?(\d+)>|@(\d{5,20})(?=\b)/g, (match, discordId, phoneId) => {
        const name = mentionNames.get(discordId || phoneId);
        return name ? `@${name}` : match;
    });
}

function recordReplyToData(data, message, chatLearningEnabled = message?.chatLearningEnabled) {
    const quoted = message?.quoted;
    if (!data.learningEnabled || chatLearningEnabled !== true || !quoted || quoted.fromMe || quoted.isBot ||
        (quoted.userId && String(quoted.userId) === String(message.botId)) ||
        message.isCommand || message.isPrivate || message.isCommunity) {
        return false;
    }

    const content = normalizeLearnedResponseMentions(message, message.text).trim();
    if (!content) return false;

    const quotedText = String(quoted.text || "").trim();
    const kind = quotedText ? "text" : normalizeMediaType(quoted.media);
    if (!kind) return false;

    const saved = recordLearnedResponse(data, {
        kind,
        trigger: quotedText,
        content
    });
    return saved;
}

function learnFromReply(message) {
    const data = loadGlobal();
    if (!data.learningEnabled) return false;
    const groupConfig = loadGroup(message);
    if (!groupConfig?.learningEnabled) return false;
    const saved = recordReplyToData(data, message, groupConfig.learningEnabled);
    if (saved) saveGlobal(data);
    return saved;
}

function setGlobalLearningEnabled(enabled) {
    const data = loadGlobal();
    data.learningEnabled = enabled === true;
    saveGlobal(data);
    return data.learningEnabled;
}

function removeGlobalLearnedTrigger(kind, trigger) {
    const data = loadGlobal();
    const triggerKey = getLearnedTrigger(kind, trigger);
    const initialLength = data.learnedResponses.length;
    data.learnedResponses = data.learnedResponses.filter(item =>
        item.kind !== kind || getLearnedTrigger(item.kind, item.trigger) !== triggerKey
    );
    const removed = data.learnedResponses.length !== initialLength;
    if (removed) saveGlobal(data);
    return removed;
}

function clearLearnedResponses(data) {
    const learnedResponses = Array.isArray(data.learnedResponses) ? data.learnedResponses : [];
    const cleared = {
        triggers: learnedResponses.length,
        responses: learnedResponses.reduce(
            (total, item) => total + (Array.isArray(item.responses) ? item.responses.length : 0),
            0
        )
    };
    data.learnedResponses = [];
    return cleared;
}

/**
 * Extrai o nome do usuário com suporte a WhatsApp, Discord e Telegram.
 */
function extractUserName(message) {
    if (!message) return "usuário";

    const candidates = [
        message.username,
        message.displayName,
        message.pushName,
        message.name,
        message.sender?.name,
        message.sender?.username,
        message.sender?.displayName,
        message.sender?.pushName,
        message.author?.displayName,
        message.author?.globalName,
        message.author?.username,
        message.member?.displayName,
        message.member?.nickname,
        message.raw?.pushName,
        message.raw?.notify,
        message.raw?.author?.displayName,
        message.raw?.author?.username,
        message.raw?.from?.first_name,
        message.raw?.from?.username
    ];

    for (const cand of candidates) {
        if (typeof cand === "string" && cand.trim()) {
            return cand.trim();
        }
    }

    if (message.userId && typeof message.userId === "string") {
        const num = message.userId.split("@")[0].replace(/[^0-9]/g, "");
        if (num) return `@${num}`;
    }

    return "usuário";
}

/**
 * Substitui placeholders dinâmicos no texto da resposta.
 */
function renderContent(template, message) {
    if (!template || typeof template !== "string") return "";

    const botName = typeof configFn?.getBotName === "function" ? configFn.getBotName() : "Sat Bot";
    const userName = extractUserName(message);
    const chatName = message.chatName || message.groupName || message.serverName || message.raw?.chat?.title || "grupo";

    let timeShort = "";
    let timeFull = "";
    let dateStr = "";
    let weekdayStr = "";
    let saudacao = "Olá";
    let emojiSaudacao = "✨";

    try {
        const tz = typeof configFn?.getTimezone === "function" ? configFn.getTimezone() : "America/Sao_Paulo";
        const now = new Date();
        timeShort = new Intl.DateTimeFormat("pt-BR", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(now);
        timeFull = new Intl.DateTimeFormat("pt-BR", { timeZone: tz, hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(now);
        dateStr = new Intl.DateTimeFormat("pt-BR", { timeZone: tz, day: "2-digit", month: "2-digit", year: "numeric" }).format(now);
        weekdayStr = new Intl.DateTimeFormat("pt-BR", { timeZone: tz, weekday: "long" }).format(now);

        const hourNum = parseInt(new Intl.DateTimeFormat("pt-BR", { timeZone: tz, hour: "numeric", hour12: false }).format(now), 10);
        if (hourNum >= 5 && hourNum < 12) {
            saudacao = "Bom dia";
            emojiSaudacao = "☀️";
        } else if (hourNum >= 12 && hourNum < 18) {
            saudacao = "Boa tarde";
            emojiSaudacao = "⛅";
        } else if (hourNum >= 18 && hourNum <= 23) {
            saudacao = "Boa noite";
            emojiSaudacao = "🌙";
        } else {
            saudacao = "Boa madrugada";
            emojiSaudacao = "🌌";
        }
    } catch {
        timeShort = "";
        timeFull = "";
        dateStr = "";
        weekdayStr = "";
        saudacao = "Olá";
        emojiSaudacao = "✨";
    }

    return template
        .replace(/\{user\}/gi, userName)
        .replace(/\{usuario\}/gi, userName)
        .replace(/\{usuário\}/gi, userName)
        .replace(/\{nome\}/gi, userName)
        .replace(/\{mention\}/gi, userName)
        .replace(/\{bot\}/gi, botName)
        .replace(/\{chat\}/gi, chatName)
        .replace(/\{grupo\}/gi, chatName)
        .replace(/\{servidor\}/gi, chatName)
        .replace(/\{hora\}/gi, timeShort)
        .replace(/\{horario\}/gi, timeShort)
        .replace(/\{horário\}/gi, timeShort)
        .replace(/\{horas\}/gi, timeFull)
        .replace(/\{hora_completa\}/gi, timeFull)
        .replace(/\{data\}/gi, dateStr)
        .replace(/\{data_hora\}/gi, `${dateStr} ${timeShort}`)
        .replace(/\{datahora\}/gi, `${dateStr} ${timeShort}`)
        .replace(/\{semana\}/gi, weekdayStr)
        .replace(/\{dia_semana\}/gi, weekdayStr)
        .replace(/\{saudacao\}/gi, saudacao)
        .replace(/\{saudação\}/gi, saudacao)
        .replace(/\{emoji_saudacao\}/gi, emojiSaudacao)
        .replace(/\{emoji_saudação\}/gi, emojiSaudacao);
}

/**
 * Verifica e aplica cooldown para o gatilho no chat.
 */
function checkAndApplyCooldown(chatKey, triggerId, cooldownSeconds = 5) {
    const key = `${chatKey}:${triggerId}`;
    const now = Date.now();
    const expiresAt = cooldownCache.get(key) || 0;

    if (now < expiresAt) {
        return false; // Em cooldown
    }

    const duration = Math.max(1, Number(cooldownSeconds) || 5) * 1000;
    cooldownCache.set(key, now + duration);

    // Limpa registros antigos periodicamente
    if (cooldownCache.size > 2000) {
        for (const [k, exp] of cooldownCache.entries()) {
            if (now > exp) cooldownCache.delete(k);
        }
    }

    return true;
}

function isCooldownActive(chatKey, triggerId) {
    const key = `${chatKey}:${triggerId}`;
    return Date.now() < (cooldownCache.get(key) || 0);
}

/**
 * Busca a melhor resposta para uma mensagem no chat atual.
 * Prioridade: Resposta Local do Grupo > Resposta Global.
 */
function findMatchingResponse(message, text) {
    if (typeof text !== "string") return null;
    if (message.isPrivate || message.isCommunity) return null;

    const chatKey = getChatKey(message);
    if (!chatKey) return null;

    const groupConfig = loadGroup(message);
    if (!groupConfig || groupConfig.enabled === false) {
        return null; // Autoresposta desativada no grupo
    }

    const localGroups = findBestMatchGroups(text, groupConfig.responses || []);
    if (localGroups.length) {
        const localMatch = chooseRandomMatch(
            localGroups,
            item => !isCooldownActive(chatKey, item.id || item.trigger)
        );
        if (!localMatch) return null;
        if (!checkAndApplyCooldown(chatKey, localMatch.id || localMatch.trigger, localMatch.cooldown || 5)) {
            return null;
        }
        return {
            scope: "local",
            action: localMatch.action === "react" ? "react" : "reply",
            content: localMatch.action === "react" ? localMatch.content : renderContent(localMatch.content, message),
            reaction: localMatch.reaction || null,
            rawItem: localMatch
        };
    }

    // 2. Se não encontrou local e o grupo permite globais, testa as respostas globais do catálogo oficial
    if (groupConfig.useGlobal !== false) {
        const globalData = loadGlobal();
        const globalGroups = text ? findBestMatchGroups(text, globalData.responses || []) : [];
        if (globalGroups.length) {
            const globalMatch = chooseRandomMatch(
                globalGroups,
                item => !isCooldownActive(chatKey, `global_${item.id || item.trigger}`)
            );
            if (!globalMatch) return null;
            if (!checkAndApplyCooldown(chatKey, `global_${globalMatch.id || globalMatch.trigger}`, globalMatch.cooldown || 5)) {
                return null;
            }
            return {
                scope: "global",
                action: globalMatch.action === "react" ? "react" : "reply",
                content: globalMatch.action === "react" ? globalMatch.content : renderContent(globalMatch.content, message),
                reaction: globalMatch.reaction || null,
                rawItem: globalMatch
            };
        }

        const kind = text ? "text" : normalizeMediaType(message.media);
        if (kind) {
            const learned = findLearnedResponse(globalData, kind, text);
            if (learned && checkAndApplyCooldown(chatKey, `learned_${kind}_${text || kind}`, 5)) {
                return {
                    scope: "learned",
                    action: "reply",
                    content: renderContent(learned.content, message),
                    reaction: null,
                    rawItem: learned
                };
            }
        }
    }

    return null;
}

/**
 * Adiciona uma resposta local, mantendo respostas alternativas para o mesmo gatilho.
 */
function addGroupResponse(message, { trigger, action = "reply", content, matchType = "exact", cooldown = 5 }) {
    const config = loadGroup(message);
    if (!config) return false;

    const normTrigger = String(trigger || "").trim();
    if (!normTrigger || !content) return false;

    const id = `local_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newEntry = {
        id,
        trigger: normTrigger,
        matchType: ["exact", "contains", "starts", "ends"].includes(matchType) ? matchType : "exact",
        action: action === "react" ? "react" : "reply",
        content: String(content).trim(),
        cooldown: Math.max(1, Number(cooldown) || 5)
    };

    const existing = (config.responses || []).find(item =>
        normalizeText(item.trigger) === normalizeText(normTrigger) &&
        item.matchType === newEntry.matchType &&
        item.action === newEntry.action &&
        item.content === newEntry.content
    );
    if (existing) return existing;
    config.responses = [...(config.responses || []), newEntry];

    saveGroup(message, config);
    return newEntry;
}

/**
 * Remove uma resposta local do grupo pelo gatilho ou ID.
 */
function removeGroupResponse(message, triggerOrId) {
    const config = loadGroup(message);
    if (!config || !Array.isArray(config.responses)) return false;

    const search = normalizeText(triggerOrId);
    const initialLen = config.responses.length;

    config.responses = config.responses.filter(item => {
        return item.id !== triggerOrId && normalizeText(item.trigger) !== search;
    });

    if (config.responses.length !== initialLen) {
        saveGroup(message, config);
        return true;
    }

    return false;
}

/**
 * Limpa todas as respostas locais do grupo.
 */
function clearGroupResponses(message) {
    const config = loadGroup(message);
    if (!config) return false;

    config.responses = [];
    saveGroup(message, config);
    return true;
}

/**
 * Adiciona uma resposta global oficial, mantendo respostas alternativas para o mesmo gatilho.
 */
function addGlobalResponse({ trigger, action = "reply", content, matchType = "exact", cooldown = 5 }) {
    const globalData = loadGlobal();
    const normTrigger = String(trigger || "").trim();
    if (!normTrigger || !content) return false;

    const id = `global_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newEntry = {
        id,
        trigger: normTrigger,
        matchType: ["exact", "contains", "starts", "ends"].includes(matchType) ? matchType : "exact",
        action: action === "react" ? "react" : "reply",
        content: String(content).trim(),
        cooldown: Math.max(1, Number(cooldown) || 5)
    };

    const existing = (globalData.responses || []).find(item =>
        normalizeText(item.trigger) === normalizeText(normTrigger) &&
        item.matchType === newEntry.matchType &&
        item.action === newEntry.action &&
        item.content === newEntry.content
    );
    if (existing) return existing;
    globalData.responses.push(newEntry);

    saveGlobal(globalData);
    return newEntry;
}

/**
 * Remove uma resposta global oficial (apenas SU).
 */
function removeGlobalResponse(triggerOrId) {
    const globalData = loadGlobal();
    if (!Array.isArray(globalData.responses)) return false;

    const search = normalizeText(triggerOrId);
    const initialLen = globalData.responses.length;

    globalData.responses = globalData.responses.filter(item => {
        return item.id !== triggerOrId && normalizeText(item.trigger) !== search;
    });

    if (globalData.responses.length !== initialLen) {
        saveGlobal(globalData);
        return true;
    }

    return false;
}

module.exports = {
    getChatKey,
    loadGlobal,
    saveGlobal,
    loadGroup,
    saveGroup,
    findMatchingResponse,
    seedReZeroResponses,
    addGroupResponse,
    removeGroupResponse,
    clearGroupResponses,
    addGlobalResponse,
    removeGlobalResponse,
    renderContent,
    matchTrigger,
    findBestMatch,
    recordLearnedResponse,
    findLearnedResponse,
    normalizeLearnedResponseMentions,
    recordReplyToData,
    learnFromReply,
    setGlobalLearningEnabled,
    removeGlobalLearnedTrigger,
    clearLearnedResponses,
    normalizeText
};
