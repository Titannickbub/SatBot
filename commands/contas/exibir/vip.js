const vipHelper = require("../../../functions/vipHelper");
const economy = require("../../../functions/economy");
const communityVip = require("../../../functions/communityVip");
const globalVipService = require("../../../functions/globalVipService");
const QRCode = require("qrcode");

const VIP_STORE_LABELS = {
    bot_store: "loja do bot",
    resets: "resets",
    community_market: "Mercado Local",
    cosmetics: "cosméticos"
};

function formatPercent(basisPoints) {
    return `${(basisPoints / 100).toLocaleString("pt-BR")}%`;
}

function localVipBenefitLines(message, vip, prefix) {
    if (!vip || !economy.getScope(message)) return [];
    const benefits = [];

    if (vip.vaultTaxDiscountType === "percent" && vip.vaultTaxDiscountBasisPoints > 0) {
        benefits.push(`• Desconto no imposto do cofre: ${formatPercent(vip.vaultTaxDiscountBasisPoints)}`);
    } else if (vip.vaultTaxDiscountType === "fixed" && vip.vaultTaxDiscountAmount > 0) {
        benefits.push(`• Desconto no imposto do cofre: até ${economy.formatMoney(vip.vaultTaxDiscountAmount)}`);
    }

    if (vip.vaultWithdrawalsPerDay > 1) {
        benefits.push(`• Movimentações no cofre por dia: ${vip.vaultWithdrawalsPerDay} depósitos e ${vip.vaultWithdrawalsPerDay} saques`);
    }

    const discountStores = Array.isArray(vip.purchaseDiscountStores)
        ? vip.purchaseDiscountStores.map(store => VIP_STORE_LABELS[store]).filter(Boolean)
        : [];
    if (vip.purchaseDiscountBasisPoints > 0 && discountStores.length) {
        benefits.push(`• Desconto nas compras: ${formatPercent(vip.purchaseDiscountBasisPoints)} (${discountStores.join(", ")})`);
    }

    const dailyParts = [];
    if (vip.dailyBonusSatcoins > 0) dailyParts.push(`+${economy.formatMoney(vip.dailyBonusSatcoins)}`);
    if (vip.dailyBonusMonochromes > 0) {
        dailyParts.push(`+${vip.dailyBonusMonochromes} ${vip.dailyBonusMonochromes === 1 ? "Monocromo" : "Monocromos"}`);
    }
    if (dailyParts.length) {
        benefits.push(`• Bônus diário extra: ${dailyParts.join(" e ")}`);
    }

    if (Array.isArray(vip.vipCommands) && vip.vipCommands.length) {
        benefits.push(`• Comandos exclusivos: ${vip.vipCommands.map(cmd => `${prefix}${cmd}`).join(", ")}`);
    }

    if (message.platform === "whatsapp" && vip.customStickerTagVipOnly) {
        benefits.push("• Tag pessoal de figurinha exclusiva para VIPs");
    }

    if (message.platform === "discord" && vip.discordRoleId) {
        const role = message.raw?.guild?.roles?.cache?.get?.(vip.discordRoleId);
        const roleLabel = role?.name || `ID ${vip.discordRoleId}`;
        benefits.push(`• Cargo exclusivo: ${roleLabel}`);
    }

    return benefits;
}

function localVipStatus(message, userId) {
    if (!economy.getScope(message)) return "Consulte em um grupo ou servidor para ver o VIP local.";
    const vip = economy.getCommunityVip(message);
    const member = vip?.members[String(userId)];
    if (!economy.isCommunityVipActive(message, userId)) return "Inativo";
    if (member?.permanent) return "Permanente";
    if (member?.expiresAt && new Date(member.expiresAt).getTime() > Date.now()) {
        return `Ativo até ${vipHelper.formatDateTimeDetailed(member.expiresAt)}`;
    }
    return "Ativo via VIPG global";
}
function tutorialLines(prefix) {
    const lines = [
        "📘 *Tutorial do VIP*",
        "",
        "1️⃣ *Status*",
        `• Consulte seu status: ${prefix}vip`,
        "",
        "2️⃣ *VIP local*",
        "• É um benefício somente deste grupo ou servidor.",
        "• As ofertas ficam junto dos outros produtos no Mercado Local.",
        "• Para comprar por SatCoins, use o ID exibido no Mercado Local:",
        `  ${prefix}vip comprar <id>`,
        `• Para criar um pedido manual em reais: ${prefix}vip pedido <id>`
    ];
    lines.push(
        "",
        "⚠️ *Renovação e vencimento*",
        "• O bot não envia avisos automáticos quando o VIP termina.",
        "• Acompanhe a expiração e renove por conta própria, assim como os prazos de pagamento.",
        "• Esquecer de renovar não gera multa ou penalidade; apenas os benefícios VIP definidos em cada lugar deixam de valer."
    );
    lines.push(
        "",
        "3️⃣ *VIP Global da Conta Central*",
        "• Vale nas plataformas vinculadas à mesma Conta Central.",
        `• Consulte os planos: ${prefix}vipg`,
        `• Contrate por número ou ID: ${prefix}vipg <1|2|3|ID>`,
        `• Consulte pedidos: ${prefix}vipg status [ID-do-pedido]`
    );
    lines.push(
        "",
        "4️⃣ *Assinatura/aluguel do bot*",
        "• É diferente do VIP: libera o uso do bot no grupo ou servidor.",
        `• Ver planos: ${prefix}alugar`,
        `• Consultar assinatura ou pedido: ${prefix}alugar status`
    );
    return lines;
}

