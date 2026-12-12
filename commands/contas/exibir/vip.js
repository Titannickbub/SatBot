const vipHelper = require("../../../functions/vipHelper");
const economy = require("../../../functions/economy");
const communityVip = require("../../../functions/communityVip");
const webLinks = require("../../../functions/webLinks");
const globalVipService = require("../../../functions/globalVipService");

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
function offerLines(vip) {
    const lines = [];
    if (vip.shopOffers.length) {
        lines.push("🪙 *Loja VIP local (SatCoins):*");
        for (const offer of vip.shopOffers) {
            lines.push(`• #${offer.id} — ${vipHelper.formatDurationText(offer.durationMs)} — ${economy.formatMoney(offer.price)}`);
        }

    }
    if (vip.manualOffers.length) {
        lines.push("🧾 *Pedidos VIP locais:*");
        for (const offer of vip.manualOffers) {
            lines.push(`• #${offer.id} — ${vipHelper.formatDurationText(offer.durationMs)} — R$ ${(offer.priceCents / 100).toFixed(2).replace(".", ",")}`);
        }
    }
    return lines;
}

function accessLines(prefix) {
    const vipGlobalUrl = webLinks.vipGlobal();
    const dashboardUrl = webLinks.dashboard();
    const lines = [
        "",
        "🌐 *VIP Global da Conta Central*",
        "• Vale nas plataformas vinculadas à mesma Conta Central.",
        "• Planos temporários ou permanentes podem ser pagos por Mercado Pago/Pix ou confirmados manualmente."
    ];
    if (vipGlobalUrl) lines.push(`• Página direta: ${vipGlobalUrl}`);
    if (dashboardUrl) {
        lines.push(`• Sem o link direto, use ${prefix}dashboard e abra “Ver planos VIP Global”.`);
    } else {
        lines.push(`• Use ${prefix}dashboard para receber o link do painel e abrir “Ver planos VIP Global”.`);
    }
    lines.push(
        `• Comandos: ${prefix}vip global planos`,
        `• Contratar: ${prefix}vip global comprar <ID-do-plano>`
    );
    lines.push(
        "",
        "🏠 *VIP local*",
        "• Vale somente neste grupo ou servidor.",
        `• Comprar por SatCoins: ${prefix}vip comprar <id>`,
        `• Criar pedido manual em reais: ${prefix}vip pedido <id>`,
        "",
        "♧ *Assinatura/aluguel do bot*",
        "• É diferente do VIP: libera o uso do bot no grupo ou servidor.",
        `• Ver planos: ${prefix}alugar`,
        `• Consultar assinatura ou pedido: ${prefix}alugar status`
    );
    return lines;
}

function formatGlobalPlan(plan) {
    const duration = plan.permanent
        ? "Permanente"
        : vipHelper.formatDurationText(plan.durationMs);
    return `• ${plan.id} — ${plan.name} — R$ ${(plan.priceCents / 100).toFixed(2).replace(".", ",")} — ${duration}`;
}

function formatGlobalOrder(order) {
    const status = order.status === "approved"
        ? "Aprovado"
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
            ? data.plans.map(formatGlobalPlan)
            : ["Nenhum plano disponível no momento."]));
        lines.push(
            "",
            `Contratar: ${prefix}vip global comprar <ID-do-plano>`,
            `Status: ${prefix}vip global status [ID-do-pedido]`,
            `Informar pagamento manual: ${prefix}vip global paguei <ID-do-pedido>`,
            `Salvar e-mail automático: ${prefix}vip global email <seu-email>`
        );
        return message.reply({ text: lines.join("\n") });
    }

    if (action === "comprar" || action === "contratar") {
        const planId = String(args[1] || "").trim();
        if (!planId) {
            return message.reply({ text: `❌ Uso: ${prefix}vip global comprar <ID-do-plano>` });
        }
        const email = String(args.slice(2).join(" ") || "").trim();
        try {
            const order = await globalVipService.createOrder({
                centralId: central.id,
                planId,
                email
            });
            const lines = [
                `✅ Pedido VIP Global ${order.id} criado.`,
                `Plano: ${order.planName}`,
                `Valor: R$ ${(order.priceCents / 100).toFixed(2).replace(".", ",")}`
            ];
            if (order.paymentProvider === "manual") {
                lines.push(
                    `Chave Pix: ${order.manualPixKey}`,
                    order.manualInstructions ? `Instruções: ${order.manualInstructions}` : "",
                    `Depois de pagar: ${prefix}vip global paguei ${order.id}`
                );
            } else if (order.qrCode) {
                lines.push(`Pix copia e cola: ${order.qrCode}`);
                if (order.ticketUrl) lines.push(`Link do pagamento: ${order.ticketUrl}`);
            } else {
                lines.push("O Pix está sendo gerado. Consulte novamente com:");
                lines.push(`${prefix}vip global status ${order.id}`);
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
        const orderId = String(args[1] || "").trim();
        if (!orderId) {
            return message.reply({ text: `❌ Uso: ${prefix}vip global paguei <ID-do-pedido>` });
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

    return message.reply({
        text: `❌ Ação inválida. Use ${prefix}vip global planos, comprar, status, paguei, retry ou email.`
    });
}

module.exports = {
    name: "vip",
    aliases: ["premium", "vipg"],
    category: "contas/exibir",
    description: `Consulta o VIP local deste grupo e o VIPG global da Conta Central.

Use {prefix}vip global planos para consultar o VIPG global.
Use {prefix}vip global comprar <plano> para contratar.
Use {prefix}vip comprar <oferta> para comprar VIP local com SatCoins.
Use {prefix}vip pedido <oferta> para criar um pedido manual de VIP local.`,
    usage: "{prefix}vip [global|comprar|pedido] [ação|id]",

    async execute(message) {
        const args = String(message.text || "").trim().split(/\s+/).slice(1);
        const action = String(args[0] || "").toLowerCase();
        if (message.command === "vipg" || action === "global") {
            const globalArgs = message.command === "vipg" ? args : args.slice(1);
            return executeGlobalVip(message, globalArgs);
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
        const lines = [
            "👑 *RESUMO DO VIP*",
            `🌐 VIPG global (Conta Central): ${globalLabel}`,
            `🏠 VIP local deste grupo/servidor: ${localVipStatus(message, String(message.userId))}`
        ];
        if (central && globalStatus.expiresAt) {
            lines.push(`Expiração VIPG: ${vipHelper.formatDateTimeDetailed(globalStatus.expiresAt)}`);
        }
        if (local) lines.push("", ...offerLines(local));
        if (economy.getScope(message)) {
            const ownOrders = (economy.getCommunityVipOrders(message, "pending") || [])
                .filter(order => String(order.userId) === String(message.userId));
            if (ownOrders.length) {
                lines.push("", `🕒 Pedidos pendentes: ${ownOrders.map(order => `#${order.id}`).join(", ")}`);
            }
        }
        lines.push(...accessLines(message.prefix || "!"));
        return message.reply({ text: lines.join("\n") });
    }
};
