const rpgCommands = require("../../../functions/rpgUserCommands");

module.exports = {
    name: "rpgver",
    category: "economia/rpg",
    description: `🪪 Abre o card de um personagem pelo ID ou nome.

Exemplos:
{prefix}rpgver 12
{prefix}rpgver nome do personagem

O card mostra os atributos, raridade, base e golpes conhecidos. Para personagens seus, ele também indica o nível e pode oferecer o botão de Ascensão. Consulte seus IDs com {prefix}meus_personagens ou explore o catálogo com {prefix}catalogo.`,
    usage: "{prefix}rpgver <id ou nome>",
    async execute(message) {
        return rpgCommands.execute(message, "view", message.args || []);
    }
};
