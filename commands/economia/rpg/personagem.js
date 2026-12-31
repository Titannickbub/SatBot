const rpgCommands = require("../../../functions/rpgUserCommands");

module.exports = {
    name: "personagem",
    aliases: ["rpgver"],
    category: "economia/rpg",
    description: `🎴 Consulta o card de qualquer personagem do catálogo.

Se você ainda não possui o personagem, exibe os dados padrão. Se você já possui, exibe automaticamente o nível e os atributos atualizados (além do botão/atalho de Ascensão).

Exemplos:
{prefix}personagem 12
{prefix}personagem nome do personagem
{prefix}rpgver 12`,
    usage: "{prefix}personagem <id ou nome>",
    async execute(message) {
        return rpgCommands.execute(message, "catalog-character", message.args || []);
    }
};
