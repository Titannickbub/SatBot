const sharp = require("sharp");

const MAX_CONTENT_LENGTH = 2400;
const MAX_PRINT_WIDTH = 920;

function escapeXml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

function truncate(value, limit) {
    const characters = Array.from(String(value ?? ""));
    if (characters.length <= limit) return characters.join("");
    return `${characters.slice(0, limit - 1).join("")}…`;
}

function wrapText(text, maxCharacters) {
    const lines = [];
    for (const paragraph of String(text || "").replace(/\r\n?/g, "\n").split("\n")) {
        if (!paragraph.trim()) {
            lines.push("");
            continue;
        }

        let line = "";
        for (const word of paragraph.trim().split(/\s+/)) {
            const characters = Array.from(word);
            while (characters.length > maxCharacters) {
                if (line) {
                    lines.push(line);
                    line = "";
                }
                lines.push(characters.splice(0, maxCharacters).join(""));
            }

            const remainingWord = characters.join("");
            if (!remainingWord) continue;
            if (!line) {
                line = remainingWord;
            } else if (Array.from(`${line} ${remainingWord}`).length <= maxCharacters) {
                line += ` ${remainingWord}`;
            } else {
                lines.push(line);
                line = remainingWord;
            }
        }
        if (line) lines.push(line);
    }
    return lines.length ? lines : [""];
}

function formatTime(timestamp) {
    const value = timestamp instanceof Date ? timestamp.getTime() : Number(timestamp);
    if (!Number.isFinite(value) || value <= 0) return "";
    return new Date(value).toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit"
    });
}

function initials(name) {
    return Array.from(String(name || "U").trim().split(/\s+/).slice(0, 2).map(part => part[0] || "").join(""))
        .join("")
        .toUpperCase() || "U";
}

function lineMarkup(lines, { x, y, lineHeight, fontSize, color }) {
    return lines.map((line, index) =>
        `<text x="${x}" y="${y + index * lineHeight}" fill="${color}" font-family="Arial,Segoe UI,sans-serif" font-size="${fontSize}px">${escapeXml(line) || " "}</text>`
    ).join("");
}

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function getLongestLine(lines) {
    return Math.max(...lines.map(line => Array.from(line).length), 1);
}

function getDynamicWidth(lines, author, { min = 440, max = MAX_PRINT_WIDTH, charWidth = 10 } = {}) {
    const textWidth = getLongestLine(lines) * charWidth + 180;
    const authorWidth = Array.from(author).length * 9 + 170;
    return Math.round(clamp(Math.max(textWidth, authorWidth), min, max));
}

function getWhatsAppTicks(x, y, color = "#53bdeb") {
    return `<path d="m${x} ${y} 5 5 10-11m-5 11 5 5 10-11" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function renderDiscord({ author, text, time, accentColor, avatar }) {
    const measuredLines = wrapText(text, 72);
    const width = getDynamicWidth(measuredLines, author, { min: 460, charWidth: 10.5 });
    const maxCharacters = Math.floor((width - 205) / 11.5);
    const lines = wrapText(text, maxCharacters);
    const height = Math.max(104, 76 + lines.length * 29);
    const color = /^#[0-9a-f]{6}$/i.test(accentColor || "") ? accentColor : "#f2f3f5";
    const initialsText = escapeXml(initials(author));
    const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
<rect width="${width}" height="${height}" fill="#313338"/>
<circle cx="34" cy="37" r="20" fill="#41434a"/>
<text x="34" y="42" fill="#f2f3f5" text-anchor="middle" font-family="Arial,Segoe UI,sans-serif" font-size="13px" font-weight="700">${initialsText}</text>
<text x="65" y="34" fill="${color}" font-family="Arial,Segoe UI,sans-serif" font-size="17px" font-weight="700">${escapeXml(truncate(author, 38))}</text>
<text x="65" y="53" fill="#949ba4" font-family="Arial,Segoe UI,sans-serif" font-size="11px">${escapeXml(time)}</text>
${lineMarkup(lines, { x: 65, y: 82, lineHeight: 30, fontSize: 21, color: "#dbdee1" })}
</svg>`;
    return compositeAvatar(svg, avatar, { x: 14, y: 17, size: 40 });
}

