const stickerPreferences = require("../../functions/stickerPreferences");

const DESCRIPTION = `🎨 Personalize o autor e a descrição das figurinhas que você criar no WhatsApp.

As configurações são individuais: só mudam as figurinhas que você criar. Se um campo não for personalizado, o SatBot continua usando o valor padrão do bot ou do grupo.

👤 1. Defina somente o autor:
{prefix}stickerconfig autor Meu nome

📝 2. Defina somente a descrição:
{prefix}stickerconfig descricao Minha descrição

✍️ 3. Defina autor e descrição de uma vez:
{prefix}stickerconfig Meu nome | Minha descrição

O caractere | separa os dois valores. Não inclua as palavras "autor" ou "descricao" antes do nome quando configurar os dois juntos.

🔎 4. Consulte sua configuração atual:
{prefix}stickerconfig

♻️ 5. Restaure os valores padrão:
{prefix}stickerconfig reset

Para restaurar só um campo, use:
{prefix}stickerconfig autor reset
{prefix}stickerconfig descricao reset

📌 A personalização de autor e descrição está disponível apenas para figurinhas criadas no WhatsApp.`;

function helpText(message) {
    return DESCRIPTION.replaceAll("{prefix}", message.prefix || "!");
}

function getArguments(message) {
    if (typeof message.getArgText === "function") {
        const fromParser = String(message.getArgText(0) || "").trim();
        if (fromParser) return fromParser;
    }
    const text = String(message.text || "").trim();
    const prefix = message.prefix || "!";
    const command = message.command || "stickerconfig";
    const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const escapedCommand = command.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return text.replace(new RegExp(`^${escapedPrefix}${escapedCommand}\\s*`, "i"), "").trim();
}

module.exports = {
    name: "stickerconfig",
    aliases: ["figconfig", "stickerperfil"],
    category: "sticker",
    description: DESCRIPTION,
    usage: "{prefix}stickerconfig [autor|descricao|reset] <texto> ou <autor> | <descrição> | help",
    examples: [
        "{prefix}stickerconfig help",
        "{prefix}stickerconfig autor Meu nome",
        "{prefix}stickerconfig descricao Minha descrição",
        "{prefix}stickerconfig Meu nome | Minha descrição"
    ],

    async execute(message) {
        if (message.platform !== "whatsapp") {
            return message.reply({ text: "❌ A personalização de autor e descrição está disponível apenas no WhatsApp." });
        }

        const argumentText = getArguments(message).trim();
        const actionMatch = argumentText.match(/^(\S+)(?:\s+([\s\S]*))?$/);
        const action = actionMatch?.[1] || "";
        const value = String(actionMatch?.[2] || "").trim();
        const userId = String(message.userId || "").trim();
        if (!userId) return message.reply({ text: "❌ Não foi possível identificar seu usuário do WhatsApp." });

        try {
            if (["help", "ajuda"].includes(action.toLowerCase()) && !value) {
                return message.reply({ text: helpText(message) });
            }
            if (!action) {
                const preferences = stickerPreferences.get(userId);
                return message.reply({
                    text: `🎨 *Sua configuração de figurinha*\n\n` +
                        `👤 Autor: ${preferences.authorName || "padrão do bot"}\n` +
                        `📝 Descrição: ${preferences.description || "padrão do bot/grupo"}\n\n` +
                        `Use \`${message.prefix || "!"}stickerconfig autor <nome>\` e ` +
                        `\`${message.prefix || "!"}stickerconfig descricao <texto>\` para personalizar.\n` +
                        `Ou configure ambos: \`${message.prefix || "!"}stickerconfig <autor> | <descrição>\`.\n` +
                        `Use \`${message.prefix || "!"}stickerconfig reset\` para restaurar os padrões.`
                });
            }

            const separatorIndex = argumentText.indexOf("|");
            if (separatorIndex >= 0) {
                const authorName = argumentText.slice(0, separatorIndex).trim();
                const description = argumentText.slice(separatorIndex + 1).trim();
                if (!authorName || !description) {
                    return message.reply({
                        text: `❌ Informe autor e descrição: \`${message.prefix || "!"}stickerconfig <autor> | <descrição>\`.`
                    });
                }
                const updated = stickerPreferences.setMany(userId, { authorName, description });
                return message.reply({
                    text: `✅ Autor e descrição pessoais atualizados.\n👤 ${updated.authorName}\n📝 ${updated.description}`
                });
            }

            if (["reset", "limpar", "padrao", "padrão"].includes(action.toLowerCase())) {
                if (value) return message.reply({ text: `Uso: ${message.prefix || "!"}stickerconfig reset.` });
                const removed = stickerPreferences.reset(userId);
                return message.reply({
                    text: removed
                        ? "✅ Suas preferências pessoais de figurinha foram removidas."
                        : "ℹ️ Você ainda não tinha preferências pessoais salvas."
                });
            }

            const field = ["autor", "author"].includes(action.toLowerCase())
                ? "authorName"
                : ["descricao", "descrição", "description", "desc"].includes(action.toLowerCase())
                    ? "description"
                    : null;
            if (!field) {
                return message.reply({ text: `❌ Uso: ${message.prefix || "!"}stickerconfig [autor|descricao|reset] <texto>.` });
            }
            if (["reset", "limpar", "padrao", "padrão"].includes(value.toLowerCase())) {
                const removed = stickerPreferences.reset(userId, field);
                return message.reply({
                    text: removed
                        ? `✅ ${field === "authorName" ? "Autor" : "Descrição"} pessoal removido(a); o padrão será usado.`
                        : "ℹ️ Essa preferência não estava configurada."
                });
            }
            if (!value) {
                return message.reply({
                    text: `❌ Informe o ${field === "authorName" ? "autor" : "texto da descrição"}, ou use \`${message.prefix || "!"}stickerconfig ${action} reset\`.`
                });
            }

            const updated = stickerPreferences.set(userId, field, value);
            return message.reply({
                text: `✅ ${field === "authorName" ? "Autor" : "Descrição"} pessoal atualizado(a):\n${updated[field]}`
            });
        } catch (error) {
            console.error("[STICKER_CONFIG] Falha ao salvar preferência pessoal:", error);
            return message.reply({ text: `❌ ${error.message || "Não foi possível salvar sua preferência de figurinha."}` });
        }
    }
};
