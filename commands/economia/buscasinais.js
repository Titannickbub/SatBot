const economy = require("../../functions/economy");
const rpgCatalog = require("../../functions/rpgMaker");
const signalSearchBanner = require("../../functions/signalSearchBanner");
const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require("discord.js");

const LEVEL_ALIASES = new Map([
    ["especializada", "especializada"],
    ["especializado", "especializada"],
    ["especial", "especializada"],
    ["local", "local"]
]);

const LOCAL_RARITY_LABELS = {
    comum: "Comum",
    incomum: "Incomum",
    raro: "Raro",
    epico: "Épico",
    lendario: "Lendário"
};

const RESET_EMOJIS = {
    work: "💼",
    fishing: "🎣",
    mining: "⛏️",
    casino: "🎰",
    transfer: "💸",
    robbery: "🥷",
    all: "🔄",
    shield: "🛡️",
    monocromo: "🎟️"
};

module.exports = {
    name: "buscasinais",
    aliases: [
        "busca",
        "sinais",
        "buscar",
        "buscarsinais",
        "buscarsinal",
        "buscasinal",
        "busca_sinais",
        "buscar_sinais",
        "buscar_sinal",
        "busca_sinal"
    ],
    category: "economia",
    description: "Faça buscas de sinais usando Monocromos e SatCoins para obter prêmios, resets, cosméticos e personagens RPG.",
    usage: "{prefix}buscasinais help",

    async execute(message) {
        if (!economy.getScope(message)) {
            return message.reply({ text: "❌ A busca de sinais só funciona em grupos ou servidores." });
        }

        const [rawLevel, rawQuantity] = message.args || [];
        const prefix = message.prefix || "!";
        if (normalizeText(rawLevel) === "itens" || normalizeText(rawLevel) === "premios") {
            return replyPrizeCatalog(message, rawQuantity);
        }
        const levelKey = normalizeLevel(rawLevel);
        if (!rawLevel) {
            return replyHighlights(message);
        }
        if (["help", "ajuda"].includes(normalizeText(rawLevel)) || !levelKey) {
            if (!["help", "ajuda"].includes(normalizeText(rawLevel))) {
                return message.reply({
                    text: `❌ Modalidade inválida. Use ${prefix}buscasinais especializada ou ${prefix}buscasinais local.`
                });
            }
            return replyHelp(message, prefix);
        }

        const quantity = rawQuantity === undefined ? 1 : ["10", "x10", "dez"].includes(normalizeText(rawQuantity)) ? 10 : null;
        if (quantity === null) {
            return message.reply({ text: `❌ Quantidade inválida. Use ${prefix}buscasinais ${levelKey} ou ${prefix}buscasinais ${levelKey} x10.` });
        }

        const result = levelKey === "local"
            ? await economy.searchLocalSignals(message, quantity)
            : await economy.searchSignals(message, levelKey, quantity);
        if (!result.searched) {
            if (result.reason === "disabled") {
                return message.reply({
                    text: levelKey === "especializada"
                        ? "❌ A Busca Especializada foi desativada pelos administradores deste grupo/servidor."
                        : "❌ A Busca Local ainda não foi configurada e ativada pelos administradores deste grupo/servidor."
                });
            }
            if (result.reason === "unavailable-prizes") {
                return message.reply({ text: "❌ Uma raridade da Busca Local está sem prêmios ativos. Isso pode acontecer se ela só tiver personagens e o RPG estiver desativado. Avise os administradores para revisar a configuração." });
            }
            if (result.reason === "missing-account") {
                return message.reply({ text: "❌ Não foi possível localizar sua conta nesta comunidade. Tente novamente." });
            }
            if (result.reason === "insufficient-balance") {
                return message.reply({
                    text: `❌ Saldo insuficiente: faltam ${economy.formatMoney(result.price)} na carteira. O saldo do cofre não pode ser usado.`
                });
            }
            return message.reply({ text: "❌ Não foi possível fazer esta busca. Verifique o nível e a quantidade." });
        }
        return replyResults(message, result);
    },

    async handleInteraction(interaction) {
        const componentId = interaction.customId || interaction.callbackQuery?.data || "";
        const parts = String(componentId).split(":");
        const [commandName, action] = parts;
        if (commandName !== "buscasinais") return false;

        const isTelegram = Boolean(interaction.callbackQuery);
        const isDiscord = !isTelegram &&
            (interaction.isButton?.() || interaction.isStringSelectMenu?.());
        if (!isTelegram && !isDiscord) return false;

        if (action === "choose") {
            const level = parts[2];
            const quantity = Number(parts[3]);
            await beginSignalPurchase(interaction, level, quantity);
            return true;
        }

        const message = createSignalInteractionMessage(interaction);
        if (action === "details") {
            const level = parts[2];
            if (!["especializada", "local"].includes(level)) return false;
            if (!economy.getScope(message)) {
                return isTelegram
                    ? interaction.answerCbQuery("A busca de sinais só funciona em grupos ou servidores.", { show_alert: true })
                    : interaction.reply({ content: "❌ A busca de sinais só funciona em grupos ou servidores.", ephemeral: true });
            }
            await replySignalDetails(interaction, message, level);
            return true;
        }

        if (action === "back") {
            const ownerId = parts[3];
            if (message.userId !== ownerId) {
                if (isTelegram) {
                    await interaction.answerCbQuery("Esta navegação pertence a outra pessoa.", { show_alert: true });
                } else {
                    await interaction.reply({ content: "❌ Esta navegação pertence a outra pessoa.", ephemeral: true });
                }
                return true;
            }
            await updateSignalSelection(interaction, message, null, false);
            return true;
        }

        if (action !== "confirm" && action !== "cancel") return false;
        const ownerId = parts[2];
        const level = parts[3];
        const quantity = Number(parts[4]);
        const expectedPrice = action === "confirm"
            ? Number.parseInt(parts[5], 36)
            : null;
        if (message.userId !== ownerId) {
            if (isTelegram) {
                await interaction.answerCbQuery("Esta confirmação pertence a outra pessoa.", { show_alert: true });
            } else {
                await interaction.reply({ content: "❌ Esta confirmação pertence a outra pessoa.", ephemeral: true });
            }
            return true;
        }
        if (action === "cancel") {
            await updateSignalSelection(interaction, message, "Busca cancelada.", false);
            return true;
        }
        await completeSignalPurchase(interaction, message, level, quantity, expectedPrice);
        return true;
    }
};

