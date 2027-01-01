const economy = require("../../functions/economy");
const imageBanner = require("../../functions/imageBanner");
const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require("discord.js");

module.exports = {
    name: "comprar",
    aliases: ["buy", "comprar2"],
    category: "economia/loja",
    description: `🛍️ Compra itens da loja local, resets, itens de proteção ou cosméticos usando seus satcoins.

📝 1. Compre informando o número ou nome do item da loja:
{prefix}comprar 1
{prefix}comprar resetar trabalho
{prefix}comprar monocromos 2
{prefix}comprar ${economy.POLYCHROME_MARKET_ITEM_ID} 2
{prefix}comprar 9 2
{prefix}comprar escudo
{prefix}comprar 2000
{prefix}comprar fundo azul
{prefix}comprar linha azul

Consulte a {prefix}loja para verificar a lista de produtos, números e preços atuais. Compras de Monocromos permitem informar a quantidade e os botões oferecem 1x, 5x, 10x e a quantidade necessária para completar 10. Comprando 10 ou mais Monocromos de uma vez, você ganha 10% de desconto.
Para comprar Policromos, consulte o ID na {prefix}loja e use {prefix}comprar <id> [quantidade]; o saldo é creditado na hora.
Para comprar outro item da loja configurada pelos administradores, use {prefix}loja2 e informe o ID (a partir de 1001) ou nome. Esses pedidos aguardam entrega manual e podem ser cancelados pela equipe.
Fundos cosméticos podem ser comprados pelo ID (a partir de 2000) ou com "fundo <cor>". Outlines das bolhas usam IDs a partir de 3000 ou "linha <cor>".
Círculos de perfil usam IDs a partir de 4000 ou "circulo <cor>"; efeitos usam IDs a partir de 5000 ou "efeito <nome>".

⚠️ Resets só podem ser comprados após esgotar o limite diário da atividade correspondente.`,
    usage: "{prefix}comprar [texto]",

    async beginPurchase(interaction, itemKey) {
        const isTelegram = Boolean(interaction.callbackQuery);
        const message = isTelegram
            ? createTelegramPurchaseMessage(interaction)
            : createDiscordPurchaseMessage(interaction);
        const isPolychromeSelection = ["policromo", "policromos", "polychromes"].includes(itemKey);
        const item = isPolychromeSelection ? null : getStoreItem(itemKey);

        if (!isPolychromeSelection && !item) {
            return isTelegram
                ? interaction.answerCbQuery("Esse item não está mais disponível.", { show_alert: true })
                : interaction.reply({ content: "❌ Esse item não está mais disponível.", ephemeral: true });
        }
        if (!economy.getScope(message)) {
            return isTelegram
                ? interaction.answerCbQuery("A loja só funciona em grupos ou servidores.", { show_alert: true })
                : interaction.reply({ content: "❌ A loja só funciona em grupos ou servidores.", ephemeral: true });
        }
        if (!economy.isEnabled(message)) {
            return isTelegram
                ? interaction.answerCbQuery("A economia está desativada neste grupo.", { show_alert: true })
                : interaction.reply({ content: "❌ A economia está desativada neste servidor.", ephemeral: true });
        }

        const ownerId = String(message.userId);
        if (isPolychromeSelection) {
            const market = economy.getPolychromeMarket(message);
            if (!market || market.unitPrice <= 0) {
                return isTelegram
                    ? interaction.answerCbQuery("A compra de Policromos não está configurada na Loja de resets.", { show_alert: true })
                    : interaction.reply({ content: "❌ A compra de Policromos ainda não está configurada na Loja de resets.", ephemeral: true });
            }
            return sendPolychromeQuantityPicker(interaction, message, market, ownerId);
        }
        if (item.key === "monocromo") {
            return sendMonochromeQuantityPicker(interaction, message, item, ownerId);
        }
        const confirmation = getPurchaseConfirmation(item, message);
        if (isTelegram) {
            await interaction.answerCbQuery("Confirmação enviada.");
            return interaction.reply(confirmation, {
                reply_markup: {
                    inline_keyboard: [[
                        {
                            text: "✅ Confirmar compra",
                            callback_data: `comprar:telegram:confirm:${ownerId}:${item.key}`
                        },
                        {
                            text: "Cancelar",
                            callback_data: `comprar:telegram:cancel:${ownerId}:${item.key}`
                        }
                    ]]
                },
                ...(message.threadId ? { message_thread_id: Number(message.threadId) } : {})
            });
        }

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`comprar:discord:confirm:${ownerId}:${item.key}`)
                .setLabel("Confirmar compra")
                .setStyle(ButtonStyle.Success),
            new ButtonBuilder()
                .setCustomId(`comprar:discord:cancel:${ownerId}:${item.key}`)
                .setLabel("Cancelar")
                .setStyle(ButtonStyle.Secondary)
        );
        return interaction.reply({
            content: confirmation,
            components: [row],
            ephemeral: true
        });
    },

    async beginCommunityPurchase(interaction, itemId) {
        const isTelegram = Boolean(interaction.callbackQuery);
        const message = isTelegram
            ? createTelegramPurchaseMessage(interaction)
            : createDiscordPurchaseMessage(interaction);
        if (!economy.getScope(message)) {
            return isTelegram
                ? interaction.answerCbQuery("A loja só funciona em grupos ou servidores.", { show_alert: true })
                : interaction.reply({ content: "❌ A loja só funciona em grupos ou servidores.", ephemeral: true });
        }
        const store = economy.getCommunityMarket(message);
        const item = store?.items.find(candidate => String(candidate.id) === String(itemId));

        if (!item) {
            return isTelegram
                ? interaction.answerCbQuery("Esse item não está mais disponível.", { show_alert: true })
                : interaction.reply({ content: "❌ Esse item não está mais disponível.", ephemeral: true });
        }
        if (item.quantity === 0) {
            return isTelegram
                ? interaction.answerCbQuery("Esse item está esgotado no momento.", { show_alert: true })
                : interaction.reply({ content: "❌ Esse item está esgotado no momento.", ephemeral: true });
        }
        if (!economy.isEnabled(message)) {
            return isTelegram
                ? interaction.answerCbQuery("A economia está desativada neste grupo.", { show_alert: true })
                : interaction.reply({ content: "❌ A economia está desativada neste servidor.", ephemeral: true });
        }

        const ownerId = String(message.userId);
        const pricing = economy.getDiscountedPurchasePrice(message, "community_market", item.price);
        const priceCode = pricing.price.toString(36);
        const isVipOffer = Boolean(item.vipOfferId);
        const confirmation = [
            isVipOffer ? "👑 Confirmar compra do VIP local" : "🛍️ Confirmar pedido da loja local",
            `👤 Comprador: ${getPurchaseBuyer(message)}`,
            `📦 Item: ${item.name}`,
            ...(pricing.discountBasisPoints
                ? [`💰 Valor: ~~${economy.formatMoney(pricing.regularPrice)}~~ ${economy.formatMoney(pricing.price)} 🏷️ -${(pricing.discountBasisPoints / 100).toLocaleString("pt-BR")}%`]
                : [`💰 Valor: ${economy.formatMoney(item.price)}`]),
            item.quantity === null ? "Estoque: infinito" : `Estoque disponível: ${item.quantity}`,
            "",
            isVipOffer
                ? "O VIP local será ativado automaticamente após a confirmação."
                : "O pedido será enviado para entrega manual após a confirmação."
        ].join("\n");

        if (isTelegram) {
            await interaction.answerCbQuery("Confirmação enviada.");
            return interaction.reply(confirmation, {
                reply_markup: {
                    inline_keyboard: [[
                        {
                            text: isVipOffer ? "✅ Confirmar compra" : "✅ Confirmar pedido",
                            callback_data: `comprar:tc:${ownerId}:${item.id}:${priceCode}`
                        },
                        {
                            text: "Cancelar",
                            callback_data: `comprar:tx:${ownerId}:${item.id}`
                        }
                    ]]
                },
                ...(message.threadId ? { message_thread_id: Number(message.threadId) } : {})
            });
        }

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`comprar:discord:community:confirm:${ownerId}:${item.id}:${priceCode}`)
                .setLabel(isVipOffer ? "Confirmar compra" : "Confirmar pedido")
                .setStyle(ButtonStyle.Success),
            new ButtonBuilder()
                .setCustomId(`comprar:discord:community:cancel:${ownerId}:${item.id}`)
                .setLabel("Cancelar")
                .setStyle(ButtonStyle.Secondary)
        );
        return interaction.reply({
            content: confirmation,
            components: [row],
            ephemeral: true
        });
    },

    async beginCosmeticPurchase(interaction, type, key) {
        const isTelegram = Boolean(interaction.callbackQuery);
        const message = isTelegram
            ? createTelegramPurchaseMessage(interaction)
            : createDiscordPurchaseMessage(interaction);
        const cosmetic = getCosmeticItem(type, key, message);
        if (!cosmetic) {
            return isTelegram
                ? interaction.answerCbQuery("Esse cosmético não está mais disponível.", { show_alert: true })
                : interaction.reply({ content: "❌ Esse cosmético não está mais disponível.", ephemeral: true });
        }
        if (!economy.getScope(message)) {
            return isTelegram
                ? interaction.answerCbQuery("A loja só funciona em grupos ou servidores.", { show_alert: true })
                : interaction.reply({ content: "❌ A loja só funciona em grupos ou servidores.", ephemeral: true });
        }
        if (!economy.isEnabled(message)) {
            return isTelegram
                ? interaction.answerCbQuery("A economia está desativada neste grupo.", { show_alert: true })
                : interaction.reply({ content: "❌ A economia está desativada neste servidor.", ephemeral: true });
        }

        const state = economy.getProfileCosmetics(message);
        const alreadyOwned = getOwnedCosmetics(state, type).includes(key);
        const ownerId = String(message.userId);
        const priceCode = cosmetic.price.toString(36);
        let preview;
        try {
            preview = await renderCosmeticPreview(type, key);
        } catch (error) {
            console.error("[COMPRAR] Não foi possível gerar a prévia do cosmético:", error.message || error);
            return isTelegram
                ? interaction.answerCbQuery("Não foi possível gerar a prévia agora. Tente novamente.", { show_alert: true })
                : interaction.reply({ content: "❌ Não foi possível gerar a prévia agora. Tente novamente.", ephemeral: true });
        }
        if (preview.error) {
            return isTelegram
                ? interaction.answerCbQuery(preview.error, { show_alert: true })
                : interaction.reply({ content: `❌ ${preview.error}`, ephemeral: true });
        }
        const confirmation = [
            "🎨 Confirmar cosmético",
            `👤 Comprador: ${getPurchaseBuyer(message)}`,
            `🧩 Item: ${cosmetic.item.label} (${typeLabel(type)})`,
            `💰 Valor: ${alreadyOwned
                ? "Sem custo — você já possui este item"
                : cosmetic.discountBasisPoints
                    ? `${economy.formatMoney(cosmetic.regularPrice)} → ${economy.formatMoney(cosmetic.price)} 🏷️ -${(cosmetic.discountBasisPoints / 100).toLocaleString("pt-BR")}%`
                    : economy.formatMoney(cosmetic.price)}`,
            "",
            alreadyOwned
                ? "Ao confirmar, o cosmético será aplicado sem nova cobrança."
                : "O cosmético será comprado e aplicado após a confirmação.",
            "",
            preview.caption
        ].join("\n");
        const fileName = `cosmetico-${type}-${key}.png`;

        if (isTelegram) {
            await interaction.answerCbQuery("Confirmação enviada.");
            return interaction.replyWithPhoto({ source: preview.buffer }, {
                caption: confirmation,
                reply_markup: {
                    inline_keyboard: [[
                        {
                            text: alreadyOwned ? "✅ Aplicar cosmético" : "✅ Confirmar compra",
                            callback_data: `comprar:cc:${ownerId}:${cosmetic.typeCode}:${cosmetic.item.id}:${priceCode}`
                        },
                        {
                            text: "Cancelar",
                            callback_data: `comprar:cx:${ownerId}:${cosmetic.typeCode}:${cosmetic.item.id}`
                        },
                        {
                            text: "⬅️ Voltar",
                            callback_data: `cosmeticos:back:items:${ownerId}:${type}`
                        }
                    ]]
                },
                ...(message.threadId ? { message_thread_id: Number(message.threadId) } : {})
            });
        }

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`comprar:discord:cosmetic:confirm:${ownerId}:${cosmetic.typeCode}:${cosmetic.item.id}:${priceCode}`)
                .setLabel(alreadyOwned ? "Aplicar cosmético" : "Confirmar compra")
                .setStyle(ButtonStyle.Success),
            new ButtonBuilder()
                .setCustomId(`comprar:discord:cosmetic:cancel:${ownerId}:${cosmetic.typeCode}:${cosmetic.item.id}`)
                .setLabel("Cancelar")
                .setStyle(ButtonStyle.Secondary),
            new ButtonBuilder()
                .setCustomId(`cosmeticos:back:items:${ownerId}:${type}`)
                .setLabel("Voltar à categoria")
                .setStyle(ButtonStyle.Secondary)
        );
        return interaction.reply({
            content: confirmation,
            files: [{ attachment: preview.buffer, name: fileName }],
            components: [row],
            ephemeral: true
        });
    },

    async handleInteraction(interaction) {
        const commandId = interaction.customId || interaction.callbackQuery?.data || "";
        const parts = String(commandId).split(":");
        const [commandName, platform] = parts;
        if (commandName !== "comprar") return false;

        const isCompactTelegram = ["tc", "tx", "cc", "cx"].includes(platform);
        const isTelegram = (platform === "telegram" || isCompactTelegram) &&
            Boolean(interaction.callbackQuery);
        const isDiscord = platform === "discord" && interaction.isButton?.();
        if (!isTelegram && !isDiscord) return false;

        let isCommunityPurchase = false;
        let isCosmeticPurchase = false;
        let action;
        let ownerId;
        let itemId;
        let expectedPrice;
        let cosmeticType;
        let purchaseQuantity = 1;
        if (isCompactTelegram) {
            isCommunityPurchase = platform === "tc" || platform === "tx";
            isCosmeticPurchase = platform === "cc" || platform === "cx";
            action = platform === "tc" || platform === "cc" ? "confirm" : "cancel";
            ownerId = parts[2];
            if (isCommunityPurchase) {
                itemId = parts[3];
                expectedPrice = platform === "tc" ? Number.parseInt(parts[4], 36) : null;
            } else {
                cosmeticType = getCosmeticType(parts[3]);
                itemId = parts[4];
                expectedPrice = platform === "cc" ? Number.parseInt(parts[5], 36) : null;
            }
        } else if (parts[2] === "community") {
            isCommunityPurchase = true;
            action = parts[3];
            ownerId = parts[4];
            itemId = parts[5];
            expectedPrice = parts[6] ? Number.parseInt(parts[6], 36) : null;
        } else if (parts[2] === "cosmetic") {
            isCosmeticPurchase = true;
            action = parts[3];
            ownerId = parts[4];
            cosmeticType = getCosmeticType(parts[5]);
            itemId = parts[6];
            expectedPrice = parts[7] ? Number.parseInt(parts[7], 36) : null;
        } else {
            action = parts[2];
            ownerId = parts[3];
            itemId = parts[4];
            if (action === "monoqty") {
                purchaseQuantity = Number(parts[4]);
                itemId = "monocromo";
            } else if (action === "polyqty") {
                purchaseQuantity = Number(parts[4]);
                itemId = "policromo";
            } else if ((itemId === "monocromo" || itemId === "policromo") && parts[5] !== undefined) {
                purchaseQuantity = Number(parts[5]);
            }
        }

        const message = isTelegram
            ? createTelegramPurchaseMessage(interaction)
            : createDiscordPurchaseMessage(interaction);
        if (String(message.userId) !== ownerId) {
            if (isTelegram) {
                await interaction.answerCbQuery("Esta confirmação pertence a outra pessoa.", { show_alert: true });
            } else {
                await interaction.reply({ content: "❌ Esta confirmação pertence a outra pessoa.", ephemeral: true });
            }
            return true;
        }

        if (action === "monoqty") {
            const item = getStoreItem("monocromo");
            if (!item || !Number.isSafeInteger(purchaseQuantity) ||
                purchaseQuantity < 1 || purchaseQuantity > 10) {
                const text = "❌ Quantidade inválida. Escolha de 1 a 10 Monocromos.";
                return isTelegram
                    ? editTelegramPurchase(interaction, text)
                    : interaction.update({ content: text, components: [] });
            }
            if (!economy.isEnabled(message)) {
                const text = "❌ A economia está desativada neste grupo/servidor.";
                return isTelegram
                    ? editTelegramPurchase(interaction, text)
                    : interaction.update({ content: text, components: [] });
            }
            const confirmation = getPurchaseConfirmation(item, message, purchaseQuantity);
            return editMonochromeConfirmation(
                interaction,
                ownerId,
                item,
                purchaseQuantity,
                confirmation
            );
        }

        if (action === "polyqty") {
            const market = economy.getPolychromeMarket(message);
            if (!market || market.unitPrice <= 0) {
                const text = "❌ A compra de Policromos ainda não está configurada na Loja de resets.";
                return isTelegram
                    ? editTelegramPurchase(interaction, text)
                    : interaction.update({ content: text, components: [] });
            }
            if (!Number.isSafeInteger(purchaseQuantity) ||
                purchaseQuantity < 1 || purchaseQuantity > 10000) {
                const text = "❌ Quantidade inválida. Escolha de 1 a 10.000 Policromos.";
                return isTelegram
                    ? editTelegramPurchase(interaction, text)
                    : interaction.update({ content: text, components: [] });
            }
            if (!economy.isEnabled(message)) {
                const text = "❌ A economia está desativada neste grupo/servidor.";
                return isTelegram
                    ? editTelegramPurchase(interaction, text)
                    : interaction.update({ content: text, components: [] });
            }
            const confirmation = getPolychromeConfirmation(market, message, purchaseQuantity);
            return editPolychromeConfirmation(
                interaction,
                ownerId,
                purchaseQuantity,
                confirmation
            );
        }

        if (isCommunityPurchase) {
            if (action === "cancel") {
                return isTelegram
                    ? editTelegramPurchase(interaction, "Pedido cancelado.")
                    : interaction.update({ content: "Pedido cancelado.", components: [] });
            }
            if (action !== "confirm") {
                return isTelegram
                    ? interaction.answerCbQuery("Ação inválida.", { show_alert: true })
                    : interaction.update({ content: "❌ Ação inválida.", components: [] });
            }

            const store = economy.getCommunityMarket(message);
            const item = store?.items.find(candidate => String(candidate.id) === String(itemId));
            if (!item) {
                return isTelegram
                    ? editTelegramPurchase(interaction, "❌ Esse item não está mais disponível. Consulte a loja novamente.")
                    : interaction.update({ content: "❌ Esse item não está mais disponível. Consulte a loja novamente.", components: [] });
            }
            const currentPricing = economy.getDiscountedPurchasePrice(message, "community_market", item.price);
            if (!Number.isSafeInteger(expectedPrice) || currentPricing.price !== expectedPrice) {
                const text = `⚠️ O preço de ${item.name} mudou para ${economy.formatMoney(currentPricing.price)}. Consulte a loja e confirme novamente.`;
                return isTelegram
                    ? editTelegramPurchase(interaction, text)
                    : interaction.update({ content: text, components: [] });
            }
            if (!economy.isEnabled(message)) {
                const text = "❌ A economia está desativada neste grupo/servidor.";
                return isTelegram
                    ? editTelegramPurchase(interaction, text)
                    : interaction.update({ content: text, components: [] });
            }

            const result = item.vipOfferId
                ? economy.buyCommunityVipOffer(message, String(message.userId), item.vipOfferId)
                : economy.buyCommunityStoreItem(message, String(item.id));
            const text = item.vipOfferId
                ? getVipPurchaseResultText(result, message)
                : result.purchased
                    ? getCommunityOrderText(message, result)
                    : getCommunityErrorMessage(result, message);
            return isTelegram
                ? editTelegramPurchase(interaction, text)
                : interaction.update({ content: text, components: [] });
        }

        if (isCosmeticPurchase) {
            if (action === "cancel") {
                return updateCosmeticPurchase(
                    interaction, "Compra de cosmético cancelada.", isTelegram,
                    cosmeticType, String(message.userId)
                );
            }
            if (action !== "confirm") {
                return isTelegram
                    ? interaction.answerCbQuery("Ação inválida.", { show_alert: true })
                    : interaction.update({ content: "❌ Ação inválida.", components: [] });
            }

            const cosmetic = getCosmeticItemById(cosmeticType, itemId, message);
            if (!cosmetic) {
                const text = "❌ Esse cosmético não está mais disponível. Consulte a loja novamente.";
                return updateCosmeticPurchase(interaction, text, isTelegram, cosmeticType, String(message.userId));
            }
            const alreadyOwned = getOwnedCosmetics(
                economy.getProfileCosmetics(message),
                cosmeticType
            ).includes(cosmetic.key);
            if (!alreadyOwned &&
                (!Number.isSafeInteger(expectedPrice) || cosmetic.price !== expectedPrice)) {
                const text = `⚠️ O preço de ${cosmetic.item.label} mudou para ${economy.formatMoney(cosmetic.price)}. Consulte a loja e confirme novamente.`;
                return updateCosmeticPurchase(interaction, text, isTelegram, cosmeticType, String(message.userId));
            }
            if (!economy.isEnabled(message)) {
                const text = "❌ A economia está desativada neste grupo/servidor.";
                return updateCosmeticPurchase(interaction, text, isTelegram, cosmeticType, String(message.userId));
            }

            const selection = `${cosmetic.category} ${cosmetic.key}`;
            const result = economy.buyProfileCosmetic(message, selection);
            const text = getCosmeticPurchaseResultText(result, message);
            return updateCosmeticPurchase(interaction, text, isTelegram, cosmeticType, String(message.userId));
        }

        if (action === "cancel") {
            if (isTelegram) {
                return editTelegramPurchase(interaction, "Compra cancelada.");
            } else {
                return interaction.update({ content: "Compra cancelada.", components: [] });
            }
        }
        if (action !== "confirm") {
            if (isTelegram) {
                await interaction.answerCbQuery("Ação inválida.", { show_alert: true });
            } else {
                await interaction.reply({ content: "❌ Ação inválida.", ephemeral: true });
            }
            return true;
        }

        if (itemId === "policromo") {
            if (!economy.isEnabled(message)) {
                const text = "❌ A economia está desativada neste grupo/servidor.";
                return isTelegram
                    ? editTelegramPurchase(interaction, text)
                    : interaction.update({ content: text, components: [] });
            }
            const result = economy.buyPolychromes(message, purchaseQuantity);
            const text = getPolychromePurchaseText(result, message);
            return isTelegram
                ? editTelegramPurchase(interaction, text)
                : interaction.update({ content: text, components: [] });
        }

        const item = getStoreItem(itemId);
        if (!item) {
            return isTelegram
                ? editTelegramPurchase(interaction, "❌ Esse item não está mais disponível.")
                : interaction.update({ content: "❌ Esse item não está mais disponível.", components: [] });
        }
        if (!economy.isEnabled(message)) {
            const text = "❌ A economia está desativada neste grupo/servidor.";
            return isTelegram
                ? editTelegramPurchase(interaction, text)
                : interaction.update({ content: text, components: [] });
        }

        const result = economy.buyStoreItem(
            message,
            item.key,
            item.key === "monocromo" ? purchaseQuantity : 1
        );
        const text = getStorePurchaseResultText(result, message);
        if (isTelegram) {
            return editTelegramPurchase(interaction, text);
        }
        return interaction.update({ content: text, components: [] });
    },

    async execute(message) {
        if (!economy.getScope(message)) {
            return message.reply({ text: "❌ A loja só funciona em grupos ou servidores." });
        }

        const selection = message.args?.join(" ");
        const monochromePurchase = parseMonochromePurchase(selection);
        const polychromePurchase = parsePolychromePurchase(selection);
        if (message.command !== "comprar2") {
            const cosmeticResult = economy.buyProfileCosmetic(message, selection);
            if (cosmeticResult.matched) {
                if (!cosmeticResult.purchased) {
                    if (cosmeticResult.reason === "insufficient-balance") {
                        return message.reply({
                            text: `❌ Saldo insuficiente. Você precisa de ${economy.formatMoney(cosmeticResult.price)} e tem ${economy.formatMoney(cosmeticResult.balance)}.`
                        });
                    }
                    return message.reply({
                        text: `❌ Cosmético não encontrado. Use ${message.prefix}cosmeticos para consultar as categorias, IDs e nomes disponíveis.`
                    });
                }

                const cosmeticName = cosmeticResult.item.label;
                const cosmeticType = {
                    outline: "Outline",
                    circle: "Círculo de perfil",
                    effect: "Efeito de perfil",
                    background: "Fundo"
                }[cosmeticResult.type];
                const text = cosmeticResult.boughtNow
                    ? `✅ ${cosmeticType} ${cosmeticName} comprado e aplicado por ${economy.formatMoney(cosmeticResult.price)}.\nSaldo atual: ${economy.formatMoney(cosmeticResult.balance)}`
                    : `✅ ${cosmeticType} ${cosmeticName} aplicado. Você já tinha comprado esse cosmético, então não houve cobrança.`;
                return message.reply({ text });
            }
        }

        if (polychromePurchase) {
            if (!economy.isEnabled(message)) {
                return message.reply({ text: "❌ A economia está desativada neste grupo/servidor." });
            }
            const result = economy.buyPolychromes(message, polychromePurchase.quantity);
            return message.reply({ text: getPolychromePurchaseText(result, message) });
        }

        const communityMarket = economy.getCommunityMarket(message);
        const communityVipItem = resolveCommunityMarketSelection(communityMarket, selection);
        const vipResult = communityVipItem?.vipOfferId
            ? economy.buyCommunityVipOffer(message, String(message.userId), communityVipItem.vipOfferId)
            : null;
        if (vipResult) {
            const text = getVipPurchaseResultText(vipResult, message);
            if (!vipResult.purchased) return message.reply({ text });
            if (message.platform === "discord") {
                return message.reply({
                    embed: {
                        color: 0x2ECC71,
                        title: "👑 VIP local adquirido",
                        description: text,
                        footer: { text: "Economia local deste servidor" }
                    }
                });
            }
            return message.reply({ text });
        }

        const communityResult = economy.buyCommunityStoreItem(message, selection);
        if (communityResult.purchased) {
            return replyForCommunityOrder(message, communityResult);
        }
        if (message.command === "comprar2") {
            return message.reply({ text: getCommunityErrorMessage(communityResult, message) });
        }

        const result = economy.buyStoreItem(
            message,
            monochromePurchase.selection,
            monochromePurchase.quantity
        );
        const text = getStorePurchaseResultText(result, message);
        if (!result.purchased) {
            return message.reply({ text });
        }

        if (message.platform === "discord") {
            return message.reply({
                embed: {
                    color: 0x2ECC71,
                    title: "🛒 Compra concluída",
                    description: text,
                    footer: { text: "Economia local deste servidor" }
                }
            });
        }

        if (message.platform === "telegram") {
            return message.reply({ text: `<b>🛒 COMPRA CONCLUÍDA</b>\n━━━━━━━━━━━━━━━━━━━━━━\n${escapeHtml(text)}`, parse_mode: "HTML" });
        }

        return message.reply({ text });
    }
};

