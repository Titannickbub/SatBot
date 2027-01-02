const { isOwner } = require("../../../functions/owners");

const DESCRIPTION = `🤖 Configura quando a IA responde automaticamente neste grupo ou servidor.

🔐 Apenas administradores do chat e superusuários podem alterar a configuração.

⚙️ Modos disponíveis:
off — desativa as respostas automáticas.
mention — responde quando mencionarem o bot, responderem a uma mensagem dele ou citarem seu nome.
all — responde a todas as mensagens que não sejam comandos.

🔊 Respostas em áudio:
{prefix}autoia audio on
{prefix}autoia audio off

📌 Uso:
{prefix}autoia <off|mention|all|audio>

💡 Exemplos:
{prefix}autoia off
{prefix}autoia mention
{prefix}autoia all
{prefix}autoia audio on
{prefix}autoia status
{prefix}autoia help`;

function helpText(message) {
    return DESCRIPTION.replaceAll("{prefix}", message.prefix || "!");
}

module.exports = {
    name: "autoia",
    aliases: ["setautoia", "iaauto", "iaautomatica"],
    category: "adm/configurações",
    description: DESCRIPTION,
    usage: "{prefix}autoia help",
    examples: [
        "{prefix}autoia status",
        "{prefix}autoia off",
        "{prefix}autoia mention",
        "{prefix}autoia all",
        "{prefix}autoia audio on",
        "{prefix}autoia help"
    ],

    async execute(message) {
        if (message.isPrivate) {
            return await message.reply({
                text: `❌ O Auto-IA é configurável apenas em grupos.\n\nNo PV (chat privado), você pode usar o comando \`${message.prefix}ia <sua pergunta>\` diretamente.`
            });
        }

        const isAuthorized =
            message.sender?.isAdmin ||
            message.sender?.isOwner ||
            message.sender?.canManageMessages ||
            (message.functions?.owners && message.functions.owners.isOwner(message)) ||
            isOwner(message);

        const autoiaHelper = message.functions.autoiaHelper || require("../../../functions/autoiaHelper");
        const configFn = message.functions.config || require("../../../functions/config");
        const botName = configFn.getBotName ? configFn.getBotName() : "Sat Bot";
        const currentMode = autoiaHelper.getAutoIAMode(message);

        const args = message.args || [];
        if (["help", "ajuda"].includes(String(args[0] || "").toLowerCase())) {
            return message.reply({ text: helpText(message) });
        }
        if (String(args[0] || "").toLowerCase() === "audio") {
            const audioMode = String(args[1] || "status").toLowerCase();
            if (["status", "estado"].includes(audioMode)) {
                const enabled = autoiaHelper.getAutoIAAudioEnabled(message);
                return message.reply({
                    text: `🔊 Respostas automáticas do Auto-IA em áudio: *${enabled ? "ATIVADAS" : "DESATIVADAS"}*.\n` +
                        `Use \`${message.prefix}autoia audio on\` ou \`${message.prefix}autoia audio off\`.`
                });
            }
            if (!isAuthorized) {
                return message.reply({
                    text: "❌ Apenas Administradores do grupo ou Super Usuários podem configurar o áudio do Auto-IA."
                });
            }

            const enabled = ["on", "ativar", "enable", "true"].includes(audioMode);
            const disabled = ["off", "desativar", "disable", "false"].includes(audioMode);
            if (!enabled && !disabled) {
                return message.reply({
                    text: `❌ Use \`${message.prefix}autoia audio on\` ou \`${message.prefix}autoia audio off\`.`
                });
            }
            try {
                autoiaHelper.setAutoIAAudioEnabled(message, enabled);
                return message.reply({
                    text: `✅ Respostas do Auto-IA em áudio ${enabled ? "ativadas" : "desativadas"} neste grupo.`
                });
            } catch (error) {
                console.error("[AUTO-IA] Falha ao salvar configuração de áudio:", error);
                return message.reply({
                    text: "❌ Não foi possível salvar a configuração de áudio do Auto-IA."
                });
            }
        }
        if (!args.length || args[0].toLowerCase() === "status") {
            const modeLabels = {
                off: "❌ Desativado (OFF)",
                all: "💬 Ativo para TODAS as mensagens (ALL)",
                mention: `🏷️ Ativo por MENÇÃO, MARCAÇÃO ou RESPOSTA (${botName})`
            };

            let text = `🤖 *Status do Auto-IA no Grupo*\n\n`;
            text += `• Modo Atual: *${modeLabels[currentMode] || currentMode}*\n\n`;
            text += `• Respostas em áudio: *${autoiaHelper.getAutoIAAudioEnabled(message) ? "ATIVADAS" : "DESATIVADAS"}*\n\n`;
            text += `⚙️ *Opções de Configuração:*\n`;
            text += `• \`${message.prefix}autoia off\` — Desativa a IA automática.\n`;
            text += `• \`${message.prefix}autoia mention\` — Responde apenas quando marcarem, responderem ou citarem "*${botName}*".\n`;
            text += `• \`${message.prefix}autoia all\` — Responde a TODAS as mensagens no grupo.\n\n`;
            text += `• \`${message.prefix}autoia audio on|off\` — Define se as respostas automáticas saem em áudio.\n\n`;
            text += `❔ Ajuda: \`${message.prefix}autoia help\`\n\n`;
            text += `⚠️ *Nota:* Apenas Administradores do grupo ou Super Usuários podem alterar esta opção.`;

            return await message.reply({ text });
        }

        if (!isAuthorized) {
            return await message.reply({
                text: "❌ Apenas Administradores do grupo ou Super Usuários podem alterar a configuração do Auto-IA."
            });
        }

        const inputMode = args[0].toLowerCase();
        try {
            const newMode = autoiaHelper.setAutoIAMode(message, inputMode);

            if (newMode === "off") {
                return await message.reply({
                    text: "✅ *Auto-IA Desativado!* O bot deixará de responder mensagens automaticamente neste grupo."
                });
            }

            if (newMode === "all") {
                return await message.reply({
                    text: "✅ *Auto-IA Ativado (Todas as mensagens)!*\n\nO bot agora responderá a todas as mensagens enviadas no grupo que não sejam comandos."
                });
            }

            if (newMode === "mention") {
                return await message.reply({
                    text: `✅ *Auto-IA Ativado (Por Menção)!*\n\nO bot responderá automaticamente quando:\n1️⃣ Marcarem o bot (@bot).\n2️⃣ Responderem a uma mensagem do bot.\n3️⃣ Citarem o nome "*${botName}*" no texto.`
                });
            }
        } catch (err) {
            return await message.reply({
                text: `❌ Opção inválida.\n\nUso: \`${message.prefix}autoia <off | mention | all>\``
            });
        }
    }
};
