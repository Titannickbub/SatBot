const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require("discord.js");
const forcaStore = require("../../functions/forca");
const economy = require("../../functions/economy");
const send = require("../../functions/send");

const HANGMAN_STAGES = [
    "```\n  +---+\n  |   |\n      |\n      |\n      |\n      |\n=========```",
    "```\n  +---+\n  |   |\n  O   |\n      |\n      |\n      |\n=========```",
    "```\n  +---+\n  |   |\n  O   |\n  |   |\n      |\n      |\n=========```",
    "```\n  +---+\n  |   |\n  O   |\n /|   |\n      |\n      |\n=========```",
    "```\n  +---+\n  |   |\n  O   |\n /|\\  |\n      |\n      |\n=========```",
    "```\n  +---+\n  |   |\n  O   |\n /|\\  |\n /    |\n      |\n=========```",
    "```\n  +---+\n  |   |\n  O   |\n /|\\  |\n / \\  |\n      |\n=========```"
];

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function getPrefix(message) {
    return String(message?.prefix || "!");
}

function getScopeIds(message) {
    const scope = economy.getScope(message);
    if (scope) return { platform: scope.platform, scopeId: String(scope.id) };
    return { platform: String(message.platform), scopeId: String(message.chatId) };
}

function formatRewardLine(game) {
    if (game.status !== "completed" || !game.reward) return "";
    const parts = [];
    if (game.reward.satcoins > 0) parts.push(`+${economy.formatMoney(game.reward.satcoins)}`);
    if (game.reward.xp > 0) parts.push(`+${game.reward.xp} XP`);
    if (game.reward.levelUp) parts.push(`🆙 Nível ${game.reward.levelUp}!`);
    if (game.reward.quotaExhausted) parts.push("cota diária de SatCoins esgotada (apenas XP)");
    else if (Number.isInteger(game.reward.remuneratedRemaining)) {
        parts.push(`restam ${game.reward.remuneratedRemaining}/5 remuneradas`);
    }
    return parts.length ? `🎁 ${parts.join(" · ")}` : "";
}

