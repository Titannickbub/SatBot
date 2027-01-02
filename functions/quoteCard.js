const sharp = require("sharp");

const WIDTH = 960;
const MAX_CONTENT_LENGTH = 2400;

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

function renderDiscord({ author, text, time, accentColor, avatar }) {
    const lines = wrapText(text, 62);
    const height = Math.max(124, 92 + lines.length * 36);
    const color = /^#[0-9a-f]{6}$/i.test(accentColor || "") ? accentColor : "#f2f3f5";
    const initialsText = escapeXml(initials(author));
    const svg = `<svg width="${WIDTH}" height="${height}" xmlns="http://www.w3.org/2000/svg">
<rect width="${WIDTH}" height="${height}" fill="#313338"/>
<circle cx="76" cy="65" r="26" fill="#41434a"/>
<text x="76" y="72" fill="#f2f3f5" text-anchor="middle" font-family="Arial,Segoe UI,sans-serif" font-size="16px" font-weight="700">${initialsText}</text>
<text x="118" y="70" fill="${color}" font-family="Arial,Segoe UI,sans-serif" font-size="21px" font-weight="700">${escapeXml(truncate(author, 38))}</text>
<text x="906" y="70" fill="#949ba4" text-anchor="end" font-family="Arial,Segoe UI,sans-serif" font-size="14px">${escapeXml(time)}</text>
${lineMarkup(lines, { x: 118, y: 111, lineHeight: 36, fontSize: 24, color: "#dbdee1" })}
</svg>`;
    return compositeAvatar(svg, avatar, { x: 50, y: 39, size: 52 });
}

function renderWhatsApp({ author, text, time, accentColor, avatar }) {
    const lines = wrapText(text, 61);
    const height = Math.max(148, 112 + lines.length * 35);
    const bubbleHeight = height - 20;
    const color = /^#[0-9a-f]{6}$/i.test(accentColor || "")
        ? accentColor
        : ["#53bdeb", "#e07cba", "#f0a85b", "#8bcf78", "#b28de0"][Array.from(author).length % 5];
    const initialsText = escapeXml(initials(author));
    const svg = `<svg width="${WIDTH}" height="${height}" xmlns="http://www.w3.org/2000/svg">
<rect width="${WIDTH}" height="${height}" fill="#0b141a"/>
<circle cx="890" cy="25" r="110" fill="#16232b" opacity=".55"/>
<circle cx="20" cy="${height - 5}" r="150" fill="#142129" opacity=".4"/>
<path d="M88 22h790a22 22 0 0 1 22 22v${bubbleHeight - 44}a22 22 0 0 1-22 22H88a22 22 0 0 1-22-22V44a22 22 0 0 1 22-22Z" fill="#202c33"/>
<path d="M72 55 54 68l24 2Z" fill="#202c33"/>
<circle cx="45" cy="68" r="22" fill="${color}"/>
<text x="45" y="74" fill="#10191f" text-anchor="middle" font-family="Arial,Segoe UI,sans-serif" font-size="14px" font-weight="700">${initialsText}</text>
<text x="112" y="60" fill="${color}" font-family="Arial,Segoe UI,sans-serif" font-size="17px" font-weight="700">${escapeXml(truncate(author, 42))}</text>
${lineMarkup(lines, { x: 112, y: 96, lineHeight: 35, fontSize: 23, color: "#e9edef" })}
<text x="852" y="${height - 35}" fill="#8696a0" text-anchor="end" font-family="Arial,Segoe UI,sans-serif" font-size="13px">${escapeXml(time)}</text>
</svg>`;
    return compositeAvatar(svg, avatar, { x: 23, y: 46, size: 44 });
}

function renderWhatsAppSticker({ author, text, time, avatar }) {
    const maxLines = 10;
    const maxCharacters = 34;
    const lines = wrapText(truncate(text, maxLines * maxCharacters), maxCharacters);
    if (lines.length > maxLines) {
        lines.length = maxLines;
        lines[maxLines - 1] = `${Array.from(lines[maxLines - 1]).slice(0, maxCharacters - 1).join("")}…`;
    }

    const colors = ["#53bdeb", "#e07cba", "#f0a85b", "#8bcf78", "#b28de0"];
    const color = colors[Array.from(author).length % colors.length];
    const initialsText = escapeXml(initials(author));
    const svg = `<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">
<path d="M56 18h400a38 38 0 0 1 38 38v400a38 38 0 0 1-38 38H56a38 38 0 0 1-38-38V56a38 38 0 0 1 38-38Z" fill="#202c33"/>
<path d="M52 82 22 106l34 4Z" fill="#202c33"/>
<circle cx="79" cy="82" r="26" fill="${color}"/>
<text x="79" y="88" fill="#10191f" text-anchor="middle" font-family="Arial,Segoe UI,sans-serif" font-size="16px" font-weight="700">${initialsText}</text>
<text x="119" y="78" fill="${color}" font-family="Arial,Segoe UI,sans-serif" font-size="21px" font-weight="700">${escapeXml(truncate(author, 30))}</text>
${lineMarkup(lines, { x: 48, y: 151, lineHeight: 28, fontSize: 20, color: "#e9edef" })}
<text x="460" y="476" fill="#8696a0" text-anchor="end" font-family="Arial,Segoe UI,sans-serif" font-size="14px">${escapeXml(time)}</text>
</svg>`;
    return compositeAvatar(svg, avatar, { x: 53, y: 56, size: 52 });
}

function renderTelegram({ author, text, time, accentColor, avatar }) {
    const lines = wrapText(text, 63);
    const height = Math.max(150, 114 + lines.length * 35);
    const color = /^#[0-9a-f]{6}$/i.test(accentColor || "") ? accentColor : "#4a9fd8";
    const initialsText = escapeXml(initials(author));
    const svg = `<svg width="${WIDTH}" height="${height}" xmlns="http://www.w3.org/2000/svg">
<rect width="${WIDTH}" height="${height}" fill="#dbe5eb"/>
<circle cx="895" cy="15" r="155" fill="#cddfe8" opacity=".7"/>
<rect x="74" y="22" width="850" height="${height - 38}" rx="22" fill="#ffffff"/>
<path d="M82 55 58 72l27 2Z" fill="#ffffff"/>
<circle cx="48" cy="70" r="23" fill="${color}"/>
<text x="48" y="76" fill="#ffffff" text-anchor="middle" font-family="Arial,Segoe UI,sans-serif" font-size="14px" font-weight="700">${initialsText}</text>
<text x="112" y="60" fill="${color}" font-family="Arial,Segoe UI,sans-serif" font-size="18px" font-weight="700">${escapeXml(truncate(author, 42))}</text>
${lineMarkup(lines, { x: 112, y: 98, lineHeight: 35, fontSize: 23, color: "#222f3a" })}
<text x="890" y="${height - 33}" fill="#7fa7b8" text-anchor="end" font-family="Arial,Segoe UI,sans-serif" font-size="13px">${escapeXml(time)}</text>
</svg>`;
    return compositeAvatar(svg, avatar, { x: 25, y: 47, size: 46 });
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
