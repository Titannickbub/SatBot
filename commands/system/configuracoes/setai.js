const DESCRIPTION = `🔑 Configura chaves de API para os provedores de IA (Gemini, Groq, OpenRouter).

As respostas tentam primeiro a API Bronxys configurada com {prefix}setkey. Se ela estiver indisponível, o bot usa as chaves abaixo como alternativas.

🔐 Disponível apenas para superusuários / donos do bot.

📝 1. Configure a chave principal (posição 1):
{prefix}setai <gemini|groq|openrouter> <sua_chave>
{prefix}setai gemini AIzaSy...

🔢 2. Configure uma chave em um slot específico (1, 2 ou 3):
{prefix}setai <gemini|groq|openrouter> <1|2|3> <sua_chave>
{prefix}setai gemini 2 AIzaSy_SegundaChave...
{prefix}setai gemini 3 AIzaSy_TerceiraChave...

O bot suporta até 3 chaves por provedor. Se uma chave atingir o limite (Rate Limit 429), o bot alterna automaticamente para a próxima chave.

📦 3. Configure múltiplas chaves de uma vez:
{prefix}setai <gemini|groq|openrouter> <chave1>, <chave2>, <chave3>
{prefix}setai gemini AIzaSy_1, AIzaSy_2, AIzaSy_3

🗑️ 4. Remova todas as chaves de um provedor:
{prefix}setai <gemini|groq|openrouter> clear
{prefix}setai gemini clear

📋 5. Consulte o status das chaves:
{prefix}setai

Exibe quais chaves estão configuradas (parcialmente mascaradas) para cada provedor.

🎭 6. Escolha a personalidade da IA:
{prefix}setai persona satbot
{prefix}setai persona emilia
{prefix}setai persona satella
{prefix}setai persona ram
{prefix}setai persona custom <prompt>
{prefix}setai persona status

O modo personalizado aceita até 4.000 caracteres. O comando sem um novo prompt reativa o último prompt personalizado salvo.`;

module.exports = {
    name: "setai",
    aliases: ["setkeyai", "aikey"],
    category: "system/configurações",
    description: DESCRIPTION,
    usage: "{prefix}setai help",
    examples: [
        "{prefix}setai gemini AIzaSy...",
        "{prefix}setai gemini 2 AIzaSy_SegundaChave...",
        "{prefix}setai gemini AIzaSy_1, AIzaSy_2, AIzaSy_3",
        "{prefix}setai gemini clear",
        "{prefix}setai persona emilia",
        "{prefix}setai persona custom Você é gentil, direta e curiosa."
    ],

    async execute(message) {
        const owners = message.functions.owners;
        if (owners && !owners.isOwner(message)) {
            return await message.reply({
                text: "❌ Apenas Super Usuários podem configurar chaves de API."
            });
        }

        const args = Array.isArray(message.args) ? message.args : [];
        const first = (args[0] || "").toLowerCase();
        const aiHelper = message.functions.aiHelper || require("../../../functions/aiHelper");

        if (!args.length || first === "help" || first === "ajuda") {
            return message.reply({ text: _help(message) });
        }

        if (first === "persona" || first === "personalidade") {
            const mode = (args[1] || "status").toLowerCase();
            if (mode === "status" || mode === "estado") {
                const config = aiHelper.getConfig();
                const label = aiHelper.PERSONALITY_LABELS[config.personality] || aiHelper.PERSONALITY_LABELS.satbot;
                return await message.reply({
                    text: `🎭 Personalidade atual da IA: *${label}*` +
                        (config.personality === "custom"
                            ? `\nPrompt personalizado salvo: ${String(config.customPrompt || "").length} caracteres.`
                            : "")
                });
            }

            const customPrompt = mode === "custom"
                ? (message.getArgText ? message.getArgText(2).trim() : args.slice(2).join(" ").trim())
                : undefined;
            try {
                const config = aiHelper.setPersonality(mode, customPrompt);
                const label = aiHelper.PERSONALITY_LABELS[config.personality];
                return await message.reply({
                    text: `✅ Personalidade da IA alterada para *${label}*.` +
                        (mode === "custom" && customPrompt
                            ? ` Prompt personalizado salvo (${customPrompt.length} caracteres).`
                            : "")
                });
            } catch (error) {
                return await message.reply({ text: `❌ ${error.message}` });
            }
        }

        if (args.length < 2) {
            return message.reply({
                text: `❌ Uso incorreto. Use \`${message.prefix}setai <gemini|groq|openrouter> [1|2|3] <sua_chave>\` ` +
                    `ou \`${message.prefix}setai persona <satbot|emilia|satella|ram|custom>\`.`
            });
        }

        const provider = args[0].toLowerCase();
        let slot = 1;
        let key = "";

        if (["1", "2", "3"].includes(args[1])) {
            slot = parseInt(args[1], 10);
            key = args.slice(2).join(" ").trim();
        } else {
            key = args.slice(1).join(" ").trim();
        }

        if (!key) {
            return message.reply({ text: `❌ Forneça a chave de API ou 'clear' para remover.` });
        }

        try {
            const config = aiHelper.setKey(provider, key, slot);
            const provUpper = provider.toUpperCase();

            if (key.toLowerCase() === "clear" || key.toLowerCase() === "limpar") {
                return await message.reply({
                    text: `🗑️ Chaves de API para *${provUpper}* foram removidas.`
                });
            }

            const targetKeys = provUpper === "GEMINI" ? config.geminiKeys : (provUpper === "GROQ" ? config.groqKeys : config.openrouterKeys);
            const totalCount = targetKeys ? targetKeys.length : 1;

            return await message.reply({
                text: `✅ Chave de API para *${provUpper}* (Posição ${slot}) configurada com sucesso!\n📊 Total de chaves ativas para ${provUpper}: *${totalCount}*\n\nTeste digitando: \`${message.prefix}ia Olá, tudo bem?\``
            });
        } catch (err) {
            console.error("[SETIAI] Erro ao salvar chave:", err);
            return await message.reply({
                text: "❌ Não foi possível salvar a chave de API. Confira os dados e tente novamente."
            });
        }
    }
};