function buildForcaPayload(platform, game, prefix = "!", notice = null) {
    const stage = HANGMAN_STAGES[Math.min(game.errors, HANGMAN_STAGES.length - 1)];
    const masked = game.status === "completed"
        ? game.palavra
        : forcaStore.maskWord(game.palavra, game.guessedLetters);
    const wrongText = game.wrongLetters.length ? game.wrongLetters.join(", ") : "nenhuma";
    const rewardLine = formatRewardLine(game);

    let statusLine = `📌 Tentativas restantes: ${game.maxErrors - game.errors}/${game.maxErrors}`;
    if (game.status === "completed") {
        if (game.won) {
            statusLine = "🏆 Parabéns! Você acertou a palavra!";
        } else if (game.finishReason === "letters_exhausted") {
            statusLine = `❌ Você completou as letras sem arriscar a palavra inteira! A palavra era: ${game.palavra}`;
        } else if (game.finishReason === "surrender") {
            statusLine = `🏳️ Você desistiu. A palavra era: ${game.palavra}`;
        } else if (game.finishReason === "timeout") {
            statusLine = `⏰ Tempo esgotado! A palavra era: ${game.palavra}`;
        } else {
            statusLine = `💀 Fim de jogo! A palavra era: ${game.palavra}`;
        }
    }

    if (platform === "discord") {
        const lines = [
            ...(notice ? [notice, ""] : []),
            stage,
            `**Categoria:** ${game.categoria}`,
            `**Palavra:** \`${masked}\``,
            `**Erros:** ${wrongText}`,
            ...(game.hintRevealed ? [`**💡 Dica (-50% prêmio):** ${game.dica}`] : []),
            "",
            statusLine,
            ...(rewardLine ? [rewardLine] : [])
        ];
        const components = game.status === "active"
            ? [
                new ActionRowBuilder().addComponents(
                    new ButtonBuilder()
                        .setCustomId(`forca:hint:${game.id}`)
                        .setLabel("💡 Dica")
                        .setStyle(ButtonStyle.Primary)
                        .setDisabled(game.hintRevealed),
                    new ButtonBuilder()
                        .setCustomId(`forca:surrender:${game.id}`)
                        .setLabel("🏳️ Desistir")
                        .setStyle(ButtonStyle.Secondary)
                )
            ]
            : [];
        return {
            embed: {
                color: game.status === "active" ? 0x3498db : game.won ? 0x2ecc71 : 0xe74c3c,
                title: game.status === "active" ? "🪢 Jogo da Forca" : "🏁 Forca — Fim de Partida",
                description: lines.join("\n"),
                footer: {
                    text: game.status === "active"
                        ? `Use ${prefix}forca <letra> ou ${prefix}forca <palavra>`
                        : "Partida encerrada."
                }
            },
            components
        };
    }

    if (platform === "telegram") {
        const lines = [
            `<b>${game.status === "active" ? "🪢 JOGO DA FORCA" : "🏁 FORCA — FIM"}</b>`,
            ...(notice ? [escapeHtml(notice)] : []),
            `<pre>${escapeHtml(stage.replace(/```/g, "").trim())}</pre>`,
            `<b>Categoria:</b> ${escapeHtml(game.categoria)}`,
            `<b>Palavra:</b> <code>${escapeHtml(masked)}</code>`,
            `<b>Erros:</b> ${escapeHtml(wrongText)}`,
            ...(game.hintRevealed ? [`<b>💡 Dica (-50% prêmio):</b> ${escapeHtml(game.dica)}`] : []),
            "",
            escapeHtml(statusLine),
            ...(rewardLine ? [escapeHtml(rewardLine)] : []),
            ...(game.status === "active"
                ? ["", `Use <code>${escapeHtml(prefix)}forca &lt;letra&gt;</code> ou <code>${escapeHtml(prefix)}forca &lt;palavra&gt;</code>`]
                : [])
        ];
        const keyboard = game.status === "active"
            ? [[
                ...(!game.hintRevealed ? [{ text: "💡 Dica", callback_data: `forca:hint:${game.id}` }] : []),
                { text: "🏳️ Desistir", callback_data: `forca:surrender:${game.id}` }
            ]]
            : [];
        return {
            text: lines.join("\n"),
            parse_mode: "HTML",
            reply_markup: { inline_keyboard: keyboard }
        };
    }

    const lines = [
        `*${game.status === "active" ? "🪢 JOGO DA FORCA" : "🏁 FORCA — FIM"}*`,
        ...(notice ? [notice] : []),
        stage,
        `*Categoria:* ${game.categoria}`,
        `*Palavra:* \`${masked}\``,
        `*Erros:* ${wrongText}`,
        ...(game.hintRevealed ? [`*💡 Dica (-50% prêmio):* ${game.dica}`] : []),
        "",
        statusLine,
        ...(rewardLine ? [rewardLine] : []),
        ...(game.status === "active"
            ? [`💡 Use \`${prefix}forca <letra>\`, \`${prefix}forca <palavra>\` ou \`${prefix}forca dica\`.`]
            : [])
    ];
    return { text: lines.join("\n") };
}

function makeTimeoutHandler(prefix = "!") {
    return async (game) => {
        const payload = buildForcaPayload(game.platform, game, prefix);
        await send.text(
            game.platform,
            game.chatId,
            game.threadId || null,
            payload.text || payload.embed?.description || "⏰ Partida de Forca encerrada por tempo esgotado.",
            payload
        );
    };
}

