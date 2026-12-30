const admin = require("../../../functions/rpgAdmin");

const DESCRIPTION = `🔧 Define exatamente a quantidade de pontos de Ascensão de um usuário neste grupo ou servidor.

🔐 Disponível para administradores do chat e superusuários.
📝 Uso:
{prefix}setascensao @usuario <quantidade>
{prefix}setascensao <quantidade> @usuario

Você também pode responder à mensagem do usuário informando apenas a quantidade.`;

module.exports = {
    name: "setascensao",
    aliases: ["set_ascensao", "definirascensao"],
    category: "adm/rpg",
    description: DESCRIPTION,
    usage: "{prefix}setascensao @usuario <quantidade>",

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
        if (amount === null) {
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
        const updatedProfile = await context.profileStore.updateRpgProfile(target.central.id, profile => {
            previous = profile.ascensao;
            profile.ascensao = amount;
            return profile;
        });

        return message.reply({
            text: `✅ Ascensão definida para ${target.label}.\nAscensão anterior: ${previous}\nAscensão atual: ${updatedProfile.ascensao}`
        });
    }
};
