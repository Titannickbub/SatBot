const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    StringSelectMenuBuilder
} = require("discord.js");
const battleStore = require("./rpgBattle");
const {
    renderBattleBanner,
    renderVictoryBanner,
    renderChallengeBanner,
    renderTeamBanner
} = require("./rpgBattleBanner");
const catalogStore = require("./rpgMaker");
const send = require("./send");
const economy = require("./economy");
const config = require("./config");
const makeRpgErrorPayload = require("./rpgErrorPayload");
const rpgPlayer = require("./rpgPlayer");

const COMPONENT_CONTEXT = Symbol.for("satbot.componentMessageContext");

function getCommandPrefix(message) {
    return String(message?.prefix || config.getPrefix());
}

function getMoveProgressEvents(message, battle) {
    return [
        ...(battle.learnedMoveEvents || []),
        ...(battle.pendingMoveEvents || []).map(event =>
            `Limite de golpes atingido: ${event.characterName} tem novos golpes aguardando (${event.moveNames.join(", ")}). Use ${getCommandPrefix(message)}golpes ${event.characterId} para escolher qual golpe substituir.`
        )
    ];
}

async function makeCurrentTeamPayload(message, profile, catalog, { saved = false } = {}) {
    const team = (profile.teamCharacterIds || []).map(characterId => {
        const character = catalog.personagens.find(entry => entry.id === characterId);
        const save = rpgPlayer.getCharacterSave(profile, characterId);
        if (!character || !save) return null;
        const stats = rpgPlayer.getCharacterStats(character, save);
        return {
            characterId,
            name: character.nome,
            level: save.level,
            hp: stats.hp,
            maxHp: stats.hp,
            mana: stats.mana,
            maxMana: stats.mana,
            stamina: stats.stamina,
            maxStamina: stats.stamina,
            effects: []
        };
    }).filter(Boolean);
    const image = await renderTeamBanner(team, { catalog });
    const prefix = getCommandPrefix(message);
    const formation = team.map(member => `${member.characterId} · ${member.name}`).join(" → ");
    const caption = team.length
        ? `${saved ? "Equipe salva" : "Formação atual"}: ${team.length}/3 personagem(ns), na ordem em que agirão.${saved && formation ? ` ${formation}.` : ""}`
        : `Você ainda não salvou uma equipe. Escolha de 1 a 3 personagens seus com ${prefix}equipe <id1> [id2] [id3].`;
    const controls = makeButtons(message.platform, [{
        id: "equipe:open",
        label: "🧩 Editar equipe",
        style: ButtonStyle.Success
    }]);

    if (message.platform === "discord") {
        const description = team.length
            ? `${caption}\n\n${prefix}equipe <id1> [id2] [id3]`
            : caption;
        return {
            embed: {
                color: 0x2787d4,
                title: "🧩 Sua equipe RPG",
                description: escapeMarkdown(description),
                image: { url: "attachment://equipe-rpg.png" }
            },
            files: [{ attachment: image, name: "equipe-rpg.png" }],
            ...controls
        };
    }

    const text = `*🧩 SUA EQUIPE RPG*\n\n${caption}\n\nPara alterar a formação:\n${prefix}equipe <id1> [id2] [id3]\n${prefix}meus_personagens`;
    if (message.platform === "telegram") {
        return {
            image,
            fileName: "equipe-rpg.png",
            caption: `<b>🧩 SUA EQUIPE RPG</b>\n\n${escapeHtml(caption)}\n\nPara alterar a formação:\n<code>${escapeHtml(prefix)}equipe &lt;id1&gt; [id2] [id3]</code>\n<code>${escapeHtml(prefix)}meus_personagens</code>`,
            text,
            parse_mode: "HTML",
            ...controls
        };
    }
    return { image, fileName: "equipe-rpg.png", text, caption: text };
}

