const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require("discord.js");
const velhaStore = require("../../functions/velha");
const economy = require("../../functions/economy");
const send = require("../../functions/send");
const centralAccounts = require("../../functions/centralAccounts");

const NUM_EMOJIS = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣", "9️⃣"];

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function escapeMarkdown(value) {
    return String(value ?? "").replace(/([_*`~\\])/g, "\\$1");
}

function getPrefix(message) {
    return String(message?.prefix || "!");
}

function formatMention(platform, player) {
    if (!player) return "Jogador";
    if (player.isBot) return player.name;
    const id = String(player.userId || "");
    if (platform === "discord" && /^\d+$/.test(id)) {
        return `<@${id}>`;
    }
    if (platform === "telegram") {
        if (/^\d+$/.test(id)) {
            return `<a href="tg://user?id=${id}">${escapeHtml(player.name)}</a>`;
        }
        if (player.username) {
            return `@${escapeHtml(String(player.username).replace(/^@/, ""))}`;
        }
        return escapeHtml(player.name);
    }
    if (platform === "whatsapp") {
        const number = id.split("@")[0].split(":")[0];
        return /^\d+$/.test(number) ? `@${number}` : player.name;
    }
    return player.name;
}

function collectWhatsAppMentions(players) {
    const mentions = [];
    for (const player of players) {
        if (!player || player.isBot) continue;
        const rawId = String(player.userId || "").trim().replace(/^@/, "");
        const [userPart, domainPart] = rawId.split("@");
        const baseUser = userPart.split(":")[0];
        const jid = `${baseUser}@${domainPart || "s.whatsapp.net"}`;
        if (/^\d+/.test(jid)) mentions.push(jid);
    }
    return [...new Set(mentions)];
}

function renderBoardText(board, winLine = null) {
    const winSet = new Set(winLine || []);
    const cells = board.map((cell, idx) => {
        if (cell === "X") return winSet.has(idx) ? "❎" : "❌";
        if (cell === "O") return winSet.has(idx) ? "🟢" : "⭕";
        return NUM_EMOJIS[idx];
    });
    return [
        `${cells[0]} ${cells[1]} ${cells[2]}`,
        `${cells[3]} ${cells[4]} ${cells[5]}`,
        `${cells[6]} ${cells[7]} ${cells[8]}`
    ].join("\n");
}

function formatRewardsLines(match, platform) {
    if (match.status !== "completed" || !Array.isArray(match.rewards)) return [];
    const lines = [];
    for (let side = 0; side < match.players.length; side += 1) {
        const player = match.players[side];
        const reward = match.rewards[side];
        if (!player || player.isBot || !reward) continue;

        const parts = [];
        if (reward.satcoins > 0) {
            parts.push(`+${economy.formatMoney(reward.satcoins)}`);
        }
        if (reward.xp > 0) {
            parts.push(`+${reward.xp} XP`);
        }
        if (reward.levelUp) {
            parts.push(`🆙 Nível ${reward.levelUp}!`);
        }
        if (reward.quotaExhausted) {
            parts.push("cota diária de SatCoins esgotada (apenas XP)");
        } else if (Number.isInteger(reward.remuneratedRemaining)) {
            parts.push(`restam ${reward.remuneratedRemaining}/5 remuneradas`);
        }

        if (parts.length) {
            const label = platform === "telegram"
                ? escapeHtml(player.name)
                : platform === "discord"
                    ? escapeMarkdown(player.name)
                    : player.name;
            lines.push(`• ${label}: ${parts.join(" · ")}`);
        }
    }
    return lines;
}

function makeBoardComponents(platform, match) {
    if (match.status !== "active") {
        return platform === "discord" ? { components: [] } : { reply_markup: { inline_keyboard: [] } };
    }

    if (platform === "discord") {
        const rows = [];
        for (let r = 0; r < 3; r += 1) {
            const row = new ActionRowBuilder();
            for (let c = 0; c < 3; c += 1) {
                const idx = r * 3 + c;
                const cell = match.board[idx];
                const btn = new ButtonBuilder()
                    .setCustomId(`velha:move:${match.id}:${idx}`)
                    .setLabel(cell === "X" ? "❌" : cell === "O" ? "⭕" : String(idx + 1))
                    .setStyle(
                        cell === "X"
                            ? ButtonStyle.Danger
                            : cell === "O"
                                ? ButtonStyle.Primary
                                : ButtonStyle.Secondary
                    )
                    .setDisabled(cell !== null);
                row.addComponents(btn);
            }
            rows.push(row);
        }
        rows.push(
            new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId(`velha:surrender:${match.id}`)
                    .setLabel("🏳️ Desistir")
                    .setStyle(ButtonStyle.Secondary)
            )
        );
        return { components: rows };
    }

    if (platform === "telegram") {
        const keyboard = [];
        for (let r = 0; r < 3; r += 1) {
            const row = [];
            for (let c = 0; c < 3; c += 1) {
                const idx = r * 3 + c;
                const cell = match.board[idx];
                row.push({
                    text: cell === "X" ? "❌" : cell === "O" ? "⭕" : String(idx + 1),
                    callback_data: `velha:move:${match.id}:${idx}`
                });
            }
            keyboard.push(row);
        }
        keyboard.push([{ text: "🏳️ Desistir", callback_data: `velha:surrender:${match.id}` }]);
        return { reply_markup: { inline_keyboard: keyboard } };
    }

    return {};
}

function buildMatchPayload(platform, match, prefix = "!") {
    const p1 = match.players[0];
    const p2 = match.players[1];
    const current = match.players[match.turnSide];
    const boardGrid = renderBoardText(match.board, match.winLine);
    const rewardLines = formatRewardsLines(match, platform);

    let statusLine = "";
    if (match.status === "active") {
        statusLine = `🔔 Vez de ${formatMention(platform, current)} (${current.symbol === "X" ? "❌" : "⭕"})`;
    } else if (match.isDraw) {
        statusLine = "🤝 Empate! Ninguém venceu.";
    } else {
        const winner = match.players[match.winnerSide];
        const reasonText = match.finishReason === "surrender"
            ? " (por desistência)"
            : match.finishReason === "timeout"
                ? " (por tempo esgotado)"
                : "";
        statusLine = `🏆 ${formatMention(platform, winner)} venceu${reasonText}!`;
    }

    if (platform === "discord") {
        const allowedUsers = match.players
            .filter(p => !p.isBot && /^\d+$/.test(String(p.userId)))
            .map(p => String(p.userId));
        const descLines = [
            `❌ ${formatMention("discord", p1)} **vs** ⭕ ${formatMention("discord", p2)}`,
            "",
            boardGrid,
            "",
            statusLine
        ];
        if (rewardLines.length) {
            descLines.push("", "**🎁 Recompensas:**", ...rewardLines);
        }
        return {
            embed: {
                color: match.status === "active" ? 0x3498db : match.isDraw ? 0xf1c40f : 0x2ecc71,
                title: match.status === "active" ? "❌⭕ Jogo da Velha" : "🏁 Jogo da Velha — Fim de Partida",
                description: descLines.join("\n"),
                footer: {
                    text: match.status === "active"
                        ? "Clique em uma casa ou use os botões abaixo (90s por jogada)."
                        : "Partida encerrada."
                }
            },
            allowedMentions: { users: allowedUsers },
            ...makeBoardComponents("discord", match)
        };
    }

    if (platform === "telegram") {
        const lines = [
            `<b>${match.status === "active" ? "❌⭕ JOGO DA VELHA" : "🏁 JOGO DA VELHA — FIM"}</b>`,
            "",
            `❌ ${formatMention("telegram", p1)} <b>vs</b> ⭕ ${formatMention("telegram", p2)}`,
            "",
            boardGrid,
            "",
            statusLine
        ];
        if (rewardLines.length) {
            lines.push("", "<b>🎁 Recompensas:</b>", ...rewardLines);
        }
        const text = lines.join("\n");
        return {
            text,
            parse_mode: "HTML",
            ...makeBoardComponents("telegram", match)
        };
    }

    const lines = [
        `*${match.status === "active" ? "❌⭕ JOGO DA VELHA" : "🏁 JOGO DA VELHA — FIM"}*`,
        "",
        `❌ ${formatMention("whatsapp", p1)} *vs* ⭕ ${formatMention("whatsapp", p2)}`,
        "",
        boardGrid,
        "",
        statusLine
    ];
    if (match.status === "active") {
        lines.push(`💡 Responda com um número de *1 a 9* para jogar ou \`${prefix}velha desistir\`.`);
    }
    if (rewardLines.length) {
        lines.push("", "*🎁 Recompensas:*", ...rewardLines);
    }
    const mentions = collectWhatsAppMentions(match.players);
    return {
        text: lines.join("\n"),
        ...(mentions.length ? { mentions } : {})
    };
}

function buildChallengePayload(platform, challenge, prefix = "!") {
    const cMention = formatMention(platform, challenge.challenger);
    const oMention = formatMention(platform, challenge.opponent);

    if (platform === "discord") {
        const allowedUsers = [challenge.challenger.userId, challenge.opponent.userId]
            .filter(id => /^\d+$/.test(String(id)));
        return {
            embed: {
                color: 0x9b59b6,
                title: "❌⭕ Desafio de Jogo da Velha",
                description: [
                    `${oMention}, ${cMention} desafiou você para uma partida de **Jogo da Velha**!`,
                    "",
                    `Aceite ou recuse pelos botões abaixo ou com \`${prefix}velha aceitar\` / \`${prefix}velha recusar\`.`,
                    "⏰ Expira em 1 minuto."
                ].join("\n")
            },
            allowedMentions: { users: allowedUsers },
            components: [
                new ActionRowBuilder().addComponents(
                    new ButtonBuilder()
                        .setCustomId(`velha:accept:${challenge.id}`)
                        .setLabel("✅ Aceitar")
                        .setStyle(ButtonStyle.Success),
                    new ButtonBuilder()
                        .setCustomId(`velha:decline:${challenge.id}`)
                        .setLabel("❌ Recusar")
                        .setStyle(ButtonStyle.Danger)
                )
            ]
        };
    }

    if (platform === "telegram") {
        return {
            text: [
                "<b>❌⭕ DESAFIO DE JOGO DA VELHA</b>",
                "",
                `${oMention}, ${cMention} te desafiou para uma partida de <b>Jogo da Velha</b>!`,
                `Responda pelos botões abaixo ou use <code>${escapeHtml(prefix)}velha aceitar</code> / <code>${escapeHtml(prefix)}velha recusar</code>.`,
                "⏰ Expira em 1 minuto."
            ].join("\n"),
            parse_mode: "HTML",
            reply_markup: {
                inline_keyboard: [[
                    { text: "✅ Aceitar", callback_data: `velha:accept:${challenge.id}` },
                    { text: "❌ Recusar", callback_data: `velha:decline:${challenge.id}` }
                ]]
            }
        };
    }

    const mentions = collectWhatsAppMentions([challenge.challenger, challenge.opponent]);
    return {
        text: [
            "*❌⭕ DESAFIO DE JOGO DA VELHA*",
            "",
            `${oMention}, ${cMention} te desafiou para uma partida de *Jogo da Velha*!`,
            `Use \`${prefix}velha aceitar\` ou \`${prefix}velha recusar\`.`,
            "⏰ Expira em 1 minuto."
        ].join("\n"),
        ...(mentions.length ? { mentions } : {})
    };
}

function makeTimeoutHandler(prefix = "!") {
    return async (match) => {
        const payload = buildMatchPayload(match.platform, match, prefix);
        await send.text(
            match.platform,
            match.chatId,
            match.threadId || null,
            payload.text || payload.embed?.description || "⏰ Partida de Jogo da Velha encerrada por tempo esgotado.",
            payload
        );
    };
}

function isTargetBot(message, args) {
    if (message.quoted?.isBot || message.quoted?.fromMe) return true;

    const botId = String(message.botId || "").split("@")[0].split(":")[0];
    if (message.platform === "discord") {
        const firstMention = message.raw?.mentions?.users?.first?.();
        if (firstMention && String(firstMention.id) === botId) return true;
    }
    if (message.platform === "whatsapp") {
        const firstJid = message.mentionedJids?.[0];
        const mentionedId = String(firstJid || "").split("@")[0].split(":")[0];
        const botLid = String(message.botLid || "").split("@")[0].split(":")[0];
        if (mentionedId && (mentionedId === botId || mentionedId === botLid)) return true;
    }
    if (message.platform === "telegram" && message.botUsername) {
        const botTag = `@${String(message.botUsername).toLowerCase()}`;
        if (args.some(arg => arg.toLowerCase() === botTag)) return true;
    }
    if (message.platform === "telegram" &&
        message.raw?.message?.reply_to_message?.from?.is_bot) return true;
    return args.some(arg => /^@?(satbot|bot)$/i.test(arg));
}

function resolveChallengeOpponent(message, args) {
    const quoted = message.quoted;
    if (quoted?.userId && !quoted.isBot && !quoted.fromMe &&
        String(quoted.userId) !== String(message.userId)) {
        return {
            userId: String(quoted.userId),
            username: quoted.username || null,
            name: quoted.displayName || quoted.username || String(quoted.userId)
        };
    }

    if (message.platform === "discord") {
        const user = message.raw?.mentions?.users?.first?.();
        if (user && !user.bot) {
            return {
                userId: String(user.id),
                username: user.username || null,
                name: user.globalName || user.username || String(user.id)
            };
        }
    }

    if (message.platform === "whatsapp") {
        const jid = message.mentionedJids?.[0];
        if (jid) {
            const number = String(jid).split("@")[0];
            return {
                userId: String(jid),
                username: null,
                name: number
            };
        }
    }

    if (message.platform === "telegram") {
        const replyUser = message.raw?.message?.reply_to_message?.from;
        if (replyUser && !replyUser.is_bot && String(replyUser.id) !== String(message.userId)) {
            return {
                userId: String(replyUser.id),
                username: replyUser.username || null,
                name: [replyUser.first_name, replyUser.last_name].filter(Boolean).join(" ") || replyUser.username || String(replyUser.id)
            };
        }
        const entities = message.raw?.message?.entities || [];
        const textMention = entities.find(e => e.type === "text_mention" && e.user && !e.user.is_bot);
        if (textMention?.user) {
            const u = textMention.user;
            return {
                userId: String(u.id),
                username: u.username || null,
                name: [u.first_name, u.last_name].filter(Boolean).join(" ") || u.username || String(u.id)
            };
        }
        const mentionToken = args.find(arg => arg.startsWith("@"));
        if (mentionToken) {
            const central = centralAccounts.findByPlatform?.("telegram", mentionToken) ||
                centralAccounts.findByUsername?.(mentionToken);
            if (central) {
                return {
                    userId: String(central.platformId || central.userId || mentionToken),
                    centralId: central.id,
                    username: central.username || mentionToken.replace(/^@/, ""),
                    name: central.displayName || mentionToken
                };
            }
        }
    }

    return null;
}

function getScopeIds(message) {
    const scope = economy.getScope(message);
    if (scope) return { platform: scope.platform, scopeId: String(scope.id) };
    return { platform: String(message.platform), scopeId: String(message.chatId) };
}

async function handleWhatsAppTurnInput(message) {
    if (message.platform !== "whatsapp") return false;
    const trimmed = String(message.text || "").trim();
    if (!/^[1-9]$/.test(trimmed)) return false;

    const { platform, scopeId } = getScopeIds(message);
    const match = velhaStore.getActiveMatchForPlayer(platform, scopeId, message.userId, message.centralAccountId);
    if (!match) return false;

    try {
        const updated = await velhaStore.makeMove({
            matchId: match.id,
            userId: message.userId,
            centralId: message.centralAccountId,
            position: Number(trimmed) - 1,
            onTimeout: makeTimeoutHandler(getPrefix(message))
        });
        await message.reply(buildMatchPayload("whatsapp", updated, getPrefix(message)));
    } catch (error) {
        await message.reply({ text: `❌ ${error.message}` });
    }
    return true;
}

async function updateInteractionMessage(interaction, payload, fallbackNotice = null) {
    if (typeof interaction.update === "function") {
        await interaction.update(payload);
        return;
    }
    if (typeof interaction.editMessageText === "function") {
        await interaction.editMessageText(payload.text, {
            parse_mode: payload.parse_mode || "HTML",
            reply_markup: payload.reply_markup
        });
        if (typeof interaction.answerCbQuery === "function") {
            await interaction.answerCbQuery(fallbackNotice || undefined).catch(() => {});
        }
        return;
    }
}

async function replyInteractionError(interaction, text) {
    if (interaction?.callbackQuery && typeof interaction.answerCbQuery === "function") {
        await interaction.answerCbQuery(text, { show_alert: true }).catch(() => {});
        return true;
    }
    if (typeof interaction?.reply === "function") {
        await interaction.reply({ content: `❌ ${text}`, ephemeral: true }).catch(() => {});
        return true;
    }
    return false;
}

module.exports = {
    name: "velha",
    aliases: ["jogodavelha", "jv", "tictactoe"],
    category: "diversao",
    description: `❌⭕ Jogue Jogo da Velha contra o SatBot ou desafie alguém em x1!

📝 Como jogar:
• {prefix}velha — Joga contra o bot em dificuldade aleatória
• {prefix}velha <facil|medio|dificil> — Joga contra o bot na dificuldade escolhida
• {prefix}velha @bot <dificuldade> — Mesmo modo marcando o bot
• {prefix}velha @usuario ou respondendo à mensagem dele — Desafia outro jogador para um x1
• {prefix}velha aceitar / recusar / desistir`,
    usage: "{prefix}velha [@usuario | @bot | dificuldade]",
    handleWhatsAppTurnInput,

    async execute(message) {
        const prefix = getPrefix(message);
        const args = Array.isArray(message.args) ? message.args : [];
        const firstArg = String(args[0] || "").toLowerCase();
        const { platform, scopeId } = getScopeIds(message);

        if (["aceitar", "accept"].includes(firstArg)) {
            const pending = velhaStore.getPendingChallengeForPlayer(
                platform,
                scopeId,
                message.userId,
                message.centralAccountId
            );
            if (!pending) {
                return message.reply({ text: "❌ Você não tem nenhum desafio de Jogo da Velha pendente." });
            }
            try {
                const match = velhaStore.acceptChallenge({
                    challengeId: pending.id,
                    userId: message.userId,
                    centralId: message.centralAccountId,
                    onTimeout: makeTimeoutHandler(prefix)
                });
                return message.reply(buildMatchPayload(message.platform, match, prefix));
            } catch (error) {
                return message.reply({ text: `❌ ${error.message}` });
            }
        }

        if (["recusar", "decline", "cancelar"].includes(firstArg)) {
            const pending = velhaStore.getPendingChallengeForPlayer(
                platform,
                scopeId,
                message.userId,
                message.centralAccountId
            );
            if (!pending) {
                return message.reply({ text: "❌ Você não tem nenhum desafio de Jogo da Velha pendente." });
            }
            try {
                const { cancelledByChallenger } = velhaStore.declineChallenge({
                    challengeId: pending.id,
                    userId: message.userId,
                    centralId: message.centralAccountId
                });
                return message.reply({
                    text: cancelledByChallenger
                        ? "🚫 Desafio de Jogo da Velha cancelado."
                        : "🚫 Desafio de Jogo da Velha recusado."
                });
            } catch (error) {
                return message.reply({ text: `❌ ${error.message}` });
            }
        }

        if (["desistir", "surrender", "sair"].includes(firstArg)) {
            const active = velhaStore.getActiveMatchForPlayer(
                platform,
                scopeId,
                message.userId,
                message.centralAccountId
            );
            if (!active) {
                return message.reply({ text: "❌ Você não está em nenhuma partida de Jogo da Velha ativa." });
            }
            try {
                const finished = await velhaStore.surrender({
                    matchId: active.id,
                    userId: message.userId,
                    centralId: message.centralAccountId
                });
                return message.reply(buildMatchPayload(message.platform, finished, prefix));
            } catch (error) {
                return message.reply({ text: `❌ ${error.message}` });
            }
        }

        if (/^[1-9]$/.test(firstArg)) {
            const active = velhaStore.getActiveMatchForPlayer(
                platform,
                scopeId,
                message.userId,
                message.centralAccountId
            );
            if (!active) {
                return message.reply({ text: "❌ Você não está em nenhuma partida de Jogo da Velha ativa." });
            }
            try {
                const updated = await velhaStore.makeMove({
                    matchId: active.id,
                    userId: message.userId,
                    centralId: message.centralAccountId,
                    position: Number(firstArg) - 1,
                    onTimeout: makeTimeoutHandler(prefix)
                });
                return message.reply(buildMatchPayload(message.platform, updated, prefix));
            } catch (error) {
                return message.reply({ text: `❌ ${error.message}` });
            }
        }

        const player = {
            userId: String(message.userId),
            centralId: message.centralAccountId || null,
            username: message.username || null,
            name: message.displayName || message.username || String(message.userId)
        };

        const targetingBot = isTargetBot(message, args);
        if (targetingBot) {
            const diffArg = args.find(arg =>
                !arg.startsWith("@") &&
                !/^<@!?\d+>$/.test(arg) &&
                !/^@?(satbot|bot)$/i.test(arg)
            );
            const difficulty = velhaStore.normalizeDifficulty(diffArg);
            if (diffArg && difficulty === undefined) {
                return message.reply({
                    text: `❌ Dificuldade inválida. Use \`facil\`, \`medio\` ou \`dificil\` (ou deixe vazio para aleatória).`
                });
            }
            try {
                const match = velhaStore.startBotMatch({
                    message,
                    player,
                    difficulty: difficulty || null,
                    onTimeout: makeTimeoutHandler(prefix)
                });
                return message.reply(buildMatchPayload(message.platform, match, prefix));
            } catch (error) {
                return message.reply({ text: `❌ ${error.message}` });
            }
        }

        const opponent = resolveChallengeOpponent(message, args);
        if (opponent) {
            try {
                const challenge = velhaStore.createChallenge({
                    message,
                    challenger: player,
                    opponent,
                    onExpire: async (expired) => {
                        await send.text(
                            expired.platform,
                            expired.chatId,
                            expired.threadId || null,
                            `⏰ O desafio de Jogo da Velha entre ${expired.challenger.name} e ${expired.opponent.name} expirou.`
                        ).catch(() => {});
                    }
                });
                return message.reply(buildChallengePayload(message.platform, challenge, prefix));
            } catch (error) {
                return message.reply({ text: `❌ ${error.message}` });
            }
        }

        const difficulty = velhaStore.normalizeDifficulty(args[0]);
        if (args[0] && difficulty === undefined) {
            return message.reply({
                text: `❌ Uso inválido.\n• Marque alguém ou responda à mensagem da pessoa para desafiar\n• \`${prefix}velha [facil|medio|dificil]\` para jogar contra o bot`
            });
        }

        try {
            const match = velhaStore.startBotMatch({
                message,
                player,
                difficulty: difficulty || null,
                onTimeout: makeTimeoutHandler(prefix)
            });
            return message.reply(buildMatchPayload(message.platform, match, prefix));
        } catch (error) {
            return message.reply({ text: `❌ ${error.message}` });
        }
    },

    async handleInteraction(interaction, message) {
        const componentId = interaction?.customId || interaction?.callbackQuery?.data || "";
        const [cmd, action, targetId, extra] = String(componentId).split(":");
        if (cmd !== "velha") return false;

        const prefix = getPrefix(message);
        const userId = String(message.userId);
        const centralId = message.centralAccountId || null;

        try {
            if (action === "accept") {
                const match = velhaStore.acceptChallenge({
                    challengeId: targetId,
                    userId,
                    centralId,
                    onTimeout: makeTimeoutHandler(prefix)
                });
                await updateInteractionMessage(interaction, buildMatchPayload(message.platform, match, prefix), "Partida iniciada!");
                return true;
            }

            if (action === "decline") {
                const { cancelledByChallenger } = velhaStore.declineChallenge({
                    challengeId: targetId,
                    userId,
                    centralId
                });
                const text = cancelledByChallenger
                    ? "🚫 Desafio de Jogo da Velha cancelado."
                    : "🚫 Desafio de Jogo da Velha recusado.";
                const payload = message.platform === "discord"
                    ? { embed: { color: 0xe74c3c, title: "❌⭕ Desafio encerrado", description: text }, components: [] }
                    : { text, parse_mode: "HTML", reply_markup: { inline_keyboard: [] } };
                await updateInteractionMessage(interaction, payload, text);
                return true;
            }

            if (action === "move") {
                const updated = await velhaStore.makeMove({
                    matchId: targetId,
                    userId,
                    centralId,
                    position: Number(extra),
                    onTimeout: makeTimeoutHandler(prefix)
                });
                await updateInteractionMessage(interaction, buildMatchPayload(message.platform, updated, prefix));
                return true;
            }

            if (action === "surrender") {
                const finished = await velhaStore.surrender({
                    matchId: targetId,
                    userId,
                    centralId
                });
                await updateInteractionMessage(interaction, buildMatchPayload(message.platform, finished, prefix), "Você desistiu.");
                return true;
            }
        } catch (error) {
            await replyInteractionError(interaction, error.message);
            return true;
        }

        return false;
    }
};
