const economy = require("../../functions/economy");

module.exports = {
    name: "tarefas",
    aliases: ["trabalhos"],
    category: "economia/trabalhos",
    description: `📋 Mostra o status das atividades diárias da economia e quanto falta para o próximo reset.

📝 1. Consulte seus limites diários:
{prefix}tarefas
{prefix}trabalhos

O reset ocorre à meia-noite, no horário local do servidor.`,
    usage: "{prefix}tarefas",

    async execute(message) {
        if (!economy.getScope(message)) {
            return message.reply({ text: "❌ As tarefas da economia só funcionam em grupos ou servidores." });
        }

        const tasks = economy.getDailyTaskStatuses(message);
        const secondsUntilReset = tasks[0].secondsUntilReset;
        const resetCountdown = formatDuration(secondsUntilReset);

        if (message.platform === "discord") {
            return message.reply({
                embed: {
                    color: 0x5865F2,
                    title: "📋 Tarefas diárias",
                    description: `Progresso das atividades e tempo até o reset diário: **${resetCountdown}**.`,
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
                }
            });
        }

        const isTelegram = message.platform === "telegram";
        const bold = value => isTelegram ? `<b>${escapeHtml(value)}</b>` : `*${escapeMarkdown(value)}*`;
        const lines = [
            bold("📋 TAREFAS DIÁRIAS"),
            "━━━━━━━━━━━━━━━━━━━━━━",
            `⏱️ Reset em ${resetCountdown}`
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
            ...(isTelegram ? { parse_mode: "HTML" } : {})
        });
    }
};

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