function getStores(message) {
    const centralAccounts = message.functions?.centralAccounts || global.centralAccounts;
    if (!centralAccounts || typeof centralAccounts.findByPlatform !== "function") {
        throw new Error("O sistema de Contas Centrais não está disponível.");
    }
    if (!message.functions?.rpgBattle && !global.rpgBattle) {
        throw new Error("O sistema de batalhas RPG não está disponível.");
    }
    const central = centralAccounts.findByPlatform(message.platform, message.userId);
    if (!central) throw new Error("Não encontrei sua Conta Central.");
    const rpgGroupStore = message.functions?.rpgGroupStore || global.rpgGroupStore;
    const rpgAccounts = rpgGroupStore
        ? rpgGroupStore.forScope(rpgGroupStore.getGroupKey(message))
        : centralAccounts;
    return {
        centralAccounts,
        rpgAccounts,
        rpgGroupStore,
        central,
        store: message.functions?.rpgBattle || global.rpgBattle || battleStore
    };
}

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function escapeMarkdown(value) {
    return String(value ?? "").replace(/[\\`*_{}\[\]()#+\-.!<>|~]/g, "\\$&");
}

function makeButtons(platform, choices) {
    if (platform === "discord") {
        const rows = [];
        for (let index = 0; index < choices.length; index += 5) {
            rows.push(new ActionRowBuilder().addComponents(
                ...choices.slice(index, index + 5).map(choice =>
                    new ButtonBuilder()
                        .setCustomId(choice.id)
                        .setLabel(choice.label.slice(0, 80))
                        .setStyle(choice.style || ButtonStyle.Primary)
                        .setDisabled(Boolean(choice.disabled))
                )
            ));
        }
        return { components: rows };
    }
    if (platform === "telegram") {
        return {
            reply_markup: {
                inline_keyboard: choices.map(choice => [{
                    text: choice.label.slice(0, 60),
                    callback_data: choice.id
                }])
            }
        };
    }
    return {};
}

function makeTargetSelectionPayload(message, battle, store, moveId) {
    const turn = store.getTurnState(battle);
    const move = turn.availableMoves.find(entry => entry.id === Number(moveId));
    if (!move) throw new Error("Esse golpe não está disponível neste turno.");
    const isHealing = move.tipoAcao === "cura";
    const isShield = move.tipoAcao === "escudo";
    const isAllyTarget = isHealing || isShield;
    const targets = isAllyTarget ? turn.availableHealingTargets : turn.availableTargets;
    if (!targets?.length) {
        throw new Error(isAllyTarget
            ? "Não há personagem da própria equipe disponível para essa ação."
            : "Não há personagem adversário disponível.");
    }

    const choices = [
        {
            id: `equipe:target:${battle.id}:${move.id}:0`,
            label: isHealing ? "💚 Mais ferido" : isShield ? "🛡️ Proteger a si mesmo" : "🎲 Alvo aleatório"
        },
        ...targets.map(target => ({
            id: `equipe:target:${battle.id}:${move.id}:${target.targetIndex}`,
            label: `${target.targetIndex}. ${target.name} — ${target.hp}/${target.maxHp} HP`
        }))
    ];
    const description = `Golpe escolhido: ${move.nome} (ID ${move.id}).\n${isHealing
        ? "Escolha um membro da própria equipe ou use o membro que precisa de mais cura."
        : isShield
            ? "Escolha quem receberá o escudo ou proteja o próprio personagem."
        : "Escolha um alvo da equipe adversária ou use o alvo aleatório."}`;

    if (message.platform === "discord") {
        const menu = new StringSelectMenuBuilder()
            .setCustomId(`equipe:target:${battle.id}:${move.id}`)
            .setPlaceholder("Selecione o alvo do golpe")
            .addOptions([
                {
                    label: isHealing ? "Mais ferido" : isShield ? "Proteger a si mesmo" : "Alvo aleatório",
                    description: isHealing
                        ? "Escolher o personagem vivo que precisa de mais cura"
                        : isShield
                            ? "Proteger o personagem que está usando o golpe"
                        : "Escolher um personagem vivo aleatoriamente",
                    value: "0"
                },
                ...targets.map(target => ({
                    label: `${target.targetIndex}. ${String(target.name).slice(0, 90)}`,
                    description: `${target.hp}/${target.maxHp} HP · ID ${target.characterId}`,
                    value: String(target.targetIndex)
                }))
            ]);
        return {
            embed: {
                color: 0x2787d4,
                title: "🎯 Escolha o alvo",
                description: escapeMarkdown(description)
            },
            components: [new ActionRowBuilder().addComponents(menu)]
        };
    }

    const caption = `<b>🎯 ESCOLHA O ALVO</b>\n\n${escapeHtml(description)}`;
    return {
        text: caption,
        caption,
        parse_mode: "HTML",
        ...makeButtons(message.platform, choices)
    };
}

async function makeChallengePayload(message, challenge, catalog = null) {
    const targetMention = challengeMention(message.platform, challenge.opponent);
    const choices = [
        {
            id: `equipe:accept:${challenge.id}`,
            label: "Aceitar batalha",
            style: ButtonStyle.Success
        },
        {
            id: `equipe:decline:${challenge.id}`,
            label: "Recusar",
            style: ButtonStyle.Secondary
        }
    ];
    const replyLine = `Para responder: ${getCommandPrefix(message)}aceitar_desafio ou ${getCommandPrefix(message)}recusar_desafio.`;
    const expiryLine = "⏰ O desafio será cancelado automaticamente se não houver resposta em 1 minuto.";
    const bannerBuffer = await renderChallengeBanner(challenge, { catalog });
    const fileName = `desafio-${challenge.id}.png`;
    if (message.platform === "discord") {
        const mention = targetMention.content || escapeMarkdown(challenge.opponent.name);
        return {
            embed: {
                color: 0x7c5ce7,
                title: "⚔️ Desafio de batalha RPG",
                description: [
                    `${mention}, ${escapeMarkdown(challenge.challenger.name)} desafiou você para uma batalha!`,
                    escapeMarkdown(replyLine),
                    expiryLine
                ].join("\n"),
                image: { url: `attachment://${fileName}` },
                footer: { text: "O desafiado precisa ter uma equipe configurada." }
            },
            files: [{ attachment: bannerBuffer, name: fileName }],
            allowedMentions: targetMention.allowedMentions,
            ...makeButtons(message.platform, choices)
        };
    }
    if (message.platform === "telegram") {
        const caption = [
            "<b>⚔️ DESAFIO DE BATALHA RPG</b>",
            "",
            `${targetMention.text} ${escapeHtml(challenge.challenger.name)} te desafiou para uma batalha RPG!`,
            escapeHtml(replyLine),
            escapeHtml(expiryLine)
        ].join("\n");
        return {
            image: bannerBuffer,
            fileName,
            text: caption,
            caption,
            parse_mode: "HTML",
            ...makeButtons(message.platform, choices)
        };
    }
    const whatsappText = [
        "*⚔️ DESAFIO DE BATALHA RPG*",
        "",
        `${targetMention.text} ${challenge.challenger.name} te desafiou para uma batalha RPG!`,
        replyLine,
        expiryLine
    ].join("\n");
    return {
        image: bannerBuffer,
        fileName,
        text: whatsappText,
        caption: whatsappText,
        ...(targetMention.mentions ? { mentions: targetMention.mentions } : {})
    };
}

function makeTurnMention(platform, player) {
    const playerId = String(player.platformId || "");
    const playerName = player.name || playerId || "jogador";
    const line = `🔔 Vez de ${playerName}`;

    if (platform === "discord" && /^\d+$/.test(playerId)) {
        return {
            line,
            discordLine: `🔔 Vez de <@${playerId}>`,
            allowedMentions: { users: [playerId] }
        };
    }
    if (platform === "telegram" && /^\d+$/.test(playerId)) {
        return {
            line,
            telegramLine: `🔔 Vez de <a href="tg://user?id=${playerId}">${escapeHtml(playerName)}</a>`
        };
    }
    if (platform === "whatsapp" && playerId.includes("@")) {
        const label = playerId.split("@")[0].split(":")[0];
        return {
            line: `🔔 Vez de @${label}`,
            mentions: [playerId]
        };
    }
    return { line };
}

function formatBattleLine(line, index, platform, turnLineIndex, turnMention) {
    let rendered;
    if (platform === "discord") {
        rendered = index === turnLineIndex && turnMention?.discordLine
            ? turnMention.discordLine
            : escapeMarkdown(line.text);
        return line.kind === "heading" ? `**${rendered}**` : rendered;
    }
    if (platform === "telegram") {
        rendered = index === turnLineIndex && turnMention?.telegramLine
            ? turnMention.telegramLine
            : escapeHtml(line.text);
        return line.kind === "heading" ? `<b>${rendered}</b>` : rendered;
    }
    rendered = line.text;
    return line.kind === "heading" ? `*${rendered}*` : rendered;
}

