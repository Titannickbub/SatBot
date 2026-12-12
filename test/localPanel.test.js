const test = require("node:test");
const assert = require("node:assert/strict");
const whatsappConnection = require("../functions/whatsappConnection");
const economy = require("../functions/economy");
const webServer = require("../functions/webServer");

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

test("offline member panel shows saved data and keeps the local superuser link", () => {
  const html = webServer.renderLocalAccount(createLocalPanelData());

  assert.match(html, /WhatsApp está offline/);
  assert.match(html, /\/painel-su\?plataforma=whatsapp/);
  assert.equal((html.match(/\/tarefas-economia\?plataforma=whatsapp/g) || []).length, 1);
  assert.match(html, /Loja &amp; tarefas/);
  assert.doesNotMatch(html, /\/painel-admin\?plataforma=whatsapp/);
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

test("local profile and bank headers retain selected background and outline cosmetics", () => {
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
  assert.match(profileHtml, /<body class="profile-themed-background profile-outline" data-profile-background="true">/);
  assert.match(profileHtml, /<header class="local-hero profile-themed-background profile-outline">/);

  const bankHtml = webServer.renderLocalBank({
    ...data,
    economyEnabled: false,
    dailyProfits: null,
    dailyProfitTotal: 0
  });
  assert.match(bankHtml, /<body class="profile-themed-background profile-outline" data-profile-background="true">/);
  assert.match(bankHtml, /id="bankTransferReceiptDialog"/);
  assert.match(bankHtml, /Baixar comprovante/);
  assert.match(bankHtml, /Compartilhar/);
  assert.match(bankHtml, /SatCoins são dinheiro fictício do SatBot/);
  assert.match(bankHtml, /navigator\.share/);
  assert.doesNotThrow(() => new Function(bankHtml.match(/<script>([\s\S]*)<\/script>/)[1]));
  assert.match(bankHtml, /<header class="local-hero profile-themed-background profile-outline">/);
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
  assert.match(html, /intervalo configurado no antispam \(7 segundos\)/);
  assert.match(html, /tasks\/complete/);
  assert.match(html, /recarregar a página não pula a espera/);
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
    account: { balance: 100000 },
    taskStatuses,
    storeItems: economy.getStoreItems(),
    cooldownSeconds: 7,
    taskState: null
  });

  assert.match(html, /Loja da economia/);
  assert.match(html, /class="task-status exhausted" id="task-status-trabalho"/);
  assert.match(html, /class="task-status ready" id="task-status-pesca"/);
  assert.match(html, /class="task-status ready" id="store-status-work"/);
  assert.match(html, /data-reset-purchase="work"[^>]*>Comprar reset<\/button>/);
  assert.match(html, /data-reset-purchase="fishing"[^>]*disabled/);
  assert.match(html, /data-reset-purchase="all"[^>]*>Comprar reset<\/button>/);
  assert.match(html, /data-reset-purchase="casino"/);
  assert.match(html, /data-economy-purchase="shield"[^>]*>Comprar<\/button>/);
  assert.match(html, /data-economy-purchase="monocromo"[^>]*>Comprar<\/button>/);
  assert.match(html, /id="monochromePurchaseInput"[^>]*type="number"/);
  assert.match(html, /id="monochromePurchaseTotal"/);
  assert.match(html, /selection:button\.dataset\.economyPurchase,quantity/);
  assert.match(html, /data-task-button="roubo"/);
  assert.match(html, /shop-purchase/);
  assert.match(html, /Saldo disponível para tarefas e loja/);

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
  assert.match(insufficientBalanceHtml, /class="reset-card is-unavailable"[^>]*data-store-item="work"/);
  assert.match(insufficientBalanceHtml, /class="task-status exhausted" id="store-status-work">Limite esgotado · saldo insuficiente/);
  assert.match(insufficientBalanceHtml, /data-reset-purchase="work"[^>]*disabled/);
  assert.match(insufficientBalanceHtml, /class="task-status exhausted" id="store-status-shield">Saldo mínimo:/);
  assert.match(insufficientBalanceHtml, /class="task-status exhausted" id="store-status-monocromo">Saldo insuficiente/);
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

  assert.match(html, /Abrir Loja &amp; tarefas/);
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
