const rpgCommands = require("../../../functions/rpgUserCommands");

module.exports = {
    name: "ascensao",
    aliases: ["asc"],
    category: "economia/rpg",
    description: `✨ (asc) Consulta seus pontos de Ascensão, mostra como usar e evolui um personagem que você possui.

Use {prefix}asc sem argumentos para ver seus pontos disponíveis e instruções de uso. Use {prefix}asc <id> para gastar 1 ponto e aumentar em um nível o personagem indicado.

Você recebe 1 ponto de Ascensão ao subir um nível de XP local neste grupo (ou ao tirar personagem repetido na busca). Cada nível do personagem aumenta seus atributos-base em 5%. Veja os IDs em {prefix}mp ou {prefix}meus_personagens; também é possível ascender pelo botão no card.`,
    usage: "{prefix}asc [ID do personagem]",
    async execute(message) {
        return rpgCommands.execute(message, "ascensao", message.args || []);
    }
};