function normalizeText(value) {
    return String(value || "").trim().normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}

function normalizeLevel(value) {
    return LEVEL_ALIASES.get(normalizeText(value)) || null;
}

function replyHelp(message, prefix) {
    const state = economy.getSignalSearchState(message);
    const local = economy.getLocalSignalSearch(message);
    const specialized = state.levels.especializada;
    const rpgAvailability = local.rpgEnabled
        ? "e personagens RPG"
        : "(personagens RPG apenas com o modo RPG ativado)";
    const localGuarantees = Object.entries(local.pullsUntilGuarantee)
        .filter(([, pulls]) => pulls !== null)
        .map(([rarity, pulls]) => `${LOCAL_RARITY_LABELS[rarity]} em até ${pulls} busca(s)`);
    const lines = [
        "📝 Escolha uma modalidade:",
        `🎟️ Monocromos: ${state.monochromes}`,
        `🎟️ Policromos: ${state.polychromes}`,
        `• Especializada: ${formatSignalSearchPrice(state.monochromes > 0 ? 0 : specialized.price)} por busca`,
        `  x10: ${formatSignalSearchPrice(specialized.price * (10 - Math.min(state.monochromes, 10)))}`,
        `  Sorteia SatCoins, resets, cosméticos ${rpgAvailability}`,
        `  Prêmio épico garantido em até ${specialized.pullsUntilEpic} busca(s)`,
        `• Local: ${economy.formatMoney(local.price)} por busca · ${local.enabled ? "ativa" : "desativada"}`,
        "  Prêmios, chances e garantias personalizados pelos administradores deste grupo/servidor",
        ...(localGuarantees.length ? [`  Garantias: ${localGuarantees.join("; ")}`] : []),
        "",
        "Consulte os itens possíveis:",
        `${prefix}buscasinais itens`,
        `${prefix}buscasinais itens especializada|local`,
        "",
        "🔟 A busca x10 usa seus Monocromos e cobra o restante da carteira.",
        "📌 O pagamento sai da carteira, nunca do cofre. As garantias são independentes por modalidade.",
        "Cosméticos repetidos e resets indisponíveis são convertidos em 50% do preço da loja.",
        "Personagem repetido concede 1 ponto de Ascensão para evoluir qualquer personagem neste grupo.",
        "",
        "Exemplos (1 busca):",
        `${prefix}buscasinais especializada`,
        `${prefix}buscasinais local`,
        "",
        "Exemplos (10 buscas):",
        `${prefix}buscasinais especializada x10`,
        `${prefix}buscasinais local x10`
    ];
    return replyNativeText(message, "✦ Busca de Sinais", lines.join("\n"), 0xb68bff);
}

async function replyPrizeCatalog(message, rawLevel) {
    const level = rawLevel ? normalizeLevel(rawLevel) : null;
    if (rawLevel && normalizeText(rawLevel) !== "todos" && !level) {
        return replyNativeText(
            message,
            "✦ Prêmios da Busca de Sinais",
            `Modalidade inválida. Use ${message.prefix || "!"}buscasinais itens especializada ou local.`
        );
    }

    const levels = level ? [level] : ["especializada", "local"];
    const state = economy.getSignalSearchState(message);
    const local = economy.getLocalSignalSearch(message);
    const sections = levels.flatMap((key, index) => [
        ...(index ? [""] : []),
        ...getPrizeCatalogSection(key, state, local)
    ]);
    const chunks = chunkLines(sections, 3200);
    for (let index = 0; index < chunks.length; index++) {
        const title = chunks.length > 1
            ? `✦ Prêmios possíveis (${index + 1}/${chunks.length})`
            : "✦ Prêmios possíveis";
        await replyPrizeCatalogChunk(message, title, chunks[index]);
    }
}

