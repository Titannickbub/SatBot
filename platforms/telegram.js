const fs = require("fs");
const path = require("path");

require("dotenv").config({
    path: path.join(__dirname, "..", "settings", ".env")
});

const { Telegraf, Input } = require("telegraf");
const groupSettings = require("../functions/groupSettings");
const welcomeHelper = require("../functions/welcomeHelper");
const autoAccept = require("../functions/autoAccept");
const authFlow = require("../functions/authFlow");
const { detectBufferFormat } = require("../functions/gifAdapter");

let bot = null;

function isInvalidTelegramToken(error) {
    return Number(error?.response?.error_code || error?.code) === 401;
}

function waitForTelegramReconnect(attempt) {
    const delay = Math.min(5000 * (2 ** (attempt - 1)), 60000);
    console.warn(`⚠️[TELEGRAM] Nova tentativa de conexão em ${Math.ceil(delay / 1000)}s.`);
    return new Promise(resolve => setTimeout(resolve, delay));
}

async function runTelegramConnection(botInstance) {
    let reconnectAttempts = 0;

    while (true) {
        const attemptStartedAt = Date.now();
        try {
            const me = await botInstance.telegram.getMe();
            if (me && (me.first_name || me.username)) {
                console.log(
                    `🟩[TELEGRAM] Conectado como ${me.first_name || "bot"}${me.username ? ` (@${me.username})` : ""}`
                );
            }

            if (global.__pendingAuthBootstrapPlatform === "telegram") {
                global.__pendingAuthBootstrapPlatform = null;
                setTimeout(() => process.exit(0), 1000);
            }

            await botInstance.launch({ dropPendingUpdates: true });
            console.warn("⚠️[TELEGRAM] O polling foi encerrado inesperadamente.");
        } catch (error) {
            if (isInvalidTelegramToken(error)) {
                console.error("❌[TELEGRAM] Token inválido. Reconexão automática suspensa:", error.message || error);
                return;
            }
            console.error("❌[TELEGRAM] Conexão interrompida:", error.message || error);
        }

        if (Date.now() - attemptStartedAt >= 60000) {
            reconnectAttempts = 0;
        }
        reconnectAttempts += 1;
        await waitForTelegramReconnect(reconnectAttempts);
    }
}

