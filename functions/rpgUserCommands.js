const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    EmbedBuilder,
    StringSelectMenuBuilder
} = require("discord.js");
const catalogStore = require("./rpgMaker");
const rpgPlayer = require("./rpgPlayer");
const xp = require("./xp");
const config = require("./config");
const makeRpgErrorPayload = require("./rpgErrorPayload");

const COMPONENT_CONTEXT = Symbol.for("satbot.componentMessageContext");
const CARD_WIDTH = 1200;
const CARD_HEIGHT = 675;
const PORTRAIT_WIDTH = 420;
const PORTRAIT_HEIGHT = 555;
const BASE_PAGE_SIZE = 10;
const CHARACTER_PAGE_SIZE = 20;
const RARITY_COLORS = Object.freeze({
    comum: "#b9d5e8",
    incomum: "#68d391",
    raro: "#67b7ff",
    epico: "#bd8cff",
    lendario: "#f4c66b"
});
const DECORATIVE_STAT_BARS = Object.freeze({
    hp: { color: "#f07178", width: 218 },
    mana: { color: "#63b9ff", width: 184 },
    stamina: { color: "#63d6a0", width: 202 },
    agilidade: { color: "#b18aff", width: 158 }
});

function getCommandPrefix(message) {
    return String(message?.prefix || config.getPrefix());
}

function getStores(message) {
    const centralAccounts = message.functions?.centralAccounts || global.centralAccounts;
    if (!centralAccounts || typeof centralAccounts.findByPlatform !== "function") {
        throw new Error("O sistema de Contas Centrais não está disponível.");
    }
    const central = centralAccounts.findByPlatform(message.platform, message.userId);
    if (!central) throw new Error("Não encontrei sua Conta Central. Tente novamente em instantes.");
    const rpgGroupStore = message.functions?.rpgGroupStore || global.rpgGroupStore;
    const rpgAccounts = rpgGroupStore
        ? rpgGroupStore.forScope(rpgGroupStore.getGroupKey(message))
        : centralAccounts;
    return { centralAccounts, rpgAccounts, rpgGroupStore, central };
}

function escapeXml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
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

function fitText(value, maxLength) {
    const characters = Array.from(String(value ?? ""));
    if (characters.length <= maxLength) return characters.join("");
    return `${characters.slice(0, maxLength - 1).join("")}…`;
}

function getCatalogEntries(character, catalog) {
    const moveIds = character.podeClonarGolpes
        ? [character.golpeClonagemId]
        : character.golpesPermanentes;
    const entries = moveIds.map(id => catalog.golpes.find(move => move.id === id)).filter(Boolean);
    if (character.respawnLevel !== null && character.respawnLevel !== undefined) {
        entries.push({
            nome: character.respawnName || "Respawn",
            nivelDesbloqueio: character.respawnLevel,
            tipo: "respawn"
        });
    }
    return entries.sort((left, right) => left.nivelDesbloqueio - right.nivelDesbloqueio);
}

function getDisplayedCatalogEntries(character, catalog, limit = 4) {
    const entries = getCatalogEntries(character, catalog);
    if (entries.length <= limit) return entries;
    const respawn = entries.find(entry => entry.tipo === "respawn");
    const displayed = entries.slice(0, limit);
    if (respawn && !displayed.includes(respawn)) {
        displayed[limit - 1] = respawn;
        displayed.sort((left, right) => left.nivelDesbloqueio - right.nivelDesbloqueio);
    }
    return displayed;
}

function getCharacterImagePath(character) {
    if (!Array.isArray(character.media) || character.media.length === 0) return null;
    const file = character.media?.[0]?.file;
    if (typeof file !== "string" || path.basename(file) !== file) {
        throw new Error(`A imagem do personagem ${character.id} tem uma referência inválida.`);
    }
    const imagePath = path.resolve(catalogStore.MEDIA_DIR, file);
    const mediaRoot = `${path.resolve(catalogStore.MEDIA_DIR)}${path.sep}`;
    if (!imagePath.startsWith(mediaRoot)) {
        throw new Error(`A imagem do personagem ${character.id} está fora da pasta de mídias.`);
    }
    return imagePath;
}

function renderStatCard(label, value, key, left, top, baseValue = null) {
    const bar = DECORATIVE_STAT_BARS[key];
    const hasGrowth = Number.isFinite(baseValue);
    const currentValue = Math.max(0, Number(value) || 0);
    const normalizedBase = Math.max(0, Number(baseValue) || 0);
    const baseWidth = hasGrowth
        ? currentValue > 0
            ? Math.round(232 * Math.min(normalizedBase, currentValue) / currentValue)
            : 0
        : bar.width;
    const growthWidth = hasGrowth && currentValue > normalizedBase
        ? Math.max(0, 232 - baseWidth)
        : 0;
    const growthValue = hasGrowth ? Math.max(0, currentValue - normalizedBase) : 0;
    return `<rect x="${left}" y="${top}" width="276" height="86" rx="16" fill="#21172c" stroke="#674b88"/>
<text x="${left + 22}" y="${top + 29}" fill="#c6a9f5" font-family="Arial,Segoe UI,sans-serif" font-size="13px" font-weight="800" letter-spacing="1">${label}</text>
<rect x="${left + 22}" y="${top + 43}" width="232" height="10" rx="5" fill="#3a2a4b"/>
<rect x="${left + 22}" y="${top + 43}" width="${baseWidth}" height="10" rx="5" fill="${bar.color}"/>
${growthWidth ? `<rect x="${left + 22 + baseWidth}" y="${top + 43}" width="${growthWidth}" height="10" fill="#3b82f6"/>` : ""}
<text x="${left + 22}" y="${top + 78}" fill="#f2f8ff" font-family="Arial,Segoe UI,sans-serif" font-size="25px" font-weight="800">${escapeXml(value)}</text>
${hasGrowth ? `<text x="${left + 254}" y="${top + 77}" fill="#a9c5d8" font-family="Arial,Segoe UI,sans-serif" font-size="12px" font-weight="700" text-anchor="end">BASE ${escapeXml(normalizedBase)} <tspan fill="#60a5fa">+${escapeXml(growthValue)}</tspan></text>` : ""}`;
}