function getStoreItem(itemKey) {
    return economy.getStoreItems().find(item => item.key === itemKey) || null;
}

function resolveCommunityMarketSelection(store, selection) {
    const value = normalizeStoreSelection(selection);
    return store?.items.find(item =>
        String(item.id).toLowerCase() === value ||
        normalizeStoreSelection(item.name) === value ||
        normalizeStoreSelection(item.category) === "vip local" && value === "vip local"
    ) || null;
}

function getVipPurchaseResultText(result, message) {
    if (!result.purchased) {
        if (result.reason === "insufficient_balance") {
            return `❌ Saldo insuficiente. Você precisa de ${economy.formatMoney(result.price ?? result.offer.price)}.`;
        }
        if (result.reason === "already_permanent") {
            return "❌ Você já possui VIP local permanente neste grupo ou servidor.";
        }
        return "❌ Essa oferta de VIP local não está mais disponível.";
    }
    return [
        `✅ VIP local adquirido por ${require("../../functions/vipHelper").formatDurationText(result.offer.durationMs)}.`,
        result.discountBasisPoints
            ? `🏷️ ${economy.formatMoney(result.regularPrice)} → ${economy.formatMoney(result.price)} · desconto de ${(result.discountBasisPoints / 100).toLocaleString("pt-BR")}%`
            : `Valor pago: ${economy.formatMoney(result.price ?? result.offer.price)}.`,
        `Saldo atual: ${economy.formatMoney(result.balance)}`
    ].join("\n");
}

