const assert = require("node:assert/strict");
const test = require("node:test");
const webServer = require("../functions/webServer");

const ranking = (type, entry) => ({
    type,
    platform: "discord",
    groupId: "public-ranking-test",
    groupName: "Base SatBot",
    entries: [entry]
});

test("public rankings use the compact nav without an activity-complete tab and retain cosmetics", () => {
    const html = webServer.renderRanking(ranking("xp", {
        position: 1,
        name: "Titannickbub",
        userId: "user-1",
        avatarUrl: null,
        xp: 803,
        level: 4,
        background: "azul",
        outline: "azul",
        circle: "azul",
        effect: null
    }));

    assert.match(html, /class="ranking-topbar"/);
    assert.match(html, /aria-label="Voltar ao painel de membro"/);
    assert.match(html, /href="\/painel-local\?plataforma=discord&amp;grupo=public-ranking-test"/);
    assert.match(html, /class="ranking-nav"/);
    assert.match(html, /href="\/rankxp\?plataforma=discord&amp;grupo=public-ranking-test"/);
    assert.match(html, /href="\/rankrico\?plataforma=discord&amp;grupo=public-ranking-test"/);
    assert.match(html, /href="\/rankatividade\?plataforma=discord&amp;grupo=public-ranking-test"/);
    assert.doesNotMatch(html, /Atividade Completa<\/a>/);
    assert.match(html, /Ranking de XP/);
    assert.match(html, /Nível 4/);
    assert.match(html, /803 XP/);
    assert.match(html, /rank-first/);
    assert.match(html, /profile-outline/);
    assert.match(html, /has-circle/);
    assert.match(html, /--rank-background:/);
    assert.match(html, /--rank-outline:/);
});

test("public economy and activity rankings show their own summaries", () => {
    const economyHtml = webServer.renderRanking(ranking("rich", {
        position: 1,
        name: "Titannickbub",
        userId: "user-1",
        balance: 75045199,
        walletBalance: 70000000,
        vaultBalance: 5045199,
        includesVault: true
    }));
    const activityHtml = webServer.renderRanking(ranking("activity", {
        position: 1,
        name: "Titannickbub",
        userId: "user-1",
        total: 457,
        dailyTotal: 0,
        messages: 65,
        commands: 389,
        stickers: 0,
        files: 3
    }));

    assert.match(economyHtml, /Ranking de Riqueza/);
    assert.match(economyHtml, /Carteira:/);
    assert.match(activityHtml, /Atividade Top 5/);
    assert.match(activityHtml, /457 ações · hoje: 0/);
    assert.match(activityHtml, /65 Msgs/);
    assert.match(activityHtml, /389 Cmds/);
    assert.doesNotMatch(activityHtml, /rankatividade-all/);
});
