const fs = require("fs");
const os = require("os");
const path = require("path");
const sharp = require("sharp");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);
const FRAME_RATE = 8;
const COLORS = [
    "#ff1744",
    "#ff9100",
    "#ffea00",
    "#00e676",
    "#00e5ff",
    "#2979ff",
    "#d500f9",
    "#ff4081"
];

function escapeXml(value) {
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

function wrapText(text, maxCharacters) {
    const lines = [];
    for (const paragraph of text.split("\n")) {
        let line = "";
        for (const word of paragraph.trim().split(/\s+/).filter(Boolean)) {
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

function prepareLines(inputText) {
    const text = String(inputText || "")
        .replace(/\r\n?/g, "\n")
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
        .trim();
    const characters = Array.from(text);
    if (!characters.length) {
        throw new Error("Informe o texto que será exibido na figurinha.");
    }
    if (characters.length > 96) {
        throw new Error("O texto da figurinha pode ter no máximo 96 caracteres.");
    }

    const lines = wrapText(text, 16);
    if (lines.length > 6) {
        throw new Error("O texto da figurinha pode ocupar no máximo 6 linhas.");
    }
    return lines;
}

function renderFrame(lines, color, definitions = "") {
    const longestLine = Math.max(...lines.map(line => Array.from(line).length), 1);
    const fontSize = Math.max(34, Math.min(76, Math.floor(448 / (longestLine * 0.62))));
    const lineHeight = Math.round(fontSize * 1.18);
    const firstBaseline = 256 - ((lines.length - 1) * lineHeight) / 2 + fontSize * 0.34;
    const textElements = lines.map((line, index) => {
        const y = Math.round(firstBaseline + index * lineHeight);
        const escapedLine = escapeXml(line);
        return `<text x="256" y="${y}" text-anchor="middle" font-family="Arial,Segoe UI,sans-serif" font-size="${fontSize}px" font-weight="900" font-style="italic" fill="${color}" stroke="#111820" stroke-width="9" stroke-linejoin="round" paint-order="stroke">${escapedLine}</text>`;
    }).join("");

    return `<svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">${definitions}${textElements}</svg>`;
}

async function createAttpPng(inputText) {
    const lines = prepareLines(inputText);
    const definitions = `<defs><linearGradient id="attp2Rgb" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="#ff0000"/><stop offset="50%" stop-color="#00ff00"/><stop offset="100%" stop-color="#0000ff"/></linearGradient></defs>`;
    const svg = renderFrame(lines, "url(#attp2Rgb)", definitions);
    return sharp(Buffer.from(svg)).png().toBuffer();
}

function getFfmpegPath() {
    try {
        return require("@ffmpeg-installer/ffmpeg").path;
    } catch {
        return "ffmpeg";
    }
}

async function createAttpGif(inputText) {
    const lines = prepareLines(inputText);

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "satbot-attp-"));
    const inputPattern = path.join(tempDir, "frame_%02d.png");
    const outputPath = path.join(tempDir, "animation.gif");

    try {
        await Promise.all(COLORS.map(async (color, index) => {
            const framePath = path.join(tempDir, `frame_${String(index).padStart(2, "0")}.png`);
            const frame = await sharp(Buffer.from(renderFrame(lines, color))).png().toBuffer();
            fs.writeFileSync(framePath, frame);
        }));

        await execFileAsync(getFfmpegPath(), [
            "-y",
            "-framerate", String(FRAME_RATE),
            "-start_number", "0",
            "-i", inputPattern,
            "-filter_complex", "[0:v]split[a][b];[a]palettegen=reserve_transparent=1[p];[b][p]paletteuse=alpha_threshold=128",
            "-loop", "0",
            outputPath
        ], { timeout: 30000, windowsHide: true });

        return fs.readFileSync(outputPath);
    } finally {
        for (let index = 0; index < COLORS.length; index += 1) {
            const framePath = path.join(tempDir, `frame_${String(index).padStart(2, "0")}.png`);
            try {
                fs.unlinkSync(framePath);
            } catch (error) {
                if (error.code !== "ENOENT") {
                    console.warn(`[ATTP] Não foi possível remover o quadro temporário:`, error.message);
                }
            }
        }
        try {
            fs.unlinkSync(outputPath);
        } catch (error) {
            if (error.code !== "ENOENT") {
                console.warn("[ATTP] Não foi possível remover a animação temporária:", error.message);
            }
        }
        try {
            fs.rmdirSync(tempDir);
        } catch (error) {
            if (error.code !== "ENOENT") {
                console.warn("[ATTP] Não foi possível remover a pasta temporária:", error.message);
            }
        }
    }
}

module.exports = { createAttpGif, createAttpPng };
