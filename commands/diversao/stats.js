const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require("discord.js");
const gameStats = require("../../functions/gameStats");
const economy = require("../../functions/economy");

const GAME_META = {
    rpg: { key: "rpg", label: "RPG", emoji: "⚔️" },
    velha: { key: "velha", label: "Jogo da Velha", emoji: "❌⭕" },
    forca: { key: "forca", label: "Forca", emoji: "🪢" },
    roda_roda: { key: "roda_roda", label: "Roda a Roda", emoji: "🎡" }
};

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function normalizeGameFilter(raw) {
    const token = String(raw || "")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
    if (!token) return null;
    if (["rpg", "batalha"].includes(token)) return "rpg";
    if (["velha", "jogodavelha", "jv"].includes(token)) return "velha";
    if (["forca", "hangman"].includes(token)) return "forca";
    if (["roda", "roda_roda", "rodaroda", "roda-roda"].includes(token)) return "roda_roda";
    return undefined;
}

function winrate(stats) {
    if (!stats || !stats.matches) return "0%";
    return `${Math.round((stats.wins / stats.matches) * 100)}%`;
}

function resolveTargetUser(message) {
    if (message.platform === "discord") {
        const user = message.raw?.mentions?.users?.first?.();
        if (user) {
            return {
                userId: String(user.id),
                name: user.globalName || user.username || String(user.id)
            };
        }
    }
    if (message.platform === "whatsapp") {
        const jid = message.mentionedJids?.[0] || message.quoted?.userId;
        if (jid) {
            return {
                userId: String(jid),
                name: `@${String(jid).split("@")[0].split(":")[0]}`
            };
        }
    }
    if (message.platform === "telegram") {
        const replyUser = message.raw?.message?.reply_to_message?.from;
        if (replyUser) {
            return {
                userId: String(replyUser.id),
                name: [replyUser.first_name, replyUser.last_name].filter(Boolean).join(" ") || replyUser.username || String(replyUser.id)
            };
        }
        const entities = message.raw?.message?.entities || [];
        const textMention = entities.find(e => e.type === "text_mention" && e.user);
        if (textMention?.user) {
            const u = textMention.user;
            return {
                userId: String(u.id),
                name: [u.first_name, u.last_name].filter(Boolean).join(" ") || u.username || String(u.id)
            };
        }
    }
    return {
        userId: String(message.userId),
        name: message.displayName || message.username || String(message.userId)
    };
}

function formatExtraLines(gameKey, s) {
    if (gameKey === "velha") {
        const bot = s.botWins || {};
        return `PvP: ${s.pvpWins || 0}V · Bot: ${(bot.facil || 0)}F / ${(bot.medio || 0)}M / ${(bot.dificil || 0)}D`;
    }
    if (gameKey === "forca") {
        return `Sem dica: ${s.winsNoHint || 0}V · Com dica: ${s.winsWithHint || 0}V`;
    }
    if (gameKey === "roda_roda") {
        return `Recorde: ${s.bestPoints || 0} pts · Painéis fechados: ${s.solvedAllCount || 0}`;
    }
    if (gameKey === "rpg") {
        return `Desistências: ${s.surrenders || 0}`;
    }
    return "";
}

function buildFilterComponents(platform, targetUserId, activeFilter) {
    const keys = [
        { id: "all", label: "📊 Geral" },
        { id: "rpg", label: "⚔️ RPG" },
        { id: "velha", label: "❌⭕ Velha" },
        { id: "forca", label: "🪢 Forca" },
        { id: "roda_roda", label: "🎡 Roda" }
    ];

    if (platform === "discord") {
        const row = new ActionRowBuilder();
        for (const item of keys) {
            row.addComponents(
                new ButtonBuilder()
                    .setCustomId(`stats:view:${item.id}:${targetUserId}`)
                    .setLabel(item.label)
                    .setStyle((activeFilter || "all") === item.id ? ButtonStyle.Primary : ButtonStyle.Secondary)
            );
        }
        return { components: [row] };
    }

    if (platform === "telegram") {
        return {
            reply_markup: {
                inline_keyboard: [
                    keys.slice(0, 3).map(item => ({
                        text: item.label,
                        callback_data: `stats:view:${item.id}:${targetUserId}`
                    })),
                    keys.slice(3).map(item => ({
                        text: item.label,
                        callback_data: `stats:view:${item.id}:${targetUserId}`
                    }))
                ]
            }
        };
    }

    return {};
}

