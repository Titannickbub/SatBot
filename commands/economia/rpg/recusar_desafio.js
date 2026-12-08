const battleCommands = require("../../../functions/rpgBattleCommands");

module.exports = {
    name: "recusar_desafio",
    category: "economia/rpg",
    description: `🚫 Recusa o desafio de batalha pendente enviado a você neste grupo ou servidor.

Use {prefix}recusar_desafio ou o botão “Recusar” no convite. O convite também expira automaticamente após 1 minuto sem resposta.`,
    usage: "{prefix}recusar_desafio",
    async execute(message) {
        return battleCommands.execute(message, "decline");
    }
};
