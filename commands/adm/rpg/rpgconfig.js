const rpgGroupStore = require("../../../functions/rpgGroupStore");
const { isOwner } = require("../../../functions/owners");

const DESCRIPTION = `⚙️ Ativa ou desativa o RPG deste grupo ou servidor.

🔕 O RPG começa desativado em novos grupos.
🔐 Disponível para administradores do chat e superusuários.
✅ Ativar: {prefix}rpgconfig ativar
🔕 Desativar: {prefix}rpgconfig desativar
📋 Consultar: {prefix}rpgconfig status`;

module.exports = {
    name: "rpgconfig",
    aliases: ["configrpg"],
    category: "adm/rpg",
    description: DESCRIPTION,
    usage: "{prefix}rpgconfig ativar|desativar|status",

    async execute(message) {
        const store = message.functions?.rpgGroupStore || global.rpgGroupStore || rpgGroupStore;
        try {
            store.getGroupKey(message);
        } catch (error) {
            return message.reply({ text: `❌ ${error.message}` });
        }
        if (!message.sender?.isAdmin && !message.sender?.isOwner && !isOwner(message)) {
            return message.reply({ text: "❌ Apenas administradores podem configurar o RPG." });
        }

        const action = String(message.args?.[0] || "status").toLowerCase();
        if (["ativar", "ativado", "on", "enable"].includes(action)) {
            store.setEnabled(message, true);
            return message.reply({ text: "✅ RPG ativado neste grupo/servidor." });
        }
        if (["desativar", "desativado", "off", "disable"].includes(action)) {
            store.setEnabled(message, false);
            return message.reply({ text: "✅ RPG desativado neste grupo/servidor." });
        }
        if (action === "status") {
            return message.reply({
                text: `⚙️ RPG: ${store.isEnabled(message) ? "ativado" : "desativado"}`
            });
        }
        if (["help", "ajuda"].includes(action)) {
            return message.reply({
                text: DESCRIPTION.replaceAll("{prefix}", message.prefix || "!")
            });
        }
        return message.reply({
            text: `❌ Uso: ${message.prefix}rpgconfig ativar|desativar|status`
        });
    }
};
