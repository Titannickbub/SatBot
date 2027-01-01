const economy = require("../../functions/economy");
const {
    ActionRowBuilder,
    StringSelectMenuBuilder
} = require("discord.js");

const ITEM_EMOJIS = {
    work: "💼",
    fishing: "🎣",
    mining: "⛏️",
    casino: "🎰",
    transfer: "💸",
    robbery: "🥷",
    all: "🔄",
    shield: "🛡️",
    monocromo: "🎟️",
    rpg_battle: "⚔️",
    velha: "❌",
    forca: "🪢",
    roda_roda: "🎡"
};

const RARITY_LABELS = {
    [economy.ITEM_RARITY.COMMON]: "Comum",
    [economy.ITEM_RARITY.UNCOMMON]: "Incomum",
    [economy.ITEM_RARITY.RARE]: "Raro",
    [economy.ITEM_RARITY.EPIC]: "Épico",
    [economy.ITEM_RARITY.LEGENDARY]: "Lendário"
};

module.exports = {
    name: "loja",
    aliases: ["shop", "store"],
    category: "economia/loja",
    description: `🛒 Exibe o catálogo de itens, resets, Monocromos e Policromos disponíveis para compra com SatCoins na economia local.

📝 1. Consulte os itens disponíveis e seus preços:
{prefix}loja

O bot lista resets de atividades e batalhas RPG, além de itens de proteção como o Escudo Anti-Roubo.

🛍️ Para comprar qualquer item listado, utilize o comando {prefix}comprar <número|nome>.`,
    usage: "{prefix}loja",

    async execute(message) {
        if (!economy.getScope(message)) {
            return message.reply({ text: "❌ A loja só funciona em grupos ou servidores." });
        }

        const prefix = message.prefix || "!";
        const items = economy.getStoreItems();
        const polychromeMarket = economy.getPolychromeMarket(message);
        const polychromeListing = createPolychromeListing(
            polychromeMarket,
            message,
            prefix
        );
        const itemLines = [
            ...items.flatMap((item, index) => [
                `${ITEM_EMOJIS[item.key] || "🔹"} ${item.position}. ${item.name}`,
                `Preço: ${formatStorePrice(item, message, "markdown")}`,
                `Raridade: ${RARITY_LABELS[item.rarity] || "Item"}`,
                ...(index < items.length - 1 ? [""] : [])
            ]),
            ...(polychromeListing.length ? ["", ...polychromeListing] : [])
        ];
        const telegramItemLines = [
            ...items.flatMap((item, index) => [
                `${ITEM_EMOJIS[item.key] || "🔹"} ${item.position}. ${escapeHtml(item.name)}`,
                `Preço: ${formatStorePrice(item, message, "telegram")}`,
                `Raridade: ${escapeHtml(RARITY_LABELS[item.rarity] || "Item")}`,
                ...(index < items.length - 1 ? [""] : [])
            ]),
            ...(polychromeListing.length ? ["", ...polychromeListing.map(escapeHtml)] : [])
        ];
        const whatsappItemLines = [
            ...items.flatMap((item, index) => [
                `${ITEM_EMOJIS[item.key] || "🔹"} ${item.position}. ${item.name}`,
                `Preço: ${formatStorePrice(item, message, "whatsapp")}`,
                `Raridade: ${RARITY_LABELS[item.rarity] || "Item"}`,
                ...(index < items.length - 1 ? [""] : [])
            ]),
            ...(polychromeListing.length ? ["", ...polychromeListing] : [])
        ];
        const purchaseInstructions = [
            "⏳ Resets só podem ser comprados quando o limite correspondente acabar.",
            "⚔️ O reset de batalha libera mais 5 recompensas e pode ser comprado novamente após esgotá-las. Bônus não acumulam para o dia seguinte.",
            "❌ O reset de jogo da velha libera mais 5 partidas remuneradas e também pode ser recomprado após esgotá-las.",
            "🔄 O reset todos exige que trabalho, pesca, mineração e roubo estejam no limite.",
            "🛡️ O escudo exige saldo mínimo de 500,00💷 e só pode ser comprado sem outro escudo ativo.",
            `🎟️ Compre Monocromos em qualquer quantidade: ${prefix}comprar monocromos <quantidade>. Comprando 10 ou mais, ganhe 10% de desconto.`,
            ...(polychromeListing.length
                ? [`🌈 Policromos: ${prefix}comprar ${economy.POLYCHROME_MARKET_ITEM_ID} <quantidade>.`]
                : []),
            `🎨 Cosméticos de perfil: consulte fundos, outlines, círculos e efeitos com ${prefix}cosmeticos.`
        ];

        if (message.platform === "discord") {
            return message.reply({
                embed: {
                    color: 0xF1C40F,
                    title: "🛒 Loja de Economia",
                    description: [
                        "Use satcoins para comprar resets e itens nesta comunidade.",
                        "",
                        ...itemLines.map(line => line ? `**${line}**` : "")
                    ].join("\n"),
                    fields: [
                        {
                            name: "🧾 Como comprar",
                            value: [
                                "Selecione um item abaixo para abrir uma confirmação privada.",
                                `Também é possível usar \`${prefix}comprar <número|nome>\`.`,
                                `Ex.: \`${prefix}comprar 1\` ou \`${prefix}comprar resetar trabalho\``
                            ].join("\n")
                        },
                        {
                            name: "📌 Regras",
                            value: purchaseInstructions.join("\n")
                        }
                    ],
                    footer: { text: "Preços e saldo são locais deste servidor" }
                },
                components: createDiscordStoreComponents(items, message, polychromeMarket)
            });
        }

        const lines = [
            message.platform === "telegram" ? "<b>🛒 LOJA DE ECONOMIA</b>" : "*🛒 LOJA DE ECONOMIA*",
            "━━━━━━━━━━━━━━━━━━━━━━",
            "",
            message.platform === "telegram" ? "✨ <b>Itens disponíveis</b>" : "*✨ Itens disponíveis*",
            ...(message.platform === "telegram" ? telegramItemLines : whatsappItemLines).map(line => line
                ? message.platform === "telegram" ? line : `*${line}*`
                : ""),
            "",
            message.platform === "telegram" ? "🧾 <b>COMO COMPRAR</b>" : "*🧾 COMO COMPRAR*",
            message.platform === "telegram"
                ? `Toque em um item abaixo para confirmar a compra no grupo.\n<code>${escapeHtml(prefix)}comprar &lt;número|nome&gt;</code>`
                : `\`${prefix}comprar <número|nome>\``,
            message.platform === "telegram"
                ? `🔢 Número: <code>${escapeHtml(prefix)}comprar 1</code>`
                : `🔢 Número: \`${prefix}comprar 1\``,
            message.platform === "telegram"
                ? `🏷️ Nome: <code>${escapeHtml(prefix)}comprar resetar trabalho</code>`
                : `🏷️ Nome: \`${prefix}comprar resetar trabalho\``,
            "",
            message.platform === "telegram" ? "📌 <b>REGRAS</b>" : "*📌 REGRAS*",
            ...purchaseInstructions.map(line =>
                message.platform === "telegram" ? escapeHtml(line) : line
            )
        ];

        return message.reply({
            text: lines.join("\n"),
            ...(message.platform === "telegram"
                ? {
                    parse_mode: "HTML",
                    reply_markup: createTelegramStoreKeyboard(items, message, polychromeMarket)
                }
                : {})
        });
    },

    async handleInteraction(interaction) {
        const commandId = interaction.customId || interaction.callbackQuery?.data || "";
        const [commandName, action, itemKey] = String(commandId).split(":");
        if (commandName !== "loja") return false;

        const isDiscordSelection = interaction.isStringSelectMenu?.() &&
            interaction.customId === "loja:select";
        const isTelegramSelection = Boolean(interaction.callbackQuery) &&
            action === "choose";
        if (!isDiscordSelection && !isTelegramSelection) return false;

        const selectedItemKey = isDiscordSelection
            ? interaction.values[0]
            : itemKey;
        const buyCommand = require("./comprar");
        await buyCommand.beginPurchase(interaction, selectedItemKey);
        return true;
    }
};

