const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require("discord.js");
const rodaStore = require("../../functions/rodaRoda");
const economy = require("../../functions/economy");
const send = require("../../functions/send");
const centralAccounts = require("../../functions/centralAccounts");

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

function getScopeIds(message) {
    const scope = economy.getScope(message);
    if (scope) return { platform: scope.platform, scopeId: String(scope.id) };
    return { platform: String(message.platform), scopeId: String(message.chatId) };
}

function isTargetBot(message, args) {
    if (message.quoted?.isBot || message.quoted?.fromMe) return true;

    if (message.platform === "discord") {
        const user = message.raw?.mentions?.users?.first?.();
        if (user && String(user.id) === String(message.botId)) return true;
    }
    if (message.platform === "whatsapp") {
        const mentionedId = String(message.mentionedJids?.[0] || "").split("@")[0].split(":")[0];
        const botIds = [message.botId, message.botLid]
            .filter(Boolean)
            .map(id => String(id).split("@")[0].split(":")[0]);
        if (mentionedId && botIds.includes(mentionedId)) return true;
    }
    if (message.platform === "telegram") {
        const botUsername = String(message.botUsername || "").toLowerCase();
        if (botUsername && args.some(arg => arg.toLowerCase() === `@${botUsername}`)) return true;
        if (message.raw?.message?.reply_to_message?.from?.is_bot) return true;
    }
    return args.some(arg => /^@?(satbot|bot)$/i.test(arg));
}

function getSinglePlayerNotice(prefix) {
    return {
        text: `❌ O Roda a Roda só funciona em partidas multijogador contra outra pessoa. Marque alguém ou responda à mensagem dela para desafiar. Para jogar sozinho ou contra o bot, use \`${prefix}forca\`.`
    };
}

function formatMention(platform, player) {
    if (!player) return "Jogador";
    const id = String(player.userId || "");
    if (platform === "discord" && /^\d+$/.test(id)) return `<@${id}>`;
    if (platform === "telegram") {
        if (/^\d+$/.test(id)) return `<a href="tg://user?id=${id}">${escapeHtml(player.name)}</a>`;
        if (player.username) return `@${escapeHtml(String(player.username).replace(/^@/, ""))}`;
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
        if (!player) continue;
        const rawId = String(player.userId || "").trim().replace(/^@/, "");
        const [userPart, domainPart] = rawId.split("@");
        const baseUser = userPart.split(":")[0];
        const jid = `${baseUser}@${domainPart || "s.whatsapp.net"}`;
        if (/^\d+/.test(jid)) mentions.push(jid);
    }
    return [...new Set(mentions)];
}