function buildStatsPayload(message, target, filterKey = null) {
    const record = gameStats.getPlayerStats(message, target.userId);
    if (!record) {
        return { text: "❌ Não foi possível carregar estatísticas neste chat." };
    }

    const displayName = target.name || record.name || target.userId;
    const isWhatsAppMention = message.platform === "whatsapp" && target.userId.includes("@");
    const waNumber = String(target.userId).split("@")[0].split(":")[0];
    const waDisplay = isWhatsAppMention && /^\d+$/.test(waNumber) ? `@${waNumber}` : displayName;
    const waMentions = isWhatsAppMention ? [target.userId] : undefined;

    if (!filterKey || filterKey === "all") {
        const gameBlocks = gameStats.GAME_KEYS.map(key => {
            const meta = GAME_META[key];
            const s = record.games[key];
            const extra = formatExtraLines(key, s);
            return {
                meta,
                s,
                extra
            };
        });

        if (message.platform === "discord") {
            const desc = gameBlocks.map(({ meta, s }) =>
                `${meta.emoji} **${meta.label}:** ${s.matches}J · ${s.wins}V/${s.draws}E/${s.losses}D (${winrate(s)}) · 🔥 ${s.streak} (máx ${s.bestStreak})`
            ).join("\n");
            return {
                embed: {
                    color: 0x1abc9c,
                    title: `📊 Estatísticas de Jogos — ${displayName}`,
                    description: desc,
                    footer: { text: "Use os botões abaixo ou !stats <rpg|velha|forca|roda> para detalhes e ranking." }
                },
                ...buildFilterComponents("discord", target.userId, "all")
            };
        }

        if (message.platform === "telegram") {
            const lines = [
                `<b>📊 ESTATÍSTICAS DE JOGOS — ${escapeHtml(displayName)}</b>`,
                "",
                ...gameBlocks.map(({ meta, s }) =>
                    `${meta.emoji} <b>${meta.label}:</b> ${s.matches}J · ${s.wins}V/${s.draws}E/${s.losses}D (${winrate(s)}) · 🔥 ${s.streak} (máx ${s.bestStreak})`
                )
            ];
            return {
                text: lines.join("\n"),
                parse_mode: "HTML",
                ...buildFilterComponents("telegram", target.userId, "all")
            };
        }

        const lines = [
            `*📊 ESTATÍSTICAS DE JOGOS — ${waDisplay}*`,
            "",
            ...gameBlocks.map(({ meta, s }) =>
                `${meta.emoji} *${meta.label}:* ${s.matches}J · ${s.wins}V/${s.draws}E/${s.losses}D (${winrate(s)}) · 🔥 ${s.streak} (máx ${s.bestStreak})`
            ),
            "",
            `💡 Use \`${message.prefix || "!"}stats <rpg|velha|forca|roda>\` para detalhes e ranking.`
        ];
        return {
            text: lines.join("\n"),
            ...(waMentions ? { mentions: waMentions } : {})
        };
    }

    const meta = GAME_META[filterKey];
    const s = record.games[filterKey];
    const extra = formatExtraLines(filterKey, s);
    const top5 = gameStats.getLeaderboard(message, filterKey, 5);
    const topLines = top5.length
        ? top5.map((entry, i) => `${i + 1}. ${entry.name} — ${entry.wins}V (${winrate(entry)})`)
        : ["Ainda sem partidas registradas neste grupo."];

    if (message.platform === "discord") {
        return {
            embed: {
                color: 0x1abc9c,
                title: `${meta.emoji} ${meta.label} — ${displayName}`,
                description: [
                    `**Partidas:** ${s.matches} · **Vitórias:** ${s.wins} · **Empates:** ${s.draws} · **Derrotas:** ${s.losses}`,
                    `**Winrate:** ${winrate(s)} · **Streak:** 🔥 ${s.streak} (recorde: ${s.bestStreak})`,
                    `**Ganhos:** ${economy.formatMoney(s.satcoinsEarned)} · ${s.xpEarned} XP`,
                    ...(extra ? [`**Detalhes:** ${extra}`] : []),
                    "",
                    "**🏆 Top 5 do Grupo:**",
                    ...topLines
                ].join("\n")
            },
            ...buildFilterComponents("discord", target.userId, filterKey)
        };
    }

    if (message.platform === "telegram") {
        return {
            text: [
                `<b>${meta.emoji} ${meta.label.toUpperCase()} — ${escapeHtml(displayName)}</b>`,
                "",
                `<b>Partidas:</b> ${s.matches} · <b>V/E/D:</b> ${s.wins}/${s.draws}/${s.losses}`,
                `<b>Winrate:</b> ${winrate(s)} · <b>Streak:</b> 🔥 ${s.streak} (recorde: ${s.bestStreak})`,
                `<b>Ganhos:</b> ${escapeHtml(economy.formatMoney(s.satcoinsEarned))} · ${s.xpEarned} XP`,
                ...(extra ? [`<b>Detalhes:</b> ${escapeHtml(extra)}`] : []),
                "",
                "<b>🏆 Top 5 do Grupo:</b>",
                ...topLines.map(escapeHtml)
            ].join("\n"),
            parse_mode: "HTML",
            ...buildFilterComponents("telegram", target.userId, filterKey)
        };
    }

    return {
        text: [
            `*${meta.emoji} ${meta.label.toUpperCase()} — ${waDisplay}*`,
            "",
            `*Partidas:* ${s.matches} · *V/E/D:* ${s.wins}/${s.draws}/${s.losses}`,
            `*Winrate:* ${winrate(s)} · *Streak:* 🔥 ${s.streak} (recorde: ${s.bestStreak})`,
            `*Ganhos:* ${economy.formatMoney(s.satcoinsEarned)} · ${s.xpEarned} XP`,
            ...(extra ? [`*Detalhes:* ${extra}`] : []),
            "",
            "*🏆 Top 5 do Grupo:*",
            ...topLines
        ].join("\n"),
        ...(waMentions ? { mentions: waMentions } : {})
    };
}

