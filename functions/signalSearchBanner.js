const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const economy = require("./economy");
const rpgMaker = require("./rpgMaker");

const WIDTH = 1200;
const HEIGHT = 760;
const RARITY_LABELS = {
    [economy.ITEM_RARITY.COMMON]: "COMUM",
    [economy.ITEM_RARITY.UNCOMMON]: "INCOMUM",
    [economy.ITEM_RARITY.RARE]: "RARO",
    [economy.ITEM_RARITY.EPIC]: "ÉPICO",
    [economy.ITEM_RARITY.LEGENDARY]: "LENDÁRIO"
};
const RARITY_COLORS = {
    [economy.ITEM_RARITY.COMMON]: "#9aa7bc",
    [economy.ITEM_RARITY.UNCOMMON]: "#60d394",
    [economy.ITEM_RARITY.RARE]: "#68adff",
    [economy.ITEM_RARITY.EPIC]: "#d68aff",
    [economy.ITEM_RARITY.LEGENDARY]: "#ffd166"
};
const RARITY_RANKS = {
    [economy.ITEM_RARITY.COMMON]: "D",
    [economy.ITEM_RARITY.UNCOMMON]: "C",
    [economy.ITEM_RARITY.RARE]: "B",
    [economy.ITEM_RARITY.EPIC]: "A",
    [economy.ITEM_RARITY.LEGENDARY]: "S"
};
const CARD_SURFACE_COLORS = {
    [economy.ITEM_RARITY.COMMON]: ["#3b4658", "#171d29"],
    [economy.ITEM_RARITY.UNCOMMON]: ["#1e6446", "#12251e"],
    [economy.ITEM_RARITY.RARE]: ["#23568b", "#121d32"],
    [economy.ITEM_RARITY.EPIC]: ["#633c79", "#171329"],
    [economy.ITEM_RARITY.LEGENDARY]: ["#79581b", "#21190d"]
};

function escapeXml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

function shorten(value, length) {
    const text = String(value || "");
    return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}

