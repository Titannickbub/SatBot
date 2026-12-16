const test = require("node:test");
const assert = require("node:assert/strict");
const whatsappConnection = require("../functions/whatsappConnection");
const economy = require("../functions/economy");
const webServer = require("../functions/webServer");
const cosmeticosCommand = require("../commands/economia/cosmeticos");

function createLocalPanelData() {
  return {
    platform: "whatsapp",
    groupId: "group@g.us",
    groupName: "Grupo de teste",
    userName: "Usuária de teste",
    avatarUrl: null,
    profileBackground: null,
    profileOutline: null,
    profileCircle: null,
    profileEffect: null,
    account: { balance: 0, vaultBalance: 0, monochromes: 0 },
    ranks: { balance: null, xp: null, activity: null },
    localProfile: {
      xp: { available: false },
      activity: { available: false },
      marriages: []
    },
    communityVip: {
      active: false,
      permanent: false,
      expiresAt: null,
      shopOffers: [],
      manualOffers: []
    },
    isSuperUser: true,
    canManage: false,
    platformOffline: true,
    adminAccessUnverified: false,
    warnings: 0,
    maxWarnings: 3
  };
}

test("dashboard uses a compact app-style platform bar and inline group expansion", () => {
  const html = webServer.renderHome("SatBot", {
    id: "central-test",
    name: "Titannickbub",
    platformAccounts: [
      { platform: "whatsapp", platformId: "551199999999" },
      { platform: "telegram", platformId: "123456" },
      { platform: "discord", platformId: "987654" }
    ]
  });

  assert.match(html, /<div class="platform-list">/);
  assert.match(html, /platform-card whatsapp/);
  assert.match(html, /platform-card telegram/);
  assert.match(html, /platform-card discord/);
  assert.doesNotMatch(html, /platform-account-meta/);
  assert.match(html, /platform-copy/);
  assert.match(html, /platform-status/);
  assert.doesNotMatch(html, /Painel de administração/);
  assert.match(html, /id="platformDetails"/);
  assert.match(html, /id="closePlatformDetails"/);
  assert.match(html, /class="vip-mark"[^>]*>♛/);
});