async function renderCharacterCard(character, catalog, imageBuffer = null, stats = character, ownedCharacter = null) {
    const imagePath = getCharacterImagePath(character);
    const portraitSource = imageBuffer || (imagePath
        ? await fs.promises.readFile(imagePath)
        : Buffer.from(`<svg width="${PORTRAIT_WIDTH}" height="${PORTRAIT_HEIGHT}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="placeholder" x2="1" y2="1"><stop stop-color="#674b88"/><stop offset="1" stop-color="#17121f"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#placeholder)"/><text x="50%" y="54%" fill="#f3f8ff" font-family="Arial,sans-serif" font-size="96" font-weight="800" text-anchor="middle">${escapeXml(character.nome.slice(0, 1).toLocaleUpperCase())}</text></svg>`));
    const rarityColor = RARITY_COLORS[character.raridade] || RARITY_COLORS.comum;
    const rarity = catalogStore.RARITY_LABELS[character.raridade] || character.raridade;
    const weaknesses = character.fraquezas
        .map(id => catalog.fraquezas.find(entry => entry.id === id)?.nome)
        .filter(Boolean)
        .join(" · ") || "Nenhuma";
    const affinities = (character.afinidades || [])
        .map(id => catalog.fraquezas.find(entry => entry.id === id)?.nome)
        .filter(Boolean)
        .join(" · ") || "Nenhuma";
    const allEntries = getCatalogEntries(character, catalog);
    const entries = getDisplayedCatalogEntries(character, catalog);
    const moveRows = entries.map((move, index) => {
        const top = 504 + index * 29;
        const label = move.tipo === "respawn" ? `↻ ${move.nome}` : move.nome;
        return `<text x="550" y="${top}" fill="#eaf7ff" font-family="Arial,Segoe UI,sans-serif" font-size="17px" font-weight="700">${escapeXml(fitText(label, 29))}</text>
<text x="1105" y="${top}" fill="#93b9d2" font-family="Arial,Segoe UI,sans-serif" font-size="14px" font-weight="700" text-anchor="end">NÍVEL ${escapeXml(move.nivelDesbloqueio)}</text>`;
    }).join("");
    const additionalEntries = allEntries.length - entries.length;
    const extraMoves = additionalEntries > 0
        ? `<text x="550" y="615" fill="#93b9d2" font-family="Arial,Segoe UI,sans-serif" font-size="13px">+ ${additionalEntries} entrada(s)</text>`
        : "";
    const levelLabel = ownedCharacter ? `NÍVEL ${ownedCharacter.level} · ` : "";
    const identityLabel = `${levelLabel}BASE: ${fitText(character.base || "Sem base", 24)} · SEXO: ${catalogStore.SEX_LABELS[character.sexo] || character.sexo}`;
    const cardFooter = ownedCharacter
        ? `PERSONAGEM DO JOGADOR · NÍVEL ${ownedCharacter.level}`
        : character.raridade === "comum"
            ? "ELEGÍVEL COMO PERSONAGEM INICIAL"
            : "PERSONAGEM DO CATÁLOGO GLOBAL";
    const svg = `<svg width="${CARD_WIDTH}" height="${CARD_HEIGHT}" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}" xmlns="http://www.w3.org/2000/svg">
<defs>
  <linearGradient id="card-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#674b88"/><stop offset=".58" stop-color="#17121f"/><stop offset="1" stop-color="#30243e"/></linearGradient>
  <linearGradient id="card-panel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#30243e"/><stop offset="1" stop-color="#17121f"/></linearGradient>
  <radialGradient id="ice-glow"><stop offset="0" stop-color="#a855f7" stop-opacity=".22"/><stop offset="1" stop-color="#a855f7" stop-opacity="0"/></radialGradient>
</defs>
<rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" fill="url(#card-bg)"/>
<circle cx="1110" cy="55" r="330" fill="url(#ice-glow)"/>
<circle cx="35" cy="650" r="260" fill="#a855f7" opacity=".16"/>
<rect x="22" y="22" width="1156" height="631" rx="32" fill="#100b17" opacity=".76"/>
<rect x="34" y="34" width="1132" height="607" rx="28" fill="url(#card-panel)" stroke="#674b88" stroke-opacity=".7" stroke-width="2"/>
<rect x="482" y="66" width="2" height="535" fill="#c6a9f5" opacity=".28"/>
<text x="535" y="88" fill="${rarityColor}" font-family="Arial,Segoe UI,sans-serif" font-size="15px" font-weight="800" letter-spacing="2">NÍVEL DE RARIDADE: ${escapeXml(String(rarity).toUpperCase())}</text>
<text x="535" y="153" fill="#f3f8ff" font-family="Arial,Segoe UI,sans-serif" font-size="45px" font-weight="800">${escapeXml(fitText(character.nome, 25))}</text>
<text x="535" y="200" fill="#c6a9f5" font-family="Arial,Segoe UI,sans-serif" font-size="13px" font-weight="700">${escapeXml(identityLabel)}</text>
<text x="1105" y="200" fill="#c6a9f5" font-family="Arial,Segoe UI,sans-serif" font-size="13px" font-weight="700" text-anchor="end">ID ${escapeXml(character.id)}</text>
<g>
  ${renderStatCard("HP", stats.hp, "hp", 535, 235, ownedCharacter ? character.hp : null)}
  ${renderStatCard("MANA", stats.mana, "mana", 829, 235, ownedCharacter ? character.mana : null)}
  ${renderStatCard("STAMINA", stats.stamina, "stamina", 535, 337, ownedCharacter ? character.stamina : null)}
  ${renderStatCard("AGILIDADE", stats.agilidade, "agilidade", 829, 337, ownedCharacter ? character.agilidade : null)}
</g>
<text x="535" y="457" fill="#c6a9f5" font-family="Arial,Segoe UI,sans-serif" font-size="13px" font-weight="800" letter-spacing="1">FRAQUEZAS</text>
<text x="675" y="457" fill="#eaf7ff" font-family="Arial,Segoe UI,sans-serif" font-size="15px" font-weight="700">${escapeXml(fitText(weaknesses, 24))}</text>
<text x="890" y="457" fill="#c6a9f5" font-family="Arial,Segoe UI,sans-serif" font-size="13px" font-weight="800" letter-spacing="1">AFINIDADES</text>
<text x="1020" y="457" fill="#eaf7ff" font-family="Arial,Segoe UI,sans-serif" font-size="15px" font-weight="700">${escapeXml(fitText(affinities, 14))}</text>
<text x="535" y="484" fill="#c6a9f5" font-family="Arial,Segoe UI,sans-serif" font-size="13px" font-weight="800" letter-spacing="2">GOLPES</text>
${moveRows}
${extraMoves}
<text x="1088" y="635" fill="#90aabe" font-family="Arial,Segoe UI,sans-serif" font-size="12px" font-weight="700" text-anchor="end">${escapeXml(cardFooter)}</text>
</svg>`;
    const portrait = await sharp(portraitSource)
        .rotate()
        .resize(PORTRAIT_WIDTH, PORTRAIT_HEIGHT, { fit: "cover", position: "attention" })
        .png()
        .toBuffer();
    const mask = Buffer.from(
        `<svg width="${PORTRAIT_WIDTH}" height="${PORTRAIT_HEIGHT}" xmlns="http://www.w3.org/2000/svg"><rect width="${PORTRAIT_WIDTH}" height="${PORTRAIT_HEIGHT}" rx="22" fill="white"/></svg>`
    );
    const roundedPortrait = await sharp(portrait)
        .composite([{ input: mask, blend: "dest-in" }])
        .png()
        .toBuffer();
    return sharp(Buffer.from(svg))
        .composite([
            { input: roundedPortrait, left: 52, top: 60 },
            {
                input: Buffer.from(`<svg width="${PORTRAIT_WIDTH + 8}" height="${PORTRAIT_HEIGHT + 8}" xmlns="http://www.w3.org/2000/svg"><rect x="2" y="2" width="${PORTRAIT_WIDTH + 4}" height="${PORTRAIT_HEIGHT + 4}" rx="25" fill="none" stroke="${rarityColor}" stroke-opacity=".9" stroke-width="3"/></svg>`),
                left: 48,
                top: 56
            }
        ])
        .png()
        .toBuffer();
}

function makeCardComponents(
    platform,
    character,
    returnCommand = "rpgcatalogo",
    returnPage = 1,
    allowInitialChoice = false,
    {
        returnBaseIndex = null,
        basesPage = 1,
        returnToBases = false,
        canAscend = false
    } = {}
) {
    const componentCommand = returnCommand === "rpgpersonagens"
        ? "meus_personagens"
        : returnCommand === "rpgcatalogo"
            ? "catalogo"
            : returnCommand;
    const backId = returnBaseIndex !== null
        ? `${componentCommand}:backbase:${returnBaseIndex}:${returnPage}:${basesPage}`
        : returnToBases
            ? `${componentCommand}:basespage:${basesPage}`
            : `${componentCommand}:back:${returnPage}`;
    const chooseId = `catalogo:initial:${character.id}`;
    const ascendId = `meus_personagens:ascend:${character.id}`;
    const backLabel = returnBaseIndex !== null || returnToBases
        ? "Voltar às bases"
        : "Voltar à lista";
    if (platform === "discord") {
        const navigationButtons = [
            new ButtonBuilder()
                .setCustomId(backId)
                .setLabel(backLabel)
                .setStyle(ButtonStyle.Secondary)
        ];
        if (canAscend) {
            navigationButtons.push(new ButtonBuilder()
                .setCustomId(ascendId)
                .setLabel("Usar Ascensão")
                .setStyle(ButtonStyle.Success));
        }
        const components = [
            new ActionRowBuilder().addComponents(...navigationButtons)
        ];
        if (allowInitialChoice) {
            components.push(new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId(chooseId)
                    .setLabel("Escolher como inicial")
                    .setStyle(ButtonStyle.Primary)
            ));
        }
        return { components };
    }
    if (platform === "telegram") {
        const inlineKeyboard = [[{
            text: `⬅️ ${backLabel}`,
            callback_data: backId
        }]];
        if (canAscend) {
            inlineKeyboard[0].push({
                text: "✨ Usar Ascensão",
                callback_data: ascendId
            });
        }
        if (allowInitialChoice) {
            inlineKeyboard.push([{
                text: "🎁 Escolher como inicial",
                callback_data: chooseId
            }]);
        }
        return {
            reply_markup: { inline_keyboard: inlineKeyboard }
        };
    }
    return {};
}

async function sendCharacterCard(message, character, catalog, options = {}) {
    const prefix = getCommandPrefix(message);
    const stats = options.ownedCharacter
        ? rpgPlayer.getCharacterStats(character, options.ownedCharacter)
        : character;
    const image = await renderCharacterCard(character, catalog, null, stats, options.ownedCharacter);
    const returnCommand = options.returnCommand || "rpgcatalogo";
    const returnPage = options.returnPage || 1;
    const allowInitialChoice = options.allowInitialChoice === true;
    const displayReturnCommand = returnCommand === "rpgpersonagens" ? "meus_personagens" : returnCommand;
    const backCommand = options.returnBaseIndex !== undefined && options.returnBaseIndex !== null
        ? `${prefix}catalogo base ${options.returnBaseIndex} ${returnPage}`
        : options.returnToBases
            ? `${prefix}catalogo ${options.basesPage || 1}`
            : `${prefix}${displayReturnCommand} ${returnPage}`;
    let caption = options.caption || formatCharacterCaption(
        message.platform,
        character,
        options.ownedCharacter || null,
        options.ascensao || 0
    );
    if (message.platform === "discord") {
        caption += `\n↩️ **Voltar:** \`${backCommand}\``;
        if (allowInitialChoice) caption += `\n🎁 **Inicial:** \`${prefix}catalogo escolher ${character.id}\``;
        if (options.canAscend) caption += `\n✨ **Ascensão:** \`${prefix}ascensao ${character.id}\``;
    } else if (message.platform === "telegram") {
        caption += `\n↩️ <b>Voltar:</b> <code>${escapeHtml(backCommand)}</code>`;
        if (allowInitialChoice) caption += `\n🎁 <b>Inicial:</b> <code>${escapeHtml(prefix)}catalogo escolher ${character.id}</code>`;
        if (options.canAscend) caption += `\n✨ <b>Ascensão:</b> <code>${escapeHtml(prefix)}ascensao ${character.id}</code>`;
    } else {
        caption += `\n↩️ *Voltar:* \`${backCommand}\``;
        if (allowInitialChoice) caption += `\n🎁 *Inicial:* \`${prefix}catalogo escolher ${character.id}\``;
        if (options.canAscend) caption += `\n✨ *Ascensão:* \`${prefix}ascensao ${character.id}\``;
    }
    const payload = {
        image,
        fileName: `rpg-personagem-${character.id}.png`,
        caption
    };
    if (message.platform === "telegram") payload.parse_mode = "HTML";
    Object.assign(payload, makeCardComponents(
        message.platform,
        character,
        returnCommand,
        returnPage,
        allowInitialChoice,
        options
    ));
    if (typeof message.replyImg !== "function") {
        throw new Error("Este canal não permite enviar cards de personagem.");
    }
    return message.replyImg(payload);
}

function parsePage(args = []) {
    let value = args[0];
    if (normalizeSearch(value) === "pagina" || normalizeSearch(value) === "page") {
        value = args[1];
    }
    if (value === undefined) return 1;
    const page = Number(value);
    if (!Number.isInteger(page) || page < 1) {
        throw new Error("Informe um número de página válido, começando em 1.");
    }
    return page;
}