function getPrizeCatalogSection(level, state, local) {
    if (level === "especializada") {
        const resets = economy.getStoreItems()
            .filter(item => !item.product && item.key !== "all" && item.key !== "shield");
        const epicResets = economy.getStoreItems()
            .filter(item => item.rarity === economy.ITEM_RARITY.EPIC && !item.product);
        const epicCosmetics = getCosmeticPrizeNames(economy.ITEM_RARITY.EPIC);
        const bundleNames = Object.values(economy.SIGNAL_SEARCH_BUNDLES)
            .map(bundle => `${bundle.label} (${bundle.contentsLabel}; repetido: ${economy.formatMoney(bundle.duplicateReward)})`);
        const cosmeticGroups = getCosmeticPrizeGroups();
        const characters = local.rpgEnabled
            ? rpgCatalog.readCatalog().personagens
            : [];
        const prizeDescription = local.rpgEnabled
            ? "• 25% — 🎨 cosmético ou personagem RPG"
            : "• 25% — 🎨 cosmético ou pacote";
        return [
            "🛡️ ESPECIALIZADA",
            `💸 Próxima busca: ${formatSignalSearchPrice(state.monochromes > 0 ? 0 : state.levels.especializada.price)}`,
            `🎟️ Monocromos: ${state.monochromes}`,
            `🎟️ Policromos: ${state.polychromes}`,
            "",
            "🎲 Chances por busca:",
            `• 55% — 💰 SatCoins: ${economy.formatMoney(economy.SIGNAL_SEARCH_LEVELS.especializada.cashMin)} a ${economy.formatMoney(economy.SIGNAL_SEARCH_LEVELS.especializada.cashMax)}`,
            "• 20% — 🔄 reset da Loja do Bot",
            prizeDescription,
            "",
            ...formatWrappedNames("🔄 Resets possíveis:", resets.map(formatResetPrize)),
            "",
            "🎨 Cosméticos possíveis:",
            ...formatWrappedNames("🖼️ Fundos:", cosmeticGroups.backgrounds.map(name => `🖼️ ${name}`)),
            ...formatWrappedNames("🖍️ Outlines:", cosmeticGroups.outlines.map(name => `🖍️ ${name}`)),
            ...formatWrappedNames("📦 Pacotes:", bundleNames),
            ...economy.LOCAL_SIGNAL_RARITIES.flatMap(rarity => formatWrappedNames(
                `🧙 Personagens ${LOCAL_RARITY_LABELS[rarity]}:`,
                characters.filter(character => character.raridade === rarity)
                    .map(character => `${character.id} · ${character.nome}`)
            )),
            "",
            ...formatWrappedNames(
                `✨ Garantia épica (até ${state.levels.especializada.pullsUntilEpic} buscas):`,
                [
                    ...epicResets.map(formatResetPrize),
                    ...epicCosmetics,
                    ...bundleNames,
                    ...characters.filter(character => character.raridade === economy.ITEM_RARITY.EPIC)
                        .map(character => `🧙 ${character.nome}`)
                ]
            )
        ];
    }

    const lines = [
        "🏠 BUSCA LOCAL",
        `💸 Custo: ${economy.formatMoney(local.price)} por busca · ${local.enabled ? "ativa" : "desativada"}`,
        "🎲 Prêmios e chances definidos pelos administradores:",
        ""
    ];
    for (const rarity of economy.LOCAL_SIGNAL_RARITIES) {
        const tier = local.tiers[rarity];
        if (!tier.chance) continue;
        const prizes = [];
        if (tier.cashMin !== null && tier.cashMax !== null) {
            prizes.push(`💰 SatCoins ${economy.formatMoney(tier.cashMin)}–${economy.formatMoney(tier.cashMax)}`);
        }
        for (const key of tier.botItems) {
            const item = local.botItems.find(candidate => candidate.key === key);
            if (item) prizes.push(formatResetPrize(item));
        }
        for (const id of tier.marketItems) {
            const item = local.marketItems.find(candidate => candidate.id === id && candidate.quantity !== 0);
            if (item) prizes.push(`🛍️ ${item.name}`);
        }
        for (const key of tier.backgrounds) {
            const item = local.backgrounds.find(candidate => candidate.key === key);
            if (item) prizes.push(`🖼️ Fundo ${item.name}`);
        }
        for (const key of tier.outlines) {
            const item = local.outlines.find(candidate => candidate.key === key);
            if (item) prizes.push(`🖍️ Outline ${item.name}`);
        }
        for (const id of (local.rpgEnabled ? tier.characters || [] : [])) {
            const character = local.characters.find(candidate => candidate.id === id);
            if (character) prizes.push(`🧙 ${character.name}`);
        }
        const guarantee = tier.guaranteeAfter
            ? `🛡️ Garantia em até ${local.pullsUntilGuarantee[rarity]} busca(s).`
            : "";
        lines.push(`⭐ ${LOCAL_RARITY_LABELS[rarity]} · ${tier.chance}%`);
        if (guarantee) lines.push(guarantee);
        lines.push(...formatWrappedNames("🎁 Prêmios:", prizes.length ? prizes : ["nenhum disponível"]));
        lines.push("");
    }
    if (!local.tiers || !economy.LOCAL_SIGNAL_RARITIES.some(rarity => local.tiers[rarity].chance > 0)) {
        lines.push("⚠️ Nenhum prêmio configurado.");
    }
    return lines;
}

function formatResetPrize(item) {
    if (item.key === "monocromo") return "🎟️ Monocromo";
    return `${RESET_EMOJIS[item.key] || "🔄"} ${item.name}`;
}

function getCosmeticPrizeNames(rarity) {
    const groups = getCosmeticPrizeGroups(rarity);
    return [
        ...groups.backgrounds.map(name => `🖼️ Fundo ${name}`),
        ...groups.outlines.map(name => `🖍️ Outline ${name}`)
    ];
}

function getCosmeticPrizeGroups(rarity) {
    return {
        backgrounds: Object.values(economy.PROFILE_BACKGROUNDS)
            .filter(item => !rarity || item.rarity === rarity)
            .map(item => item.label),
        outlines: Object.values(economy.PROFILE_OUTLINES)
            .filter(item => !rarity || item.rarity === rarity)
            .map(item => item.label)
    };
}

function formatWrappedNames(label, names, maxLength = 68) {
    const lines = [label];
    if (!names.length) {
        lines.push("  Nenhum configurado.");
        return lines;
    }

    let line = "  ";
    for (const name of names) {
        const separator = line.trim() ? ", " : "";
        const entry = `${separator}${name}`;
        if (line.length + entry.length > maxLength && line.trim()) {
            lines.push(line);
            line = `  ${name}`;
        } else {
            line += entry;
        }
    }
    if (line.trim()) lines.push(line);
    return lines;
}

function chunkLines(lines, maxLength) {
    const chunks = [];
    let chunk = "";
    for (const line of lines) {
        const pieces = line.length > maxLength
            ? line.match(new RegExp(`.{1,${maxLength}}`, "g")) || [line]
            : [line];
        for (const piece of pieces) {
            const next = chunk ? `${chunk}\n${piece}` : piece;
            if (next.length > maxLength && chunk) {
                chunks.push(chunk);
                chunk = piece;
            } else {
                chunk = next;
            }
        }
    }
    if (chunk) chunks.push(chunk);
    return chunks;
}

function replyPrizeCatalogChunk(message, title, body) {
    const description = formatPrizeCatalogBody(body, message.platform);
    if (message.platform === "discord") {
        return message.reply({
            embed: {
                color: 0xb68bff,
                title,
                description
            }
        });
    }
    if (message.platform === "telegram") {
        return message.reply({
            text: `<b>${escapeHtml(title)}</b>\n${description}`,
            parse_mode: "HTML"
        });
    }
    return message.reply({ text: `*${title}*\n${description}` });
}