function fitTelegramCaption(titleLine, lines, turnLineIndex, turnMention) {
    const formatLine = (line, index) =>
        formatBattleLine(line, index, "telegram", turnLineIndex, turnMention);
    const full = `${titleLine}\n\n${lines.map(formatLine).join("\n")}`;
    if (full.length <= 1024) return full;

    const compactLines = lines.filter(line => line.kind !== "moveDetails");
    const compact = `${titleLine}\n\n${compactLines.map(formatLine).join("\n")}`;
    if (compact.length <= 1024) return compact;

    const kept = [titleLine, ""];
    for (let index = 0; index < compactLines.length; index += 1) {
        const rendered = formatLine(compactLines[index], index);
        if (kept.join("\n").length + rendered.length + 1 > 1020) break;
        kept.push(rendered);
    }
    return kept.join("\n");
}

async function makeBattlePayload(message, battle, store, extraEvents = [], catalog = null) {
    const lines = [];
    const addLine = (text, kind = "text") => lines.push({ text, kind });
    const addBlank = () => addLine("");
    if (extraEvents.length) {
        addLine("📜 Ações da rodada", "heading");
        for (const event of extraEvents) addLine(`✨ ${event}`);
    }
    const choices = [];
    let turn = null;
    let turnMention = null;
    let turnLineIndex = -1;
    if (battle.status === "active") {
        turn = store.getTurnState(battle);
        turnMention = makeTurnMention(message.platform, turn.actor.player);
        if (lines.length) addBlank();
        turnLineIndex = lines.length;
        addLine(turnMention.line);
        addLine(`🧑‍🎤 Atacante: ${turn.actor.fighter.name}`);
        addLine("🎯 Alvo: aleatório se não informar");
        if (turn.availableMoves.length) {
            addBlank();
            addLine(
                message.platform === "whatsapp" ? "🔢 Ações disponíveis" : "⚔️ Golpes disponíveis",
                "heading"
            );
            const availableMoves = turn.availableMoves.slice(0, 24);
            for (const [index, move] of availableMoves.entries()) {
                addLine(
                    message.platform === "whatsapp"
                        ? `${index + 1}. ⚔️ ${move.nome} (ID ${move.id})`
                        : `🔹 ${move.id} · ${move.nome}`,
                    "move"
                );
                addLine(
                    `💥 Dano ajustado ao nível ${turn.actor.fighter.level}: ${move.damageAtLevel}`,
                    "moveDamage"
                );
                addLine(`🔷 Mana: ${move.custo.mana}`, "moveDetails");
                addLine(`🟡 Stamina: ${move.custo.stamina}`, "moveDetails");
                addLine(`❤️ HP: ${move.custo.hp}`, "moveDetails");
                if (move.personagemSecundarioId !== null && move.personagemSecundarioId !== undefined) {
                    addLine(`🤝 Secundário: ${move.personagemSecundarioNome}`, "moveDetails");
                    addLine(`🔷 Mana do secundário: ${move.custoSecundario?.mana || 0}`, "moveDetails");
                    addLine(`🟡 Stamina do secundário: ${move.custoSecundario?.stamina || 0}`, "moveDetails");
                    addLine(`❤️ HP do secundário: ${move.custoSecundario?.hp || 0}`, "moveDetails");
                }
                if (index < availableMoves.length - 1) addBlank();
                choices.push({
                    id: `equipe:attack:${battle.id}:${move.id}`,
                    label: `${move.id} · ${move.nome}`
                });
            }
        } else {
            addBlank();
            addLine(message.platform === "whatsapp"
                ? `🚫 Sem golpes disponíveis que possa pagar. Envie 0 ou use ${getCommandPrefix(message)}desistir_desafio para encerrar.`
                : `🚫 Sem golpes disponíveis que possa pagar. Use ${getCommandPrefix(message)}desistir_desafio para encerrar.`);
        }
        if (turn.availableTargets?.length) {
            addBlank();
            addLine("🎯 Alvos disponíveis", "heading");
            for (const target of turn.availableTargets) {
                addLine(
                    message.platform === "whatsapp"
                        ? `${target.targetIndex}. 👤 ${target.name} (ID ${target.characterId}) — ${target.hp}/${target.maxHp} HP`
                        : `🔹 ${target.targetIndex} · ${target.name} (ID ${target.characterId}) — ${target.hp}/${target.maxHp} HP`
                );
            }
            if (turn.availableHealingTargets?.length &&
                turn.availableMoves.some(move => ["cura", "escudo"].includes(move.tipoAcao))) {
                addBlank();
                addLine("💚 Alvos de cura disponíveis", "heading");
                for (const target of turn.availableHealingTargets) {
                    addLine(
                        message.platform === "whatsapp"
                            ? `${target.targetIndex}. 👤 ${target.name} (ID ${target.characterId}) — ${target.hp}/${target.maxHp} HP`
                            : `🔹 ${target.targetIndex} · ${target.name} (ID ${target.characterId}) — ${target.hp}/${target.maxHp} HP`
                    );
                }
            }
        }
        if (message.platform === "whatsapp") {
            addLine("0. 🏳️ Desistir da batalha");
        }
        choices.push({
            id: `equipe:surrender:${battle.id}`,
            label: "Desistir da batalha",
            style: ButtonStyle.Danger
        });
        addBlank();
        addLine("💡 Como agir", "heading");
        if (message.platform === "whatsapp") {
            addLine("Envie o número do golpe e o número do alvo.");
            addLine("Exemplo: 1 2 (golpe 1, alvo 2).");
            addBlank();
            addLine("🎯 Escolha do alvo", "heading");
            addLine("• Cura: alguém da sua equipe.");
            addLine("• Ataque: um adversário.");
            addLine("• Sem alvo informado: escolha aleatória.");
            addBlank();
            addLine("⏱️ Sua vez", "heading");
            addLine("Somente quem está na vez pode agir, em até 2 minutos.");
            addBlank();
            addLine("⌨️ Comandos", "heading");
            addLine(`${getCommandPrefix(message)}ataque <nome ou id> [alvo]`);
            addLine(`${getCommandPrefix(message)}desistir_desafio — desistir da batalha`);
            addBlank();
            addLine(`${getCommandPrefix(message)}status_batalha — consultar as ações`);
        } else {
            addLine(`⌨️ Use ${getCommandPrefix(message)}ataque <nome ou id> [alvo] em até 2 minutos.`);
            addLine(`🏳️ Para encerrar, use ${getCommandPrefix(message)}desistir_desafio.`);
        }
    } else {
        const winner = battle.players[battle.winnerSide];
        const loser = battle.players[1 - battle.winnerSide];
        const winnerMention = makeTurnMention(message.platform, winner);
        if (lines.length) addBlank();
        turnLineIndex = lines.length;
        turnMention = winnerMention;
        addLine(`🏆 ${winner.name} venceu!`);
        addLine(`🎁 XP: ${winner.name} recebe ${battle.xpRewards[battle.winnerSide].amount}; ${loser.name} recebe ${battle.xpRewards[1 - battle.winnerSide].amount}.`);
        if (Array.isArray(battle.satcoinRewards)) {
            addLine(`💷 SatCoins: ${battle.players.map((player, side) => {
                const reward = battle.satcoinRewards[side];
                return `${player.name} +${economy.formatMoney(reward?.amount || 0)} (${reward?.remaining || 0} batalhas recompensadas restantes)`;
            }).join("; ")}.`);
        }
        if (message.platform === "discord" && /^\d+$/.test(String(winner.platformId || ""))) {
            winnerMention.discordLine = `🏆 <@${winner.platformId}> venceu!`;
        } else if (message.platform === "telegram" && /^\d+$/.test(String(winner.platformId || ""))) {
            winnerMention.telegramLine = `🏆 <a href="tg://user?id=${winner.platformId}">${escapeHtml(winner.name)}</a> venceu!`;
        } else {
            delete winnerMention.discordLine;
            delete winnerMention.telegramLine;
        }
    }

    const bannerBuffer = battle.status === "completed"
        ? await renderVictoryBanner(battle, { catalog })
        : await renderBattleBanner(battle, { turn, catalog });
    const fileName = battle.status === "completed"
        ? `vitoria-${battle.id}.png`
        : `batalha-${battle.id}.png`;
    const controls = battle.status === "active"
        ? makeButtons(message.platform, choices)
        : {};
    if (message.platform === "discord") {
        const description = lines.map((line, index) => (
            formatBattleLine(line, index, "discord", turnLineIndex, turnMention)
        )).join("\n");
        return {
            embed: {
                color: battle.status === "active" ? 0x2787d4 : 0x28a879,
                title: battle.status === "active" ? "⚔️ Batalha RPG" : "🏁 Batalha encerrada",
                description,
                image: { url: `attachment://${fileName}` }
            },
            files: [{ attachment: bannerBuffer, name: fileName }],
            ...(turnMention?.allowedMentions ? { allowedMentions: turnMention.allowedMentions } : {}),
            ...controls
        };
    }
    if (message.platform === "telegram") {
        const titleLine = `<b>${battle.status === "active" ? "⚔️ BATALHA RPG" : "🏁 BATALHA ENCERRADA"}</b>`;
        const caption = fitTelegramCaption(titleLine, lines, turnLineIndex, turnMention);
        return {
            image: bannerBuffer,
            fileName,
            text: caption,
            caption,
            parse_mode: "HTML",
            ...controls
        };
    }
    const whatsappText = `*${battle.status === "active" ? "⚔️ BATALHA RPG" : "🏁 BATALHA ENCERRADA"}*\n\n${lines.map(line => formatBattleLine(line, -1, "whatsapp", turnLineIndex, turnMention)).join("\n")}`;
    return {
        image: bannerBuffer,
        fileName,
        text: whatsappText,
        caption: whatsappText,
        ...(turnMention?.mentions ? { mentions: turnMention.mentions } : {})
    };
}

