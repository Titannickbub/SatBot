if (typeof globalThis.WebSocket !== "function") {
  globalThis.WebSocket = require("ws");
}

const { WaClient, ConsoleLogger, createStore } = require("zapo-js");
const { createSqliteStore } = require("@zapo-js/store-sqlite");
const { createMediaProcessor } = require("@zapo-js/media-utils");

function createZapoWhatsAppClient({ databasePath, sessionId, fetchBuffer }) {
  const store = createStore({
    backends: {
      sqlite: createSqliteStore({ path: databasePath, driver: "auto" })
    },
    providers: {
      auth: "sqlite",
      signal: "sqlite",
      preKey: "sqlite",
      session: "sqlite",
      identity: "sqlite",
      senderKey: "sqlite",
      appState: "sqlite",
      privacyToken: "sqlite",
      messages: "none",
      threads: "none",
      contacts: "none"
    }
  });

  const ffmpegPath = require("@ffmpeg-installer/ffmpeg").path;
  const ffprobePath = require("@ffprobe-installer/ffprobe").path;
  const client = new WaClient({
    store,
    sessionId,
    history: { enabled: false },
    markOnlineOnConnect: false,
    recoverFromClientTooOld: true,
    media: {
      processor: createMediaProcessor({ ffmpegPath, ffprobePath }),
      normalizeVoiceNote: true
    }
  }, new ConsoleLogger("warn"));

  return {
    client,
    socket: createSocketFacade(client, fetchBuffer)
  };
}

function normalizeGroupMetadata(metadata) {
  const {
    isParentGroup,
    generalSubgroup,
    linkedParentJid,
    ...groupMetadata
  } = metadata;

  return {
    ...groupMetadata,
    participants: (metadata.participants || []).map((participant) => ({
      ...participant,
      id: participant.jid,
      admin: participant.isAdmin || participant.isSuperAdmin ? "admin" : null
    }))
  };
}

function createSocketFacade(client, fetchBuffer) {
  const socket = {
    get user() {
      const credentials = client.getCredentials();
      if (!credentials?.meJid) return null;
      return {
        id: credentials.meJid,
        lid: credentials.meLid,
        name: credentials.meDisplayName
      };
    },

    contacts: {},
    client,

    async sendMessage(chatId, payload, options = {}) {
      const { content, sendOptions } = await convertOutgoingMessage(payload, options, fetchBuffer);
      const result = await client.message.send(String(chatId), content, sendOptions);
      return { key: { id: String(result.id) } };
    },

    async groupMetadata(chatId) {
      const metadata = await client.group.queryGroupMetadata(String(chatId));
      return normalizeGroupMetadata(metadata);
    },

    async groupFetchAllParticipating() {
      const groups = await client.group.queryAllGroups();
      return Object.fromEntries(groups.map((group) => [
        group.jid,
        normalizeGroupMetadata(group)
      ]));
    },

    groupInviteCode(chatId) {
      return client.group.queryInviteCode(String(chatId));
    },

    groupUpdateSubject(chatId, subject) {
      return client.group.setSubject(String(chatId), String(subject));
    },

    groupSettingUpdate(chatId, setting) {
      if (setting !== "announcement" && setting !== "not_announcement") {
        throw new Error(`[WHATSAPP] Configuração de grupo não suportada pelo Zapo: ${setting}`);
      }
      return client.group.setSetting(String(chatId), "announcement", setting === "announcement");
    },

    async groupParticipantsUpdate(chatId, participants, action) {
      const groupJid = String(chatId);
      const jids = participants.map(String);
      let results;
      if (action === "remove") {
        results = await client.group.removeParticipants(groupJid, jids);
      } else if (action === "add") {
        results = await client.group.addParticipants(groupJid, jids);
      } else if (action === "promote") {
        results = await client.group.promoteParticipants(groupJid, jids);
      } else if (action === "demote") {
        results = await client.group.demoteParticipants(groupJid, jids);
      } else {
        throw new Error(`[WHATSAPP] Ação de participante não suportada pelo Zapo: ${action}`);
      }
      return results.map((result) => ({
        jid: result.jid,
        status: String(result.code),
        code: result.code
      }));
    },

    groupRequestParticipantsUpdate(chatId, participants, action) {
      const groupJid = String(chatId);
      const jids = participants.map(String);
      if (action === "approve") {
        return client.group.approveMembershipRequests(groupJid, jids);
      }
      if (action === "reject") {
        return client.group.rejectMembershipRequests(groupJid, jids);
      }
      throw new Error(`[WHATSAPP] Ação de solicitação não suportada pelo Zapo: ${action}`);
    },

    groupRequestParticipantsList(chatId) {
      return client.group.queryMembershipApprovalRequests(String(chatId));
    },

    groupLeave(chatId) {
      return client.group.leaveGroup([String(chatId)]);
    },

    async profilePictureUrl(jid) {
      const picture = await client.profile.getProfilePicture(String(jid), "image");
      return picture.url || null;
    },

    updateProfilePicture(jid, imageBytes) {
      return client.profile.setProfilePicture(imageBytes, String(jid));
    },

    readMessages(keys) {
      if (!Array.isArray(keys) || !keys.length) return Promise.resolve();
      return client.message.sendReceipt(
        keys[0].remoteJid,
        keys.map((key) => key.id),
        { type: "read" }
      );
    }
  };

  return socket;
}