function renderCosmeticPreview(type, key) {
    const renderers = {
        background: imageBanner.renderProfileBackgroundPreview,
        outline: imageBanner.renderProfileOutlinePreview,
        circle: imageBanner.renderProfileCirclePreview,
        effect: imageBanner.renderProfileEffectPreview
    };
    return renderers[type](key);
}

function getCosmeticItem(type, key, message) {
    if (!getCosmeticTypeCode(type)) return null;
    const item = economy[`PROFILE_${type.toUpperCase()}S`]?.[key];
    if (!item) return null;
    const regularPrice = getCosmeticPrice(type, key);
    const pricing = economy.getCommunityVipPurchasePrice(message, "cosmetics", regularPrice);
    return {
        type,
        typeCode: getCosmeticTypeCode(type),
        key,
        item,
        category: getCosmeticCategory(type),
        price: pricing.price,
        regularPrice,
        discountBasisPoints: pricing.discountBasisPoints
    };
}

function getCosmeticItemById(type, itemId, message) {
    if (!type || !/^\d+$/.test(String(itemId))) return null;
    const items = economy[`PROFILE_${type.toUpperCase()}S`];
    const entry = Object.entries(items || {}).find(([, item]) => item.id === Number(itemId));
    return entry ? getCosmeticItem(type, entry[0], message) : null;
}

