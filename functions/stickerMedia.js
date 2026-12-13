const sharp = require("sharp");
const { detectBufferFormat, convertMediaToGif } = require("./gifAdapter");

function hasAnimatedRawFlag(mediaObj) {
    const raw = mediaObj?.raw || {};
    return raw.is_animated === true ||
        raw.is_video === true ||
        raw.isAnimated === true ||
        raw.animated === true;
}

async function analyzeStickerMedia(buffer, mediaObj) {
    const format = detectBufferFormat(buffer);
    const mimeType = String(mediaObj?.mimeType || "").toLowerCase();
    const type = String(mediaObj?.type || "").toLowerCase();
    const metadata = await sharp(buffer, { animated: true, failOn: "none" }).metadata();
    const pages = Number(metadata?.pages || 1);

    const animated = hasAnimatedRawFlag(mediaObj) ||
        type === "video" ||
        mimeType.includes("video/") ||
        format.isMp4 ||
        pages > 1;

    return {
        animated,
        format,
        pages,
        inputExt: format.ext === "bin" ? "webm" : format.ext
    };
}

async function convertStickerToMedia(buffer, mediaObj) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        throw new Error("A figurinha não contém dados válidos.");
    }

    const analysis = await analyzeStickerMedia(buffer, mediaObj);

    if (analysis.animated) {
        if (analysis.format.isRealGif) {
            return { buffer, animated: true, format: "gif" };
        }

        if (analysis.format.isMp4 || /^(webm|mkv|avi|mov)$/i.test(analysis.inputExt)) {
            const gifBuffer = await convertMediaToGif(buffer, analysis.inputExt);
            return { buffer: gifBuffer, animated: true, format: "gif" };
        }

        const gifBuffer = await sharp(buffer, { animated: true, failOn: "none" })
            .gif({ loop: 0 })
            .toBuffer();
        return { buffer: gifBuffer, animated: true, format: "gif" };
    }

    const pngBuffer = await sharp(buffer)
        .png()
        .toBuffer();
    return { buffer: pngBuffer, animated: false, format: "png" };
}

module.exports = { analyzeStickerMedia, convertStickerToMedia };
