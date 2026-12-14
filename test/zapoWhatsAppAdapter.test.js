const test = require("node:test");
const assert = require("node:assert/strict");
const zapo = require("zapo-js");
const {
  convertOutgoingMessage,
  createSocketFacade,
  normalizeGroupMetadata
} = require("../functions/zapoWhatsAppAdapter");
const { createAudioStickerMessage, patchAudioStickerProto } = require("../functions/whatsappAudioSticker");

test("Zapo protobuf supports the current audio-sticker payload", () => {
  patchAudioStickerProto(zapo.proto);
  const payload = createAudioStickerMessage(zapo.proto, {
    sticker: Buffer.from("sticker"),
    audio: Buffer.from("audio"),
    stickerMessage: { url: "sticker-url" },
    audioMessage: { url: "audio-url", ptt: true }
  }, Buffer.alloc(32));

  const encoded = zapo.proto.Message.encode(payload).finish();
  const decoded = zapo.proto.Message.decode(encoded);
  assert.ok(!decoded.audioStickerMessage.message.stickerMessage.audioMessage.ptt);
});

test("legacy text sends preserve mentions and quote events", async () => {
  const quote = { key: { remoteJid: "group@g.us", id: "quoted", fromMe: false } };
  const { content, sendOptions } = await convertOutgoingMessage(
    { text: "hello @5511999999999", mentions: ["5511999999999@s.whatsapp.net"] },
    { quoted: { _zapoEvent: quote } }
  );

  assert.deepEqual(content, { type: "text", text: "hello @5511999999999" });
  assert.deepEqual(sendOptions, {
    quote,
    mentions: ["5511999999999@s.whatsapp.net"]
  });
});

test("legacy reactions become Zapo typed reaction messages", async () => {
  const key = {
    remoteJid: "group@g.us",
    id: "message-id",
    fromMe: false,
    participant: "member@s.whatsapp.net"
  };

  for (const emoji of ["⏳", "✅", "❌", ""]) {
    const { content, sendOptions } = await convertOutgoingMessage({
      react: { text: emoji, key }
    }, {});

    assert.deepEqual(content, { type: "reaction", emoji, target: key });
    assert.deepEqual(sendOptions, {});
  }
});

test("legacy media sends become Zapo media builders", async () => {
  const downloaded = Buffer.from("remote-video");
  const { content, sendOptions } = await convertOutgoingMessage({
    video: { url: "https://example.test/video.mp4" },
    caption: "clip",
    gifPlayback: true,
    mentions: ["person@s.whatsapp.net"]
  }, {}, async (url) => {
    assert.equal(url, "https://example.test/video.mp4");
    return downloaded;
  });

  assert.deepEqual(content, {
    type: "video",
    media: downloaded,
    caption: "clip",
    gifPlayback: true
  });
  assert.deepEqual(sendOptions, { mentions: ["person@s.whatsapp.net"] });
});

test("legacy socket facade translates send results and group metadata", async () => {
  let sent;
  const client = {
    getCredentials: () => ({ meJid: "bot@s.whatsapp.net", meLid: "bot@lid", meDisplayName: "Bot" }),
    message: {
      send: async (...args) => {
        sent = args;
        return { id: "message-id" };
      }
    },
    group: {
      queryGroupMetadata: async () => ({
        jid: "group@g.us",
        subject: "Group",
        linkedParentJid: "community@g.us",
        isParentGroup: false,
        generalSubgroup: false,
        participants: [{ jid: "member@s.whatsapp.net", isAdmin: true, isSuperAdmin: false }]
      }),
      queryMembershipApprovalRequests: async (groupJid) => [{ jid: `${groupJid}-requester` }]
    }
  };
  const socket = createSocketFacade(client);
  const result = await socket.sendMessage("group@g.us", { text: "hello" });
  const metadata = await socket.groupMetadata("group@g.us");
  const pendingRequests = await socket.groupRequestParticipantsList("group@g.us");

  assert.deepEqual(result, { key: { id: "message-id" } });
  assert.deepEqual(sent, ["group@g.us", { type: "text", text: "hello" }, {}]);
  assert.equal(socket.user.id, "bot@s.whatsapp.net");
  assert.equal(metadata.linkedParent, undefined);
  assert.equal(metadata.isCommunity, undefined);
  assert.equal(metadata.isCommunityAnnounce, undefined);
  assert.equal(metadata.isParentGroup, undefined);
  assert.equal(metadata.generalSubgroup, undefined);
  assert.equal(metadata.linkedParentJid, undefined);
  assert.equal(metadata.participants[0].id, "member@s.whatsapp.net");
  assert.deepEqual(pendingRequests, [{ jid: "group@g.us-requester" }]);
  assert.equal(metadata.participants[0].admin, "admin");
  assert.equal(normalizeGroupMetadata({ participants: [] }).participants.length, 0);
});
