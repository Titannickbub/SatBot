const defaultRpgGroupStore = require("./rpgGroupStore");
const rpgCatalog = require("./rpgMaker");
const rpgPlayer = require("./rpgPlayer");
const xp = require("./xp");
const economy = require("./economy");
const { isOwner } = require("./owners");

function isAdmin(message) {
    return Boolean(message.sender?.isAdmin || message.sender?.isOwner || isOwner(message));
}

function getContext(message) {
    const rpgGroupStore = message.functions?.rpgGroupStore || global.rpgGroupStore || defaultRpgGroupStore;
    const groupKey = rpgGroupStore.getGroupKey(message);
    const centralAccounts = message.functions?.centralAccounts || global.centralAccounts;
    if (!centralAccounts || typeof centralAccounts.findByPlatform !== "function") {
        throw new Error("O sistema de Contas Centrais não está disponível.");
    }
    const profileStore = rpgGroupStore.forScope(groupKey);
    return { rpgGroupStore, groupKey, centralAccounts, profileStore };
}

function parseNonNegativeInt(value) {
    if (value === undefined || value === null) return null;
    const normalized = String(value).trim();
    if (!/^\d+$/.test(normalized)) return null;
    const parsed = Number(normalized);
    return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

function parseCharacterIds(tokens) {
    const rawItems = [];
    for (const token of tokens || []) {
        for (const part of String(token || "").split(",")) {
            const trimmed = part.trim();
            if (trimmed) rawItems.push(trimmed);
        }
    }
    if (!rawItems.length) return { ids: [], invalid: [] };
    const seen = new Set();
    const ids = [];
    const invalid = [];
    for (const item of rawItems) {
        const parsed = parseNonNegativeInt(item);
        if (parsed === null) {
            invalid.push(item);
            continue;
        }
        if (!seen.has(parsed)) {
            seen.add(parsed);
            ids.push(parsed);
        }
    }
    return { ids, invalid };
}

function isMentionToken(token) {
    const text = String(token || "").trim();
    if (!text) return false;
    return /^<@!?\d+>$/.test(text) ||
        text.startsWith("@") ||
        /@s\.whatsapp\.net$/i.test(text) ||
        /@lid$/i.test(text);
}

function normalizePlatformCandidate(platform, value) {
    const normalized = String(value || "").trim();
    if (!normalized) return "";
    const discordMention = normalized.match(/^<@!?(\d+)>$/);
    if (platform === "discord" && discordMention) return discordMention[1];
    return normalized;
}

function digitsOnly(value) {
    return String(value || "").replace(/\D/g, "");
}

function formatUserLabel(central, fallbackInfo = {}) {
    const platformAccount = (central?.platformAccounts || []).find(
        account => account.platform === fallbackInfo.platform
    );
    return fallbackInfo.displayName ||
        fallbackInfo.username ||
        platformAccount?.displayName ||
        platformAccount?.username ||
        central?.name ||
        fallbackInfo.platformId ||
        central?.id ||
        "usuário";
}

function findCentralByCandidate(centralAccounts, platform, candidate) {
    const raw = String(candidate || "").trim();
    if (!raw) return null;

    const directCentral = typeof centralAccounts.getCentralById === "function"
        ? centralAccounts.getCentralById(raw)
        : null;
    if (directCentral) return { central: directCentral, platformId: raw };

    const normalized = normalizePlatformCandidate(platform, raw);
    const byExact = centralAccounts.findByPlatform(platform, normalized);
    if (byExact) return { central: byExact, platformId: normalized };

    const stripped = normalized.replace(/^@/, "").toLowerCase();
    const targetDigits = platform === "whatsapp" ? digitsOnly(normalized) : "";
    const allCentrals = typeof centralAccounts.getAllCentralAccounts === "function"
        ? centralAccounts.getAllCentralAccounts()
        : [];

    for (const central of allCentrals) {
        const accounts = Array.isArray(central.platformAccounts) ? central.platformAccounts : [];
        for (const account of accounts) {
            if (account.platform !== platform) continue;
            const fields = [account.platformId, account.username, account.displayName]
                .filter(Boolean)
                .map(value => String(value).replace(/^@/, "").toLowerCase());
            if (fields.includes(stripped)) {
                return {
                    central,
                    platformId: account.platformId,
                    username: account.username,
                    displayName: account.displayName
                };
            }
            if (platform === "whatsapp" && targetDigits.length >= 5 && digitsOnly(account.platformId) === targetDigits) {
                return {
                    central,
                    platformId: account.platformId,
                    username: account.username,
                    displayName: account.displayName
                };
            }
        }
    }
    return null;
}

function matchMentionId(message, token) {
    const platform = message.platform;
    const normalized = normalizePlatformCandidate(platform, token);
    const tokenDigits = digitsOnly(normalized);

    if (platform === "discord" && message.raw?.mentions?.users) {
        const mentioned = message.raw.mentions.users.find(user =>
            String(user.id) === normalized ||
            String(user.username || "").toLowerCase() === normalized.replace(/^@/, "").toLowerCase()
        );
        if (mentioned) {
            return {
                platformId: String(mentioned.id),
                username: mentioned.username || null,
                displayName: mentioned.globalName || mentioned.username || null,
                trusted: true
            };
        }
    }

    const mentionedJids = Array.isArray(message.mentionedJids) ? message.mentionedJids : [];
    for (const jid of mentionedJids) {
        const jidStr = String(jid);
        if (jidStr === normalized || (tokenDigits.length >= 5 && digitsOnly(jidStr) === tokenDigits)) {
            return { platformId: jidStr, username: null, displayName: null, trusted: true };
        }
    }

    return null;
}

async function resolveTarget(message, centralAccounts, rawToken = null) {
    const platform = message.platform;
    const candidates = [];

    if (rawToken) {
        const mentionMatch = matchMentionId(message, rawToken);
        if (mentionMatch) candidates.push(mentionMatch);

        const xpUser = xp.findUser(message, rawToken);
        if (xpUser) {
            candidates.push({
                platformId: xpUser.userId,
                username: xpUser.username || null,
                displayName: xpUser.displayName || null,
                trusted: true
            });
        }

        const econAccount = economy.findAccount(message, rawToken);
        if (econAccount) {
            candidates.push({
                platformId: econAccount.userId,
                username: econAccount.username || null,
                displayName: econAccount.displayName || null,
                trusted: true
            });
        }

        // Em WhatsApp, menções @lid/@s.whatsapp.net às vezes não têm o número exato no texto do arg.
        if (!mentionMatch && isMentionToken(rawToken) && Array.isArray(message.mentionedJids) && message.mentionedJids.length === 1) {
            candidates.push({
                platformId: String(message.mentionedJids[0]),
                username: null,
                displayName: null,
                trusted: true
            });
        }

        candidates.push({
            platformId: normalizePlatformCandidate(platform, rawToken),
            username: null,
            displayName: null,
            trusted: false
        });
    } else if (message.quoted?.userId) {
        const quotedId = String(message.quoted.userId);
        const xpUser = xp.findUser(message, quotedId);
        const econAccount = economy.findAccount(message, quotedId);
        candidates.push({
            platformId: quotedId,
            username: xpUser?.username || econAccount?.username || message.quoted.username || null,
            displayName: xpUser?.displayName || econAccount?.displayName || message.quoted.displayName || null,
            trusted: true
        });
    }

    for (const candidate of candidates) {
        const found = findCentralByCandidate(centralAccounts, platform, candidate.platformId);
        if (found) {
            const label = formatUserLabel(found.central, {
                platform,
                platformId: candidate.platformId || found.platformId,
                username: candidate.username || found.username,
                displayName: candidate.displayName || found.displayName
            });
            return { central: found.central, platformId: found.platformId, label };
        }
    }

    const trusted = candidates.find(candidate => candidate.trusted && candidate.platformId);
    if (trusted && typeof centralAccounts.getOrCreateByPlatform === "function") {
        const central = await centralAccounts.getOrCreateByPlatform(platform, trusted.platformId, {
            username: trusted.username,
            displayName: trusted.displayName
        });
        const label = formatUserLabel(central, {
            platform,
            platformId: trusted.platformId,
            username: trusted.username,
            displayName: trusted.displayName
        });
        return { central, platformId: trusted.platformId, label };
    }

    return null;
}

function parseTargetAndIds(message) {
    const args = Array.isArray(message.args) ? message.args : [];
    if (message.quoted?.userId && args.length > 0) {
        const asIds = parseCharacterIds(args);
        if (asIds.invalid.length === 0 && asIds.ids.length > 0) {
            return { rawTarget: null, ...asIds };
        }
    }
    if (args.length < 2) {
        return { rawTarget: args[0] || null, ids: [], invalid: [] };
    }
    return {
        rawTarget: args[0],
        ...parseCharacterIds(args.slice(1))
    };
}

function parseTargetAndAmount(message) {
    const args = Array.isArray(message.args) ? message.args : [];
    if (message.quoted?.userId && args.length === 1) {
        const amount = parseNonNegativeInt(args[0]);
        if (amount !== null) return { rawTarget: null, amount };
    }
    if (args.length < 2) return { rawTarget: null, amount: null };

    const first = args[0];
    const second = args[1];
    const firstAmount = parseNonNegativeInt(first);
    const secondAmount = parseNonNegativeInt(second);

    if (isMentionToken(first) && secondAmount !== null) {
        return { rawTarget: first, amount: secondAmount };
    }
    if (firstAmount !== null && isMentionToken(second)) {
        return { rawTarget: second, amount: firstAmount };
    }
    if (secondAmount !== null) {
        return { rawTarget: first, amount: secondAmount };
    }
    if (firstAmount !== null) {
        return { rawTarget: second, amount: firstAmount };
    }
    return { rawTarget: first, amount: null };
}

function buildCharacterSave(definition, catalog) {
    const characterSave = {
        characterId: definition.id,
        level: 1,
        learnedMoveIds: [],
        forgottenMoveIds: [],
        pendingMoveNoticeIds: []
    };
    rpgPlayer.processAvailableMoves(characterSave, definition, catalog, { notifyPending: false });
    return characterSave;
}

function getCatalog() {
    return rpgCatalog.readCatalog();
}

function formatCharacterLabel(catalog, id) {
    const definition = catalog.personagens.find(entry => entry.id === id);
    return definition ? `${definition.nome} (ID ${id})` : `ID ${id}`;
}

module.exports = {
    isAdmin,
    getContext,
    parseNonNegativeInt,
    parseCharacterIds,
    parseTargetAndIds,
    parseTargetAndAmount,
    resolveTarget,
    buildCharacterSave,
    getCatalog,
    formatCharacterLabel
};
