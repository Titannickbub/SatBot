const autorepoHelper = require("../functions/autorepoHelper");
const { sendSpeech } = require("../functions/voiceMessage");
const { findMatchingResponse } = autorepoHelper;

module.exports = {
    name: "autoresposta",
    priority: 45, // Executa em paralelo/após filtros de segurança e autoia
    runOn: "all",
    deferForWhatsAppTurnInput: true,

    async execute(message) {
        // Ignora no PV
        if (message.isPrivate) return true;

        // Ignora em comunidades
        if (message.isCommunity) return true;

        // Ignora mensagens do próprio bot
        if (message.fromMe || message.sender?.isBot) return true;

        const text = typeof message.text === "string" ? message.text.trim() : "";

        // Ignora comandos
        const prefix = message.prefix || "!";
        if (message.isCommand || (text && text.startsWith(prefix))) return true;

        try {
            autorepoHelper.learnFromReply(message);
            const matched = findMatchingResponse(message, text);
            if (!matched) return true;

            if (matched.action === "react") {
                if (typeof message.react === "function") {
                    await message.react(matched.content);
                }
                return true; // Reações não precisam interromper outros fluxos
            }

            if (matched.action === "reply") {
                if (typeof message.reply === "function") {
                    if (autorepoHelper.loadGroup(message)?.audioEnabled === true) {
                        try {
                            await sendSpeech(message, matched.content);
                        } catch (error) {
                            console.error("[AUTOREPOSTA] Falha ao gerar resposta em áudio; enviando texto:", error);
                            await message.reply({ text: matched.content });
                        }
                    } else {
                        await message.reply({ text: matched.content });
                    }
                }
                if (matched.reaction && typeof message.react === "function") {
                    await message.react(matched.reaction);
                }
                return false; // Interrompe a propagação da mensagem após responder
            }

            return true;
        } catch (err) {
            console.error("❌[AUTOREPOSTA] Erro ao processar resposta automática:", err);
            return true;
        }
    }
};
