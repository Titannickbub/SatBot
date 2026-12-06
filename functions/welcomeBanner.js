const sharp = require("sharp");

const WIDTH = 1200;
const HEIGHT = 630;
const AVATAR_SIZE = 224;
const AVATAR_LEFT = 842;
const AVATAR_TOP = 190;
const LOGO_SIZE = 72;
const LOGO_LEFT = 76;
const LOGO_TOP = 68;
const DEFAULT_ACCENT = "#a99dff";

function escapeXml(value) {
    return String(value ?? "")
        .replace(/[\u0000-\u001f\u007f]/g, "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

function initials(name) {
    return String(name || "Membro")
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map(part => Array.from(part)[0] || "")
        .join("")
        .toUpperCase();
}

function accentFromRgb([redByte, greenByte, blueByte]) {
    const red = redByte / 255;
    const green = greenByte / 255;
    const blue = blueByte / 255;
    const maximum = Math.max(red, green, blue);
    const minimum = Math.min(red, green, blue);
    const difference = maximum - minimum;
    if (difference < 0.08) return DEFAULT_ACCENT;

    let hue;
    if (maximum === red) hue = ((green - blue) / difference) % 6;
    else if (maximum === green) hue = (blue - red) / difference + 2;
    else hue = (red - green) / difference + 4;
    hue *= 60;
    if (hue < 0) hue += 360;

    const lightness = Math.min(0.66, Math.max(0.5, (maximum + minimum) / 2));
    const saturation = Math.min(0.86, Math.max(0.64, difference / (1 - Math.abs(2 * lightness - 1))));
    const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
    const second = chroma * (1 - Math.abs((hue / 60) % 2 - 1));
    const offset = lightness - chroma / 2;
    const channels = hue < 60 ? [chroma, second, 0]
        : hue < 120 ? [second, chroma, 0]
            : hue < 180 ? [0, chroma, second]
                : hue < 240 ? [0, second, chroma]
                    : hue < 300 ? [second, 0, chroma]
                        : [chroma, 0, second];
    return `#${channels.map(channel => Math.round((channel + offset) * 255).toString(16).padStart(2, "0")).join("")}`;
}

async function getAccentColor(backdrop, hasCustomBackground) {
    if (!hasCustomBackground) return DEFAULT_ACCENT;
    const sample = await sharp(backdrop)
        .resize(1, 1)
        .removeAlpha()
        .raw()
        .toBuffer();
    return accentFromRgb(sample);
}

function defaultBackground() {
    return Buffer.from(`<svg width="${WIDTH}" height="${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
<defs><linearGradient id="background" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#314778"/><stop offset=".52" stop-color="#171d32"/><stop offset="1" stop-color="#090c14"/></linearGradient><radialGradient id="glow"><stop stop-color="${DEFAULT_ACCENT}" stop-opacity=".48"/><stop offset="1" stop-color="${DEFAULT_ACCENT}" stop-opacity="0"/></radialGradient></defs>
<rect width="${WIDTH}" height="${HEIGHT}" fill="url(#background)"/><circle cx="1020" cy="90" r="420" fill="url(#glow)"/>
<path d="M0 520 520 0h150L150 630H0zm550 110L1200 80v150L700 630z" fill="#ffffff" opacity=".025"/>
</svg>`);
}

async function createCircularImage(image, size) {
    const fallback = Buffer.from(`<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="badge" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${DEFAULT_ACCENT}"/><stop offset="1" stop-color="#54c5c7"/></linearGradient></defs><rect width="${size}" height="${size}" fill="url(#badge)"/><text x="50%" y="54%" fill="#ffffff" font-family="Arial,Segoe UI,sans-serif" font-size="${Math.round(size * 0.4)}" font-weight="800" text-anchor="middle" dominant-baseline="middle">${escapeXml(initials(image.initials))}</text></svg>`);
    if (!Buffer.isBuffer(image.buffer)) return fallback;

    return sharp(image.buffer, { limitInputPixels: 20_000_000 })
        .rotate()
        .resize(size, size, { fit: "cover" })
        .composite([{
            input: Buffer.from(`<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="white"/></svg>`),
            blend: "dest-in"
        }])
        .png()
        .toBuffer();
}

async function renderWelcomeBanner({
    name,
    groupName,
    memberCount,
    background,
    avatar,
    groupLogo,
    eventType = "welcome"
}) {
    const isGoodbye = eventType === "goodbye";
    const safeName = escapeXml(String(name || "Novo membro").trim().slice(0, 48));
    const safeGroup = escapeXml(String(groupName || "nosso grupo").trim().slice(0, 40));
    const nameFontSize = safeName.length > 22 ? 38 : safeName.length > 15 ? 46 : 56;
    const countLabel = isGoodbye
        ? "OBRIGADO POR FAZER PARTE"
        : Number.isFinite(Number(memberCount)) && Number(memberCount) > 0
            ? `VOCÊ É O MEMBRO Nº ${Math.floor(Number(memberCount))}`
            : "É BOM TER VOCÊ AQUI";
    const groupLabel = isGoodbye ? "VOCÊ FEZ PARTE DE" : "VOCÊ ENTROU EM";
    const eventLabel = isGoodbye ? "DESPEDIDA" : "NOVO MEMBRO";
    const title = isGoodbye ? "Sentiremos sua falta," : "Seja bem-vindo(a),";
    const subtitle = isGoodbye
        ? "Obrigado por fazer parte da comunidade."
        : "Que bom ter você por aqui.";
    const backdrop = Buffer.isBuffer(background)
        ? await sharp(background, { limitInputPixels: 20_000_000 })
            .rotate()
            .resize(WIDTH, HEIGHT, { fit: "cover" })
            .png()
            .toBuffer()
        : defaultBackground();
    const accent = await getAccentColor(backdrop, Buffer.isBuffer(background));
    const atmosphericBackdrop = Buffer.isBuffer(background)
        ? await sharp(backdrop).blur(12).modulate({ brightness: 0.78, saturation: 1.12 }).png().toBuffer()
        : backdrop;
    const overlay = Buffer.from(`<svg width="${WIDTH}" height="${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
<defs>
  <linearGradient id="shade" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#080b12" stop-opacity=".88"/><stop offset=".62" stop-color="#080b12" stop-opacity=".55"/><stop offset="1" stop-color="#080b12" stop-opacity=".22"/></linearGradient>
  <linearGradient id="card" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#111827" stop-opacity=".58"/><stop offset="1" stop-color="#111827" stop-opacity=".16"/></linearGradient>
  <radialGradient id="halo"><stop stop-color="${accent}" stop-opacity=".26"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></radialGradient>
</defs>
<rect width="${WIDTH}" height="${HEIGHT}" fill="url(#shade)"/>
<path d="M770 0h430v630H700c80-106 110-221 91-345C779 169 771 78 770 0z" fill="${accent}" opacity=".06"/>
<circle cx="954" cy="302" r="208" fill="url(#halo)"/>
<circle cx="954" cy="302" r="173" fill="none" stroke="${accent}" stroke-opacity=".18" stroke-width="1"/>
<circle cx="954" cy="302" r="158" fill="none" stroke="#ffffff" stroke-opacity=".08" stroke-width="1"/>
<rect x="48" y="52" width="744" height="526" rx="32" fill="url(#card)" stroke="#ffffff" stroke-opacity=".16" stroke-width="1.5"/>
<rect x="48" y="52" width="5" height="526" rx="2.5" fill="${accent}" opacity=".9"/>
<rect x="28" y="28" width="1144" height="574" rx="28" fill="none" stroke="#ffffff" stroke-opacity=".18" stroke-width="2"/>
<circle cx="${LOGO_LEFT + LOGO_SIZE / 2}" cy="${LOGO_TOP + LOGO_SIZE / 2}" r="${LOGO_SIZE / 2 + 5}" fill="none" stroke="${accent}" stroke-opacity=".9" stroke-width="2"/>
<text x="166" y="91" fill="${accent}" font-family="Arial,Segoe UI,sans-serif" font-size="13" font-weight="800" letter-spacing="2.5">${groupLabel}</text>
<text x="166" y="119" fill="#ffffff" font-family="Arial,Segoe UI,sans-serif" font-size="22" font-weight="700">${safeGroup}</text>
<rect x="78" y="176" width="172" height="34" rx="17" fill="${accent}" fill-opacity=".16" stroke="${accent}" stroke-opacity=".55"/>
<circle cx="96" cy="193" r="4" fill="${accent}"/><text x="110" y="198" fill="#f3f0ff" font-family="Arial,Segoe UI,sans-serif" font-size="12" font-weight="800" letter-spacing="1.3">${eventLabel}</text>
<text x="78" y="282" fill="#ffffff" font-family="Arial,Segoe UI,sans-serif" font-size="29" font-weight="600">${title}</text>
<text x="74" y="356" fill="#ffffff" font-family="Arial,Segoe UI,sans-serif" font-size="${nameFontSize}" font-weight="800">${safeName}</text>
<text x="80" y="402" fill="#e0e5f1" font-family="Arial,Segoe UI,sans-serif" font-size="21">${subtitle}</text>
<rect x="78" y="444" width="620" height="1" fill="#ffffff" opacity=".2"/>
<rect x="78" y="470" width="384" height="62" rx="18" fill="#070a12" fill-opacity=".38" stroke="${accent}" stroke-opacity=".36"/>
<circle cx="105" cy="501" r="6" fill="${accent}"/><text x="124" y="507" fill="#e1e6f2" font-family="Arial,Segoe UI,sans-serif" font-size="16" font-weight="800" letter-spacing=".8">${escapeXml(countLabel)}</text>
</svg>`);
    const avatarBuffer = await createCircularImage({ buffer: avatar, initials: name }, AVATAR_SIZE);
    const logoBuffer = await createCircularImage({ buffer: groupLogo, initials: groupName }, LOGO_SIZE);
    const avatarFrame = Buffer.from(`<svg width="${WIDTH}" height="${HEIGHT}" xmlns="http://www.w3.org/2000/svg"><circle cx="${AVATAR_LEFT + AVATAR_SIZE / 2}" cy="${AVATAR_TOP + AVATAR_SIZE / 2}" r="${AVATAR_SIZE / 2 + 11}" fill="none" stroke="${accent}" stroke-opacity=".95" stroke-width="8"/><circle cx="${AVATAR_LEFT + AVATAR_SIZE / 2}" cy="${AVATAR_TOP + AVATAR_SIZE / 2}" r="${AVATAR_SIZE / 2 + 23}" fill="none" stroke="#ffffff" stroke-opacity=".34" stroke-width="2"/><circle cx="${AVATAR_LEFT + AVATAR_SIZE / 2}" cy="${AVATAR_TOP + AVATAR_SIZE / 2}" r="${AVATAR_SIZE / 2 - 4}" fill="none" stroke="#ffffff" stroke-opacity=".9" stroke-width="2"/></svg>`);

    return sharp(atmosphericBackdrop)
        .composite([
            { input: overlay },
            { input: logoBuffer, left: LOGO_LEFT, top: LOGO_TOP },
            { input: avatarBuffer, left: AVATAR_LEFT, top: AVATAR_TOP },
            { input: avatarFrame }
        ])
        .png()
        .toBuffer();
}

module.exports = { renderWelcomeBanner };