function estimateBannerTextWidth(value, fontSize) {
    const units = Array.from(String(value || "")).reduce((width, character) => {
        if (/\s/.test(character)) return width + 0.3;
        if (/[ilI.,'`:;!|]/.test(character)) return width + 0.3;
        if (/[MW@%&]/.test(character)) return width + 0.88;
        if (/[A-ZÁÉÍÓÚÀÂÊÔÃÕÇ0-9]/.test(character)) return width + 0.65;
        return width + (character.codePointAt(0) > 0xff ? 0.95 : 0.52);
    }, 0);
    return units * fontSize;
}

function fitBannerText(value, maxWidth, fontSize, forceEllipsis = false) {
    const original = String(value || "").trim();
    if (!forceEllipsis && estimateBannerTextWidth(original, fontSize) <= maxWidth) return original;
    const suffix = "…";
    const characters = Array.from(original);
    while (characters.length && estimateBannerTextWidth(`${characters.join("")}${suffix}`, fontSize) > maxWidth) {
        characters.pop();
    }
    return `${characters.join("").trimEnd()}${suffix}`;
}

function wrapBannerText(value, maxWidth, fontSize, maxLines = 2) {
    let remaining = String(value || "").trim().replace(/\s+/g, " ");
    const lines = [];
    while (remaining && lines.length < maxLines) {
        if (estimateBannerTextWidth(remaining, fontSize) <= maxWidth) {
            lines.push(remaining);
            remaining = "";
            break;
        }
        let prefix = "";
        let splitAt = 0;
        let lastSpace = -1;
        for (const character of Array.from(remaining)) {
            if (estimateBannerTextWidth(prefix + character, fontSize) > maxWidth) break;
            prefix += character;
            splitAt += character.length;
            if (character === " ") lastSpace = splitAt - 1;
        }
        if (!splitAt) splitAt = Array.from(remaining)[0].length;
        if (remaining.length > splitAt && lastSpace > splitAt * 0.45) splitAt = lastSpace;
        lines.push(remaining.slice(0, splitAt).trim());
        remaining = remaining.slice(splitAt).trim();
    }
    if (remaining && lines.length) {
        const lastIndex = lines.length - 1;
        lines[lastIndex] = fitBannerText(lines[lastIndex], maxWidth, fontSize, true);
    }
    return lines.length ? lines : [""];
}

function renderTextLines(lines, x, y, lineHeight, fontSize, fill, fontWeight = "400", textAnchor = null) {
    const anchor = textAnchor ? ` text-anchor="${textAnchor}"` : "";
    return `<text x="${x}" y="${y}" fill="${fill}" font-family="Arial,Segoe UI,sans-serif" font-size="${fontSize}px" font-weight="${fontWeight}"${anchor}>${lines.map((line, index) =>
        `<tspan x="${x}"${index ? ` dy="${lineHeight}"` : ""}>${escapeXml(line)}</tspan>`
    ).join("")}</text>`;
}

function formatBannerMoney(amount) {
    return economy.formatMoney(amount).replace(/💷/g, " SatCoins");
}

function formatHighlightDuplicateReward(value, fallback) {
    if (Number.isSafeInteger(value) && value >= 0) {
        return `${formatBannerMoney(value)} se repetido`;
    }
    const text = String(value ?? "").trim();
    if (/^\d+$/.test(text)) return `${formatBannerMoney(Number(text))} se repetido`;
    return text || fallback;
}

function formatRarity(value) {
    return RARITY_LABELS[value] || String(value || "PRÊMIO").toUpperCase();
}

function resolveTheme(cosmetics = {}) {
    const background = economy.PROFILE_BACKGROUNDS[cosmetics.background] || null;
    const outline = economy.PROFILE_OUTLINES[cosmetics.outline] || null;
    return {
        stops: background?.stops || ["#421c5a", "#1a1223", "#09070f"],
        backgroundRainbow: Boolean(background?.rainbow),
        accent: background?.rainbow ? "#ff70cf" : background?.accent || outline?.color || "#d34df0",
        outlineColor: outline?.color || background?.accent || "#4b315e",
        outlineRainbow: Boolean(outline?.rainbow)
    };
}

function bannerFrame(kicker, title, subtitle, cosmetics, {
    centered = false,
    titleFontSize = 38,
    subtitleFontSize = 18
} = {}) {
    const theme = resolveTheme(cosmetics);
    const backgroundPaint = theme.backgroundRainbow ? "url(#profileRainbow)" : "url(#profileBackground)";
    const frameStroke = theme.outlineRainbow ? "url(#profileOutline)" : theme.outlineColor;
    const headerX = centered ? WIDTH / 2 : 64;
    const headerAnchor = centered ? "middle" : "start";
    const cardGradients = Object.entries(CARD_SURFACE_COLORS).map(([rarity, colors]) =>
        `<linearGradient id="card-${rarity}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${colors[0]}"/><stop offset="1" stop-color="${colors[1]}"/></linearGradient>`
    ).join("");
    return `<svg width="${WIDTH}" height="${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
<defs>
  <linearGradient id="profileBackground" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${theme.stops[0]}"/><stop offset=".58" stop-color="${theme.stops[1]}"/><stop offset="1" stop-color="${theme.stops[2]}"/></linearGradient>
  <linearGradient id="profileRainbow" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#ff1744"/><stop offset=".17" stop-color="#ff9100"/><stop offset=".34" stop-color="#ffea00"/><stop offset=".51" stop-color="#00e676"/><stop offset=".68" stop-color="#00b0ff"/><stop offset=".84" stop-color="#651fff"/><stop offset="1" stop-color="#ff1744"/></linearGradient>
  <linearGradient id="profileOutline" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#ff1744"/><stop offset=".17" stop-color="#ff9100"/><stop offset=".34" stop-color="#ffea00"/><stop offset=".51" stop-color="#00e676"/><stop offset=".68" stop-color="#00b0ff"/><stop offset=".84" stop-color="#651fff"/><stop offset="1" stop-color="#ff1744"/></linearGradient>
  ${cardGradients}
  <linearGradient id="cardRainbow" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#ff1744"/><stop offset=".17" stop-color="#ff9100"/><stop offset=".34" stop-color="#ffea00"/><stop offset=".51" stop-color="#00e676"/><stop offset=".68" stop-color="#00b0ff"/><stop offset=".84" stop-color="#651fff"/><stop offset="1" stop-color="#ff1744"/></linearGradient>
  <linearGradient id="cardOverlay" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#070914" stop-opacity="0"/><stop offset=".48" stop-color="#070914" stop-opacity=".16"/><stop offset="1" stop-color="#070914" stop-opacity=".96"/></linearGradient>
  <linearGradient id="background" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#281438"/><stop offset=".58" stop-color="#110c18"/><stop offset="1" stop-color="#09070f"/></linearGradient>
  <linearGradient id="rainbow" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#ff1744"/><stop offset=".17" stop-color="#ff9100"/><stop offset=".34" stop-color="#ffea00"/><stop offset=".51" stop-color="#00e676"/><stop offset=".68" stop-color="#00b0ff"/><stop offset=".84" stop-color="#651fff"/><stop offset="1" stop-color="#ff1744"/></linearGradient>
  <radialGradient id="glow"><stop stop-color="#9257ff" stop-opacity=".34"/><stop offset="1" stop-color="#9257ff" stop-opacity="0"/></radialGradient>
</defs>
<rect width="${WIDTH}" height="${HEIGHT}" fill="${backgroundPaint}"/>
<circle cx="1070" cy="90" r="330" fill="url(#glow)"/>
<rect x="22" y="22" width="1156" height="716" rx="28" fill="${theme.stops[2]}" fill-opacity=".84" stroke="${frameStroke}" stroke-width="${theme.outlineRainbow ? 7 : 2}"/>
<text x="${headerX}" y="73" fill="${theme.accent}" font-family="Arial,Segoe UI,sans-serif" font-size="17px" font-weight="800" letter-spacing="3" text-anchor="${headerAnchor}">✦ ${escapeXml(kicker)}</text>
<text x="${headerX}" y="132" fill="#f5f4fb" font-family="Arial,Segoe UI,sans-serif" font-size="${titleFontSize}px" font-weight="800" text-anchor="${headerAnchor}">${escapeXml(title)}</text>
<text x="${headerX}" y="171" fill="#c6d0e0" font-family="Arial,Segoe UI,sans-serif" font-size="${subtitleFontSize}px" text-anchor="${headerAnchor}">${escapeXml(subtitle)}</text>`;
}

function finishBanner(content, footer, cosmetics) {
    const theme = resolveTheme(cosmetics);
    const footerColor = theme.backgroundRainbow ? "#ff9bdc" : theme.accent;
    const separatorColor = theme.outlineRainbow ? "url(#profileOutline)" : theme.outlineColor;
    const svg = `${content}
<rect x="64" y="688" width="1072" height="1" fill="${separatorColor}" opacity=".65"/>
<text x="64" y="718" fill="${footerColor}" font-family="Arial,Segoe UI,sans-serif" font-size="16px">${escapeXml(footer)}</text>
<text x="1136" y="718" fill="#69768d" font-family="Arial,Segoe UI,sans-serif" font-size="14px" text-anchor="end">BUSCA DE SINAIS</text>
</svg>`;
    return sharp(Buffer.from(svg)).png().toBuffer();
}

async function getCharacterImageDataUri(characterId, { landscape = false } = {}) {
    const character = rpgMaker.readCatalog().personagens.find(item => item.id === characterId);
    if (!character) {
        throw new Error(`O personagem ${characterId} não foi encontrado no catálogo RPG.`);
    }
    if (!Array.isArray(character.media) || character.media.length === 0) return null;
    const file = character?.media?.[0]?.file;
    if (typeof file !== "string" || path.basename(file) !== file) {
        throw new Error(`A imagem do personagem ${characterId} não foi encontrada no catálogo RPG.`);
    }
    const mediaRoot = path.resolve(rpgMaker.MEDIA_DIR);
    const imagePath = path.resolve(mediaRoot, file);
    if (!imagePath.startsWith(`${mediaRoot}${path.sep}`) || !fs.existsSync(imagePath)) {
        throw new Error(`O arquivo de imagem do personagem ${characterId} não existe.`);
    }
    const imageBuffer = await sharp(fs.readFileSync(imagePath))
        .resize(landscape ? 640 : 320, 400, {
            fit: landscape ? "cover" : "contain",
            ...(landscape ? { position: "north" } : {}),
            background: { r: 12, g: 20, b: 34, alpha: 0 }
        })
        .png()
        .toBuffer();
    return `data:image/png;base64,${imageBuffer.toString("base64")}`;
}

function renderCharacterImage(imageData, x, y, width, height, id, radius, stroke) {
    if (!imageData) return "";
    return `<defs><clipPath id="${id}"><rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}"/></clipPath></defs>
<image href="${imageData}" x="${x}" y="${y}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid meet" clip-path="url(#${id})"/>
<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="none" stroke="${stroke}" stroke-width="3"/>`;
}

function featuredCard({ x, name, kicker, detail, note, footer, accent, rarity, imageData, icon }) {
    const rank = RARITY_RANKS[rarity];
    const frame = `<rect x="${x + 25}" y="246" width="474" height="304" rx="24" fill="${accent}" fill-opacity=".13" stroke="${accent}" stroke-width="3"/>
<rect x="${x + 34}" y="255" width="456" height="286" rx="18" fill="none" stroke="#ffffff" stroke-opacity=".24" stroke-width="1"/>
<rect x="${x + 43}" y="318" width="125" height="174" rx="16" fill="${accent}" fill-opacity=".18" stroke="${accent}" stroke-opacity=".82" stroke-width="3"/>`;
    const art = imageData
        ? renderCharacterImage(imageData, x + 46, 321, 119, 168, `highlight-character-${x}`, 13, accent)
        : `<text x="${x + 105}" y="421" fill="${accent}" font-family="Arial,Segoe UI,sans-serif" font-size="68px" text-anchor="middle" font-weight="800">${escapeXml(icon || "✦")}</text>`;
    const textX = x + 190;
    const textWidth = 278;
    const nameFontSize = 25;
    const detailFontSize = 16;
    const nameLines = wrapBannerText(name, textWidth, nameFontSize, 2);
    const detailLines = wrapBannerText(detail, textWidth, detailFontSize, 2);
    const nameY = 360;
    const nameLineHeight = 29;
    const detailY = nameY + nameLineHeight * nameLines.length + 8;
    const detailLineHeight = 20;
    const noteY = detailY + detailLineHeight * detailLines.length + 8;
    const footerText = fitBannerText(footer, textWidth, 14);
    const noteText = fitBannerText(note, textWidth, 14);
    const rankBadge = rank
        ? `<circle cx="${x + 457}" cy="290" r="21" fill="${accent}" fill-opacity=".2" stroke="${accent}" stroke-width="2"/><text x="${x + 457}" y="297" fill="${accent}" font-family="Arial,Segoe UI,sans-serif" font-size="21px" text-anchor="middle" font-weight="900">${rank}</text>`
        : "";
    return `${frame}
${art}
${rankBadge}
<text x="${x + 58}" y="296" fill="${escapeXml(accent)}" font-family="Arial,Segoe UI,sans-serif" font-size="15px" font-weight="800" letter-spacing="1.5">${escapeXml(kicker)}</text>
${renderTextLines(nameLines, textX, nameY, nameLineHeight, nameFontSize, "#ffffff", "800")}
${renderTextLines(detailLines, textX, detailY, detailLineHeight, detailFontSize, "#e1e8f3", "700")}
<text x="${textX}" y="${noteY}" fill="#c0cbdd" font-family="Arial,Segoe UI,sans-serif" font-size="13px">${escapeXml(noteText)}</text>
<text x="${textX}" y="526" fill="#ffffff" font-family="Arial,Segoe UI,sans-serif" font-size="14px" font-weight="700">${escapeXml(footerText)}</text>`;
}

async function renderHighlightsBanner(cosmetics, specializedHighlight, localHighlight) {
    const specialized = specializedHighlight || {
        type: "bundle",
        name: "Pacote Congelado Azul-claro",
        rarity: economy.ITEM_RARITY.EPIC,
        detail: "Fundo Grafite + outline, círculo e efeito Congelado",
        duplicateReward: economy.SIGNAL_SEARCH_BUNDLES.congelado_azul.duplicateReward
    };
    const local = localHighlight || {
        name: "Sem destaque configurado",
        rarity: "",
        detail: "A Busca Local ainda não tem um prêmio em destaque",
        duplicateReward: "Configure com configbuscasinais destaque"
    };
    const specializedImage = specialized.type === "character"
        ? await getCharacterImageDataUri(specialized.id)
        : null;
    const localImage = local.type === "character"
        ? await getCharacterImageDataUri(local.characterId)
        : null;
    const content = bannerFrame(
        "BUSCA DE SINAIS",
        "Prêmios em destaque",
        "Conheça as recompensas especiais das buscas deste grupo",
        cosmetics,
        { centered: true, titleFontSize: 44, subtitleFontSize: 21 }
    );
    const localAccent = RARITY_COLORS[local.rarity] ||
        (local.rarity === "local" ? "#91dcff" : RARITY_COLORS[economy.ITEM_RARITY.COMMON]);
    const cards = [
        featuredCard({
            x: 64,
            name: specialized.name,
            kicker: `ESPECIALIZADA · ${formatRarity(specialized.rarity)}`,
            detail: specialized.detail,
            note: "Destaque da Busca Especializada",
            footer: formatHighlightDuplicateReward(specialized.duplicateReward, "Prêmio da Busca Especializada"),
            accent: RARITY_COLORS[specialized.rarity] || RARITY_COLORS[economy.ITEM_RARITY.COMMON],
            rarity: specialized.rarity,
            icon: specialized.type === "bundle" ? "❄" : "✦",
            imageData: specializedImage
        }),
        featuredCard({
            x: 576,
            name: local.name,
            kicker: `LOCAL · ${formatRarity(local.rarity)}`,
            detail: local.detail,
            note: "Destaque da Busca Local",
            footer: formatHighlightDuplicateReward(local.duplicateReward, "Prêmio definido pelos administradores"),
            accent: localAccent,
            rarity: local.rarity,
            icon: "✦",
            imageData: localImage
        })
    ].join("");
    const commands = `    <text x="600" y="609" fill="#e1d7f0" font-family="Arial,Segoe UI,sans-serif" font-size="20px" text-anchor="middle" font-weight="700">Especializada: use 🎟️ Monocromos ou SatCoins</text>
    <text x="600" y="643" fill="#e1d7f0" font-family="Arial,Segoe UI,sans-serif" font-size="20px" text-anchor="middle" font-weight="700">Local: configure com os administradores · Busca x10 disponível</text>`;
    return finishBanner(`${content}${cards}${commands}`, "Use o comando de Busca de Sinais para consultar prêmios e fazer suas buscas.", cosmetics);
}

function rewardCard(reward, index, quantity, characterImage) {
    const isSingle = quantity === 1;
    const columns = isSingle ? 1 : 5;
    const cardWidth = isSingle ? 680 : 202;
    const cardHeight = isSingle ? 420 : 126;
    const gap = isSingle ? 0 : 12;
    const rowGap = isSingle ? 0 : 50;
    const startX = isSingle ? 260 : 71;
    const startY = isSingle ? 205 : 218;
    const x = startX + (index % columns) * (cardWidth + gap);
    const y = startY + Math.floor(index / columns) * (cardHeight + rowGap);
    const color = RARITY_COLORS[reward.rarity] || RARITY_COLORS[economy.ITEM_RARITY.COMMON];
    const nameSize = isSingle ? 36 : 15;
    const detail = reward.type === "money"
        ? isSingle
            ? `${reward.duplicateBundle ? "Pacote repetido" : reward.converted ? "Conversão em SatCoins" : "Prêmio em SatCoins"} · ${formatBannerMoney(reward.amount)}`
            : `${reward.duplicateBundle ? "Pacote repetido" : reward.converted ? "Convertido" : "+"} ${formatBannerMoney(reward.amount)}`
        : reward.type === "reset"
            ? isSingle ? "Reset aplicado à sua conta" : "Reset aplicado"
            : reward.type === "character"
                ? reward.ascensionGranted
                    ? isSingle ? "Personagem repetido · +1 ponto de Ascensão" : "Duplicado · +1 Ascensão"
                    : isSingle ? "Personagem RPG adicionado ao grupo" : "Personagem RPG"
                : reward.type === "bundle"
                ? isSingle ? reward.contentsLabel : "Pacote adicionado"
            : reward.converted
                ? isSingle ? `Cosmético repetido · ${formatBannerMoney(reward.amount)}` : `Convertido · ${formatBannerMoney(reward.amount)}`
                : isSingle ? "Cosmético adicionado à coleção" : "Adicionado à coleção";
    const guaranteeLabel = reward.guarantee
        ? reward.guarantee === "work"
            ? isSingle ? "GARANTIA · RESET DE TRABALHO" : "GARANTIA"
            : RARITY_LABELS[reward.guarantee]
                ? `GARANTIA · ${RARITY_LABELS[reward.guarantee]}`
                : isSingle ? "GARANTIA ÉPICA" : "GARANTIA"
        : "";
    const icon = reward.type === "money" ? "🪙"
        : reward.type === "bundle" ? "❄"
            : reward.type === "reset" ? "↻"
                : reward.type === "market" ? "📦"
                    : reward.type === "character" ? "🧙"
                    : reward.cosmeticType === "outline" ? "◫" : "▧";
    const rarity = RARITY_LABELS[reward.rarity] || String(reward.rarity || "PRÊMIO").toUpperCase();
    const rank = RARITY_RANKS[reward.rarity] || "D";
    const isEpic = reward.rarity === economy.ITEM_RARITY.EPIC || reward.rarity === economy.ITEM_RARITY.LEGENDARY;
    const cardRarity = Object.prototype.hasOwnProperty.call(CARD_SURFACE_COLORS, reward.rarity)
        ? reward.rarity
        : economy.ITEM_RARITY.COMMON;
    const cardFill = `url(#card-${cardRarity})`;
    const status = guaranteeLabel || (reward.isNew && isEpic
        ? "NOVO"
        : reward.converted
            ? "CONVERTIDO"
            : "");
    const outline = reward.type === "cosmetic" && reward.cosmeticType === "outline"
        ? economy.PROFILE_OUTLINES[reward.cosmeticKey]
        : null;
    const background = reward.type === "cosmetic" && reward.cosmeticType === "background"
        ? economy.PROFILE_BACKGROUNDS[reward.cosmeticKey]
        : null;
    const rainbowOutline = Boolean(outline?.rainbow);
    const outlineStroke = rainbowOutline ? "url(#cardRainbow)" : outline?.color || color;
    const backgroundFill = background?.rainbow
        ? "url(#cardRainbow)"
        : background?.stops?.[1] || cardFill;
    const clipId = `result-card-${index}`;
    const artDefs = background && !background.rainbow
        ? `<linearGradient id="reward-background-${index}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${escapeXml(background.stops[0])}"/><stop offset=".58" stop-color="${escapeXml(background.stops[1])}"/><stop offset="1" stop-color="${escapeXml(background.stops[2])}"/></linearGradient>`
        : "";
    const cardBackground = background && !background.rainbow
        ? `url(#reward-background-${index})`
        : backgroundFill;
    const art = characterImage
        ? `<image href="${characterImage}" x="${x}" y="${y}" width="${cardWidth}" height="${cardHeight}" preserveAspectRatio="xMidYMid slice" opacity=".9"/>`
        : `<rect x="${x}" y="${y}" width="${cardWidth}" height="${cardHeight}" fill="${cardBackground}"/>
<circle cx="${x + cardWidth * .72}" cy="${y + cardHeight * .42}" r="${isSingle ? 145 : 54}" fill="${color}" fill-opacity=".19"/>
<text x="${x + cardWidth * .72}" y="${y + cardHeight * .64}" fill="${color}" fill-opacity=".82" font-family="Arial,Segoe UI,sans-serif" font-size="${isSingle ? 150 : 58}px" text-anchor="middle" font-weight="800">${escapeXml(icon)}</text>`;
    const outlineFrame = outline
        ? `<rect x="${x + 8}" y="${y + 8}" width="${cardWidth - 16}" height="${cardHeight - 16}" rx="${isSingle ? 24 : 12}" fill="none" stroke="${outlineStroke}" stroke-width="${rainbowOutline ? (isSingle ? 11 : 5) : (isSingle ? 7 : 3)}"/>`
        : "";
    const rankWidth = isSingle ? 156 : 112;
    const rankHeight = isSingle ? 42 : 25;
    const rankX = x + cardWidth - rankWidth - (isSingle ? 16 : 8);
    const rankY = y + (isSingle ? 16 : 7);
    const rankBadge = `<rect x="${rankX}" y="${rankY}" width="${rankWidth}" height="${rankHeight}" rx="${isSingle ? 18 : 11}" fill="#080b14" fill-opacity=".82" stroke="${color}" stroke-width="${isSingle ? 2 : 1}"/>
<circle cx="${rankX + (isSingle ? 21 : 13)}" cy="${rankY + rankHeight / 2}" r="${isSingle ? 14 : 9}" fill="${color}"/>
<text x="${rankX + (isSingle ? 21 : 13)}" y="${rankY + (isSingle ? 27 : 17)}" fill="#12131b" font-family="Arial,Segoe UI,sans-serif" font-size="${isSingle ? 17 : 11}px" text-anchor="middle" font-weight="900">${rank}</text>
<text x="${rankX + (isSingle ? 43 : 27)}" y="${rankY + (isSingle ? 27 : 17)}" fill="#ffffff" font-family="Arial,Segoe UI,sans-serif" font-size="${isSingle ? 11 : 7}px" font-weight="900" letter-spacing=".5">${escapeXml(rarity)}</text>`;
    const statusMarkup = status
        ? `<text x="${x + (isSingle ? 20 : 10)}" y="${y + (isSingle ? 40 : 18)}" fill="#ffffff" font-family="Arial,Segoe UI,sans-serif" font-size="${isSingle ? 12 : 7}px" font-weight="900" letter-spacing="1">${escapeXml(status)}</text>`
        : "";
    const nameLines = isSingle
        ? wrapBannerText(reward.name, cardWidth - 48, nameSize, 2)
        : [shorten(reward.name, 22)];
    const nameLineHeight = isSingle ? 38 : 17;
    const nameY = y + cardHeight - (isSingle ? 27 : 12) - (nameLines.length - 1) * nameLineHeight;
    const nameX = x + (isSingle ? 28 : 10);
    const outcomeLines = wrapBannerText(
        detail,
        isSingle ? 1040 : cardWidth - 8,
        isSingle ? 15 : 10,
        2
    );
    const outcomeY = y + cardHeight + (isSingle ? 21 : 15);
    const outcomeColor = reward.ascensionGranted || reward.converted ? "#f5d28a" : "#cbd2e2";
    return `<g>
<defs><clipPath id="${clipId}"><rect x="${x}" y="${y}" width="${cardWidth}" height="${cardHeight}" rx="${isSingle ? 24 : 15}"/></clipPath>${artDefs}</defs>
<g clip-path="url(#${clipId})">
<rect x="${x}" y="${y}" width="${cardWidth}" height="${cardHeight}" fill="${cardFill}"/>
${art}
<rect x="${x}" y="${y}" width="${cardWidth}" height="${cardHeight}" fill="url(#cardOverlay)"/>
</g>
<rect x="${x}" y="${y}" width="${cardWidth}" height="${cardHeight}" rx="${isSingle ? 24 : 15}" fill="none" stroke="${background?.accent || color}" stroke-width="${isSingle ? 3 : 2}"/>
${outlineFrame}${rankBadge}${statusMarkup}
${renderTextLines(nameLines, nameX, nameY, nameLineHeight, nameSize, "#ffffff", "800")}
${renderTextLines(outcomeLines, x + cardWidth / 2, outcomeY, isSingle ? 18 : 12, isSingle ? 15 : 10, outcomeColor, "700", "middle")}
</g>`;
}

async function renderResultBanner(result, cosmetics) {
    const level = result.level === "local"
        ? { label: "Local" }
        : economy.SIGNAL_SEARCH_LEVELS[result.level];
    if (!level || !Array.isArray(result.rewards) || result.rewards.length !== result.quantity) {
        throw new Error("Os dados da busca não correspondem às recompensas recebidas.");
    }
    const isBatch = result.quantity === 10;
    const state = result.level === "local"
        ? result.state
        : result.state.levels[result.level];
    const payment = result.monochromesUsed
        ? `🎟️ x${result.monochromesUsed} · 💸 ${formatBannerMoney(result.price)}`
        : `Custo ${formatBannerMoney(result.price)}`;
    const subtitle = `${level.label} · ${isBatch ? "10 sinais" : "1 sinal"} · ${payment}`;
    const characterIds = [...new Set(result.rewards
        .filter(reward => reward.type === "character")
        .map(reward => reward.characterId))];
    const characterImages = new Map(await Promise.all(characterIds.map(async id => [
        id,
        await getCharacterImageDataUri(id, { landscape: true })
    ])));
    let content = bannerFrame(
        "BUSCA DE SINAIS",
        "Resultado da busca",
        subtitle,
        cosmetics,
        { centered: true, titleFontSize: 42, subtitleFontSize: 19 }
    );
    content += result.rewards.map((reward, index) =>
        rewardCard(reward, index, result.quantity, characterImages.get(reward.characterId))
    ).join("");
    const guarantees = result.level === "local"
        ? Object.entries(state.pullsUntilGuarantee || {})
            .filter(([, pulls]) => pulls !== null && pulls !== undefined)
            .map(([rarity, pulls]) => `${RARITY_LABELS[rarity] || rarity} em até ${pulls} busca(s)`)
            .join(" · ")
        : [
            Number.isFinite(state.pullsUntilEpic) ? `Épico em até ${state.pullsUntilEpic} busca(s)` : "",
            state.pullsUntilWorkReset === null || state.pullsUntilWorkReset === undefined
                ? ""
                : `Reset de trabalho em até ${state.pullsUntilWorkReset} busca(s)`
        ].filter(Boolean).join(" · ");
    const footer = [`Carteira: ${formatBannerMoney(result.balance)}`, guarantees].filter(Boolean).join(" · ");
    return finishBanner(content, footer, cosmetics);
}

module.exports = { renderHighlightsBanner, renderResultBanner };
