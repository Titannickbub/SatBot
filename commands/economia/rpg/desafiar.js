const battleCommands = require("../../../functions/rpgBattleCommands");

module.exports = {
    name: "desafiar",
    category: "economia/rpg",
    description: `⚔️ Envia um convite de batalha a alguém no grupo ou servidor atual.

Mencione a pessoa ou responda à mensagem dela:
{prefix}desafiar @pessoa

Antes do desafio, você precisa ter escolhido o personagem inicial e configurado uma equipe; o oponente também precisará de uma equipe para aceitar. O convite expira após 1 minuto.

Para organizar sua equipe, use {prefix}equipe. Consulte {prefix}info rpg para o tutorial completo.`,
    usage: "{prefix}desafiar [menção]",
    async execute(message) {
        return battleCommands.execute(message, "challenge");
    }
};
