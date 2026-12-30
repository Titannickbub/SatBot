const admin = require("../../../functions/rpgAdmin");

const DESCRIPTION = `✨ Adiciona pontos de Ascensão ao perfil RPG de um usuário neste grupo ou servidor.

🔐 Disponível para administradores do chat e superusuários.
📝 Uso:
{prefix}darascensao @usuario <quantidade>
{prefix}darascensao <quantidade> @usuario

Você também pode responder à mensagem do usuário informando apenas a quantidade.`;

module.exports = {
    name: "darascensao",
    aliases: ["dar_ascensao", "addascensao"],
    category: "adm/rpg",
    description: DESCRIPTION,
    usage: "{prefix}darascensao @usuario <quantidade>",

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
        let overflow = false;
        const updatedProfile = await context.profileStore.updateRpgProfile(target.central.id, profile => {
            previous = profile.ascensao;
            if (!Number.isSafeInteger(previous + amount)) {
                overflow = true;
                return profile;
            }
            profile.ascensao = previous + amount;
            return profile;
        });

        if (overflow) {
            return message.reply({ text: "❌ Essa quantidade ultrapassa o limite permitido de pontos de Ascensão." });
        }
        return message.reply({
            text: `✅ Ascensão adicionada para ${target.label} (+${amount}).\nAscensão anterior: ${previous}\nAscensão atual: ${updatedProfile.ascensao}`
        });
    }
};