function getCosmeticType(typeCode) {
    return ({
        b: "background",
        o: "outline",
        c: "circle",
        e: "effect"
    })[typeCode] || null;
}

function getCosmeticTypeCode(type) {
    return ({
        background: "b",
        outline: "o",
        circle: "c",
        effect: "e"
    })[type] || null;
}

function getCosmeticCategory(type) {
    return ({
        background: "fundo",
        outline: "linha",
        circle: "circulo",
        effect: "efeito"
    })[type] || null;
}

function getCosmeticPrice(type, key) {
    return ({
        background: economy.getProfileBackgroundPrice,
        outline: economy.getProfileOutlinePrice,
        circle: economy.getProfileCirclePrice,
        effect: economy.getProfileEffectPrice
    })[type](key);
}

function getOwnedCosmetics(state, type) {
    return ({
        background: state.ownedBackgrounds,
        outline: state.ownedOutlines,
        circle: state.ownedCircles,
        effect: state.ownedEffects
    })[type] || [];
}

function typeLabel(type) {
    return ({
        background: "Fundo",
        outline: "Outline",
        circle: "Círculo de perfil",
        effect: "Efeito de perfil"
    })[type];
}

function getCosmeticPurchaseResultText(result, message) {
    if (!result.purchased) {
        if (result.reason === "insufficient-balance") {
            return `❌ Saldo insuficiente. Você precisa de ${economy.formatMoney(result.price)} e tem ${economy.formatMoney(result.balance)}.`;
        }
        return `❌ Cosmético não encontrado. Use ${message.prefix}cosmeticos para consultar as categorias, IDs e nomes disponíveis.`;
    }

    const cosmeticType = typeLabel(result.type);
    return result.boughtNow
        ? `✅ ${cosmeticType} ${result.item.label} comprado e aplicado por ${economy.formatMoney(result.price)}${result.discountBasisPoints ? ` (🏷️ ${economy.formatMoney(result.regularPrice)} antes do desconto de ${(result.discountBasisPoints / 100).toLocaleString("pt-BR")}%)` : ""}.\nSaldo atual: ${economy.formatMoney(result.balance)}`
        : `✅ ${cosmeticType} ${result.item.label} aplicado. Você já tinha comprado esse cosmético, então não houve cobrança.`;
}

