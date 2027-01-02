const {
    MAX_SPEECH_TEXT_LENGTH,
    sanitizeSpeechText,
    sendSpeech
} = require("../../functions/voiceMessage");

const MAX_TEXT_LENGTH = MAX_SPEECH_TEXT_LENGTH;
const LANGUAGES = {
    af: "Africâner",
    ar: "Árabe",
    bg: "Búlgaro",
    bn: "Bengali",
    bs: "Bósnio",
    ca: "Catalão",
    cs: "Tcheco",
    cy: "Galês",
    da: "Dinamarquês",
    de: "Alemão",
    el: "Grego",
    en: "Inglês",
    eo: "Esperanto",
    es: "Espanhol",
    et: "Estoniano",
    fi: "Finlandês",
    fr: "Francês",
    gu: "Gujarati",
    hi: "Hindi",
    hr: "Croata",
    he: "Hebraico",
    hu: "Húngaro",
    id: "Indonésio",
    is: "Islandês",
    it: "Italiano",
    ja: "Japonês",
    jw: "Javanês",
    km: "Khmer",
    kn: "Canarês",
    ko: "Coreano",
    la: "Latim",
    lv: "Letão",
    lt: "Lituano",
    mk: "Macedônio",
    ml: "Malaiala",
    mr: "Marata",
    ms: "Malaio",
    mt: "Maltês",
    my: "Birmanês",
    ne: "Nepalês",
    nl: "Holandês",
    no: "Norueguês",
    pl: "Polonês",
    pt: "Português",
    ro: "Romeno",
    ru: "Russo",
    si: "Cingalês",
    sk: "Eslovaco",
    sq: "Albanês",
    sr: "Sérvio",
    su: "Sundanês",
    sv: "Sueco",
    sw: "Suaíli",
    ta: "Tâmil",
    te: "Telugu",
    th: "Tailandês",
    tl: "Filipino",
    tr: "Turco",
    uk: "Ucraniano",
    ur: "Urdu",
    vi: "Vietnamita",
    "zh-CN": "Chinês (simplificado)",
    "zh-TW": "Chinês (tradicional)"
};
const LANGUAGE_CODES = Object.fromEntries(
    Object.keys(LANGUAGES).map(code => [code.toLowerCase(), code])
);

function getLanguageList() {
    return Object.entries(LANGUAGES)
        .map(([code, name]) => `\`${code}\` — ${name}`)
        .join("\n");
}

function parseRequest(args, command) {
    const values = Array.isArray(args) ? args : [];
    if (command === "gtts_idiomas" || values[0]?.toLowerCase() === "idiomas") {
        return { showLanguages: true };
    }

    const first = String(values[0] || "");
    const languageCode = first.toLowerCase();
    if (LANGUAGE_CODES[languageCode]) {
        return {
            language: LANGUAGE_CODES[languageCode],
            text: values.slice(1).join(" ").trim()
        };
    }
    if (/^[a-z]{2}(?:-[a-z]{2})?$/i.test(first) && values.length > 1) {
        return { error: `Idioma não suportado: \`${first}\`. Use \`gtts idiomas\` para ver a lista.` };
    }

    return {
        language: "pt",
        text: values.join(" ").trim()
    };
}

module.exports = {
    name: "gtts",
    aliases: ["gtts_idiomas"],
    category: "utilitarios",
    description: `    🔊 Transforma texto em áudio usando o Google TTS. Envia como mensagem de voz quando a plataforma oferece esse formato.

{prefix}gtts pt ola mundo
{prefix}gtts en hello world
{prefix}gtts ola mundo
{prefix}gtts idiomas
{prefix}gtts_idiomas`,
    usage: "{prefix}gtts [idioma] <texto>",
    examples: [
        "{prefix}gtts pt ola mundo",
        "{prefix}gtts en hello world",
        "{prefix}gtts ola mundo",
        "{prefix}gtts idiomas"
    ],

    async execute(message) {
        const request = parseRequest(message.args, message.command);
        if (request.showLanguages) {
            return message.reply({
                text: `🌐 *Idiomas disponíveis:*\n\n${getLanguageList()}`
            });
        }
        if (request.error) {
            return message.reply({ text: `❌ ${request.error}` });
        }
        const speechText = sanitizeSpeechText(request.text);
        if (!speechText) {
            return message.reply({
                text: `❌ Informe o texto para transformar em áudio.\nExemplo: ${message.prefix || "!"}gtts ola mundo`
            });
        }
        if (speechText.length > MAX_TEXT_LENGTH) {
            return message.reply({
                text: `❌ O texto pode ter no máximo ${MAX_TEXT_LENGTH} caracteres.`
            });
        }

        try {
            await message.react?.("⏳");
            await sendSpeech(message, speechText, request.language);
            await message.react?.("✅");
        } catch (error) {
            console.error("[GTTS] Falha ao gerar áudio:", error);
            if (typeof message.react === "function") {
                await message.react("❌").catch(() => {});
            }
            return message.reply({
                text: "❌ Não foi possível gerar o áudio agora. Tente novamente mais tarde."
            });
        }
    },

    _internals: {
        LANGUAGES,
        MAX_TEXT_LENGTH,
        getLanguageList,
        parseRequest,
        sanitizeSpeechText
    }
};