function formatGlobalPlan(plan, index) {
    const duration = plan.permanent
        ? "Permanente"
        : vipHelper.formatDurationText(plan.durationMs);
    return [
        `• ${index + 1}. ${plan.name} — ${plan.id}`,
        `  Valor: R$ ${(plan.priceCents / 100).toFixed(2).replace(".", ",")}`,
        `  Duração: ${duration}`
    ].join("\n");
}

function resolveGlobalPlan(plans, selection) {
    const value = String(selection || "").trim();
    if (!value) return null;
    const numeric = Number(value);
    if (Number.isInteger(numeric) && numeric >= 1 && numeric <= plans.length) {
        return plans[numeric - 1];
    }
    return plans.find(plan => String(plan.id).toLowerCase() === value.toLowerCase()) || null;
}

function formatGlobalOrder(order) {
    const status = order.status === "approved"
        ? "Aprovado"
        : order.status === "pending"
            ? "Aguardando o SU enviar a chave Pix"
        : order.status === "awaiting_payment"
            ? order.paymentReportedAt ? "Pagamento informado; aguardando confirmação" : "Aguardando pagamento"
            : order.status === "payment_error"
                ? "Falha ao gerar o Pix"
                : order.status === "expired"
                    ? "Expirado"
                    : order.status;
    return [
        `Pedido ${order.id} — ${order.planName}`,
        `Status: ${status}`,
        `Valor: R$ ${(order.priceCents / 100).toFixed(2).replace(".", ",")}`
    ];
}

