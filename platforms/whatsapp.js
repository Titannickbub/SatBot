const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);

require("dotenv").config({
  path: path.join(__dirname, "..", "settings", ".env")
});

const qrcode = require("qrcode-terminal");
const QRCode = require("qrcode");
const baileysPkg = require("@whiskeysockets/baileys");
const { createZapoWhatsAppClient } = require("../functions/zapoWhatsAppAdapter");
const zapoPkg = require("zapo-js");
const { patchAudioStickerProto } = require("../functions/whatsappAudioSticker");
try {
  patchAudioStickerProto(baileysPkg.proto);
} catch (e) {
  console.warn("[WHATSAPP] Falha ao aplicar patch proto de áudio sticker do Baileys:", e.message || e);
}
try {
  patchAudioStickerProto(zapoPkg.proto);
} catch (e) {
  console.warn("[WHATSAPP] Falha ao aplicar patch proto de áudio sticker do Zapo:", e.message || e);
}
const groupSettings = require("../functions/groupSettings");
const welcomeHelper = require("../functions/welcomeHelper");
const autoAccept = require("../functions/autoAccept");
const authFlow = require("../functions/authFlow");
const { detectBufferFormat, convertGifToMp4 } = require("../functions/gifAdapter");
const { fetchBuffer } = require("../functions/api");
const whatsappConnection = require("../functions/whatsappConnection");

const areJidsSameUser = baileysPkg.areJidsSameUser;
let activeZapoClient = null;

class MapTtlCache {
  constructor(ttlMs = 15 * 60 * 1000, maxSize = 3000) {
    this.ttlMs = ttlMs;
    this.maxSize = maxSize;
    this.map = new Map();
  }
  get(key) {
    const entry = this.map.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiry) {
      this.map.delete(key);
      return undefined;
    }
    return entry.value;
  }
  set(key, value) {
    if (this.map.size >= this.maxSize) {
      const firstKey = this.map.keys().next().value;
      if (firstKey) this.map.delete(firstKey);
    }
    this.map.set(key, { value, expiry: Date.now() + this.ttlMs });
  }
  del(key) {
    this.map.delete(key);
  }
}

const msgRetryCounterCache = new MapTtlCache(15 * 60 * 1000, 3000);
const viewOnceCache = new MapTtlCache(60 * 60 * 1000, 1000);

function hasMediaDownloadCredentials(media) {
  if (!media || typeof media !== "object") return false;
  const key = media.mediaKey || media.mediaKeyBuffer;
  const hasKey = Boolean(key && (typeof key === "string" ? key.length > 0 : key.byteLength > 0 || key.length > 0));
  const hasLocation = Boolean(media.url || media.directPath);
  return hasKey && hasLocation;
}

function unwrapWhatsAppLayer(rawMsg) {
  if (!rawMsg || typeof rawMsg !== "object") return null;
  return rawMsg.viewOnceMessage?.message ||
    rawMsg.viewOnceMessageV2?.message ||
    rawMsg.viewOnceMessageV2Extension?.message ||
    rawMsg.ephemeralMessage?.message ||
    rawMsg.documentWithCaptionMessage?.message ||
    rawMsg.groupMentionedMessage?.message ||
    rawMsg.botInvokeMessage?.message ||
    rawMsg.deviceSentMessage?.message ||
    rawMsg.groupStatusMessage?.message ||
    rawMsg.groupStatusMessageV2?.message ||
    rawMsg.botForwardedMessage?.message ||
    rawMsg.lottieStickerMessage?.message ||
    rawMsg.editedMessage?.message?.protocolMessage?.editedMessage ||
    rawMsg.templateMessage?.hydratedTemplate ||
    rawMsg.templateMessage?.hydratedFourRowTemplate ||
    rawMsg.interactiveMessage?.header ||
    rawMsg.audioStickerMessage?.message ||
    null;
}

function unwrapMessage(rawMsg) {
  if (!rawMsg || typeof rawMsg !== "object") return {};
  let current = rawMsg;
  for (let iterations = 0; iterations < 12; iterations += 1) {
    const next = unwrapWhatsAppLayer(current);
    if (!next) break;
    current = next;
  }
  return current;
}

function isViewOnceMessage(rawMsg) {
  let current = rawMsg;
  for (let iterations = 0; iterations < 12 && current && typeof current === "object"; iterations += 1) {
    if (
      current.viewOnceMessage ||
      current.viewOnceMessageV2 ||
      current.viewOnceMessageV2Extension ||
      current.imageMessage?.viewOnce === true ||
      current.videoMessage?.viewOnce === true ||
      current.ptvMessage?.viewOnce === true ||
      current.audioMessage?.viewOnce === true
    ) {
      return true;
    }
    current = unwrapWhatsAppLayer(current);
  }
  return false;
}

const zapoAuthDatabase = path.join(__dirname, "..", "settings", "whatsapp-zapo.sqlite");
const syncedGroups = new Set();
const GROUP_METADATA_TTL_MS = 5 * 60 * 1000;
const groupMetadataCache = new Map();
const pendingGroupMetadataRequests = new Map();

async function getCachedGroupMetadata(chatId) {
  const cached = groupMetadataCache.get(chatId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }
  return null;
}

async function getGroupMetadataWithTimeout(sock, chatId, timeoutMs = 8000) {
  const cachedData = await getCachedGroupMetadata(chatId);
  if (cachedData) return cachedData;

  if (pendingGroupMetadataRequests.has(chatId)) {
    return pendingGroupMetadataRequests.get(chatId);
  }

  const promise = (async () => {
    try {
      const metadataPromise = sock.groupMetadata(chatId);
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error(`timeout após ${timeoutMs}ms`)), timeoutMs);
      });
      const metadata = await Promise.race([metadataPromise, timeoutPromise]);
      if (metadata) {
        groupMetadataCache.set(chatId, {
          data: metadata,
          expiresAt: Date.now() + GROUP_METADATA_TTL_MS
        });
      }
      return metadata;
    } catch (err) {
      const old = groupMetadataCache.get(chatId);
      if (old?.data) return old.data;
      throw err;
    } finally {
      pendingGroupMetadataRequests.delete(chatId);
    }
  })();

  pendingGroupMetadataRequests.set(chatId, promise);
  return promise;
}