function isTelegramGifImage(image) {
    if (Buffer.isBuffer(image)) return Boolean(detectBufferFormat(image).isRealGif);
    if (typeof image !== "string") return false;
    if (/\.gif(?:$|[?#])/i.test(image)) return true;
    if (/^https?:\/\//i.test(image)) return false;

    const resolvedPath = path.isAbsolute(image) ? image : path.resolve(process.cwd(), image);
    return fs.existsSync(resolvedPath) &&
        Boolean(detectBufferFormat(fs.readFileSync(resolvedPath)).isRealGif);
}

const TELEGRAM_SEND_PERMISSIONS = [
    "can_send_messages",
    "can_send_audios",
    "can_send_documents",
    "can_send_photos",
    "can_send_videos",
    "can_send_video_notes",
    "can_send_voice_notes",
    "can_send_polls",
    "can_send_other_messages",
    "can_add_web_page_previews"
];

async function start(onMessage, onComponentInteraction) {
    require("dotenv").config({ path: path.join(__dirname, "..", "settings", ".env"), override: true });

    const token = authFlow.getEnvValue("TELEGRAM_TOKEN");

    if (!token) {
        console.log(
            "🔑[TELEGRAM] Token não configurado."
        );
        return;
    }

    bot = new Telegraf(token);
    global.telegramBot = bot;

    bot.on("chat_join_request", async (ctx) => {
        try {
            await autoAccept.approveTelegram(ctx);
        } catch (err) {
            console.error("❌[TELEGRAM] Erro ao processar solicitação de entrada:", err);
        }
    });

    bot.on("new_chat_members", async (ctx) => {
        try {
            await welcomeHelper.handleTelegramMemberJoin(ctx);
        } catch (err) {
            console.error("❌[TELEGRAM] Erro ao processar new_chat_members para welcome:", err);
        }
    });

    bot.on("left_chat_member", async (ctx) => {
        try {
            await welcomeHelper.handleTelegramMemberLeave(ctx);
        } catch (err) {
            console.error("❌[TELEGRAM] Erro ao processar left_chat_member para goodbye:", err);
        }
        try {
            await autoAccept.retryTelegramPending(ctx);
        } catch (err) {
            console.error("❌[TELEGRAM] Erro ao retomar solicitações de entrada pendentes:", err);
        }
    });

    bot.on("callback_query", async (ctx) => {
        try {
            const handled = typeof onComponentInteraction === "function"
                ? await onComponentInteraction(ctx)
                : false;
            if (!handled) {
                await ctx.answerCbQuery("Esta ação não está mais disponível.", { show_alert: true });
            }
        } catch (error) {
            console.error("❌[TELEGRAM] Erro ao encaminhar interação de componente:", error);
            await ctx.answerCbQuery("Não foi possível processar essa interação agora.", { show_alert: true }).catch(() => {});
        }
    });

    bot.on("message_reaction", async (ctx) => {
        try {
            const update = ctx.update?.message_reaction || ctx.messageReaction;
            if (!update) return;

            const actor = update.user || update.actor_chat || null;
            const userId = String(actor?.id || actor?.chat_id || update.chat?.id || "desconhecido");
            const username = actor?.username || actor?.title || null;
            const displayName = username ||
                [actor?.first_name, actor?.last_name].filter(Boolean).join(" ") ||
                null;
            const added = Array.isArray(update.new_reaction)
                ? update.new_reaction.filter(reaction => !update.old_reaction?.some(old => old.type === reaction.type && (old.emoji === reaction.emoji || old.custom_emoji_id === reaction.custom_emoji_id)))
                : [];
            const removed = Array.isArray(update.old_reaction)
                ? update.old_reaction.filter(reaction => !update.new_reaction?.some(next => next.type === reaction.type && (next.emoji === reaction.emoji || next.custom_emoji_id === reaction.custom_emoji_id)))
                : [];
            const current = added[0] || removed[0] || null;
            const emoji = current?.emoji ||
                (current?.custom_emoji_id ? `[custom:${current.custom_emoji_id}]` : "");

            await onMessage({
                platform: "telegram",
                chatId: String(update.chat?.id || ""),
                threadId: update.chat?.id ? String(update.chat.id) : null,
                target: {
                    chatId: String(update.chat?.id || ""),
                    threadId: null
                },
                userId,
                username,
                displayName,
                text: "",
                raw: ctx,
                reaction: {
                    emoji,
                    added: added.length > 0,
                    removed: removed.length > 0
                },
                messageId: String(update.message_id || ""),
                createdAt: Date.now(),
                apiPing: null,
                chatType: update.chat?.type || "private",
                isPrivate: update.chat?.type === "private",
                botId: String(ctx.botInfo?.id || ""),
                botUsername: ctx.botInfo?.username || null,
                mentionedJids: [],
                sender: {
                    isAdmin: false,
                    canManageMessages: false
                },
                quoted: null,
                media: null
            });
        } catch (error) {
            console.error("❌[TELEGRAM] Erro ao encaminhar reação:", error);
        }
    });

    bot.on("message", async (ctx) => {
        // Sincroniza configurações do chat/grupo/tópico se aplicável
        if (ctx.chat && ctx.chat.type !== "private") {
            const chatId = String(ctx.chat.id);
            if (ctx.chat.type === "channel") {
                groupSettings.loadSettings("telegram", chatId, "channel");
            } else {
                const isForum = !!ctx.chat.is_forum;
                const topicId = ctx.message && ctx.message.message_thread_id ? String(ctx.message.message_thread_id) : null;
                let topicName = null;
                if (ctx.message && ctx.message.forum_topic_created) {
                    topicName = ctx.message.forum_topic_created.name;
                } else if (ctx.message && ctx.message.forum_topic_edited) {
                    topicName = ctx.message.forum_topic_edited.name;
                }
                groupSettings.syncTelegramHierarchy(chatId, topicId, topicName, isForum, ctx.chat?.title || null);
            }
        }

        let isAdmin = false;
        let canManageMessages = false;

        if (ctx.chat.type === "private") {
            isAdmin = true;
            canManageMessages = true;
        } else {
            try {
                const member = await ctx.getChatMember(ctx.from.id);
                isAdmin = ["administrator", "creator"].includes(member.status);
                canManageMessages = member.status === "creator" || (member.status === "administrator" && member.can_delete_messages);
            } catch (err) {
                console.error("❌[TELEGRAM] Falha ao buscar permissões do membro:", err);
            }
        }

        let quoted = null;
        if (ctx.message.reply_to_message) {
            const replyTo = ctx.message.reply_to_message;

            let quotedMedia = null;
            let qFileId = null;
            let qMimeType = null;
            let qFileName = null;
            let qType = null;

            if (replyTo.photo) {
                const photo = replyTo.photo[replyTo.photo.length - 1];
                qFileId = photo.file_id;
                qMimeType = "image/jpeg";
                qType = "image";
            } else if (replyTo.sticker) {
                qFileId = replyTo.sticker.file_id;
                qMimeType = "image/webp";
                qType = "sticker";
            } else if (replyTo.video) {
                qFileId = replyTo.video.file_id;
                qMimeType = replyTo.video.mime_type || "video/mp4";
                qFileName = replyTo.video.file_name;
                qType = "video";
            } else if (replyTo.animation) {
                qFileId = replyTo.animation.file_id;
                qMimeType = replyTo.animation.mime_type || "video/mp4";
                qFileName = replyTo.animation.file_name;
                qType = "video";
            } else if (replyTo.audio) {
                qFileId = replyTo.audio.file_id;
                qMimeType = replyTo.audio.mime_type || "audio/mpeg";
                qFileName = replyTo.audio.file_name;
                qType = "audio";
            } else if (replyTo.voice) {
                qFileId = replyTo.voice.file_id;
                qMimeType = replyTo.voice.mime_type || "audio/ogg";
                qType = "audio";
            } else if (replyTo.document) {
                qFileId = replyTo.document.file_id;
                qMimeType = replyTo.document.mime_type || "application/octet-stream";
                qFileName = replyTo.document.file_name;
                qType = "document";
            }

            if (qFileId) {
                quotedMedia = {
                    fileId: qFileId,
                    mimeType: qMimeType,
                    fileName: qFileName,
                    type: qType,
                    getBuffer: async () => {
                        const { fetchBuffer } = require("../functions/api");
                        const fileLink = await bot.telegram.getFileLink(qFileId);
                        return await fetchBuffer(fileLink.href);
                    }
                };
            }

            quoted = {
                messageId: String(replyTo.message_id),
                userId: replyTo.from ? String(replyTo.from.id) : null,
                username: replyTo.from?.username || null,
                displayName: replyTo.from
                    ? ((replyTo.from.first_name || "") + (replyTo.from.last_name ? ` ${replyTo.from.last_name}` : "")).trim() || replyTo.from.username || null
                    : null,
                createdAt: replyTo.date ? replyTo.date * 1000 : null,
                fromMe: replyTo.from ? String(replyTo.from.id) === String(ctx.botInfo.id) : false,
                isBot: replyTo.from ? !!replyTo.from.is_bot : false,
                text: replyTo.text || replyTo.caption || "",
                raw: replyTo,
                media: quotedMedia
            };
        }

        const rawText = ctx.message.text || ctx.message.caption || "";
        const mentionedJids = [];
        if (Array.isArray(ctx.message.entities)) {
            for (const ent of ctx.message.entities) {
                if (ent.type === "text_mention" && ent.user) {
                    mentionedJids.push(String(ent.user.id));
                } else if (ent.type === "mention") {
                    const mentionText = rawText.substring(ent.offset, ent.offset + ent.length);
                    if (mentionText) mentionedJids.push(mentionText);
                }
            }
        }

        const message = {

            platform: "telegram",

            chatId: String(ctx.chat.id),

            threadId:
                ctx.message.message_thread_id
                    ? String(
                        ctx.message.message_thread_id
                    )
                    : null,

            target: {

                chatId:
                    String(ctx.chat.id),

                threadId:
                    ctx.message.message_thread_id
                        ? String(
                            ctx.message.message_thread_id
                        )
                        : null

            },

            userId: String(ctx.from.id),

            username:
                ctx.from.username || null,

            displayName:
                ((ctx.from.first_name || "") + (ctx.from.last_name ? ` ${ctx.from.last_name}` : "")).trim() || ctx.from.username || null,

            text: (() => {
                if (rawText) {
                    const trimmedText = rawText.trim();
                    const firstWord = trimmedText.split(/\s+/)[0].toLowerCase();
                    const botUsername = ctx.botInfo?.username ? ctx.botInfo.username.toLowerCase() : null;
                    if (firstWord === "/start" || (botUsername && firstWord === `/start@${botUsername}`)) {
                        const config = require("../functions/config").getConfig();
                        const prefix = config.prefix || "!";
                        const rest = trimmedText.substring(firstWord.length).trim();
                        return `${prefix}start${rest ? " " + rest : ""}`;
                    }
                }
                return rawText;
            })(),

            raw: ctx,

            // NOVOS CAMPOS

            messageId:
                String(ctx.message.message_id),

            createdAt:
                ctx.message.date * 1000,

            apiPing: null,

            chatType:
                ctx.chat.type,

            isPrivate:
                ctx.chat.type === "private",

            botId:
                String(ctx.botInfo.id),

            botUsername:
                ctx.botInfo.username,

            mentionedJids,

            sender: {
                isAdmin,
                canManageMessages
            },

            quoted,

            delete: async function (messageId) {
                try {
                    await ctx.deleteMessage(Number(messageId));
                    return true;
                } catch (err) {
                    console.error("❌[TELEGRAM] Falha ao deletar mensagem:", err);
                    throw err;
                }
            },

            media: (() => {
                let fileId = null;
                let mimeType = null;
                let fileName = null;
                let type = null;

                if (ctx.message.photo) {
                    const photo = ctx.message.photo[ctx.message.photo.length - 1];
                    fileId = photo.file_id;
                    mimeType = "image/jpeg";
                    type = "image";
                } else if (ctx.message.sticker) {
                    fileId = ctx.message.sticker.file_id;
                    mimeType = ctx.message.sticker.is_video ? "video/webm" : "image/webp";
                    type = "sticker";
                } else if (ctx.message.video) {
                    fileId = ctx.message.video.file_id;
                    mimeType = ctx.message.video.mime_type;
                    fileName = ctx.message.video.file_name;
                    type = "video";
                } else if (ctx.message.animation) {
                    fileId = ctx.message.animation.file_id;
                    mimeType = ctx.message.animation.mime_type || "video/mp4";
                    fileName = ctx.message.animation.file_name;
                    type = "video";
                } else if (ctx.message.audio) {
                    fileId = ctx.message.audio.file_id;
                    mimeType = ctx.message.audio.mime_type;
                    fileName = ctx.message.audio.file_name;
                    type = "audio";
                } else if (ctx.message.voice) {
                    fileId = ctx.message.voice.file_id;
                    mimeType = ctx.message.voice.mime_type;
                    type = "audio";
                } else if (ctx.message.document) {
                    fileId = ctx.message.document.file_id;
                    mimeType = ctx.message.document.mime_type;
                    fileName = ctx.message.document.file_name;
                    type = "document";
                }

                if (!fileId) return null;

                return {
                    fileId,
                    mimeType,
                    fileName,
                    type,
                    raw: ctx.message.sticker || null,
                    getBuffer: async () => {
                        const { fetchBuffer } = require("../functions/api");
                        const fileLink = await bot.telegram.getFileLink(fileId);
                        return await fetchBuffer(fileLink.href);
                    }
                };
            })(),

            reply: async function (data) {

                const options = {
                    reply_parameters: {
                        message_id: ctx.message.message_id
                    }
                };

                if (this.target.threadId) {

                    options.message_thread_id =
                        Number(
                            this.target.threadId
                        );

                }

                if (data && typeof data === "object" && data.parse_mode) {
                    options.parse_mode = data.parse_mode;
                }
                if (data && typeof data === "object" && data.reply_markup) {
                    options.reply_markup = data.reply_markup;
                }

                if (typeof data === "object" && data !== null && (data.image || data.photo || data.file || data.url || data.media?.buffer || data.media?.url)) {
                    const image = data.image || data.photo || data.file || data.url || data.media?.buffer || data.media?.url;
                    return await this.replyImg({
                        image,
                        caption: data.caption || data.text || "",
                        ...(data.parse_mode ? { parse_mode: data.parse_mode } : {}),
                        ...(data.reply_markup ? { reply_markup: data.reply_markup } : {})
                    });
                }

                await ctx.reply(
                    (typeof data === "string" ? data : data?.text) || "",
                    options
                );

            },
            react: async function (emoji, add = true) {
                try {
                    // Dicionário de conversão para o Telegram não rejeitar a reação
                    const emojiMap = {
                        "🔎": "🤔", // Lupa vira o emoji pensando
                        "📥": "⚡", // Download vira o raio
                        "⏳": "⚡", // Ampulheta vira o raio
                        "⌛": "⚡", // Ampulheta vira o raio
                        "💼": "⚡", // Trabalho usa a reação de processamento
                        "🎣": "🤔", // Pesca usa a reação de busca
                        "⛏️": "⚡", // Mineração usa a reação de processamento
                        "🎁": "🎉", // Resgate usa a reação de comemoração
                        "🎰": "🤯", // Cassino usa a reação de surpresa
                        "✅": "👍", // Check vira joinha
                        "❌": "👎"  // X vira desjoinha
                    };

                    // Se o emoji enviado estiver no mapa, substitui. Se não, tenta usar o original.
                    const finalEmoji = emojiMap[emoji] || emoji;

                    await ctx.telegram.setMessageReaction(
                        ctx.chat.id,
                        ctx.message.message_id,
                        add ? [{ type: 'emoji', emoji: finalEmoji }] : []
                    );
                } catch (err) {
                    // Exibe apenas o aviso resumido no terminal sem interromper o fluxo principal
                    console.log(`❌[TELEGRAM_REACT_Bypass] Erro ao reagir: ${err.message}`);
                }
            },

            replyImg: async function (data) {
                const options = {
                    reply_parameters: {
                        message_id: ctx.message.message_id
                    }
                };

                if (this.target.threadId) {
                    options.message_thread_id = Number(this.target.threadId);
                }

                if (data.caption) {
                    options.caption = data.caption;
                } else if (data.text) {
                    options.caption = data.text;
                }
                if (data.parse_mode) {
                    options.parse_mode = data.parse_mode;
                }
                if (data.reply_markup) {
                    options.reply_markup = data.reply_markup;
                }

                const photo = data.url || data.photo || data.image || data.file;

                if (!photo) {
                    throw new Error(
                        "❌[TELEGRAM] replyImg precisa de `url`, `photo`, `image` ou `file`."
                    );
                }

                let input = photo;

                if (Buffer.isBuffer(photo)) {
                    input = { source: photo };
                } else if (typeof photo === "string" && !/^https?:\/\//i.test(photo)) {
                    const resolvedPath = path.resolve(process.cwd(), photo);
                    if (fs.existsSync(resolvedPath)) {
                        input = { source: fs.createReadStream(resolvedPath) };
                    }
                }

                const sendImage = isTelegramGifImage(photo)
                    ? ctx.replyWithAnimation.bind(ctx)
                    : ctx.replyWithPhoto.bind(ctx);
                await sendImage(input, options);
            },

            replyVideo: async function (data) {
                const options = {
                    reply_parameters: {
                        message_id: ctx.message.message_id
                    }
                };

                if (this.target.threadId) {
                    options.message_thread_id = Number(this.target.threadId);
                }

                if (data.caption) {
                    options.caption = data.caption;
                } else if (data.text) {
                    options.caption = data.text;
                }

                const video = data.url || data.video || data.file;

                if (!video) {
                    throw new Error(
                        "❌[TELEGRAM] replyVideo precisa de `url`, `video` ou `file`."
                    );
                }

                let input = video;

                if (Buffer.isBuffer(video)) {
                    input = { source: video };
                } else if (typeof video === "string" && !/^https?:\/\//i.test(video)) {
                    const resolvedPath = path.resolve(process.cwd(), video);
                    if (fs.existsSync(resolvedPath)) {
                        input = { source: fs.createReadStream(resolvedPath) };
                    }
                }

                await ctx.replyWithVideo(input, options);
            },

            replyAudio: async function (data) {
                const options = {
                    reply_parameters: {
                        message_id: ctx.message.message_id
                    }
                };

                if (this.target.threadId) {
                    options.message_thread_id = Number(this.target.threadId);
                }

                if (data.caption) {
                    options.caption = data.caption;
                } else if (data.text) {
                    options.caption = data.text;
                }

                const audio = data.url || data.audio || data.file;

                if (!audio) {
                    throw new Error(
                        "❌[TELEGRAM] replyAudio precisa de `url`, `audio` ou `file`."
                    );
                }

                let input = audio;

                if (Buffer.isBuffer(audio)) {
                    input = {
                        source: audio,
                        filename: data.filename || "audio.mp3"
                    };
                } else if (typeof audio === "string" && !/^https?:\/\//i.test(audio)) {
                    const resolvedPath = path.resolve(process.cwd(), audio);
                    if (fs.existsSync(resolvedPath)) {
                        input = { source: fs.createReadStream(resolvedPath) };
                    }
                }

                if (data.ptt === true) {
                    await ctx.replyWithVoice(input, options);
                } else {
                    await ctx.replyWithAudio(input, options);
                }
            },

            replyFile: async function (data) {
                const options = {
                    reply_parameters: {
                        message_id: ctx.message.message_id
                    }
                };

                if (this.target.threadId) {
                    options.message_thread_id = Number(this.target.threadId);
                }

                if (data.caption) {
                    options.caption = data.caption;
                } else if (data.text) {
                    options.caption = data.text;
                }

                const file = data.url || data.file || data.document;

                if (!file) {
                    throw new Error(
                        "❌[TELEGRAM] replyFile precisa de `url`, `file` ou `document`."
                    );
                }

                let input = file;

                if (Buffer.isBuffer(file)) {
                    input = { source: file, filename: data.filename || "file.bin" };
                } else if (typeof file === "string" && !/^https?:\/\//i.test(file)) {
                    const resolvedPath = path.resolve(process.cwd(), file);
                    if (fs.existsSync(resolvedPath)) {
                        input = { source: fs.createReadStream(resolvedPath) };
                    }
                }

                await ctx.replyWithDocument(input, options);
            },

            replySticker: async function (data) {
                const options = {
                    reply_parameters: {
                        message_id: ctx.message.message_id
                    }
                };

                if (this.target.threadId) {
                    options.message_thread_id = Number(this.target.threadId);
                }

                let input = null;

                if (typeof data === "string") {
                    input = data;
                } else if (Buffer.isBuffer(data)) {
                    input = { source: data };
                } else if (typeof data === "object" && data !== null) {
                    const raw = data.sticker || data.file || data.buffer || data.url || data.source;
                    if (typeof raw === "string") {
                        input = raw;
                    } else if (Buffer.isBuffer(raw)) {
                        const filename = data.format === "video" ? "sticker.webm" : "sticker.webp";
                        input = Input.fromBuffer(raw, filename);
                    }
                }

                if (!input) {
                    throw new Error(
                        "❌[TELEGRAM] replySticker precisa de um buffer WebP, string file_id/URL ou objeto `sticker`/`file`/`buffer`."
                    );
                }

                await ctx.replyWithSticker(input, options);
            }
        };
        // Não mantenha o ciclo do polling aberto enquanto downloads demorados
        // são processados. O Telegraf encerra handlers que passam de 90s.
        Promise.resolve(onMessage(message)).catch(err => {
            console.error("❌[TELEGRAM] Erro assíncrono ao processar mensagem:", err);
        });

    });
    runTelegramConnection(bot).catch(error => {
        console.error("❌[TELEGRAM] Falha inesperada no gerenciador de conexão:", error);
    });

}

// Helper function to convert Buffer to a readable stream for Telegram API
const { Readable } = require('stream');
function bufferToStream(buffer) {
    return Readable.from(buffer);
}

async function sendText(
    chatId,
    threadId,
    text,
    sendOptions = {}
) {

    if (!bot) {
        throw new Error(
            "⛔[TELEGRAM] Cliente não iniciado."
        );
    }

    const options = { ...sendOptions };

    if (threadId) {

        options.message_thread_id =
            Number(threadId);

    }

    const result = await bot.telegram.sendMessage(
        chatId,
        text,
        options
    );

    return String(result.message_id);

}

async function sendImg(
    chatId,
    threadId,
    image,
    caption,
    sendOptions = {}
) {

    const options = {
        ...(sendOptions && typeof sendOptions === "object" ? sendOptions : {})
    };

    if (threadId) {

        options.message_thread_id =
            Number(threadId);

    }

    if (caption) {

        options.caption =
            caption;

    }

    let input = image;

    const isRemoteUrl =
        typeof image === "string" &&
        /^https?:\/\//i.test(image);

    if (Buffer.isBuffer(image)) {
        // Buffer received from WhatsApp, convert to stream
        input = { source: bufferToStream(image) };
    } else if (!isRemoteUrl && typeof image === "string") {
        const resolvedPath = path.isAbsolute(image)
            ? image
            : path.join(process.cwd(), image);

        if (fs.existsSync(resolvedPath)) {
            input = {
                source: fs.createReadStream(resolvedPath)
            };
        }
    }

    const sendImage = isTelegramGifImage(image)
        ? bot.telegram.sendAnimation.bind(bot.telegram)
        : bot.telegram.sendPhoto.bind(bot.telegram);
    const result = await sendImage(chatId, input, options);

    return String(result.message_id);

}
async function sendVideo(
    chatId,
    threadId,
    video,
    caption
) {

    if (!bot) {
        throw new Error(
            "⛔[TELEGRAM] Cliente não iniciado."
        );
    }

    const options = {};

    if (threadId) {

        options.message_thread_id =
            Number(threadId);

    }

    if (caption) {

        options.caption =
            caption;

    }

    let input = video;

    const isRemoteUrl =
        typeof video === "string" &&
        /^https?:\/\//i.test(video);

    if (Buffer.isBuffer(video)) {
        input = { source: bufferToStream(video) };
    } else if (!isRemoteUrl && typeof video === "string") {
        const resolvedPath = path.isAbsolute(video)
            ? video
            : path.join(process.cwd(), video);

        if (fs.existsSync(resolvedPath)) {
            input = {
                source: fs.createReadStream(resolvedPath)
            };
        }
    }

    const result = await bot.telegram.sendVideo(
        chatId,
        input,
        options
    );

    return String(result.message_id);

}
async function sendAudio(
    chatId,
    threadId,
    audio,
    caption
) {
    if (!bot) {
        throw new Error(
            "⛔[TELEGRAM] Cliente não iniciado."
        );
    }

    const options = {};

    if (threadId) {
        options.message_thread_id =
            Number(threadId);
    }

    if (caption) {
        options.caption =
            caption;
    }

    let input = audio;

    const isRemoteUrl =
        typeof audio === "string" &&
        /^https?:\/\//i.test(audio);

    if (Buffer.isBuffer(audio)) {
        input = { source: bufferToStream(audio) };
    } else if (!isRemoteUrl && typeof audio === "string") {
        const resolvedPath = path.isAbsolute(audio)
            ? audio
            : path.join(process.cwd(), audio);

        if (fs.existsSync(resolvedPath)) {
            input = {
                source: fs.createReadStream(resolvedPath)
            };
        }
    }

    const result = await bot.telegram.sendAudio(
        chatId,
        input,
        options
    );

    return String(result.message_id);
}

async function sendFile(
    chatId,
    threadId,
    file,
    caption,
    filename
) {
    if (!bot) {
        throw new Error(
            "⛔[TELEGRAM] Cliente não iniciado."
        );
    }

    const options = {};

    if (threadId) {
        options.message_thread_id =
            Number(threadId);
    }

    if (caption) {
        options.caption =
            caption;
    }

    let input = file;

    const isRemoteUrl =
        typeof file === "string" &&
        /^https?:\/\//i.test(file);

    if (!isRemoteUrl && typeof file === "string") {
        const resolvedPath = path.isAbsolute(file)
            ? file
            : path.join(process.cwd(), file);

        if (fs.existsSync(resolvedPath)) {
            input = {
                source: fs.createReadStream(resolvedPath)
            };
        }
    } else if (Buffer.isBuffer(file)) {
        input = { source: file, filename: filename || "file.bin" };
    }

    const result = await bot.telegram.sendDocument(
        chatId,
        input,
        options
    );

    return String(result.message_id);
}

/**
 * Verifica se o BOT possui a permissão necessária no chat do Telegram.
 * @param {string} chatId  ID do chat
 * @param {string} action  'invite' | 'delete' | 'kick' | 'ban' | 'mute' | 'unmute'
 * @returns {Promise<boolean>}
 */
async function checkBotPermission(chatId, action) {
    if (!bot) return false;
    try {
        const me = await bot.telegram.getChatMember(chatId, (await bot.telegram.getMe()).id);
        if (!me) return false;
        // Criador sempre tem tudo
        if (me.status === "creator") return true;
        if (me.status !== "administrator") return false;
        if (action === "invite") return !!me.can_invite_users;
        if (action === "delete" || action === "warn") return !!me.can_delete_messages;
        if (action === "kick" || action === "ban" || action === "mute" || action === "unmute") {
            return !!me.can_restrict_members;
        }
        if (action === "manageChat") return !!me.can_restrict_members;
        if (action === "promote") return !!me.can_promote_members;
        return false;
    } catch {
        return false;
    }
}

async function getBotChatMember(chatId) {
    if (!bot) throw new Error("[TELEGRAM] Bot não iniciado.");
    const botInfo = bot.botInfo || await bot.telegram.getMe();
    return bot.telegram.getChatMember(String(chatId), botInfo.id);
}

/**
 * Verifica se o MEMBRO pode executar a ação no chat.
 * @param {string} chatId  ID do chat
 * @param {string} userId  ID do usuário
 * @param {string} [action] 'invite' | 'delete' | 'kick' | 'ban' | 'mute' | 'unmute'
 * @returns {Promise<boolean>}
 */
async function checkUserPermission(chatId, userId, action) {
    if (!bot) return false;
    try {
        const member = await bot.telegram.getChatMember(chatId, Number(userId));
        if (!member) return false;
        if (action === "invite") {
            return member.status === "creator" ||
                (member.status === "administrator" && !!member.can_invite_users);
        }
        if (action === "delete") {
            return member.status === "creator" ||
                (member.status === "administrator" && !!member.can_delete_messages);
        }
        if (action === "kick" || action === "ban" || action === "mute" || action === "unmute") {
            return member.status === "creator" ||
                (member.status === "administrator" && !!member.can_restrict_members);
        }
        if (action === "manageChat") {
            return ["creator", "administrator"].includes(member.status);
        }
        return ["creator", "administrator"].includes(member.status);
    } catch {
        return false;
    }
}

async function setChatOpen(chatId, isOpen) {
    if (!bot) throw new Error("[TELEGRAM] Bot não iniciado.");
    const chat = await bot.telegram.getChat(chatId);
    if (chat.type === "channel" || chat.type === "private") {
        throw new Error("[TELEGRAM] A abertura e o fechamento só funcionam em grupos.");
    }

    const permissions = chat.permissions && typeof chat.permissions === "object"
        ? chat.permissions
        : {};

    const requestedStateAlreadyApplied = TELEGRAM_SEND_PERMISSIONS.every(permission =>
        isOpen
            ? permissions[permission] !== false
            : permissions[permission] === false
    );
    if (requestedStateAlreadyApplied) return false;

    const updatedPermissions = { ...permissions };
    for (const permission of TELEGRAM_SEND_PERMISSIONS) {
        updatedPermissions[permission] = Boolean(isOpen);
    }

    await bot.telegram.setChatPermissions(chatId, updatedPermissions, {
        use_independent_chat_permissions: true
    });

    const updatedChat = await bot.telegram.getChat(chatId);
    const updatedChatPermissions = updatedChat.permissions || {};
    const stateApplied = TELEGRAM_SEND_PERMISSIONS.every(permission =>
        (updatedChatPermissions[permission] !== false) === Boolean(isOpen)
    );
    if (!stateApplied) {
        throw new Error("[TELEGRAM] O Telegram não confirmou a alteração das permissões de envio. Verifique se o bot é administrador com permissão para restringir membros.");
    }

    return true;
}

async function checkChatControlSupport(chatId) {
    if (!bot) return false;
    const chat = await bot.telegram.getChat(chatId);
    return chat.type === "group" || chat.type === "supergroup";
}

module.exports = {

    name: "telegram",

    start,

    sendText,

    sendImg,

    sendVideo,

    sendAudio,

    sendFile,

    checkChatControlSupport,

    setChatOpen,

    checkBotPermission,

    getBotChatMember,

    checkUserPermission

};