function formatPrizeCatalogBody(body, platform) {
    return body.split("\n").map(line => {
        const content = platform === "telegram"
            ? escapeHtml(line)
            : platform === "discord"
                ? escapeMarkdown(line)
                : line;
        if (!isPrizeCatalogHeading(line)) return content;
        if (platform === "telegram") return `<b>${content}</b>`;
        return platform === "discord" ? `**${content}**` : `*${content}*`;
    }).join("\n");
}

function isPrizeCatalogHeading(line) {
    return /^(?:👤 RECRUTA|🛡️ ESPECIALIZADA|🏠 BUSCA LOCAL|💸 Custo:|🎲 Chances por busca:|🎲 Prêmios e chances|🔄 Resets possíveis:|🎨 Cosméticos possíveis:|🖼️ Fundos:|🖍️ Outlines:|📦 Pacotes:|✨ Prêmio épico|✨ Garantia épica|🛡️ Garantias:|⭐ |🛡️ Garantia em|🎁 Prêmios:|⚠️ Nenhum prêmio)/.test(line);
}

function escapeMarkdown(value) {
    return String(value ?? "").replace(/([*_~`\\])/g, "\\$1");
}

function rewardLine(reward, index, isLocal = false) {
    const position = index === null ? "" : `${index + 1}. `;
    const rarity = isLocal ? ` · ${LOCAL_RARITY_LABELS[reward.rarity] || reward.rarity}` : "";
    const guarantee = isLocal && reward.guarantee
        ? ` · GARANTIA ${LOCAL_RARITY_LABELS[reward.guarantee] || reward.guarantee}`
        : reward.guarantee === "epic"
            ? " · GARANTIA ÉPICA"
            : reward.guarantee === "work"
                ? " · GARANTIA RESET DE TRABALHO"
                : "";
    if (reward.type === "money") {
        const conversion = reward.duplicateBundle
            ? " · repetição do pacote"
            : reward.converted ? " · conversão de item (50%)" : "";
        return `${position}💰 ${reward.name}: ${economy.formatMoney(reward.amount)}${rarity}${conversion}${guarantee}`;
    }
    if (reward.type === "reset") {
        const emoji = reward.itemKey === "shield"
            ? "🛡️"
            : RESET_EMOJIS[reward.itemKey] || "🔄";
        return reward.itemKey === "monocromo"
            ? `${position}${emoji} ${reward.name} recebido${rarity}${guarantee}`
            : `${position}${emoji} ${reward.name} aplicado${rarity}${guarantee}`;
    }
    if (reward.type === "market") {
        return `${position}🛍️ ${reward.name} adicionado aos pedidos da Loja Local${rarity}${guarantee}`;
    }
    if (reward.type === "bundle") {
        return `${position}📦 ${reward.name} adicionado à coleção (${reward.contentsLabel})${rarity}${guarantee}`;
    }
    if (reward.type === "character") {
        const duplicateText = reward.duplicate
            ? " repetido: +1 ponto de Ascensão"
            : " adicionado ao seu RPG neste grupo";
        return `${position}🧙 ${reward.name}${duplicateText}${rarity}${guarantee}`;
    }
    const cosmeticEmoji = reward.cosmeticType === "outline" ? "🖍️" : "🖼️";
    return `${position}${cosmeticEmoji} ${reward.name} adicionado à coleção${rarity}${guarantee}`;
}

async function replyHighlights(message) {
    try {
        const cosmetics = economy.getProfileCosmetics(message);
        const localSearch = economy.getLocalSignalSearch(message);
        const image = await signalSearchBanner.renderHighlightsBanner(
            cosmetics,
            economy.getSpecializedSignalSearchHighlight(message),
            resolveLocalHighlight(localSearch)
        );
        const prefix = message.prefix || "!";
        const levels = getSignalChoiceLevels(message);
        const searchState = economy.getSignalSearchState(message);
        const controls = !levels.length
            ? {}
            : message.platform === "discord"
                ? { components: createDiscordSignalChoices(message, levels) }
                : message.platform === "telegram"
                    ? { reply_markup: createTelegramSignalChoices(message, levels) }
                    : {};
        return await message.replyImg({
            image,
            caption: highlightsCaption(
                message.platform,
                prefix,
                localSearch.price,
                levels,
                searchState.monochromes,
                searchState.polychromes
            ),
            parse_mode: message.platform === "telegram" ? "HTML" : undefined,
            fileName: "busca-sinais-destaques.png",
            ...controls
        });
    } catch (error) {
        console.error("[BUSCA-SINAIS] Falha ao gerar ou enviar os destaques:", error.message || error);
        if (["discord", "telegram"].includes(message.platform)) {
            return message.reply(createSignalChoicesPayload(
                message,
                "O banner não pôde ser exibido agora; você ainda pode escolher uma busca."
            ));
        }
        return replyNativeText(
            message,
            "✦ Destaques da Busca de Sinais",
            "Não foi possível gerar o banner dos destaques agora. Tente novamente em alguns instantes."
        );
    }
}

function resolveLocalHighlight(local) {
    const featured = local?.featured?.[0];
    if (!featured) return null;
    if (featured.type === "character") {
        if (local.rpgEnabled === false) return null;
        const character = local.characters.find(item => item.id === featured.id);
        return character ? {
            name: character.name,
            rarity: character.rarity,
            type: "character",
            characterId: character.id,
            detail: "Personagem RPG",
            duplicateReward: "Repetido: +1 ponto de Ascensão"
        } : null;
    }
    if (featured.type === "bot") {
        const item = local.botItems.find(candidate => candidate.key === featured.key);
        return item ? { name: item.name, rarity: item.rarity, detail: "Item da Loja do Bot" } : null;
    }
    if (featured.type === "market") {
        const item = local.marketItems.find(candidate => candidate.id === featured.id);
        return item ? { name: item.name, rarity: "local", detail: "Prêmio do Mercado Local" } : null;
    }
    const catalog = featured.type === "background" ? local.backgrounds : local.outlines;
    const item = catalog.find(candidate => candidate.key === featured.key);
    if (!item) return null;
    return {
        name: `${featured.type === "background" ? "Fundo" : "Outline"} ${item.name}`,
        rarity: item.rarity,
        detail: "Cosmético de perfil",
        duplicateReward: "Repetido: 50% do preço da loja"
    };
}

function highlightsCaption(platform, prefix, localPrice, levels, monochromes, polychromes) {
    const highlights = "Veja um destaque da Busca Especializada e um da Busca Local.";
    const monochromeCount = Number(monochromes) || 0;
    const polychromeCount = Number(polychromes) || 0;
    const examples = levels.flatMap(level => {
        return [1, 10].map(quantity => [
            `${prefix}buscasinais ${level}${quantity === 10 ? " x10" : ""}`,
            level === "especializada"
                ? economy.SIGNAL_SEARCH_LEVELS.especializada.price *
                    (quantity - Math.min(monochromeCount, quantity))
                : localPrice * quantity
        ]);
    });
    const formatExample = ([command, amount]) => [
        platform === "telegram"
            ? `<code>${escapeHtml(command)}</code>`
            : `\`${command}\``,
        `💰 ${formatSignalSearchPrice(amount)}`
    ].join("\n");
    const infoCommands = platform === "telegram"
        ? [
            `Informações e regras: <code>${escapeHtml(prefix)}buscasinais ajuda</code>`,
            `Itens possíveis: <code>${escapeHtml(prefix)}buscasinais itens</code> (ou <code>${escapeHtml(prefix)}buscasinais itens especializada|local</code>)`
        ]
        : [
            `Informações e regras: \`${prefix}buscasinais ajuda\``,
            `Itens possíveis: \`${prefix}buscasinais itens\` (ou \`${prefix}buscasinais itens especializada|local\`)`
        ];
    if (platform === "telegram") {
        return [
            "<b>✦ Busca de Sinais</b>",
            highlights + " A Especializada também sorteia personagens; a Local tem prêmios definidos pelos administradores.",
            `🎟️ Monocromos: ${monochromeCount}`,
            `🎟️ Policromos: ${polychromeCount}`,
            "",
            ...infoCommands,
            "",
            "<b>Comando</b>",
            examples.map(formatExample).join("\n\n")
        ].join("\n");
    }
    if (platform === "discord") {
        return [
            "## ✦ Busca de Sinais",
            highlights + " A Especializada também sorteia personagens; a Local tem prêmios definidos pelos administradores.",
            `🎟️ Monocromos: ${monochromeCount}`,
            `🎟️ Policromos: ${polychromeCount}`,
            "",
            ...infoCommands,
            "",
            "**Comando**",
            examples.map(formatExample).join("\n\n")
        ].join("\n");
    }
    return [
        "*✦ Busca de Sinais*",
        highlights + " A Especializada também sorteia personagens; a Local tem prêmios definidos pelos administradores.",
        `🎟️ Monocromos: ${monochromeCount}`,
        `🎟️ Policromos: ${polychromeCount}`,
        "",
        ...infoCommands,
        "",
        "*Comando*",
        examples.map(formatExample).join("\n\n")
    ].join("\n");
}

function createSignalChoicesPayload(message, status = null) {
    const levels = getSignalChoiceLevels(message);
    const state = economy.getSignalSearchState(message);
    const monochromes = state.monochromes;
    const description = [
        status,
        `🎟️ Monocromos: ${monochromes}`,
        `🎟️ Policromos: ${state.polychromes}`,
        "",
        levels.length
            ? "Escolha a modalidade e a quantidade. Antes de cobrar, o bot mostrará quem está comprando e o custo total."
            : "Nenhuma modalidade de busca está ativada neste grupo ou servidor.",
        "",
        ...levels.map(level =>
            `• ${getSignalLevelLabel(level)} — x1: ${formatSignalSearchPrice(getSignalTotalPrice(message, level, 1))} · x10: ${formatSignalSearchPrice(getSignalTotalPrice(message, level, 10))}`
        ),
        message.platform === "discord" || message.platform === "telegram"
            ? "Os comandos de texto continuam disponíveis."
            : null
    ].filter(Boolean).join("\n");

    if (message.platform === "discord") {
        return {
            embed: {
                color: 0xb68bff,
                title: "✦ Escolha uma busca",
                description
            },
            components: createDiscordSignalChoices(message, levels)
        };
    }
    if (message.platform === "telegram") {
        if (!levels.length) return { text: `✦ Escolha uma busca\n\n${description}` };
        return {
            text: `✦ Escolha uma busca\n\n${description}`,
            reply_markup: createTelegramSignalChoices(message, levels)
        };
    }
    return { text: description };
}

function getSignalChoiceLevels(message) {
    const localSearch = economy.getLocalSignalSearch(message);
    const levels = localSearch.specializedEnabled ? ["especializada"] : [];
    if (localSearch.enabled) levels.push("local");
    return levels;
}

function getSignalUnitPrice(message, level) {
    return level === "local"
        ? economy.getLocalSignalSearch(message).price
        : economy.SIGNAL_SEARCH_LEVELS[level].price;
}

function getSignalTotalPrice(message, level, quantity) {
    const monochromes = level === "especializada"
        ? economy.getSignalSearchState(message).monochromes
        : 0;
    return getSignalUnitPrice(message, level) * (quantity - Math.min(monochromes, quantity));
}

function getSignalLevelLabel(level) {
    return level === "local" ? "Busca Local" : economy.SIGNAL_SEARCH_LEVELS[level].label;
}

function getSignalRewardSummary(level) {
    if (level === "especializada") return "Prêmios possíveis: SatCoins, resets, cosméticos e personagens RPG.";
    return "Prêmios, chances e garantias definidos pelos administradores desta comunidade.";
}

function createDiscordSignalChoices(message, levels = getSignalChoiceLevels(message)) {
    return levels.map(level => {
        const row = new ActionRowBuilder();
        for (const quantity of [1, 10]) {
            row.addComponents(
                new ButtonBuilder()
                    .setCustomId(`buscasinais:choose:${level}:${quantity}`)
                    .setLabel(`${getSignalLevelLabel(level)} x${quantity} · ${formatSignalSearchPrice(getSignalTotalPrice(message, level, quantity))}`)
                    .setStyle(ButtonStyle.Primary)
            );
        }
        row.addComponents(
            new ButtonBuilder()
                .setCustomId(`buscasinais:details:${level}`)
                .setLabel("Detalhes")
                .setStyle(ButtonStyle.Secondary)
        );
        return row;
    });
}

function createTelegramSignalChoices(message, levels = getSignalChoiceLevels(message)) {
    return {
        inline_keyboard: levels.map(level => {
            const buttons = [1, 10].map(quantity => ({
                text: `${getSignalLevelLabel(level)} x${quantity} · ${formatSignalSearchPrice(getSignalTotalPrice(message, level, quantity))}`,
                callback_data: `buscasinais:choose:${level}:${quantity}`
            }));
            buttons.push({
                text: "ℹ️ Detalhes",
                callback_data: `buscasinais:details:${level}`
            });
            return buttons;
        })
    };
}

async function replySignalDetails(interaction, message, level) {
    const state = economy.getSignalSearchState(message);
    const local = economy.getLocalSignalSearch(message);
    const sections = getPrizeCatalogSection(level, state, local);
    const chunks = chunkLines(sections, 3200);
    const ownerId = message.userId;
    const backId = `buscasinais:back:select:${ownerId}`;
    if (message.platform === "telegram") {
        await interaction.answerCbQuery("Detalhes enviados.");
    }

    for (let index = 0; index < chunks.length; index++) {
        const title = chunks.length > 1
            ? `✦ Detalhes da ${getSignalLevelLabel(level)} (${index + 1}/${chunks.length})`
            : `✦ Detalhes da ${getSignalLevelLabel(level)}`;
        const body = formatPrizeCatalogBody(chunks[index], message.platform);
        if (message.platform === "discord") {
            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId(backId)
                    .setLabel("Voltar às buscas")
                    .setStyle(ButtonStyle.Secondary)
            );
            const response = {
                embeds: [{ color: 0xb68bff, title, description: body }],
                components: [row],
                ephemeral: true
            };
            if (index === 0) await interaction.reply(response);
            else await interaction.followUp(response);
            continue;
        }

        await interaction.reply(
            `<b>${escapeHtml(title)}</b>\n${body}`,
            {
                parse_mode: "HTML",
                reply_markup: {
                    inline_keyboard: [[{
                        text: "⬅️ Voltar às buscas",
                        callback_data: backId
                    }]]
                },
                ...(message.threadId ? { message_thread_id: Number(message.threadId) } : {})
            }
        );
    }
}

async function beginSignalPurchase(interaction, level, quantity) {
    const isTelegram = Boolean(interaction.callbackQuery);
    const message = createSignalInteractionMessage(interaction);
    if (!["especializada", "local"].includes(level) ||
        (quantity !== 1 && quantity !== 10)) {
        return isTelegram
            ? interaction.answerCbQuery("Modalidade ou quantidade inválida.", { show_alert: true })
            : interaction.reply({ content: "❌ Modalidade ou quantidade inválida.", ephemeral: true });
    }
    if (!economy.getScope(message)) {
        return isTelegram
            ? interaction.answerCbQuery("A busca de sinais só funciona em grupos ou servidores.", { show_alert: true })
            : interaction.reply({ content: "❌ A busca de sinais só funciona em grupos ou servidores.", ephemeral: true });
    }
    if (level === "local" && !economy.getLocalSignalSearch(message).enabled) {
        return isTelegram
            ? interaction.answerCbQuery("A Busca Local está desativada neste grupo.", { show_alert: true })
            : interaction.reply({ content: "❌ A Busca Local está desativada neste servidor.", ephemeral: true });
    }
    if (level === "especializada" && !economy.getLocalSignalSearch(message).specializedEnabled) {
        return isTelegram
            ? interaction.answerCbQuery("A Busca Especializada está desativada neste grupo.", { show_alert: true })
            : interaction.reply({ content: "❌ A Busca Especializada está desativada neste servidor.", ephemeral: true });
    }

    const state = economy.getSignalSearchState(message);
    const monochromesUsed = level === "especializada"
        ? Math.min(state.monochromes, quantity)
        : 0;
    const totalPrice = getSignalUnitPrice(message, level) * (quantity - monochromesUsed);
    if (!Number.isSafeInteger(totalPrice)) {
        return isTelegram
            ? interaction.answerCbQuery("O custo desta busca está inválido. Avise os administradores.", { show_alert: true })
            : interaction.reply({ content: "❌ O custo desta busca está inválido. Avise os administradores.", ephemeral: true });
    }
    const ownerId = String(message.userId);
    const priceCode = getSignalUnitPrice(message, level).toString(36);
    const confirmation = [
        "✦ Confirmar busca de sinais",
        `👤 Comprador: ${getSignalBuyer(message)}`,
        `🔎 Modalidade: ${getSignalLevelLabel(level)}`,
        `🔢 Quantidade: ${quantity} busca${quantity === 1 ? "" : "s"}`,
        ...(level === "especializada" ? [`🎟️ Monocromos: ${state.monochromes}`] : []),
        `💰 Pagamento previsto em SatCoins: ${formatSignalSearchPrice(totalPrice)}`,
        `💳 Saldo na carteira: ${formatSignalSearchPrice(state.balance)}`,
        getSignalRewardSummary(level),
        `O valor será descontado da carteira. Use ${message.prefix}buscasinais itens ${level} para ver a lista completa de prêmios.`
    ].join("\n");
    const confirmData = `buscasinais:confirm:${ownerId}:${level}:${quantity}:${priceCode}`;
    const cancelData = `buscasinais:cancel:${ownerId}:${level}:${quantity}`;
    const backData = `buscasinais:back:select:${ownerId}`;

    if (isTelegram) {
        await interaction.answerCbQuery("Confirmação enviada.");
        return interaction.reply(confirmation, {
            reply_markup: {
                inline_keyboard: [[
                    { text: "✅ Confirmar busca", callback_data: confirmData },
                    { text: "Cancelar", callback_data: cancelData },
                    { text: "⬅️ Voltar", callback_data: backData }
                ]]
            },
            ...(message.threadId ? { message_thread_id: Number(message.threadId) } : {})
        });
    }

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(confirmData)
            .setLabel("Confirmar busca")
            .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
            .setCustomId(cancelData)
            .setLabel("Cancelar")
            .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId(backData)
            .setLabel("Voltar")
            .setStyle(ButtonStyle.Secondary)
    );
    return interaction.reply({
        content: confirmation,
        components: [row],
        ephemeral: true
    });
}