function formatRewardsLines(game, platform) {
    if (game.status !== "completed" || !Array.isArray(game.rewards)) return [];
    const lines = [];
    for (let side = 0; side < game.players.length; side += 1) {
        const player = game.players[side];
        const reward = game.rewards[side];
        if (!player || !reward) continue;

        const parts = [];
        if (reward.satcoins > 0) parts.push(`+${economy.formatMoney(reward.satcoins)}`);
        if (reward.xp > 0) parts.push(`+${reward.xp} XP`);
        if (reward.levelUp) parts.push(`🆙 Nível ${reward.levelUp}!`);
        if (reward.quotaExhausted) parts.push("cota diária de SatCoins esgotada (apenas XP)");
        else if (Number.isInteger(reward.remuneratedRemaining)) {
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

function buildGamePayload(platform, game, prefix = "!") {
    const wordLines = game.words.map((word, idx) => {
        const display = game.status === "completed"
            ? word
            : rodaStore.maskWord(word, game.revealedLetters);
        return `${idx + 1}. \`${display}\``;
    });
    const scoreLines = game.players.map((p, idx) => {
        const turnMarker = game.status === "active" && idx === game.turnSide ? "▶️ " : "";
        return `${turnMarker}${formatMention(platform, p)}: **${p.points} pts**`;
    });
    const current = game.players[game.turnSide];
    const rewardLines = formatRewardsLines(game, platform);

    let statusLine = "";
    if (game.status === "active") {
        statusLine = `🔔 Vez de ${formatMention(platform, current)}`;
    } else if (game.isDraw) {
        statusLine = "🤝 Empate na pontuação!";
    } else if (game.winnerSide !== null && game.players[game.winnerSide]) {
        const winner = game.players[game.winnerSide];
        statusLine = `🏆 ${formatMention(platform, winner)} venceu!`;
    } else {
        statusLine = "🏁 Partida encerrada.";
    }

    if (platform === "discord") {
        const allowedUsers = game.players
            .filter(p => /^\d+$/.test(String(p.userId)))
            .map(p => String(p.userId));
        const desc = [
            `**Dica das 3 palavras:** ${game.categoria}`,
            "",
            ...wordLines,
            "",
            `**Letras tentadas:** ${game.revealedLetters.length ? game.revealedLetters.join(", ") : "nenhuma"}`,
            ...scoreLines,
            "",
            game.lastEvent,
            statusLine,
            ...(rewardLines.length ? ["", "**🎁 Recompensas:**", ...rewardLines] : [])
        ].join("\n");
        return {
            embed: {
                color: game.status === "active" ? 0xe67e22 : 0x2ecc71,
                title: game.status === "active" ? "🎡 Roda a Roda" : "🏁 Roda a Roda — Fim de Partida",
                description: desc,
                footer: {
                    text: game.status === "active"
                        ? game.revealedLetters.length < rodaStore.MIN_LETTERS_BEFORE_GUESS
                            ? `Use ${prefix}roda <letra> · Chute das 3 palavras libera em ${game.revealedLetters.length}/${rodaStore.MIN_LETTERS_BEFORE_GUESS} letras`
                            : `🔓 Chute liberado: ${prefix}roda <letra> ou ${prefix}roda p1, p2, p3`
                        : "Partida encerrada."
                }
            },
            allowedMentions: { users: allowedUsers },
            components: game.status === "active"
                ? [
                    new ActionRowBuilder().addComponents(
                        new ButtonBuilder()
                            .setCustomId(`roda_roda:surrender:${game.id}`)
                            .setLabel("🏳️ Desistir")
                            .setStyle(ButtonStyle.Secondary)
                    )
                ]
                : []
        };
    }

    if (platform === "telegram") {
        const tgWords = game.words.map((word, idx) => {
            const display = game.status === "completed"
                ? word
                : rodaStore.maskWord(word, game.revealedLetters);
            return `${idx + 1}. <code>${escapeHtml(display)}</code>`;
        });
        const tgScores = game.players.map((p, idx) => {
            const turnMarker = game.status === "active" && idx === game.turnSide ? "▶️ " : "";
            return `${turnMarker}${formatMention("telegram", p)}: <b>${p.points} pts</b>`;
        });
        const lines = [
            `<b>${game.status === "active" ? "🎡 RODA A RODA" : "🏁 RODA A RODA — FIM"}</b>`,
            `<b>Dica das 3 palavras:</b> ${escapeHtml(game.categoria)}`,
            "",
            ...tgWords,
            "",
            `<b>Letras:</b> ${escapeHtml(game.revealedLetters.length ? game.revealedLetters.join(", ") : "nenhuma")}`,
            ...tgScores,
            "",
            escapeHtml(game.lastEvent.replace(/\*\*/g, "")),
            statusLine,
            ...(rewardLines.length ? ["", "<b>🎁 Recompensas:</b>", ...rewardLines] : []),
            ...(game.status === "active"
                ? [
                    "",
                    game.revealedLetters.length < rodaStore.MIN_LETTERS_BEFORE_GUESS
                        ? `Use <code>${escapeHtml(prefix)}roda &lt;letra&gt;</code> · 🔒 Chute das 3 palavras em ${game.revealedLetters.length}/${rodaStore.MIN_LETTERS_BEFORE_GUESS} letras`
                        : `🔓 Use <code>${escapeHtml(prefix)}roda &lt;letra&gt;</code> ou <code>${escapeHtml(prefix)}roda p1, p2, p3</code>`
                ]
                : [])
        ];
        return {
            text: lines.join("\n"),
            parse_mode: "HTML",
            reply_markup: {
                inline_keyboard: game.status === "active"
                    ? [[{ text: "🏳️ Desistir", callback_data: `roda_roda:surrender:${game.id}` }]]
                    : []
            }
        };
    }

    const waWords = wordLines.map(l => l);
    const waScores = game.players.map((p, idx) => {
        const turnMarker = game.status === "active" && idx === game.turnSide ? "▶️ " : "";
        return `${turnMarker}${formatMention("whatsapp", p)}: *${p.points} pts*`;
    });
    const lines = [
        `*${game.status === "active" ? "🎡 RODA A RODA" : "🏁 RODA A RODA — FIM"}*`,
        `*Dica das 3 palavras:* ${game.categoria}`,
        "",
        ...waWords,
        "",
        `*Letras:* ${game.revealedLetters.length ? game.revealedLetters.join(", ") : "nenhuma"}`,
        ...waScores,
        "",
        game.lastEvent.replace(/\*\*/g, "*"),
        statusLine,
        ...(rewardLines.length ? ["", "*🎁 Recompensas:*", ...rewardLines] : []),
        ...(game.status === "active"
            ? [
                game.revealedLetters.length < rodaStore.MIN_LETTERS_BEFORE_GUESS
                    ? `💡 Use \`${prefix}roda <letra>\` · 🔒 Chute das 3 palavras em ${game.revealedLetters.length}/${rodaStore.MIN_LETTERS_BEFORE_GUESS} letras.`
                    : `🔓 Use \`${prefix}roda <letra>\` ou \`${prefix}roda p1, p2, p3\`.`
            ]
            : [])
    ];
    const mentions = collectWhatsAppMentions(game.players);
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
                color: 0xe67e22,
                title: "🎡 Convite — Roda a Roda",
                description: [
                    `${oMention}, ${cMention} convidou você para uma disputa de **Roda a Roda** (3 palavras)!`,
                    "",
                    `Use os botões abaixo ou \`${prefix}roda aceitar\` / \`${prefix}roda recusar\`.`,
                    "⏰ Expira em 1 minuto."
                ].join("\n")
            },
            allowedMentions: { users: allowedUsers },
            components: [
                new ActionRowBuilder().addComponents(
                    new ButtonBuilder()
                        .setCustomId(`roda_roda:accept:${challenge.id}`)
                        .setLabel("✅ Aceitar")
                        .setStyle(ButtonStyle.Success),
                    new ButtonBuilder()
                        .setCustomId(`roda_roda:decline:${challenge.id}`)
                        .setLabel("❌ Recusar")
                        .setStyle(ButtonStyle.Danger)
                )
            ]
        };
    }

    if (platform === "telegram") {
        return {
            text: [
                "<b>🎡 CONVITE — RODA A RODA</b>",
                "",
                `${oMention}, ${cMention} convidou você para uma disputa de <b>Roda a Roda</b> (3 palavras)!`,
                `Use os botões abaixo ou <code>${escapeHtml(prefix)}roda aceitar</code> / <code>${escapeHtml(prefix)}roda recusar</code>.`,
                "⏰ Expira em 1 minuto."
            ].join("\n"),
            parse_mode: "HTML",
            reply_markup: {
                inline_keyboard: [[
                    { text: "✅ Aceitar", callback_data: `roda_roda:accept:${challenge.id}` },
                    { text: "❌ Recusar", callback_data: `roda_roda:decline:${challenge.id}` }
                ]]
            }
        };
    }

    const mentions = collectWhatsAppMentions([challenge.challenger, challenge.opponent]);
    return {
        text: [
            "*🎡 CONVITE — RODA A RODA*",
            "",
            `${oMention}, ${cMention} convidou você para uma disputa de *Roda a Roda* (3 palavras)!`,
            `Use \`${prefix}roda aceitar\` ou \`${prefix}roda recusar\`.`,
            "⏰ Expira em 1 minuto."
        ].join("\n"),
        ...(mentions.length ? { mentions } : {})
    };
}

