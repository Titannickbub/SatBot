const test = require("node:test");
const assert = require("node:assert/strict");
const sharp = require("sharp");
const { renderWelcomeBanner } = require("../functions/welcomeBanner");
const welcomeHelper = require("../functions/welcomeHelper");
const groupSettings = require("../functions/groupSettings");
const welcomeCommand = require("../commands/adm/configuracoes/welcome");
const goodbyeCommand = require("../commands/adm/configuracoes/goodbye");

test("welcome banner renders a fixed-size PNG with the member avatar", async () => {
  const avatar = await sharp({
    create: {
      width: 64,
      height: 64,
      channels: 3,
      background: { r: 40, g: 120, b: 220 }
    }
  }).png().toBuffer();

  const banner = await renderWelcomeBanner({
    name: "Ana Silva",
    groupName: "Comunidade",
    memberCount: 42,
    avatar
  });
  const metadata = await sharp(banner).metadata();

  assert.equal(metadata.format, "png");
  assert.equal(metadata.width, 1200);
  assert.equal(metadata.height, 630);
});

test("welcome banner uses an uploaded image as its background", async () => {
  const redBackground = await sharp({
    create: {
      width: 80,
      height: 60,
      channels: 3,
      background: { r: 240, g: 20, b: 20 }
    }
  }).png().toBuffer();
  const blueBackground = await sharp({
    create: {
      width: 80,
      height: 60,
      channels: 3,
      background: { r: 20, g: 20, b: 240 }
    }
  }).png().toBuffer();

  const render = background => renderWelcomeBanner({
    name: "Membro",
    groupName: "Grupo",
    background
  });
  const redBanner = await render(redBackground);
  const blueBanner = await render(blueBackground);
  const sample = { left: 650, top: 150, width: 1, height: 1 };
  const redPixel = await sharp(redBanner).extract(sample).raw().toBuffer();
  const bluePixel = await sharp(blueBanner).extract(sample).raw().toBuffer();

  assert.notDeepEqual(redPixel, bluePixel);
});

test("welcome banner displays the group's logo", async () => {
  const redLogo = await sharp({
    create: {
      width: 64,
      height: 64,
      channels: 3,
      background: { r: 240, g: 30, b: 30 }
    }
  }).png().toBuffer();
  const blueLogo = await sharp({
    create: {
      width: 64,
      height: 64,
      channels: 3,
      background: { r: 20, g: 40, b: 240 }
    }
  }).png().toBuffer();
  const render = groupLogo => renderWelcomeBanner({
    name: "Membro",
    groupName: "Grupo",
    groupLogo
  });
  const redBanner = await render(redLogo);
  const blueBanner = await render(blueLogo);
  const sample = { left: 112, top: 104, width: 1, height: 1 };
  const redPixel = await sharp(redBanner).extract(sample).raw().toBuffer();
  const bluePixel = await sharp(blueBanner).extract(sample).raw().toBuffer();

  assert.notDeepEqual(redPixel, bluePixel);
});

test("goodbye banner uses farewell-specific copy", async () => {
  const bannerOptions = {
    name: "Ana Silva",
    groupName: "Comunidade",
    memberCount: 42
  };
  const welcome = await renderWelcomeBanner(bannerOptions);
  const goodbye = await renderWelcomeBanner({ ...bannerOptions, eventType: "goodbye" });
  const difference = await sharp(welcome)
    .composite([{ input: goodbye, blend: "difference" }])
    .raw()
    .toBuffer();

  assert.ok(difference.some(channel => channel !== 0));
});

test("Discord welcome in banner mode sends the generated image and formatted text", async () => {
  const guildId = `welcome-banner-test-${process.pid}-${Date.now()}`;
  const channelId = `welcome-channel-${process.pid}`;
  const sentMessages = [];
  const channel = {
    send: async payload => {
      sentMessages.push(payload);
      return payload;
    }
  };
  const guild = {
    id: guildId,
    name: "Grupo de teste",
    memberCount: 12,
    channels: {
      cache: new Map([[channelId, channel]]),
      fetch: async () => null
    }
  };
  const member = {
    id: "member-42",
    displayName: "Ana Silva",
    user: {
      username: "ana",
      displayAvatarURL: () => null
    },
    guild
  };

  try {
    assert.equal(welcomeHelper.saveWelcomeConfig("discord", guildId, "", null, {
      enabled: true,
      mode: "banner",
      channelId,
      text: "Bem-vinda, {user}!"
    }), true);

    await welcomeHelper.handleDiscordMemberJoin(member);

    assert.equal(sentMessages.length, 1);
    assert.equal(sentMessages[0].content, "Bem-vinda, <@member-42>!");
    assert.equal(sentMessages[0].files[0].name, "boas-vindas.png");
    const metadata = await sharp(sentMessages[0].files[0].attachment).metadata();
    assert.equal(metadata.format, "png");
    assert.equal(metadata.width, 1200);
    assert.equal(metadata.height, 630);
  } finally {
    groupSettings.deleteSettingsFile("discord", guildId, "server");
  }
});

