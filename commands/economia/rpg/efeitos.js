const technicalCommands = require("../../../functions/rpgTechnicalCommands");

module.exports = {
    name: "efeitos",
    aliases: ["efeitos-rpg"],
    category: "economia/rpg",
    description: "✨ Lista os efeitos RPG com categoria, afinidade imunizante e dano passivo por rodada.",
    usage: "{prefix}efeitos [página]",
    async execute(message) {
        return technicalCommands.execute(message, "efeitos", message.args || []);
    },
    async handleInteraction(interaction) {
        return technicalCommands.handleInteraction(interaction);
    }
};
