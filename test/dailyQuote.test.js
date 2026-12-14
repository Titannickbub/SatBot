const assert = require("node:assert/strict");
const test = require("node:test");
const api = require("../functions/api");
const groupSettings = require("../functions/groupSettings");
const dailyQuote = require("../functions/dailyQuote");

function restoreProperty(object, key, original) {
    object[key] = original;
}

test("daily quote resolves Discord server and WhatsApp/Telegram groups", () => {
    assert.deepEqual(dailyQuote.getScopeTarget({
        platform: "discord",
        raw: { guild: { id: "guild-1" } }
    }), { platform: "discord", id: "guild-1", type: "server" });

    assert.deepEqual(dailyQuote.getScopeTarget({
        platform: "whatsapp",
        chatId: "group-1@g.us"
    }), { platform: "whatsapp", id: "group-1@g.us", type: "group" });

    assert.deepEqual(dailyQuote.getScopeTarget({
        platform: "telegram",
        chatId: "-1001",
        raw: { chat: { type: "supergroup" } }
    }), { platform: "telegram", id: "-1001", type: "group" });
});

test("daily quote fetches once per Brazil date and saves at the highest scope", async t => {
    const originalFetchText = api.fetchText;
    const originalLoadSettings = groupSettings.loadSettings;
    const originalSaveSettings = groupSettings.saveSettings;
    t.after(() => {
        restoreProperty(api, "fetchText", originalFetchText);
        restoreProperty(groupSettings, "loadSettings", originalLoadSettings);
        restoreProperty(groupSettings, "saveSettings", originalSaveSettings);
    });

    let fetchCount = 0;
    let saved;
    let stored = { settings: {} };
    api.fetchText = async () => {
        fetchCount += 1;
        return [
            '<div class="thought-card">',
            '<p class="frase">Uma frase em português.</p>',
            '<a href="/autor/autor-teste/">Autor Teste</a>',
            "</div>"
        ].join("");
    };
    groupSettings.loadSettings = (platform, id, type) => {
        assert.equal(platform, "discord");
        assert.equal(id, "guild-1");
        assert.equal(type, "server");
        return stored;
    };
    groupSettings.saveSettings = (platform, id, type, data) => {
        saved = { platform, id, type, data };
        stored = data;
        return true;
    };

    const message = {
        platform: "discord",
        raw: { guild: { id: "guild-1" } }
    };
    const first = await dailyQuote.getDailyQuote(message, new Date("2026-12-14T15:00:00Z"));
    const cached = await dailyQuote.getDailyQuote(message, new Date("2026-12-14T18:00:00Z"));

    assert.equal(fetchCount, 1);
    assert.equal(first.fromCache, false);
    assert.equal(cached.fromCache, true);
    assert.equal(saved.platform, "discord");
    assert.equal(saved.type, "server");
    assert.equal(saved.data.settings.dailyQuote.quote, "Uma frase em português.");
    assert.equal(saved.data.settings.dailyQuote.author, "Autor Teste");
});

test("daily quote uses a saved quote only while its Brazil date matches", async t => {
    const originalFetchText = api.fetchText;
    const originalLoadSettings = groupSettings.loadSettings;
    const originalSaveSettings = groupSettings.saveSettings;
    t.after(() => {
        restoreProperty(api, "fetchText", originalFetchText);
        restoreProperty(groupSettings, "loadSettings", originalLoadSettings);
        restoreProperty(groupSettings, "saveSettings", originalSaveSettings);
    });

    let fetchCount = 0;
    let stored = {
        settings: {
            dailyQuote: {
                date: "2026-12-14",
                quote: "Frase antiga.",
                author: "Autor antigo"
            }
        }
    };
    api.fetchText = async () => {
        fetchCount += 1;
        return '<div class="thought-card"><p class="frase">Frase nova.</p><a href="/autor/nova/">Autor Novo</a></div>';
    };
    groupSettings.loadSettings = () => stored;
    groupSettings.saveSettings = (platform, id, type, data) => {
        stored = data;
        return true;
    };

    const message = {
        platform: "whatsapp",
        chatId: "group-1@g.us"
    };
    const result = await dailyQuote.getDailyQuote(message, new Date("2026-12-15T03:00:00Z"));

    assert.equal(fetchCount, 1);
    assert.equal(result.quote, "Frase nova.");
    assert.equal(result.date, "2026-12-15");
    assert.equal(stored.settings.dailyQuote.quote, "Frase nova.");
});