function getStorePurchaseResultText(result, message) {
    if (!result.purchased) {
        return getStorePurchaseErrorMessage(result.reason, message, result.item, result.quantity);
    }

    if (result.item.key === "monocromo") {
        return [
            `✅ ${result.quantity} ${result.quantity === 1 ? "Monocromo comprado" : "Monocromos comprados"}.`,
            ...(result.discount ? [`🏷️ Desconto aplicado: ${result.discount}%. Preço normal: ${economy.formatMoney(result.regularPrice)}.`] : []),
            `🎟️ Monocromos: ${result.monochromes}.`,
            `Valor pago: ${economy.formatMoney(result.totalPrice)}.`,
            `Saldo atual: ${economy.formatMoney(result.balance)}`
        ].join("\n");
    }

    if (["rpg_battle", "velha", "forca", "roda_roda"].includes(result.item.key)) {
        const labels = {
            rpg_battle: ["recompensas de batalha", "Batalhas recompensadas"],
            velha: ["partidas remuneradas de jogo da velha", "Partidas remuneradas"],
            forca: ["partidas remuneradas de forca", "Partidas remuneradas"],
            roda_roda: ["partidas remuneradas de roda a roda", "Partidas remuneradas"]
        };
        const [itemLabel, remainingLabel] = labels[result.item.key];
        return [
            `✅ Mais 5 ${itemLabel} liberadas.`,
            `${remainingLabel} restantes: ${result.remaining}.`,
            ...(result.discountBasisPoints
                ? [`🏷️ ${economy.formatMoney(result.regularPrice)} → ${economy.formatMoney(result.totalPrice)} · desconto de ${(result.discountBasisPoints / 100).toLocaleString("pt-BR")}%`]
                : [`Valor pago: ${economy.formatMoney(result.totalPrice)}`]),
            `Saldo atual: ${economy.formatMoney(result.balance)}`
        ].join("\n");
    }

    return [
        `✅ ${result.item.name} comprado com sucesso!`,
        result.item.key === "shield"
            ? `🛡️ Escudo ativo com ${result.shieldCharges} cargas de proteção.`
            : "O reset já está ativo.",
        ...(result.discountBasisPoints
            ? [`🏷️ ${economy.formatMoney(result.regularPrice)} → ${economy.formatMoney(result.totalPrice)} · desconto de ${(result.discountBasisPoints / 100).toLocaleString("pt-BR")}%`]
            : [`Valor pago: ${economy.formatMoney(result.totalPrice)}`]),
        `Saldo atual: ${economy.formatMoney(result.balance)}`
    ].join("\n");
}

