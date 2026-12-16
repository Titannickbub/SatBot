const economy = require("../../functions/economy");
const economyTaskFlow = require("../../functions/economyTaskFlow");
const send = require("../../functions/send");
const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require("discord.js");

const TASK_BUTTONS = ["resgate", "trabalho", "pesca", "mineracao", "cassino"];
const TASK_LABELS = {
    resgate: "Resgatar",
    trabalho: "Trabalhar",
    pesca: "Pescar",
    mineracao: "Minerar",
    cassino: "Cassino"
};

module.exports = {
    name: "tarefas",
    aliases: ["trabalhos"],
    category: "economia/trabalhos",
    description: `📋 Mostra o status das atividades diárias da economia e quanto falta para o próximo reset. No Telegram e Discord, use os botões para iniciar uma tarefa; no WhatsApp, use os comandos de texto. O resultado aparece após 5 segundos, e o antispam continua controlando novas tentativas.

📝 1. Consulte seus limites diários:
{prefix}tarefas
{prefix}trabalhos

As tarefas levam 5 segundos para concluir no bot. No painel web, o intervalo configurado no antispam continua valendo. O reset ocorre à meia-noite, no horário local do servidor.`,
    usage: "{prefix}tarefas",

    async execute(message) {
        if (!economy.getScope(message)) {
            return message.reply({ text: "❌ As tarefas da economia só funcionam em grupos ou servidores." });
        }

        const tasks = economy.getDailyTaskStatuses(message);
        const secondsUntilReset = tasks[0].secondsUntilReset;
        const resetCountdown = formatDuration(secondsUntilReset);
        const availableTasks = tasks.filter(task =>
            TASK_BUTTONS.includes(task.key) && task.available
        );
        if (message.platform === "discord") {
            const components = createDiscordButtons(availableTasks, message.userId);
            return message.reply({
                embed: {
                    color: 0x5865F2,
                    title: "📋 Tarefas diárias",
                    description: `Progresso das atividades e tempo até o reset diário: **${resetCountdown}**.\n\nUse os botões para iniciar uma tarefa. O resultado chega após 5 segundos.`,
                    fields: tasks.map(task => ({
                        name: `${task.emoji} ${task.name}`,
                        value: [
                            task.available ? "✅ Disponível" : "🔴 Esgotada",
                            `${task.remaining}/${task.limit} usos restantes`,
                            `⏱️ Reseta em ${resetCountdown}`
                        ].join("\n"),
                        inline: true
                    })),
                    footer: { text: "O reset ocorre à meia-noite, no horário local do servidor" }
                },
                ...(components.length ? { components } : {})
            });
        }

        const isTelegram = message.platform === "telegram";
        const bold = value => isTelegram ? `<b>${escapeHtml(value)}</b>` : `*${escapeMarkdown(value)}*`;
        const lines = [
            bold("📋 TAREFAS DIÁRIAS"),
            "━━━━━━━━━━━━━━━━━━━━━━",
            `⏱️ Reset em ${resetCountdown}`,
            ...(isTelegram
                ? ["", "Use os botões para iniciar uma tarefa. O resultado chega após 5 segundos."]
                : [])
        ];

        for (const task of tasks) {
            lines.push(
                "",
                `${bold(`${task.emoji} ${task.name}`)} — ${task.available ? "✅ Disponível" : "🔴 Esgotada"}`,
                `${task.remaining}/${task.limit} usos restantes`
            );
        }

        return message.reply({
            text: lines.join("\n"),
            ...(isTelegram ? {
                parse_mode: "HTML",
                ...(availableTasks.length
                    ? { reply_markup: { inline_keyboard: createTelegramButtons(availableTasks, message.userId) } }
                    : {})
            } : {})
        });
    },

    async handleInteraction(interaction, message) {
        const componentId = interaction.customId || interaction.callbackQuery?.data || "";
        const [commandName, action, ownerId, task] = String(componentId).split(":");
        if (commandName !== "tarefas" || action !== "run") return false;
        if (!TASK_BUTTONS.includes(task)) return false;

        const isTelegram = Boolean(interaction.callbackQuery);
        if (!message || String(message.userId) !== ownerId) {
            if (isTelegram && typeof interaction.answerCbQuery === "function") {
                await interaction.answerCbQuery("Este botão pertence a outra pessoa.", { show_alert: true });
            } else if (typeof interaction.reply === "function") {
                await interaction.reply({
                    content: "❌ Este botão pertence a outra pessoa.",
                    ephemeral: true
                });
            }
            return true;
        }

        if (isTelegram) {
            await interaction.answerCbQuery();
        } else if (!interaction.deferred && !interaction.replied) {
            await interaction.deferUpdate();
        }

        const taskMessage = {
            ...message,
            args: task === "cassino"
                ? [(economyTaskFlow.taskCommands.cassino.defaultBet / 100).toFixed(2)]
                : [],
            reply: payload => replyTaskInteraction(message, payload),
            react: (emoji, add = true) => reactToInteraction(interaction, message, emoji, add)
        };
        return economyTaskFlow.startTask(
            taskMessage,
            task,
            task === "cassino"
                ? { bet: economyTaskFlow.taskCommands.cassino.defaultBet }
                : {}
        );
    }
};

