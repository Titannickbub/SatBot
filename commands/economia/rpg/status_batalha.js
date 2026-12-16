const battleCommands = require("../../../functions/rpgBattleCommands");

module.exports = {
    name: "status_batalha",
    category: "economia/rpg",
    description: `📋 Mostra sua batalha ativa ou os desafios pendentes neste grupo ou servidor.

Use {prefix}status_batalha para atualizar a situação. Durante uma batalha, a mensagem também informa de quem é a vez e quais golpes estão disponíveis.

Se não houver batalha, confira os convites enviados ou recebidos. Para aceitar ou recusar, use {prefix}aceitar_desafio ou {prefix}recusar_desafio.`,
    usage: "{prefix}status_batalha",
    async execute(message) {
        return battleCommands.execute(message, "status");
    }
};