module.exports = {
    name: "stats",
    aliases: ["estatisticas", "gamestats", "rankgames"],
    category: "diversao",
    description: `📊 Exibe suas estatísticas e ranking nos jogos (RPG, Velha, Forca e Roda a Roda).

📝 Como usar:
• {prefix}stats — Resumo geral de todos os jogos
• {prefix}stats @usuario — Estatísticas de outro membro
• {prefix}stats <rpg|velha|forca|roda> — Detalhes e Top 5 do jogo`,
    usage: "{prefix}stats [jogo] [@usuario]",

    async execute(message) {
        const args = Array.isArray(message.args) ? message.args : [];
        let filterKey = null;
        for (const arg of args) {
            if (arg.startsWith("@") || arg.startsWith("<@")) continue;
            const parsed = normalizeGameFilter(arg);
            if (parsed === undefined) {
                return message.reply({
                    text: "❌ Jogo inválido. Use `rpg`, `velha`, `forca` ou `roda`."
                });
            }
            if (parsed) {
                filterKey = parsed;
                break;
            }
        }

        const target = resolveTargetUser(message);
        return message.reply(buildStatsPayload(message, target, filterKey));
    },

    async handleInteraction(interaction, message) {
        const componentId = interaction?.customId || interaction?.callbackQuery?.data || "";
        const [cmd, action, filterKey, targetUserId] = String(componentId).split(":");
        if (cmd !== "stats" || action !== "view") return false;

        const payload = buildStatsPayload(
            message,
            { userId: targetUserId || String(message.userId), name: null },
            filterKey === "all" ? null : filterKey
        );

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
    }
};