function createDiscordStoreComponents(items, message, polychromeMarket) {
    const options = items.map(item => ({
        label: item.name,
        description: `Preço: ${plainStorePrice(item, message)}`.slice(0, 100),
        value: item.key
    }));
    if (polychromeMarket?.unitPrice > 0) {
        options.push({
            label: "Policromos",
            description: `Preço: ${plainPolychromePrice(message)}`.slice(0, 100),
            value: "policromo"
        });
    }
    const menu = new StringSelectMenuBuilder()
        .setCustomId("loja:select")
        .setPlaceholder("Selecione um item para comprar")
        .addOptions(options);

    return [new ActionRowBuilder().addComponents(menu)];
}

function createTelegramStoreKeyboard(items, message, polychromeMarket) {
    const rows = items.map(item => [{
        text: `${ITEM_EMOJIS[item.key] || "🔹"} ${item.name} — ${plainStorePrice(item, message)}`,
        callback_data: `loja:choose:${item.key}`
    }]);
    if (polychromeMarket?.unitPrice > 0) {
        rows.push([{
            text: `🌈 Policromos — ${plainPolychromePrice(message)}`,
            callback_data: "loja:choose:policromo"
        }]);
    }
    return { inline_keyboard: rows };
}

function plainPolychromePrice(message) {
    const quote = economy.getPolychromePurchasePrice(message, 1);
    if (!quote) return "indisponível";
    return quote.discountBasisPoints
        ? `${economy.formatMoney(quote.price)} (-${(quote.discountBasisPoints / 100).toLocaleString("pt-BR")}%; normal ${economy.formatMoney(quote.regularPrice)})`
        : economy.formatMoney(quote.price);
}