function getStorePurchaseErrorMessage(reason, message, item, quantity = 1) {
    if (reason === "invalid_item") {
        return `❌ Item inválido. Use ${message.prefix}loja para ver a lista e escolha uma posição ou nome.`;
    }
    if (reason === "not_ready") {
        if (["rpg_battle", "velha", "forca", "roda_roda"].includes(item?.key)) {
            return "⏳ Você ainda tem partidas com recompensa disponíveis. Esgote a cota atual antes de comprar mais 5.";
        }
        return "⏳ Esse limite ainda não acabou. Você só pode comprar o reset quando esgotar todas as tentativas do item.";
    }
    if (reason === "shield_active") {
        return "🛡️ Você já possui um escudo ativo. Só poderá comprar outro quando as cinco cargas acabarem.";
    }
    if (reason === "shield_min_balance") {
        return `❌ Você precisa ter pelo menos ${economy.formatMoney(economy.MIN_SHIELD_BALANCE)} para comprar um escudo.`;
    }
    if (reason === "all_not_ready") {
        return "⏳ O reset todos só fica disponível quando trabalho, pesca e mineração chegarem ao limite.";
    }
    if (reason === "insufficient_balance") {
        const purchaseName = item?.key === "monocromo" ? "Monocromos" : "esse reset";
        const price = economy.formatMoney(
            item?.key === "monocromo"
                ? economy.getMonochromePurchaseTotal(quantity, item.price)
                : item.price
        );
        return `❌ Saldo insuficiente. Você precisa de ${price} para comprar ${purchaseName}.`;
    }
    if (reason === "invalid_quantity") {
        return `❌ Quantidade inválida. Use ${message.prefix}comprar monocromos <quantidade>.`;
    }
    return "❌ Não foi possível concluir a compra.";
}

function getPurchaseConfirmation(item, message, quantity = 1) {
    const storeType = item.date || ["all", "rpg_battle", "velha", "forca", "roda_roda"].includes(item.key) ? "resets" : "bot_store";
    const regularPrice = item.price * quantity;
    const pricing = economy.getDiscountedPurchasePrice(
        message,
        storeType,
        regularPrice,
        item.key === "monocromo" && quantity >= 10 ? 10 : 0
    );
    return [
        "🛒 Confirmar compra",
        `👤 Comprador: ${getPurchaseBuyer(message)}`,
        `📦 Item: ${quantity} ${item.name}${quantity === 1 ? "" : "s"}`,
        ...(pricing.discountBasisPoints
           ? [`🏷️ Desconto: ${(pricing.discountBasisPoints / 100).toLocaleString("pt-BR")}% · preço normal ${economy.formatMoney(pricing.regularPrice)}`]
           : []),
        ...(item.key === "monocromo" ? [`🎟️ Monocromos: ${economy.getSignalSearchState(message).monochromes}.`] : []),
        `💰 Valor: ${economy.formatMoney(pricing.price)}`,
        "",
        "A compra só será concluída após confirmar."
    ].join("\n");
}

function parseMonochromePurchase(selection) {
    const value = String(selection || "").trim();
    const quantityMatch = value.match(/^(.+?)\s+(\d+)$/);
    if (!quantityMatch) return { selection: value, quantity: 1 };

    const requestedItem = resolveStoreSelection(quantityMatch[1]);
    if (requestedItem?.key !== "monocromo") {
        return { selection: value, quantity: 1 };
    }
    return {
        selection: quantityMatch[1],
        quantity: Number(quantityMatch[2])
    };
}

function parsePolychromePurchase(selection) {
    const value = String(selection || "").trim();
    const quantityMatch = value.match(/^(.+?)\s+(\d+)$/);
    const itemSelection = normalizeStoreSelection(quantityMatch ? quantityMatch[1] : value);
    if (![String(economy.POLYCHROME_MARKET_ITEM_ID), "policromo", "policromos"].includes(itemSelection)) {
        return null;
    }
    return {
        quantity: quantityMatch ? Number(quantityMatch[2]) : 1
    };
}

function resolveStoreSelection(selection) {
    const value = normalizeStoreSelection(selection);
    const position = Number(value);
    return economy.getStoreItems().find(item =>
        (Number.isSafeInteger(position) && item.position === position) ||
        [item.key, item.name, ...(item.aliases || [])]
            .some(candidate => normalizeStoreSelection(candidate) === value)
    ) || null;
}

function getPolychromePurchaseText(result, message) {
    if (!result.purchased) {
        if (result.reason === "unavailable") {
            return "❌ A compra de Policromos ainda não está configurada na Loja de resets.";
        }
        if (result.reason === "insufficient_balance") {
            const discount = result.discountBasisPoints
                ? ` (${(result.discountBasisPoints / 100).toLocaleString("pt-BR")}% de desconto; preço normal ${economy.formatMoney(result.regularPrice)})`
                : "";
            return `❌ Saldo insuficiente. Preço final: ${economy.formatMoney(result.price)}${discount}. Saldo: ${economy.formatMoney(result.balance)}.`;
        }
        return `❌ Quantidade inválida. Escolha de 1 a 10.000 Policromos; consulte ${message.prefix || "!"}loja para ver o ID.`;
    }
    return [
        `✅ ${result.quantity} Policromo(s) comprado(s) e creditado(s).`,
        result.discountBasisPoints
            ? `🏷️ Preço normal: ${economy.formatMoney(result.regularPrice)} · preço final: ${economy.formatMoney(result.price)} · desconto: ${(result.discountBasisPoints / 100).toLocaleString("pt-BR")}%`
            : `💰 Preço final: ${economy.formatMoney(result.price)}`,
        `🎟️ Policromos: ${result.polychromes}`,
        `💳 Saldo: ${economy.formatMoney(result.balance)}`
    ].join("\n");
}

