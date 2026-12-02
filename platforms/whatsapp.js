const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

require("dotenv").config({
  path: path.join(__dirname, "..", "settings", ".env")
});

const qrcode = require("qrcode-terminal");
const QRCode = require("qrcode");
const baileysPkg = require("@whiskeysockets/baileys");
const { patchAudioStickerProto } = require("../functions/whatsappAudioSticker");
try {
  patchAudioStickerProto(baileysPkg.proto);
} catch (e) {
  console.warn("[WHATSAPP] Falha ao aplicar patch proto de áudio sticker:", e.message || e);
}
const groupSettings = require("../functions/groupSettings");
const welcomeHelper = require("../functions/welcomeHelper");
const autoAccept = require("../functions/autoAccept");
const authFlow = require("../functions/authFlow");
const { detectBufferFormat, convertGifToMp4 } = require("../functions/gifAdapter");
const { fetchBuffer } = require("../functions/api");
const whatsappConnection = require("../functions/whatsappConnection");

const makeWASocket = baileysPkg.default || baileysPkg.makeWASocket;
const areJidsSameUser = baileysPkg.areJidsSameUser;
const useMultiFileAuthState = baileysPkg.useMultiFileAuthState || baileysPkg.useSingleFileAuthState;
const DisconnectReason = baileysPkg.DisconnectReason || baileysPkg.DisconnectReasons;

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

const authFolder = path.join(__dirname, "..", "settings", "whatsapp-auth");
const syncedGroups = new Set();
const GROUP_METADATA_TTL_MS = 5 * 60 * 1000;
const groupMetadataCache = new Map();
const pendingGroupMetadataRequests = new Map();
const FALLBACK_WA_VERSION = [2, 3000, 1044006379];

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

async function sendWhatsAppMessage(chatId, payload, options) {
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

async function getWAVersionFromWPP() {
  try {
    const axios = require("axios");
    const response = await axios.get("https://wppconnect.io/pt-BR/whatsapp-versions/", {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "pt-BR,pt;q=0.9"
      },
      timeout: 10000
    });

    const match = String(response.data || "").match(/2\.3000\.(\d+)/);
    if (!match?.[1]) {
      console.warn("[VERSION] Não foi possível extrair a versão do WPPConnect.");
      return null;
    }

    const version = [2, 3000, Number(match[1])];
    console.log(`[VERSION] Versão WA Web obtida do WPPConnect: ${JSON.stringify(version)}`);
    return version;
  } catch (error) {
    console.warn(`[VERSION] Erro ao buscar versão do WPPConnect: ${error.message}`);
    return null;
  }
}

