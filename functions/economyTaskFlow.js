const economy = require("./economy");

const taskCommands = Object.freeze({
    get resgate() { return require("../commands/economia/resgatar"); },
    get trabalho() { return require("../commands/economia/trabalhar"); },
    get pesca() { return require("../commands/economia/pescar"); },
    get mineracao() { return require("../commands/economia/minerar"); },
    get cassino() { return require("../commands/economia/cassino"); },
    get roubo() { return require("../commands/economia/roubar"); }
});

const activeExecutions = new Map();
const activeTimers = new Map();
const PLATFORM_TASK_DELAY_MS = 5_000;

function getPlatformTaskDelayMs() {
    return PLATFORM_TASK_DELAY_MS;
}

function getTaskExecutionKey(message, taskId) {
    return `${message.platform}:${message.chatId}:${message.userId}:${taskId}`;
}

function getNow(options) {
    return typeof options?.now === "function" ? options.now() : Date.now();
}

function getTaskReplyText(payload) {
    if (typeof payload === "string") return payload;
    if (typeof payload?.text === "string") return payload.text;
    if (typeof payload?.content === "string") return payload.content;
    const embed = payload?.embed || payload?.embeds?.[0];
    if (!embed) return "Tarefa concluída.";
    return [
        embed.title,
        embed.description,
        ...(Array.isArray(embed.fields)
            ? embed.fields.map(field => `${field.name}: ${field.value}`)
            : [])
    ].filter(Boolean).join("\n");
}

async function executeTask(message, centralAccountId, taskState, now = Date.now()) {
    const executionKey = getTaskExecutionKey(message, taskState.id);
    const activeExecution = activeExecutions.get(executionKey);
    if (activeExecution) return activeExecution;

    const currentTask = economy.getWebTaskState(message);
    if (!currentTask || currentTask.id !== taskState.id) {
        throw new Error("A tarefa não está mais disponível para conclusão.");
    }
    if (currentTask.status === "completed") {
        return { state: currentTask, replyPayload: null };
    }
    if (currentTask.status !== "pending") {
        throw new Error("A tarefa não está em andamento.");
    }

    const command = taskCommands[taskState.task];
    if (!command) throw new Error("Tarefa econômica inválida.");

    let replyPayload = null;
    let taskResult = null;
    const execution = (async () => {
        const taskMessage = {
            ...message,
            args: taskState.task === "cassino"
                ? [(taskState.bet / 100).toFixed(2)]
                : message.args,
            taskAction: ["trabalho", "pesca", "mineracao"].includes(taskState.task)
                ? taskState.task
                : null,
            taskTargetId: taskState.task === "roubo" ? taskState.targetId : null,
            centralAccountId,
            onWebTaskResult: result => {
                taskResult = result;
            },
            reply: async payload => {
                replyPayload = payload;
                return payload;
            }
        };
        const commandResult = await command.execute(taskMessage);
        const completed = economy.completeWebTask(
            message,
            taskState.id,
            taskResult || getTaskReplyText(replyPayload || commandResult),
            now
        );
        if (!completed.completed) {
            throw new Error("Não foi possível registrar o resultado da tarefa.");
        }
        return {
            state: completed.state,
            replyPayload: replyPayload || commandResult
        };
    })();

    activeExecutions.set(executionKey, execution);
    try {
        return await execution;
    } finally {
        if (activeExecutions.get(executionKey) === execution) {
            activeExecutions.delete(executionKey);
        }
    }
}

function getTaskIcon(task) {
    return taskCommands[task]?.taskIcon || ({
        resgate: "🎁",
        trabalho: "💼",
        pesca: "🎣",
        mineracao: "⛏️",
        cassino: "🎰",
        roubo: "🥷"
    })[task] || "⏳";
}

async function react(message, emoji, add) {
    if (typeof message.react !== "function") return;
    try {
        await message.react(emoji, add);
    } catch (error) {
        console.error("[ECONOMY_TASK] Falha ao reagir à tarefa:", error.message || error);
    }
}

