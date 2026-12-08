const fs = require("fs");
const path = require("path");
const rpgCommands = require("../../../functions/rpgUserCommands");

const DESCRIPTION = fs.readFileSync(path.join(__dirname, "desc.txt"), "utf8").trim();

module.exports = {
    name: "rpg",
    category: "economia/rpg",
    description: DESCRIPTION,
    usage: "{prefix}rpg",
    info(message) {
        return DESCRIPTION.replaceAll("{prefix}", message.prefix || "!");
    },
    async execute(message) {
        return rpgCommands.execute(message, "perfil");
    },
    async handleInteraction(interaction) {
        return rpgCommands.handleInteraction(interaction, ["rpg"]);
    }
};