async function updateSignalSelection(interaction, message, status, acknowledged) {
    const payload = createSignalChoicesPayload(message, status);
    if (message.platform === "discord") {
        const interactionPayload = {
            embeds: [payload.embed],
            components: payload.components
        };
        return acknowledged
            ? interaction.editReply(interactionPayload)
            : interaction.update(interactionPayload);
    }

    if (!acknowledged) await interaction.answerCbQuery();
    return interaction.editMessageText(payload.text, {
        reply_markup: payload.reply_markup
    });
}

async function completeSignalPurchase(interaction, message, level, quantity, expectedPrice) {
    if (!["especializada", "local"].includes(level) ||
        (quantity !== 1 && quantity !== 10)) {
        await updateSignalSelection(interaction, message, "Modalidade ou quantidade inválida.", false);
        return;
    }
    if (level === "local" && !economy.getLocalSignalSearch(message).enabled) {
        await updateSignalSelection(interaction, message, "A Busca Local foi desativada. Escolha outra modalidade.", false);
        return;
    }
    if (level === "especializada" && !economy.getLocalSignalSearch(message).specializedEnabled) {
        await updateSignalSelection(interaction, message, "A Busca Especializada foi desativada. Escolha outra modalidade.", false);
        return;
    }

    const unitPrice = getSignalUnitPrice(message, level);
    if (!Number.isSafeInteger(expectedPrice) || unitPrice !== expectedPrice) {
        await updateSignalSelection(
            interaction,
            message,
            "⚠️ O preço desta modalidade mudou. Confira o valor atualizado antes de tentar novamente.",
            false
        );
        return;
    }

    if (message.platform === "telegram") {
        await interaction.answerCbQuery("Busca iniciada.");
        await interaction.editMessageText("🔎 Busca em andamento...", { reply_markup: { inline_keyboard: [] } });
    } else {
        await interaction.update({ content: "🔎 Busca em andamento...", components: [] });
    }

    const result = level === "local"
        ? await economy.searchLocalSignals(message, quantity)
        : await economy.searchSignals(message, level, quantity);
    if (!result.searched) {
        await updateSignalSelection(
            interaction,
            message,
            getSignalSearchError(result, message, level),
            true
        );
        return;
    }

    await replyResults(message, result);
    const resultText = `✅ ${quantity} busca${quantity === 1 ? "" : "s"} concluída${quantity === 1 ? "" : "s"}. O resultado foi enviado abaixo.`;
    await updateSignalSelection(interaction, message, resultText, true);
}

