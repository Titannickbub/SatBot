const economy = require("../../functions/economy");

module.exports = {
    name: "trocar_monocromo",
    aliases: ["trocar_monocromos"],
    category: "economia",
    description: `🔄 Converte Monocromos em Policromos, na taxa de 1:1.

📝 Uso:
{prefix}trocar_monocromo <quantidade>

A conversão precisa estar ativada pelos administradores desta comunidade.`,
    usage: "{prefix}trocar_monocromo <quantidade>",

    async execute(message) {
        if (!economy.getScope(message)) {
            return message.reply({ text: "❌ A conversão só funciona em grupos ou servidores." });
        }
        if (!economy.isEnabled(message)) {
            return message.reply({ text: "❌ A economia está desativada neste grupo/servidor." });
        }

        const quantity = /^\d+$/.test(String(message.args?.[0] || ""))
            ? Number(message.args[0])
            : NaN;
        if (!Number.isSafeInteger(quantity) || quantity < 1) {
            return message.reply({
                text: `❌ Informe uma quantidade inteira maior que zero. Exemplo: ${message.prefix || "!"}trocar_monocromo 1.`
            });
        }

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
};
