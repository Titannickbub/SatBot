const assert = require("node:assert/strict");
const test = require("node:test");
const rentalDashboard = require("../functions/rentalDashboard");

test("superuser dashboard links to RPG Maker from its navigation and home cards", () => {
    const html = rentalDashboard.render("home", {
        platform: "discord",
        settings: { enabledPlatforms: {} },
        plans: [],
        orders: [],
        subscriptions: [],
        suggestions: [],
        onlyChats: { whitelist: {} }
    });

    assert.equal(
        (html.match(/href="\/painel-rpg-maker\?plataforma=discord"/g) || []).length,
        2
    );
    assert.equal(
        (html.match(/href="\/painel-su\/vip-global\?plataforma=discord"/g) || []).length,
        2
    );
    assert.match(html, /<strong>RPG Maker<\/strong>/);
    assert.match(html, /<strong>VIP Global<\/strong>/);
});

test("superuser dashboard links to global signal search settings", () => {
    const home = rentalDashboard.render("home", {
        platform: "discord",
        settings: { enabledPlatforms: {} },
        plans: [],
        orders: [],
        subscriptions: [],
        suggestions: [],
        onlyChats: { whitelist: {} }
    });
    const settings = rentalDashboard.render("signals", { platform: "discord" });

    assert.equal(
        (home.match(/href="\/painel-su\/busca-sinais\?plataforma=discord"/g) || []).length,
        2
    );
    assert.match(home, /<strong>Busca de Sinais<\/strong>/);
    assert.match(settings, /Destaque da Busca Especializada/);
    assert.match(settings, /\/api\/account\/su\/signal-search/);
    assert.match(settings, /showStyledConfirm/);
    assert.match(settings, /showStyledPrompt/);

    const suggestions = rentalDashboard.render("suggestions", {
        platform: "discord",
        suggestionSettings: { enabled: true, channels: {} },
        suggestions: [{
            id: 12,
            type: "suggestion",
            status: "pending",
            platform: "discord",
            userId: "suggestion-author",
            name: "Autor",
            chatId: "test-channel",
            createdAt: Date.now(),
            text: "Sugestão de teste"
        }, {
            id: 13,
            type: "bug",
            status: "pending",
            platform: "discord",
            userId: "bug-author",
            name: "Autor",
            chatId: "test-channel",
            createdAt: Date.now(),
            text: "Bug de teste"
        }, {
            id: 14,
            status: "pending",
            platform: "discord",
            userId: "legacy-author",
            name: "Autor",
            chatId: "test-channel",
            createdAt: Date.now(),
            text: "Registro antigo"
        }]
    });
    assert.match(suggestions, /Confirmar o envio da resposta padrão ao autor/);
    assert.match(suggestions, /mensagem personalizada para acrescentar à resposta padrão/);
    assert.match(suggestions, /customMessage/);
    assert.match(suggestions, /data-suggestion-type="suggestion"/);
    assert.match(suggestions, /data-suggestion-type="bug"/);
    assert.match(suggestions, /data-suggestion-type="unclassified"/);
    assert.match(suggestions, /id="suggestionTypeFilter"/);
    assert.match(suggestions, /suggestionFilterEmpty/);
    for (const [, script] of suggestions.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
        assert.doesNotThrow(() => new Function(script));
    }
});