function getSignalSearchError(result, message, level) {
    if (result.reason === "disabled") {
        return level === "especializada"
            ? "❌ A Busca Especializada foi desativada. Escolha outra modalidade."
            : "❌ A Busca Local foi desativada. Escolha outra modalidade.";
    }
    if (result.reason === "unavailable-prizes") {
        return "❌ Uma raridade da Busca Local está sem prêmios ativos. Se ela só tiver personagens e o RPG estiver desativado, avise um administrador para revisar a configuração.";
    }
    if (result.reason === "missing-account") {
        return "❌ Não foi possível localizar sua conta nesta comunidade.";
    }
    if (result.reason === "insufficient-balance") {
        return `❌ Saldo insuficiente: faltam ${formatSignalSearchPrice(result.price)} na carteira.`;
    }
    return `❌ Não foi possível fazer esta busca. Confira a modalidade com ${message.prefix}buscasinais ${level}.`;
}

function getSignalBuyer(message) {
    return message.username && message.username !== message.displayName
        ? `${message.displayName || message.username} (@${message.username})`
        : message.displayName || message.username || message.userId;
}

function createSignalInteractionMessage(interaction) {
    const prefix = require("../../functions/config").getConfig().prefix || "!";
    if (interaction.callbackQuery) {
        const sourceMessage = interaction.callbackQuery.message;
        const chat = sourceMessage.chat;
        const threadId = sourceMessage.message_thread_id ? Number(sourceMessage.message_thread_id) : null;
        return {
            platform: "telegram",
            chatId: String(chat.id),
            chatName: chat.title || null,
            chatType: chat.type,
            isPrivate: chat.type === "private",
            threadId: threadId ? String(threadId) : null,
            userId: String(interaction.from.id),
            username: interaction.from.username || null,
            displayName: [interaction.from.first_name, interaction.from.last_name]
                .filter(Boolean).join(" ") || interaction.from.username || String(interaction.from.id),
            prefix,
            raw: { chat },
            reply: payload => interaction.reply(payload.text || "", {
                ...(payload.parse_mode ? { parse_mode: payload.parse_mode } : {}),
                ...(payload.reply_markup ? { reply_markup: payload.reply_markup } : {}),
                ...(threadId ? { message_thread_id: threadId } : {})
            }),
            replyImg: data => interaction.replyWithPhoto({ source: data.image }, {
                caption: data.caption || data.text || "",
                ...(data.parse_mode ? { parse_mode: data.parse_mode } : {}),
                ...(threadId ? { message_thread_id: threadId } : {})
            })
        };
    }

    return {
        platform: "discord",
        chatId: String(interaction.channelId),
        guildId: interaction.guildId ? String(interaction.guildId) : null,
        chatType: interaction.guildId ? "group" : "private",
        isPrivate: !interaction.guildId,
        userId: String(interaction.user.id),
        username: interaction.user.username,
        displayName: interaction.member?.displayName || interaction.user.globalName || interaction.user.username,
        prefix,
        raw: { guild: interaction.guild, guildId: interaction.guildId },
        reply: payload => interaction.followUp({
            ...(payload.embed ? { embeds: [payload.embed] } : {}),
            ...(payload.text ? { content: payload.text } : {}),
            ephemeral: false
        }),
        replyImg: data => {
            const fileName = data.fileName || "busca-sinais-resultado.png";
            return interaction.followUp({
                embeds: [{
                    description: data.caption || "",
                    image: { url: `attachment://${fileName}` }
                }],
                files: [{ attachment: data.image, name: fileName }],
                ephemeral: false
            });
        }
    };
}