function makeBasePageComponents(platform, commandName, page, totalPages, pageItems) {
    if (platform === "discord") {
        const rows = [];
        for (let index = 0; index < pageItems.length; index += 5) {
            rows.push(new ActionRowBuilder().addComponents(
                ...pageItems.slice(index, index + 5).map(base =>
                    new ButtonBuilder()
                        .setCustomId(`${commandName}:base:${base.id}:${page}`)
                        .setLabel(`${base.id} · ${fitText(base.name, 70)}`.slice(0, 80))
                        .setStyle(ButtonStyle.Primary)
                )
            ));
        }
        const navigation = [];
        if (page > 1) {
            navigation.push(new ButtonBuilder()
                .setCustomId(`${commandName}:basepage:${page - 1}`)
                .setLabel("Bases anteriores")
                .setStyle(ButtonStyle.Secondary));
        }
        if (page < totalPages) {
            navigation.push(new ButtonBuilder()
                .setCustomId(`${commandName}:basepage:${page + 1}`)
                .setLabel("Mais bases")
                .setStyle(ButtonStyle.Secondary));
        }
        if (navigation.length) rows.push(new ActionRowBuilder().addComponents(...navigation));
        return { components: rows };
    }
    if (platform === "telegram") {
        const keyboard = pageItems.map(base => [{
            text: `${base.id} · ${fitText(base.name, 50)}`.slice(0, 60),
            callback_data: `${commandName}:base:${base.id}:${page}`
        }]);
        const navigation = [];
        if (page > 1) {
            navigation.push({
                text: "⬅️ Bases anteriores",
                callback_data: `${commandName}:basepage:${page - 1}`
            });
        }
        if (page < totalPages) {
            navigation.push({
                text: "Mais bases ➡️",
                callback_data: `${commandName}:basepage:${page + 1}`
            });
        }
        if (navigation.length) keyboard.push(navigation);
        return keyboard.length ? { reply_markup: { inline_keyboard: keyboard } } : {};
    }
    return {};
}

function makePageComponents(platform, commandName, page, totalPages, viewableCharacters = [], catalogContext = null, ownedIds = null) {
    const characterPageId = catalogContext
        ? `${commandName}:characterpage:${catalogContext.baseIndex}:`
        : `${commandName}:page:`;
    const viewId = character => catalogContext
        ? `${commandName}:view:${character.id}:${page}:${catalogContext.baseIndex}:${catalogContext.basesPage}`
        : `${commandName}:view:${character.id}:${page}`;
    const formatButtonLabel = (character, maxLen) => {
        if (ownedIds instanceof Set) {
            const icon = ownedIds.has(character.id) ? "✅" : "🟥";
            return `${icon} ${fitText(character.nome, maxLen)} · #${character.id}`.slice(0, maxLen + 12);
        }
        return `${character.id} · ${fitText(character.nome, maxLen)}`.slice(0, maxLen + 10);
    };
    if (platform === "discord") {
        const rows = [];
        for (let index = 0; index < viewableCharacters.length; index += 5) {
            rows.push(new ActionRowBuilder().addComponents(
                ...viewableCharacters.slice(index, index + 5).map(character =>
                    new ButtonBuilder()
                        .setCustomId(viewId(character))
                        .setLabel(formatButtonLabel(character, 68).slice(0, 80))
                        .setStyle(ButtonStyle.Primary)
                )
            ));
        }
        const navigation = [];
        if (page > 1) {
            navigation.push(new ButtonBuilder()
                .setCustomId(`${characterPageId}${page - 1}${catalogContext ? `:${catalogContext.basesPage}` : ""}`)
                .setLabel("Página anterior")
                .setStyle(ButtonStyle.Secondary));
        }
        if (page < totalPages) {
            navigation.push(new ButtonBuilder()
                .setCustomId(`${characterPageId}${page + 1}${catalogContext ? `:${catalogContext.basesPage}` : ""}`)
                .setLabel("Próxima página")
                .setStyle(ButtonStyle.Secondary));
        }
        if (catalogContext) {
            navigation.push(new ButtonBuilder()
                .setCustomId(`${commandName}:basespage:${catalogContext.basesPage}`)
                .setLabel("Voltar às bases")
                .setStyle(ButtonStyle.Secondary));
        }
        if (navigation.length) rows.push(new ActionRowBuilder().addComponents(...navigation));
        return { components: rows };
    }
    if (platform === "telegram") {
        const keyboard = viewableCharacters.map(character => [{
            text: formatButtonLabel(character, 48).slice(0, 60),
            callback_data: viewId(character)
        }]);
        const navigation = [];
        if (page > 1) {
            navigation.push({
                text: "⬅️ Anterior",
                callback_data: `${characterPageId}${page - 1}${catalogContext ? `:${catalogContext.basesPage}` : ""}`
            });
        }
        if (page < totalPages) {
            navigation.push({
                text: "Próxima ➡️",
                callback_data: `${characterPageId}${page + 1}${catalogContext ? `:${catalogContext.basesPage}` : ""}`
            });
        }
        if (catalogContext) {
            navigation.push({
                text: "⬅️ Voltar às bases",
                callback_data: `${commandName}:basespage:${catalogContext.basesPage}`
            });
        }
        if (navigation.length) keyboard.push(navigation);
        return keyboard.length ? { reply_markup: { inline_keyboard: keyboard } } : {};
    }
    return {};
}

function makePagedResponse({
    platform,
    commandName,
    title,
    items,
    page,
    renderItem,
    renderPage,
    viewableCharacters = [],
    componentBuilder,
    catalogContext,
    ownedIds = null,
    metadata = {},
    emptyMessage,
    pageSize = BASE_PAGE_SIZE
}) {
    const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
    if (page > totalPages) {
        throw new Error(`Essa página não existe. O total disponível é ${totalPages}.`);
    }
    const pageItems = items.slice((page - 1) * pageSize, page * pageSize);
    const lines = renderPage
        ? renderPage(pageItems)
        : pageItems.map(renderItem);
    const text = [
        title,
        `Página ${page}/${totalPages}`,
        "",
        ...(lines.length ? lines : [emptyMessage || "Nenhum personagem encontrado."])
    ].join("\n");
    const buttons = componentBuilder
        ? componentBuilder({ page, totalPages, pageItems })
        : makePageComponents(platform, commandName, page, totalPages, viewableCharacters, catalogContext, ownedIds);
    return { text, title, lines, ...buttons, page, totalPages, ...metadata };
}

function getPageInstructions(platform, commandName, paged, prefix) {
    const { mode = null, baseIndex = null } = paged;
    const catalogCommand = commandName;
    const userCommand = commandName === "rpgpersonagens" ? "meus_personagens" : commandName;
    if (platform === "whatsapp") {
        if (catalogCommand === "rpgcatalogo") {
            if (mode === "characters") {
                return `📄 Página: ${prefix}catalogo base ${baseIndex} <n> · 🎴 Card: ${prefix}personagem <id ou nome> · 📂 Bases: ${prefix}catalogo.`;
            }
            return `📂 Escolher base: ${prefix}catalogo base <número>.`;
        }
        return `Para abrir outra página: ${prefix}${userCommand} <página>. Card: ${prefix}personagem <id>.`;
    }
    if (catalogCommand === "rpgcatalogo") {
        if (mode === "characters") {
            return "✅ Você já tem · 🟥 Ainda não tem · Toque em um personagem para ver o card.";
        }
        return "Toque em uma base para ver os personagens.";
    }
    return "Use os botões para abrir um card ou mudar de página.";
}

