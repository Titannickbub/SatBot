const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const WIDTH = 1200;
const HEIGHT = 1500;
const LOGO_PATH = path.join(__dirname, "..", "assets", "satbot-favicon.png");

function escapeXml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

function fitText(value, maxLength) {
    const characters = Array.from(String(value ?? ""));
    if (characters.length <= maxLength) return characters.join("");
    return `${characters.slice(0, maxLength - 1).join("")}…`;
}

async function renderTransferBanner({
    senderName,
    senderId,
    recipientName,
    recipientId,
    amount,
    reference,
    transferredAt,
    platform,
    groupId
}) {
    const sender = fitText(senderName || senderId || "Conta SatBot", 38);
    const recipient = fitText(recipientName || recipientId || "Conta SatBot", 38);
    const sourceId = fitText(senderId || "—", 48);
    const targetId = fitText(recipientId || "—", 48);
    const transferValue = fitText(String(amount || "0.00").replace(/💷/g, "").trim(), 18);
    const transferReference = fitText(reference || "—", 32);
    const date = new Date(transferredAt).toLocaleString("pt-BR");
    const safeDate = fitText(date, 32);
    const scope = fitText(`${String(platform || "").toUpperCase()} · ${groupId || "Grupo local"}`, 48);
    const amountFontSize = Math.max(54, 100 - Math.max(0, Array.from(transferValue).length - 8) * 4);
    const disclaimer = "SatCoins são dinheiro fictício do SatBot, sem valor monetário real.";
    const svg = `<svg width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
<defs>
  <linearGradient id="background" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#211636"/><stop offset="1" stop-color="#101827"/></linearGradient>
  <linearGradient id="header" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7359db"/><stop offset="1" stop-color="#3d59b8"/></linearGradient>
  <linearGradient id="amount" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6653d9"/><stop offset="1" stop-color="#3d78d6"/></linearGradient>
  <filter id="shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="20" stdDeviation="24" flood-color="#02040a" flood-opacity=".5"/></filter>
</defs>
<rect width="${WIDTH}" height="${HEIGHT}" fill="url(#background)"/>
<circle cx="1120" cy="90" r="290" fill="#a99dff" opacity=".08"/>
<circle cx="50" cy="1390" r="240" fill="#58d6a3" opacity=".06"/>
<rect x="55" y="46" width="1090" height="1408" rx="38" fill="#111827" stroke="#596487" stroke-opacity=".45" stroke-width="2" filter="url(#shadow)"/>
<path d="M93 48h1014a38 38 0 0 1 38 38v310H55V86a38 38 0 0 1 38-38Z" fill="url(#header)"/>
<rect x="122" y="110" width="126" height="126" rx="30" fill="#ffffff" fill-opacity=".16" stroke="#ffffff" stroke-opacity=".35" stroke-width="2"/>
<text x="292" y="145" fill="#ffffff" font-family="Arial,Segoe UI,sans-serif" font-size="24px" font-weight="800" letter-spacing="3">SATBOT</text>
<text x="292" y="196" fill="#ffffff" font-family="Arial,Segoe UI,sans-serif" font-size="30px" font-weight="800">COMPROVANTE DE TRANSFERÊNCIA</text>
<text x="292" y="235" fill="#e2e4ff" font-family="Arial,Segoe UI,sans-serif" font-size="17px" font-weight="600">${escapeXml(scope)}</text>
<rect x="744" y="267" width="348" height="52" rx="26" fill="#ffffff" fill-opacity=".15" stroke="#ffffff" stroke-opacity=".38"/>
<circle cx="776" cy="293" r="7" fill="#9cf0cf"/>
<text x="796" y="300" fill="#eafff5" font-family="Arial,Segoe UI,sans-serif" font-size="16px" font-weight="800" letter-spacing="1">TRANSFERÊNCIA CONCLUÍDA</text>
<text x="600" y="480" fill="#9ba9c3" font-family="Arial,Segoe UI,sans-serif" font-size="17px" font-weight="800" letter-spacing="3" text-anchor="middle">VALOR TRANSFERIDO</text>
<rect x="130" y="520" width="940" height="214" rx="24" fill="url(#amount)" opacity=".14" stroke="#9d91ff" stroke-opacity=".5" stroke-width="2"/>
<text x="600" y="642" fill="#f7f6ff" font-family="Arial,Segoe UI,sans-serif" font-size="${amountFontSize}px" font-weight="800" text-anchor="middle">${escapeXml(transferValue)}</text>
<text x="600" y="690" fill="#b9c9ff" font-family="Arial,Segoe UI,sans-serif" font-size="19px" font-weight="800" letter-spacing="4" text-anchor="middle">SATCOINS</text>
<text x="145" y="810" fill="#8f9db8" font-family="Arial,Segoe UI,sans-serif" font-size="15px" font-weight="800" letter-spacing="2">ORIGEM</text>
<rect x="130" y="834" width="940" height="150" rx="20" fill="#ffffff" fill-opacity=".045" stroke="#ffffff" stroke-opacity=".12"/>
<circle cx="190" cy="909" r="29" fill="#6254bd" fill-opacity=".35"/>
<text x="190" y="919" fill="#d9d4ff" font-family="Arial,Segoe UI,sans-serif" font-size="25px" font-weight="800" text-anchor="middle">↗</text>
<text x="246" y="892" fill="#9aa9c3" font-family="Arial,Segoe UI,sans-serif" font-size="14px" font-weight="800" letter-spacing="1">ENVIADO POR</text>
<text x="246" y="932" fill="#f2f5ff" font-family="Arial,Segoe UI,sans-serif" font-size="32px" font-weight="800">${escapeXml(sender)}</text>
<text x="246" y="962" fill="#aab7ce" font-family="Arial,Segoe UI,sans-serif" font-size="20px" font-weight="600">ID ${escapeXml(sourceId)}</text>
<text x="145" y="1040" fill="#8f9db8" font-family="Arial,Segoe UI,sans-serif" font-size="15px" font-weight="800" letter-spacing="2">DESTINO</text>
<rect x="130" y="1064" width="940" height="150" rx="20" fill="#ffffff" fill-opacity=".045" stroke="#ffffff" stroke-opacity=".12"/>
<circle cx="190" cy="1139" r="29" fill="#388b79" fill-opacity=".35"/>
<text x="190" y="1149" fill="#b9f1dc" font-family="Arial,Segoe UI,sans-serif" font-size="25px" font-weight="800" text-anchor="middle">↓</text>
<text x="246" y="1122" fill="#9aa9c3" font-family="Arial,Segoe UI,sans-serif" font-size="14px" font-weight="800" letter-spacing="1">RECEBIDO POR</text>
<text x="246" y="1162" fill="#f2f5ff" font-family="Arial,Segoe UI,sans-serif" font-size="32px" font-weight="800">${escapeXml(recipient)}</text>
<text x="246" y="1192" fill="#aab7ce" font-family="Arial,Segoe UI,sans-serif" font-size="20px" font-weight="600">ID ${escapeXml(targetId)}</text>
<rect x="130" y="1262" width="940" height="84" rx="16" fill="#ffffff" fill-opacity=".035"/>
<text x="160" y="1297" fill="#8f9db8" font-family="Arial,Segoe UI,sans-serif" font-size="12px" font-weight="800" letter-spacing="1">REFERÊNCIA</text>
<text x="160" y="1324" fill="#dbe2f5" font-family="Arial,Segoe UI,sans-serif" font-size="16px" font-weight="700">${escapeXml(transferReference)}</text>
<text x="610" y="1297" fill="#8f9db8" font-family="Arial,Segoe UI,sans-serif" font-size="12px" font-weight="800" letter-spacing="1">DATA E HORA</text>
<text x="610" y="1324" fill="#dbe2f5" font-family="Arial,Segoe UI,sans-serif" font-size="16px" font-weight="700">${escapeXml(safeDate)}</text>
<path d="M130 1380h940" stroke="#ffffff" stroke-opacity=".14"/>
<text x="600" y="1412" fill="#ffd58d" font-family="Arial,Segoe UI,sans-serif" font-size="15px" font-weight="800" text-anchor="middle">${escapeXml(disclaimer)}</text>
<text x="600" y="1437" fill="#9aa9c3" font-family="Arial,Segoe UI,sans-serif" font-size="12px" font-weight="600" text-anchor="middle">Registro de uma economia virtual. Não é comprovante de pagamento real.</text>
</svg>`;

    const logo = await sharp(await fs.promises.readFile(LOGO_PATH))
        .resize(100, 100, { fit: "contain" })
        .png()
        .toBuffer();

    return sharp(Buffer.from(svg))
        .composite([{ input: logo, left: 135, top: 123 }])
        .png()
        .toBuffer();
}

module.exports = { renderTransferBanner };