function formatSignalSearchPrice(amount) {
    return economy.formatMoney(amount).replace(/💷/g, " SatCoins");
}

async function replyResults(message, result) {
    if (result.level === "local") return replyLocalResults(message, result);
    const isBatch = result.quantity === 10;
    const state = result.state.levels[result.level];
    const title = `Busca Especializada${isBatch ? " x10" : ""}`;
    const lines = [
        `✦ ${title} concluída`,
        `Pago em SatCoins: ${economy.formatMoney(result.price)}`,
        `🎟️ Monocromos: ${result.monochromes}`,
        "",
        ...result.rewards.map((reward, index) => rewardLine(reward, isBatch ? index : null)),
        "",
        `Saldo na carteira: ${economy.formatMoney(result.balance)}`,
        `Épico garantido em até ${state.pullsUntilEpic} busca(s).`
    ];
    try {
        const cosmetics = economy.getProfileCosmetics(message);
        const image = await signalSearchBanner.renderResultBanner(result, cosmetics);
        return await message.replyImg({
            image,
            caption: nativeCaption(message.platform, [
                [`**✦ ${title} concluída**`, `<b>✦ ${escapeHtml(title)} concluída</b>`, `*✦ ${title} concluída*`],
                `${isBatch ? "10 sinais revelados" : "Sinal revelado"} · Pago ${economy.formatMoney(result.price)}`,
                `Saldo na carteira: ${economy.formatMoney(result.balance)}`,
                `🎟️ Monocromos: ${result.monochromes}`,
                `Épico garantido em até ${state.pullsUntilEpic} busca(s).`
            ]),
            parse_mode: message.platform === "telegram" ? "HTML" : undefined,
            fileName: "busca-sinais-resultado.png"
        });
    } catch (error) {
        console.error("[BUSCA-SINAIS] Falha ao gerar ou enviar o banner do resultado:", error.message || error);
        return replyNativeText(
            message,
            `✦ ${title} concluída`,
            `${lines.slice(1).join("\n")}\n\nO banner não pôde ser enviado; estes são os resultados em texto.`
        );
    }
}

