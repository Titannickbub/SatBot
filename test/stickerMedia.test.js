const test = require("node:test");
const assert = require("node:assert/strict");
const sharp = require("sharp");
const command = require("../commands/sticker/toimg");
const { convertStickerToMedia } = require("../functions/stickerMedia");

test("toimg/togif supports every platform and both command names", () => {
    assert.deepEqual(command.platformSupport, {
        discord: "full",
        telegram: "full",
        whatsapp: "full"
    });
    assert.ok(command.aliases.includes("togif"));
});

test("sticker conversion returns PNG for static stickers", async () => {
    const source = await sharp({
        create: {
            width: 2,
            height: 2,
            channels: 4,
            background: { r: 255, g: 0, b: 0, alpha: 1 }
        }
    }).png().toBuffer();

    const converted = await convertStickerToMedia(source, {
        type: "sticker",
        mimeType: "image/webp"
    });

    assert.equal(converted.animated, false);
    assert.equal(converted.format, "png");
    assert.equal(converted.buffer.slice(1, 4).toString("ascii"), "PNG");
});

test("toimg executes on Discord, Telegram and WhatsApp", async () => {
    const source = await sharp({
        create: {
            width: 2,
            height: 2,
            channels: 4,
            background: { r: 0, g: 255, b: 0, alpha: 1 }
        }
    }).png().toBuffer();

    for (const platform of ["discord", "telegram", "whatsapp"]) {
        let sent = null;
        const message = {
            platform,
            media: {
                type: "sticker",
                mimeType: "image/webp",
                getBuffer: async () => source
            },
            react: async () => {},
            replyImg: async payload => {
                sent = payload;
            },
            reply: async payload => {
                sent = payload;
            }
        };

        await command.execute(message);
        assert.ok(sent?.image);
        assert.equal(sent.image.slice(1, 4).toString("ascii"), "PNG");
    }
});
