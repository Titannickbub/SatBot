const economy = require("../../functions/economy");
const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require("discord.js");

const VIEWS = {
    incoming: {
        title: "Roubos sofridos",
        empty: "Ninguém tentou roubar você hoje."
    },
    outgoing: {
        title: "Tentativas de roubo feitas",
        empty: "Você ainda não tentou roubar ninguém hoje."
    }
};

module.exports = {
    name: "roubos",
    category: "economia/trabalhos",
    description: `📋 Consulte as tentativas de roubo de hoje.

📝 Use {prefix}roubos sofridos para ver quem tentou roubar você.
Use {prefix}roubos vítimas ou {prefix}roubos efetuados para ver quem você tentou roubar.

As listas zeram à meia-noite, no horário local do servidor. No Telegram e Discord, também é possível consultar pelos botões.`,
    usage: "{prefix}roubos [sofridos|vítimas|efetuados]",

    async execute(message) {
        if (!economy.getScope(message)) {
            return message.reply({ text: "❌ O histórico de roubos só funciona em grupos ou servidores." });
        }

        const view = parseView(message.args);
        if (!view) return message.reply(makeHelpPayload(message));
        return message.reply(makeHistoryPayload(message, view));
    },

    async handleInteraction(interaction, message) {
        const customId = interaction.customId || interaction.callbackQuery?.data || "";
        const [commandName, action, ownerId, requestedView] = String(customId).split(":");
        if (commandName !== "roubos" || !["view", "help"].includes(action)) return false;
        if (action === "view" && !Object.prototype.hasOwnProperty.call(VIEWS, requestedView)) return false;

        const isTelegram = Boolean(interaction.callbackQuery);
        if (!message || String(message.userId) !== ownerId) {
            if (isTelegram && typeof interaction.answerCbQuery === "function") {
                await interaction.answerCbQuery("Este menu pertence a outra pessoa.", { show_alert: true });
            } else if (typeof interaction.reply === "function") {
                await interaction.reply({
                    content: "❌ Este menu pertence a outra pessoa.",
                    ephemeral: true
                });
            }
            return true;
        }

        const payload = action === "help"
            ? makeHelpPayload(message)
            : makeHistoryPayload(message, requestedView);
        if (isTelegram) {
            await interaction.answerCbQuery();
            await interaction.editMessageText(payload.text, {
                ...(payload.parse_mode ? { parse_mode: payload.parse_mode } : {}),
                ...(payload.reply_markup ? { reply_markup: payload.reply_markup } : {})
            });
        } else {
            await interaction.update({
                ...(payload.embed ? { embeds: [payload.embed] } : { content: payload.text }),
                components: payload.components || []
            });
        }
        return true;
    }
};

function parseView(args) {
    const option = (Array.isArray(args) ? args.join(" ") : String(args || ""))
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim()
        .toLowerCase();
    if (option === "sofrido" || option === "sofridos") return "incoming";
    if (["vitma", "vitmas", "vitima", "vitimas", "efetuado", "efetuados", "feito", "feitos"].includes(option)) {
        return "outgoing";
    }
    return null;
}

function makeHelpPayload(message) {
    const prefix = message.prefix || "!";
    const content = [
        "Consulte as tentativas de roubo de hoje:",
        `${prefix}roubos sofridos — quem tentou roubar você`,
        `${prefix}roubos vítimas — quem você tentou roubar`,
        "As listas zeram à meia-noite, no horário local do servidor."
    ].join("\n");
    if (message.platform === "discord") {
        return {
            embed: {
                color: 0x5865F2,
                title: "🥷 Histórico diário de roubos",
                description: content
            },
            components: createDiscordButtons(message.userId)
        };
    }
    if (message.platform === "telegram") {
        return {
            text: `<b>🥷 Histórico diário de roubos</b>\n\n${escapeHtml(content)}`,
            parse_mode: "HTML",
            reply_markup: createTelegramButtons(message.userId)
        };
    }
    return { text: content };
}

function makeHistoryPayload(message, view) {
    const { title, empty } = VIEWS[view];
    const direction = view === "incoming" ? "incoming" : "outgoing";
    const history = economy.getRobberyHistory(message, direction);
    const lines = history.length
        ? history.map((entry, index) => `${index + 1}. ${entry.name}`)
        : [empty];
    const prefix = message.prefix || "!";
    const help = `Use ${prefix}roubos para ver as opções.`;

    if (message.platform === "discord") {
        return {
            embed: {
                color: 0x5865F2,
                title: `🥷 ${title} hoje`,
                description: [...lines, "", help].join("\n")
            },
            components: createDiscordButtons(message.userId)
        };
    }
    if (message.platform === "telegram") {
        return {
            text: `<b>🥷 ${escapeHtml(title)} hoje</b>\n\n${escapeHtml([...lines, "", help].join("\n"))}`,
            parse_mode: "HTML",
            reply_markup: createTelegramButtons(message.userId)
        };
    }
    return { text: [`🥷 ${title} hoje`, "", ...lines, "", help].join("\n") };
}

function createDiscordButtons(ownerId) {
    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`roubos:view:${ownerId}:incoming`)
            .setLabel("Sofridos")
            .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId(`roubos:view:${ownerId}:outgoing`)
            .setLabel("Efetuados")
            .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId(`roubos:help:${ownerId}`)
            .setLabel("Ajuda")
            .setStyle(ButtonStyle.Secondary)
    );
    return [row];
}

function createTelegramButtons(ownerId) {
    return {
        inline_keyboard: [
            [
                { text: "🚨 Sofridos", callback_data: `roubos:view:${ownerId}:incoming` },
                { text: "🥷 Efetuados", callback_data: `roubos:view:${ownerId}:outgoing` }
            ],
            [{ text: "ℹ️ Ajuda", callback_data: `roubos:help:${ownerId}` }]
        ]
    };
}

function escapeHtml(value) {
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}
