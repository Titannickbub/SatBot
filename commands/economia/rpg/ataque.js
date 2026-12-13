const battleCommands = require("../../../functions/rpgBattleCommands");

module.exports = {
    name: "ataque",
    category: "economia/rpg",
    description: `⚔️ Usa um golpe pelo nome ou pelo ID durante o seu turno em uma batalha ativa.

Exemplos:
{prefix}ataque 7
{prefix}ataque Corte de vento
{prefix}ataque 7 2
{prefix}ataque Corte de vento 2

Consulte os golpes e alvos disponíveis na mensagem da batalha. O segundo número escolhe o alvo; se ele for omitido, o alvo será aleatório. O golpe precisa ser conhecido pelo personagem ativo e você precisa ter HP, mana e stamina suficientes. No Discord e Telegram, também é possível escolher o golpe pelos botões.`,
    usage: "{prefix}ataque <nome ou id do golpe> [alvo]",
    async execute(message) {
        return battleCommands.execute(message, "attack");
    }
};