function formatPagedLine(line, platform, mode = null) {
    if (!line) return "";
    if (mode === "ownedCharacters") {
        const character = line.match(/^🆔 #(\d+) - (.+)\n📈 Nível (\d+) - ✨ (.+)$/);
        if (character) {
            const [, id, name, level, rarity] = character;
            if (platform === "discord") {
                return `🆔 #${id} - **${escapeMarkdown(name)}**\n📈 Nível **${level}** - ✨ ${escapeMarkdown(rarity)}`;
            }
            if (platform === "telegram") {
                return `🆔 #${id} - <b>${escapeHtml(name)}</b>\n📈 Nível <b>${level}</b> - ✨ ${escapeHtml(rarity)}`;
            }
            return `🆔 #${id} - *${name}*\n📈 Nível *${level}* - ✨ ${rarity}`;
        }
    }
    if (mode === "characters") {
        const character = line.match(/^(✅|🟥) (.+) · 🆔 (\d+) · ✨ (.+)$/);
        if (character) {
            const [, icon, name, id, rarity] = character;
            if (platform === "discord") {
                return `${icon} **${escapeMarkdown(name)}** · 🆔 #${id} · ✨ ${escapeMarkdown(rarity)}`;
            }
            if (platform === "telegram") {
                return `${icon} <b>${escapeHtml(name)}</b> · 🆔 #${id} · ✨ ${escapeHtml(rarity)}`;
            }
            return `${icon} *${name}* · 🆔 #${id} · ✨ ${rarity}`;
        }
    }
    if (mode === "bases") {
        const match = line.match(/^(\d+) · (.+)$/);
        if (match) {
            if (platform === "discord") return `🎬 **Base ${match[1]} · ${escapeMarkdown(match[2])}**`;
            if (platform === "telegram") return `🎬 <b>Base ${match[1]} · ${escapeHtml(match[2])}</b>`;
            return `🎬 *Base ${match[1]}:* ${match[2]}`;
        }
    }
    if (line.startsWith("📂 BASE:")) {
        const base = line.slice("📂 BASE:".length).trim();
        if (platform === "discord") return `**📂 BASE: ${escapeMarkdown(base)}**`;
        if (platform === "telegram") return `<b>📂 BASE: ${escapeHtml(base)}</b>`;
        return `📂 *BASE:* ${base}`;
    }
    if (platform === "discord") return `• ${escapeMarkdown(line)}`;
    if (platform === "telegram") return `• ${escapeHtml(line)}`;
    return `• ${line}`;
}

function formatPagedPayload(message, paged, commandName, notice = "") {
    const platform = message.platform;
    const compactCatalog = commandName === "rpgcatalogo" && paged.mode === "characters";
    const pageLabel = compactCatalog
        ? `📄 ${paged.page}/${paged.totalPages}`
        : `📄 Página ${paged.page}/${paged.totalPages}`;
    const instructions = getPageInstructions(platform, commandName, paged, getCommandPrefix(message));
    const formattedLines = paged.lines.map(line => formatPagedLine(line, platform, paged.mode));
    const listLines = paged.mode === "ownedCharacters"
        ? formattedLines.flatMap((line, index) =>
            index < formattedLines.length - 1 ? [line, ""] : [line]
        )
        : formattedLines;
    if (platform === "discord") {
        const description = [
            `*${pageLabel}*`,
            "",
            ...listLines,
            notice ? `\n${escapeMarkdown(notice)}` : "",
            `\n_${escapeMarkdown(instructions)}_`
        ].join("\n");
        const color = paged.mode === "bases" ? 0x7c5ce7 : paged.mode === "characters" ? 0x2787d4 : 0x28a879;
        return {
            embed: {
                color,
                title: paged.title,
                description: fitText(description, 4000),
                footer: { text: "SatBot RPG · Catálogo global" }
            },
            components: paged.components || []
        };
    }
    if (platform === "telegram") {
        const text = [
            `<b>${escapeHtml(paged.title)}</b>`,
            `<i>${pageLabel}</i>`,
            "",
            ...listLines,
            notice ? `\n<i>${escapeHtml(notice)}</i>` : "",
            `\n<i>${escapeHtml(instructions)}</i>`
        ].join("\n");
        return {
            text: fitText(text, 4000),
            parse_mode: "HTML",
            ...(paged.reply_markup ? { reply_markup: paged.reply_markup } : {})
        };
    }
    return {
        text: [
            `*${paged.title}*`,
            `*${pageLabel}*`,
            "",
            ...listLines,
            notice ? `\n_${notice}_` : "",
            `\n_${instructions}_`
        ].join("\n")
    };
}

function formatSimplePayload(message, title, lines, color = 0x5865f2) {
    if (message.platform === "discord") {
        return {
            embed: {
                color,
                title,
                description: lines.map(line => `• ${escapeMarkdown(line)}`).join("\n"),
                footer: { text: "SatBot RPG · Progresso global" }
            }
        };
    }
    if (message.platform === "telegram") {
        return {
            text: `<b>${escapeHtml(title)}</b>\n\n${lines.map(line => `• ${escapeHtml(line)}`).join("\n")}`,
            parse_mode: "HTML"
        };
    }
    return {
        text: `*${title}*\n\n${lines.map(line => `• ${line}`).join("\n")}`
    };
}

function formatAscensionPayload(message, { points, prefix, result = null }) {
    const title = result ? "✨ ASCENSÃO CONCLUÍDA" : "✨ ASCENSÃO";
    const characterName = result?.characterName || `Personagem ${result?.characterId}`;
    const attributeLines = result ? [
        ["❤️", "HP", "hp"],
        ["🔷", "Mana", "mana"],
        ["🏃", "Stamina", "stamina"],
        ["⚡", "Agilidade", "agilidade"]
    ].map(([icon, label, key]) => {
        const previous = result.previousStats[key];
        const current = result.currentStats[key];
        const increase = current - previous;
        return `${icon} ${label}: ${previous} → ${current} (${increase >= 0 ? "+" : ""}${increase})`;
    }) : [];
    const learnedMoves = result?.learnedMoves || [];
    const pendingMoves = result?.pendingMoves || [];
    const learnedMoveNames = learnedMoves.map(move => move.nome).join(", ") ||
        (result ? "Nenhum golpe novo neste nível." : "");
    const pendingMoveNames = pendingMoves.map(move => move.nome).join(", ");
    const pendingInstruction = `Use ${prefix}golpes ${result?.characterId} para escolher qual golpe substituir.`;

    if (message.platform === "discord") {
        const description = result
            ? [
                `🎴 **${escapeMarkdown(characterName)}** · 🆔 #${result.characterId}`,
                `✨ **${escapeMarkdown(result.rarity)}**`,
                `📈 Nível **${result.previousLevel} → ${result.level}**`
            ].join("\n")
            : [
                "Aprimore um personagem que você possui usando 1 ponto.",
                `**Comando:** \`${prefix}ascensao <id>\``,
                `**IDs:** \`${prefix}meus_personagens\``,
                "Cada nível aumenta os atributos-base em **5%** e pode desbloquear novos golpes.",
                "Você ganha pontos ao subir de nível no RPG do grupo ou receber um personagem repetido na busca."
            ].join("\n");
        return {
            embed: {
                color: 0x9b59b6,
                title,
                description,
                fields: [{
                    name: result ? "📊 Mudança nos atributos" : "✦ Pontos disponíveis",
                    value: result
                        ? attributeLines.map(line => escapeMarkdown(line)).join("\n")
                        : `**${points}** ${points === 1 ? "ponto" : "pontos"}`,
                    inline: !result
                },
                ...(result ? [{
                    name: "✦ Pontos de Ascensão restantes",
                    value: `**${points}** ${points === 1 ? "ponto" : "pontos"}`,
                    inline: true
                }] : []),
                ...(learnedMoveNames ? [{
                    name: "🎓 Golpes desbloqueados",
                    value: escapeMarkdown(learnedMoveNames),
                    inline: false
                }] : []),
                ...(pendingMoveNames ? [{
                    name: "⚠️ Golpes aguardando escolha",
                    value: `${escapeMarkdown(pendingMoveNames)}\n${escapeMarkdown(pendingInstruction)}`,
                    inline: false
                }] : [])
                ],
                footer: { text: "SatBot RPG · Evolua seus personagens" }
            }
        };
    }

    if (message.platform === "telegram") {
        const details = result
            ? [
                `🎴 <b>${escapeHtml(characterName)}</b> · 🆔 <code>${result.characterId}</code>`,
                `✨ <b>${escapeHtml(result.rarity)}</b>`,
                `📈 Nível <b>${result.previousLevel} → ${result.level}</b>`,
                "📊 <b>Mudança nos atributos</b>",
                ...attributeLines.map(line => escapeHtml(line)),
                ...(learnedMoveNames ? [`🎓 <b>Golpes desbloqueados:</b> ${escapeHtml(learnedMoveNames)}`] : []),
                ...(pendingMoveNames
                    ? [`⚠️ <b>Golpes aguardando escolha:</b> ${escapeHtml(pendingMoveNames)}. ${escapeHtml(pendingInstruction)}`]
                    : []),
                `✦ <b>Pontos de Ascensão restantes:</b> ${points}`
            ]
            : [
                "Aprimore um personagem que você possui usando 1 ponto.",
                `🪄 <b>Como usar:</b> <code>${escapeHtml(prefix)}ascensao &lt;id&gt;</code>`,
                `🧙 <b>Seus IDs:</b> <code>${escapeHtml(prefix)}meus_personagens</code>`,
                "📈 Cada nível aumenta os atributos-base em <b>5%</b> e pode desbloquear novos golpes.",
                "🎁 Você ganha pontos ao subir de nível no RPG do grupo ou receber um personagem repetido na busca."
            ];
        return {
            text: [
                `<b>${title}</b>`,
                "━━━━━━━━━━━━━━",
                ...(result ? [] : [`🌟 <b>Pontos disponíveis:</b> ${points}`]),
                "",
                ...details.map(line => `• ${line}`)
            ].join("\n"),
            parse_mode: "HTML"
        };
    }

    const details = result
        ? [
            `🎴 *${characterName}* · 🆔 ${result.characterId}`,
            `✨ *${result.rarity}*`,
            `📈 Nível: *${result.previousLevel} → ${result.level}*`,
            "📊 *Mudança nos atributos:*",
            ...attributeLines,
            ...(learnedMoveNames ? [`🎓 *Golpes desbloqueados:* ${learnedMoveNames}`] : []),
            ...(pendingMoveNames
                ? [`⚠️ *Golpes aguardando escolha:* ${pendingMoveNames}. ${pendingInstruction}`]
                : []),
            `✦ *Pontos de Ascensão restantes:* ${points}`
        ]
        : [
            `🪄 Use *${prefix}ascensao <id>* para evoluir um personagem seu.`,
            `🧙 Consulte seus IDs em *${prefix}meus_personagens*.`,
            "📈 Cada nível aumenta os atributos-base em 5% e pode desbloquear novos golpes.",
            "🎁 Você ganha pontos ao subir de nível no RPG do grupo ou receber um personagem repetido na busca."
        ];
    return {
        text: [
            `*${title}*`,
            "━━━━━━━━━━━━━━",
            ...(result ? [] : [`🌟 *Pontos disponíveis:* ${points}`]),
            "",
            ...details.map(line => `• ${line}`)
        ].join("\n")
    };
}

function makeAscensionResult(save, character, learnedMoves, pendingMoves) {
    const previousLevel = save.level - 1;
    return {
        characterId: save.characterId,
        characterName: character.nome,
        rarity: catalogStore.RARITY_LABELS[character.raridade] || character.raridade,
        previousLevel,
        level: save.level,
        previousStats: rpgPlayer.getCharacterStats(character, {
            ...save,
            level: previousLevel
        }),
        currentStats: rpgPlayer.getCharacterStats(character, save),
        learnedMoves,
        pendingMoves
    };
}

function getMoveManagementData(profile, characterId, catalog) {
    const character = catalog.personagens.find(entry => entry.id === characterId);
    const save = rpgPlayer.getCharacterSave(profile, characterId);
    if (!character || !save) {
        throw new Error("Você não possui esse personagem ou ele não existe mais no catálogo.");
    }
    const knownMoves = save.learnedMoveIds
        .map(id => catalog.golpes.find(move => move.id === id))
        .filter(Boolean);
    const learnableMoves = rpgPlayer.getLearnableMoves(save, character, catalog);
    const forgettableMoves = knownMoves.filter(move =>
        move.podeEsquecer !== false && move.nome !== "Clone Travado"
    );
    return { character, save, knownMoves, learnableMoves, forgettableMoves };
}

function makeMoveManagementControls(message, characterId, data, selectedMoveId = null) {
    if (message.platform === "discord") {
        const rows = [];
        if (selectedMoveId !== null) {
            if (data.forgettableMoves.length) {
                rows.push(new ActionRowBuilder().addComponents(
                    new StringSelectMenuBuilder()
                        .setCustomId(`golpes:forget:${characterId}:${selectedMoveId}`)
                        .setPlaceholder("Escolha qual golpe esquecer")
                        .addOptions(data.forgettableMoves.slice(0, 25).map(move => ({
                            label: `${move.id} · ${fitText(move.nome, 90)}`,
                            value: String(move.id)
                        })))
                ));
            }
        } else if (data.learnableMoves.length) {
            rows.push(new ActionRowBuilder().addComponents(
                new StringSelectMenuBuilder()
                    .setCustomId(`golpes:learn:${characterId}`)
                    .setPlaceholder("Escolha um golpe para aprender")
                    .addOptions(data.learnableMoves.slice(0, 25).map(move => ({
                        label: `${move.id} · ${fitText(move.nome, 90)}`,
                        value: String(move.id)
                    })))
            ));
        }
        rows.push(new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`golpes:show:${characterId}`)
                .setLabel("Atualizar golpes")
                .setStyle(ButtonStyle.Secondary)
        ));
        return { components: rows };
    }

    if (message.platform === "telegram") {
        const keyboard = selectedMoveId !== null
            ? data.forgettableMoves.map(move => [{
                text: `${move.id} · ${fitText(move.nome, 50)}`,
                callback_data: `golpes:forget:${characterId}:${selectedMoveId}:${move.id}`
            }])
            : data.learnableMoves.map(move => [{
                text: `${move.id} · ${fitText(move.nome, 50)}`,
                callback_data: `golpes:learn:${characterId}:${move.id}`
            }]);
        keyboard.push([{
            text: "🔄 Atualizar golpes",
            callback_data: `golpes:show:${characterId}`
        }]);
        return { reply_markup: { inline_keyboard: keyboard } };
    }
    return {};
}

