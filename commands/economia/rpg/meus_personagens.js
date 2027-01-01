const rpgCommands = require("../../../functions/rpgUserCommands");

module.exports = {
    name: "meus_personagens",
    category: "economia/rpg",
    description: `🧙 Lista somente os personagens que você possui, com nível e paginação.

Use {prefix}meus_personagens [página] para consultar a lista. No Discord e Telegram, use os botões para navegar e abrir o card de cada personagem.`,
    usage: "{prefix}meus_personagens [página]",
    async execute(message) {
        return rpgCommands.execute(message, "personagens", message.args || []);
    },
    async handleInteraction(interaction) {
        return rpgCommands.handleInteraction(interaction, ["meus_personagens"]);
    }
};