function challengeMention(platform, opponent) {
    const platformId = String(opponent.platformId || "");
    const name = opponent.name || opponent.account?.displayName || opponent.account?.username || platformId;
    if (platform === "discord" && /^\d+$/.test(platformId)) {
        return {
            text: `<@${platformId}>`,
            content: `<@${platformId}>`,
            allowedMentions: { users: [platformId] }
        };
    }
    if (platform === "telegram") {
        const text = /^\d+$/.test(platformId)
            ? `<a href="tg://user?id=${platformId}">${escapeHtml(name)}</a>`
            : opponent.account?.username
                ? `@${escapeHtml(String(opponent.account.username).replace(/^@/, ""))}`
                : escapeHtml(name);
        return { text };
    }
    if (platform === "whatsapp") {
        const jid = platformId.includes("@") ? platformId : `${platformId}@s.whatsapp.net`;
        const number = jid.split("@")[0];
        return {
            text: /^\d+$/.test(number) ? `@${number}` : escapeMarkdown(name),
            mentions: /^\d+$/.test(number) ? [jid] : undefined
        };
    }
    return { text: escapeMarkdown(name) };
}

function getChallengeTargetIdentifier(message, args = message.args || []) {
    const discordMention = message.platform === "discord"
        ? message.raw?.mentions?.users?.first?.()?.id
        : null;
    return discordMention ||
        message.mentionedJids?.[0] ||
        message.quoted?.userId ||
        args.join(" ").trim();
}

function findTargetCentral(centralAccounts, platform, rawIdentifier) {
    const token = String(rawIdentifier || "").trim();
    if (!token) throw new Error("Mencione ou informe o ID do usuário que deseja desafiar.");
    const cleaned = token
        .replace(/^<@!?/, "")
        .replace(/>$/, "")
        .replace(/^@/, "")
        .toLowerCase();
    const accounts = centralAccounts.getAllCentralAccounts();
    for (const central of accounts) {
        const linked = (central.platformAccounts || [])
            .filter(account => account.platform === platform);
        const matched = linked.find(account => {
            const platformId = String(account.platformId || "").toLowerCase();
            const username = String(account.username || "").replace(/^@/, "").toLowerCase();
            if (platformId === cleaned || username === cleaned) return true;
            if (platform === "whatsapp") {
                const tokenDigits = cleaned.replace(/\D/g, "");
                const idDigits = platformId.split("@")[0].replace(/\D/g, "");
                return tokenDigits && tokenDigits === idDigits;
            }
            return false;
        });
        if (matched) return { central, platformId: matched.platformId, account: matched };
    }
    throw new Error("Não encontrei uma Conta Central vinculada a esse usuário nesta plataforma.");
}

