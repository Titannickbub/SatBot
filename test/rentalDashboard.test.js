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
    assert.match(html, /<strong>RPG Maker<\/strong>/);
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
});