function normalizeStoreSelection(value) {
    return String(value || "").trim().normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLocaleLowerCase();
}

function getMonochromeQuantityOptions(monochromes) {
    const options = [1, 5, 10].map(quantity => ({
        quantity,
        label: `${quantity}x`
    }));
    const amountToCompleteTen = Math.max(0, 10 - (Number(monochromes) || 0));
    if (amountToCompleteTen > 0) {
        const existing = options.find(option => option.quantity === amountToCompleteTen);
        if (existing) existing.label += " · completar x10";
        else options.push({
            quantity: amountToCompleteTen,
            label: `Completar x10 (${amountToCompleteTen}x)`
        });
    }
    return options;
}

function sendMonochromeQuantityPicker(interaction, message, item, ownerId) {
    const monochromes = economy.getSignalSearchState(message).monochromes;
    const options = getMonochromeQuantityOptions(monochromes);
    const text = [
        "🎟️ Comprar Monocromos",
        `Saldo: ${economy.formatMoney(economy.getBalance(message))}`,
        `Monocromos: ${monochromes}`,
        `Preço unitário: ${economy.formatMoney(item.price)}`,
        "🎉 10% de desconto a partir de 10 Monocromos.",
        "",
        "Escolha a quantidade:"
    ].join("\n");
    if (interaction.callbackQuery) {
        return interaction.answerCbQuery("Escolha a quantidade.").then(() =>
            interaction.reply(text, {
                reply_markup: {
                    inline_keyboard: [
                        ...options.map(option => [{
                            text: `🎟️ ${option.label}`,
                            callback_data: `comprar:telegram:monoqty:${ownerId}:${option.quantity}`
                        }]),
                        [{
                            text: "Cancelar",
                            callback_data: `comprar:telegram:cancel:${ownerId}:monocromo`
                        }]
                    ]
                },
                ...(message.threadId ? { message_thread_id: Number(message.threadId) } : {})
            })
        );
    }

    const row = new ActionRowBuilder().addComponents(
        ...options.map(option =>
            new ButtonBuilder()
                .setCustomId(`comprar:discord:monoqty:${ownerId}:${option.quantity}`)
                .setLabel(option.label)
                .setStyle(ButtonStyle.Primary)
        ),
        new ButtonBuilder()
            .setCustomId(`comprar:discord:cancel:${ownerId}:monocromo`)
            .setLabel("Cancelar")
            .setStyle(ButtonStyle.Secondary)
    );
    return interaction.reply({
        content: text,
        components: [row],
        ephemeral: true
    });
}

function editMonochromeConfirmation(
    interaction,
    ownerId,
    item,
    quantity,
    confirmation
) {
    const platform = interaction.callbackQuery ? "telegram" : "discord";
    const buttons = [
        {
            id: `comprar:${platform}:confirm:${ownerId}:${item.key}:${quantity}`,
            label: "✅ Confirmar compra",
            style: ButtonStyle.Success
        },
        {
            id: `comprar:${platform}:cancel:${ownerId}:${item.key}:${quantity}`,
            label: "Cancelar",
            style: ButtonStyle.Secondary
        }
    ];
    if (platform === "telegram") {
        return interaction.answerCbQuery("Confirme a compra.").then(() =>
            interaction.editMessageText(confirmation, {
                reply_markup: {
                    inline_keyboard: [buttons.map(button => ({
                        text: button.label,
                        callback_data: button.id
                    }))]
                }
            })
        );
    }
    const row = new ActionRowBuilder().addComponents(
        ...buttons.map(button =>
            new ButtonBuilder()
                .setCustomId(button.id)
                .setLabel(button.label)
                .setStyle(button.style)
        )
    );
    return interaction.update({ content: confirmation, components: [row] });
}

function getPolychromeQuantityOptions(market) {
    const quantities = new Set([1, 5, 10]);
    for (const tier of market?.quantityDiscounts || []) {
        if (Number.isSafeInteger(tier.quantity) && tier.quantity >= 1 && tier.quantity <= 10000) {
            quantities.add(tier.quantity);
        }
    }
    return [...quantities]
        .sort((a, b) => a - b)
        .slice(0, 10)
        .map(quantity => {
            const bestTier = (market?.quantityDiscounts || [])
                .filter(tier => quantity >= tier.quantity)
                .reduce((highest, tier) => Math.max(highest, tier.percent), 0);
            return {
                quantity,
                label: bestTier ? `${quantity}x (-${bestTier}%)` : `${quantity}x`
            };
        });
}

function getPolychromeConfirmation(market, message, quantity) {
    const pricing = economy.getPolychromePurchasePrice(message, quantity);
    return [
        "🌈 Confirmar compra de Policromos",
        `👤 Comprador: ${getPurchaseBuyer(message)}`,
        `📦 Item: ${quantity} Policromo(s)`,
        ...(pricing?.discountBasisPoints
            ? [`🏷️ Desconto: ${(pricing.discountBasisPoints / 100).toLocaleString("pt-BR")}% · preço normal ${economy.formatMoney(pricing.regularPrice)}`]
            : []),
        `🎟️ Policromos atuais: ${market.polychromes}.`,
        `💰 Valor: ${pricing ? economy.formatMoney(pricing.price) : "indisponível"}`,
        "",
        "A compra só será concluída após confirmar."
    ].join("\n");
}

function sendPolychromeQuantityPicker(interaction, message, market, ownerId) {
    const options = getPolychromeQuantityOptions(market);
    const tierLines = (market.quantityDiscounts || []).map(tier =>
        `🏷️ ${tier.quantity}+ unidades: ${tier.percent}% de desconto.`
    );
    const unitQuote = economy.getPolychromePurchasePrice(message, 1);
    const text = [
        "🌈 Comprar Policromos",
        `Saldo: ${economy.formatMoney(economy.getBalance(message))}`,
        `Policromos: ${market.polychromes}`,
        `Preço unitário: ${unitQuote ? economy.formatMoney(unitQuote.price) : economy.formatMoney(market.unitPrice)}`,
        ...tierLines,
        "",
        "Escolha a quantidade:"
    ].join("\n");
    if (interaction.callbackQuery) {
        return interaction.answerCbQuery("Escolha a quantidade.").then(() =>
            interaction.reply(text, {
                reply_markup: {
                    inline_keyboard: [
                        ...options.map(option => [{
                            text: `🌈 ${option.label}`,
                            callback_data: `comprar:telegram:polyqty:${ownerId}:${option.quantity}`
                        }]),
                        [{
                            text: "Cancelar",
                            callback_data: `comprar:telegram:cancel:${ownerId}:policromo`
                        }]
                    ]
                },
                ...(message.threadId ? { message_thread_id: Number(message.threadId) } : {})
            })
        );
    }

    const rows = [];
    if (options.length <= 4) {
        rows.push(new ActionRowBuilder().addComponents(
            ...options.map(option =>
                new ButtonBuilder()
                    .setCustomId(`comprar:discord:polyqty:${ownerId}:${option.quantity}`)
                    .setLabel(option.label)
                    .setStyle(ButtonStyle.Primary)
            ),
            new ButtonBuilder()
                .setCustomId(`comprar:discord:cancel:${ownerId}:policromo`)
                .setLabel("Cancelar")
                .setStyle(ButtonStyle.Secondary)
        ));
    } else {
        for (let i = 0; i < options.length; i += 5) {
            rows.push(new ActionRowBuilder().addComponents(
                ...options.slice(i, i + 5).map(option =>
                    new ButtonBuilder()
                        .setCustomId(`comprar:discord:polyqty:${ownerId}:${option.quantity}`)
                        .setLabel(option.label)
                        .setStyle(ButtonStyle.Primary)
                )
            ));
        }
        rows.push(new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`comprar:discord:cancel:${ownerId}:policromo`)
                .setLabel("Cancelar")
                .setStyle(ButtonStyle.Secondary)
        ));
    }
    return interaction.reply({
        content: text,
        components: rows,
        ephemeral: true
    });
}

