const battleCommands = require("../../../functions/rpgBattleCommands");

module.exports = {
    name: "equipe",
    category: "economia/rpg",
    description: `🧩 Consulta e organiza a equipe de batalha com 1 a 3 personagens que você possui.

Sem IDs, mostra o banner da equipe atual. Com IDs, salva a formação e retorna uma prévia da equipe. No Discord e Telegram, use o botão para editar a formação. No WhatsApp, informe os IDs na ordem desejada:
{prefix}equipe <id1> [id2] [id3]

Exemplo: {prefix}equipe 12 4
Veja os IDs disponíveis com {prefix}meus_personagens. A ordem escolhida define o revezamento dos seus personagens durante a batalha.`,
    usage: "{prefix}equipe <id1> [id2] [id3]",
    async execute(message) {
        return battleCommands.execute(message, "team");
    },
    async handleInteraction(interaction) {
        return battleCommands.handleInteraction(interaction);
    }
};
