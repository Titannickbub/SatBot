const rpgCommands = require("../../../functions/rpgUserCommands");

module.exports = {
    name: "golpes",
    category: "economia/rpg",
    description: `⚔️ Consulta e organiza os golpes de um personagem seu.

Use {prefix}golpes <id do personagem> para ver golpes conhecidos e disponíveis.
No Discord e no Telegram, escolha os golpes pelos seletores e botões. No WhatsApp, siga o formato exibido: {prefix}golpes <id> aprender <novo> esquecer <atual>. Golpes esquecidos podem ser reaprendidos depois.`,
    usage: "{prefix}golpes <personagem> [aprender <golpe> [esquecer <golpe>]]",
    async execute(message) {
        return rpgCommands.execute(message, "moves", message.args || []);
    },
    async handleInteraction(interaction) {
        return rpgCommands.handleInteraction(interaction, ["golpes"]);
    }
};
