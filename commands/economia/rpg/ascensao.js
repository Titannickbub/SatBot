const rpgCommands = require("../../../functions/rpgUserCommands");

module.exports = {
    name: "ascensao",
    category: "economia/rpg",
    description: `✨ Consulta seus pontos de Ascensão, mostra como usar e evolui um personagem que você possui.

Use {prefix}ascensao sem argumentos para ver seus pontos disponíveis e instruções de uso. Use {prefix}ascensao <id> para gastar 1 ponto e aumentar em um nível o personagem indicado.

Você recebe 1 ponto de Ascensão ao subir um nível de XP local neste grupo (ou ao tirar personagem repetido na busca). Cada nível do personagem aumenta seus atributos-base em 5%. Veja os IDs no {prefix}catalogo; também é possível ascender pelo botão no card.`,
    usage: "{prefix}ascensao [ID do personagem]",
    async execute(message) {
        return rpgCommands.execute(message, "ascensao", message.args || []);
    }
};
