const rpgCommands = require("../../../functions/rpgUserCommands");

module.exports = {
    name: "meus_personagens",
    aliases: ["mp"],
    category: "economia/rpg",
    description: `🧙 (mp) Lista somente os personagens que você possui, em ordem de ID, com nível e paginação de 20 por página.

Use {prefix}mp [página] ou {prefix}meus_personagens [página] para consultar a lista. No Discord e Telegram, use os botões para navegar e abrir o card de cada personagem.`,
    usage: "{prefix}mp [página]",
    async execute(message) {
        return rpgCommands.execute(message, "personagens", message.args || []);
    },
    async handleInteraction(interaction) {
        return rpgCommands.handleInteraction(interaction, ["meus_personagens"]);
    }
};
