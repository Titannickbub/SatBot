const economy = require("../../functions/economy");
const admin = require("../../functions/economyAdmin");

module.exports = {
    name: "darpolicromo",
    aliases: ["darpolicromos", "darpoli"],
    category: "adm/economia",
    description: `🎟️ Adiciona Policromos à conta de um membro neste grupo ou servidor.

🔐 Disponível para administradores do chat e superusuários.

📝 Uso:
{prefix}darpolicromo <quantidade> <id|@usuário>
{prefix}darpolicromo 3 @usuario

Também é possível responder à mensagem do membro.`,
    usage: "{prefix}darpolicromo <quantidade> @usuário",

    async execute(message) {
        if (!economy.getScope(message)) {
            return message.reply({ text: "❌ Este comando só funciona em grupos ou servidores." });
        }
        if (!admin.isAdmin(message)) {
            return message.reply({ text: "❌ Apenas administradores podem alterar Policromos." });
        }

        const quantity = admin.parseQuantity(message.args?.[0]);
        const target = admin.resolveTarget(message, message.args?.slice(1).join(" ").trim());
        if (quantity === null || !target) {
            return message.reply({
                text: `❌ Uso: ${message.prefix}${message.command} <quantidade> <id|@usuário> ou responda à mensagem do membro.`
            });
        }

        const result = economy.adjustPolychromes(message, target, quantity, "add");
        if (!result) {
            return message.reply({ text: "❌ Esse usuário ainda não possui uma carteira de economia neste grupo/servidor." });
        }
        if (result.limitExceeded) {
            return message.reply({ text: "❌ Essa quantidade ultrapassa o limite permitido de Policromos." });
        }
        return message.reply({
            text: `✅ Policromos adicionados para ${target.displayName || target.username || target.userId}.\nSaldo anterior: ${result.previousPolychromes}\nSaldo atual: ${result.polychromes}`
        });
    }
};
