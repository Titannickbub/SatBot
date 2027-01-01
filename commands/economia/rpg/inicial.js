const rpgCommands = require("../../../functions/rpgUserCommands");

module.exports = {
    name: "inicial",
    aliases: ["personagem_inicial"],
    category: "economia/rpg",
    description: `🎁 Escolhe diretamente seu personagem inicial usando o ID, sem navegar pelo catálogo.

Use {prefix}inicial <id> ou {prefix}personagem_inicial <id>. A escolha só pode ser feita uma vez e aceita personagens comuns elegíveis.`,
    usage: "{prefix}inicial <ID do personagem>",
    async execute(message) {
        const [characterId] = message.args || [];
        if (characterId === undefined) {
            return rpgCommands.execute(message, "catalog", ["help"]);
        }
        return rpgCommands.execute(message, "catalog", ["escolher", characterId]);
    }
};