async function replyLocalResults(message, result) {
    const isBatch = result.quantity === 10;
    const title = `Busca Local${isBatch ? " x10" : ""}`;
    const guaranteeLines = Object.entries(result.state.pullsUntilGuarantee)
        .filter(([, pulls]) => pulls !== null)
        .map(([rarity, pulls]) => `Garantia ${LOCAL_RARITY_LABELS[rarity]} em até ${pulls} busca(s)`);
    const lines = [
        `✦ ${title} concluída`,
        `Custo: ${economy.formatMoney(result.price)}`,
        "",
        ...result.rewards.map((reward, index) => rewardLine(reward, isBatch ? index : null, true)),
        "",
        `Saldo na carteira: ${economy.formatMoney(result.balance)}`,
        ...guaranteeLines
    ];
    try {
        const cosmetics = economy.getProfileCosmetics(message);
        const image = await signalSearchBanner.renderResultBanner(result, cosmetics);
        return await message.replyImg({
            image,
            caption: nativeCaption(message.platform, [
                [`**✦ ${title} concluída**`, `<b>✦ ${escapeHtml(title)} concluída</b>`, `*✦ ${title} concluída*`],
                `${isBatch ? "10 sinais revelados" : "Sinal revelado"} · Custo ${economy.formatMoney(result.price)}`,
                `Saldo na carteira: ${economy.formatMoney(result.balance)}`,
                ...guaranteeLines
            ]),
            parse_mode: message.platform === "telegram" ? "HTML" : undefined,
            fileName: "busca-sinais-resultado.png"
        });
    } catch (error) {
        console.error("[BUSCA-SINAIS] Falha ao gerar ou enviar o banner do resultado:", error.message || error);
        return replyNativeText(
            message,
            `✦ ${title} concluída`,
            `${lines.slice(1).join("\n")}\n\nO banner não pôde ser enviado; estes são os resultados em texto.`
        );
    }
}

function nativeCaption(platform, lines) {
    const title = lines[0][platform === "discord" ? 0 : platform === "telegram" ? 1 : 2];
    return [title, ...lines.slice(1)].join("\n");
}

function replyNativeText(message, title, body, color = 0xb68bff) {
    if (message.platform === "discord") {
        return message.reply({
            embed: {
                color,
                title,
                description: body
            }
        });
    }
    if (message.platform === "telegram") {
        return message.reply({
            text: `<b>${escapeHtml(title)}</b>\n${escapeHtml(body)}`,
            parse_mode: "HTML"
        });
    }
    return message.reply({ text: `*${title}*\n${body}` });
}

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}
