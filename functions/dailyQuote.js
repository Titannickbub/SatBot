const cheerio = require("cheerio");
const api = require("./api");
const economy = require("./economy");
const groupSettings = require("./groupSettings");

const PENSADOR_URL = "https://www.pensador.com/frase_do_dia/";
const SETTINGS_KEY = "dailyQuote";

function getBrazilDateKey(now = new Date()) {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Sao_Paulo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(now);

    const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return `${values.year}-${values.month}-${values.day}`;
}

function getScopeTarget(message) {
    const scope = economy.getScope(message);
    if (!scope) return null;

    if (scope.platform === "discord") {
        return {
            platform: "discord",
            id: scope.id,
            type: "server"
        };
    }

    if (scope.platform === "whatsapp") {
        return {
            platform: "whatsapp",
            id: scope.id,
            type: "group"
        };
    }

    if (scope.platform === "telegram") {
        return {
            platform: "telegram",
            id: scope.id,
            type: message?.raw?.chat?.type === "channel" ? "channel" : "group"
        };
    }

    return null;
}

function extractQuote(html) {
    const $ = cheerio.load(String(html || ""));
    const card = $(".thought-card").first();
    const quote = card.find(".frase").first().text().replace(/\s+/g, " ").trim();
    const author = card.find('a[href*="/autor/"]').first().text().replace(/\s+/g, " ").trim();

    if (!quote) {
        throw new Error("Não foi possível encontrar a frase do dia no Pensador.");
    }

    return {
        quote,
        author: author || "Autor não informado"
    };
}

async function fetchQuote() {
    const html = await api.fetchText(PENSADOR_URL);
    return extractQuote(html);
}

function isCurrentQuote(value, dateKey) {
    return Boolean(
        value &&
        typeof value === "object" &&
        value.date === dateKey &&
        typeof value.quote === "string" &&
        value.quote.trim()
    );
}

async function getDailyQuote(message, now = new Date()) {
    const target = getScopeTarget(message);
    if (!target) {
        throw new Error("Este comando só funciona em grupos ou servidores.");
    }

    const dateKey = getBrazilDateKey(now);
    const data = groupSettings.loadSettings(target.platform, target.id, target.type);
    const settings = data.settings || (data.settings = {});
    const savedQuote = settings[SETTINGS_KEY];

    if (isCurrentQuote(savedQuote, dateKey)) {
        return {
            ...savedQuote,
            fromCache: true
        };
    }

    const fetched = await fetchQuote();
    const quote = {
        date: dateKey,
        quote: fetched.quote,
        author: fetched.author,
        sourceUrl: PENSADOR_URL,
        fetchedAt: now.toISOString()
    };

    settings[SETTINGS_KEY] = quote;
    if (!groupSettings.saveSettings(target.platform, target.id, target.type, data, message)) {
        throw new Error("Não foi possível salvar a frase do dia neste grupo ou servidor.");
    }

    return {
        ...quote,
        fromCache: false
    };
}

module.exports = {
    PENSADOR_URL,
    getBrazilDateKey,
    getScopeTarget,
    extractQuote,
    getDailyQuote
};