async function executeGlobalVip(message, args) {
    const centralStore = message.functions?.centralAccounts || global.centralAccounts;
    const central = centralStore?.findByPlatform?.(message.platform, String(message.userId));
    if (!central) {
        return message.reply({ text: "❌ Nenhuma Conta Central foi encontrada para este usuário." });
    }

    const action = String(args[0] || "planos").toLowerCase();
    const prefix = message.prefix || "!";
    if (action === "email") {
        const email = String(args.slice(1).join(" ") || "").trim();
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return message.reply({ text: `❌ Uso: ${prefix}vip global email <seu-email>` });
        }
        if (typeof centralStore.setEmail !== "function") {
            return message.reply({ text: "❌ Não foi possível salvar o e-mail agora." });
        }
        await centralStore.setEmail(central.id, email);
        return message.reply({ text: "✅ E-mail salvo na Conta Central para pagamentos automáticos do VIP Global." });
    }

    let data;
    try {
        data = globalVipService.getUserData(central.id);
    } catch (error) {
        return message.reply({ text: `❌ ${error.message || "Não foi possível consultar o VIP Global."}` });
    }
    if (action === "planos" || action === "lista") {
        const lines = [
            "👑 *VIP Global da Conta Central*",
            `Status: ${data.vipStatus.permanent ? "Permanente" : data.vipStatus.active ? data.vipStatus.remainingText : "Inativo"}`,
            "",
            "Planos disponíveis:"
        ];
        lines.push(...(data.plans.length
            ? data.plans.flatMap((plan, index) =>
                index === 0 ? [formatGlobalPlan(plan, index)] : ["", formatGlobalPlan(plan, index)]
            )
            : ["Nenhum plano disponível no momento."]));
        lines.push(
            "",
            `Contratar: ${prefix}vipg comprar <1|2|3|ID>`,
            `Atalho: ${prefix}vipg <1|2|3|ID>`,
            `Status: ${prefix}vipg status [ID-do-pedido]`,
            `Informar pagamento manual: ${prefix}vipg paguei <ID-do-pedido>`,
            `Salvar e-mail automático: ${prefix}vipg email <seu-email>`
        );
        return message.reply({ text: lines.join("\n") });
    }

    if (action === "comprar" || action === "contratar") {
        const planSelection = String(args[1] || "").trim();
        if (!planSelection) {
            return message.reply({ text: `❌ Uso: ${prefix}vipg comprar <1|2|3|ID>` });
        }
        const plan = resolveGlobalPlan(data.plans, planSelection);
        if (!plan) return message.reply({ text: "❌ Plano VIP Global não encontrado." });
        const email = String(args.slice(2).join(" ") || "").trim();
        try {
            const order = await globalVipService.createOrder({
                centralId: central.id,
                planId: plan.id,
                email
            });
            const lines = [
                `✅ Pedido VIP Global ${order.id} criado.`,
                `Plano: ${order.planName}`,
                `Valor: R$ ${(order.priceCents / 100).toFixed(2).replace(".", ",")}`
            ];
            if (order.paymentProvider === "manual") {
                lines.push(
                    "Aguarde o SU enviar a chave Pix pelo painel.",
                    `Consulte o andamento: ${prefix}vipg status ${order.id}`
                );
            } else if (order.qrCode) {
                const caption = [
                    `💠 Pix automático · ${order.id}`,
                    `Plano: ${order.planName}`,
                    `Valor: R$ ${(order.priceCents / 100).toFixed(2).replace(".", ",")}`,
                    ...(order.ticketUrl ? [`Link de pagamento: ${order.ticketUrl}`] : []),
                    `Após pagar: ${prefix}vipg paguei ${order.id}`
                ].join("\n");
                if (typeof message.replyImg === "function") {
                    const image = await QRCode.toBuffer(order.qrCode, {
                        type: "png",
                        width: 512,
                        margin: 2,
                        errorCorrectionLevel: "M"
                    });
                    return message.replyImg({
                        image,
                        caption,
                        fileName: `vip-global-${order.id}.png`
                    });
                }
                lines.push(caption);
            } else {
                lines.push("O Pix está sendo gerado. Consulte novamente com:");
                lines.push(`${prefix}vipg status ${order.id}`);
            }
            return message.reply({ text: lines.filter(Boolean).join("\n") });
        } catch (error) {
            const reason = String(error?.message || "");
            if (/e-mail/i.test(reason)) {
                return message.reply({
                    text: `❌ ${reason}\nCadastre com:\n${prefix}vip global email <seu-email>`
                });
            }
            return message.reply({ text: `❌ ${reason || "Não foi possível criar o pedido."}` });
        }
    }

    if (action === "status") {
        const orderId = String(args[1] || "").trim();
        const order = orderId
            ? data.orders.find(item => item.id === orderId)
            : data.orders[0];
        if (!order) {
            return message.reply({ text: "❌ Pedido VIP Global não encontrado." });
        }
        return message.reply({ text: formatGlobalOrder(order).join("\n") });
    }

    if (action === "paguei" || action === "informarpagamento") {
        const orderId = String(args[1] || data.orders.find(order =>
            order.paymentProvider === "manual" && order.status === "awaiting_payment"
        )?.id || "").trim();
        if (!orderId) {
            return message.reply({ text: `❌ Uso: ${prefix}vipg paguei [ID-do-pedido]` });
        }
        try {
            globalVipService.reportPayment(central.id, orderId);
            return message.reply({ text: `✅ Pagamento do pedido ${orderId} informado. Aguarde a confirmação da equipe.` });
        } catch (error) {
            return message.reply({ text: `❌ ${error.message || "Não foi possível informar o pagamento."}` });
        }
    }

    if (action === "retry" || action === "reenviar") {
        const orderId = String(args[1] || "").trim();
        if (!orderId) {
            return message.reply({ text: `❌ Uso: ${prefix}vip global retry <ID-do-pedido>` });
        }
        try {
            const order = await globalVipService.retryPayment(central.id, orderId);
            return message.reply({
                text: order.qrCode
                    ? `Pix copia e cola: ${order.qrCode}${order.ticketUrl ? `\nLink: ${order.ticketUrl}` : ""}`
                    : `Pedido ${order.id} atualizado. Consulte o status novamente.`
            });
        } catch (error) {
            return message.reply({ text: `❌ ${error.message || "Não foi possível gerar outro Pix."}` });
        }
    }

    if (action && resolveGlobalPlan(data.plans, action)) {
        return executeGlobalVip(message, ["comprar", action]);
    }

    return message.reply({
        text: `❌ Ação inválida. Use ${prefix}vipg, comprar, status, paguei, retry ou email.`
    });
}