async function convertOutgoingMessage(payload, options, fetchBuffer) {
  if (typeof payload === "string") {
    return { content: payload, sendOptions: {} };
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new TypeError("[WHATSAPP] O conteúdo da mensagem precisa ser um objeto.");
  }

  const sendOptions = {};
  const quote = options.quoted?._zapoEvent || options.quoted?.key || options.quoted;
  if (quote) sendOptions.quote = quote;

  const mentions = payload.mentions || options.mentions;
  if (Array.isArray(mentions) && mentions.length) {
    sendOptions.mentions = mentions;
  }

  if (payload.delete) {
    return {
      content: { type: "revoke", target: payload.delete },
      sendOptions
    };
  }

  if (payload.react) {
    return {
      content: {
        type: "reaction",
        emoji: payload.react.text || "",
        target: payload.react.key
      },
      sendOptions
    };
  }

  const mediaKind = ["image", "video", "audio", "document", "sticker"]
    .find((kind) => Object.prototype.hasOwnProperty.call(payload, kind));
  if (mediaKind) {
    const source = await resolveMediaInput(payload[mediaKind], fetchBuffer);
    const content = {
      type: mediaKind,
      media: source,
      ...(payload.mimetype ? { mimetype: payload.mimetype } : {})
    };
    const mediaFields = [
      "caption", "fileName", "gifPlayback", "ptt", "seconds", "waveform",
      "width", "height", "isAnimated", "isLottie"
    ];
    for (const field of mediaFields) {
      if (typeof payload[field] !== "undefined") content[field] = payload[field];
    }
    return { content, sendOptions };
  }

  if (typeof payload.text === "string") {
    return {
      content: { type: "text", text: payload.text },
      sendOptions
    };
  }

  if (payload.location) {
    return {
      content: { locationMessage: payload.location },
      sendOptions
    };
  }

  return { content: payload, sendOptions };
}

async function resolveMediaInput(source, fetchBuffer) {
  const isBinary = Buffer.isBuffer(source) ||
    source instanceof ArrayBuffer ||
    ArrayBuffer.isView(source);
  const value = source && typeof source === "object" && !isBinary
    ? source.url
    : source;
  if (typeof value === "string" && /^https?:\/\//i.test(value)) {
    if (typeof fetchBuffer !== "function") {
      throw new Error("[WHATSAPP] Não há um downloader disponível para buscar a mídia.");
    }
    return fetchBuffer(value);
  }
  if (!value) {
    throw new Error("[WHATSAPP] A mídia enviada está vazia.");
  }
  return value;
}

module.exports = {
  createZapoWhatsAppClient,
  createSocketFacade,
  convertOutgoingMessage,
  normalizeGroupMetadata
};
