const rpgCommands = require("../../../functions/rpgUserCommands");

module.exports = {
    name: "rpgver",
    category: "economia/rpg",
    description: `🪪 Abre o card de um personagem que você possui pelo ID ou nome.

Exemplos:
{prefix}rpgver 12
{prefix}rpgver nome do personagem

O card mostra os atributos atuais, raridade, base e golpes conhecidos, incluindo o nível e os ganhos de atributos por nível; também pode oferecer o botão de Ascensão. Se ainda não possui o personagem, consulte o catálogo com {prefix}personagem <id ou nome>. Consulte seus IDs com {prefix}meus_personagens.`,
    usage: "{prefix}rpgver <id ou nome>",
    async execute(message) {
        return rpgCommands.execute(message, "view", message.args || []);
    }
};
