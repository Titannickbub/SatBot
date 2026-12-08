const battleCommands = require("../../../functions/rpgBattleCommands");

module.exports = {
    name: "ataque",
    category: "economia/rpg",
    description: `⚔️ Usa um golpe pelo nome ou pelo ID durante o seu turno em uma batalha ativa.

Exemplos:
{prefix}ataque 7
{prefix}ataque Corte de vento

Consulte os golpes disponíveis na mensagem da batalha. O golpe precisa ser conhecido pelo personagem ativo e você precisa ter HP, mana e stamina suficientes. No Discord e Telegram, também é possível escolher o golpe pelos botões.`,
    usage: "{prefix}ataque <nome ou id do golpe>",
    async execute(message) {
        return battleCommands.execute(message, "attack");
    }
};
