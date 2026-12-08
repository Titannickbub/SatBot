const rpgCommands = require("../../../functions/rpgUserCommands");

module.exports = {
    name: "meus_personagens",
    category: "economia/rpg",
    description: `🧙 Lista os personagens que você possui neste grupo, com IDs e níveis.

Use os IDs para montar sua equipe ({prefix}equipe <id1> [id2] [id3]) ou para gastar um ponto de Ascensão ({prefix}ascensao <id>). No Discord e Telegram, abra os cards pelos controles da lista.

Se a lista estiver vazia, escolha seu personagem inicial em {prefix}catalogo.`,
    usage: "{prefix}meus_personagens [página]",
    async execute(message) {
        return rpgCommands.execute(message, "personagens", message.args || []);
    },
    async handleInteraction(interaction) {
        return rpgCommands.handleInteraction(interaction, ["meus_personagens"]);
    }
};
