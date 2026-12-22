const economy = require("../../functions/economy");

module.exports = {
    name: "policromos",
    aliases: ["policromo", "converterpolicromos"],
    category: "economia",
    description: `🎟️ Consulte seu saldo, compre Policromos no Mercado Local ou converta Monocromos em Policromos.

📝 Comandos:
{prefix}policromos saldo
{prefix}policromos comprar <quantidade>
{prefix}policromos converter <quantidade>

A conversão é somente de Monocromos para Policromos, na taxa 1:1. Policromos não são incluídos no resgate diário.`,
    usage: "{prefix}policromos <saldo|comprar|converter>",

    async execute(message) {
        if (!economy.getScope(message)) {
            return message.reply({ text: "❌ Policromos só estão disponíveis em grupos ou servidores." });
        }
        if (!economy.isEnabled(message)) {
            return message.reply({ text: "❌ A economia está desativada neste grupo/servidor." });
        }

        const [rawAction, rawQuantity] = message.args || [];
        const action = normalize(rawAction);
        const prefix = message.prefix || "!";
        if (!rawAction || ["help", "ajuda"].includes(action)) {
            return message.reply({ text: module.exports.description.replaceAll("{prefix}", prefix) });
        }
        if (["saldo", "balance"].includes(action)) {
            const state = economy.getPolychromeMarket(message);
            return message.reply({
                text: [
                    `🎟️ Policromos: ${state.polychromes}`,
                    `🎫 Monocromos: ${state.monochromes}`,
                    state.unitPrice > 0
                        ? `Preço atual no Mercado Local: ${economy.formatMoney(state.unitPrice)} por Policromo.`
                        : "A compra de Policromos ainda não está disponível nesta comunidade."
                ].join("\n")
            });
        }

        const quantity = /^\d+$/.test(String(rawQuantity || "")) ? Number(rawQuantity) : NaN;
        if (!Number.isSafeInteger(quantity) || quantity < 1) {
            return message.reply({ text: `❌ Informe uma quantidade inteira maior que zero. Consulte ${prefix}policromos help.` });
        }
        if (["comprar", "buy"].includes(action)) {
            const result = economy.buyPolychromes(message, quantity);
            if (!result.purchased) {
                if (result.reason === "unavailable") {
                    return message.reply({ text: "❌ A compra de Policromos não está configurada neste Mercado Local." });
                }
                if (result.reason === "insufficient_balance") {
                    return message.reply({
                        text: `❌ Saldo insuficiente. Preço: ${economy.formatMoney(result.price)}${result.discountBasisPoints ? ` (${formatPercent(result.discountBasisPoints)}% de desconto; preço normal ${economy.formatMoney(result.regularPrice)})` : ""}. Saldo: ${economy.formatMoney(result.balance)}.`
                    });
                }
                return message.reply({ text: "❌ Quantidade inválida. O limite é 10.000 Policromos por compra." });
            }
            return message.reply({
                text: [
                    `✅ Compra concluída: +${result.quantity} Policromo(s).`,
                    result.discountBasisPoints
                        ? `🏷️ ${formatPercent(result.discountBasisPoints)}% de desconto · preço normal ${economy.formatMoney(result.regularPrice)} · pago ${economy.formatMoney(result.price)}`
                        : `💰 Pago: ${economy.formatMoney(result.price)}`,
                    `💳 Saldo: ${economy.formatMoney(result.balance)}`,
                    `🎟️ Policromos: ${result.polychromes}`
                ].join("\n")
            });
        }
        if (["converter", "convertermonocromos"].includes(action)) {
            const result = economy.convertMonochromesToPolychromes(message, quantity);
            if (!result.converted) {
                if (result.reason === "disabled") {
                    return message.reply({ text: "❌ O conversor está desativado pelos administradores desta comunidade." });
                }
                if (result.reason === "insufficient_monochromes") {
                    return message.reply({
                        text: `❌ Você tem ${result.monochromes} Monocromo(s), mas pediu a conversão de ${quantity}. A taxa é 1:1.`
                    });
                }
                return message.reply({ text: "❌ Quantidade inválida para conversão." });
            }
            return message.reply({
                text: `✅ Convertidos ${result.monochromesConverted} Monocromo(s) em ${result.polychromesGained} Policromo(s), na taxa 1:1.\n🎫 Monocromos restantes: ${result.monochromes}\n🎟️ Policromos: ${result.polychromes}`
            });
        }
        return message.reply({ text: `❌ Ação inválida. Consulte ${prefix}policromos help.` });
    }
};

function normalize(value) {
    return String(value || "").trim().normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}

function formatPercent(basisPoints) {
    return (basisPoints / 100).toLocaleString("pt-BR");
}
