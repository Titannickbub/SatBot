const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require("discord.js");

const GUIDANCE = {
    team: {
        commands: ["catalogo", "equipe <id1> [id2] [id3]"],
        buttons: [
            { id: "equipe:open", label: "🧩 Montar equipe", style: ButtonStyle.Success },
            { id: "catalogo:page:1", label: "📚 Abrir catálogo" }
        ]
    },
    challenge: {
        commands: ["catalogo", "equipe <id1> [id2] [id3]", "desafiar <usuário>"],
        buttons: [
            { id: "equipe:open", label: "🧩 Montar equipe", style: ButtonStyle.Success },
            { id: "catalogo:page:1", label: "📚 Abrir catálogo" }
        ]
    },
    noTeam: {
        commands: [
            "catalogo",
            "catalogo help",
            "equipe <id1> [id2] [id3]"
        ],
        buttons: [
            { id: "catalogo:page:1", label: "📚 Escolher personagem", style: ButtonStyle.Success },
            { id: "equipe:open", label: "🧩 Montar equipe" }
        ]
    },
    battle: {
        commands: [
            "status_batalha",
            "ataque <nome ou id>",
            "desistir_desafio",
            "desafiar <usuário>"
        ],
        buttons: [
            { id: "equipe:open", label: "🧩 Configurar equipe" },
            { id: "catalogo:page:1", label: "📚 Abrir catálogo" }
        ]
    },
    catalog: {
        commands: ["catalogo help", "catalogo base <número> [página]", "rpg"],
        buttons: [
            { id: "catalogo:page:1", label: "📚 Abrir catálogo", style: ButtonStyle.Success },
            { id: "equipe:open", label: "🧩 Montar equipe" }
        ]
    },
    owned: {
        commands: ["meus_personagens", "catalogo", "rpg"],
        buttons: [
            { id: "meus_personagens:page:1", label: "👥 Meus personagens", style: ButtonStyle.Success },
            { id: "catalogo:page:1", label: "📚 Abrir catálogo" }
        ]
    },
    general: {
        commands: ["rpg", "catalogo help", "equipe <id1> [id2] [id3]"],
        buttons: [
            { id: "catalogo:page:1", label: "📚 Abrir catálogo" },
            { id: "equipe:open", label: "🧩 Montar equipe" }
        ]
    }
};

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function escapeMarkdown(value) {
    return String(value ?? "").replace(/[\\`*_{}\[\]()#+\-.!<>|~]/g, "\\$&");
}

function makeErrorPayload(message, error, context = "general") {
    const prefix = String(message?.prefix || "!");
    const guidance = GUIDANCE[context] || GUIDANCE.general;
    const commands = guidance.commands.map(command => `${prefix}${command}`);
    const lines = [
        `❌ ${String(error?.message || error)}`,
        "",
        "Comandos que podem ajudar:",
        ...commands.map(command => `• ${command}`)
    ];

    if (message?.platform === "discord") {
        const rows = [];
        for (let index = 0; index < guidance.buttons.length; index += 5) {
            rows.push(new ActionRowBuilder().addComponents(
                ...guidance.buttons.slice(index, index + 5).map(button =>
                    new ButtonBuilder()
                        .setCustomId(button.id)
                        .setLabel(button.label.slice(0, 80))
                        .setStyle(button.style || ButtonStyle.Primary)
                )
            ));
        }
        return {
            embed: {
                color: 0xe74c3c,
                title: "Ajuda RPG",
                description: escapeMarkdown(lines.join("\n"))
            },
            components: rows
        };
    }

    if (message?.platform === "telegram") {
        const text = [
            `<b>❌ ${escapeHtml(String(error?.message || error))}</b>`,
            "",
            "<b>Comandos que podem ajudar:</b>",
            ...commands.map(command => `• <code>${escapeHtml(command)}</code>`)
        ].join("\n");
        return {
            text,
            parse_mode: "HTML",
            reply_markup: {
                inline_keyboard: guidance.buttons.map(button => [{
                    text: button.label,
                    callback_data: button.id
                }])
            }
        };
    }

    return { text: lines.join("\n") };
}

module.exports = makeErrorPayload;
