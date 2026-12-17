const economy = require("../../functions/economy");
const admin = require("../../functions/economyAdmin");

module.exports = {
    name: "darmono",
    aliases: ["darmonocromo", "darmonocromos"],
    category: "adm/economia",
    description: `🎟️ Adiciona monocromos à conta de um membro neste grupo ou servidor.

🔐 Disponível para administradores do chat e superusuários.

📝 Uso:
{prefix}darmono <quantidade> <id|@usuário>
{prefix}darmono 3 @usuario

Também é possível responder à mensagem do membro.`,
    usage: "{prefix}darmono <quantidade> @usuário",

    async execute(message) {
        return executeMonochromeCommand(message, "add", "adicionados");
    }
};

async function executeMonochromeCommand(message, operation, action) {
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

    const result = economy.adjustMonochromes(message, target, quantity, operation);
    if (!result) {
        return message.reply({ text: "❌ Esse usuário ainda não possui uma carteira de economia neste grupo/servidor." });
    }
    if (result.limitExceeded) {
        return message.reply({ text: "❌ Essa quantidade ultrapassa o limite permitido de monocromos." });
    }
    return message.reply({
        text: `✅ Monocromos ${action} para ${target.displayName || target.username || target.userId}.\nSaldo anterior: ${result.previousMonochromes}\nSaldo atual: ${result.monochromes}`
    });
}
