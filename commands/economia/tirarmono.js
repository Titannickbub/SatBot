const economy = require("../../functions/economy");
const admin = require("../../functions/economyAdmin");

module.exports = {
    name: "tirarmono",
    aliases: ["tirarmonocromo", "tirarmonocromos"],
    category: "adm/economia",
    description: `🎟️ Remove monocromos da conta de um membro neste grupo ou servidor.

🔐 Disponível para administradores do chat e superusuários.

📝 Uso:
{prefix}tirarmono <quantidade> <id|@usuário>
{prefix}tirarmono 2 @usuario

Também é possível responder à mensagem do membro.`,
    usage: "{prefix}tirarmono <quantidade> @usuário",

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

        const result = economy.adjustMonochromes(message, target, quantity, "remove");
        if (!result) {
            return message.reply({ text: "❌ Esse usuário ainda não possui uma carteira de economia neste grupo/servidor." });
        }
        if (result.insufficient) {
            return message.reply({ text: `❌ O membro só possui ${result.previousMonochromes} monocromos.` });
        }
        return message.reply({
            text: `✅ Monocromos removidos de ${target.displayName || target.username || target.userId}.\nSaldo anterior: ${result.previousMonochromes}\nSaldo atual: ${result.monochromes}`
        });
    }
};