function maskKey(key) {
    if (!key || typeof key !== "string") return "❌ Não configurada";
    if (key.length <= 10) return "✅ " + key.substring(0, 3) + "***";
    return "✅ " + key.substring(0, 6) + "..." + key.substring(key.length - 4);
}

function _help(message) {
    const aiHelper = message.functions?.aiHelper || require("../../../functions/aiHelper");
    const config = aiHelper.getConfig ? aiHelper.getConfig() : {};

    const gKeys = config.geminiKeys || (config.geminiKey ? [config.geminiKey] : []);
    const grKeys = config.groqKeys || (config.groqKey ? [config.groqKey] : []);
    const oKeys = config.openrouterKeys || (config.openrouterKey ? [config.openrouterKey] : []);
    const personality = config.personality || "satbot";

    const base = DESCRIPTION.replaceAll("{prefix}", message.prefix || "!");

    const status = [
        "",
        "📊 *STATUS DAS CHAVES ATIVAS:*",
        `  • *Gemini (Google AI Studio)*:`,
        `    ├─ Chave 1: ${maskKey(gKeys[0])}`,
        `    ├─ Chave 2: ${maskKey(gKeys[1])}`,
        `    └─ Chave 3: ${maskKey(gKeys[2])}`,
        `  • *Groq*:`,
        `    ├─ Chave 1: ${maskKey(grKeys[0])}`,
        `    ├─ Chave 2: ${maskKey(grKeys[1])}`,
        `    └─ Chave 3: ${maskKey(grKeys[2])}`,
        `  • *OpenRouter*:`,
        `    ├─ Chave 1: ${maskKey(oKeys[0])}`,
        `    ├─ Chave 2: ${maskKey(oKeys[1])}`,
        `    └─ Chave 3: ${maskKey(oKeys[2])}`
    ].join("\n");

    return `🎭 *Personalidade atual da IA:* ${aiHelper.PERSONALITY_LABELS[personality] || aiHelper.PERSONALITY_LABELS.satbot}\n` +
        `Configure com \`${message.prefix || "!"}setai persona <satbot|emilia|satella|ram|custom>\`.\n\n${base}\n${status}`;
}
