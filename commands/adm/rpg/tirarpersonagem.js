const admin = require("../../../functions/rpgAdmin");

const DESCRIPTION = `➖ Remove um ou mais personagens RPG do perfil de um usuário neste grupo ou servidor.

🔐 Disponível para administradores do chat e superusuários.
📝 Uso:
{prefix}tirarpersonagem @usuario <id> [id2 id3...]
{prefix}tirarpersonagem @usuario 0 1

Você também pode responder à mensagem do usuário informando apenas os IDs.
Se algum personagem removido estiver na equipe, ele também será retirado dela. Não concede pontos de Ascensão.`;

module.exports = {
    name: "tirarpersonagem",
    aliases: ["tirar_personagem", "rempersonagem", "removerpersonagem"],
    category: "adm/rpg",
    description: DESCRIPTION,
    usage: "{prefix}tirarpersonagem @usuario <id> [id2 id3...]",

    async execute(message) {
        let context;
        try {
            context = admin.getContext(message);
        } catch (error) {
            return message.reply({ text: `❌ ${error.message}` });
        }
        if (!admin.isAdmin(message)) {
            return message.reply({ text: "❌ Apenas administradores podem alterar personagens RPG." });
        }

        const parsed = admin.parseTargetAndIds(message);
        if (parsed.invalid.length > 0 || parsed.ids.length === 0) {
            return message.reply({
                text: `❌ Uso: ${message.prefix}${message.command} @usuario <id> [id2 id3...] (ou responda à mensagem informando apenas os IDs).`
            });
        }

        const target = await admin.resolveTarget(message, context.centralAccounts, parsed.rawTarget);
        if (!target) {
            return message.reply({
                text: "❌ Não encontrei a Conta Central desse usuário. Marque-o, responda a uma mensagem dele ou confirme o ID."
            });
        }

        const catalog = admin.getCatalog();
        const removed = [];
        const notOwned = [];
        const removedFromTeam = [];

        const updatedProfile = await context.profileStore.updateRpgProfile(target.central.id, profile => {
            for (const id of parsed.ids) {
                const index = profile.characters.findIndex(entry => entry.characterId === id);
                if (index < 0) {
                    notOwned.push(admin.formatCharacterLabel(catalog, id));
                    continue;
                }
                profile.characters.splice(index, 1);
                removed.push(admin.formatCharacterLabel(catalog, id));
                if (profile.teamCharacterIds.includes(id)) {
                    profile.teamCharacterIds = profile.teamCharacterIds.filter(teamId => teamId !== id);
                    removedFromTeam.push(admin.formatCharacterLabel(catalog, id));
                }
            }
            if (profile.characters.length === 0) {
                profile.initialCharacterId = null;
            }
            return profile;
        });

        const lines = [`✅ Personagens atualizados para ${target.label}:`];
        if (removed.length > 0) lines.push(`➖ Removidos: ${removed.join(", ")}`);
        if (removedFromTeam.length > 0) lines.push(`👥 Retirados da equipe: ${removedFromTeam.join(", ")}`);
        if (notOwned.length > 0) lines.push(`ℹ️ Não possuía: ${notOwned.join(", ")}`);
        lines.push(`📚 Total restante: ${updatedProfile.characters.length}`);
        return message.reply({ text: lines.join("\n") });
    }
};
