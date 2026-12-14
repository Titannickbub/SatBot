const fs = require("fs");
const path = require("path");
const economy = require("./economy");
const { levelForXp } = require("./levelProgression");

const dataDir = path.join(__dirname, "..", "settings", "xp");

function scopeId(message) {
    const scope = economy.getScope(message);
    if (!scope) return null;
    return `${scope.platform}_${scope.id}`;
}

function filePath(message) {
    const id = scopeId(message);
    return id ? path.join(dataDir, `${id.replace(/[\\/:*?"<>|]/g, "_")}.json`) : null;
}

function normalizeDate(value) {
    if (value === null || value === undefined || value === "") return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function getCreationDate(target) {
    try {
        const birthtimeMs = fs.statSync(target).birthtimeMs;
        if (Number.isFinite(birthtimeMs) && birthtimeMs > 0) {
            return new Date(birthtimeMs).toISOString();
        }
    } catch {
        // O arquivo será criado novamente com a data atual.
    }
    return new Date().toISOString();
}

function defaultData(message) {
    const scope = economy.getScope(message);
    return {
        platform: scope.platform,
        chatId: String(scope.id),
        groupName: scope.name,
        enabled: false,
        createdAt: new Date().toISOString(),
        resetAt: null,
        levelUp: {
            muted: false,
            chatId: null,
            threadId: null
        },
        users: {}
    };
}

function load(message) {
    const target = filePath(message);
    if (!target) return null;
    fs.mkdirSync(dataDir, { recursive: true });
    if (!fs.existsSync(target)) return defaultData(message);

    try {
        const data = JSON.parse(fs.readFileSync(target, "utf8"));
        return {
            ...defaultData(message),
            ...data,
            createdAt: normalizeDate(data.createdAt) || getCreationDate(target),
            resetAt: normalizeDate(data.resetAt),
            levelUp: { ...defaultData(message).levelUp, ...(data.levelUp || {}) },
            users: data.users && typeof data.users === "object" ? data.users : {}
        };
    } catch (error) {
        console.error("[xp] Erro ao carregar dados:", error);
        return defaultData(message);
    }
}

function save(message, data) {
    const target = filePath(message);
    if (!target) return false;
    fs.mkdirSync(dataDir, { recursive: true });
    const temporary = `${target}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(data, null, 2), "utf8");
    if (fs.existsSync(target)) fs.rmSync(target, { force: true });
    fs.renameSync(temporary, target);
    return true;
}

function getUser(data, message) {
    const id = String(message.userId || "");
    if (!id) return null;
    if (!data.users[id]) {
        data.users[id] = {
            userId: id,
            xp: 0,
            username: message.username || null,
            displayName: message.displayName || message.name || null
        };
    }
    const user = data.users[id];
    user.username = message.username || user.username;
    user.displayName = message.displayName || message.name || user.displayName;
    return user;
}

async function grantRpgAscension(message, previousLevel, currentLevel) {
    if (currentLevel <= previousLevel) return;
    const rpgGroupStore = message.functions?.rpgGroupStore || global.rpgGroupStore;
    const centralAccounts = message.functions?.centralAccounts || global.centralAccounts;
    if (!rpgGroupStore || !centralAccounts) return;
    if (!rpgGroupStore.isEnabled(message)) return;
    const centralId = message.centralAccountId ||
        centralAccounts.findByPlatform(message.platform, message.userId)?.id;
    if (!centralId) return;

    const groupKey = rpgGroupStore.getGroupKey(message);
    await rpgGroupStore.forScope(groupKey).updateRpgProfile(centralId, profile => {
        const rewardIds = new Set(profile.ascensionRewardIds || []);
        for (let level = previousLevel + 1; level <= currentLevel; level += 1) {
            const rewardId = `local-xp-level:${message.platform}:${message.userId}:${level}`;
            if (!rewardIds.has(rewardId)) {
                profile.ascensao += 1;
                rewardIds.add(rewardId);
            }
        }
        profile.ascensionRewardIds = [...rewardIds];
        return profile;
    });
}

function ranking(message) {
    const data = load(message);
    if (!data) return [];
    return Object.values(data.users)
        .sort((a, b) => b.xp - a.xp || String(a.userId).localeCompare(String(b.userId)));
}

function position(message, userId) {
    const index = ranking(message).findIndex(user => String(user.userId) === String(userId));
    return index === -1 ? null : index + 1;
}

function findUser(message, identifier) {
    const data = load(message);
    if (!data || identifier === null || identifier === undefined) return null;
    const normalized = String(identifier).trim().replace(/^@/, "").toLowerCase();
    if (!normalized) return null;

    return Object.values(data.users).find(user =>
        [user.userId, user.username, user.displayName]
            .filter(Boolean)
            .some(value => String(value).replace(/^@/, "").toLowerCase() === normalized)
    ) || null;
}

function getUserById(message, userId) {
    const data = load(message);
    if (!data || userId === null || userId === undefined) return null;
    const user = data.users[String(userId)];
    return user && typeof user === "object" ? user : null;
}

function resetUser(message, userId) {
    const data = load(message);
    if (!data || !userId) return null;
    const user = data.users[String(userId)];
    if (!user || typeof user !== "object") return null;
    const previousXp = Math.max(0, Number(user.xp) || 0);
    user.xp = 0;
    data.resetAt = new Date().toISOString();
    save(message, data);
    return { ...user, previousXp };
}

function resetAll(message) {
    const data = load(message);
    if (!data) return null;
    const users = Object.values(data.users);
    const count = users.length;
    for (const user of users) {
        if (user && typeof user === "object") user.xp = 0;
    }
    data.resetAt = new Date().toISOString();
    save(message, data);
    return count;
}

function adjustXp(message, target, amount, operation) {
    const data = load(message);
    if (!data || !target) return null;
    const user = data.users[String(target.userId)];
    if (!user || typeof user !== "object") return null;

    const previousXp = Math.max(0, Number(user.xp) || 0);
    if (operation === "set") {
        user.xp = amount;
    } else if (operation === "add") {
        user.xp = previousXp + amount;
    } else {
        user.xp = Math.max(0, previousXp - amount);
    }
    save(message, data);
    return {
        previousXp,
        xp: user.xp,
        user
    };
}

async function addMessageXp(message) {
    const data = load(message);
    if (!data || !data.enabled || !message.userId) return null;
    const user = getUser(data, message);
    const before = levelForXp(user.xp);
    user.xp += 1;
    const after = levelForXp(user.xp);
    save(message, data);
    const reward = after.level > before.level
        ? require("./economy").rewardLevelUp(message, after.level, after.level - before.level)
        : null;
    await grantRpgAscension(message, before.level, after.level);
    return {
        user,
        levelUp: after.level > before.level,
        level: after.level,
        config: data.levelUp,
        reward
    };
}

async function addActivityXp(message, activity, result) {
    const economy = require("./economy");
    const data = load(message);
    if (!data || !data.enabled || !message.userId) return null;

    const amount = activityXp(activity, result);
    if (amount <= 0) return { amount: 0, levelUp: false };

    const user = getUser(data, message);
    const before = levelForXp(user.xp);
    user.xp += amount;
    const after = levelForXp(user.xp);
    save(message, data);
    await grantRpgAscension(message, before.level, after.level);
    const outcome = {
        amount,
        user,
        levelUp: after.level > before.level,
        level: after.level,
        reward: after.level > before.level
            ? economy.rewardLevelUp(message, after.level, after.level - before.level)
            : null
    };
    if (outcome.levelUp) await notifyLevelUp(message, outcome.level, data.levelUp, outcome.reward);
    return outcome;
}

async function addRewardXp(message, amount, rewardId) {
    if (!message?.userId || !economy.getScope(message)) {
        throw new Error("Não foi possível identificar o usuário ou grupo para conceder XP.");
    }
    if (!Number.isSafeInteger(amount) || amount <= 0) {
        throw new Error("A quantidade de XP deve ser um inteiro positivo.");
    }
    if (typeof rewardId !== "string" || !rewardId) {
        throw new Error("O identificador da recompensa de XP é inválido.");
    }

    const data = load(message);
    if (!data) throw new Error("Não foi possível carregar o XP local deste grupo.");
    const user = getUser(data, message);
    if (!Array.isArray(user.rpgRewardIds)) user.rpgRewardIds = [];
    if (user.rpgRewardIds.includes(rewardId)) {
        const progress = levelForXp(user.xp);
        return {
            amount,
            previousXp: user.xp,
            xp: user.xp,
            previousLevel: progress.level,
            level: progress.level,
            levelUps: 0,
            alreadyApplied: true,
            user
        };
    }

    const previousXp = Math.max(0, Number(user.xp) || 0);
    const totalXp = previousXp + amount;
    if (!Number.isSafeInteger(totalXp)) {
        throw new Error("O XP local ultrapassou o limite permitido.");
    }
    const previousLevel = levelForXp(previousXp).level;
    const progress = levelForXp(totalXp);
    user.xp = totalXp;
    user.rpgRewardIds.push(rewardId);
    save(message, data);

    const levelUps = Math.max(0, progress.level - previousLevel);
    const reward = levelUps
        ? require("./economy").rewardLevelUp(message, progress.level, levelUps)
        : null;
    await grantRpgAscension(message, previousLevel, progress.level);
    return {
        amount,
        previousXp,
        xp: totalXp,
        previousLevel,
        level: progress.level,
        levelUps,
        reward,
        alreadyApplied: false,
        user
    };
}

async function notifyLevelUp(message, level, config, reward = null) {
    if (config.muted) return;
    const send = require("./send");
    const chatId = config.chatId || message.chatId;
    const threadId = config.chatId ? config.threadId : message.threadId;
    const name = message.displayName || message.username || message.name || message.userId;
    const rewardLines = [];
    if (reward) {
        rewardLines.push(`💷 Recompensa: ${economy.formatMoney(reward.amount)}`);
        if (reward.monochromesGranted > 0) {
            rewardLines.push(`🎟️ Monocromos de Busca Especializada: +${reward.monochromesGranted} (total: ${reward.monochromes})`);
        }
    }
    const rewardText = rewardLines.length ? `\n${rewardLines.join("\n")}` : "";
    let text;
    let options;
    if (message.platform === "discord") {
        text = `🎉 <@${message.userId}> alcançou o nível ${level} no rank XP!${rewardText}`;
        options = { allowedMentions: { users: [String(message.userId)] } };
    } else if (message.platform === "telegram") {
        const escapedName = String(name).replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[character]);
        text = `🎉 <a href="tg://user?id=${encodeURIComponent(String(message.userId))}">${escapedName}</a> alcançou o nível ${level} no rank XP!${rewardText}`;
        options = { parse_mode: "HTML" };
    } else if (message.platform === "whatsapp") {
        text = `🎉 @${name} alcançou o nível ${level} no rank XP!${rewardText}`;
        options = [String(message.userId)];
    } else {
        text = `🎉 ${name} alcançou o nível ${level} no rank XP!${rewardText}`;
    }
    try {
        await send.text(message.platform, chatId, threadId, text, options);
    } catch (error) {
        console.error("[xp] Não foi possível enviar aviso de level-up:", error);
    }
}

function activityXp(activity, result) {
    if (!result) return 0;

    if (activity === "work") {
        if (!result.worked) return 0;
        if (result.outcome === "bonus") return 10;
        if (result.outcome === "bad") return 2;
        return 5;
    }

    if (activity === "fishing" || activity === "mining") {
        const completed = activity === "fishing" ? result.fished : result.mined;
        if (!completed) return 0;
        if (result.type === "good") return 10;
        if (result.type === "bad" || result.type === "trash") return 2;
        return 5;
    }

    if (activity === "robbery") {
        if (!["partial", "total", "failed", "caught", "lawsuit", "shield"].includes(result.outcome)) {
            return 0;
        }
        if (result.outcome === "total") return 10;
        if (result.outcome === "partial") return 5;
        return 2;
    }

    return 0;
}

function configure(message, changes) {
    const data = load(message);
    if (!data) return null;
    if (Object.prototype.hasOwnProperty.call(changes, "enabled")) data.enabled = changes.enabled;
    if (Object.prototype.hasOwnProperty.call(changes, "muted")) data.levelUp.muted = changes.muted;
    if (Object.prototype.hasOwnProperty.call(changes, "chatId")) {
        data.levelUp.chatId = changes.chatId;
        data.levelUp.threadId = changes.threadId || null;
    }
    save(message, data);
    return data;
}

function refreshNames(message) {
    const target = filePath(message);
    if (!target || !fs.existsSync(target)) return false;
    const scope = economy.getScope(message);
    if (!scope) return false;
    try {
        JSON.parse(fs.readFileSync(target, "utf8"));
    } catch (error) {
        console.error(`[xp] Não foi possível atualizar nomes em ${target}:`, error);
        return false;
    }
    const data = load(message);
    let changed = false;
    if (scope.name && data.groupName !== scope.name) {
        data.groupName = scope.name;
        changed = true;
    }
    const user = data.users[String(message.userId)];
    if (user) {
        if (message.username && user.username !== message.username) {
            user.username = message.username;
            changed = true;
        }
        const displayName = message.displayName || message.name;
        if (displayName && user.displayName !== displayName) {
            user.displayName = displayName;
            changed = true;
        }
    }
    return changed ? save(message, data) : false;
}

module.exports = {
    load,
    save,
    ranking,
    position,
    findUser,
    getUserById,
    resetUser,
    resetAll,
    adjustXp,
    addRewardXp,
    levelForXp,
    addMessageXp,
    addActivityXp,
    activityXp,
    notifyLevelUp,
    configure,
    refreshNames,
    getUser,
    scopeId,
    filePath
};
