const economy = require("../../functions/economy");
const rpgCatalog = require("../../functions/rpgMaker");
const rpgPlayer = require("../../functions/rpgPlayer");

module.exports = {
    name: "vender",
    category: "economia",
    description: `💰 Venda cosméticos por 50% do preço da loja ou troque um personagem por 1 ponto de Ascensão.

📝 Uso:
{prefix}vender cosmetico <id>
{prefix}vender personagem <id>

Consulte os IDs dos seus cosméticos com {prefix}cosmeticos adquiridos e os personagens com {prefix}meus_personagens.`,
    usage: "{prefix}vender <cosmetico|personagem> <id>",

    async execute(message) {
        if (!economy.getScope(message)) {
            return message.reply({ text: "❌ Vender só funciona em grupos ou servidores." });
        }

        const [rawType, rawId, ...extra] = message.args || [];
        const type = normalize(rawType);
        if (!rawType || !rawId || extra.length || !/^\d+$/.test(String(rawId))) {
            return message.reply({
                text: `❌ Uso: ${message.prefix}vender cosmetico <id> ou ${message.prefix}vender personagem <id>.`
            });
        }
        if (["cosmetico", "cosmético", "cosmeticos", "cosméticos"].includes(type)) {
            const result = economy.sellProfileCosmetic(message, rawId);
            if (!result.sold) {
                const error = result.reason === "not-owned"
                    ? `Você não possui o cosmético ${result.item.label} (ID ${result.item.id}).`
                    : `Não encontrei um cosmético com o ID ${rawId}. Consulte ${message.prefix}cosmeticos adquiridos.`;
                return message.reply({ text: `❌ ${error}` });
            }
            return message.reply({
                text: [
                    `✅ Cosmético ${result.item.label} (ID ${result.item.id}) vendido.`,
                    `💰 Você recebeu ${economy.formatMoney(result.price)} (50% do preço original da loja).`,
                    `💳 Saldo: ${economy.formatMoney(result.balance)}`
                ].join("\n")
            });
        }
        if (!["personagem", "personagens"].includes(type)) {
            return message.reply({
                text: `❌ Tipo inválido. Use ${message.prefix}vender cosmetico <id> ou ${message.prefix}vender personagem <id>.`
            });
        }

        const centralAccounts = message.functions?.centralAccounts || global.centralAccounts;
        if (!centralAccounts || typeof centralAccounts.findByPlatform !== "function") {
            throw new Error("O sistema de Contas Centrais não está disponível.");
        }
        const central = centralAccounts.findByPlatform(message.platform, message.userId);
        if (!central) throw new Error("Não encontrei sua Conta Central. Tente novamente em instantes.");
        const rpgGroupStore = message.functions?.rpgGroupStore || global.rpgGroupStore;
        if (rpgGroupStore && !rpgGroupStore.isEnabled(message)) {
            return message.reply({
                text: "❌ O RPG está desativado neste grupo/servidor."
            });
        }
        const rpgAccounts = rpgGroupStore
            ? rpgGroupStore.forScope(rpgGroupStore.getGroupKey(message))
            : centralAccounts;
        const catalog = rpgCatalog.readCatalog();
        const result = await rpgPlayer.sellCharacter(rpgAccounts, central.id, rawId);
        const character = catalog.personagens.find(item =>
            item.id === result.character.characterId
        );
        return message.reply({
            text: [
                `✅ ${character?.nome || `Personagem ${result.character.characterId}`} (ID ${result.character.characterId}) vendido.`,
                "✨ Você recebeu 1 ponto de Ascensão.",
                `Pontos de Ascensão: ${result.profile.ascensao}.`,
                result.wasOnTeam ? "ℹ️ O personagem também foi removido da sua equipe." : null
            ].filter(Boolean).join("\n")
        });
    }
};

function normalize(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}
