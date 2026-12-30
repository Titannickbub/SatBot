const admin = require("../../../functions/rpgAdmin");

const DESCRIPTION = `➖ Remove pontos de Ascensão do perfil RPG de um usuário neste grupo ou servidor.

🔐 Disponível para administradores do chat e superusuários.
📝 Uso:
{prefix}tirarascensao @usuario <quantidade>
{prefix}tirarascensao <quantidade> @usuario

Você também pode responder à mensagem do usuário informando apenas a quantidade.`;

module.exports = {
    name: "tirarascensao",
    aliases: ["tirar_ascensao", "remascensao", "removerascensao"],
    category: "adm/rpg",
    description: DESCRIPTION,
    usage: "{prefix}tirarascensao @usuario <quantidade>",

    async execute(message) {
        let context;
        try {
            context = admin.getContext(message);
        } catch (error) {
            return message.reply({ text: `❌ ${error.message}` });
        }
        if (!admin.isAdmin(message)) {
            return message.reply({ text: "❌ Apenas administradores podem alterar pontos de Ascensão." });
        }

        const { rawTarget, amount } = admin.parseTargetAndAmount(message);
        if (amount === null || amount < 1) {
            return message.reply({
                text: `❌ Uso: ${message.prefix}${message.command} @usuario <quantidade> (ou responda à mensagem informando a quantidade).`
            });
        }

        const target = await admin.resolveTarget(message, context.centralAccounts, rawTarget);
        if (!target) {
            return message.reply({
                text: "❌ Não encontrei a Conta Central desse usuário. Marque-o, responda a uma mensagem dele ou confirme o ID."
            });
        }

        let previous = 0;
        let insufficient = false;
        const updatedProfile = await context.profileStore.updateRpgProfile(target.central.id, profile => {
            previous = profile.ascensao;
            if (previous < amount) {
                insufficient = true;
                return profile;
            }
            profile.ascensao = previous - amount;
            return profile;
        });

        if (insufficient) {
            return message.reply({
                text: `❌ ${target.label} só possui ${previous} ponto(s) de Ascensão. Use ${message.prefix}setascensao @usuario 0 para zerar.`
            });
        }
        return message.reply({
            text: `✅ Ascensão removida de ${target.label} (-${amount}).\nAscensão anterior: ${previous}\nAscensão atual: ${updatedProfile.ascensao}`
        });
    }
};