function currentScope(message) {
    return battleStore.getBattleScope(message);
}

async function buildActionMessage(message, battle, store, events, catalog = null) {
    return makeBattlePayload(message, battle, store, events, catalog);
}

function makeNoticePayload(message, title, lines) {
    const body = lines.join("\n");
    if (message.platform === "discord") {
        return {
            embed: {
                color: 0x2787d4,
                title,
                description: escapeMarkdown(body)
            }
        };
    }
    if (message.platform === "telegram") {
        return {
            text: `<b>${escapeHtml(title)}</b>\n\n${escapeHtml(body)}`,
            parse_mode: "HTML"
        };
    }
    return { text: `*${title}*\n\n${body}` };
}

function encodeTeamIds(ids) {
    return ids.length ? ids.map(id => Number(id).toString(36)).join(",") : "-";
}

function decodeTeamIds(value) {
    if (!value || value === "-") return [];
    return value.split(",").map(token => {
        const id = Number.parseInt(token, 36);
        if (!Number.isSafeInteger(id) || id < 0) {
            throw new Error("A seleção da equipe expirou. Execute o comando equipe novamente.");
        }
        return id;
    });
}

function makeInitialCharacterGuide(message) {
    const prefix = getCommandPrefix(message);
    const lines = [
        "Você ainda não possui personagens para montar uma equipe.",
        `1. Abra ${prefix}catalogo e escolha uma base.`,
        "2. Abra o card de um personagem comum e escolha-o como personagem inicial.",
        `3. Volte aqui e use ${prefix}equipe <id> para formar sua equipe.`
    ];
    const choices = [{
        id: "catalogo:page:1",
        label: "📚 Abrir catálogo",
        style: ButtonStyle.Success
    }];
    if (message.platform === "discord") {
        return {
            embed: {
                color: 0x7c5ce7,
                title: "🎁 Primeiro, escolha seu personagem",
                description: escapeMarkdown(lines.join("\n"))
            },
            ...makeButtons(message.platform, choices)
        };
    }
    if (message.platform === "telegram") {
        return {
            text: `<b>🎁 Primeiro, escolha seu personagem</b>\n\n${lines.map(escapeHtml).join("\n")}`,
            parse_mode: "HTML",
            ...makeButtons(message.platform, choices)
        };
    }
    return { text: `*🎁 Primeiro, escolha seu personagem*\n\n${lines.join("\n")}` };
}

function makeTeamWizardPayload(message, profile, catalog, selectedIds, page = 1) {
    const prefix = getCommandPrefix(message);
    const owned = profile.characters
        .map(save => ({
            save,
            character: catalog.personagens.find(entry => entry.id === save.characterId)
        }))
        .filter(entry => entry.character);
    const ownedIds = new Set(owned.map(entry => entry.character.id));
    const selected = selectedIds.filter(id => ownedIds.has(id)).slice(0, 3);
    const pageSize = 20;
    const totalPages = Math.max(1, Math.ceil(owned.length / pageSize));
    const currentPage = Math.max(1, Math.min(Number(page) || 1, totalPages));
    const pageCharacters = owned.slice((currentPage - 1) * pageSize, currentPage * pageSize);
    const selectedLines = selected.length
        ? selected.map((id, index) => {
            const character = catalog.personagens.find(entry => entry.id === id);
            return `${index + 1}. ${id} · ${character?.nome || "Personagem"}`;
        })
        : ["Nenhum personagem selecionado."];
    const lines = [
        "Toque/clique nos personagens para adicionar ou remover da equipe.",
        "A ordem selecionada é mantida; você pode escolher até 3.",
        `Selecionados (${selected.length}/3):`,
        ...selectedLines,
        `Página ${currentPage}/${totalPages}.`
    ];
    const choices = pageCharacters
        .filter(({ character }) => selected.length < 3 || selected.includes(character.id))
        .map(({ character }) => {
            const selectedIndex = selected.indexOf(character.id);
            const marker = selectedIndex >= 0
                ? ["1️⃣", "2️⃣", "3️⃣"][selectedIndex]
                : "➕";
            return {
                id: `equipe:pick:${character.id.toString(36)}:${encodeTeamIds(selected)}:${currentPage}`,
                label: `${marker} ${character.id} · ${character.nome}`,
                style: selectedIndex >= 0 ? ButtonStyle.Success : ButtonStyle.Primary
            };
        });
    if (currentPage > 1) {
        choices.push({
            id: `equipe:page:${currentPage - 1}:${encodeTeamIds(selected)}`,
            label: "⬅️ Anterior",
            style: ButtonStyle.Secondary
        });
    }
    if (currentPage < totalPages) {
        choices.push({
            id: `equipe:page:${currentPage + 1}:${encodeTeamIds(selected)}`,
            label: "Próxima ➡️",
            style: ButtonStyle.Secondary
        });
    }
    if (selected.length) {
        choices.push({
            id: `equipe:save:${encodeTeamIds(selected)}`,
            label: `✅ Salvar equipe (${selected.length}/3)`,
            style: ButtonStyle.Success
        });
    }

    if (message.platform === "discord") {
        return {
            embed: {
                color: 0x2787d4,
                title: "🧩 Monte sua equipe RPG",
                description: escapeMarkdown(lines.join("\n")),
                footer: { text: "Sua formação é salva na Conta Central." }
            },
            ...makeButtons(message.platform, choices)
        };
    }
    if (message.platform === "telegram") {
        return {
            text: `<b>🧩 MONTE SUA EQUIPE RPG</b>\n\n${lines.map(escapeHtml).join("\n")}`,
            parse_mode: "HTML",
            ...makeButtons(message.platform, choices)
        };
    }
    return {
        text: [
            "*🧩 MONTE SUA EQUIPE RPG*",
            "",
            ...lines,
            "",
            "Para salvar pelo WhatsApp, informe os IDs em ordem:",
            `${prefix}equipe <id1> [id2] [id3]`,
            `Veja seus personagens com ${prefix}meus_personagens.`
        ].join("\n")
    };
}

