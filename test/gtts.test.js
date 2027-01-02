const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const command = require("../commands/utilitarios/gtts");
const voiceMessage = require("../functions/voiceMessage");
const { mergeAudioParts, sanitizeSpeechText, toOggOpus } = voiceMessage;

const { LANGUAGES, parseRequest, getLanguageList } = command._internals;

test("gtts: defaults to Portuguese and accepts explicit languages", () => {
    assert.deepEqual(parseRequest(["ola", "mundo"], "gtts"), {
        language: "pt",
        text: "ola mundo"
    });
    assert.deepEqual(parseRequest(["en", "hello", "world"], "gtts"), {
        language: "en",
        text: "hello world"
    });
    assert.deepEqual(parseRequest(["zh-CN", "你好"], "gtts"), {
        language: "zh-CN",
        text: "你好"
    });
});

test("gtts: accepts both language-list forms", () => {
    assert.equal(parseRequest(["idiomas"], "gtts").showLanguages, true);
    assert.equal(parseRequest([], "gtts_idiomas").showLanguages, true);
    assert.match(getLanguageList(), /`pt` — Português/);
    assert.match(getLanguageList(), /`en` — Inglês/);
});

test("gtts: flags unsupported language codes and uses normal text by default", () => {
    assert.match(parseRequest(["xx", "hello"], "gtts").error, /não suportado/);
    assert.deepEqual(parseRequest(["ola"], "gtts"), {
        language: "pt",
        text: "ola"
    });
});

test("gtts: joins audio segments and rejects empty service responses", () => {
    const audio = mergeAudioParts([
        { base64: Buffer.from("audio ").toString("base64") },
        { base64: Buffer.from("gerado").toString("base64") }
    ]);
    assert.deepEqual(audio, Buffer.from("audio gerado"));
    assert.throws(() => mergeAudioParts([]), /não retornou áudio/);
});

test("gtts: includes Portuguese in the supported languages", () => {
    assert.ok(Object.hasOwn(LANGUAGES, "pt"));
});

test("speech text: removes symbols and formatting while preserving punctuation", () => {
    assert.equal(
        sanitizeSpeechText("**Olá, mundo!** 😊 — 50% & bem-vindo..."),
        "Olá, mundo! — 50 bem-vindo..."
    );
    assert.equal(sanitizeSpeechText("✨🔥"), "");
    assert.equal(sanitizeSpeechText("Cafe\u0301, amigo!"), "Café, amigo!");
});

test("voice messages: converts generated MP3 into OGG/Opus", async () => {
    const mp3 = fs.readFileSync(path.join(__dirname, "..", "sinal.mp3"));
    const voice = await toOggOpus(mp3);
    assert.equal(voice.toString("ascii", 0, 4), "OggS");
    assert.ok(voice.includes(Buffer.from("OpusHead")));
});
