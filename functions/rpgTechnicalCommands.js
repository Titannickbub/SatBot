const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require("discord.js");
const rpgMaker = require("./rpgMaker");
const makeRpgErrorPayload = require("./rpgErrorPayload");

const PAGE_SIZE = 10;

function normalizeNumber(value, fallback = 1) {
    const number = Number(value);
    return Number.isSafeInteger(number) && number > 0 ? number : fallback;
}

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

function escapeMarkdown(value) {
    return String(value ?? "").replace(/[\\`*_{}\[\]()#+\-.!<>|~]/g, "\\$&");
}

function formatNumber(value) {
    const number = Number(value);
    return Number.isFinite(number) ? String(number) : "0";
}

function formatTechnicalLine(line) {
    const [label, ...rest] = String(line).split(":");
    const value = rest.join(":").trim();
    if (!value) return { label: "", value: line };

    const icons = {
        Afinidade: "⚖️",
        Ação: "🎯",
        Categoria: "🏷️",
        "Dano base": "⚔️",
        "Dano passivo por rodada": "💢",
        "Afinidade imunizante": "🛡️",
        Custos: "🔋",
        "Custos secundários": "🔋",
        "Nível de desbloqueio": "⭐",
        Efeitos: "✨",
        "Pode esquecer": "📚",
        "Personagem secundário": "🧙",
        Escudo: "🛡️",
        "Multiplicador de carga": "📈"
    };
    return { label: `${icons[label] || "•"} ${label}`, value };
}

function formatDiscordItem(item, type) {
    const lines = String(item).split("\n");
    const itemEmoji = type === "efeitos" ? "✨" : "⚔️";
    if (type === "afinidades") {
        const match = lines[0].match(/^(\d+) · (.+)$/);
        return match
            ? `🧭 **${escapeMarkdown(match[2])}** · ID \`${match[1]}\``
            : `🧭 **${escapeMarkdown(lines[0])}**`;
    }

    return lines.map((line, index) => {
        if (index === 0) return `${itemEmoji} **${escapeMarkdown(line)}**`;
        const formatted = formatTechnicalLine(line);
        return formatted.label
            ? `> ${escapeMarkdown(formatted.label)}: **${escapeMarkdown(formatted.value)}**`
            : `> ${escapeMarkdown(line)}`;
    }).join("\n");
}

function formatTelegramItem(item, type) {
    const lines = String(item).split("\n");
    const itemEmoji = type === "efeitos" ? "✨" : "⚔️";
    if (type === "afinidades") {
        const match = lines[0].match(/^(\d+) · (.+)$/);
        return match
            ? `🧭 <b>${escapeHtml(match[2])}</b> · <code>ID ${escapeHtml(match[1])}</code>`
            : `🧭 <b>${escapeHtml(lines[0])}</b>`;
    }

    return lines.map((line, index) => {
        if (index === 0) return `${itemEmoji} <b>${escapeHtml(line)}</b>`;
        const formatted = formatTechnicalLine(line);
        return formatted.label
            ? `${escapeHtml(formatted.label)}: <b>${escapeHtml(formatted.value)}</b>`
            : escapeHtml(line);
    }).join("\n");
}

function formatWhatsAppItem(item, type) {
    const lines = String(item).split("\n");
    const itemEmoji = type === "efeitos" ? "✨" : "⚔️";
    if (type === "afinidades") {
        const match = lines[0].match(/^(\d+) · (.+)$/);
        return match
            ? `🧭 *${escapeMarkdown(match[2])}* — ID ${match[1]}`
            : `🧭 *${escapeMarkdown(lines[0])}*`;
    }

    return lines.map((line, index) => {
        if (index === 0) return `${itemEmoji} *${escapeMarkdown(line)}*`;
        const formatted = formatTechnicalLine(line);
        return formatted.label
            ? `${escapeMarkdown(formatted.label)}: ${escapeMarkdown(formatted.value)}`
            : escapeMarkdown(line);
    }).join("\n");
}

function getAffinityName(catalog, affinityId) {
    if (affinityId === null || affinityId === undefined) return "Nenhuma";
    return catalog.fraquezas.find(entry => entry.id === affinityId)?.nome || `ID ${affinityId}`;
}

function buildAffinityPage(catalog) {
    return catalog.fraquezas
        .slice()
        .sort((left, right) => left.id - right.id)
        .map(item => `${item.id} · ${item.nome}`);
}

function buildEffectPage(catalog) {
    return catalog.efeitos
        .slice()
        .sort((left, right) => left.id - right.id)
        .map(effect => [
            `${effect.id} · ${effect.nome}`,
            `Dano passivo por rodada: ${formatNumber(effect.danoPassivoPorRodada)}`,
            `Categoria: ${effect.categoria === "invocacao" ? "Invocação" : "Normal"}`,
            `Afinidade imunizante: ${getAffinityName(catalog, effect.afinidadeId)}`
        ].join("\n"));
}

function buildMovePage(catalog) {
    return catalog.golpes
        .slice()
        .sort((left, right) => left.id - right.id)
        .map(move => {
            const cost = move.custo || {};
            const secondaryCost = move.custoSecundario || null;
            const effects = (move.efeitos || [])
                .map(id => catalog.efeitos.find(effect => effect.id === id)?.nome)
                .filter(Boolean);
            const lines = [
                `${move.id} · ${move.nome}`,
                `Afinidade: ${getAffinityName(catalog, move.tipoFraquezaId)}`,
                `Ação: ${move.tipoAcao || "ataque"}`,
                `Categoria: ${move.categoria === "invocacao" ? "Invocação" : "Normal"}`,
                `Dano base: ${formatNumber(move.dano)}`
            ];
            if (move.tipoAcao === "escudo") {
                lines.push(`Escudo: ${formatNumber(move.escudoHp)} HP por ${formatNumber(move.escudoRodadas)} rodada(s)`);
            }
            if (move.tipoAcao === "concentrar") {
                lines.push(`Multiplicador de carga: ${formatNumber(move.multiplicadorCarga)}x`);
            }
            lines.push(
                `Custos: Mana ${formatNumber(cost.mana)} · Stamina ${formatNumber(cost.stamina)} · HP ${formatNumber(cost.hp)}`,
                `Nível de desbloqueio: ${formatNumber(move.nivelDesbloqueio)}`,
                `Efeitos: ${effects.length ? effects.join(", ") : "Nenhum"}`,
                `Pode esquecer: ${move.podeEsquecer === false ? "Não" : "Sim"}`
            );
            if (move.personagemSecundarioId !== null && move.personagemSecundarioId !== undefined) {
                const secondary = catalog.personagens.find(character => character.id === move.personagemSecundarioId);
                lines.push(`Personagem secundário: ${secondary ? secondary.nome : `ID ${move.personagemSecundarioId}`}`);
            }
            if (secondaryCost) {
                lines.push(`Custos secundários: Mana ${formatNumber(secondaryCost.mana)} · Stamina ${formatNumber(secondaryCost.stamina)} · HP ${formatNumber(secondaryCost.hp)}`);
            }
            return lines.join("\n");
        });
}

function getTechnicalData(type) {
    const catalog = rpgMaker.readCatalog();
    if (type === "afinidades") {
        return {
            title: "⚖️ AFINIDADES",
            intro: [
                "🎯 Dano base:",
                "• Fraqueza do alvo → 2x",
                "• Afinidade do alvo → 0,5x",
                "• Sem resistência → 1x",
                "📈 Crescimento: +5% por nível após o nível 1."
            ],
            items: buildAffinityPage(catalog)
        };
    }
    if (type === "efeitos") {
        return {
            title: "✨ EFETOS",
            intro: [
                "Informações técnicas por efeito.",
                "Afinidade imunizante impede a aplicação do efeito.",
                "O mesmo efeito não acumula enquanto estiver ativo.",
                "Dano passivo dobrado em alvo fraco à afinidade do efeito."
            ],
            items: buildEffectPage(catalog)
        };
    }
    return {
        title: "⚔️ GOLPES",
        intro: [
            "Dados técnicos dos golpes do catálogo.",
            "Dano por nível: dano base × (100 + 5 × (nível - 1))%.",
            "Fraquezas multiplicam dano por 2; afinidades reduzem para 0,5."
        ],
        items: buildMovePage(catalog)
    };
}

function makeControls(type, page, totalPages) {
    const navigation = [];
    if (page > 1) {
        navigation.push(new ButtonBuilder()
            .setCustomId(`${type}:page:${page - 1}`)
            .setLabel("Anterior")
            .setStyle(ButtonStyle.Secondary));
    }
    if (page < totalPages) {
        navigation.push(new ButtonBuilder()
            .setCustomId(`${type}:page:${page + 1}`)
            .setLabel("Próxima")
            .setStyle(ButtonStyle.Secondary));
    }
    return navigation.length
        ? [new ActionRowBuilder().addComponents(navigation)]
        : [];
}

function makeTelegramControls(type, page, totalPages) {
    const navigation = [];
    if (page > 1) navigation.push({ text: "⬅️ Anterior", callback_data: `${type}:page:${page - 1}` });
    if (page < totalPages) navigation.push({ text: "Próxima ➡️", callback_data: `${type}:page:${page + 1}` });
    return navigation.length ? { reply_markup: { inline_keyboard: [navigation] } } : {};
}

async function execute(message, type, args = []) {
    const normalizedType = ["golpes", "moves"].includes(type) ? "golpes"
        : ["afinidades", "fraquezas", "weaknesses"].includes(type) ? "afinidades"
            : "efeitos";
    const data = getTechnicalData(normalizedType);
    const requestedPage = args.find(arg => /^pagina|^page|^\d+$/.test(String(arg).toLowerCase()));
    const pageArg = requestedPage && !/^(pagina|page)$/i.test(requestedPage)
        ? requestedPage
        : args[1];
    const page = normalizeNumber(pageArg);
    const totalPages = Math.max(1, Math.ceil(data.items.length / PAGE_SIZE));

    if (page > totalPages) {
        throw new Error(`Página ${page} inválida. Existem ${totalPages} página(s).`);
    }

    const slice = data.items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    const pageLabel = `Página ${page}/${totalPages}`;

    if (message.platform === "discord") {
        const description = [
            `📄 **${escapeMarkdown(pageLabel)}**`,
            "",
            ...data.intro.map(line => escapeMarkdown(line)),
            "",
            ...slice.flatMap((item, index) => [
                formatDiscordItem(item, normalizedType),
                index < slice.length - 1 ? "" : ""
            ])
        ].join("\n");
        return message.reply({
            embed: {
                color: 0x7c5ce7,
                title: data.title,
                description: description.slice(0, 4000),
                footer: { text: "SatBot RPG · Dados técnicos" }
            },
            components: makeControls(normalizedType, page, totalPages)
        });
    }
    if (message.platform === "telegram") {
        const text = [
            `<b>${escapeHtml(data.title)}</b>`,
            `<i>${escapeHtml(pageLabel)}</i>`,
            "",
            ...data.intro.map(line => escapeHtml(line)),
            "",
            ...slice.flatMap((item, index) => [
                formatTelegramItem(item, normalizedType),
                index < slice.length - 1 ? "" : ""
            ])
        ].join("\n");
        return message.reply({
            text,
            parse_mode: "HTML",
            ...makeTelegramControls(normalizedType, page, totalPages)
        });
    }
    const prefix = message.prefix || "!";
    const text = [
        `*${escapeMarkdown(data.title)}*`,
        `_📄 ${escapeMarkdown(pageLabel)}_`,
        "",
        ...data.intro.map(line => escapeMarkdown(line)),
        "",
        ...slice.flatMap((item, index) => [
            formatWhatsAppItem(item, normalizedType),
            index < slice.length - 1 ? "" : ""
        ]),
        "",
            (page > 1 ? `⬅️ Anterior: ${prefix}${normalizedType} pagina ${page - 1}` : ""),
            (page < totalPages ? `➡️ Próxima: ${prefix}${normalizedType} pagina ${page + 1}` : "")
    ].join("\n");
    return message.reply({ text });
}

async function handleInteraction(interaction) {
    const componentId = String(interaction.customId || interaction.callbackQuery?.data || "");
    const [type, action, pageValue] = componentId.split(":");
    if (action !== "page" || !["afinidades", "efeitos", "golpes"].includes(type)) return false;

    if (interaction.answerCbQuery) await interaction.answerCbQuery();
    const fakeMessage = {
        platform: interaction.callbackQuery ? "telegram" : "discord",
        prefix: require("./config").getPrefix(),
        reply: payload => interaction[interaction.callbackQuery ? "editMessageText" : "update"](
            interaction.callbackQuery ? payload.text : {
                embeds: payload.embed ? [payload.embed] : [],
                components: payload.components || []
            },
            interaction.callbackQuery ? { parse_mode: payload.parse_mode, reply_markup: payload.reply_markup } : undefined
        )
    };
    await execute(fakeMessage, type, [pageValue]);
    return true;
}

async function run(message, type, args = []) {
    try {
        return await execute(message, type, args);
    } catch (error) {
        return message.reply(makeRpgErrorPayload(message, error, "general"));
    }
}

module.exports = {
    execute: run,
    handleInteraction
};