test("Discord goodbye in banner mode sends a farewell banner", async () => {
  const guildId = `goodbye-banner-test-${process.pid}-${Date.now()}`;
  const channelId = `goodbye-channel-${process.pid}`;
  const sentMessages = [];
  const channel = {
    send: async payload => {
      sentMessages.push(payload);
      return payload;
    }
  };
  const guild = {
    id: guildId,
    name: "Grupo de despedida",
    memberCount: 11,
    channels: {
      cache: new Map([[channelId, channel]]),
      fetch: async () => null
    }
  };
  const member = {
    id: "member-42",
    displayName: "Ana Silva",
    user: {
      username: "ana",
      displayAvatarURL: () => null
    },
    guild
  };

  try {
    welcomeHelper.saveGoodbyeConfig("discord", guildId, "", null, {
      enabled: true,
      mode: "banner",
      channelId,
      text: "Até logo, {user}!"
    });

    await welcomeHelper.handleDiscordMemberLeave(member);

    assert.equal(sentMessages.length, 1);
    assert.equal(sentMessages[0].content, "Até logo, ana!");
    assert.equal(sentMessages[0].files[0].name, "despedida.png");
    const metadata = await sharp(sentMessages[0].files[0].attachment).metadata();
    assert.equal(metadata.format, "png");
    assert.equal(metadata.width, 1200);
    assert.equal(metadata.height, 630);
  } finally {
    groupSettings.deleteSettingsFile("discord", guildId, "server");
  }
});

test("welcome test sends a generated banner preview in banner mode", async () => {
  const guildId = `welcome-preview-test-${process.pid}-${Date.now()}`;
  const channelId = `welcome-preview-channel-${process.pid}`;
  let imageReply;
  const textReplies = [];
  let args = ["mode", "banner"];
  const message = {
    platform: "discord",
    platforms: [],
    chatId: channelId,
    userId: "member-42",
    username: "ana",
    displayName: "Ana Silva",
    prefix: "!",
    get args() { return args; },
    isPrivate: false,
    sender: { isAdmin: true },
    raw: {
      guild: { id: guildId, name: "Grupo de teste", memberCount: 12 },
      author: { displayAvatarURL: () => null }
    },
    reply: async payload => textReplies.push(payload),
    replyImg: async payload => { imageReply = payload; }
  };

  try {
    await welcomeCommand.execute(message);
    assert.match(textReplies.pop().text, /Banner de boas-vindas/);
    assert.equal(
      welcomeHelper.getWelcomeConfig("discord", guildId, channelId, null).config.mode,
      "banner"
    );

    welcomeHelper.saveWelcomeConfig("discord", guildId, channelId, null, {
      text: "Bem-vinda, {user}!"
    });
    args = ["test"];
    await welcomeCommand.execute(message);

    assert.ok(Buffer.isBuffer(imageReply.image));
    assert.match(imageReply.caption, /DEMONSTRAÇÃO \/ TESTE DE BOAS-VINDAS/);
    assert.match(imageReply.caption, /Bem-vinda, <@member-42>!/);
    assert.equal(textReplies.length, 0);
    const metadata = await sharp(imageReply.image).metadata();
    assert.equal(metadata.format, "png");
    assert.equal(metadata.width, 1200);
    assert.equal(metadata.height, 630);
  } finally {
    groupSettings.deleteSettingsFile("discord", guildId, "server");
  }
});

test("goodbye mode banner is selectable and test sends a farewell preview", async () => {
  const guildId = `goodbye-preview-test-${process.pid}-${Date.now()}`;
  const channelId = `goodbye-preview-channel-${process.pid}`;
  let imageReply;
  const textReplies = [];
  let args = ["mode", "banner"];
  const message = {
    platform: "discord",
    platforms: [],
    chatId: channelId,
    userId: "member-42",
    username: "ana",
    displayName: "Ana Silva",
    prefix: "!",
    get args() { return args; },
    isPrivate: false,
    sender: { isAdmin: true },
    raw: {
      guild: { id: guildId, name: "Grupo de despedida", memberCount: 12 },
      author: { displayAvatarURL: () => null }
    },
    reply: async payload => textReplies.push(payload),
    replyImg: async payload => { imageReply = payload; }
  };

  try {
    await goodbyeCommand.execute(message);
    assert.match(textReplies.pop().text, /Banner de despedida/);
    assert.equal(
      welcomeHelper.getGoodbyeConfig("discord", guildId, channelId, null).config.mode,
      "banner"
    );

    args = ["test"];
    await goodbyeCommand.execute(message);

    assert.ok(Buffer.isBuffer(imageReply.image));
    assert.match(imageReply.caption, /DEMONSTRAÇÃO \/ TESTE DE DESPEDIDA/);
    assert.match(imageReply.caption, /Sentiremos sua falta/);
    assert.equal(textReplies.length, 0);
  } finally {
    groupSettings.deleteSettingsFile("discord", guildId, "server");
  }
});
