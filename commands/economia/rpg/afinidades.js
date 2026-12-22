const technicalCommands = require("../../../functions/rpgTechnicalCommands");

module.exports = {
    name: "afinidades",
    aliases: ["fraquezas", "weaknesses"],
    category: "economia/rpg",
    description: "⚖️ Lista as afinidades RPG e explica como elas modificam o dano.",
    usage: "{prefix}afinidades [página]",
    async execute(message) {
        return technicalCommands.execute(message, "afinidades", message.args || []);
    },
    async handleInteraction(interaction) {
        return technicalCommands.handleInteraction(interaction);
    }
};
