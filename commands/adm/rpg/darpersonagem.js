const admin = require("../../../functions/rpgAdmin");

const DESCRIPTION = `🎁 Adiciona um ou mais personagens RPG ao perfil de um usuário neste grupo ou servidor.

🔐 Disponível para administradores do chat e superusuários.
📝 Uso:
{prefix}darpersonagem @usuario <id> [id2 id3...]
{prefix}darpersonagem @usuario 0 1 4

Você também pode responder à mensagem do usuário informando apenas os IDs.
Personagens que o usuário já possui são mantidos sem duplicar.`;

module.exports = {
    name: "darpersonagem",
    aliases: ["dar_personagem", "addpersonagem"],
    category: "adm/rpg",
    description: DESCRIPTION,
    usage: "{prefix}darpersonagem @usuario <id> [id2 id3...]",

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
        const missingIds = parsed.ids.filter(id => !catalog.personagens.some(entry => entry.id === id));
        if (missingIds.length > 0) {
            return message.reply({
                text: `❌ Personagem(ns) não encontrado(s) no catálogo: ${missingIds.join(", ")}.`
            });
        }

        const added = [];
        const alreadyOwned = [];
        let totalCharacters = 0;

        const updatedProfile = await context.profileStore.updateRpgProfile(target.central.id, profile => {
            for (const id of parsed.ids) {
                const definition = catalog.personagens.find(entry => entry.id === id);
                if (profile.characters.some(entry => entry.characterId === id)) {
                    alreadyOwned.push(admin.formatCharacterLabel(catalog, id));
                    continue;
                }
                profile.characters.push(admin.buildCharacterSave(definition, catalog));
                added.push(admin.formatCharacterLabel(catalog, id));
            }
            totalCharacters = profile.characters.length;
            return profile;
        });

        const lines = [`✅ Personagens atualizados para ${target.label}:`];
        if (added.length > 0) lines.push(`➕ Adicionados: ${added.join(", ")}`);
        if (alreadyOwned.length > 0) lines.push(`ℹ️ Já possuía: ${alreadyOwned.join(", ")}`);
        lines.push(`📚 Total no perfil: ${updatedProfile.characters.length || totalCharacters}`);
        return message.reply({ text: lines.join("\n") });
    }
};
