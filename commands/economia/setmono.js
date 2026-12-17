const economy = require("../../functions/economy");
const admin = require("../../functions/economyAdmin");

module.exports = {
    name: "setmono",
    aliases: ["setmonocromo", "setmonocromos"],
    category: "adm/economia",
    description: `🎟️ Define a quantidade exata de monocromos de um membro neste grupo ou servidor.

🔐 Disponível para administradores do chat e superusuários.

📝 Uso:
{prefix}setmono <quantidade> <id|@usuário>
{prefix}setmono 5 @usuario

Também é possível responder à mensagem do membro.`,
    usage: "{prefix}setmono <quantidade> @usuário",

    async execute(message) {
        if (!economy.getScope(message)) {
            return message.reply({ text: "❌ Este comando só funciona em grupos ou servidores." });
        }
        if (!admin.isAdmin(message)) {
            return message.reply({ text: "❌ Apenas administradores podem alterar monocromos." });
        }

        const quantity = admin.parseQuantity(message.args?.[0]);
        const target = admin.resolveTarget(message, message.args?.slice(1).join(" ").trim());
        if (quantity === null || !target) {
            return message.reply({ text: `❌ Uso: ${message.prefix}${message.command} <quantidade> <id|@usuário> ou responda à mensagem do membro.` });
        }

        const result = economy.adjustMonochromes(message, target, quantity, "set");
        if (!result) {
            return message.reply({ text: "❌ Esse usuário ainda não possui uma carteira de economia neste grupo/servidor." });
        }
        return message.reply({
            text: `✅ Monocromos definidos para ${target.displayName || target.username || target.userId}.\nSaldo anterior: ${result.previousMonochromes}\nSaldo atual: ${result.monochromes}`
        });
    }
};