module.exports = {
    name: "forca",
    aliases: ["hangman"],
    category: "diversao",
    description: `🪢 Jogo da Forca tradicional!

📝 Como jogar:
• {prefix}forca — Inicia uma nova partida
• {prefix}forca <letra> — Chuta uma letra
• {prefix}forca <palavra> — Tenta adivinhar a palavra inteira
• {prefix}forca dica — Revela a dica da palavra
• {prefix}forca desistir — Encerra a partida atual`,
    usage: "{prefix}forca [letra | palavra | dica | desistir]",

    async execute(message) {
        const prefix = getPrefix(message);
        const args = Array.isArray(message.args) ? message.args : [];
        const rawArg = args.join(" ").trim();
        const lowerArg = rawArg.toLowerCase();
        const { platform, scopeId } = getScopeIds(message);

        const active = forcaStore.getActiveGameForPlayer(
            platform,
            scopeId,
            message.userId,
            message.centralAccountId
        );

        if (!rawArg) {
            if (active) {
                return message.reply(buildForcaPayload(message.platform, active, prefix, "📌 Você já tem uma partida em andamento:"));
            }
            try {
                const game = forcaStore.startGame({
                    message,
                    player: {
                        userId: String(message.userId),
                        centralId: message.centralAccountId || null,
                        username: message.username || null,
                        name: message.displayName || message.username || String(message.userId)
                    },
                    onTimeout: makeTimeoutHandler(prefix)
                });
                return message.reply(buildForcaPayload(message.platform, game, prefix));
            } catch (error) {
                return message.reply({ text: `❌ ${error.message}` });
            }
        }

        if (!active) {
            return message.reply({
                text: `❌ Você não está em nenhuma partida de Forca. Use \`${prefix}forca\` para começar.`
            });
        }

        if (["dica", "hint"].includes(lowerArg)) {
            try {
                const updated = forcaStore.revealHint({
                    gameId: active.id,
                    userId: message.userId,
                    centralId: message.centralAccountId
                });
                return message.reply(buildForcaPayload(message.platform, updated, prefix));
            } catch (error) {
                return message.reply({ text: `❌ ${error.message}` });
            }
        }

        if (["desistir", "surrender", "sair"].includes(lowerArg)) {
            try {
                const finished = await forcaStore.surrender({
                    gameId: active.id,
                    userId: message.userId,
                    centralId: message.centralAccountId
                });
                return message.reply(buildForcaPayload(message.platform, finished, prefix));
            } catch (error) {
                return message.reply({ text: `❌ ${error.message}` });
            }
        }

        try {
            const { game, hit } = await forcaStore.guess({
                gameId: active.id,
                userId: message.userId,
                centralId: message.centralAccountId,
                input: rawArg,
                onTimeout: makeTimeoutHandler(prefix)
            });
            const notice = game.status === "active"
                ? (hit ? "✅ Boa! Letra encontrada." : "❌ Não tem essa opção.")
                : null;
            return message.reply(buildForcaPayload(message.platform, game, prefix, notice));
        } catch (error) {
            return message.reply({ text: `❌ ${error.message}` });
        }
    },

    async handleInteraction(interaction, message) {
        const componentId = interaction?.customId || interaction?.callbackQuery?.data || "";
        const [cmd, action, gameId] = String(componentId).split(":");
        if (cmd !== "forca") return false;

        const prefix = getPrefix(message);
        const userId = String(message.userId);
        const centralId = message.centralAccountId || null;

        try {
            let game;
            if (action === "hint") {
                game = forcaStore.revealHint({ gameId, userId, centralId });
            } else if (action === "surrender") {
                game = await forcaStore.surrender({ gameId, userId, centralId });
            } else {
                return false;
            }

            const payload = buildForcaPayload(message.platform, game, prefix);
            if (typeof interaction.update === "function") {
                await interaction.update(payload);
            } else if (typeof interaction.editMessageText === "function") {
                await interaction.editMessageText(payload.text, {
                    parse_mode: payload.parse_mode || "HTML",
                    reply_markup: payload.reply_markup
                });
                if (typeof interaction.answerCbQuery === "function") {
                    await interaction.answerCbQuery().catch(() => {});
                }
            }
            return true;
        } catch (error) {
            if (interaction?.callbackQuery && typeof interaction.answerCbQuery === "function") {
                await interaction.answerCbQuery(error.message, { show_alert: true }).catch(() => {});
                return true;
            }
            if (typeof interaction?.reply === "function") {
                await interaction.reply({ content: `❌ ${error.message}`, ephemeral: true }).catch(() => {});
                return true;
            }
            return true;
        }
    }
};