function clearActiveTimer(executionKey, options = {}) {
    const existingTimer = activeTimers.get(executionKey);
    if (!existingTimer) return;
    const cancel = options.clearSchedule || clearTimeout;
    if (typeof cancel === "function") {
        cancel(existingTimer);
    }
    activeTimers.delete(executionKey);
}

async function resolveExpiredTask(message, taskState, options = {}, now = getNow(options)) {
    const executionKey = getTaskExecutionKey(message, taskState.id);
    clearActiveTimer(executionKey, options);
    const centralAccountId = options.centralAccountId !== undefined
        ? options.centralAccountId
        : message.centralAccountId;
    try {
        const resolved = await executeTask(
            message,
            centralAccountId,
            taskState,
            now
        );
        return { ok: true, ...resolved };
    } catch (error) {
        console.error("[ECONOMY_TASK] Falha ao concluir tarefa expirada:", error);
        economy.clearWebTask(message, taskState.id);
        return { ok: false, error };
    }
}

function scheduleWebExecution(message, centralAccountId, taskState, options = {}) {
    if (!taskState || taskState.status !== "pending") return;
    const executionKey = getTaskExecutionKey(message, taskState.id);
    if (activeTimers.has(executionKey)) return;
    const schedule = options.schedule || setTimeout;
    const delayMs = Math.max(0, taskState.completesAt - getNow(options));
    let timer;
    timer = schedule(async () => {
        try {
            const currentTask = economy.getWebTaskState(message);
            if (!currentTask || currentTask.id !== taskState.id ||
                currentTask.status === "completed") {
                return;
            }
            const remainingMs = currentTask.completesAt - getNow(options);
            if (remainingMs > 0) {
                if (activeTimers.get(executionKey) === timer) {
                    activeTimers.delete(executionKey);
                }
                scheduleWebExecution(message, centralAccountId, currentTask, options);
                return;
            }
            await executeTask(
                message,
                centralAccountId,
                currentTask,
                getNow(options)
            );
        } catch (error) {
            console.error("[ECONOMY_TASK] Falha ao concluir tarefa web agendada:", error);
            economy.clearWebTask(message, taskState.id);
        } finally {
            if (activeTimers.get(executionKey) === timer) {
                activeTimers.delete(executionKey);
            }
        }
    }, delayMs);
    if (typeof timer?.unref === "function") timer.unref();
    activeTimers.set(executionKey, timer);
}

function scheduleExecution(message, taskState, options, delayMs) {
    const executionKey = getTaskExecutionKey(message, taskState.id);
    const schedule = options.schedule || setTimeout;
    let timer;
    timer = schedule(async () => {
        try {
            const currentTask = economy.getWebTaskState(message);
            if (!currentTask || currentTask.id !== taskState.id ||
                currentTask.status === "completed") {
                return;
            }
            const remainingMs = currentTask.completesAt - getNow(options);
            if (remainingMs > 0) {
                scheduleExecution(message, taskState, options, remainingMs);
                return;
            }
            const { replyPayload } = await executeTask(
                message,
                message.centralAccountId,
                taskState,
                getNow(options)
            );
            await react(message, getTaskIcon(taskState.task), false);
            await react(message, "✅", true);
            if (replyPayload) {
                await (options.reply || message.reply).call(message, replyPayload);
            }
        } catch (error) {
            console.error("[ECONOMY_TASK] Falha ao concluir tarefa:", error);
            economy.clearWebTask(message, taskState.id);
            try {
                await (options.reply || message.reply).call(message, {
                    text: "❌ Não foi possível concluir a tarefa. Tente iniciá-la novamente."
                });
            } catch (replyError) {
                console.error("[ECONOMY_TASK] Falha ao informar erro da tarefa:", replyError);
            }
        } finally {
            if (activeTimers.get(executionKey) === timer) {
                activeTimers.delete(executionKey);
            }
        }
    }, Math.max(0, delayMs));
    activeTimers.set(executionKey, timer);
}

