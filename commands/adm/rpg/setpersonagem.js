const admin = require("../../../functions/rpgAdmin");

const CLEAR_KEYWORDS = new Set(["nenhum", "limpar", "clear"]);

const DESCRIPTION = `🔧 Define exatamente a lista de personagens RPG de um usuário neste grupo ou servidor.

🔐 Disponível para administradores do chat e superusuários.
📝 Uso:
{prefix}setpersonagem @usuario <id> [id2 id3...]
{prefix}setpersonagem @usuario limpar

Você também pode responder à mensagem do usuário informando apenas os IDs (ou "limpar").
Personagens que o usuário já possuía e continuam na lista mantêm nível e golpes. Personagens fora da lista são removidos.`;

module.exports = {
    name: "setpersonagem",
    aliases: ["set_personagem", "definirpersonagem"],
    category: "adm/rpg",
    description: DESCRIPTION,
    usage: "{prefix}setpersonagem @usuario <id> [id2 id3...] | limpar",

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

        const args = Array.isArray(message.args) ? message.args : [];
        let rawTarget = null;
        let ids = [];
        let invalid = [];
        let isClear = false;

        if (message.quoted?.userId && args.length === 1 && CLEAR_KEYWORDS.has(String(args[0]).toLowerCase())) {
            isClear = true;
        } else if (args.length === 2 && CLEAR_KEYWORDS.has(String(args[1]).toLowerCase())) {
            rawTarget = args[0];
            isClear = true;
        } else {
            const parsed = admin.parseTargetAndIds(message);
            rawTarget = parsed.rawTarget;
            ids = parsed.ids;
            invalid = parsed.invalid;
        }

        if (!isClear && (invalid.length > 0 || ids.length === 0)) {
            return message.reply({
                text: `❌ Uso: ${message.prefix}${message.command} @usuario <id> [id2 id3...] ou ${message.prefix}${message.command} @usuario limpar.`
            });
        }

        const target = await admin.resolveTarget(message, context.centralAccounts, rawTarget);
        if (!target) {
            return message.reply({
                text: "❌ Não encontrei a Conta Central desse usuário. Marque-o, responda a uma mensagem dele ou confirme o ID."
            });
        }

        const catalog = admin.getCatalog();
        const missingIds = ids.filter(id => !catalog.personagens.some(entry => entry.id === id));
        if (missingIds.length > 0) {
            return message.reply({
                text: `❌ Personagem(ns) não encontrado(s) no catálogo: ${missingIds.join(", ")}.`
            });
        }

        let previousCount = 0;
        const kept = [];
        const added = [];
        const removed = [];

        const updatedProfile = await context.profileStore.updateRpgProfile(target.central.id, profile => {
            previousCount = profile.characters.length;
            const existingById = new Map(profile.characters.map(entry => [entry.characterId, entry]));
            const targetSet = new Set(ids);

            for (const existing of profile.characters) {
                if (!targetSet.has(existing.characterId)) {
                    removed.push(admin.formatCharacterLabel(catalog, existing.characterId));
                }
            }

            const nextCharacters = [];
            for (const id of ids) {
                const existing = existingById.get(id);
                if (existing) {
                    nextCharacters.push(existing);
                    kept.push(`${admin.formatCharacterLabel(catalog, id)} Nv.${existing.level}`);
                } else {
                    const definition = catalog.personagens.find(entry => entry.id === id);
                    nextCharacters.push(admin.buildCharacterSave(definition, catalog));
                    added.push(admin.formatCharacterLabel(catalog, id));
                }
            }

            profile.characters = nextCharacters;
            profile.teamCharacterIds = profile.teamCharacterIds.filter(teamId => targetSet.has(teamId));
            if (nextCharacters.length === 0) {
                profile.initialCharacterId = null;
            }
            return profile;
        });

        const lines = [
            `✅ Lista de personagens definida para ${target.label} (${previousCount} → ${updatedProfile.characters.length}):`
        ];
        if (added.length > 0) lines.push(`➕ Adicionados: ${added.join(", ")}`);
        if (kept.length > 0) lines.push(`♻️ Mantidos: ${kept.join(", ")}`);
        if (removed.length > 0) lines.push(`➖ Removidos: ${removed.join(", ")}`);
        if (updatedProfile.characters.length === 0) lines.push("📭 O perfil agora está sem personagens.");
        return message.reply({ text: lines.join("\n") });
    }
};