function makeMoveManagementPayload(message, profile, characterId, catalog, options = {}) {
    const data = getMoveManagementData(profile, characterId, catalog);
    const limit = data.character.limiteGolpesAprendidos;
    const limitLabel = limit === null ? "ilimitado" : limit;
    const known = data.knownMoves.map(move => `${move.id} · ${move.nome}`).join(", ") || "nenhum";
    const available = data.learnableMoves.map(move => `${move.id} · ${move.nome}`).join(", ") || "nenhum";
    const selectedMove = options.selectedMoveId === undefined
        ? null
        : data.learnableMoves.find(move => move.id === options.selectedMoveId);
    const noticeLines = options.notice ? [options.notice] : [];

    if (message.platform === "whatsapp") {
        const canReplace = data.forgettableMoves.length > 0;
        const lines = [
            `${data.character.nome} · Nv ${data.save.level} · Golpes ${data.knownMoves.length}/${limitLabel}`,
            `Atuais: ${known}`,
            `Novos: ${available}`
        ];
        if (data.learnableMoves.length) {
            lines.push(data.knownMoves.length >= limit && canReplace
                ? `Trocar: ${getCommandPrefix(message)}golpes ${characterId} aprender <novo> esquecer <atual>`
                : `Aprender: ${getCommandPrefix(message)}golpes ${characterId} aprender <ID>`);
        }
        lines.unshift(...noticeLines);
        return { text: lines.join("\n") };
    }

    const title = selectedMove
        ? `⚔️ Substituir golpe · ${data.character.nome}`
        : `⚔️ Golpes · ${data.character.nome}`;
    const lines = [
        `Nível ${data.save.level} · Limite ${data.knownMoves.length}/${limitLabel}`,
        `Conhecidos: ${known}`,
        `Disponíveis: ${available}`,
        ...(selectedMove ? [`Escolhido para aprender: ${selectedMove.id} · ${selectedMove.nome}`] : []),
        ...noticeLines
    ];
    if (selectedMove && !data.forgettableMoves.length) {
        lines.push("Não há golpes que possam ser esquecidos para abrir espaço.");
    } else if (data.learnableMoves.length) {
        lines.push(selectedMove
            ? "Selecione abaixo qual golpe atual deseja esquecer."
            : "Selecione abaixo o golpe que deseja aprender.");
    }
    return {
        ...formatSimplePayload(message, title, lines, 0x2787d4),
        ...makeMoveManagementControls(message, characterId, data, selectedMove?.id ?? null)
    };
}

function formatCharacterQuote(platform, character) {
    const quote = typeof character?.fraseMarcante === "string" ? character.fraseMarcante.trim() : "";
    if (!quote) return "";
    if (platform === "discord") {
        return `\n> *“${escapeMarkdown(quote)}”*`;
    }
    if (platform === "telegram") {
        return `\n<blockquote><i>“${escapeHtml(quote)}”</i></blockquote>`;
    }
    return `\n> _“${quote}”_`;
}

function formatCharacterCaption(platform, character, ownedCharacter = null, ascensao = 0) {
    const rarity = catalogStore.RARITY_LABELS[character.raridade] || character.raridade;
    const sex = catalogStore.SEX_LABELS[character.sexo] || character.sexo;
    const base = character.base || "Sem base";
    const ownership = ownedCharacter
        ? `\n🆙 Seu nível: ${ownedCharacter.level} · ✨ Ascensão disponível: ${ascensao}`
        : "";
    const quote = formatCharacterQuote(platform, character);
    if (platform === "discord") {
        return `🎴 **${escapeMarkdown(character.nome)}**\n✨ **${escapeMarkdown(rarity)}** · 🎬 ${escapeMarkdown(base)} · ⚧️ ${escapeMarkdown(sex)} · 🆔 \`${character.id}\`${ownership}${quote}`;
    }
    if (platform === "telegram") {
        return `🎴 <b>${escapeHtml(character.nome)}</b>\n✨ <b>${escapeHtml(rarity)}</b> · 🎬 ${escapeHtml(base)} · ⚧️ ${escapeHtml(sex)} · 🆔 <code>${character.id}</code>${ownership}${quote}`;
    }
    return `🎴 *Personagem:* ${character.nome}\n✨ *Raridade:* ${rarity} · 🎬 *Base:* ${base} · ⚧️ *Sexo:* ${sex} · 🆔 ${character.id}${ownership}${quote}`;
}

function sortCharactersByBase(characters) {
    return [...characters].sort((left, right) =>
        normalizeSearch(left.base || "Sem base").localeCompare(
            normalizeSearch(right.base || "Sem base"),
            "pt-BR"
        ) || left.id - right.id
    );
}

function getCatalogBases(catalog) {
    const basesByKey = new Map();
    for (const character of catalog.personagens) {
        const name = String(character.base || "Sem base").trim();
        const key = normalizeSearch(name);
        if (!basesByKey.has(key)) basesByKey.set(key, name);
    }
    return [...basesByKey.values()]
        .sort((left, right) => normalizeSearch(left).localeCompare(normalizeSearch(right), "pt-BR"))
        .map((name, index) => ({ id: index + 1, name }));
}

function findCatalogBase(catalog, baseQuery) {
    if (baseQuery === undefined || baseQuery === null || String(baseQuery).trim() === "") {
        throw new Error("Informe o nome ou número da base.");
    }
    const queryStr = String(baseQuery).trim();
    const bases = getCatalogBases(catalog);

    // 1. Por número de índice (1, 2, 3...)
    const id = Number(queryStr);
    if (Number.isInteger(id) && id >= 1 && id <= bases.length) {
        const byId = bases.find(entry => entry.id === id);
        if (byId) return byId;
    }

    // 2. Por nome exato normalizado
    const normalized = normalizeSearch(queryStr);
    const exact = bases.find(entry => normalizeSearch(entry.name) === normalized);
    if (exact) return exact;

    // 3. Comparação alfanumérica (remove símbolos como :, -, espaços)
    const cleanQuery = normalized.replace(/[^a-z0-9]/g, "");
    if (cleanQuery) {
        const cleanMatch = bases.find(entry =>
            normalizeSearch(entry.name).replace(/[^a-z0-9]/g, "") === cleanQuery
        );
        if (cleanMatch) return cleanMatch;
    }

    // 4. Busca parcial por nome
    const partial = bases.find(entry => normalizeSearch(entry.name).includes(normalized));
    if (partial) return partial;

    throw new Error(`A base "${queryStr}" não existe no catálogo.`);
}

function renderCatalogPage(characters, catalog, ownedIds = new Set()) {
    return characters.map(character => {
        const rarity = catalogStore.RARITY_LABELS[character.raridade] || character.raridade;
        const icon = ownedIds.has(character.id) ? "✅" : "🟥";
        return `${icon} ${character.nome} · 🆔 ${character.id} · ✨ ${rarity}`;
    });
}

function sortOwnedCharacters(characters) {
    return [...characters].sort((left, right) => left.characterId - right.characterId);
}