function editPolychromeConfirmation(interaction, ownerId, quantity, confirmation) {
    const platform = interaction.callbackQuery ? "telegram" : "discord";
    const buttons = [
        {
            id: `comprar:${platform}:confirm:${ownerId}:policromo:${quantity}`,
            label: "✅ Confirmar compra",
            style: ButtonStyle.Success
        },
        {
            id: `comprar:${platform}:cancel:${ownerId}:policromo:${quantity}`,
            label: "Cancelar",
            style: ButtonStyle.Secondary
        }
    ];
    if (platform === "telegram") {
        return interaction.answerCbQuery("Confirme a compra.").then(() =>
            interaction.editMessageText(confirmation, {
                reply_markup: {
                    inline_keyboard: [buttons.map(button => ({
                        text: button.label,
                        callback_data: button.id
                    }))]
                }
            })
        );
    }
    const row = new ActionRowBuilder().addComponents(
        ...buttons.map(button =>
            new ButtonBuilder()
                .setCustomId(button.id)
                .setLabel(button.label)
                .setStyle(button.style)
        )
    );
    return interaction.update({ content: confirmation, components: [row] });
}

function getPurchaseBuyer(message) {
    return message.username && message.username !== message.displayName
        ? `${message.displayName || message.username} (@${message.username})`
        : message.displayName || message.username || message.userId;
}

function createDiscordPurchaseMessage(interaction) {
    return {
        platform: "discord",
        chatId: String(interaction.channelId),
        guildId: interaction.guildId ? String(interaction.guildId) : null,
        chatType: interaction.guildId ? "group" : "private",
        isPrivate: !interaction.guildId,
        userId: String(interaction.user.id),
        username: interaction.user.username,
        displayName: interaction.member?.displayName || interaction.user.globalName || interaction.user.username,
        prefix: require("../../functions/config").getConfig().prefix || "!",
        raw: {
            guild: interaction.guild,
            guildId: interaction.guildId
        }
    };
}

function createTelegramPurchaseMessage(ctx) {
    const sourceMessage = ctx.callbackQuery.message;
    const chat = sourceMessage.chat;
    return {
        platform: "telegram",
        chatId: String(chat.id),
        chatName: chat.title || null,
        threadId: sourceMessage.message_thread_id ? String(sourceMessage.message_thread_id) : null,
        chatType: chat.type,
        isPrivate: chat.type === "private",
        userId: String(ctx.from.id),
        username: ctx.from.username || null,
        displayName: [
            ctx.from.first_name,
            ctx.from.last_name
        ].filter(Boolean).join(" ") || ctx.from.username || String(ctx.from.id),
        prefix: require("../../functions/config").getConfig().prefix || "!",
        raw: { chat }
    };
}

async function editTelegramPurchase(ctx, text) {
    await ctx.answerCbQuery();
    return ctx.editMessageText(text, { reply_markup: { inline_keyboard: [] } });
}

async function updateCosmeticPurchase(interaction, text, isTelegram, type, ownerId) {
    const backId = `cosmeticos:back:items:${ownerId}:${type}`;
    if (isTelegram) {
        await interaction.answerCbQuery();
        return interaction.editMessageCaption(text, {
            reply_markup: {
                inline_keyboard: [[{ text: "⬅️ Voltar à categoria", callback_data: backId }]]
            }
        });
    }

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(backId)
            .setLabel("Voltar à categoria")
            .setStyle(ButtonStyle.Secondary)
    );
    return interaction.update({ content: text, components: [row], attachments: [] });
}

function replyForCommunityOrder(message, result) {
    const text = getCommunityOrderText(message, result);

    if (message.platform === "discord") {
        return message.reply({
            embed: {
                color: 0x2ECC71,
                title: "🧾 Pedido da loja local",
                description: text,
                footer: { text: `Item #${result.item.id} • pedido aguardando entrega` }
            }
        });
    }
    if (message.platform === "telegram") {
        return message.reply({
            text: `<b>🧾 PEDIDO #${result.order.id} CRIADO</b>\n${escapeHtml(result.item.name)}\nValor pago: ${escapeHtml(economy.formatMoney(result.item.price))}\nSaldo atual: ${escapeHtml(economy.formatMoney(result.balance))}\n\n⏳ A equipe fará a entrega manualmente.\nAdministradores: use ${escapeHtml(message.prefix)}configloja2 pedidos para consultar.`,
            parse_mode: "HTML"
        });
    }
    return message.reply({ text });
}

function getCommunityOrderText(message, result) {
    return [
        `✅ Pedido #${result.order.id} criado para ${result.item.name}!`,
        result.discountBasisPoints
            ? `🏷️ ${economy.formatMoney(result.regularPrice)} → ${economy.formatMoney(result.price)} · desconto de ${(result.discountBasisPoints / 100).toLocaleString("pt-BR")}%`
            : `Valor pago: ${economy.formatMoney(result.price)}`,
        `Saldo atual: ${economy.formatMoney(result.balance)}`,
        "",
        "⏳ A equipe deste grupo/servidor fará a entrega manualmente.",
        `Administradores: use ${message.prefix}configloja2 pedidos para consultar os pedidos.`
    ].join("\n");
}

function getCommunityErrorMessage(result, message) {
    if (result.reason === "out_of_stock") return "❌ Esse item está esgotado no momento.";
    if (result.reason === "insufficient_balance") {
        return `❌ Saldo insuficiente. Você precisa de ${economy.formatMoney(result.price ?? result.item.price)} para comprar esse item.`;
    }
    return `❌ Item da loja 2 não encontrado. Use ${message.prefix}loja2 para consultar os itens e seus IDs (a partir de 1001).`;
}

function escapeHtml(value) {
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}
