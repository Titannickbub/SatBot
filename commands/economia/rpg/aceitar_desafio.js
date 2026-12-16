const battleCommands = require("../../../functions/rpgBattleCommands");

module.exports = {
    name: "aceitar_desafio",
    category: "economia/rpg",
    description: `✅ Aceita o desafio de batalha pendente enviado a você neste grupo ou servidor.

Use {prefix}aceitar_desafio ou o botão “Aceitar batalha” no convite. Você e o desafiante precisam ter uma equipe configurada; sem resposta, o convite expira após 1 minuto.

Veja sua formação com {prefix}equipe e os convites ou a batalha ativa com {prefix}status_batalha.`,
    usage: "{prefix}aceitar_desafio",
    async execute(message) {
        return battleCommands.execute(message, "accept");
    }
};