function getPagedAction(message, commandName, args = []) {
    const { rpgAccounts, central } = getStores(message);
    const profile = rpgAccounts.getRpgProfile(central.id);
    const catalog = catalogStore.readCatalog();
    const ownedIds = new Set((profile.characters || []).map(save => save.characterId));

    if (commandName === "rpgcatalogo") {
        const bases = getCatalogBases(catalog);
        const firstArg = normalizeSearch(args[0]);

        if (firstArg === "base") {
            const base = findCatalogBase(catalog, args[1]);
            const items = sortCharactersByBase(catalog.personagens.filter(character =>
                normalizeSearch(character.base || "Sem base") === normalizeSearch(base.name)
            ));
            const page = parsePage(args.slice(2));
            const basesPage = args[3] === undefined ? 1 : parsePage([args[3]]);
            return makePagedResponse({
                platform: message.platform,
                commandName: "catalogo",
                title: `🎴 ${base.name}`,
                items,
                page,
                renderPage: pageItems => renderCatalogPage(pageItems, catalog, ownedIds),
                viewableCharacters: items.slice((page - 1) * CHARACTER_PAGE_SIZE, page * CHARACTER_PAGE_SIZE),
                catalogContext: { baseIndex: base.id, basesPage },
                pageSize: CHARACTER_PAGE_SIZE,
                ownedIds,
                metadata: { mode: "characters", baseIndex: base.id, basesPage },
                emptyMessage: `Ainda não há personagens na base ${base.name}.`
            });
        }

        // Se o primeiro argumento for o nome de uma base (ex: !catalogo rezero 1)
        if (args.length > 0 && isNaN(Number(args[0])) && firstArg !== "page" && firstArg !== "pagina") {
            const base = findCatalogBase(catalog, args[0]);
            const items = sortCharactersByBase(catalog.personagens.filter(character =>
                normalizeSearch(character.base || "Sem base") === normalizeSearch(base.name)
            ));
            const page = parsePage(args.slice(1));
            return makePagedResponse({
                platform: message.platform,
                commandName: "catalogo",
                title: `🎴 ${base.name}`,
                items,
                page,
                renderPage: pageItems => renderCatalogPage(pageItems, catalog, ownedIds),
                viewableCharacters: items.slice((page - 1) * CHARACTER_PAGE_SIZE, page * CHARACTER_PAGE_SIZE),
                catalogContext: { baseIndex: base.id, basesPage: 1 },
                pageSize: CHARACTER_PAGE_SIZE,
                ownedIds,
                metadata: { mode: "characters", baseIndex: base.id, basesPage: 1 },
                emptyMessage: `Ainda não há personagens na base ${base.name}.`
            });
        }

        const items = bases;
        const page = parsePage(args);
        return makePagedResponse({
            platform: message.platform,
            commandName: "catalogo",
            title: "📚 BASES DO CATÁLOGO RPG",
            items,
            page,
            renderItem: base => `${base.id} · ${base.name}`,
            componentBuilder: ({ page: currentPage, totalPages, pageItems }) =>
                makeBasePageComponents(message.platform, "catalogo", currentPage, totalPages, pageItems),
            metadata: { mode: "bases" },
            emptyMessage: "Ainda não há bases no catálogo."
        });
    }

    if (commandName === "rpgpersonagens") {
        const items = sortOwnedCharacters(profile.characters);
        const page = parsePage(args);
        return makePagedResponse({
            platform: message.platform,
            commandName: "meus_personagens",
            title: "🧙 SEUS PERSONAGENS",
            items,
            page,
            pageSize: CHARACTER_PAGE_SIZE,
            renderItem: save => {
                const character = catalog.personagens.find(entry => entry.id === save.characterId);
                return character
                    ? `🆔 #${character.id} - ${character.nome}\n📈 Nível ${save.level} - ✨ ${catalogStore.RARITY_LABELS[character.raridade] || character.raridade}`
                    : `🆔 #${save.characterId} - Personagem indisponível\n📈 Nível ${save.level} - ✨ Raridade indisponível`;
            },
            viewableCharacters: items
                .slice((page - 1) * CHARACTER_PAGE_SIZE, page * CHARACTER_PAGE_SIZE)
                .map(save => catalog.personagens.find(entry => entry.id === save.characterId))
                .filter(Boolean),
            metadata: { mode: "ownedCharacters" },
            emptyMessage: `Você ainda não possui personagens. Escolha um personagem comum pelo comando ${getCommandPrefix(message)}catalogo.`
        });
    }

    throw new Error("Não foi possível abrir essa lista do RPG.");
}

function normalizeSearch(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLocaleLowerCase()
        .trim();
}

function findCharacter(catalog, query, prefix = config.getPrefix()) {
    const term = String(query || "").trim();
    if (!term) throw new Error(`Informe o ID ou o nome do personagem. Exemplo: ${prefix}personagem 0`);
    if (/^\d+$/.test(term)) {
        const byId = catalog.personagens.find(character => character.id === Number(term));
        if (byId) return byId;
        throw new Error("Não encontrei um personagem com esse ID.");
    }
    const normalized = normalizeSearch(term);
    const exact = catalog.personagens.filter(character => normalizeSearch(character.nome) === normalized);
    if (exact.length === 1) return exact[0];
    if (exact.length > 1) throw new Error("Há mais de um personagem com esse nome. Use o ID.");
    const partial = catalog.personagens.filter(character => normalizeSearch(character.nome).includes(normalized));
    if (partial.length === 1) return partial[0];
    if (partial.length > 1) throw new Error("Esse nome corresponde a vários personagens. Use o ID.");
    throw new Error("Personagem não encontrado no catálogo.");
}

async function executeAction(message, action = "menu", args = []) {
    const { rpgAccounts, rpgGroupStore, central } = getStores(message);
    if (rpgGroupStore && !rpgGroupStore.isEnabled(message)) {
        throw new Error("O RPG está desativado neste grupo/servidor. Um administrador pode ativá-lo com rpgconfig ativar.");
    }
    const profile = rpgAccounts.getRpgProfile(central.id);
    const catalog = catalogStore.readCatalog();
    const prefix = getCommandPrefix(message);
    const displayName = central.name || message.displayName || message.userId;
    const xpStore = message.functions?.xp || xp;
    const currentXp = xpStore.getUserById(message, message.userId)?.xp || 0;

    if (action === "menu") {
        const progress = xpStore.levelForXp(currentXp);
        return message.reply(formatSimplePayload(message, "🌐 PERFIL RPG", [
            `👤 Conta Central: ${displayName}`,
            `📈 Nível RPG neste grupo: ${progress.level}`,
            `⭐ XP local: ${currentXp}`,
            `⏳ Faltam ${progress.nextLevelXp - currentXp} XP para o nível ${progress.level + 1}`,
            `✨ Ascensão: ${profile.ascensao ?? 0} ponto(s)`,
            `🎁 Personagem inicial: ${profile.initialCharacterId === null
                ? "ainda não escolhido"
                : catalog.personagens.find(character => character.id === profile.initialCharacterId)?.nome || "indisponível"}`,
            `🧙 Personagens possuídos: ${profile.characters.length}`
        ], 0xb68bff));
    }

    if (action === "perfil") {
        const progress = xpStore.levelForXp(currentXp);
        const initial = profile.initialCharacterId === null
            ? "ainda não escolhido"
            : catalog.personagens.find(character => character.id === profile.initialCharacterId)?.nome || "indisponível";
        return message.reply(formatSimplePayload(message, "🌐 PERFIL RPG", [
            `👤 Conta Central: ${displayName}`,
            `📈 Nível RPG neste grupo: ${progress.level}`,
            `⭐ XP local: ${currentXp}`,
            `⏳ Faltam ${progress.nextLevelXp - currentXp} XP para o nível ${progress.level + 1}`,
            `✨ Ascensão: ${profile.ascensao ?? 0} ponto(s)`,
            `🎁 Personagem inicial: ${initial}`,
            `🧙 Personagens possuídos: ${profile.characters.length}`
        ], 0xb68bff));
    }

    if (action === "personagens") {
        const paged = getPagedAction(message, "rpgpersonagens", args);
        return message.reply(formatPagedPayload(message, paged, "rpgpersonagens"));
    }

    if (action === "ascensao") {
        if (args.length === 0) {
            return message.reply(formatAscensionPayload(message, {
                points: profile.ascensao ?? 0,
                prefix
            }));
        }
        const {
            character: save,
            profile: updated,
            learnedMoves,
            newlyPendingMoves
        } = await rpgPlayer.ascendCharacter(
            rpgAccounts,
            central.id,
            args[0],
            catalog
        );
        const character = catalog.personagens.find(entry => entry.id === save.characterId);
        return message.reply(formatAscensionPayload(message, {
            points: updated.ascensao,
            prefix,
            result: makeAscensionResult(save, character, learnedMoves, newlyPendingMoves)
        }));
    }

    if (action === "moves") {
        const characterId = Number(args[0]);
        if (!Number.isSafeInteger(characterId) || characterId < 0) {
            throw new Error(`Informe o ID do personagem. Exemplo: ${prefix}golpes <id>`);
        }
        const characterSave = rpgPlayer.getCharacterSave(profile, characterId);
        const definition = catalog.personagens.find(entry => entry.id === characterId);
        if (!characterSave || !definition) {
            throw new Error("Você não possui esse personagem ou ele não existe mais no catálogo.");
        }

        if (normalizeSearch(args[1]) === "aprender") {
            const learnMoveId = Number(args[2]);
            let forgetMoveId = null;
            if (args.length > 3) {
                if (normalizeSearch(args[3]) !== "esquecer" || args.length !== 5) {
                    throw new Error(`Use ${prefix}golpes ${characterId} aprender <golpe> esquecer <golpe atual>.`);
                }
                forgetMoveId = Number(args[4]);
            }
            let moveChange;
            const updated = await rpgAccounts.updateRpgProfile(central.id, current => {
                const currentSave = rpgPlayer.getCharacterSave(current, characterId);
                if (!currentSave) throw new Error("Você não possui esse personagem.");
                moveChange = rpgPlayer.learnMove(
                    currentSave,
                    definition,
                    catalog,
                    learnMoveId,
                    forgetMoveId
                );
                return current;
            });
            const notice = `${definition.nome} aprendeu ${moveChange.move.nome}.` +
                (moveChange.forgottenMove
                    ? ` Esqueceu ${moveChange.forgottenMove.nome}; você pode reaprendê-lo depois.`
                    : "");
            return message.reply(makeMoveManagementPayload(
                message,
                updated,
                characterId,
                catalog,
                { notice }
            ));
        }

        if (args.length > 1) {
            throw new Error(`Use ${prefix}golpes ${characterId} para consultar ou ${prefix}golpes ${characterId} aprender <golpe> [esquecer <golpe atual>].`);
        }
        return message.reply(makeMoveManagementPayload(message, profile, characterId, catalog));
    }

    if (action === "catalog") {
        const catalogAction = normalizeSearch(args[0]);
        if (catalogAction === "help" || catalogAction === "ajuda") {
            return message.reply(formatSimplePayload(message, "📚 COMO USAR O CATÁLOGO RPG", [
                `1️⃣ Use ${prefix}catalogo para listar as bases disponíveis.`,
                `2️⃣ Escolha uma base: ${prefix}catalogo base <número> [página].`,
                "3️⃣ Escolha um personagem para abrir o card.",
                `Use ${prefix}personagem <id ou nome> para consultar qualquer personagem do catálogo.`,
                `Escolha diretamente com ${prefix}inicial <id> (ou ${prefix}personagem_inicial <id>), ou abra o card de um personagem comum e use o botão.`
            ], 0x7c5ce7));
        }
        if (catalogAction === "ver" || catalogAction === "abrir" || catalogAction === "personagem") {
            return message.reply(formatSimplePayload(message, "📚 PERSONAGEM DO CATÁLOGO", [
                `Para abrir um personagem, use ${prefix}personagem <id ou nome>.`
            ], 0x7c5ce7));
        }
        if (catalogAction === "escolher" || catalogAction === "inicial") {
            const { character } = await rpgPlayer.chooseInitialCharacter(
                rpgAccounts,
                central.id,
                catalog,
                args[1]
            );
            return message.reply(formatSimplePayload(message, "🎉 Personagem inicial escolhido!", [
                `${character.nome} foi adicionado ao seu RPG neste grupo, no nível 1.`
            ], 0x28a879));
        }
        const paged = getPagedAction(message, "rpgcatalogo", args);
        const initialNotice = profile.characters.length === 0
            ? "✨ Sem personagens ainda? Escolha um comum como inicial pelo card."
            : "";
        return message.reply(formatPagedPayload(message, paged, "rpgcatalogo", initialNotice));
    }

    if (action === "view" || action === "catalog-character") {
        const character = findCharacter(catalog, args.join(" "), prefix);
        const ownedCharacter = rpgPlayer.getCharacterSave(profile, character.id) || null;
        const canChooseInitial = profile.initialCharacterId === null &&
            rpgPlayer.getStartingCharacters(catalog).some(candidate => candidate.id === character.id);
        return sendCharacterCard(message, character, catalog, {
            allowInitialChoice: canChooseInitial,
            ownedCharacter,
            ascensao: ownedCharacter ? profile.ascensao : 0,
            canAscend: Boolean(ownedCharacter && profile.ascensao > 0),
            returnCommand: "rpgcatalogo",
            returnToBases: true
        });
    }

    throw new Error(`Comando RPG desconhecido. Use ${prefix}rpg para consultar o perfil.`);
}