test("local shops use the compact wallet and store navigation bar", () => {
  const marketHtml = webServer.renderShopCatalog({
    platform: "whatsapp",
    groupId: "group@g.us",
    groupName: "Grupo de teste",
    balance: 7500000,
    account: { balance: 7500000, monochromes: 5 },
    store: { title: "Mercado Local", notice: "Itens locais", items: [] }
  }, "market");
  assert.match(marketHtml, /catalog-walletbar/);
  assert.match(marketHtml, /catalog-nav/);
  assert.match(marketHtml, /id="shopBalance"/);
  assert.match(marketHtml, /id="shopMonochromes">5<\/strong>/);
  assert.match(marketHtml, /Itens disponíveis para o usuário/);
  assert.match(marketHtml, /catalog-item-icon/);
  assert.doesNotMatch(marketHtml, /animation:cosmetic-rainbow-cycle/);

  const cosmeticsHtml = webServer.renderCosmeticsStore({
    platform: "whatsapp",
    groupId: "group@g.us",
    groupName: "Grupo de teste",
    userName: "Usuária de teste",
    balance: 7500000,
    account: { monochromes: 5 },
    cosmetics: {
      ownedBackgrounds: [],
      ownedOutlines: [],
      ownedCircles: [],
      ownedEffects: [],
      background: null,
      outline: null,
      circle: null,
      effect: null
    }
  });
  assert.match(cosmeticsHtml, /store-walletbar/);
  assert.match(cosmeticsHtml, /store-nav/);
  assert.match(cosmeticsHtml, /id="storeTopBalance"/);
  assert.match(cosmeticsHtml, /Monocromos <strong>5<\/strong>/);
  assert.match(cosmeticsHtml, /id="liveProfileCard"/);
  assert.match(cosmeticsHtml, /class="cosmetic-category-nav"/);
  assert.match(cosmeticsHtml, /data-cosmetic-tab="background"/);
  assert.match(cosmeticsHtml, /class="color-card/);
  assert.match(cosmeticsHtml, /updateLiveProfile\(\)/);
});

test("economy tasks navigation links to RPG with the selected platform and group", () => {
  const html = webServer.renderEconomyTasks({
    platform: "whatsapp",
    groupId: "group@g.us",
    account: { balance: 0, monochromes: 0 },
    taskStatuses: [],
    storeItems: [],
    economyEnabled: true,
    platformOffline: false
  });

  assert.match(
    html,
    /<a href="\/rpg\?plataforma=whatsapp&grupo=group%40g\.us">⚔ RPG<\/a>/
  );
});

test("offline member panel shows saved data and keeps the local superuser link", () => {
  const data = createLocalPanelData();
  data.communityVip.shopOffers = [{
    id: 1,
    durationMs: 24 * 60 * 60 * 1000,
    price: 500
  }];
  const html = webServer.renderLocalAccount(data);

  assert.match(html, /WhatsApp está offline/);
  assert.match(html, /\/painel-su\?plataforma=whatsapp/);
  assert.equal((html.match(/\/tarefas-economia\?plataforma=whatsapp/g) || []).length, 1);
  assert.match(html, /Loja &amp; tarefas/);
  assert.match(html, /\/mercado-local\?plataforma=whatsapp/);
  assert.match(
    html,
    /href="\/rpg\?plataforma=whatsapp&grupo=group%40g\.us"><span>⚔<\/span><strong>RPG<\/strong>/
  );
  assert.doesNotMatch(html, /data-local-vip-action/);
  assert.doesNotMatch(html, /Comprar com SatCoins/);
  assert.doesNotMatch(html, /\/painel-admin\?plataforma=whatsapp/);
});

test("member panel places admin and superuser links outside the user card", () => {
  const data = createLocalPanelData();
  data.canManage = true;
  const html = webServer.renderLocalAccount(data);

  assert.match(html, /<div class="local-admin-actions">/);
  assert.match(html, /\/painel-admin\?plataforma=whatsapp/);
  assert.match(html, /\/painel-su\?plataforma=whatsapp/);
  const profileHeader = html.match(/<header class="[^"]*">[\s\S]*?<\/header>/)?.[0] || "";
  assert.doesNotMatch(profileHeader, /local-admin-actions|painel-admin|painel-su/);
});

test("store tasks API exposes tasks, store availability and robbery targets", () => {
  const payload = webServer.buildEconomyStoreTasksApiPayload({
    platform: "discord",
    data: {
      groupId: "store-tasks-group",
      groupName: "Store Tasks",
      platformId: "store-tasks-user",
      userName: "API User",
      economyEnabled: true,
      platformOffline: false,
      account: {
        balance: 100000,
        monochromes: 3,
        shieldCharges: 0,
        rpgBattleRewardRemaining: 2
      }
    },
    taskState: null,
    taskStatuses: [
      { key: "trabalho", available: false, used: 5, limit: 5, remaining: 0 },
      { key: "pesca", available: true, used: 0, limit: 5, remaining: 5 },
      { key: "transferencia", available: false, used: 3, limit: 3, remaining: 0 }
    ],
    storeItems: [
      { key: "work", name: "resetar trabalho", position: 1, price: 10000, rarity: "common", product: false },
      { key: "transfer", name: "resetar transferência", position: 5, price: 10000, rarity: "common", product: false },
      { key: "rpg_battle", name: "resetar recompensas de batalha", position: 10, price: 30000, rarity: "common", product: false },
      { key: "monocromo", name: "monocromo", position: 8, price: 50000, rarity: "common", product: true }
    ],
    cooldownSeconds: 3,
    robberyTargets: [{
      id: "target-1",
      name: "Alvo",
      username: "alvo",
      walletMinorUnits: 25000,
      vaultMinorUnits: 10000
    }]
  });

  assert.equal(payload.apiVersion, 1);
  assert.equal(payload.monochromes, 3);
  assert.equal(payload.balanceMinorUnits, 100000);
  assert.equal(payload.tasks.length, 6);
  assert.equal(payload.tasks.find(task => task.key === "trabalho").status.remaining, 0);
  assert.equal(payload.store.items.find(item => item.key === "work").available, true);
  assert.equal(payload.store.items.find(item => item.key === "transfer").available, true);
  assert.equal(payload.store.items.find(item => item.key === "rpg_battle").available, false);
  assert.equal(payload.store.items.find(item => item.key === "rpg_battle").availabilityReason, "not_ready");
  assert.equal(payload.store.items.find(item => item.key === "monocromo").available, true);
  assert.equal(payload.monochromePurchase.unitPriceMinorUnits, 50000);
  assert.equal(payload.monochromePurchase.discountPercent, 10);
  assert.equal(payload.robberyTargets[0].walletMinorUnits, 25000);
  assert.equal(payload.robberyTargets[0].vaultMinorUnits, 10000);
});

test("WhatsApp cosmetics catalog teaches the next subcommand and separates item details", async () => {
  const chatId = `cosmetics-command-${process.pid}-${Date.now()}`;
  const message = {
    platform: "whatsapp",
    chatId,
    chatType: "group",
    isPrivate: false,
    userId: "cosmetics-user",
    prefix: "!",
    args: ["fundo"],
    reply: async payload => payload
  };

  const payload = await cosmeticosCommand.execute(message);
  const text = payload.text;

  assert.match(text, /COMANDOS — PRÓXIMO PASSO/);
  assert.match(text, /!cosmeticos equipar <id>/);
  assert.match(text, /!cosmeticos previa fundo <id\|item>/);
  assert.match(text, /!comprar fundo <item>/);
  assert.ok(text.indexOf("!cosmeticos previa fundo") < text.indexOf("!comprar fundo"));
  assert.ok(text.indexOf("!comprar fundo") < text.indexOf("!cosmeticos adquiridos"));
  assert.ok(text.indexOf("COMANDOS — PRÓXIMO PASSO") < text.indexOf("OPÇÕES"));
  assert.match(text, /Nome: /);
  assert.match(text, /Chave: /);
  assert.match(text, /Status: /);
  assert.doesNotMatch(text, /ID \d+\. .* — /);

  economy.invalidateScope("whatsapp", chatId);
});

test("WhatsApp cosmetics acquired list shows equip commands", async () => {
  const chatId = `cosmetics-owned-${process.pid}-${Date.now()}`;
  const message = {
    platform: "whatsapp",
    chatId,
    chatType: "group",
    isPrivate: false,
    userId: "cosmetics-owned-user",
    prefix: "!",
    args: ["adquiridos"],
    reply: async payload => payload
  };
  const account = economy.getAccount(message).account;
  account.cosmetics = {
    backgrounds: ["grafite"],
    background: "grafite",
    outlines: [],
    circles: [],
    effects: []
  };

  const payload = await cosmeticosCommand.execute(message);
  const text = payload.text;

  assert.match(text, /COSMÉTICOS ADQUIRIDOS/);
  assert.match(text, /Grafite/);
  assert.match(text, /Status: em uso/);
  assert.match(text, /Equipar: !cosmeticos fundo grafite/);
  assert.match(text, /Total adquirido: 1/);

  economy.invalidateScope("whatsapp", chatId);
});

test("WhatsApp cosmetics equipar resolves an acquired cosmetic by ID", async () => {
  const chatId = `cosmetics-equip-id-${process.pid}-${Date.now()}`;
  const message = {
    platform: "whatsapp",
    chatId,
    chatType: "group",
    isPrivate: false,
    userId: "cosmetics-equip-id-user",
    prefix: "!",
    args: ["equipar", "2008"],
    reply: async payload => payload
  };
  const account = economy.getAccount(message).account;
  account.cosmetics = {
    backgrounds: ["grafite"],
    background: null,
    outlines: [],
    circles: [],
    effects: []
  };

  const payload = await cosmeticosCommand.execute(message);

  assert.match(payload.text, /Fundo Grafite equipado pelo ID 2008/);
  assert.equal(economy.getProfileCosmetics(message).background, "grafite");

  economy.invalidateScope("whatsapp", chatId);
});

test("cosmetics help puts commands and WhatsApp tutorial at the top", async () => {
  const message = {
    platform: "whatsapp",
    chatId: `cosmetics-help-${process.pid}-${Date.now()}`,
    chatType: "group",
    isPrivate: false,
    userId: "cosmetics-help-user",
    prefix: "!",
    args: ["help"],
    reply: async payload => payload
  };

  const payload = await cosmeticosCommand.execute(message);
  const text = payload.text;

  assert.match(text, /COMANDOS PRINCIPAIS/);
  assert.match(text, /FLUXO NO WHATSAPP/);
  assert.match(text, /!cosmeticos equipar <id>/);
  assert.ok(text.indexOf("COMANDOS PRINCIPAIS") < text.indexOf("Consulte fundos"));
  assert.ok(text.indexOf("FLUXO NO WHATSAPP") < text.indexOf("Consulte fundos"));

  economy.invalidateScope("whatsapp", message.chatId);
});

test("cosmetics info teaches purchase and equip flows", () => {
  const text = cosmeticosCommand.info({
    prefix: "!"
  });

  assert.match(text, /COMANDOS PRINCIPAIS/);
  assert.match(text, /FLUXO PARA COMPRAR/);
  assert.match(text, /FLUXO PARA EQUIPAR/);
  assert.match(text, /!cosmeticos equipar <id>/);
  const purchaseFlow = text.slice(text.indexOf("FLUXO PARA COMPRAR"), text.indexOf("FLUXO PARA EQUIPAR"));
  const equipFlow = text.slice(text.indexOf("FLUXO PARA EQUIPAR"));
  assert.ok(purchaseFlow.indexOf("!cosmeticos") < purchaseFlow.indexOf("!cosmeticos previa fundo"));
  assert.ok(purchaseFlow.indexOf("!cosmeticos previa fundo") < purchaseFlow.indexOf("!comprar fundo"));
  assert.ok(equipFlow.indexOf("!cosmeticos adquiridos") < equipFlow.indexOf("!cosmeticos equipar <id>"));
  assert.match(text, /!cosmeticos fundo padrao/);
});

test("bank API v3 keeps bank operations separate from tasks", () => {
  const payload = webServer.buildBankApiPayload({
    platform: "discord",
    data: {
      groupId: "bank-api-group",
      groupName: "Bank API",
      platformId: "bank-api-user",
      userName: "API User",
      avatarUrl: null,
      economyEnabled: true,
      dailyProfitTotal: 12500,
      ranks: { balance: 3 }
    },
    balance: 100000,
    vaultBalance: 25000,
    totalBalance: 125000,
    transferMinimum: 1000,
    today: "2026-12-13",
    vaultConfig: {
      mode: "secure",
      minimumMovement: 50000
    },
    minimumVaultAmount: 50000,
    depositUsedToday: false,
    withdrawalUsedToday: true,
    statementEntries: [{
      key: "trabalho",
      label: "Trabalho",
      amountMinorUnits: 12500,
      amountFormatted: "R$ 125,00"
    }]
  });

  assert.equal(payload.apiVersion, 3);
  assert.equal(payload.balances.walletMinorUnits, 100000);
  assert.equal(payload.balances.vaultMinorUnits, 25000);
  assert.equal(payload.statement.entries[0].key, "trabalho");
  assert.equal(payload.vault.withdrawalsRemainingToday, 0);
  assert.equal("taskState" in payload, false);
  assert.equal("pendingTask" in payload, false);
  assert.equal("taskStatuses" in payload, false);
  assert.equal("dailyActivities" in payload, false);
  assert.equal("monochromes" in payload, false);
  assert.equal("shieldCharges" in payload, false);
});

test("local VIP admin exposes global-follow and WhatsApp sticker settings", () => {
  const html = webServer.renderCommunityVipAdmin({
    platform: "whatsapp",
    groupId: "group@g.us",
    groupName: "Grupo de teste",
    communityVip: {
      members: {},
      shopOffers: [],
      manualOffers: [],
      orders: [],
      vipCommands: [],
      discordRoleId: null,
      followGlobalVip: true,
      stickerDescription: "Descrição do grupo",
      customStickerTagVipOnly: true
    }
  });

  test("local VIP panel link is available to authorized platform admins", () => {
    assert.equal(webServer.canManageLocalVipPanel({
      canManage: true,
      adminPermissions: []
    }), true);
    assert.equal(webServer.canManageLocalVipPanel({
      canManage: false,
      adminPermissions: [{ key: "manageRoles", allowed: true }]
    }), true);
    assert.equal(webServer.canManageLocalVipPanel({
      canManage: false,
      adminPermissions: [{ key: "manageRoles", allowed: false }]
    }), false);
  });

  assert.match(html, /name="followGlobalVip" type="checkbox" checked/);
  assert.match(html, /name="stickerDescription" maxlength="500"[^>]*>Descrição do grupo/);
  assert.match(html, /name="customStickerTagVipOnly" type="checkbox" checked/);
  assert.match(html, /settings-set/);
  assert.match(html, /id="offerForm"[^>]*novalidate/);
  assert.match(html, /showStyledAlert\(message\)/);
  assert.doesNotThrow(() => new Function(html.match(/<script>([\s\S]*)<\/script>/)[1]));
});

test("local VIP offer duration parser accepts common formats", () => {
  const html = webServer.renderCommunityVipAdmin({
    platform: "whatsapp",
    groupId: "group@g.us",
    groupName: "Grupo de teste",
    communityVip: {
      members: {},
      shopOffers: [],
      manualOffers: [],
      orders: [],
      vipCommands: [],
      discordRoleId: null,
      followGlobalVip: false,
      stickerDescription: "",
      customStickerTagVipOnly: false
    }
  });

  const start = html.indexOf("function durationMs(value)");
  const open = html.indexOf("{", start);
  let depth = 0;
  let end = -1;
  for (let index = open; index < html.length; index += 1) {
    if (html[index] === "{") depth += 1;
    else if (html[index] === "}" && --depth === 0) {
      end = index + 1;
      break;
    }
  }
  assert.ok(start >= 0 && end > start);
  const durationMs = new Function(`return ${html.slice(start, end)}`)();

  assert.equal(durationMs("1d"), 24 * 60 * 60 * 1000);
  assert.equal(durationMs("2h30m"), 2.5 * 60 * 60 * 1000);
  assert.equal(durationMs("30 minutos"), 30 * 60 * 1000);
});

test("local VIP offer price parser keeps SatCoins as whole units", () => {
  const html = webServer.renderCommunityVipAdmin({
    platform: "whatsapp",
    groupId: "group@g.us",
    groupName: "Grupo de teste",
    communityVip: {
      members: {},
      shopOffers: [],
      manualOffers: [],
      orders: [],
      vipCommands: [],
      discordRoleId: null,
      followGlobalVip: false,
      stickerDescription: "",
      customStickerTagVipOnly: false
    }
  });
  const start = html.indexOf("function parsePrice(value)");
  const open = html.indexOf("{", start);
  let depth = 0;
  let end = -1;
  for (let index = open; index < html.length; index += 1) {
    if (html[index] === "{") depth += 1;
    else if (html[index] === "}" && --depth === 0) {
      end = index + 1;
      break;
    }
  }
  assert.ok(start >= 0 && end > start);
  const parsePrice = new Function(`return ${html.slice(start, end)}`)();

  assert.equal(parsePrice("700"), 70000);
  assert.equal(parsePrice("700.00"), 70000);
  assert.equal(parsePrice("700,50"), 70050);
});

test("local profile cosmetics stay on the profile card and the bank page uses the rebuilt layout", () => {
  const profileBackground = Object.keys(economy.PROFILE_BACKGROUNDS)[0];
  const profileOutline = Object.keys(economy.PROFILE_OUTLINES)[0];
  assert.ok(profileBackground);
  assert.ok(profileOutline);
  const data = {
    ...createLocalPanelData(),
    profileBackground,
    profileOutline
  };

  const profileHtml = webServer.renderLocalAccount(data);
  assert.match(profileHtml, /<body><main class="local-page">/);
  assert.match(profileHtml, /<header class="local-hero profile-card profile-themed-background profile-outline">/);
  assert.match(profileHtml, /\.profile-card\{border-color:/);
  assert.match(profileHtml, /Estatísticas &amp; Sistemas/);
  assert.match(profileHtml, /class="local-dashboard-grid"/);
  assert.match(profileHtml, /class="economy-card"/);
  assert.match(profileHtml, /class="profile-statuses"/);

  const bankHtml = webServer.renderLocalBank({
    ...data,
    economyEnabled: true,
    vaultConfig: {
      mode: "secure",
      minimumMovement: 50000
    },
    dailyProfits: { rpgBattle: 5000 },
    dailyProfitTotal: 0
  });
  assert.match(bankHtml, /<body><main class="local-page">/);
  assert.match(bankHtml, /class="bank-overview"/);
  assert.match(bankHtml, /data-bank-shortcut="transfer"/);
  assert.match(bankHtml, /id="bankVaultTaxPaid"/);
  assert.match(bankHtml, /id="bankReceiptFullscreen"/);
  assert.match(bankHtml, /id="bankBalanceToggle"/);
  assert.match(bankHtml, /RPG/);
  assert.match(bankHtml, /bank-task-icon/);
  assert.match(bankHtml, /id="bankTransferReceiptDialog"/);
  assert.match(bankHtml, /Baixar comprovante/);
  assert.match(bankHtml, /Compartilhar/);
  assert.match(bankHtml, /SatCoins são dinheiro fictício do SatBot/);
  assert.match(bankHtml, /navigator\.share/);
  assert.doesNotThrow(() => new Function(bankHtml.match(/<script>([\s\S]*)<\/script>/)[1]));
});

test("economy task page shows tasks, casino betting, and resumable circular cooldown", () => {
  const pageData = {
    platform: "whatsapp",
    groupId: "group@g.us",
    groupName: "Grupo de teste",
    economyEnabled: true,
    platformOffline: false,
    cooldownSeconds: 7,
    robberyTargets: [{
      id: "stored-victim",
      name: "Vítima salva",
      wallet: "120.00💷",
      vault: "30.00💷"
    }],
    taskStatuses: ["resgate", "trabalho", "pesca", "mineracao", "cassino"].map(key => ({
      key,
      available: true,
      remaining: 1,
      limit: 2
    })),
    taskState: null
  };
  const html = webServer.renderEconomyTasks(pageData);

  for (const task of ["Resgatar", "Trabalhar", "Pescar", "Minerar", "Cassino"]) {
    assert.match(html, new RegExp(task));
  }
  assert.match(html, /role="progressbar"/);
  assert.match(html, /tasks-walletbar/);
  assert.match(html, /tasks\/complete/);
  assert.match(html, /taskState/);
  assert.match(html, /<dialog class="task-result-dialog"/);
  assert.match(html, /<dialog class="task-wait-dialog" id="taskWaitDialog"/);
  assert.match(html, /<dialog class="task-result-dialog robbery-dialog"/);
  assert.match(html, /Escolher aleatoriamente/);
  assert.match(html, /Informar ID/);
  assert.match(html, /Vítima salva/);
  assert.match(html, /120\.00💷/);
  assert.match(html, /Não há outra carteira salva neste grupo para sortear/);
  assert.match(html, /if\(key==="roubo"\)\{\s*robberyError\.textContent=error\.message/);
  assert.match(html, /taskWaitDialog"\)\.addEventListener\("cancel"/);
  assert.match(html, /id="taskProgressFill"/);
  assert.match(html, /window\.requestAnimationFrame\(updateProgress\)/);
  assert.match(html, /id="casinoBetDialog"/);
  assert.match(html, /id="casinoBetInput"[^>]+value="10\.00"/);
  assert.match(html, /task-casino-reel/);
  assert.match(html, /Apostar no cassino/);
  assert.doesNotMatch(html, /<pre class="task-result"/);

  const offlineHtml = webServer.renderEconomyTasks({ ...pageData, platformOffline: true });
  assert.match(offlineHtml, /plataforma está offline/i);
  assert.match(offlineHtml, /data-task-button="trabalho" disabled/);
});

test("economy task page combines colored reset states and eligible quick purchases", () => {
  const taskStatuses = [
    { key: "resgate", available: false, remaining: 0, limit: 1 },
    { key: "trabalho", available: false, remaining: 0, limit: 3 },
    { key: "pesca", available: true, remaining: 1, limit: 3 },
    { key: "mineracao", available: false, remaining: 0, limit: 3 },
    { key: "cassino", available: false, remaining: 0, limit: 5 },
    { key: "transferencia", available: false, remaining: 0, limit: 3 },
    { key: "roubo", available: false, remaining: 0, limit: 3 }
  ];
  const html = webServer.renderEconomyTasks({
    platform: "whatsapp",
    groupId: "group@g.us",
    groupName: "Grupo de teste",
    economyEnabled: true,
    platformOffline: false,
    account: { balance: 100000, rpgBattleRewardRemaining: 0 },
    taskStatuses,
    storeItems: economy.getStoreItems(),
    cooldownSeconds: 7,
    taskState: null
  });

  assert.match(html, /Itens da Loja/);
  assert.match(html, /class="task-card-actions"/);
  assert.match(html, /grid-template-columns:repeat\(auto-fit,minmax\(280px,1fr\)\)/);
  assert.match(html, /@media\(max-width:760px\)\{\.task-list\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/);
  assert.match(html, /class="task-status exhausted" id="task-status-trabalho"/);
  assert.match(html, /class="task-status ready" id="task-status-pesca"/);
  assert.match(html, /class="task-status ready" id="store-status-work"/);
  assert.match(html, /data-reset-purchase="work"[^>]*>Comprar reset <small>/);
  assert.match(html, /data-reset-purchase="fishing"[^>]*disabled/);
  assert.match(html, /data-reset-purchase="all"[^>]*>Comprar reset<\/button>/);
  assert.match(html, /data-reset-purchase="casino"/);
  assert.match(html, /class="task-status ready" id="store-status-transfer"/);
  assert.match(html, /data-reset-purchase="transfer"[^>]*>Comprar reset<\/button>/);
  assert.match(html, /class="task-status ready" id="store-status-rpg_battle">Limite esgotado · disponível para compra/);
  assert.match(html, /data-reset-purchase="rpg_battle"[^>]*>Comprar reset<\/button>/);
  assert.match(html, /data-economy-purchase="shield"[^>]*>Comprar<\/button>/);
  assert.match(html, /data-economy-purchase="monocromo"[^>]*>Comprar<\/button>/);
  assert.match(html, /id="monochromePurchaseInput"[^>]*type="number"/);
  assert.match(html, /id="monochromePurchaseTotal"/);
  assert.match(html, /selection:button\.dataset\.economyPurchase,quantity/);
  assert.match(html, /data-task-button="roubo"/);
  assert.match(html, /shop-purchase/);
  assert.match(html, /Carteira <strong id="taskPageBalance"/);

  const insufficientBalanceHtml = webServer.renderEconomyTasks({
    platform: "whatsapp",
    groupId: "group@g.us",
    groupName: "Grupo de teste",
    economyEnabled: true,
    platformOffline: false,
    account: { balance: 0 },
    taskStatuses,
    storeItems: economy.getStoreItems(),
    cooldownSeconds: 7,
    taskState: null
  });
  assert.match(insufficientBalanceHtml, /class="task-status exhausted" id="store-status-work">Limite esgotado · saldo insuficiente/);
  assert.match(insufficientBalanceHtml, /data-reset-purchase="work"[^>]*disabled/);
  assert.match(insufficientBalanceHtml, /class="task-status exhausted" id="store-status-shield">Saldo mínimo:/);
  assert.match(insufficientBalanceHtml, /class="task-status exhausted" id="store-status-monocromo">Saldo insuficiente/);
  assert.match(insufficientBalanceHtml, /id="store-status-rpg_battle">Recompensas disponíveis: 5\/5/);
  assert.match(insufficientBalanceHtml, /data-economy-purchase="shield"[^>]*disabled/);
  assert.match(insufficientBalanceHtml, /data-economy-purchase="monocromo"[^>]*disabled/);
});

test("bot shop directs resets to the combined economy task page", () => {
  const html = webServer.renderShopCatalog({
    platform: "whatsapp",
    groupId: "group@g.us",
    groupName: "Grupo de teste",
    items: economy.getStoreItems(),
    balance: 100000,
    account: { balance: 100000, monochromes: 0 },
    shieldCharges: 0
  }, "bot");

  assert.match(html, /Loja &amp; tarefas/);
  assert.match(html, /Compre itens de proteção e Monocromos/);
  assert.doesNotMatch(html, /data-shop-purchase="work"/);
  assert.doesNotMatch(html, /data-shop-purchase="all"/);
});

test("local bank no longer has a separate work tab", () => {
  const html = webServer.renderLocalBank({
    ...createLocalPanelData(),
    economyEnabled: false,
    dailyProfits: null,
    dailyProfitTotal: 0
  });

  assert.doesNotMatch(html, /bankTabWork|bankPanelWork|>Trabalhos<\/button>/);
  assert.match(html, /id="bankTabStatement"[^>]+aria-selected="true"/);
  assert.match(html, />Transações<\/button>/);
});

test("WhatsApp admin verification remains unavailable while the socket is disconnected", async t => {
  const originalSocket = global.whatsappSock;
  t.after(() => {
    if (originalSocket === undefined) delete global.whatsappSock;
    else global.whatsappSock = originalSocket;
    whatsappConnection.setConnectionState("disconnected");
  });

  global.whatsappSock = {
    user: { id: "123@s.whatsapp.net" },
    groupMetadata: () => assert.fail("Should not inspect permissions while offline")
  };
  whatsappConnection.setConnectionState("disconnected");

  await assert.rejects(
    webServer.canManagePlatformGroup("whatsapp", "group@g.us", "456@s.whatsapp.net"),
    /WhatsApp está offline/
  );
});