async function adaptWhatsAppImage(image) {
  let buffer = Buffer.isBuffer(image) ? image : null;
  if (typeof image === "string") {
    if (/^https?:\/\//i.test(image)) {
      if (/\.gif(?:$|[?#])/i.test(image)) buffer = await fetchBuffer(image);
    } else {
      const resolvedPath = path.isAbsolute(image) ? image : path.join(process.cwd(), image);
      if (!fs.existsSync(resolvedPath)) {
        throw new Error(`[WHATSAPP] Arquivo não encontrado: ${resolvedPath}`);
      }
      buffer = fs.readFileSync(resolvedPath);
    }
  }

  if (!buffer) return { image: typeof image === "string" ? { url: image } : image };
  if (detectBufferFormat(buffer).isRealGif) {
    return { video: await convertGifToMp4(buffer), gifPlayback: true };
  }
  return { image: buffer };
}


function getLoginTargetAdapter(target) {
  if (!target || !global.platformRegistry) return null;
  return global.platformRegistry[target.platform] || null;
}

function isWhatsAppMediaSizeError(error) {
  const statusCode =
    error?.output?.statusCode ||
    error?.statusCode ||
    error?.status ||
    error?.data?.statusCode ||
    error?.data?.status;
  if (Number(statusCode) === 413) return true;

  const details = [
    error?.message,
    error?.data,
    error?.data?.message,
    error?.data?.error,
    error?.data?.reason,
    error?.output?.payload?.message,
    error?.output?.payload?.error,
    error?.response?.data?.message,
    error?.response?.data?.error
  ].filter((value) => typeof value === "string").join(" ");

  return /(?:file|media|payload|content).{0,40}(?:too large|exceed(?:s|ed)?|maximum|size limit)|(?:too large|exceed(?:s|ed)?).{0,40}(?:file|media|payload|content)/i.test(details);
}

function normalizeWhatsAppMentionsList(input) {
  const list = Array.isArray(input)
    ? input
    : Array.isArray(input?.mentions)
      ? input.mentions
      : [];
  const cleaned = list
    .filter(Boolean)
    .map((jid) => {
      const str = String(jid).trim().replace(/^@/, "");
      if (!str) return null;
      const [userPart, domainPart] = str.split("@");
      const baseUser = userPart.split(":")[0];
      return `${baseUser}@${domainPart || "s.whatsapp.net"}`;
    })
    .filter(Boolean);
  return [...new Set(cleaned)];
}

async function sendWhatsAppMessage(chatId, payload, options) {
  const mentions = normalizeWhatsAppMentionsList(payload?.mentions);
  if (mentions.length && payload && typeof payload === "object") {
    payload.mentions = mentions;
    payload.contextInfo = {
      ...(payload.contextInfo || {}),
      mentionedJid: mentions
    };
  }
  return whatsappConnection.sendWhenConnected(
    (sock) => sock.sendMessage(chatId, payload, options),
    () => global.whatsappSock
  );
}

async function sendWhatsAppMedia(chatId, payload, options) {
  try {
    return await sendWhatsAppMessage(chatId, payload, options);
  } catch (error) {
    if (isWhatsAppMediaSizeError(error)) {
      throw new Error("Arquivo muito grande para whatsapp. O WhatsApp recusou o envio pelo tamanho.");
    }
    throw error;
  }
}

function getAudioFfmpegPath() {
  try {
    return require("@ffmpeg-installer/ffmpeg").path;
  } catch {
    return "ffmpeg";
  }
}

function normalizeWhatsAppAudioMime(mime) {
  const value = String(mime || "").trim().toLowerCase().split(";")[0].trim();
  if (!value) return null;
  if (value === "audio/mpeg" || value === "audio/mp3") return "audio/mpeg";
  if (value === "audio/mp4" || value === "audio/x-m4a" || value === "audio/m4a") return "audio/mp4";
  if (value === "audio/ogg" || value === "audio/opus") return "audio/ogg; codecs=opus";
  if (value === "audio/aac") return "audio/aac";
  return null;
}

async function detectAudioMimeFromBuffer(buffer) {
  try {
    const fileType = await import("file-type");
    const result = await fileType.fileTypeFromBuffer(buffer);
    return result?.mime ? String(result.mime).toLowerCase() : null;
  } catch {
    return null;
  }
}

async function transcodeAudioToMp3(inputBuffer) {
  const tempId = `wa_audio_${process.pid}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const inputPath = path.join(os.tmpdir(), `${tempId}.input`);
  const outputPath = path.join(os.tmpdir(), `${tempId}.mp3`);
  try {
    fs.writeFileSync(inputPath, inputBuffer);
    await execFileAsync(getAudioFfmpegPath(), [
      "-y",
      "-v", "error",
      "-i", inputPath,
      "-vn",
      "-c:a", "libmp3lame",
      "-b:a", "192k",
      "-ar", "44100",
      "-map_metadata", "-1",
      outputPath
    ], { timeout: 120000, windowsHide: true });
    const converted = fs.readFileSync(outputPath);
    if (!converted.length) {
      throw new Error("[WHATSAPP] O FFmpeg gerou um áudio vazio.");
    }
    return converted;
  } finally {
    for (const filePath of [inputPath, outputPath]) {
      try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch {}
    }
  }
}

async function prepareWhatsAppAudio(audio, options = {}) {
  const ptt = options.ptt === true;
  let buffer;

  if (Buffer.isBuffer(audio)) {
    buffer = audio;
  } else if (typeof audio === "string" && /^https?:\/\//i.test(audio)) {
    buffer = await fetchBuffer(audio);
  } else if (typeof audio === "string") {
    const resolvedPath = path.isAbsolute(audio)
      ? audio
      : path.join(process.cwd(), audio);

    if (!fs.existsSync(resolvedPath)) {
      throw new Error(`[WHATSAPP] Arquivo não encontrado: ${resolvedPath}`);
    }

    buffer = fs.readFileSync(resolvedPath);
  } else {
    throw new Error("[WHATSAPP] Formato de áudio inválido.");
  }

  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    throw new Error("[WHATSAPP] O áudio enviado está vazio.");
  }

  const detectedMime = await detectAudioMimeFromBuffer(buffer);
  const nativeMime = detectedMime
    ? normalizeWhatsAppAudioMime(detectedMime)
    : normalizeWhatsAppAudioMime(options.mimetype);

  if (ptt) {
    return {
      audio: buffer,
      mimetype: nativeMime || detectedMime || "audio/ogg; codecs=opus",
      ptt: true
    };
  }

  if (nativeMime) {
    return {
      audio: buffer,
      mimetype: nativeMime,
      ptt: false
    };
  }

  // Formatos não suportados diretamente pelo audioMessage do WhatsApp (ex.: webm, wav, flac ou vídeo)
  const mp3Buffer = await transcodeAudioToMp3(buffer);
  return {
    audio: mp3Buffer,
    mimetype: "audio/mpeg",
    ptt: false
  };
}

async function start(onMessage) {
  if (activeZapoClient) return;
  whatsappConnection.setConnectionState("connecting");
  console.log("🔄[WHATSAPP] Inicializando conexão Zapo...");

  const requestedLogin = authFlow.consumeWhatsAppLoginRequest();
  const login = requestedLogin || global.__whatsappAuthMode || null;
  global.__whatsappAuthMode = null;
  const isInitialBootstrap = global.__pendingAuthBootstrapPlatform === "whatsapp";
  if (!authFlow.isPlatformLoggedIn("whatsapp") && !login && !isInitialBootstrap) {
    console.log("[WHATSAPP] Nenhuma sessão Zapo encontrada. Login aguardando !su whatsapp qr ou !su whatsapp codigo <número>.");
    whatsappConnection.setConnectionState("disconnected", "[WHATSAPP] Nenhuma sessão Zapo está conectada.");
    return;
  }

  try {
    fs.mkdirSync(path.dirname(zapoAuthDatabase), { recursive: true });
    const sessionId = authFlow.getWhatsAppZapoSessionId();
    const { client, socket } = createZapoWhatsAppClient({
      databasePath: zapoAuthDatabase,
      sessionId,
      fetchBuffer
    });
    activeZapoClient = client;
    global.whatsappSock = socket;

    let reconnectAttempts = 0;
    let reconnectTimer = null;
    let loggedOut = false;
    let pairingRequested = false;

    const scheduleReconnect = () => {
      if (reconnectTimer || loggedOut) return;
      const delay = Math.min(60000, 1000 * (2 ** Math.min(reconnectAttempts, 6)));
      reconnectAttempts += 1;
      whatsappConnection.setConnectionState("reconnecting");
      console.log(`[WHATSAPP] Nova tentativa de conexão em ${Math.round(delay / 1000)}s.`);
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        client.connect().catch((error) => {
          console.error("[WHATSAPP] Falha ao reconectar pelo Zapo:", error);
          scheduleReconnect();
        });
      }, delay);
    };

    client.on("auth_qr", async ({ qr }) => {
      console.log("[WHATSAPP] QR code gerado.");
      if (login?.mode === "pairing") {
        console.log("[WHATSAPP] QR intermediário omitido; aguardando o código de pareamento.");
      } else {
        console.log("[WHATSAPP] Escaneie o QR code com o app do WhatsApp:");
        qrcode.generate(qr, { small: true });
      }

      if (login?.mode === "qr" && login.target) {
        try {
          const image = await QRCode.toBuffer(qr, { type: "png", width: 480, margin: 2 });
          const adapter = getLoginTargetAdapter(login.target);
          if (adapter?.sendImg) {
            await adapter.sendImg(login.target.chatId, login.target.threadId, image, "📱 Escaneie este QR Code no WhatsApp.");
          }
        } catch (error) {
          console.error("[WHATSAPP] Falha ao enviar QR Code como imagem:", error);
        }
      }
    });

    client.on("auth_pairing_required", async () => {
      if (login?.mode !== "pairing" || !login.number || pairingRequested) return;
      pairingRequested = true;
      try {
        const code = await client.auth.requestPairingCode(login.number);
        console.log(`[WHATSAPP] Código de pareamento: ${code}`);
        if (login.target) {
          const adapter = getLoginTargetAdapter(login.target);
          if (adapter?.sendText) {
            await adapter.sendText(login.target.chatId, login.target.threadId, `🔐 Código de pareamento do WhatsApp: ${code}`);
          }
        }
      } catch (error) {
        pairingRequested = false;
        console.error("[WHATSAPP] Falha ao solicitar código de pareamento:", error);
      }
    });

    client.on("auth_paired", ({ credentials }) => {
      authFlow.markWhatsAppZapoSessionPaired(sessionId);
      console.log(`[WHATSAPP] Zapo pareado como ${credentials.meJid || "número não confirmado"}.`);
    });

    client.on("connection", (event) => {
      if (event.status === "open") {
        authFlow.markWhatsAppZapoSessionPaired(sessionId);
        whatsappConnection.setConnectionState("open");
        reconnectAttempts = 0;
        if (reconnectTimer) {
          clearTimeout(reconnectTimer);
          reconnectTimer = null;
        }
        const botId = String(client.getCredentials()?.meJid || "").split("@")[0].split(":")[0];
        console.log(`🟩[WHATSAPP] Conectado via Zapo como ${botId || "número não confirmado"}`);
        if (global.__pendingAuthBootstrapPlatform === "whatsapp") {
          global.__pendingAuthBootstrapPlatform = null;
          setTimeout(() => process.exit(0), 1000);
        }
        setImmediate(() => {
          autoAccept.processWhatsAppPendingGroups(socket).catch((error) => {
            console.error("[WHATSAPP] Erro ao recuperar solicitações pendentes:", error);
          });
        });
        return;
      }

      if (event.isLogout) {
        loggedOut = true;
        authFlow.markWhatsAppZapoSessionPaired(sessionId, false);
        whatsappConnection.setConnectionState("disconnected", "[WHATSAPP] Sessão desconectada; é necessário autenticar novamente.");
        global.whatsappSock = null;
        console.log("[WHATSAPP] Sessão Zapo desconectada; um novo pareamento é necessário.");
        return;
      }

      whatsappConnection.setConnectionState("reconnecting");
      console.warn(`[WHATSAPP] Conexão Zapo encerrada (${event.reason || "sem motivo informado"}); reconectando pelo evento nativo.`);
      scheduleReconnect();
    });

    client.on("group", async (event) => {
      const groupId = event.groupJid || event.chatJid;
      if (!groupId) return;
      groupMetadataCache.delete(groupId);
      syncedGroups.delete(groupId);

      try {
        const metadata = await getGroupMetadataWithTimeout(socket, groupId);
        const communityId = metadata.linkedParent || null;
        groupSettings.syncWhatsAppHierarchy(
          String(groupId),
          communityId ? String(communityId) : null,
          metadata.subject || null,
          metadata.subject || null
        );
      } catch (error) {
        console.error("[WHATSAPP_SYNC] Erro ao atualizar metadados Zapo do grupo:", error);
      }

      const participants = (event.participants || [])
        .map((participant) => participant.jid || participant.phoneJid || participant.lidJid)
        .filter(Boolean);
      const action = event.action === "add"
        ? "add"
        : event.action === "remove" || event.action === "delete"
          ? "remove"
          : null;
      if (action && participants.length) {
        const update = { id: String(groupId), action, participants };
        try {
          if (action === "add") {
            await welcomeHelper.handleWhatsAppMemberJoin(socket, update);
          } else {
            await welcomeHelper.handleWhatsAppMemberLeave(socket, update);
          }
        } catch (error) {
          console.error("[WHATSAPP] Erro ao processar atualização de participantes Zapo:", error);
        }
      }

      if (action === "remove") {
        try {
          await autoAccept.processWhatsAppPending(socket, String(groupId));
        } catch (error) {
          console.error("[WHATSAPP] Erro ao retomar solicitações pendentes:", error);
        }
      }

      if (event.action === "membership_approval_request" || event.action === "created_membership_requests") {
        for (const request of event.membershipRequests || []) {
          if (!request.jid) continue;
          try {
            await autoAccept.approveWhatsApp(socket, {
              id: String(groupId),
              participant: request.jid,
              authorUsername: request.username
            });
          } catch (error) {
            console.error("[WHATSAPP] Erro ao processar solicitação de entrada Zapo:", error);
          }
        }
      }
    });

    client.on("message", (event) => {
      const msg = {
        key: event.key,
        message: event.message,
        messageTimestamp: event.timestampSeconds,
        pushName: event.pushName,
        _zapoEvent: event
      };
      if (!msg.key || !msg.message || msg.key.fromMe || msg.key.remoteJid?.endsWith("@broadcast")) return;
      setImmediate(() => {
        processIncomingMessage(socket, msg, onMessage).catch((error) => {
          console.error("[WHATSAPP] Erro ao processar mensagem recebida:", error);
        });
      });
    });

    console.log("[WHATSAPP] Conexão Zapo inicializada.");
    client.connect().catch((error) => {
      console.error("[WHATSAPP] Falha ao iniciar a conexão Zapo:", error);
      scheduleReconnect();
    });
  } catch (error) {
    activeZapoClient = null;
    whatsappConnection.setConnectionState("disconnected", "[WHATSAPP] Falha ao iniciar a conexão Zapo.");
    console.error("[WHATSAPP] Erro ao inicializar o adapter Zapo:", error);
  }
}

async function processIncomingMessage(sock, msg, onMessage) {
  let text = "";
  const messageContent = msg.message;
  const unwrappedDirect = unwrapMessage(messageContent);
  const isDirectViewOnce = isViewOnceMessage(messageContent);

        if (unwrappedDirect.conversation) {
          text = unwrappedDirect.conversation;
        } else if (unwrappedDirect.extendedTextMessage?.text) {
          text = unwrappedDirect.extendedTextMessage.text;
        } else if (unwrappedDirect.imageMessage?.caption) {
          text = unwrappedDirect.imageMessage.caption;
        } else if (unwrappedDirect.videoMessage?.caption) {
          text = unwrappedDirect.videoMessage.caption;
        } else if (unwrappedDirect.ptvMessage?.caption) {
          text = unwrappedDirect.ptvMessage.caption;
        }

        const hasMediaMessage = !!(
          unwrappedDirect.imageMessage ||
          unwrappedDirect.videoMessage ||
          unwrappedDirect.ptvMessage ||
          unwrappedDirect.audioMessage ||
          unwrappedDirect.documentMessage ||
          unwrappedDirect.stickerMessage ||
          unwrappedDirect.audioStickerMessage ||
          messageContent.imageMessage ||
          messageContent.videoMessage ||
          messageContent.ptvMessage ||
          messageContent.audioMessage ||
          messageContent.documentMessage ||
          messageContent.stickerMessage ||
          messageContent.audioStickerMessage ||
          messageContent.documentWithCaptionMessage ||
          messageContent.viewOnceMessage ||
          messageContent.viewOnceMessageV2 ||
          messageContent.viewOnceMessageV2Extension ||
          messageContent.ephemeralMessage
        );
        const reactionMessage =
          unwrappedDirect.reactionMessage ||
          unwrappedDirect.reaction?.reactionMessage ||
          (unwrappedDirect.reaction && typeof unwrappedDirect.reaction === "object" ? unwrappedDirect.reaction : null) ||
          messageContent.reactionMessage ||
          messageContent.reaction?.reactionMessage ||
          (messageContent.reaction && typeof messageContent.reaction === "object" ? messageContent.reaction : null) ||
          null;
        const hasReaction = !!reactionMessage;

        if (!text && !hasMediaMessage && !hasReaction) {
          console.log(`[WHATSAPP] Mensagem ignorada sem texto e sem mídia: ${msg.key?.id}`);
          return;
        }

        const chatId = msg.key.remoteJid;
        const userId = String(msg.key.participant || msg.key.remoteJid);
        const username = msg.pushName || null;
        const chatType = chatId.endsWith("@g.us") ? "group" : "private";
        const createdAt = msg.messageTimestamp
          ? Number(msg.messageTimestamp) * 1000
          : Date.now();

        let isAdmin = false;
        let canManageMessages = false;
        let groupName = null;
        let groupMetadata = null;

        if (chatType === "private") {
          isAdmin = true;
          canManageMessages = true;
        } else {
          try {
            groupMetadata = await getGroupMetadataWithTimeout(sock, chatId);
            groupName = groupMetadata?.subject || null;
            const participant = groupMetadata.participants.find(p => p.id === userId);
            if (participant) {
              isAdmin = !!participant.admin;
              canManageMessages = isAdmin;
            }

            if (!syncedGroups.has(chatId)) {
              const communityId = groupMetadata.linkedParent || null;
              groupSettings.syncWhatsAppHierarchy(
                String(chatId),
                communityId ? String(communityId) : null,
                groupMetadata?.subject || null,
                groupMetadata?.subject || null
              );
              syncedGroups.add(chatId);
            }
          } catch (err) {
            console.error("[WHATSAPP] Falha ao obter metadados do grupo:", err);
          }
        }

        const botPhone = sock.user?.id ? sock.user.id.split(":")[0].replace(/[^0-9]/g, "") : "";
        const botLid = sock.user?.lid ? sock.user.lid.split(":")[0].replace(/[^0-9]/g, "") : "";
        const botJid = sock.user?.id ? sock.user.id.split(":")[0] + "@s.whatsapp.net" : null;

        const directReactionMessage = reactionMessage;

        let quoted = null;
        const contextInfo = unwrappedDirect.extendedTextMessage?.contextInfo ||
          unwrappedDirect.imageMessage?.contextInfo ||
          unwrappedDirect.videoMessage?.contextInfo ||
          unwrappedDirect.ptvMessage?.contextInfo ||
          unwrappedDirect.documentMessage?.contextInfo ||
          unwrappedDirect.audioMessage?.contextInfo ||
          unwrappedDirect.stickerMessage?.contextInfo ||
          unwrappedDirect.buttonsResponseMessage?.contextInfo ||
          unwrappedDirect.listResponseMessage?.contextInfo;

        if (contextInfo && contextInfo.stanzaId) {
          const quotedParticipant = contextInfo.participant ? String(contextInfo.participant) : null;
          const cleanQuotedNum = quotedParticipant ? quotedParticipant.replace(/[^0-9]/g, "") : "";
          const isQuotedFromMe = !!(
            (botPhone && cleanQuotedNum === botPhone) ||
            (botLid && cleanQuotedNum === botLid)
          );

          const quotedStanzaId = String(contextInfo.stanzaId);
          const cachedViewOnce = viewOnceCache.get(`${chatId}:${quotedStanzaId}`) || null;
          const rawQMsg = contextInfo.quotedMessage || {};
          const isQuotedViewOnce = isViewOnceMessage(rawQMsg) || Boolean(cachedViewOnce?.isViewOnce);
          const qMsg = unwrapMessage(rawQMsg);
          const quotedParticipantDigits = String(quotedParticipant || "").replace(/\D/g, "");
          const quotedParticipantInfo = Array.isArray(groupMetadata?.participants)
            ? groupMetadata.participants.find(candidate =>
              [candidate.id, candidate.lid, candidate.phoneNumber]
                .some(value => {
                  const participantId = String(value || "");
                  return participantId === quotedParticipant ||
                    (quotedParticipantDigits && participantId.replace(/\D/g, "") === quotedParticipantDigits);
                })
            )
            : null;
          const quotedContact = [
            quotedParticipant,
            quotedParticipantInfo?.id,
            quotedParticipantInfo?.lid,
            quotedParticipantInfo?.phoneNumber
          ]
            .filter(Boolean)
            .map(id => sock.contacts?.[String(id)])
            .find(Boolean);

          const qImage = qMsg.imageMessage;
          const qVideo = qMsg.videoMessage || qMsg.ptvMessage;
          const qAudio = qMsg.audioMessage;
          const qDocument = qMsg.documentMessage;
          const qSticker = qMsg.stickerMessage;

          let qMediaKey = null;
          let qMediaType = null;
          let qMimeType = null;
          let qDownloadType = null;

          if (qImage) { qMediaKey = qImage; qMediaType = "image"; qMimeType = qImage.mimetype; qDownloadType = "image"; }
          else if (qVideo) { qMediaKey = qVideo; qMediaType = "video"; qMimeType = qVideo.mimetype; qDownloadType = "video"; }
          else if (qAudio) { qMediaKey = qAudio; qMediaType = "audio"; qMimeType = qAudio.mimetype; qDownloadType = "audio"; }
          else if (qDocument) {
            const docMime = String(qDocument.mimetype || "").toLowerCase();
            const isAudioDocument = docMime.startsWith("audio/") || /(mp3|mpeg|ogg|opus|wav|m4a|aac|amr|mid|flac)/i.test(docMime);
            const isImageDocument = docMime.startsWith("image/") || /(jpeg|jpg|png|webp)/i.test(docMime);
            const isVideoDocument = docMime.startsWith("video/") || /(mp4|mkv|mov|avi)/i.test(docMime);
            qMediaKey = qDocument;
            qMediaType = isAudioDocument ? "audio" : (isImageDocument ? "image" : (isVideoDocument ? "video" : "document"));
            qMimeType = qDocument.mimetype;
            qDownloadType = "document";
          }
          else if (qSticker) { qMediaKey = qSticker; qMediaType = "sticker"; qMimeType = qSticker.mimetype || "image/webp"; qDownloadType = "sticker"; }

          // WhatsApp Android/iOS costuma remover mediaKey/url/directPath ao citar visualização única.
          // Quando isso acontece, recuperamos o objeto original salvo em cache ao receber a mensagem.
          if (cachedViewOnce && (!qMediaKey || !hasMediaDownloadCredentials(qMediaKey))) {
            qMediaKey = cachedViewOnce.raw;
            qMediaType = cachedViewOnce.type;
            qMimeType = cachedViewOnce.mimeType;
            qDownloadType = cachedViewOnce.dlType || cachedViewOnce.type;
          }

          let qMedia = null;
          if (qMediaKey) {
            let _qCachedBuffer = null;
            // For audio stickers, preserve the embedded audioMessage from rawQMsg
            // (Baileys may strip field 26 from stickerMessage during decode, so we
            // read it from the rawQMsg directly — before unwrapMessage is applied)
            const rawStickerAudio =
              rawQMsg.stickerMessage?.audioMessage ||
              rawQMsg.audioStickerMessage?.message?.stickerMessage?.audioMessage ||
              qSticker?.audioMessage ||
              null;
            qMedia = {
              type: qMediaType,
              mimeType: qMimeType,
              isViewOnce: isQuotedViewOnce || Boolean(qMediaKey.viewOnce),
              raw: qMediaKey,
              rawAudioMessage: rawStickerAudio || undefined,
              getBuffer: async () => {
                if (_qCachedBuffer) return _qCachedBuffer;
                const { getFileBuffer } = require("../functions/api");
                const dlType = qDownloadType || qMediaType;
                _qCachedBuffer = await getFileBuffer(qMediaKey, dlType);
                return _qCachedBuffer;
              }
            };
          }

          quoted = {
            messageId: quotedStanzaId,
            userId: quotedParticipant || userId,
            username: null,
            displayName: quotedParticipantInfo?.notify ||
              quotedParticipantInfo?.name ||
              quotedParticipantInfo?.verifiedName ||
              quotedContact?.notify ||
              quotedContact?.name ||
              quotedContact?.verifiedName ||
              qMsg.pushName ||
              null,
            fromMe: isQuotedFromMe,
            raw: qMsg,
            media: qMedia,
            isViewOnce: isQuotedViewOnce,
            text: qMsg.conversation ||
              qMsg.extendedTextMessage?.text ||
              qMsg.imageMessage?.caption ||
              qMsg.videoMessage?.caption ||
              qMsg.ptvMessage?.caption ||
              cachedViewOnce?.text ||
              ""
          };
        }

        const mentionedJids = Array.isArray(contextInfo?.mentionedJid) ? contextInfo.mentionedJid : [];
        const mentionedUsers = mentionedJids.map(id => {
          const idDigits = String(id).replace(/\D/g, "");
          const participant = idDigits
            ? groupMetadata?.participants?.find(candidate =>
              [candidate.id, candidate.lid, candidate.phoneNumber]
                .some(value => String(value || "").replace(/\D/g, "") === idDigits)
            )
            : null;
          return {
            id: String(id),
            name: participant?.notify || participant?.name || participant?.verifiedName || null
          };
        });

        const message = {
          platform: "whatsapp",
          chatId: String(chatId),
          threadId: null,
          target: {
            chatId: String(chatId),
            threadId: null
          },
          userId,
          username,
          displayName: username || null,
          groupName,
          text,
          raw: msg,
          reaction: directReactionMessage ? {
            emoji: directReactionMessage.text || "",
            key: directReactionMessage.key || null
          } : null,
          messageId: String(msg.key.id),
          createdAt,
          apiPing: null,
          chatType,
          isPrivate: chatType === "private",
          botId: botJid,
          botLid: botLid ? `${botLid}@lid` : null,
          botUsername: null,
          mentionedJids,
          mentionedUsers,
          sender: {
            isAdmin,
            canManageMessages
          },
          quoted,
          delete: async function (messageId, participant = null) {
            try {
              const key = {
                ...msg.key,
                remoteJid: chatId,
                id: messageId,
                fromMe: Boolean(msg.key.fromMe)
              };

              if (!key.fromMe && chatType === "group") {
                key.participant = participant || msg.key.participant || userId;
              }

              await sendWhatsAppMessage(chatId, { delete: key });
              return true;
            } catch (err) {
              console.error("[WHATSAPP] Falha ao deletar mensagem:", err);
              throw err;
            }
          },
          media: (() => {
            const imageMsg = unwrappedDirect.imageMessage;
            const videoMsg = unwrappedDirect.videoMessage || unwrappedDirect.ptvMessage;
            const audioMsg = unwrappedDirect.audioMessage;
            const documentMsg = unwrappedDirect.documentMessage;
            const stickerMsg = unwrappedDirect.stickerMessage;

            let mediaKey = null;
            let mediaType = null;
            let mimeType = null;

            if (imageMsg) { mediaKey = imageMsg; mediaType = "image"; mimeType = imageMsg.mimetype; }
            else if (videoMsg) { mediaKey = videoMsg; mediaType = "video"; mimeType = videoMsg.mimetype; }
            else if (audioMsg) { mediaKey = audioMsg; mediaType = "audio"; mimeType = audioMsg.mimetype; }
            else if (documentMsg) {
              const docMime = String(documentMsg.mimetype || "").toLowerCase();
              const isAudioDocument = docMime.startsWith("audio/") || /(mp3|mpeg|ogg|opus|wav|m4a|aac|amr|mid|flac)/i.test(docMime);
              const isImageDocument = docMime.startsWith("image/") || /(jpeg|jpg|png|webp)/i.test(docMime);
              const isVideoDocument = docMime.startsWith("video/") || /(mp4|mkv|mov|avi)/i.test(docMime);
              mediaKey = documentMsg;
              mediaType = isAudioDocument ? "audio" : (isImageDocument ? "image" : (isVideoDocument ? "video" : "document"));
              mimeType = documentMsg.mimetype;
            }
            else if (stickerMsg) { mediaKey = stickerMsg; mediaType = "sticker"; mimeType = stickerMsg.mimetype || "image/webp"; }

            if (!mediaKey) return null;

            const dlType = documentMsg && mediaKey === documentMsg ? "document" : mediaType;
            const isMediaViewOnce = isDirectViewOnce || Boolean(mediaKey.viewOnce);
            if (isMediaViewOnce && msg.key?.id && hasMediaDownloadCredentials(mediaKey)) {
              viewOnceCache.set(`${chatId}:${msg.key.id}`, {
                type: mediaType,
                mimeType,
                dlType,
                isViewOnce: true,
                text,
                raw: { ...mediaKey }
              });
            }

            let _cachedBuffer = null;
            return {
              type: mediaType,
              mimeType,
              isViewOnce: isMediaViewOnce,
              raw: mediaKey,
              getBuffer: async () => {
                if (_cachedBuffer) return _cachedBuffer;
                const { getFileBuffer } = require("../functions/api");
                _cachedBuffer = await getFileBuffer(mediaKey, dlType);
                return _cachedBuffer;
              }
            };
          })(),
          reply: async function (data) {
            if (typeof data === "object" && data !== null && (data.image || data.photo || data.file || data.url || data.media?.buffer || data.media?.url)) {
              const image = data.image || data.photo || data.file || data.url || data.media?.buffer || data.media?.url;
              return await this.replyImg({
                image,
                caption: data.caption || data.text || "",
                ...(Array.isArray(data.mentions) && data.mentions.length ? { mentions: data.mentions } : {})
              });
            }
            const options = { quoted: msg };
            if (Array.isArray(data?.mentions) && data.mentions.length) {
              options.mentions = data.mentions;
            }
            const payload = {
              text: (typeof data === "string" ? data : data?.text) || ""
            };
            if (Array.isArray(data?.mentions) && data.mentions.length) {
              payload.mentions = data.mentions;
              payload.contextInfo = { mentionedJid: data.mentions };
            }
            await sendWhatsAppMessage(chatId, payload, options);
          },
          react: async function (emoji, add = true) {
            await sendWhatsAppMessage(chatId, {
              react: {
                text: add ? emoji : "",
                key: msg.key
              }
            });
          },

          replyImg: async function (data) {
            const caption = data.caption || data.text || "";
            const image = data.url || data.image || data.file;

            if (!image) {
              throw new Error(
                "[WHATSAPP] replyImg precisa de `url`, `image` ou `file`."
              );
            }

            const messagePayload = { caption };
            if (Array.isArray(data.mentions) && data.mentions.length) {
              messagePayload.mentions = data.mentions;
            }

            Object.assign(messagePayload, await adaptWhatsAppImage(image));

            await sendWhatsAppMessage(chatId, messagePayload, { quoted: msg });
          },
          replyVideo: async function (data) {
            const caption = data.caption || data.text || "";
            const video = data.url || data.video || data.file;

            if (!video) {
              throw new Error(
                "[WHATSAPP] replyVideo precisa de `url`, `video` ou `file`."
              );
            }

            const messagePayload = { caption };
            if (Array.isArray(data.mentions) && data.mentions.length) {
              messagePayload.mentions = data.mentions;
            }

            if (data.gifPlayback) {
              messagePayload.gifPlayback = true;
            }

            if (Buffer.isBuffer(video)) {
              messagePayload.video = video;
            } else if (typeof video === "string" && /^https?:\/\//i.test(video)) {
              messagePayload.video = { url: video };
            } else if (typeof video === "string") {
              const resolvedPath = path.isAbsolute(video)
                ? video
                : path.join(process.cwd(), video);

              if (!fs.existsSync(resolvedPath)) {
                throw new Error(
                  `[WHATSAPP] Arquivo não encontrado: ${resolvedPath}`
                );
              }

              messagePayload.video = fs.readFileSync(resolvedPath);
            } else {
              throw new Error("[WHATSAPP] Formato de vídeo inválido.");
            }

            await sendWhatsAppMedia(chatId, messagePayload, { quoted: msg });
          },
          replyAudio: async function (data) {
            const caption = data.caption || data.text || "";
            const audio = data.url || data.audio || data.file;

            if (!audio) {
              throw new Error(
                "[WHATSAPP] replyAudio precisa de `url`, `audio` ou `file`."
              );
            }

            const prepared = await prepareWhatsAppAudio(audio, {
              ptt: data.ptt === true,
              mimetype: data.mimetype
            });
            const messagePayload = {
              caption,
              ...prepared
            };
            if (Array.isArray(data.mentions) && data.mentions.length) {
              messagePayload.mentions = data.mentions;
            }

            await sendWhatsAppMedia(chatId, messagePayload, { quoted: msg });
          },
          replyFile: async function (data) {
            const caption = data.caption || data.text || "";
            const document = data.url || data.document || data.file;

            if (!document) {
              throw new Error(
                "[WHATSAPP] replyFile precisa de `url`, `document` ou `file`."
              );
            }

            const messagePayload = { caption };

            if (Buffer.isBuffer(document)) {
              messagePayload.document = document;
            } else if (typeof document === "string" && /^https?:\/\//i.test(document)) {
              messagePayload.document = { url: document };
            } else if (typeof document === "string") {
              const resolvedPath = path.isAbsolute(document)
                ? document
                : path.join(process.cwd(), document);

              if (!fs.existsSync(resolvedPath)) {
                throw new Error(
                  `[WHATSAPP] Arquivo não encontrado: ${resolvedPath}`
                );
              }

              messagePayload.document = fs.readFileSync(resolvedPath);
            } else {
              throw new Error("[WHATSAPP] Formato de arquivo inválido.");
            }

            messagePayload.mimetype = data.mimetype || "application/octet-stream";
            messagePayload.fileName = data.filename || data.fileName || "document";

            await sendWhatsAppMessage(chatId, messagePayload, { quoted: msg });
          },
          replySticker: async function (sticker) {
            if (!sticker) {
              throw new Error("[WHATSAPP] replySticker precisa de um buffer, URL ou caminho de arquivo.");
            }
            let stickerPayload;
            if (Buffer.isBuffer(sticker)) {
              stickerPayload = sticker;
            } else if (typeof sticker === "string" && /^https?:\/\//i.test(sticker)) {
              stickerPayload = { url: sticker };
            } else if (typeof sticker === "string") {
              const resolvedPath = path.isAbsolute(sticker) ? sticker : path.join(process.cwd(), sticker);
              stickerPayload = fs.readFileSync(resolvedPath);
            } else {
              stickerPayload = sticker;
            }
            await sendWhatsAppMessage(chatId, { sticker: stickerPayload }, { quoted: msg });
          },
          replyAudioSticker: async function (data) {
            if (!Buffer.isBuffer(data?.sticker) || !Buffer.isBuffer(data?.audio)) {
              throw new Error("[WHATSAPP] replyAudioSticker precisa dos buffers do sticker e do áudio.");
            }
            await whatsappConnection.sendWhenConnected(async (activeSock) => {
              const zapoClient = activeSock.client;
              if (!zapoClient?.message?.upload || !zapoClient?.message?.send) {
                throw new Error("[WHATSAPP] A conexão Zapo atual não permite enviar figurinhas com áudio.");
              }

              const { getStickerFirstFrameLength } = require("../functions/whatsappAudioSticker");
              const firstFrameLength = getStickerFirstFrameLength(data.sticker, data.firstFrameLength);
              if (data.isAnimated && firstFrameLength === null) {
                throw new Error("[WHATSAPP] Não foi possível identificar o primeiro frame do WebP animado.");
              }

              const [stickerMedia, audioMedia] = await Promise.all([
                zapoClient.message.upload(data.sticker, {
                  type: "sticker",
                  mimetype: "image/webp",
                  ...(firstFrameLength !== null ? { firstFrameLength } : {})
                }),
                zapoClient.message.upload(data.audio, {
                  type: "audio",
                  mimetype: "audio/ogg; codecs=opus",
                  sidecar: false
                })
              ]);

              const stickerMessage = {
                ...stickerMedia,
                width: data.width,
                height: data.height,
                isAnimated: data.isAnimated === true,
                isLottie: false,
                contextInfo: {
                stanzaId: msg.key.id,
                ...(msg.key.participant ? { participant: msg.key.participant } : {}),
                quotedMessage: msg.message
                }
              };
              const audioMessage = {
                ...audioMedia,
                mimetype: "audio/ogg; codecs=opus",
                seconds: data.durationSeconds,
                waveform: data.waveform
              };

              const { createAudioStickerMessage } = require("../functions/whatsappAudioSticker");
              const payload = createAudioStickerMessage(
                zapoPkg.proto,
                { sticker: data.sticker, audio: data.audio, stickerMessage, audioMessage },
                crypto.randomBytes(32)
              );
              await zapoClient.message.send(chatId, payload);
            }, () => global.whatsappSock);
          }

        };

    // Marcar mensagem como lida apenas se for PV ou comando (evita flood no WebSocket em grupos movimentados)
    const isCmd = Boolean(text && (text.startsWith("!") || text.startsWith("/") || text.startsWith("+")));
    if (chatType === "private" || isCmd) {
      sock.readMessages([msg.key]).catch(() => { });
    }

    await onMessage(message);
}

async function sendText(
  chatId,
  threadId,
  text,
  mentions = undefined
) {
  const payload = { text };
  const normalizedMentions = normalizeWhatsAppMentionsList(mentions);
  if (normalizedMentions.length) {
    payload.mentions = normalizedMentions;
  }

  const result = await sendWhatsAppMessage(chatId, payload);

  return String(result.key.id);

}

async function sendImg(
  chatId,
  threadId,
  image,
  caption,
  sendOptions = {}
) {
  const payload = {

    caption:
      caption || ""

  };
  const normalizedMentions = normalizeWhatsAppMentionsList(sendOptions);
  if (normalizedMentions.length) {
    payload.mentions = normalizedMentions;
  }

  Object.assign(payload, await adaptWhatsAppImage(image));

  const result = await sendWhatsAppMessage(chatId, payload);

  return String(result.key.id);

}

async function sendVideo(
  chatId,
  threadId,
  video,
  caption
) {
  const payload = {

    caption:
      caption || ""

  };

  const isRemoteUrl =
    typeof video === "string" &&
    /^https?:\/\//i.test(video);

  if (isRemoteUrl) {

    payload.video = {

      url: video

    };

  } else if (typeof video === "string") {

    const resolvedPath = path.isAbsolute(video)
      ? video
      : path.join(process.cwd(), video);

    if (!fs.existsSync(resolvedPath)) {
      throw new Error(
        `[WHATSAPP] Arquivo não encontrado: ${resolvedPath}`
      );
    }

    payload.video = fs.readFileSync(resolvedPath);

  } else {

    payload.video = video;

  }

  const result = await sendWhatsAppMedia(
    chatId,
    payload
  );

  return String(result.key.id);

}

async function sendAudio(
  chatId,
  threadId,
  audio,
  caption
) {
  const prepared = await prepareWhatsAppAudio(audio, { ptt: false });
  const payload = {
    caption: caption || "Áudio recebido",
    ...prepared
  };

  const result = await sendWhatsAppMedia(
    chatId,
    payload
  );

  return String(result.key.id);

}

async function sendFile(
  chatId,
  threadId,
  file,
  caption,
  filename,
  mimetype
) {
  const payload = {
    caption: caption || ""
  };

  const isRemoteUrl =
    typeof file === "string" &&
    /^https?:\/\//i.test(file);

  if (isRemoteUrl) {
    payload.document = {
      url: file
    };
  } else if (typeof file === "string") {
    const resolvedPath = path.isAbsolute(file)
      ? file
      : path.join(process.cwd(), file);

    if (!fs.existsSync(resolvedPath)) {
      throw new Error(
        `[WHATSAPP] Arquivo não encontrado: ${resolvedPath}`
      );
    }

    payload.document = fs.readFileSync(resolvedPath);
  } else {
    payload.document = file;
  }

  payload.mimetype = mimetype || "application/octet-stream";
  payload.fileName = filename || "document";

  const result = await sendWhatsAppMessage(chatId, payload);

  return String(result.key.id);
}

/**
 * Verifica se o BOT é administrador no grupo (necessário para moderação e convites).
 * No WhatsApp todas essas ações exigem que o bot seja admin.
 * @param {string} chatId  JID do grupo (ex: 123@g.us)
 * @param {string} action  'invite' | 'delete' | 'kick' | 'ban'
 * @returns {Promise<boolean>}
 */
async function checkBotPermission(chatId, action) {
  if (!global.whatsappSock) return false;
  // Em chats privados não há restrição
  if (!chatId.endsWith("@g.us")) return true;
  try {
    const metadata = await global.whatsappSock.groupMetadata(chatId);
    const botIds = [
      global.whatsappSock.user?.id,
      global.whatsappSock.user?.lid
    ].filter(Boolean);
    const botMember = metadata.participants.find((participant) => {
      const participantIds = [
        participant.id,
        participant.lid,
        participant.phoneNumber
      ].filter(Boolean);
      return participantIds.some((participantId) =>
        botIds.some((botId) => {
          if (typeof areJidsSameUser === "function") {
            return areJidsSameUser(participantId, botId);
          }
          return participantId === botId;
        })
      );
    });
    if (!botMember) return false;
    // Alterar o estado do grupo exige que o bot seja administrador.
    return !!botMember.admin;
  } catch {
    return false;
  }
}

async function setChatOpen(chatId, isOpen) {
  const sock = global.whatsappSock;
  if (!sock) throw new Error("[WHATSAPP] Socket não iniciado.");
  if (!String(chatId).endsWith("@g.us")) {
    throw new Error("[WHATSAPP] A abertura e o fechamento só funcionam em grupos.");
  }

  const metadata = await sock.groupMetadata(chatId);
  const isCurrentlyOpen = !metadata.announce;
  if (isCurrentlyOpen === Boolean(isOpen)) return false;

  await sock.groupSettingUpdate(chatId, isOpen ? "not_announcement" : "announcement");
  return true;
}

async function getChatOpen(chatId) {
  const sock = global.whatsappSock;
  if (!sock) throw new Error("[WHATSAPP] Socket não iniciado.");
  if (!String(chatId).endsWith("@g.us")) {
    throw new Error("[WHATSAPP] A consulta do estado só funciona em grupos.");
  }
  const metadata = await sock.groupMetadata(chatId);
  return !metadata.announce;
}

async function checkChatControlSupport(chatId) {
  const sock = global.whatsappSock;
  if (!sock || !String(chatId).endsWith("@g.us")) return false;
  return true;
}

/**
 * Verifica permissões do membro no grupo. No WhatsApp, convites exigem admin.
 * @param {string} chatId  JID do grupo
 * @param {string} userId  JID do usuário
 * @param {string} [action] 'invite'
 * @returns {Promise<boolean>}
 */
async function checkUserPermission(chatId, userId, action) {
  if (!global.whatsappSock) return false;
  if (!chatId.endsWith("@g.us")) return true; // PV sempre pode
  try {
    const metadata = await global.whatsappSock.groupMetadata(chatId);
    const member = metadata.participants.find((participant) => {
      const participantIds = [
        participant.id,
        participant.lid,
        participant.phoneNumber
      ].filter(Boolean);
      return participantIds.some((participantId) => {
        if (typeof areJidsSameUser === "function") {
          return areJidsSameUser(participantId, userId);
        }
        return participantId === userId;
      });
    });
    if (!member) return false;
    return !!member.admin; // admin ou superadmin
  } catch {
    return false;
  }
}

async function sendSticker(chatId, threadId, sticker) {
  let stickerPayload;
  if (Buffer.isBuffer(sticker)) {
    stickerPayload = sticker;
  } else if (typeof sticker === "string" && /^https?:\/\//i.test(sticker)) {
    stickerPayload = { url: sticker };
  } else if (typeof sticker === "string") {
    const resolvedPath = path.isAbsolute(sticker) ? sticker : path.join(process.cwd(), sticker);
    stickerPayload = fs.readFileSync(resolvedPath);
  } else {
    stickerPayload = sticker;
  }
  const result = await sendWhatsAppMessage(chatId, { sticker: stickerPayload });
  return String(result.key.id);
}

module.exports = {

  name: "whatsapp",

  start,

  sendText,

  sendImg,

  sendVideo,

  sendAudio,

  sendFile,

  sendSticker,

  checkChatControlSupport,

  setChatOpen,
  getChatOpen,

  checkBotPermission,

  checkUserPermission

};