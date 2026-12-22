const rpgCommands = require("../../../functions/rpgUserCommands");
const technicalCommands = require("../../../functions/rpgTechnicalCommands");

module.exports = {
    name: "golpes",
    category: "economia/rpg",
    description: `⚔️ Consulta os dados técnicos dos golpes ou organiza os golpes de um personagem seu.

Use {prefix}golpes para consultar o catálogo técnico paginado.
Use {prefix}golpes lista [página] para navegar entre os dados técnicos.
Use {prefix}golpes <id do personagem> para ver golpes conhecidos e disponíveis.
No Discord e no Telegram, escolha os golpes pelos seletores e botões. No WhatsApp, siga o formato exibido: {prefix}golpes <id> aprender <novo> esquecer <atual>. Golpes esquecidos podem ser reaprendidos depois.`,
    usage: "{prefix}golpes [lista [página] | personagem [aprender <golpe> [esquecer <golpe>]]]",
    async execute(message) {
        const args = message.args || [];
        if (!args.length || ["lista", "catalogo", "catalogo-rpg", "pagina", "page"].includes(String(args[0]).toLowerCase())) {
            return technicalCommands.execute(message, "golpes", args);
        }
        return rpgCommands.execute(message, "moves", message.args || []);
    },
    async handleInteraction(interaction) {
        if (await technicalCommands.handleInteraction(interaction)) return true;
        return rpgCommands.handleInteraction(interaction, ["golpes"]);
    }
};