module.exports = {
    name: "vip",
    aliases: ["premium", "vipg"],
    category: "contas/exibir",
    description: `Consulta o VIP local deste grupo e o VIPG global da Conta Central.

Use {prefix}vip ajuda para abrir o tutorial.
Use {prefix}vipg para consultar os planos VIPG ou {prefix}vipg <1|2|3|ID> para contratar.
Use {prefix}vip comprar <oferta> para comprar VIP local com SatCoins.

O bot não envia avisos automáticos quando o VIP termina. Acompanhe a expiração e renove por conta própria, assim como os prazos de pagamento. Esquecer de renovar não gera multa ou penalidade; apenas os benefícios VIP definidos em cada lugar deixam de valer.`,
    usage: "{prefix}vip [ajuda|planos|comprar|pedido] [ação|id]",

    async execute(message) {
        const args = String(message.text || "").trim().split(/\s+/).slice(1);
        const action = String(args[0] || "").toLowerCase();
        if (message.command === "vipg" || action === "global") {
            const globalArgs = message.command === "vipg" ? args : args.slice(1);
            return executeGlobalVip(message, globalArgs);
        }
        if (["planos", "lista"].includes(action)) {
            return executeGlobalVip(message, ["planos"]);
        }
        if (["ajuda", "help", "tutorial"].includes(action)) {
            return message.reply({ text: tutorialLines(message.prefix || "!").join("\n") });
        }
        const local = economy.getCommunityVip(message);

        if (action === "comprar") {
            const result = economy.buyCommunityVipOffer(message, String(message.userId), args[1]);
            if (!result.purchased) {
                const reason = result.reason === "insufficient_balance"
                    ? `Saldo insuficiente. Você tem ${economy.formatMoney(result.balance)}.`
                    : result.reason === "not_found" ? "Oferta VIP não encontrada."
                        : result.reason === "already_permanent" ? "Você já possui VIP local permanente neste grupo."
                            : "Não foi possível fazer esta compra.";
                return message.reply({ text: `❌ ${reason}` });
            }
            let roleNotice = "";
            if (message.platform === "discord" && local?.discordRoleId) {
                try {
                    await communityVip.syncMessageVipRole(message);
                } catch (error) {
                    console.error("[VIP_LOCAL] Compra concluída, mas falhou a sincronização do cargo:", error.message || error);
                    roleNotice = `\n⚠️ A compra foi concluída, mas não consegui sincronizar o cargo: ${error.message || "erro desconhecido"}`;
                }
            }
            return message.reply({
                text: `✅ VIP local adquirido por ${vipHelper.formatDurationText(result.offer.durationMs)}. Saldo restante: ${economy.formatMoney(result.balance)}.${roleNotice}`
            });
        }

        if (action === "pedido") {
            const order = economy.createCommunityVipOrder(message, String(message.userId), args[1]);
            if (order?.error === "already_permanent") {
                return message.reply({ text: "❌ Você já possui VIP local permanente neste grupo." });
            }
            if (!order) return message.reply({ text: "❌ Oferta de pedido manual não encontrada." });
            return message.reply({
                text: `✅ Pedido VIP local #${order.id} criado para ${vipHelper.formatDurationText(order.durationMs)} por R$ ${(order.priceCents / 100).toFixed(2).replace(".", ",")}. Aguarde o pagamento e a aprovação dos administradores.`
            });
        }

        const centralStore = message.functions?.centralAccounts || global.centralAccounts;
        const central = centralStore?.findByPlatform?.(message.platform, String(message.userId));
        const globalStatus = central
            ? vipHelper.getVipStatus(central.id)
            : { active: false, permanent: false, remainingText: "⏳ 0 minutos", expiresAt: null };
        const globalLabel = globalStatus.permanent
            ? "Permanente"
            : globalStatus.active
                ? globalStatus.remainingText
                : "Inativo";
        const prefix = message.prefix || "!";
        const lines = [
            "👑 *RESUMO DO VIP*",
            `🌐 VIPG global (Conta Central): ${globalLabel}`,
            `🏠 VIP local deste grupo/servidor: ${localVipStatus(message, String(message.userId))}`
        ];
        if (central && globalStatus.expiresAt) {
            lines.push(`Expiração VIPG: ${vipHelper.formatDateTimeDetailed(globalStatus.expiresAt)}`);
        }
        const benefitLines = localVipBenefitLines(message, local, prefix);
        if (benefitLines.length) {
            lines.push("", "✨ *Benefícios do VIP local:*", ...benefitLines);
        }
        lines.push("", `Use ${prefix}vip ajuda para ver o tutorial e os comandos.`);
        return message.reply({ text: lines.join("\n") });
    }
};
