const rpgCommands = require("../../../functions/rpgUserCommands");

module.exports = {
    name: "personagem",
    category: "economia/rpg",
    description: `🎴 Consulta o card de qualquer personagem do catálogo, mesmo que você ainda não o possua.

Exemplos:
{prefix}personagem 12
{prefix}personagem nome do personagem

Para ver o nível e os atributos atuais de um personagem seu, use {prefix}rpgver <id ou nome>.`,
    usage: "{prefix}personagem <id ou nome>",
    async execute(message) {
        return rpgCommands.execute(message, "catalog-character", message.args || []);
    }
};