function makeTimeoutHandler(prefix = "!") {
    return async (game) => {
        const payload = buildGamePayload(game.platform, game, prefix);
        await send.text(
            game.platform,
            game.chatId,
            game.threadId || null,
            payload.text || payload.embed?.description || "⏰ Partida de Roda a Roda encerrada por tempo esgotado.",
            payload
        );
    };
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
            return {
                userId: String(jid),
                username: null,
                name: String(jid).split("@")[0]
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

module.exports = {
    name: "roda_roda",
    aliases: ["roda", "rodaroda"],
    category: "diversao",
    description: `🎡 Roda a Roda com 3 palavras por partida!

📝 Como jogar:
• {prefix}roda @usuario ou respondendo à mensagem dele — Desafia alguém para uma disputa competitiva
• {prefix}roda <letra> — Gira a roleta e chuta uma letra
• {prefix}roda <palavra(s)> — Tenta acertar uma ou todas as 3 palavras
• {prefix}roda aceitar / recusar / desistir
• O jogo é apenas multijogador. Para jogar sozinho ou contra o bot, use {prefix}forca.`,
    usage: "{prefix}roda @usuario | letra | palavras",

    async execute(message) {
        const prefix = getPrefix(message);
        const args = Array.isArray(message.args) ? message.args : [];
        const rawArg = args.join(" ").trim();
        const lowerArg = rawArg.toLowerCase();
        const { platform, scopeId } = getScopeIds(message);

        if (["aceitar", "accept"].includes(lowerArg)) {
            const pending = rodaStore.getPendingChallengeForPlayer(platform, scopeId, message.userId, message.centralAccountId);
            if (!pending) {
                return message.reply({ text: "❌ Você não tem nenhum convite de Roda a Roda pendente." });
            }
            try {
                const game = rodaStore.acceptChallenge({
                    challengeId: pending.id,
                    userId: message.userId,
                    centralId: message.centralAccountId,
                    onTimeout: makeTimeoutHandler(prefix)
                });
                return message.reply(buildGamePayload(message.platform, game, prefix));
            } catch (error) {
                return message.reply({ text: `❌ ${error.message}` });
            }
        }

        if (["recusar", "decline", "cancelar"].includes(lowerArg)) {
            const pending = rodaStore.getPendingChallengeForPlayer(platform, scopeId, message.userId, message.centralAccountId);
            if (!pending) {
                return message.reply({ text: "❌ Você não tem nenhum convite de Roda a Roda pendente." });
            }
            try {
                const { cancelledByChallenger } = rodaStore.declineChallenge({
                    challengeId: pending.id,
                    userId: message.userId,
                    centralId: message.centralAccountId
                });
                return message.reply({
                    text: cancelledByChallenger
                        ? "🚫 Convite de Roda a Roda cancelado."
                        : "🚫 Convite de Roda a Roda recusado."
                });
            } catch (error) {
                return message.reply({ text: `❌ ${error.message}` });
            }
        }

        const active = rodaStore.getActiveGameForPlayer(platform, scopeId, message.userId, message.centralAccountId);

        if (["desistir", "surrender", "sair"].includes(lowerArg)) {
            if (!active) {
                return message.reply({ text: "❌ Você não está em nenhuma partida de Roda a Roda ativa." });
            }
            try {
                const finished = await rodaStore.surrender({
                    gameId: active.id,
                    userId: message.userId,
                    centralId: message.centralAccountId
                });
                return message.reply(buildGamePayload(message.platform, finished, prefix));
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

        if (isTargetBot(message, args)) {
            return message.reply(getSinglePlayerNotice(prefix));
        }

        const opponent = !active ? resolveChallengeOpponent(message, args) : null;
        if (opponent) {
            try {
                const challenge = rodaStore.createChallenge({
                    message,
                    challenger: player,
                    opponent,
                    onExpire: async (expired) => {
                        await send.text(
                            expired.platform,
                            expired.chatId,
                            expired.threadId || null,
                            `⏰ O convite de Roda a Roda entre ${expired.challenger.name} e ${expired.opponent.name} expirou.`
                        ).catch(() => {});
                    }
                });
                return message.reply(buildChallengePayload(message.platform, challenge, prefix));
            } catch (error) {
                return message.reply({ text: `❌ ${error.message}` });
            }
        }

        if (!rawArg) {
            if (active) {
                return message.reply(buildGamePayload(message.platform, active, prefix));
            }
            return message.reply(getSinglePlayerNotice(prefix));
        }

        if (!active) {
            return message.reply(getSinglePlayerNotice(prefix));
        }

        try {
            const updated = await rodaStore.play({
                gameId: active.id,
                userId: message.userId,
                centralId: message.centralAccountId,
                input: rawArg,
                onTimeout: makeTimeoutHandler(prefix)
            });
            return message.reply(buildGamePayload(message.platform, updated, prefix));
        } catch (error) {
            return message.reply({ text: `❌ ${error.message}` });
        }
    },

    async handleInteraction(interaction, message) {
        const componentId = interaction?.customId || interaction?.callbackQuery?.data || "";
        const [cmd, action, targetId] = String(componentId).split(":");
        if (cmd !== "roda_roda") return false;

        const prefix = getPrefix(message);
        const userId = String(message.userId);
        const centralId = message.centralAccountId || null;

        try {
            let payload;
            if (action === "accept") {
                const game = rodaStore.acceptChallenge({
                    challengeId: targetId,
                    userId,
                    centralId,
                    onTimeout: makeTimeoutHandler(prefix)
                });
                payload = buildGamePayload(message.platform, game, prefix);
            } else if (action === "decline") {
                const { cancelledByChallenger } = rodaStore.declineChallenge({
                    challengeId: targetId,
                    userId,
                    centralId
                });
                const text = cancelledByChallenger
                    ? "🚫 Convite de Roda a Roda cancelado."
                    : "🚫 Convite de Roda a Roda recusado.";
                payload = message.platform === "discord"
                    ? { embed: { color: 0xe74c3c, title: "🎡 Convite encerrado", description: text }, components: [] }
                    : { text, parse_mode: "HTML", reply_markup: { inline_keyboard: [] } };
            } else if (action === "surrender") {
                const finished = await rodaStore.surrender({
                    gameId: targetId,
                    userId,
                    centralId
                });
                payload = buildGamePayload(message.platform, finished, prefix);
            } else {
                return false;
            }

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