async function start(onMessage) {
  whatsappConnection.setConnectionState("connecting");
  console.log('🔄[WHATSAPP] Inicializando...');
  try {
    const requestedLogin = authFlow.consumeWhatsAppLoginRequest();
    const login = requestedLogin || global.__whatsappAuthMode || null;
    global.__whatsappAuthMode = null;
    const resolvedAuth = authFlow.ensureWhatsAppAuthFolder(authFolder);
    const effectiveAuthFolder = resolvedAuth.authFolder;
    const authStateInfo = authFlow.inspectWhatsAppAuthState(effectiveAuthFolder);

    console.log('[WHATSAPP] Carregando credenciais de authFolder:', effectiveAuthFolder);
    if (resolvedAuth.archivePath) {
      console.log(`[WHATSAPP] Arquivo de credenciais encontrado e preparado: ${resolvedAuth.archivePath}`);
    }

    if (authStateInfo.hasAnyData) {
      if (authStateInfo.likelyValid) {
        console.log('[WHATSAPP] Credenciais existentes foram detectadas na pasta de auth.');
      } else {
        console.warn(`[WHATSAPP] Credenciais encontradas, mas parecem inválidas ou incompletas (${authStateInfo.reason}).`);
      }
    } else {
      const isInitialBootstrap = global.__pendingAuthBootstrapPlatform === "whatsapp";
      if (!login && !isInitialBootstrap) {
        console.log('[WHATSAPP] Nenhuma sessão encontrada. Login aguardando !su whatsapp qr ou !su whatsapp codigo <número>.');
        whatsappConnection.setConnectionState("disconnected", "[WHATSAPP] Nenhuma sessão do WhatsApp está conectada.");
        return;
      }
      console.log('[WHATSAPP] Nenhuma credencial válida foi encontrada; aguardando o método de login selecionado.');
    }

    // Limpeza de socket e watchdog anteriores para evitar instâncias duplicadas/zumbis
    if (global.__whatsappWatchdogInterval) {
      clearInterval(global.__whatsappWatchdogInterval);
      global.__whatsappWatchdogInterval = null;
    }
    if (global.whatsappSock) {
      try {
        global.whatsappSock.ev.removeAllListeners();
        if (global.whatsappSock.ws) {
          global.whatsappSock.ws.close();
        }
      } catch (_) { }
    }

    const { state, saveCreds } = await useMultiFileAuthState(effectiveAuthFolder);
    console.log('[WHATSAPP] Credenciais carregadas.');

    const version = await getWAVersionFromWPP() || FALLBACK_WA_VERSION;
    console.log(`[WHATSAPP] Definindo versão do WhatsApp Web ${JSON.stringify(version)}...`);

    const nullLogger = {
      level: "silent",
      child: () => nullLogger,
      trace: () => { },
      debug: () => { },
      info: () => { },
      warn: () => { },
      error: () => { }
    };

    const sock = makeWASocket({
      auth: state,
      version,
      browser: ['Ubuntu', 'Chrome', '20.0.04'],
      printQRInTerminal: false,
      logger: nullLogger,
      syncFullHistory: false,
      shouldSyncHistoryMessage: () => false,
      markOnlineOnConnect: false,
      keepAliveIntervalMs: 25000,
      connectTimeoutMs: 60000,
      defaultQueryTimeoutMs: 60000,
      cachedGroupMetadata: async (jid) => getCachedGroupMetadata(jid),
      msgRetryCounterCache
    });

    let pairingRequested = false;
    if (login?.mode === "pairing" && login.number && typeof sock.requestPairingCode === "function") {
      setTimeout(async () => {
        try {
          const code = await sock.requestPairingCode(login.number);
          pairingRequested = true;
          console.log(`[WHATSAPP] Código de pareamento: ${code}`);
          if (login.target) {
            const adapter = getLoginTargetAdapter(login.target);
            if (adapter?.sendText) {
              await adapter.sendText(login.target.chatId, login.target.threadId, `🔐 Código de pareamento do WhatsApp: ${code}`);
            }
          }
        } catch (error) {
          console.error("[WHATSAPP] Falha ao solicitar código de pareamento:", error);
        }
      }, 3000);
    }

    global.whatsappSock = sock;

    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("groups.update", async (updates) => {
      for (const update of updates) {
        if (update.id) {
          syncedGroups.delete(update.id);
          groupMetadataCache.delete(update.id);
          try {
            const metadata = await sock.groupMetadata(update.id);
            groupMetadataCache.set(update.id, {
              data: metadata,
              expiresAt: Date.now() + GROUP_METADATA_TTL_MS
            });
            const communityId = metadata.linkedParent || null;
            groupSettings.syncWhatsAppHierarchy(
              String(update.id),
              communityId ? String(communityId) : null,
              metadata?.subject || null,
              metadata?.subject || null
            );
          } catch (err) {
            console.error("[WHATSAPP_SYNC] Erro ao sincronizar grupo em groups.update:", err);
          }
        }
      }
    });

    sock.ev.on("group-participants.update", async (update) => {
      try {
        if (update.id) {
          groupMetadataCache.delete(update.id);
        }
        if (update.action === "add") {
          await welcomeHelper.handleWhatsAppMemberJoin(sock, update);
        } else if (update.action === "remove" || update.action === "leave") {
          await welcomeHelper.handleWhatsAppMemberLeave(sock, update);
        }
      } catch (err) {
        console.error("[WHATSAPP] Erro ao processar group-participants.update:", err);
      }
    });

    sock.ev.on("group.join-request", async (request) => {
      try {
        await autoAccept.approveWhatsApp(sock, request);
      } catch (err) {
        console.error("[WHATSAPP] Erro ao processar solicitação de entrada:", err);
      }
    });

    sock.ev.on("connection.update", async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        const authStateInfo = authFlow.inspectWhatsAppAuthState(effectiveAuthFolder);
        if (authStateInfo.hasAnyData && !authStateInfo.likelyValid) {
          console.warn(`[WHATSAPP] QR gerado mesmo com credenciais existentes na pasta de auth (${authStateInfo.reason}). Isso normalmente indica uma sessão inválida ou expirada.`);
        } else if (authStateInfo.hasAnyData) {
          console.warn(`[WHATSAPP] QR gerado mesmo com credenciais existentes na pasta de auth. A sessão pode estar inválida ou ter sido descartada.`);
        } else {
          console.log("[WHATSAPP] QR code gerado.");
        }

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
      }

      if (connection === "close") {
        if (global.__whatsappWatchdogInterval) {
          clearInterval(global.__whatsappWatchdogInterval);
          global.__whatsappWatchdogInterval = null;
        }
        const status = lastDisconnect?.error?.output?.statusCode;
        if (status === DisconnectReason.loggedOut) {
          whatsappConnection.setConnectionState("disconnected", "[WHATSAPP] Sessão desconectada; é necessário autenticar novamente.");
          console.log("[WHATSAPP] Sessão desconectada. Limpando credenciais antigas...");
          authFlow.cleanupWhatsAppAuthFolder(effectiveAuthFolder, { all: true });
        } else {
          whatsappConnection.setConnectionState("reconnecting");
          console.log("[WHATSAPP] Conexão fechada, reconectando...");
          start(onMessage).catch(console.error);
        }
      }

      if (connection === "open") {
        whatsappConnection.setConnectionState("open");
        const botId = String(sock.user?.id || "").split("@")[0].split(":")[0];
        console.log(`🟩[WHATSAPP] Conectado como ${botId || "número não confirmado"}`);
        if (global.__pendingAuthBootstrapPlatform === "whatsapp") {
          global.__pendingAuthBootstrapPlatform = null;
          setTimeout(() => process.exit(0), 1000);
        }

        // Inicia watchdog para monitorar socket vivo
        if (global.__whatsappWatchdogInterval) {
          clearInterval(global.__whatsappWatchdogInterval);
        }
        global.__whatsappWatchdogInterval = setInterval(() => {
          try {
            if (!global.whatsappSock) return;
            const ws = global.whatsappSock.ws;
            if (ws && ws.readyState !== 1 /* OPEN */) {
              console.warn(`[WHATSAPP_WATCHDOG] WebSocket não está aberto (estado: ${ws.readyState}). Reconectando...`);
              clearInterval(global.__whatsappWatchdogInterval);
              global.__whatsappWatchdogInterval = null;
              whatsappConnection.setConnectionState("reconnecting");
              start(onMessage).catch(console.error);
            }
          } catch (watchdogErr) {
            console.error("[WHATSAPP_WATCHDOG] Erro:", watchdogErr);
          }
        }, 45000);
      }
    });

    sock.ev.on("messages.upsert", async (m) => {
      // Processa apenas mensagens ao vivo (descarta sincronizações pesadas de histórico/append)
      if (m.type !== "notify") return;

      if (!Array.isArray(m.messages) || !m.messages.length) return;

      for (const msg of m.messages) {
        if (!msg || !msg.key || !msg.message || msg.key.fromMe) continue;
        if (msg.key?.remoteJid?.endsWith("@broadcast")) continue;

        // Despacha assincronamente para manter o event loop do Baileys 100% fluido
        setImmediate(() => {
          processIncomingMessage(sock, msg, onMessage).catch((err) => {
            console.error("[WHATSAPP] Erro ao processar mensagem recebida:", err);
          });
        });
      }
    });
  } catch (err) {
    whatsappConnection.setConnectionState("disconnected", "[WHATSAPP] Falha ao iniciar a conexão.");
    console.error('[WHATSAPP] Erro ao inicializar o adapter:', err);
  }
}