function getStorePrice(item, message) {
    const storeType = item.date || ["all", "rpg_battle", "velha", "forca", "roda_roda"].includes(item.key) ? "resets" : "bot_store";
    return economy.getCommunityVipPurchasePrice(message, storeType, item.price);
}

function createPolychromeListing(state, message, prefix) {
    if (!state || state.unitPrice <= 0) return [];
    const formatPrice = quantity => {
        const quote = economy.getPolychromePurchasePrice(message, quantity);
        if (!quote) return "indisponível";
        const discount = quote.discountBasisPoints
            ? ` (-${(quote.discountBasisPoints / 100).toLocaleString("pt-BR")}%; normal ${economy.formatMoney(quote.regularPrice)})`
            : "";
        return `${economy.formatMoney(quote.price)}${discount}`;
    };
    const lines = [
        `🌈 ID ${economy.POLYCHROME_MARKET_ITEM_ID}. Policromos`,
        `Preço (1): ${formatPrice(1)}`,
        ...state.quantityDiscounts.map(tier =>
            `Preço (${tier.quantity}+): ${formatPrice(tier.quantity)}`
        ),
        `Compre: ${prefix}comprar ${economy.POLYCHROME_MARKET_ITEM_ID} <quantidade>.`
    ];
    if (state.converterEnabled) {
        lines.push(`Converta Monocromos: ${prefix}trocar_monocromo <quantidade> (taxa 1:1).`);
    }
    return lines;
}

function plainStorePrice(item, message) {
    const price = getStorePrice(item, message);
    return price.discountBasisPoints
        ? `${economy.formatMoney(price.price)} (-${(price.discountBasisPoints / 100).toLocaleString("pt-BR")}%; normal ${economy.formatMoney(price.regularPrice)})`
        : economy.formatMoney(item.price);
}

function formatStorePrice(item, message, platform) {
    const price = getStorePrice(item, message);
    if (!price.discountBasisPoints) return economy.formatMoney(item.price);
    const discount = `${(price.discountBasisPoints / 100).toLocaleString("pt-BR")}%`;
    return platform === "telegram"
        ? `<s>${escapeHtml(economy.formatMoney(price.regularPrice))}</s> <b>${escapeHtml(economy.formatMoney(price.price))}</b> 🏷️ -${discount}`
        : platform === "whatsapp"
            ? `~${economy.formatMoney(price.regularPrice)}~ ${economy.formatMoney(price.price)} 🏷️ -${discount}`
            : `~~${economy.formatMoney(price.regularPrice)}~~ **${economy.formatMoney(price.price)}** 🏷️ -${discount}`;
}

function escapeHtml(value) {
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}