async function sendPublicUpdate(message, battle, store, events = [], catalog = null) {
    const payload = await buildActionMessage(message, battle, store, events, catalog);
    if (message.platform === "discord") {
        return send.text(
            battle.platform,
            battle.chatId,
            battle.threadId,
            payload.text || payload.embed.description,
            {
                embed: payload.embed,
                components: payload.components || [],
                ...(Array.isArray(payload.files) && payload.files.length ? { files: payload.files } : {}),
                ...(payload.text ? { content: payload.text } : {}),
                ...(payload.allowedMentions ? { allowedMentions: payload.allowedMentions } : {})
            }
        );
    }
    const imageOptions = message.platform === "telegram"
        ? {
            parse_mode: payload.parse_mode || "HTML",
            ...(payload.reply_markup ? { reply_markup: payload.reply_markup } : {})
        }
        : payload.mentions?.length
            ? { mentions: payload.mentions }
            : undefined;
    return send.image(
        battle.platform,
        battle.chatId,
        battle.threadId,
        payload.image,
        payload.caption || payload.text,
        imageOptions
    );
}

async function executeAction(message, action, args = []) {
    const { rpgAccounts, rpgGroupStore, central, store } = getStores(message);
    if (rpgGroupStore && !rpgGroupStore.isEnabled(message)) {
        throw new Error("O RPG está desativado neste grupo/servidor.");
    }
    const scope = currentScope(message);
    const profileScopeId = rpgGroupStore
        ? rpgGroupStore.getGroupKey(message)
        : `${economy.getScope(message).platform}:${economy.getScope(message).id}`;
    const catalog = catalogStore.readCatalog();
    if (action === "team") {
        const profile = rpgAccounts.getRpgProfile(central.id);
        if (!profile.characters.length) return message.reply(makeInitialCharacterGuide(message));
        if (!args.length) {
            const payload = await makeCurrentTeamPayload(message, profile, catalog);
            return message.reply(payload);
        }
        const teamIds = await store.setTeam(central.id, args, catalog, profileScopeId);
        const previewProfile = { ...profile, teamCharacterIds: teamIds };
        return message.reply(await makeCurrentTeamPayload(
            message,
            previewProfile,
            catalog,
            { saved: true }
        ));
    }

    if (action === "challenge") {
        const identifier = getChallengeTargetIdentifier(message, args);
        const target = findTargetCentral(centralAccounts, message.platform, identifier);
        const challenge = store.createChallenge({
            message,
            centralId: central.id,
            centralName: central.name,
            opponentCentralId: target.central.id,
            opponentPlatformId: target.platformId,
            opponentName: target.central.name || target.account.displayName || target.account.username,
            catalog
        });
        return message.reply(await makeChallengePayload(message, challenge, catalog));
    }

    if (action === "accept") {
        const challengeId = args[0] || store.data.challenges.find(challenge =>
            challenge.platform === message.platform &&
            challenge.scopeId === scope.id &&
            challenge.opponent.centralId === central.id
        )?.id;
        if (!challengeId) throw new Error("Não há desafio pendente para você neste grupo.");
        const battle = await store.acceptChallenge({
            challengeId,
            message,
            centralId: central.id,
            centralName: central.name,
            catalog
        });
        return message.reply(await makeBattlePayload(message, battle, store, [
            ...getMoveProgressEvents(message, battle),
            `${battle.players[battle.roundStartSide].team[battle.roundOrder[0].characterIndex].name} começa por ter maior agilidade.`
        ], catalog));
    }

    if (action === "decline") {
        const challengeId = args[0] || store.data.challenges.find(challenge =>
            challenge.platform === message.platform &&
            challenge.scopeId === scope.id &&
            challenge.opponent.centralId === central.id
        )?.id;
        if (!challengeId) throw new Error("Não há desafio pendente para você neste grupo.");
        const challenge = store.declineChallenge({
            challengeId,
            message,
            centralId: central.id
        });
        return message.reply(makeNoticePayload(message, "❌ Desafio recusado", [
            `${challenge.opponent.name} recusou o desafio de ${challenge.challenger.name}.`
        ]));
    }

    if (action === "status") {
        const battle = store.getBattleForPlayer(central.id, message.platform, scope.id);
        if (!battle) {
            const pending = store.data.challenges.filter(challenge =>
                challenge.platform === message.platform &&
                challenge.scopeId === scope.id &&
                [challenge.challenger.centralId, challenge.opponent.centralId].includes(central.id)
            );
            return message.reply(makeNoticePayload(message, "📋 Status da batalha", pending.length
                ? pending.map(challenge =>
                    `Desafio ${challenge.id}: ${challenge.challenger.name} → ${challenge.opponent.name}`
                )
                : ["Você não tem batalha ativa nem desafios pendentes neste grupo."]));
        }
        return message.reply(await makeBattlePayload(message, battle, store, [], catalog));
    }

    if (action === "attack") {
        const battle = store.getBattleForPlayer(central.id, message.platform, scope.id);
        if (!battle) throw new Error("Você não tem uma batalha ativa neste grupo.");
        const requestedMove = args.join(" ").trim();
        if (!requestedMove) throw new Error(`Informe o nome ou ID do golpe: ${getCommandPrefix(message)}ataque <nome ou id> [alvo].`);
        let targetIndex = null;
        let moveRequest = requestedMove;
        if (args.length > 1 && /^\d+$/.test(args[args.length - 1])) {
            const parsedTarget = Number(args[args.length - 1]);
            const moveWithoutTarget = args.slice(0, -1).join(" ").trim();
            const moveByFullRequest = catalog.golpes.find(move =>
                move.nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase() ===
                requestedMove.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
            );
            if (!moveByFullRequest && !/^\d+$/.test(requestedMove)) {
                moveRequest = moveWithoutTarget;
                targetIndex = parsedTarget;
            }
        }
        const numericId = /^\d+$/.test(moveRequest) ? Number(moveRequest) : null;
        const matchingMoves = catalog.golpes.filter(move =>
            move.nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase() ===
            moveRequest.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
        );
        if (numericId === null && matchingMoves.length > 1) {
            throw new Error("Há mais de um golpe com esse nome. Use o ID do golpe.");
        }
        const moveId = numericId ?? matchingMoves[0]?.id;
        if (moveId === undefined) throw new Error(`Não encontrei o golpe "${moveRequest}".`);
        const outcome = await store.attack({
            battleId: battle.id,
            centralId: central.id,
            moveId,
            targetIndex
        });
        if (outcome.expired) {
            return message.reply(makeNoticePayload(message, "⏰ Turno expirado", [
                "Seu turno expirou e a batalha foi encerrada."
            ]));
        }
        return message.reply(await makeBattlePayload(message, outcome.battle, store, outcome.events, catalog));
    }

    if (action === "surrender") {
        const battle = store.getBattleForPlayer(central.id, message.platform, scope.id);
        if (!battle) throw new Error("Você não tem uma batalha ativa neste grupo.");
        const completed = await store.surrender({ battleId: battle.id, centralId: central.id });
        return message.reply(await makeBattlePayload(message, completed, store, [
            `${central.name || message.displayName || "Um jogador"} desistiu.`
        ], catalog));
    }

    throw new Error("Comando de batalha desconhecido.");
}