function createDiscordButtons(tasks, ownerId) {
    if (!tasks.length) return [];
    const rows = [];
    for (let index = 0; index < tasks.length; index += 2) {
        const row = new ActionRowBuilder();
        for (const task of tasks.slice(index, index + 2)) {
            const label = task.key === "cassino"
                ? `Cassino (${economy.formatMoney(economyTaskFlow.taskCommands.cassino.defaultBet)})`
                : TASK_LABELS[task.key];
            row.addComponents(
                new ButtonBuilder()
                    .setCustomId(`tarefas:run:${ownerId}:${task.key}`)
                    .setLabel(label)
                    .setStyle(ButtonStyle.Primary)
                    .setEmoji(task.emoji)
            );
        }
        rows.push(row);
    }
    return rows;
}

function createTelegramButtons(tasks, ownerId) {
    const buttons = tasks.map(task => {
        const label = task.key === "cassino"
            ? `Cassino (${economy.formatMoney(economyTaskFlow.taskCommands.cassino.defaultBet)})`
            : TASK_LABELS[task.key];
        return {
            text: `${task.emoji} ${label}`,
            callback_data: `tarefas:run:${ownerId}:${task.key}`
        };
    });
    const rows = [];
    for (let index = 0; index < buttons.length; index += 2) {
        rows.push(buttons.slice(index, index + 2));
    }
    return rows;
}

async function replyTaskInteraction(message, payload) {
    if (message.platform === "discord") {
        const text = typeof payload === "string" ? payload : payload?.text || "";
        const options = {};
        if (payload?.embed) options.embed = payload.embed;
        if (payload?.components) options.components = payload.components;
        if (payload?.content) options.content = payload.content;
        return send.text("discord", message.chatId, message.threadId, text, options);
    }

    return send.text(
        "telegram",
        message.chatId,
        message.threadId,
        typeof payload === "string" ? payload : payload?.text || "",
        {
            ...(payload?.parse_mode ? { parse_mode: payload.parse_mode } : {}),
            ...(payload?.reply_markup ? { reply_markup: payload.reply_markup } : {})
        }
    );
}

async function reactToInteraction(interaction, message, emoji, add) {
    if (message.platform === "telegram") {
        const source = interaction.callbackQuery?.message;
        const telegram = interaction.telegram || global.telegramBot?.telegram;
        if (!source?.message_id || typeof telegram?.setMessageReaction !== "function") return;
        const emojiMap = {
            "💼": "⚡",
            "🎣": "🤔",
            "⛏️": "⚡",
            "🎁": "🎉",
            "🎰": "🤯",
            "✅": "👍"
        };
        return telegram.setMessageReaction(
            message.chatId,
            source.message_id,
            add ? [{ type: "emoji", emoji: emojiMap[emoji] || emoji }] : []
        );
    }

    const source = interaction.message;
    if (!source) return;
    if (add) {
        await source.react(emoji);
        return;
    }
    const reaction = source.reactions.cache.get(emoji);
    if (reaction) await reaction.users.remove(source.client.user.id);
}

function formatDuration(seconds) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainder = seconds % 60;
    return `${hours}h ${minutes}m ${remainder}s`;
}

function escapeHtml(value) {
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function escapeMarkdown(value) {
    return String(value).replace(/([*_~`\\])/g, "\\$1");
}
