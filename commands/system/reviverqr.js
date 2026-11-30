const owners = require("../../functions/owners");
const authFlow = require("../../functions/authFlow");
const path = require("path");

const DESCRIPTION = `🧹 Gerencia a limpeza de lixo da sessão do WhatsApp e permite reviver ou forçar um novo QR Code.

🔐 Disponível apenas para superusuários (SU) / donos do bot.

📌 Modos de uso:
• {prefix}reviverqr
  Limpa arquivos temporários, órfãos e lixo de sessões antigas mantendo as credenciais intactas.

• {prefix}reviverqr qr
  Limpa os resíduos da sessão e solicita um novo QR Code de login imediatamente.

• {prefix}reviverqr reset (ou {prefix}reviverqr tudo)
  Limpeza profunda / Reset completo: remove toda a pasta da sessão e inicia a geração de um novo QR Code do zero.`;

module.exports = {
    name: "reviverqr",
    aliases: ["reviveqr", "limparsessao", "limparlixo", "limparsessaowpp"],
    category: "system",
    description: DESCRIPTION,
    usage: "{prefix}reviverqr [qr|reset|tudo]",
    examples: [
        "{prefix}reviverqr",
        "{prefix}reviverqr qr",
        "{prefix}reviverqr reset",
        "{prefix}reviverqr tudo"
    ],

    async execute(message) {
        if (!owners.isOwner(message)) {
            return message.reply({ text: "❌ Apenas Super Usuários podem executar este comando." });
        }

        const args = (message.args || []).map(a => String(a).toLowerCase().trim());
        const mode = args[0] || "";

        const authFolder = path.join(__dirname, "..", "..", "settings", "whatsapp-auth");
        const resolvedAuth = authFlow.ensureWhatsAppAuthFolder(authFolder);
        const effectiveAuthFolder = resolvedAuth.authFolder;

        if (mode === "reset" || mode === "tudo" || mode === "full") {
            const result = authFlow.cleanupWhatsAppAuthFolder(effectiveAuthFolder, { all: true });
            authFlow.requestWhatsAppLogin("qr", null, message);
            await message.reply({
                text: `🗑️ *Reset completo da sessão do WhatsApp realizado!*\n\n` +
                      `• Arquivos removidos: *${result.deletedCount}*\n` +
                      `• Solicitado novo QR Code. Reiniciando para gerar o QR code...`
            });
            setTimeout(() => process.exit(0), 1000);
            return;
        }

        if (mode === "qr" || mode === "reviver") {
            const result = authFlow.cleanupWhatsAppAuthFolder(effectiveAuthFolder, { onQR: true });
            authFlow.requestWhatsAppLogin("qr", null, message);
            await message.reply({
                text: `✨ *Lixo da sessão limpo e QR Code solicitado!*\n\n` +
                      `• Arquivos de resíduos/órfãos removidos: *${result.deletedCount}*\n` +
                      `• Total restante na pasta: *${result.totalRemaining}*\n` +
                      `• Reiniciando WhatsApp para exibir o novo QR Code aqui...`
            });
            setTimeout(() => process.exit(0), 1000);
            return;
        }

        // Modo padrão: limpeza de lixo sem resetar nem reiniciar
        const result = authFlow.cleanupWhatsAppAuthFolder(effectiveAuthFolder, { keepRecentPreKeys: 50 });
        const authStateInfo = authFlow.inspectWhatsAppAuthState(effectiveAuthFolder);

        return message.reply({
            text: `🧹 *Limpeza de lixo da sessão do WhatsApp concluída!*\n\n` +
                  `• Arquivos de lixo/pre-keys antigas removidos: *${result.deletedCount}*\n` +
                  `• Arquivos restantes na sessão: *${result.totalRemaining}*\n` +
                  `• Estado da sessão: *${authStateInfo.likelyValid ? "Válida / Conectada" : authStateInfo.hasAnyData ? "Incompleta / Pendente" : "Vazia"}*\n\n` +
                  `💡 *Dica:* Se a sessão estiver presa ou o WhatsApp não conectar, use:\n` +
                  `\`${message.prefix || "!"}reviverqr qr\` para forçar um novo QR Code.`
        });
    }
};
