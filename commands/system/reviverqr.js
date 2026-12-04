const owners = require("../../functions/owners");
const authFlow = require("../../functions/authFlow");

const DESCRIPTION = `🔐 Gerencia a sessão Zapo do WhatsApp e permite solicitar um novo QR Code.

🔐 Disponível apenas para superusuários (SU) / donos do bot.

📌 Modos de uso:
• {prefix}reviverqr
  Exibe o estado da sessão sem alterar credenciais.

• {prefix}reviverqr qr
  Inicia um novo pareamento por QR Code.

• {prefix}reviverqr reset (ou {prefix}reviverqr tudo)
  Inicia um novo pareamento sem apagar a sessão antiga do Baileys.`;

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

        if (mode === "reset" || mode === "tudo" || mode === "full") {
            authFlow.requestWhatsAppLogin("qr", null, message);
            await message.reply({
                text: "🔐 *Novo pareamento solicitado.*\n\n" +
                      "As credenciais antigas foram preservadas; reiniciando para gerar o QR Code..."
            });
            setTimeout(() => process.exit(0), 1000);
            return;
        }

        if (mode === "qr" || mode === "reviver") {
            authFlow.requestWhatsAppLogin("qr", null, message);
            await message.reply({
                text: "📱 *Novo pareamento por QR solicitado.*\n\n" +
                      "Reiniciando para exibir o QR Code aqui..."
            });
            setTimeout(() => process.exit(0), 1000);
            return;
        }

        const paired = authFlow.isPlatformLoggedIn("whatsapp");

        return message.reply({
            text: `🔐 *Sessão Zapo do WhatsApp:* ${paired ? "pareada" : "não pareada"}.\n\n` +
                  "Os arquivos antigos do Baileys são mantidos, mas não são usados pela conexão Zapo.\n\n" +
                  `Para iniciar outro pareamento, use \`${message.prefix || "!"}reviverqr qr\`.`
        });
    }
};