async function processIncomingMessage(sock, msg, onMessage) {
  let text = "";
  const messageContent = msg.message;

        if (messageContent.conversation) {
          text = messageContent.conversation;
        } else if (messageContent.extendedTextMessage?.text) {
          text = messageContent.extendedTextMessage.text;
        } else if (messageContent.imageMessage?.caption) {
          text = messageContent.imageMessage.caption;
        } else if (messageContent.videoMessage?.caption) {
          text = messageContent.videoMessage.caption;
        }

        const hasMediaMessage = !!(
          messageContent.imageMessage ||
          messageContent.videoMessage ||
          messageContent.audioMessage ||
          messageContent.documentMessage ||
          messageContent.stickerMessage ||
          messageContent.audioStickerMessage
        );

        if (!text && !hasMediaMessage) {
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

        if (chatType === "private") {
          isAdmin = true;
          canManageMessages = true;
        } else {
          try {
            const metadata = await getGroupMetadataWithTimeout(sock, chatId);
            groupName = metadata?.subject || null;
            const participant = metadata.participants.find(p => p.id === userId);
            if (participant) {
              isAdmin = !!participant.admin;
              canManageMessages = isAdmin;
            }

            if (!syncedGroups.has(chatId)) {
              const communityId = metadata.linkedParent || null;
              groupSettings.syncWhatsAppHierarchy(
                String(chatId),
                communityId ? String(communityId) : null,
                metadata?.subject || null,
                metadata?.subject || null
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

        function isViewOnceMessage(raw) {
          if (!raw || typeof raw !== "object") return false;
          return Boolean(
            raw.viewOnceMessage ||
            raw.viewOnceMessageV2 ||
            raw.viewOnceMessageV2Extension ||
            raw.imageMessage?.viewOnce ||
            raw.videoMessage?.viewOnce ||
            raw.audioMessage?.viewOnce
          );
        }

        function unwrapMessage(rawMsg) {
          if (!rawMsg || typeof rawMsg !== "object") return {};
          let current = rawMsg;
          let iterations = 0;
          while (
            iterations < 10 &&
            (current.viewOnceMessage?.message ||
              current.viewOnceMessageV2?.message ||
              current.viewOnceMessageV2Extension?.message ||
              current.ephemeralMessage?.message ||
              current.documentWithCaptionMessage?.message ||
              current.editedMessage?.message?.protocolMessage?.editedMessage ||
              current.templateMessage?.hydratedTemplate ||
              current.templateMessage?.hydratedFourRowTemplate ||
              current.interactiveMessage?.header ||
              current.audioStickerMessage?.message)
          ) {
            current = current.viewOnceMessage?.message ||
              current.viewOnceMessageV2?.message ||
              current.viewOnceMessageV2Extension?.message ||
              current.ephemeralMessage?.message ||
              current.documentWithCaptionMessage?.message ||
              current.editedMessage?.message?.protocolMessage?.editedMessage ||
              current.templateMessage?.hydratedTemplate ||
              current.templateMessage?.hydratedFourRowTemplate ||
              current.interactiveMessage?.header ||
              current.audioStickerMessage?.message;
            iterations++;
          }
          return current;
        }

        const unwrappedDirect = unwrapMessage(msg.message);
        const isDirectViewOnce = isViewOnceMessage(msg.message);

        if (unwrappedDirect.conversation) {
          text = unwrappedDirect.conversation;
        } else if (unwrappedDirect.extendedTextMessage?.text) {
          text = unwrappedDirect.extendedTextMessage.text;
        } else if (unwrappedDirect.imageMessage?.caption) {
          text = unwrappedDirect.imageMessage.caption;
        } else if (unwrappedDirect.videoMessage?.caption) {
          text = unwrappedDirect.videoMessage.caption;
        }

        let quoted = null;
        const contextInfo = unwrappedDirect.extendedTextMessage?.contextInfo ||
          unwrappedDirect.imageMessage?.contextInfo ||
          unwrappedDirect.videoMessage?.contextInfo ||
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

          const rawQMsg = contextInfo.quotedMessage || {};
          const isQuotedViewOnce = isViewOnceMessage(rawQMsg);
          const qMsg = unwrapMessage(rawQMsg);

          const qImage = qMsg.imageMessage;
          const qVideo = qMsg.videoMessage;
          const qAudio = qMsg.audioMessage;
          const qDocument = qMsg.documentMessage;
          const qSticker = qMsg.stickerMessage;

          let qMediaKey = null;
          let qMediaType = null;
          let qMimeType = null;

          if (qImage) { qMediaKey = qImage; qMediaType = "image"; qMimeType = qImage.mimetype; }
          else if (qVideo) { qMediaKey = qVideo; qMediaType = "video"; qMimeType = qVideo.mimetype; }
          else if (qAudio) { qMediaKey = qAudio; qMediaType = "audio"; qMimeType = qAudio.mimetype; }
          else if (qDocument) {
            const docMime = String(qDocument.mimetype || "").toLowerCase();
            const isAudioDocument = docMime.startsWith("audio/") || /(mp3|mpeg|ogg|opus|wav|m4a|aac|amr|mid|flac)/i.test(docMime);
            const isImageDocument = docMime.startsWith("image/") || /(jpeg|jpg|png|webp)/i.test(docMime);
            const isVideoDocument = docMime.startsWith("video/") || /(mp4|mkv|mov|avi)/i.test(docMime);
            qMediaKey = qDocument;
            qMediaType = isAudioDocument ? "audio" : (isImageDocument ? "image" : (isVideoDocument ? "video" : "document"));
            qMimeType = qDocument.mimetype;
          }
          else if (qSticker) { qMediaKey = qSticker; qMediaType = "sticker"; qMimeType = qSticker.mimetype || "image/webp"; }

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
                const dlType = qDocument && qMediaKey === qDocument ? "document" : qMediaType;
                _qCachedBuffer = await getFileBuffer(qMediaKey, dlType);
                return _qCachedBuffer;
              }
            };
          }

          quoted = {
            messageId: String(contextInfo.stanzaId),
            userId: quotedParticipant || userId,
            username: null,
            fromMe: isQuotedFromMe,
            raw: qMsg,
            media: qMedia,
            isViewOnce: isQuotedViewOnce,
            text: qMsg.conversation ||
              qMsg.extendedTextMessage?.text ||
              qMsg.imageMessage?.caption ||
              qMsg.videoMessage?.caption ||
              ""
          };
        }

        const mentionedJids = Array.isArray(contextInfo?.mentionedJid) ? contextInfo.mentionedJid : [];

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
          messageId: String(msg.key.id),
          createdAt,
          apiPing: null,
          chatType,
          isPrivate: chatType === "private",
          botId: botJid,
          botLid: botLid ? `${botLid}@lid` : null,
          botUsername: null,
          mentionedJids,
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
            const videoMsg = unwrappedDirect.videoMessage;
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

            let _cachedBuffer = null;
            return {
              type: mediaType,
              mimeType,
              isViewOnce: isDirectViewOnce || Boolean(mediaKey.viewOnce),
              raw: mediaKey,
              getBuffer: async () => {
                if (_cachedBuffer) return _cachedBuffer;
                const { getFileBuffer } = require("../functions/api");
                const dlType = documentMsg && mediaKey === documentMsg ? "document" : mediaType;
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

            // CORREÇÃO: Forçando o tipo de mídia para formato de música e desativando o modo PTT (Push-to-Talk / Gravador de Voz)
            const messagePayload = {
              caption,
              mimetype: "audio/mp4",
              ptt: false,
              fileName: data.filename || "audio.mp3"
            };
            if (Array.isArray(data.mentions) && data.mentions.length) {
              messagePayload.mentions = data.mentions;
            }

            if (Buffer.isBuffer(audio)) {
              messagePayload.audio = audio;
            } else if (typeof audio === "string" && /^https?:\/\//i.test(audio)) {
              messagePayload.audio = { url: audio };
            } else if (typeof audio === "string") {
              const resolvedPath = path.isAbsolute(audio)
                ? audio
                : path.join(process.cwd(), audio);

              if (!fs.existsSync(resolvedPath)) {
                throw new Error(
                  `[WHATSAPP] Arquivo não encontrado: ${resolvedPath}`
                );
              }

              messagePayload.audio = fs.readFileSync(resolvedPath);
            } else {
              throw new Error("[WHATSAPP] Formato de áudio inválido.");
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
            const prepareWAMessageMedia = baileysPkg.prepareWAMessageMedia;
            if (typeof prepareWAMessageMedia !== "function") {
              throw new Error("[WHATSAPP] prepareWAMessageMedia não está disponível nesta versão do Baileys.");
            }
            await whatsappConnection.sendWhenConnected(async (activeSock) => {
              if (typeof activeSock.waUploadToServer !== "function" || typeof activeSock.relayMessage !== "function") {
                throw new Error("[WHATSAPP] A conexão Baileys atual não permite enviar figurinhas com áudio.");
              }

              const [stickerMedia, audioMedia] = await Promise.all([
                prepareWAMessageMedia({ sticker: data.sticker }, { upload: activeSock.waUploadToServer }),
                prepareWAMessageMedia({
                  audio: data.audio,
                  mimetype: "audio/ogg; codecs=opus",
                  ptt: true
                }, { upload: activeSock.waUploadToServer })
              ]);
              const stickerMessage = stickerMedia.stickerMessage;
              const audioMessage = audioMedia.audioMessage;
              if (!stickerMessage || !audioMessage) {
                throw new Error("[WHATSAPP] O Baileys não preparou o sticker ou o áudio.");
              }

              stickerMessage.width = data.width;
              stickerMessage.height = data.height;
              stickerMessage.isAnimated = data.isAnimated === true;
              stickerMessage.isLottie = false;
              stickerMessage.contextInfo = {
                stanzaId: msg.key.id,
                ...(msg.key.participant ? { participant: msg.key.participant } : {}),
                quotedMessage: msg.message
              };
              audioMessage.mimetype = "audio/ogg; codecs=opus";
              audioMessage.ptt = true;
              audioMessage.seconds = data.durationSeconds;
              audioMessage.waveform = data.waveform;

              const { createAudioStickerMessage, relayAudioSticker } = require("../functions/whatsappAudioSticker");
              const payload = createAudioStickerMessage(
                baileysPkg.proto,
                { sticker: data.sticker, audio: data.audio, stickerMessage, audioMessage },
                crypto.randomBytes(32)
              );
              await relayAudioSticker(activeSock, chatId, payload);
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
  if (Array.isArray(mentions) && mentions.length) {
    payload.mentions = mentions;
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
  if (Array.isArray(sendOptions?.mentions) && sendOptions.mentions.length) {
    payload.mentions = sendOptions.mentions;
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
  const payload = {
    caption: caption || "Áudio recebido",
    mimetype: "audio/mpeg",
    ptt: false
  };

  const isRemoteUrl =
    typeof audio === "string" &&
    /^https?:\/\//i.test(audio);

  if (isRemoteUrl) {

    payload.audio = {

      url: audio

    };

  } else if (typeof audio === "string") {

    const resolvedPath = path.isAbsolute(audio)
      ? audio
      : path.join(process.cwd(), audio);

    if (!fs.existsSync(resolvedPath)) {
      throw new Error(
        `[WHATSAPP] Arquivo não encontrado: ${resolvedPath}`
      );
    }

    payload.audio = fs.readFileSync(resolvedPath);

  } else {

    payload.audio = audio;

  }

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
  if (metadata.isCommunity || metadata.isCommunityAnnounce) {
    throw new Error("[WHATSAPP] O controle de abertura não está disponível em comunidades.");
  }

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
  if (metadata.isCommunity || metadata.isCommunityAnnounce) {
    throw new Error("[WHATSAPP] O controle de abertura não está disponível em comunidades.");
  }
  return !metadata.announce;
}

async function checkChatControlSupport(chatId) {
  const sock = global.whatsappSock;
  if (!sock || !String(chatId).endsWith("@g.us")) return false;
  const metadata = await sock.groupMetadata(chatId);
  return !metadata.isCommunity && !metadata.isCommunityAnnounce;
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