function renderWhatsApp({ author, text, time, accentColor, avatar }) {
    const measuredLines = wrapText(text, 64);
    const width = getDynamicWidth(measuredLines, author, { min: 440, charWidth: 11 });
    const bubbleRight = width - 14;
    const textX = 88;
    const maxCharacters = Math.max(12, Math.floor((bubbleRight - textX - 18) / 11.5));
    const lines = wrapText(text, maxCharacters);
    const height = Math.max(150, 124 + lines.length * 30);
    const bubbleHeight = height - 18;
    const color = /^#[0-9a-f]{6}$/i.test(accentColor || "")
        ? accentColor
        : ["#53bdeb", "#e07cba", "#f0a85b", "#8bcf78", "#b28de0"][Array.from(author).length % 5];
    const initialsText = escapeXml(initials(author));
    const shownTime = time || formatTime(Date.now());
    const footerY = height - 27;
    const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
<rect width="${width}" height="${height}" fill="#0b141a"/>
<circle cx="${width - 12}" cy="18" r="82" fill="#16232b" opacity=".55"/>
<rect x="57" y="10" width="${bubbleRight - 57}" height="${bubbleHeight}" rx="18" fill="#202c33"/>
<path d="M58 39 43 51l20 2Z" fill="#202c33"/>
<circle cx="39" cy="46" r="18" fill="${color}"/>
<text x="39" y="51" fill="#10191f" text-anchor="middle" font-family="Arial,Segoe UI,sans-serif" font-size="12px" font-weight="700">${initialsText}</text>
<text x="${textX}" y="35" fill="${color}" font-family="Arial,Segoe UI,sans-serif" font-size="14px" font-weight="700">${escapeXml(truncate(author, 42))}</text>
${lineMarkup(lines, { x: textX, y: 63, lineHeight: 30, fontSize: 20, color: "#e9edef" })}
<text x="${width - 45}" y="${footerY}" fill="#8696a0" text-anchor="end" font-family="Arial,Segoe UI,sans-serif" font-size="11px">${escapeXml(shownTime)}</text>
${getWhatsAppTicks(width - 36, footerY - 5)}
</svg>`;
    return compositeAvatar(svg, avatar, { x: 21, y: 28, size: 36 });
}

function renderWhatsAppSticker({ author, text, time, avatar }) {
    const stickerText = truncate(text, 180);
    let lines = wrapText(stickerText, 29);
    if (lines.length > 8) {
        lines = lines.slice(0, 8);
        lines[7] = `${Array.from(lines[7]).slice(0, 27).join("")}…`;
    }

    const colors = ["#53bdeb", "#e07cba", "#f0a85b", "#8bcf78", "#b28de0"];
    const color = colors[Array.from(author).length % colors.length];
    const initialsText = escapeXml(initials(author));
    const maxLine = getLongestLine(lines);
    const authorWidth = Array.from(author).length * 7.2;
    const bubbleWidth = Math.round(clamp(Math.max(maxLine * 10.4 + 76, authorWidth + 128, 280), 280, 468));
    const bubbleHeight = 104 + lines.length * 28;
    const padding = 12;
    const width = bubbleWidth + padding * 2;
    const height = bubbleHeight + padding * 2;
    const left = padding;
    const top = padding;
    const bubbleRight = left + bubbleWidth;
    const shownTime = time || formatTime(Date.now());
    const footerY = top + bubbleHeight - 15;
    const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
<rect x="${left}" y="${top}" width="${bubbleWidth}" height="${bubbleHeight}" rx="18" fill="#202c33"/>
<path d="M${left + 3} ${top + 29} ${left - 10} ${top + 40} ${left + 8} ${top + 42}Z" fill="#202c33"/>
<circle cx="${left + 32}" cy="${top + 31}" r="17" fill="${color}"/>
<text x="${left + 32}" y="${top + 36}" fill="#10191f" text-anchor="middle" font-family="Arial,Segoe UI,sans-serif" font-size="11px" font-weight="700">${initialsText}</text>
<text x="${left + 60}" y="${top + 28}" fill="${color}" font-family="Arial,Segoe UI,sans-serif" font-size="14px" font-weight="700">${escapeXml(truncate(author, 28))}</text>
${lineMarkup(lines, { x: left + 20, y: top + 72, lineHeight: 28, fontSize: 19, color: "#e9edef" })}
<text x="${bubbleRight - 41}" y="${footerY}" fill="#8696a0" text-anchor="end" font-family="Arial,Segoe UI,sans-serif" font-size="11px">${escapeXml(shownTime)}</text>
${getWhatsAppTicks(bubbleRight - 33, footerY - 4, "#53bdeb")}
</svg>`;
    return compositeAvatar(svg, avatar, { x: left + 15, y: top + 14, size: 34 });
}

