const battleCommands = require("../../../functions/rpgBattleCommands");

module.exports = {
    name: "desistir_desafio",
    category: "economia/rpg",
    description: `🏳️ Encerra sua batalha ativa por desistência e concede a vitória ao oponente.

Use {prefix}desistir_desafio durante a batalha ou escolha a opção de desistência exibida nos controles. A desistência não pode ser desfeita; o resultado aplica as recompensas normais de XP.`,
    usage: "{prefix}desistir_desafio",
    async execute(message) {
        return battleCommands.execute(message, "surrender");
    }
};
