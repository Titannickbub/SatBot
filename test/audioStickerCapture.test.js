const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { findAudioSticker, saveAudioStickerSample } = require("../functions/audioStickerCapture");

test("finds direct and wrapped audio stickers but ignores regular stickers", () => {
    const audio = { mimetype: "audio/ogg" };
    const sticker = { mimetype: "image/webp", audioMessage: audio };

    assert.deepEqual(findAudioSticker({ stickerMessage: sticker }), { sticker, audio });
    assert.deepEqual(findAudioSticker({
        ephemeralMessage: {
            message: {
                audioStickerMessage: { message: { stickerMessage: sticker } }
            }
        }
    }), { sticker, audio });
    assert.equal(findAudioSticker({ stickerMessage: { mimetype: "image/webp" } }), null);
});

test("writes sticker metadata and both downloaded media files to a JSON sample", async () => {
    const outputDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "satbot-audio-sticker-"));
    try {
        const stickerBytes = Buffer.from("webp-data");
        const audioBytes = Buffer.from("ogg-data");
        const message = {
            key: { id: "sample-1", remoteJid: "owner@s.whatsapp.net" },
            messageTimestamp: 123,
            pushName: "Owner",
            message: {
                audioStickerMessage: {
                    message: {
                        stickerMessage: {
                            mimetype: "image/webp",
                            fileLength: 8,
                            mediaKey: Uint8Array.from([1, 2, 3]),
                            audioMessage: { mimetype: "audio/ogg", seconds: 1, waveform: Buffer.from([4, 5]) }
                        }
                    }
                }
            }
        };
        const calls = [];
        const result = await saveAudioStickerSample({
            message,
            outputDirectory,
            getFileBuffer: async (media, type) => {
                calls.push(type);
                return type === "sticker" ? stickerBytes : audioBytes;
            }
        });

        assert.deepEqual(calls, ["sticker", "audio"]);
        assert.equal(result.complete, true);
        const sample = JSON.parse(fs.readFileSync(result.filePath, "utf8"));
        assert.equal(sample.message.key.id, "sample-1");
        assert.equal(sample.message.content.audioStickerMessage.message.stickerMessage.fileLength, 8);
        assert.equal(
            sample.message.content.audioStickerMessage.message.stickerMessage.mediaKey.data,
            Buffer.from([1, 2, 3]).toString("base64")
        );
        assert.equal(
            sample.message.content.audioStickerMessage.message.stickerMessage.audioMessage.waveform.data,
            Buffer.from([4, 5]).toString("base64")
        );
        assert.equal(sample.media.sticker.base64, stickerBytes.toString("base64"));
        assert.equal(sample.media.audio.base64, audioBytes.toString("base64"));
    } finally {
        fs.rmSync(outputDirectory, { recursive: true, force: true });
    }
});

test("persists download errors rather than reporting an incomplete sample as complete", async () => {
    const outputDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "satbot-audio-sticker-"));
    try {
        const result = await saveAudioStickerSample({
            message: {
                key: { id: "sample-2" },
                message: { stickerMessage: { audioMessage: {} } }
            },
            outputDirectory,
            getFileBuffer: async (_media, type) => {
                if (type === "audio") throw new Error("audio unavailable");
                return Buffer.from("sticker");
            }
        });

        assert.equal(result.complete, false);
        const sample = JSON.parse(fs.readFileSync(result.filePath, "utf8"));
        assert.equal(sample.media.audio, undefined);
        assert.equal(sample.downloadErrors.audio, "audio unavailable");
    } finally {
        fs.rmSync(outputDirectory, { recursive: true, force: true });
    }
});
