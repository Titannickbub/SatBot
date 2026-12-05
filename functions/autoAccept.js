const { loadSettings, saveSettings } = require("./groupSettings");

const pendingApprovals = new Map();

function defaultConfig() {
    return {
        enabled: false,
        intervalSeconds: 10,
        maxMembers: 0,
        blockedSymbols: [],
        blockedNames: [],
        schedules: []
    };
}

function getType(message) {
    if (message.platform === "telegram") {
        return message.raw?.chat?.type === "channel" ? "channel" : "group";
    }
    return "group";
}

function getConfig(target) {
    const data = loadSettings(target.platform, String(target.chatId), getType(target));
    return { ...defaultConfig(), ...(data.settings?.autoApprove || {}) };
}

function saveConfig(target, config) {
    const type = getType(target);
    const data = loadSettings(target.platform, String(target.chatId), type);
    data.settings = { ...(data.settings || {}), autoApprove: { ...defaultConfig(), ...config } };
    saveSettings(target.platform, String(target.chatId), type, data, {
        raw: target.raw,
        chatName: target.chatName
    });
    if (data.settings.autoApprove.enabled) {
        setImmediate(() => {
            if (target.platform === "whatsapp" && global.whatsappSock) {
                processWhatsAppPending(global.whatsappSock, String(target.chatId))
                    .catch(error => console.error("[WHATSAPP] Erro ao processar solicitações pendentes:", error));
            } else if (target.platform === "telegram") {
                retryTelegramPending(target)
                    .catch(error => console.error("[TELEGRAM] Erro ao processar solicitações pendentes:", error));
            }
        });
    }
    return data.settings.autoApprove;
}

function normalizeList(values) {
    return [...new Set((Array.isArray(values) ? values : [])
        .map(value => String(value).trim())
        .filter(Boolean))];
}

function parseTime(value) {
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value).trim());
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function isWithinSchedule(config, now = new Date()) {
    if (!config.schedules.length) return true;
    const current = now.getHours() * 60 + now.getMinutes();
    return config.schedules.some(schedule => {
        const start = parseTime(schedule.start);
        const end = parseTime(schedule.end);
        if (start === null || end === null) return false;
        return start <= end ? current >= start && current <= end : current >= start || current <= end;
    });
}

function isBlocked(config, candidate) {
    const name = String(candidate.name || candidate.username || candidate.id || "").toLowerCase();
    return config.blockedNames.some(value => name.includes(String(value).toLowerCase()))
        || config.blockedSymbols.some(value => name.includes(String(value).toLowerCase()));
}

function isMemberLimitReached(config, memberCount) {
    const maxMembers = Number(config.maxMembers) || 0;
    return maxMembers > 0 && memberCount >= maxMembers;
}

function shouldAccept(target, candidate) {
    const config = getConfig(target);
    return config.enabled && isWithinSchedule(config) && !isBlocked(config, candidate);
}

function getPendingQueue(target) {
    const key = `${target.platform}:${target.chatId}`;
    let queue = pendingApprovals.get(key);
    if (!queue) {
        queue = { requests: new Map(), running: false, retryRequested: false, promise: null };
        pendingApprovals.set(key, queue);
    }
    return { key, queue };
}

function queueApproval(target, candidate, approve, getMemberCount) {
    const { queue } = getPendingQueue(target);
    queue.requests.set(String(candidate.id), { candidate, approve, getMemberCount });
}

async function drainQueue(target, queue) {
    let minimumMemberCount = 0;
    while (queue.requests.size) {
        const [requestId, request] = queue.requests.entries().next().value;
        const config = getConfig(target);
        if (!config.enabled) return;
        if (isBlocked(config, request.candidate)) {
            queue.requests.delete(requestId);
            continue;
        }
        if (!isWithinSchedule(config)) return;

        await new Promise(resolve => setTimeout(
            resolve,
            Math.max(0, Number(config.intervalSeconds) || 0) * 1000
        ));

        const currentConfig = getConfig(target);
        if (!currentConfig.enabled || !isWithinSchedule(currentConfig)) return;
        if (isBlocked(currentConfig, request.candidate)) {
            queue.requests.delete(requestId);
            continue;
        }
        let nextMinimumMemberCount = null;
        if (Number(currentConfig.maxMembers) > 0) {
            const memberCount = await request.getMemberCount();
            if (!Number.isInteger(memberCount) || memberCount < 0) {
                throw new Error(`Não foi possível determinar a quantidade de membros do grupo ${target.chatId}.`);
            }
            const effectiveMemberCount = Math.max(memberCount, minimumMemberCount);
            if (isMemberLimitReached(currentConfig, effectiveMemberCount)) return;
            nextMinimumMemberCount = effectiveMemberCount + 1;
        }

        await request.approve();
        if (nextMinimumMemberCount !== null) minimumMemberCount = nextMinimumMemberCount;
        queue.requests.delete(requestId);
    }
}