function renderTelegram({ author, text, time, accentColor, avatar }) {
    const measuredLines = wrapText(text, 68);
    const width = getDynamicWidth(measuredLines, author, { min: 360, charWidth: 10.5 });
    const maxCharacters = Math.floor((width - 176) / 10.5);
    const lines = wrapText(text, maxCharacters);
    const height = Math.max(126, 91 + lines.length * 27);
    const color = /^#[0-9a-f]{6}$/i.test(accentColor || "") ? accentColor : "#4a9fd8";
    const initialsText = escapeXml(initials(author));
    const bubbleWidth = width - 66;
    const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
<rect width="${width}" height="${height}" fill="#dbe5eb"/>
<circle cx="${width - 15}" cy="13" r="95" fill="#cddfe8" opacity=".7"/>
<rect x="54" y="12" width="${bubbleWidth}" height="${height - 24}" rx="18" fill="#ffffff"/>
<path d="M58 40 42 53l21 2Z" fill="#ffffff"/>
<circle cx="32" cy="43" r="17" fill="${color}"/>
<text x="32" y="48" fill="#ffffff" text-anchor="middle" font-family="Arial,Segoe UI,sans-serif" font-size="11px" font-weight="700">${initialsText}</text>
<text x="78" y="34" fill="${color}" font-family="Arial,Segoe UI,sans-serif" font-size="14px" font-weight="700">${escapeXml(truncate(author, 42))}</text>
<text x="78" y="51" fill="#7a8b98" font-family="Arial,Segoe UI,sans-serif" font-size="10px">${escapeXml(time)}</text>
${lineMarkup(lines, { x: 78, y: 77, lineHeight: 26, fontSize: 18, color: "#222f3a" })}
</svg>`;
    return compositeAvatar(svg, avatar, { x: 15, y: 26, size: 34 });
}

async function compositeAvatar(svg, avatar, { x, y, size }) {
    const image = sharp(Buffer.from(svg, "utf8"));
    if (Buffer.isBuffer(avatar) && avatar.length) {
        const mask = Buffer.from(
            `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="white"/></svg>`
        );
        const avatarBuffer = await sharp(avatar)
            .resize(size, size, { fit: "cover" })
            .composite([{ input: mask, blend: "dest-in" }])
            .png()
            .toBuffer();
        image.composite([{ input: avatarBuffer, left: x, top: y }]);
    }
    return image.png().toBuffer();
}

async function renderQuoteCard({ platform, author, text, timestamp, accentColor, avatar, square = false }) {
    const data = {
        author: truncate(String(author || "Usuário"), 80),
        text: truncate(String(text || "Mensagem sem texto"), MAX_CONTENT_LENGTH),
        time: formatTime(timestamp),
        accentColor,
        avatar
    };

    if (platform === "discord") return renderDiscord(data);
    if (platform === "whatsapp" && square) return renderWhatsAppSticker(data);
    if (platform === "whatsapp") return renderWhatsApp(data);
    return renderTelegram(data);
}

module.exports = { renderQuoteCard, wrapText };