async function handleMoveInteraction(interaction) {
    const componentId = String(interaction.customId || interaction.callbackQuery?.data || "");
    const parts = componentId.split(":");
    const action = parts[1];
    const message = interaction[COMPONENT_CONTEXT];
    if (!message) return true;

    try {
        const { rpgAccounts, rpgGroupStore, central } = getStores(message);
        if (rpgGroupStore && !rpgGroupStore.isEnabled(message)) {
            throw new Error("O RPG está desativado neste grupo/servidor.");
        }
        const catalog = catalogStore.readCatalog();
        const characterId = Number(parts[2]);
        const profile = rpgAccounts.getRpgProfile(central.id);
        const data = getMoveManagementData(profile, characterId, catalog);
        let payload;

        if (action === "show") {
            payload = makeMoveManagementPayload(message, profile, characterId, catalog);
        } else if (action === "learn") {
            const moveId = Number(interaction.values?.[0] ?? parts[3]);
            if (!data.learnableMoves.some(move => move.id === moveId)) {
                throw new Error("Esse golpe não está disponível para aprendizado.");
            }
            const isFull = data.character.limiteGolpesAprendidos !== null &&
                Number.isInteger(data.character.limiteGolpesAprendidos) &&
                data.save.learnedMoveIds.length >= data.character.limiteGolpesAprendidos;
            if (isFull) {
                if (!data.forgettableMoves.length) {
                    payload = makeMoveManagementPayload(
                        message,
                        profile,
                        characterId,
                        catalog,
                        { notice: "Não há golpes que possam ser esquecidos para abrir espaço." }
                    );
                } else {
                    payload = makeMoveManagementPayload(
                        message,
                        profile,
                        characterId,
                        catalog,
                        { selectedMoveId: moveId }
                    );
                }
            } else {
                const updated = await rpgAccounts.updateRpgProfile(central.id, current => {
                    const save = rpgPlayer.getCharacterSave(current, characterId);
                    if (!save) throw new Error("Você não possui esse personagem.");
                    rpgPlayer.learnMove(save, data.character, catalog, moveId);
                    return current;
                });
                payload = makeMoveManagementPayload(
                    message,
                    updated,
                    characterId,
                    catalog,
                    { notice: `${data.character.nome} aprendeu ${catalog.golpes.find(move => move.id === moveId).nome}.` }
                );
            }
        } else if (action === "forget") {
            const moveId = Number(parts[3]);
            const forgetMoveId = Number(interaction.values?.[0] ?? parts[4]);
            const forgotten = data.forgettableMoves.find(move => move.id === forgetMoveId);
            const learnable = data.learnableMoves.find(move => move.id === moveId);
            if (!forgotten || !learnable) {
                throw new Error("A escolha de golpes não é mais válida. Abra a lista novamente.");
            }
            const updated = await rpgAccounts.updateRpgProfile(central.id, current => {
                const save = rpgPlayer.getCharacterSave(current, characterId);
                if (!save) throw new Error("Você não possui esse personagem.");
                rpgPlayer.learnMove(save, data.character, catalog, moveId, forgetMoveId);
                return current;
            });
            payload = makeMoveManagementPayload(
                message,
                updated,
                characterId,
                catalog,
                { notice: `Aprendeu ${learnable.nome} e esqueceu ${forgotten.nome}. O golpe esquecido pode ser reaprendido depois.` }
            );
        } else {
            return false;
        }

        if (interaction.callbackQuery) {
            await interaction.answerCbQuery();
            return interaction.editMessageText(payload.text, {
                parse_mode: payload.parse_mode,
                reply_markup: payload.reply_markup || { inline_keyboard: [] }
            });
        }
        return interaction.update({
            content: null,
            ...(payload.embed ? { embeds: [new EmbedBuilder(payload.embed)] } : { content: payload.text }),
            components: payload.components || []
        });
    } catch (error) {
        if (interaction.callbackQuery) {
            return interaction.answerCbQuery(`❌ ${error.message}`.slice(0, 190), { show_alert: true });
        }
        return interaction.reply({
            content: `❌ ${error.message}`,
            ephemeral: true
        });
    }
}

async function execute(message, action, args = []) {
    try {
        return await executeAction(message, action, args);
    } catch (error) {
        const context = action === "ascensao" || action === "personagens"
            ? "owned"
            : action === "catalog" || action === "catalog-character"
                ? "catalog"
                : "general";
        return message.reply(makeRpgErrorPayload(message, error, context));
    }
}

async function showCardFromInteraction(
    interaction,
    message,
    characterId,
    returnCommand,
    returnPage,
    returnContext = {}
) {
    const { central, rpgAccounts } = getStores(message);
    const profile = rpgAccounts.getRpgProfile(central.id);
    const catalog = catalogStore.readCatalog();
    const character = findCharacter(catalog, characterId, getCommandPrefix(message));
    const ownedCharacter = rpgPlayer.getCharacterSave(profile, character.id) || null;
    if (returnCommand === "rpgpersonagens" && !ownedCharacter) {
        throw new Error("Você não possui esse personagem.");
    }
    if (returnCommand === "rpgcatalogo" && returnContext.baseIndex != null) {
        const base = findCatalogBase(catalog, returnContext.baseIndex);
        if (normalizeSearch(character.base || "Sem base") !== normalizeSearch(base.name)) {
            throw new Error("Esse personagem não pertence à base selecionada.");
        }
    }
    const allowInitialChoice = profile.initialCharacterId === null &&
        rpgPlayer.getStartingCharacters(catalog).some(candidate => candidate.id === character.id);
    const stats = ownedCharacter
        ? rpgPlayer.getCharacterStats(character, ownedCharacter)
        : character;
    const image = await renderCharacterCard(character, catalog, null, stats, ownedCharacter);
    const controls = makeCardComponents(
        message.platform,
        character,
        returnCommand,
        returnPage,
        allowInitialChoice,
        {
            returnBaseIndex: returnContext.baseIndex ?? null,
            basesPage: returnContext.basesPage || 1,
            returnToBases: returnCommand === "rpgcatalogo" && returnContext.baseIndex == null,
            canAscend: Boolean(ownedCharacter && profile.ascensao > 0)
        }
    );
    const caption = formatCharacterCaption(
        message.platform,
        character,
        ownedCharacter,
        profile.ascensao
    );

    if (interaction.callbackQuery) {
        await interaction.answerCbQuery();
        const options = {
            caption,
            parse_mode: "HTML",
            ...(controls.reply_markup ? { reply_markup: controls.reply_markup } : {})
        };
        const threadId = interaction.callbackQuery.message?.message_thread_id;
        if (threadId) options.message_thread_id = threadId;
        if (typeof interaction.replyWithPhoto !== "function") {
            throw new Error("Não foi possível enviar o card neste chat do Telegram.");
        }
        return interaction.replyWithPhoto({ source: image }, options);
    }

    const fileName = `rpg-personagem-${character.id}.png`;
    const embed = new EmbedBuilder()
        .setColor(Number.parseInt((RARITY_COLORS[character.raridade] || RARITY_COLORS.comum).slice(1), 16))
        .setTitle(character.nome)
        .setDescription(formatCharacterCaption("discord", character, ownedCharacter, profile.ascensao))
        .setImage(`attachment://${fileName}`)
        .setFooter({ text: ownedCharacter ? `ID ${character.id} · Personagem do jogador · Nível ${ownedCharacter.level}` : `ID ${character.id} · Catálogo RPG global` });
    return interaction.reply({
        embeds: [embed],
        files: [{ attachment: image, name: fileName }],
        components: controls.components || [],
        ephemeral: true
    });
}

