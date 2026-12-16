const { isOwner } = require("../../functions/owners");
const { runUpdater } = require("../../functions/autoUpdate");
const restartNotice = require("../../functions/restartNotice");

const DESCRIPTION = `🔄 Atualiza manualmente os arquivos do bot e reinicia o processo.

🔐 Disponível apenas para superusuários.

Atualização estável:
{prefix}atualizar

Atualização beta (instável):
{prefix}atualizar beta

A pasta settings é preservada. Arquivos locais do projeto são substituídos pela versão do GitHub.`;

function getUpdateChannel(args) {
    const option = String(args?.[0] || "").trim().toLowerCase();
    if (!option) return "main";
    if (option === "beta") return "beta";
    return null;
}

module.exports = {
    name: "atualizar",
    category: "system/update",
    description: DESCRIPTION,
    usage: "{prefix}atualizar [beta]",
    examples: [
        "{prefix}atualizar",
        "{prefix}atualizar beta"
    ],

    async execute(message) {
        if (!isOwner(message)) {
            return message.reply({ text: "❌ Apenas superusuários podem atualizar o bot." });
        }

        const channel = getUpdateChannel(message.args);
        if (!channel) {
            return message.reply({ text: `❌ Use *${message.prefix || "!"}atualizar* ou *${message.prefix || "!"}atualizar beta*.` });
        }
        if (global.__manualUpdateInProgress) {
            return message.reply({ text: "⏳ Uma atualização já está em andamento." });
        }

        const label = channel === "beta" ? "beta (instável)" : "estável";
        await message.reply({
            text: `🔄 Iniciando atualização ${label}. A pasta settings será preservada; o bot reiniciará ao concluir.`
        });

        global.__manualUpdateInProgress = true;
        let noticeToken;
        try {
            noticeToken = restartNotice.createToken(message, "update");
        } catch (error) {
            global.__manualUpdateInProgress = false;
            return message.reply({ text: `❌ Não foi possível preparar o retorno após a atualização: ${error.message}` });
        }
        try {
            runUpdater(channel);
        } catch (error) {
            restartNotice.clearPending(noticeToken);
            console.error(`[UPDATE] Falha ao atualizar pela branch ${channel}:`, error);
            try {
                await message.reply({ text: `❌ Falha ao atualizar: ${error.message}` });
            } catch (replyError) {
                console.error("[UPDATE] Não foi possível informar a falha no chat:", replyError);
            }
            process.exit(1);
            return;
        }

        try {
            await message.reply({ text: "✅ Atualização concluída. Reiniciando o bot..." });
        } catch (error) {
            console.error("[UPDATE] Não foi possível confirmar a conclusão no chat:", error);
        }
        process.exit(0);
    }
};

module.exports._internals = { getUpdateChannel };