async function execute(message, action) {
    try {
        return await executeAction(message, action, message.args || []);
    } catch (error) {
        const errorMessage = String(error?.message || error);
        let context = "battle";
        if (/equipe configurada/.test(errorMessage)) context = "noTeam";
        else if (action === "team") context = "team";
        else if (action === "challenge") context = "challenge";
        return message.reply(makeRpgErrorPayload(message, error, context));
    }
}

async function handleWhatsAppTurnInput(message) {
    const selection = String(message.text || "").trim();
    if (message.platform !== "whatsapp" || !/^\d+(?:\s+\d+)?$/.test(selection)) return false;
    if (!message.functions?.rpgBattle && !global.rpgBattle) return false;

    try {
        const { central, rpgGroupStore, store } = getStores(message);
        if (rpgGroupStore && !rpgGroupStore.isEnabled(message)) return false;
        const scope = currentScope(message);
        const battle = store.getBattleForPlayer(central.id, message.platform, scope.id);
        if (!battle) return false;

        const turn = store.getTurnState(battle);
        if (turn.actor.player.centralId !== central.id) return false;

        const [moveSelection, targetSelection] = selection.split(/\s+/);
        if (moveSelection === "0") {
            const completed = await store.surrender({
                battleId: battle.id,
                centralId: central.id
            });
            await sendPublicUpdate(message, completed, store, [
                `${central.name || message.displayName || "Um jogador"} desistiu.`
            ], catalogStore.readCatalog());
            return true;
        }

        const moves = turn.availableMoves.slice(0, 24);
        const selectedMove = moves[Number(moveSelection) - 1];
        if (!selectedMove) {
            const validChoices = moves.length
                ? `Informe um número de 1 a ${moves.length} ou 0 para desistir.`
                : "Não há golpes disponíveis; informe 0 para desistir.";
            await message.reply(makeNoticePayload(message, "❌ Ação inválida", [validChoices]));
            return true;
        }

        const outcome = await store.attack({
            battleId: battle.id,
            centralId: central.id,
            moveId: selectedMove.id,
            targetIndex: targetSelection ? Number(targetSelection) : null
        });
        if (outcome.expired) {
            await message.reply(makeNoticePayload(message, "⏰ Turno expirado", [
                "Seu turno expirou e a batalha foi encerrada."
            ]));
            return true;
        }
        await sendPublicUpdate(message, outcome.battle, store, outcome.events, catalogStore.readCatalog());
        return true;
    } catch (error) {
        console.error("[rpgBattle] Falha ao processar seleção numérica do WhatsApp:", error);
        await message.reply(makeRpgErrorPayload(message, error, "battle"));
        return true;
    }
}