async function handleInteraction(interaction, acceptedPrefixes = ["catalogo"]) {
    const componentId = String(interaction.customId || interaction.callbackQuery?.data || "");
    if (componentId.startsWith("golpes:") && acceptedPrefixes.includes("golpes")) {
        return handleMoveInteraction(interaction);
    }
    const [prefix, action, id, pageValue, baseIndexValue, basesPageValue] = componentId.split(":");
    if (!acceptedPrefixes.includes(prefix) ||
        !["initial", "page", "view", "back", "base", "basepage", "characterpage", "basespage", "backbase", "ascend"].includes(action)) return false;

    const message = interaction[COMPONENT_CONTEXT];
    if (!message) return true;

    let callbackAcknowledged = false;
    const replyError = async error => {
        const context = action === "ascend"
            ? "owned"
            : prefix === "meus_personagens"
                ? "owned"
                : "catalog";
        const payload = makeRpgErrorPayload(message, error, context);
        if (interaction.callbackQuery) {
            if (!callbackAcknowledged) {
                await interaction.answerCbQuery(
                    `❌ ${error.message}`.slice(0, 190),
                    { show_alert: true }
                );
                callbackAcknowledged = true;
            }
            if (message.platform === "telegram" &&
                typeof interaction.telegram?.sendMessage === "function") {
                const options = {
                    parse_mode: payload.parse_mode,
                    reply_markup: payload.reply_markup
                };
                if (message.threadId) options.message_thread_id = message.threadId;
                return interaction.telegram.sendMessage(message.chatId, payload.text, options);
            }
            return undefined;
        }
        if (interaction.replied || interaction.deferred) {
            return interaction.followUp({
                content: payload.text,
                ...(payload.embed ? { embeds: [new EmbedBuilder(payload.embed)] } : {}),
                components: payload.components || [],
                ephemeral: true
            });
        }
        return interaction.reply({
            content: payload.text,
            ...(payload.embed ? { embeds: [new EmbedBuilder(payload.embed)] } : {}),
            components: payload.components || [],
            ephemeral: true
        });
    };

    const updatePagedList = async (paged, commandName) => {
        const payload = formatPagedPayload(message, paged, commandName);
        if (interaction.callbackQuery) {
            await interaction.answerCbQuery();
            callbackAcknowledged = true;
            return interaction.editMessageText(payload.text, {
                parse_mode: payload.parse_mode,
                reply_markup: payload.reply_markup || { inline_keyboard: [] }
            });
        }
        return interaction.update({
            content: null,
            embeds: [new EmbedBuilder(payload.embed)],
            components: payload.components || []
        });
    };

    if (action === "view") {
        try {
            const returnPage = parsePage([pageValue]);
            const returnCommand = prefix === "meus_personagens"
                ? "rpgpersonagens"
                : "rpgcatalogo";
            return await showCardFromInteraction(
                interaction,
                message,
                id,
                returnCommand,
                returnPage,
                {
                    baseIndex: baseIndexValue ? Number(baseIndexValue) : null,
                    basesPage: basesPageValue ? Number(basesPageValue) : 1
                }
            );
        } catch (error) {
            return replyError(error);
        }
    }

    if (action === "base" || action === "basepage" || action === "characterpage" || action === "basespage") {
        try {
            let paged;
            if (action === "base") {
                paged = getPagedAction(message, "rpgcatalogo", ["base", id, "1", pageValue]);
            } else if (action === "characterpage") {
                paged = getPagedAction(message, "rpgcatalogo", ["base", id, pageValue, baseIndexValue]);
            } else {
                paged = getPagedAction(message, "rpgcatalogo", [id]);
            }
            return await updatePagedList(paged, "rpgcatalogo");
        } catch (error) {
            return replyError(error);
        }
    }

    if (action === "backbase") {
        try {
            const paged = getPagedAction(message, "rpgcatalogo", [
                "base",
                id,
                pageValue,
                baseIndexValue
            ]);
            const payload = formatPagedPayload(message, paged, "rpgcatalogo");
            if (interaction.callbackQuery) {
                await interaction.answerCbQuery();
                callbackAcknowledged = true;
                await interaction.editMessageCaption("⬅️ Voltando aos personagens…", {
                    reply_markup: { inline_keyboard: [] }
                });
                const sourceMessage = interaction.callbackQuery.message;
                const options = {
                    parse_mode: payload.parse_mode,
                    ...(payload.reply_markup ? { reply_markup: payload.reply_markup } : {})
                };
                const threadId = sourceMessage?.message_thread_id;
                if (threadId) options.message_thread_id = threadId;
                return interaction.telegram.sendMessage(sourceMessage.chat.id, payload.text, options);
            }
            return interaction.update({
                content: null,
                embeds: [new EmbedBuilder(payload.embed)],
                components: payload.components || []
            });
        } catch (error) {
            return replyError(error);
        }
    }

    if (action === "back") {
        try {
            const page = parsePage([id]);
            const returnCommand = prefix === "meus_personagens"
                ? "rpgpersonagens"
                : "rpgcatalogo";
            const paged = getPagedAction(message, returnCommand, [page]);
            const payload = formatPagedPayload(message, paged, returnCommand);
            if (interaction.callbackQuery) {
                await interaction.answerCbQuery();
                callbackAcknowledged = true;
                await interaction.editMessageCaption("⬅️ Voltando à lista…", {
                    reply_markup: { inline_keyboard: [] }
                });
                const sourceMessage = interaction.callbackQuery.message;
                const options = {
                    parse_mode: payload.parse_mode,
                    ...(payload.reply_markup ? { reply_markup: payload.reply_markup } : {})
                };
                const threadId = sourceMessage?.message_thread_id;
                if (threadId) options.message_thread_id = threadId;
                return interaction.telegram.sendMessage(sourceMessage.chat.id, payload.text, options);
            }
            return interaction.update({
                content: null,
                embeds: [new EmbedBuilder(payload.embed)],
                components: payload.components || []
            });
        } catch (error) {
            return replyError(error);
        }
    }

    if (action === "page") {
        try {
            const commandName = prefix === "catalogo"
                ? "rpgcatalogo"
                : prefix === "meus_personagens"
                    ? "rpgpersonagens"
                    : prefix;
            const paged = getPagedAction(message, commandName, [id]);
            const payload = formatPagedPayload(message, paged, commandName);
            if (interaction.callbackQuery) {
                await interaction.answerCbQuery();
                callbackAcknowledged = true;
                return interaction.editMessageText(payload.text, {
                    parse_mode: payload.parse_mode,
                    reply_markup: payload.reply_markup || { inline_keyboard: [] }
                });
            }
            return interaction.update({
                content: null,
                embeds: [new EmbedBuilder(payload.embed)],
                components: payload.components || []
            });
        } catch (error) {
            return replyError(error);
        }
    }

    if (action === "ascend") {
        try {
            const { rpgAccounts, central } = getStores(message);
            const catalog = catalogStore.readCatalog();
            const {
                character,
                profile,
                learnedMoves,
                newlyPendingMoves
            } = await rpgPlayer.ascendCharacter(
                rpgAccounts,
                central.id,
                id,
                catalog
            );
            const definition = catalog.personagens
                .find(entry => entry.id === character.characterId);
            const success = formatAscensionPayload(message, {
                points: profile.ascensao,
                prefix: getCommandPrefix(message),
                result: makeAscensionResult(
                    character,
                    definition,
                    learnedMoves,
                    newlyPendingMoves
                )
            });
            if (interaction.callbackQuery) {
                await interaction.answerCbQuery("✨ Ascensão concluída.");
                callbackAcknowledged = true;
                const sourceMessage = interaction.callbackQuery.message;
                if (!sourceMessage?.chat?.id || typeof interaction.telegram?.sendMessage !== "function") {
                    throw new Error("Não foi possível enviar o resumo da Ascensão neste chat do Telegram.");
                }
                const options = { parse_mode: success.parse_mode };
                if (sourceMessage.message_thread_id) {
                    options.message_thread_id = sourceMessage.message_thread_id;
                }
                return interaction.telegram.sendMessage(
                    sourceMessage.chat.id,
                    success.text,
                    options
                );
            }
            return interaction.reply({
                embeds: [new EmbedBuilder(success.embed)],
                ephemeral: true
            });
        } catch (error) {
            return replyError(error);
        }
    }

    try {
        const { central, rpgAccounts, rpgGroupStore } = getStores(message);
        if (rpgGroupStore && !rpgGroupStore.isEnabled(message)) {
            throw new Error("O RPG está desativado neste grupo/servidor.");
        }
        const catalog = catalogStore.readCatalog();
        const { character } = await rpgPlayer.chooseInitialCharacter(
            rpgAccounts,
            central.id,
            catalog,
            id
        );
        const success = formatSimplePayload(message, "🎉 Personagem inicial escolhido!", [
            `${character.nome} foi adicionado ao seu RPG neste grupo, no nível 1.`
        ], 0x28a879);
        if (interaction.callbackQuery) {
            await interaction.answerCbQuery();
            callbackAcknowledged = true;
            if (interaction.callbackQuery.message?.photo?.length) {
                return interaction.editMessageCaption(success.text, {
                    parse_mode: success.parse_mode,
                    reply_markup: { inline_keyboard: [] }
                });
            }
            return interaction.editMessageText(success.text, {
                parse_mode: success.parse_mode,
                reply_markup: { inline_keyboard: [] }
            });
        }
        return interaction.update({
            content: null,
            embeds: [new EmbedBuilder(success.embed)],
            components: []
        });
    } catch (error) {
        return replyError(error);
    }
}

module.exports = {
    execute,
    handleInteraction,
    _internals: {
        executeAction,
        findCharacter,
        makeMoveManagementPayload,
        formatAscensionPayload,
        makeAscensionResult,
        makeCardComponents,
        makePagedResponse,
        makePageComponents,
        formatPagedLine,
        formatPagedPayload,
        sortOwnedCharacters,
        parsePage,
        renderCatalogPage,
        sortCharactersByBase,
        getCatalogEntries,
        getDisplayedCatalogEntries,
        renderCharacterCard
    }
};
