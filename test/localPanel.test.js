const test = require("node:test");
const assert = require("node:assert/strict");
const whatsappConnection = require("../functions/whatsappConnection");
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
      marriages: [],
      september: null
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
  assert.doesNotMatch(html, /\/painel-admin\?plataforma=whatsapp/);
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
