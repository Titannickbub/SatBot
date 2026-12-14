const dailyQuote = require("../../functions/dailyQuote");

module.exports = {
    name: "frasedodia",
    aliases: ["frase-do-dia", "fraselodia"],
    category: "diversão",
    description: `🌅 Exibe a frase do dia em português.

Cada grupo ou servidor guarda sua própria frase diária. Na primeira execução
do dia, o bot busca a frase no Pensador e a reutiliza até a virada do dia.

Uso:
{prefix}frasedodia`,
    usage: "{prefix}frasedodia",
    examples: ["{prefix}frasedodia"],

    async execute(message) {
        try {
            const quote = await dailyQuote.getDailyQuote(message);
            return message.reply({
                text: [
                    "🌅 Frase do dia",
                    "",
                    `“${quote.quote}”`,
                    `— ${quote.author}`,
                    "",
                    `Fonte: Pensador — ${quote.sourceUrl}`
                ].join("\n")
            });
        } catch (error) {
            console.error("[FRASE DO DIA] Erro ao obter a frase:", error);
            return message.reply({
                text: `❌ ${error.message || "Não foi possível obter a frase do dia agora."}`
            });
        }
    }
};
