const assert = require("node:assert/strict");
const test = require("node:test");
const vm = require("node:vm");
const { renderPage } = require("../functions/rpgWebDashboard");

test("RPG dashboard renders contextual navigation and web-only battle guidance", () => {
    const page = renderPage({
        page: "batalhas",
        botName: "SatBot",
        userName: "Jogador",
        selectedPlatform: "discord",
        selectedGroupId: "guild-1",
        selectedGroupName: "Guilda de teste"
    });

    assert.match(page, /href="\/rpg\/catalogo(?:\?|")/);
    assert.match(page, /href="\/rpg\/ajuda(?:\?|")/);
    assert.match(page, /href="\/rpg\/equipe(?:\?|")/);
    assert.match(page, /href="\/rpg\/batalhas(?:\?|")/);
    assert.match(page, /href="\/rpg\/catalogo\?plataforma=discord&amp;grupo=guild-1"/);
    assert.match(page, /Guilda de teste/);
    assert.match(page, /Batalhas web entre jogadores web/);
    assert.match(page, /Turnos de até 2 minutos/);
    assert.match(page, /por até 30 minutos/);
    assert.doesNotMatch(page, /<select\b|Conta Central|selecionar plataforma/i);
    assert.match(page, /data-move=/);
    assert.match(page, /data-target=/);
    assert.match(page, /\/api\/account\/rpg/);
    const script = page.match(/<script>([\s\S]*?)<\/script>/)?.[1];
    assert.ok(script);
    assert.doesNotThrow(() => new Function(script));
});

test("RPG dashboard escapes account data before embedding it in HTML and script state", () => {
    const page = renderPage({
        page: "inicio",
        botName: "</title><script>alert(1)</script>",
        userName: "<img src=x onerror=alert(1)>",
        selectedPlatform: "telegram",
        selectedGroupId: "123",
        selectedGroupName: "</script><script>alert(2)</script>"
    });

    assert.doesNotMatch(page, /<img src=x onerror=alert\(1\)>/);
    assert.doesNotMatch(page, /<script>alert\(2\)<\/script>/);
    assert.match(page, /\\u003c\/script\\u003e/);
});

test("RPG catalog is franchise-neutral and includes a base filter", () => {
    const home = renderPage({
        page: "inicio",
        botName: "SatBot"
    });
    const page = renderPage({
        page: "catalogo",
        botName: "SatBot",
        selectedPlatform: "discord",
        selectedGroupId: "guild-1"
    });

    assert.match(home, /CRÔNICAS DO RPG/);
    assert.match(home, /<strong>RPG<\/strong>/);
    assert.doesNotMatch(home, /Re:Zero/);
    assert.doesNotMatch(page, /Re:Zero/);
    assert.match(page, /id="catalogBaseFilter"/);
    assert.match(page, /Todas as bases/);
    assert.match(page, /Filtre por base de origem/);
    assert.match(page, /filteredCharacters/);
    assert.match(page, /toLocaleLowerCase\("pt-BR"\)/);
});

test("RPG catalog filters characters by their registered base", async () => {
    const page = renderPage({
        page: "catalogo",
        botName: "SatBot",
        selectedPlatform: "discord",
        selectedGroupId: "guild-1"
    });
    const script = page.match(/<script>([\s\S]*?)<\/script>/)?.[1];
    const listeners = {};
    const nodes = {
        groupStatus: { textContent: "", classList: { add() {}, remove() {} } },
        catalogBaseFilter: {
            value: "",
            addEventListener(event, callback) { listeners[event] = callback; }
        },
        catalogCount: { textContent: "" },
        catalogGrid: { innerHTML: "" }
    };
    const catalog = {
        personagens: [
            { id: 1, nome: "Sakura", base: "Naruto", hp: 100 },
            { id: 2, nome: "Subaru", base: "Re:Zero", hp: 120 }
        ],
        golpes: []
    };
    const context = {
        document: { getElementById: id => nodes[id] || null },
        fetch: async (_url, options) => {
            const action = JSON.parse(options.body).action;
            const payload = action === "catalog"
                ? { catalog }
                : { catalog, group: { name: "Guilda", platform: "Discord" }, battle: null };
            return { ok: true, json: async () => payload };
        }
    };

    vm.runInNewContext(script, context);
    await new Promise(resolve => setImmediate(resolve));

    assert.match(nodes.catalogGrid.innerHTML, /Sakura/);
    assert.match(nodes.catalogGrid.innerHTML, /Subaru/);
    assert.doesNotMatch(nodes.catalogGrid.innerHTML, /Nv\. NaN/);
    assert.equal(nodes.catalogCount.textContent, "2 personagens");

    nodes.catalogBaseFilter.value = "Naruto";
    listeners.change();
    assert.match(nodes.catalogGrid.innerHTML, /Sakura/);
    assert.doesNotMatch(nodes.catalogGrid.innerHTML, /Subaru/);
    assert.doesNotMatch(nodes.catalogGrid.innerHTML, /Nv\. NaN/);
    assert.equal(nodes.catalogCount.textContent, "1 de 2 personagens");
});

test("team page renders owned-character cards, ascension controls, and a formation banner", () => {
    const page = renderPage({
        page: "equipe",
        botName: "SatBot",
        selectedPlatform: "discord",
        selectedGroupId: "guild-1"
    });

    assert.match(page, /class="team-build-banner"/);
    assert.match(page, /id="pageNotice"/);
    assert.match(page, /owned-character-card/);
    assert.match(page, /Pontos de Ascensão/);
    assert.match(page, /data-ascend=/);
    assert.match(page, /request\("ascend"/);
    assert.match(page, /data-initial=/);
});