async function processPending(target) {
    const { key, queue } = getPendingQueue(target);
    if (queue.running) {
        queue.retryRequested = true;
        return queue.promise;
    }

    queue.running = true;
    queue.promise = (async () => {
        do {
            queue.retryRequested = false;
            await drainQueue(target, queue);
        } while (queue.retryRequested);
    })();

    try {
        await queue.promise;
    } finally {
        queue.running = false;
        queue.promise = null;
        if (!queue.requests.size) pendingApprovals.delete(key);
        else if (queue.retryRequested) {
            queue.retryRequested = false;
            setImmediate(() => {
                processPending(target).catch(error => {
                    console.error(`[${target.platform.toUpperCase()}] Erro ao retomar solicitações pendentes:`, error);
                });
            });
        }
    }
}

async function approveTelegram(ctx) {
    const request = ctx.chatJoinRequest;
    if (!request?.from?.id) return false;
    const target = { platform: "telegram", chatId: String(request.chat.id), raw: ctx };
    const candidate = {
        id: request.from?.id,
        username: request.from?.username,
        name: [request.from?.first_name, request.from?.last_name].filter(Boolean).join(" ")
    };
    if (!shouldAccept(target, candidate)) return false;
    queueApproval(
        target,
        candidate,
        () => ctx.telegram.approveChatJoinRequest(target.chatId, request.from.id),
        () => ctx.telegram.getChatMemberCount(target.chatId)
    );
    await processPending(target);
    return true;
}

async function approveWhatsApp(sock, request) {
    if (!request?.id || !request?.participant) return false;
    const target = { platform: "whatsapp", chatId: String(request.id), raw: request };
    const candidate = {
        id: request.participant,
        username: request.authorUsername,
        name: request.authorUsername || request.participant
    };
    if (!shouldAccept(target, candidate)) return false;
    queueApproval(
        target,
        candidate,
        () => sock.groupRequestParticipantsUpdate(target.chatId, [request.participant], "approve"),
        async () => {
            const metadata = await sock.groupMetadata(target.chatId);
            if (!Array.isArray(metadata?.participants)) {
                throw new Error(`Não foi possível determinar a quantidade de membros do grupo ${target.chatId}.`);
            }
            return metadata.participants.length;
        }
    );
    await processPending(target);
    return true;
}

async function retryTelegramPending(ctxOrTarget) {
    const target = ctxOrTarget.chat
        ? { platform: "telegram", chatId: String(ctxOrTarget.chat.id), raw: ctxOrTarget }
        : ctxOrTarget;
    return processPending(target);
}

async function processWhatsAppPending(sock, chatId) {
    if (typeof sock?.groupRequestParticipantsList !== "function") {
        throw new Error("A conexão do WhatsApp não permite consultar solicitações pendentes.");
    }
    const target = { platform: "whatsapp", chatId: String(chatId) };
    if (!getConfig(target).enabled) return false;
    const requests = await sock.groupRequestParticipantsList(target.chatId);
    for (const request of requests || []) {
        const participant = request.jid || request.participant;
        if (!participant) continue;
        const candidate = {
            id: participant,
            username: request.requestorUsername || request.authorUsername,
            name: request.requestorUsername || request.authorUsername || participant
        };
        if (!shouldAccept(target, candidate)) continue;
        queueApproval(
            target,
            candidate,
            () => sock.groupRequestParticipantsUpdate(target.chatId, [participant], "approve"),
            async () => {
                const metadata = await sock.groupMetadata(target.chatId);
                if (!Array.isArray(metadata?.participants)) {
                    throw new Error(`Não foi possível determinar a quantidade de membros do grupo ${target.chatId}.`);
                }
                return metadata.participants.length;
            }
        );
    }
    return processPending(target);
}

async function processWhatsAppPendingGroups(sock) {
    if (typeof sock?.groupFetchAllParticipating !== "function") {
        throw new Error("A conexão do WhatsApp não permite consultar os grupos participantes.");
    }
    const groups = await sock.groupFetchAllParticipating();
    for (const chatId of Object.keys(groups || {})) {
        const target = { platform: "whatsapp", chatId: String(chatId) };
        if (getConfig(target).enabled) await processWhatsAppPending(sock, chatId);
    }
}

module.exports = {
    defaultConfig,
    getConfig,
    saveConfig,
    parseTime,
    isWithinSchedule,
    isMemberLimitReached,
    approveTelegram,
    approveWhatsApp,
    retryTelegramPending,
    processWhatsAppPending,
    processWhatsAppPendingGroups
};