async function handleInteraction(interaction) {
    const componentId = String(interaction.customId || interaction.callbackQuery?.data || "");
    const [prefix, action, battleId, value, pageValue] = componentId.split(":");
    const teamActions = ["pick", "page", "save", "open"];
    if (prefix !== "equipe" ||
        (!teamActions.includes(action) &&
            !["accept", "decline", "attack", "target", "surrender"].includes(action))) {
        return false;
    }
    const message = interaction[COMPONENT_CONTEXT];
    if (!message) return true;

    let acknowledged = false;
    const acknowledge = async (text = null) => {
        if (interaction.callbackQuery) {
            acknowledged = true;
            return interaction.answerCbQuery(
                text || undefined,
                text ? { show_alert: true } : undefined
            );
        }
        if (!interaction.deferred && !interaction.replied) {
            const result = await interaction.deferUpdate();
            acknowledged = true;
            return result;
        }
        acknowledged = true;
        return undefined;
    };
    try {
        const { central, rpgAccounts, rpgGroupStore, store } = getStores(message);
        if (rpgGroupStore && !rpgGroupStore.isEnabled(message)) {
            throw new Error("O RPG está desativado neste grupo/servidor.");
        }
        const catalog = catalogStore.readCatalog();
        if (teamActions.includes(action)) {
            const profile = rpgAccounts.getRpgProfile(central.id);
            if (action === "save") {
                const selected = decodeTeamIds(battleId);
                if (!selected.length) throw new Error("Selecione ao menos um personagem para salvar a equipe.");
                const profileScopeId = rpgGroupStore
                    ? rpgGroupStore.getGroupKey(message)
                    : `${economy.getScope(message).platform}:${economy.getScope(message).id}`;
                const teamIds = await store.setTeam(central.id, selected, catalog, profileScopeId);
                const members = teamIds.map(id => {
                    const character = catalog.personagens.find(entry => entry.id === id);
                    return `${id} · ${character?.nome || "Personagem"}`;
                });
                const payload = makeNoticePayload(message, "✅ Equipe RPG salva", members);
                if (interaction.callbackQuery) {
                    await acknowledge();
                    await interaction.editMessageText(payload.text, {
                        parse_mode: payload.parse_mode,
                        reply_markup: { inline_keyboard: [] }
                    });
                } else {
                    acknowledged = true;
                    await interaction.update({
                        content: null,
                        embeds: [payload.embed],
                        components: []
                    });
                }
                return true;
            }

            let selected;
            let page;
            if (action === "open") {
                selected = profile.teamCharacterIds || [];
                page = 1;
            } else if (action === "pick") {
                selected = decodeTeamIds(value);
                page = pageValue;
                const characterId = Number.parseInt(battleId, 36);
                if (!Number.isSafeInteger(characterId) ||
                    !profile.characters.some(save => save.characterId === characterId)) {
                    throw new Error("Esse personagem não pertence à sua conta.");
                }
                selected = selected.filter(id =>
                    profile.characters.some(save => save.characterId === id)
                );
                if (selected.includes(characterId)) {
                    selected = selected.filter(id => id !== characterId);
                } else if (selected.length >= 3) {
                    throw new Error("A equipe aceita até 3 personagens. Remova um antes de adicionar outro.");
                } else {
                    selected.push(characterId);
                }
            } else {
                selected = decodeTeamIds(value);
                page = battleId;
            }
            const payload = profile.characters.length
                ? makeTeamWizardPayload(message, profile, catalog, selected, page)
                : makeInitialCharacterGuide(message);
            if (interaction.callbackQuery) {
                await acknowledge();
                await interaction.editMessageText(payload.text, {
                    parse_mode: payload.parse_mode,
                    reply_markup: payload.reply_markup || { inline_keyboard: [] }
                });
            } else {
                acknowledged = true;
                await interaction.update({
                    content: null,
                    embeds: [payload.embed],
                    components: payload.components || []
                });
            }
            return true;
        }
        if (action === "accept") {
            const battle = await store.acceptChallenge({
                challengeId: battleId,
                message,
                centralId: central.id,
                centralName: central.name,
                catalog
            });
            await acknowledge();
            await sendPublicUpdate(message, battle, store, [
                ...getMoveProgressEvents(message, battle),
                `${battle.players[battle.roundStartSide].team[battle.roundOrder[0].characterIndex].name} começa por ter maior agilidade.`
            ], catalog);
            return true;
        }
        if (action === "decline") {
            const challenge = store.declineChallenge({
                challengeId: battleId,
                message,
                centralId: central.id
            });
            await acknowledge();
            await send.text(
                message.platform,
                message.chatId,
                message.threadId,
                `${challenge.opponent.name} recusou o desafio de ${challenge.challenger.name}.`
            );
            return true;
        }
        const scope = currentScope(message);
        const battle = store.getBattleForPlayer(central.id, message.platform, scope.id);
        if (!battle || battle.id !== battleId) throw new Error("Esta batalha não está ativa para você.");
        if (action === "attack") {
            const turn = store.getTurnState(battle);
            if (turn.actor.player.centralId !== central.id) {
                throw new Error("Ainda não é o turno da sua equipe.");
            }
            const moveId = Number(value);
            if (!Number.isSafeInteger(moveId) || !turn.availableMoves.some(move => move.id === moveId)) {
                throw new Error("Esse golpe não está disponível neste turno.");
            }
            const selectedMove = turn.availableMoves.find(move => move.id === moveId);
            if (selectedMove.tipoAcao === "concentrar") {
                const outcome = await store.attack({
                    battleId,
                    centralId: central.id,
                    moveId
                });
                if (outcome.expired) throw new Error("Seu turno expirou e a batalha foi encerrada.");
                await acknowledge();
                await sendPublicUpdate(message, outcome.battle, store, outcome.events, catalog);
                return true;
            }
            const payload = makeTargetSelectionPayload(message, battle, store, moveId);
            if (interaction.callbackQuery) {
                await acknowledge();
                if (typeof interaction.editMessageCaption === "function") {
                    await interaction.editMessageCaption(payload.caption, {
                        parse_mode: payload.parse_mode,
                        reply_markup: payload.reply_markup
                    });
                } else {
                    await interaction.editMessageText(payload.text, {
                        parse_mode: payload.parse_mode,
                        reply_markup: payload.reply_markup
                    });
                }
            } else {
                acknowledged = true;
                await interaction.update({
                    content: null,
                    embeds: [payload.embed],
                    components: payload.components
                });
            }
            return true;
        }
        if (action === "target") {
            const selectedTarget = Number(interaction.values?.[0] ?? pageValue);
            if (!Number.isSafeInteger(selectedTarget) || selectedTarget < 0) {
                throw new Error("Selecione um alvo válido.");
            }
            const outcome = await store.attack({
                battleId,
                centralId: central.id,
                moveId: value,
                targetIndex: selectedTarget || null
            });
            if (outcome.expired) throw new Error("Seu turno expirou e a batalha foi encerrada.");
            await acknowledge();
            await sendPublicUpdate(message, outcome.battle, store, outcome.events, catalog);
            return true;
        }
        const completed = await store.surrender({ battleId, centralId: central.id });
        await acknowledge();
        await sendPublicUpdate(message, completed, store, [
            `${central.name || message.displayName || "Um jogador"} desistiu.`
        ], catalog);
        return true;
    } catch (error) {
        if (interaction.callbackQuery && !acknowledged) {
            await interaction.answerCbQuery(error.message.slice(0, 180), { show_alert: true });
            acknowledged = true;
        }
        const payload = makeRpgErrorPayload(message, error, "battle");
        if (interaction.callbackQuery && message.platform === "telegram") {
            if (typeof interaction.telegram?.sendMessage === "function") {
                const options = {
                    parse_mode: payload.parse_mode,
                    reply_markup: payload.reply_markup
                };
                if (message.threadId) options.message_thread_id = message.threadId;
                await interaction.telegram.sendMessage(message.chatId, payload.text, options);
            } else {
                console.error("[rpgBattle] Não foi possível publicar os comandos de ajuda:", error);
            }
        } else if (interaction.callbackQuery) {
            console.error("[rpgBattle] Ação processada, mas não foi possível publicar o resultado:", error);
        } else {
            const response = {
                content: payload.text,
                ...(payload.embed ? { embeds: [payload.embed] } : {}),
                components: payload.components || [],
                ephemeral: true
            };
            if (interaction.deferred || interaction.replied) {
                await interaction.followUp(response);
            } else {
                await interaction.reply(response);
            }
        }
        return true;
    }
}

module.exports = {
    execute,
    executeAction,
    handleWhatsAppTurnInput,
    handleInteraction,
    _internals: {
        makeChallengePayload,
        makeBattlePayload,
        getMoveProgressEvents,
        findTargetCentral,
        getChallengeTargetIdentifier,
        challengeMention,
        makeNoticePayload,
        makeInitialCharacterGuide,
        makeCurrentTeamPayload,
        makeTeamWizardPayload,
        makeTargetSelectionPayload,
        encodeTeamIds,
        decodeTeamIds,
        sendPublicUpdate
    }
};
