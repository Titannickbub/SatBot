const battleStore = require("../../../functions/rpgBattle");
const { isOwner } = require("../../../functions/owners");

module.exports = {
    name: "cancelar_batalhas",
    aliases: ["cancelar_desafios", "cancelar_rpg"],
    category: "adm/rpg",
    description: "Cancele todos os desafios pendentes e as batalhas ativas deste grupo ou servidor.",
    usage: "{prefix}cancelar_batalhas",

    async execute(message) {
        if (!message.sender?.isAdmin && !message.sender?.isOwner && !isOwner(message)) {
            return message.reply({ text: "❌ Apenas administradores podem cancelar os desafios e batalhas." });
        }

        const store = message.functions?.rpgBattle || global.rpgBattle || battleStore;
        try {
            const cancelled = store.cancelAllInGroup(message);
            return message.reply({
                text: `✅ Cancelamento concluído: ${cancelled.challenges} desafio(s) e ${cancelled.battles} batalha(s) encerrados.`
            });
        } catch (error) {
            return message.reply({ text: `❌ Não foi possível cancelar os desafios e batalhas: ${error.message}` });
        }
    }
};