async function startTask(message, task, options = {}) {
    const command = taskCommands[task];
    if (!command) {
        return message.reply({ text: "❌ Selecione uma tarefa econômica válida." });
    }
    if (!economy.getScope(message)) {
        return message.reply({ text: "❌ As tarefas da economia só funcionam em grupos ou servidores." });
    }
    if (!economy.isEnabled(message)) {
        return message.reply({ text: "❌ A economia está desativada neste grupo ou servidor." });
    }

    let taskOptions = {};
    if (task === "cassino") {
        const parsedBet = Number.isSafeInteger(options.bet)
            ? { valid: options.bet > 0, amount: options.bet }
            : command.parseBet(message.args || []);
        if (!parsedBet.valid) {
            return message.reply({
                text: "❌ Aposta inválida. Use, por exemplo, cassino, cassino 100 ou cassino 10.99."
            });
        }
        taskOptions = { bet: parsedBet.amount };
    }

    const now = getNow(options);
    const existingTask = economy.getWebTaskState(message);
    if (existingTask?.status === "pending" && now >= existingTask.completesAt) {
        const resolved = await resolveExpiredTask(message, existingTask, options, now);
        const replyFn = options.reply || message.reply;
        if (resolved.ok) {
            const payload = resolved.replyPayload || (
                typeof resolved.state?.result === "string"
                    ? { text: resolved.state.result }
                    : null
            );
            if (payload) {
                await replyFn.call(message, payload);
            }
            if (existingTask.task === task) {
                if (!payload) {
                    return replyFn.call(message, { text: "✅ Sua tarefa anterior foi concluída." });
                }
                return payload;
            }
        } else {
            await replyFn.call(message, {
                text: "⚠️ Uma tarefa anterior pendente expirou e não pôde ser concluída, então foi cancelada."
            });
        }
    }

    const status = economy.getDailyTaskStatuses(message).find(item => item.key === task);
    if (!status?.available) {
        return message.reply({
            text: `⏳ Você atingiu o limite diário de ${status?.name.toLowerCase() || "esta tarefa"}. Confira ${message.prefix || "!"}tarefas.`
        });
    }

    const taskState = economy.startWebTask(
        message,
        task,
        getPlatformTaskDelayMs(),
        getNow(options),
        taskOptions
    );
    if (taskState.conflict) {
        const activeTask = taskCommands[taskState.task];
        return message.reply({
            text: `⏳ Você já iniciou ${activeTask?.name || "outra tarefa"}. Aguarde o resultado antes de começar outra.`
        });
    }
    if (taskState.status === "completed") {
        return message.reply({ text: taskState.result || "✅ Esta tarefa já foi concluída." });
    }

    const executionKey = getTaskExecutionKey(message, taskState.id);
    const remainingMs = Math.max(0, taskState.completesAt - getNow(options));
    if (!activeTimers.has(executionKey)) {
        if (!taskState.reused) {
            await react(message, getTaskIcon(task), true);
        }
        scheduleExecution(message, taskState, options, remainingMs);
    }

    const waitSeconds = Math.ceil(remainingMs / 1000);
    const startText = taskState.reused
        ? `⏳ Essa tarefa já está em andamento. O resultado chega em até ${waitSeconds} segundos.`
        : `${getTaskIcon(task)} Tarefa iniciada! Aguarde ${waitSeconds} segundos pelo resultado.`;
    return message.reply({ text: startText });
}

module.exports = {
    taskCommands,
    getPlatformTaskDelayMs,
    executeTask,
    resolveExpiredTask,
    scheduleWebExecution,
    startTask,
    _internals: {
        activeExecutions,
        activeTimers,
        getTaskIcon,
        scheduleExecution
    }
};
