const rpgCommands = require("../../../functions/rpgUserCommands");

module.exports = {
    name: "rpg",
    category: "economia/rpg",
    description: "Exibe seu perfil e progresso RPG neste grupo ou servidor.",
    usage: "{prefix}rpg",
    async execute(message) {
        return rpgCommands.execute(message, "perfil");
    },
    async handleInteraction(interaction) {
        return rpgCommands.handleInteraction(interaction, ["rpg"]);
    }
};
