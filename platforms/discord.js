const path = require("path");

require("dotenv").config({
    path: path.join(__dirname, "..", "settings", ".env")
});

const {
    Client,
    GatewayIntentBits,
    Partials,
    EmbedBuilder,
    PermissionFlagsBits,
    ChannelType,
    AuditLogEvent,
    ActivityType
} = require("discord.js");
const groupSettings = require("../functions/groupSettings");
const welcomeHelper = require("../functions/welcomeHelper");
const rentalHelper = require("../functions/rentalHelper");
const authFlow = require("../functions/authFlow");
const { detectBufferFormat } = require("../functions/gifAdapter");

let reconnectAttempts = 0;
let reconnectTimer = null;

function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function findDiscordGuildInviter(guild, botMember) {
    if (!botMember.permissions.has(PermissionFlagsBits.ViewAuditLog)) {
        console.warn(`[ALUGUEL] Sem a permissão Ver registro de auditoria no servidor ${guild.id}; não foi possível identificar quem adicionou o bot.`);
        return null;
    }

    const botUserId = String(global.discordClient?.user?.id || "");
    const joinedAt = Number(botMember.joinedTimestamp);
    if (!botUserId || !Number.isFinite(joinedAt) || joinedAt <= 0) return null;

    for (let attempt = 0; attempt < 4; attempt++) {
        try {
            const auditLogs = await guild.fetchAuditLogs({
                type: AuditLogEvent.BotAdd,
                limit: 25
            });
            const entry = auditLogs.entries.find(item => {
                const targetId = item.target?.id || item.targetId;
                return String(targetId || "") === botUserId &&
                    Math.abs(Number(item.createdTimestamp) - joinedAt) <= 120_000;
            });
            if (entry?.executor) return entry.executor;
        } catch (error) {
            console.warn(`[ALUGUEL] Não foi possível consultar quem adicionou o bot ao servidor ${guild.id}:`, error.message || error);
            return null;
        }

        if (attempt < 3) await wait(750 * (attempt + 1));
    }
    console.warn(`[ALUGUEL] Nenhuma entrada recente de adição do bot encontrada no registro de auditoria do servidor ${guild.id}.`);
    return null;
}

function isInvalidDiscordToken(error) {
    return error?.code === "TokenInvalid" ||
        error?.status === 401 ||
        Number(error?.code) === 4004 ||
        /invalid token/i.test(error?.message || "");
}

function scheduleDiscordReconnect(onMessage, error) {
    if (reconnectTimer) return;

    reconnectAttempts += 1;
    const delay = Math.min(5000 * (2 ** (reconnectAttempts - 1)), 60000);
    console.error(
        `⚠️[DISCORD] Falha temporária na conexão. Nova tentativa em ${Math.ceil(delay / 1000)}s:`,
        error?.message || error
    );

    reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        start(onMessage).catch(reconnectError => {
            console.error("❌[DISCORD] Falha ao reiniciar a conexão:", reconnectError.message || reconnectError);
        });
    }, delay);
}

function imageAttachmentName(image, fileName) {
    const format = detectBufferFormat(image);
    const name = fileName || `image.${format.ext === "bin" ? "png" : format.ext}`;
    if (!format.isRealGif || /\.gif$/i.test(name)) return name;
    return `${name.replace(/\.[^.]+$/, "")}.gif`;
}

function formatUptime(seconds) {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);

    const parts = [];
    if (days) parts.push(`${days}d`);
    if (hours) parts.push(`${hours}h`);
    if (minutes) parts.push(`${minutes}m`);
    if (secs || parts.length === 0) parts.push(`${secs}s`);

    return parts.join(" ");
}

function extractDiscordMedia(discordMsg) {
    if (!discordMsg) return null;
    const { fetchBuffer } = require("../functions/api");

    // 1. Sticker
    const sticker = discordMsg.stickers?.first?.();
    if (sticker) {
        return {
            url: sticker.url,
            fileName: `${sticker.name || "sticker"}.png`,
            mimeType: "image/png",
            type: "sticker",
            getBuffer: async () => fetchBuffer(sticker.url)
        };
    }

    // 2. Anexo direto (Attachment)
    const attachment = discordMsg.attachments?.first?.();
    if (attachment) {
        const ct = (attachment.contentType || "").toLowerCase();
        const fn = (attachment.name || "").toLowerCase();
        let type = "document";
        if (ct.startsWith("image/") || /\.(jpeg|jpg|png|webp|gif)$/i.test(fn)) {
            type = "image";
        } else if (ct.startsWith("video/") || /\.(mp4|mkv|avi|mov|webm)$/i.test(fn)) {
            type = "video";
        } else if (ct.startsWith("audio/") || /\.(mp3|ogg|opus|wav|m4a|aac|flac)$/i.test(fn)) {
            type = "audio";
        }
        return {
            url: attachment.url,
            fileName: attachment.name,
            mimeType: attachment.contentType || (type === "image" ? (fn.endsWith(".gif") ? "image/gif" : "image/png") : ""),
            type,
            getBuffer: async () => fetchBuffer(attachment.url)
        };
    }

    // 3. Embeds (Tenor, Giphy, imagens/vídeos inseridos via link/embed)
    if (Array.isArray(discordMsg.embeds) && discordMsg.embeds.length > 0) {
        for (const embed of discordMsg.embeds) {
            const mediaUrl = embed.video?.url || embed.video?.proxyURL ||
                embed.image?.url || embed.image?.proxyURL ||
                embed.thumbnail?.url || embed.thumbnail?.proxyURL ||
                (embed.url && /\.(gif|png|jpe?g|webp|mp4)$/i.test(embed.url) ? embed.url : null);

            if (mediaUrl) {
                const lower = mediaUrl.toLowerCase().split(/[?#]/)[0];
                const isGif = lower.endsWith(".gif") ||
                    (embed.provider?.name && /tenor|giphy/i.test(embed.provider.name)) ||
                    /tenor|giphy/i.test(mediaUrl);
                const isVideo = !isGif && (!!embed.video || /\.(mp4|webm|mov)$/i.test(lower));
                const type = isVideo ? "video" : "image";
                const mimeType = isGif ? "image/gif" : (isVideo ? "video/mp4" : "image/png");
                const ext = isGif ? ".gif" : (isVideo ? ".mp4" : ".png");
                const rawName = path.basename(lower) || `media${ext}`;
                const fileName = rawName.includes(".") ? rawName : `${rawName}${ext}`;

                return {
                    url: mediaUrl,
                    fileName,
                    mimeType,
                    type,
                    getBuffer: async () => fetchBuffer(mediaUrl)
                };
            }
        }
    }

    // 4. URL de mídia presente no texto
    if (discordMsg.content && typeof discordMsg.content === "string") {
        const urlMatch = discordMsg.content.match(/https?:\/\/[^\s]+/i);
        if (urlMatch) {
            const foundUrl = urlMatch[0];
            const lower = foundUrl.toLowerCase().split(/[?#]/)[0];
            if (/\.(gif|png|jpe?g|webp|mp4|webm|mov)$/i.test(lower) || lower.includes("tenor.com") || lower.includes("giphy.com")) {
                const isGif = lower.endsWith(".gif") || lower.includes("tenor.com") || lower.includes("giphy.com");
                const isVideo = !isGif && /\.(mp4|webm|mov)$/i.test(lower);
                const type = isVideo ? "video" : "image";
                const mimeType = isGif ? "image/gif" : (isVideo ? "video/mp4" : "image/png");
                const ext = isGif ? ".gif" : (isVideo ? ".mp4" : ".png");
                const rawName = path.basename(lower) || `media${ext}`;
                const fileName = rawName.includes(".") ? rawName : `${rawName}${ext}`;

                return {
                    url: foundUrl,
                    fileName,
                    mimeType,
                    type,
                    getBuffer: async () => fetchBuffer(foundUrl)
                };
            }
        }
    }

    return null;
}

async function start(onMessage, onComponentInteraction) {
    require("dotenv").config({ path: path.join(__dirname, "..", "settings", ".env"), override: true });

    const token = authFlow.getEnvValue("DISCORD_TOKEN");

    if (!token) {

        console.log(
            "🔑[DISCORD] Token não configurado."
        );

        return;
    }

    const client = new Client({

        intents: [
            GatewayIntentBits.Guilds,
            GatewayIntentBits.GuildMembers,
            GatewayIntentBits.GuildMessages,
            GatewayIntentBits.GuildMessageReactions,
            GatewayIntentBits.DirectMessages,
            GatewayIntentBits.DirectMessageReactions,
            GatewayIntentBits.MessageContent
        ],

        partials: [
            Partials.Channel,
            Partials.Message,
            Partials.User,
            Partials.Reaction
        ]

    });

    global.discordClient =
        client;

    const updateDiscordPresence = () => {
        if (!client.user) return;
        const uptime = formatUptime(process.uptime());
        try {
            client.user.setPresence({
                activities: [{
                    name: `Uptime: ${uptime}`,
                    type: ActivityType.Playing
                }],
                status: "online"
            });
        } catch (err) {
            console.error("❌[DISCORD] Falha ao atualizar presença:", err);
        }
    };

    async function registerSlashCommands(cli) {
        try {
            const slashCommandsArray = [
                {
                    name: "start",
                    description: `Apresentação de ${require("../functions/config").getBotName()} e primeiros passos.`
                }
            ];

            if (cli.application) {
                await cli.application.commands.set(slashCommandsArray);
                console.log(`🟩[DISCORD] Slash command /start registrado com sucesso!`);
            }
        } catch (err) {
            console.error("❌[DISCORD] Erro ao registrar slash command /start:", err);
        }
    }

    client.once("clientReady", async () => {
        console.log(
            `🟩[DISCORD] Conectado como ${client.user.tag}`
        );
        if (global.__pendingAuthBootstrapPlatform === "discord") {
            global.__pendingAuthBootstrapPlatform = null;
            setTimeout(() => process.exit(0), 1000);
        }
        updateDiscordPresence();
        setInterval(updateDiscordPresence, 60_000);
        await registerSlashCommands(client);
        // Sincroniza todas as guildas ativas na inicialização
        client.guilds.cache.forEach(guild => {
            syncGuild(guild);
        });
    });

    const syncedGuilds = new Set();

    function syncGuild(guild) {
        if (!guild) return;
        try {
            const activeChannels = guild.channels.cache.map(c => {
                let type = "chat";
                if (c.type === ChannelType.GuildCategory) {
                    type = "category";
                } else if (c.isThread && c.isThread()) {
                    type = "thread";
                }
                return {
                    id: String(c.id),
                    name: c.name,
                    type: type,
                    parentId: c.parentId ? String(c.parentId) : null
                };
            });
            groupSettings.syncDiscordHierarchy(String(guild.id), activeChannels);
        } catch (err) {
            console.error("❌[DISCORD_SYNC] Erro ao sincronizar hierarquia da guilda:", err);
        }
    }

    client.on("channelCreate", (channel) => {
        if (channel.guild) syncGuild(channel.guild);
    });
    client.on("channelUpdate", (oldChannel, newChannel) => {
        if (newChannel.guild) syncGuild(newChannel.guild);
    });
    client.on("channelDelete", (channel) => {
        if (channel.guild) syncGuild(channel.guild);
    });
    client.on("threadCreate", (thread) => {
        if (thread.guild) syncGuild(thread.guild);
    });
    client.on("threadUpdate", (oldThread, newThread) => {
        if (newThread.guild) syncGuild(newThread.guild);
    });
    client.on("threadDelete", (thread) => {
        if (thread.guild) syncGuild(thread.guild);
    });
    client.on("guildDelete", (guild) => {
        try {
            groupSettings.deleteSettingsFile("discord", String(guild.id), "server");
        } catch (err) {
            console.error("❌[DISCORD] Erro ao deletar config da guilda:", err);
        }
    });

    client.on("guildCreate", async guild => {
        try {
            if (!rentalHelper.getSettings("discord").enabled) return;
            const botMember = guild.members.me || await guild.members.fetchMe();
            const canSend = item =>
                item &&
                [
                    ChannelType.GuildText,
                    ChannelType.GuildAnnouncement
                ].includes(item.type) &&
                item.permissionsFor(botMember)?.has([
                    PermissionFlagsBits.ViewChannel,
                    PermissionFlagsBits.SendMessages
                ]);
            const visibleToEveryone = item =>
                item.permissionsFor(guild.roles.everyone)?.has([
                    PermissionFlagsBits.ViewChannel,
                    PermissionFlagsBits.ReadMessageHistory
                ]);
            const channels = [
                guild.systemChannel,
                ...guild.channels.cache.values()
            ].filter((channel, index, list) =>
                canSend(channel) &&
                visibleToEveryone(channel) &&
                list.findIndex(item => item?.id === channel.id) === index
            );
            if (!channels.length) {
                console.warn(`[ALUGUEL] Não há canal público de texto acessível para apresentar os planos no servidor ${guild.id}; a apresentação será tentada no primeiro canal em que o bot receber uma mensagem.`);
            } else {
                for (const channel of channels) {
                    if (await rentalHelper.handleBotAdded(
                        "discord",
                        String(guild.id),
                        String(channel.id),
                        guild.name,
                        null,
                        channel.parentId
                    )) {
                        break;
                    }
                }
            }

            const inviter = await findDiscordGuildInviter(guild, botMember);
            if (inviter && !inviter.bot) {
                await rentalHelper.notifyDiscordGuildInviter(
                    String(guild.id),
                    String(inviter.id),
                    inviter.globalName || inviter.username,
                    guild.name,
                    botMember.joinedTimestamp
                );
            }
        } catch (error) {
            console.error(`[ALUGUEL] Falha ao processar entrada no servidor Discord ${guild.id}:`, error.message || error);
        }
    });

    client.on("guildMemberAdd", async (member) => {
        try {
            await welcomeHelper.handleDiscordMemberJoin(member);
        } catch (err) {
            console.error("❌[DISCORD] Erro ao processar guildMemberAdd para welcome:", err);
        }
    });

    client.on("guildMemberRemove", async (member) => {
        try {
            await welcomeHelper.handleDiscordMemberLeave(member);
        } catch (err) {
            console.error("❌[DISCORD] Erro ao processar guildMemberRemove para goodbye:", err);
        }
    });

    const handleDiscordReaction = async (reaction, removed) => {
        try {
            if (reaction.partial) await reaction.fetch();
            const message = reaction.message;
            if (message?.partial) await message.fetch();
            const user = reaction.user?.partial ? await reaction.user.fetch() : reaction.user;
            if (!user || user.bot) return;

            await onMessage({
                platform: "discord",
                chatId: String(message?.channel?.id || ""),
                threadId: message?.channel?.isThread?.() ? String(message.channel.id) : null,
                target: {
                    chatId: String(message?.channel?.id || ""),
                    threadId: message?.channel?.isThread?.() ? String(message.channel.id) : null
                },
                userId: String(user.id),
                username: user.username,
                displayName: message?.guild
                    ? (message.member?.displayName || user.username)
                    : user.username,
                text: "",
                raw: reaction,
                reaction: {
                    emoji: reaction.emoji?.toString() || "",
                    added: !removed,
                    removed
                },
                messageId: String(message?.id || ""),
                createdAt: Date.now(),
                apiPing: client.ws.ping,
                chatType: message?.guild ? "group" : "private",
                isPrivate: !message?.guild,
                botId: String(client.user?.id || ""),
                botUsername: client.user?.username || null,
                mentionedJids: [],
                mentionedChannelIds: [],
                sender: {
                    isAdmin: false,
                    canManageMessages: false,
                    canManageRoles: false
                },
                quoted: null,
                media: message ? extractDiscordMedia(message) : null
            });
        } catch (error) {
            console.error("❌[DISCORD] Erro ao encaminhar reação:", error);
        }
    };

    client.on("messageReactionAdd", async (reaction) => {
        await handleDiscordReaction(reaction, false);
    });

    client.on("messageReactionRemove", async (reaction) => {
        await handleDiscordReaction(reaction, true);
    });

    client.on("interactionCreate", async (interaction) => {
        if (interaction.isStringSelectMenu() || interaction.isButton()) {
            try {
                const handled = typeof onComponentInteraction === "function"
                    ? await onComponentInteraction(interaction)
                    : false;
                if (handled) return;
                await interaction.reply({
                    content: "❌ Esta interação não está mais disponível.",
                    ephemeral: true
                });
            } catch (error) {
                console.error("❌[DISCORD] Erro ao encaminhar interação de componente:", error);
                if (interaction.deferred || interaction.replied) {
                    await interaction.followUp({
                        content: "❌ Não foi possível processar essa interação agora.",
                        ephemeral: true
                    }).catch(() => {});
                } else {
                    await interaction.reply({
                        content: "❌ Não foi possível processar essa interação agora.",
                        ephemeral: true
                    }).catch(() => {});
                }
            }
            return;
        }
        if (!interaction.isChatInputCommand()) return;

        try {
            await interaction.deferReply().catch(() => {});
        } catch (err) {
            console.error("❌[DISCORD] Erro ao deferir interação:", err);
        }

        const isPrivate = !interaction.guild;

        if (interaction.guild && !syncedGuilds.has(interaction.guild.id)) {
            syncGuild(interaction.guild);
            syncedGuilds.add(interaction.guild.id);
        }

        const isAdmin = isPrivate ? true : (interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) || false);
        const canManageMessages = isPrivate ? true : (interaction.memberPermissions?.has(PermissionFlagsBits.ManageMessages) || false);
        const canManageRoles = isPrivate ? true : (interaction.memberPermissions?.has(PermissionFlagsBits.ManageRoles) || false);

        const config = require("../functions/config").getConfig();
        const prefix = config.prefix || "!";

        const commandName = interaction.commandName;
        const optionsData = interaction.options?.data || [];
        const args = optionsData.map(opt => String(opt.value)).filter(Boolean);
        const commandText = `${prefix}${commandName}${args.length ? " " + args.join(" ") : ""}`;

        let repliedToInteraction = false;

        const message = {
            platform: "discord",
            chatId: String(interaction.channelId),
            threadId: interaction.channel?.isThread?.() ? String(interaction.channelId) : null,
            target: {
                chatId: String(interaction.channelId),
                threadId: interaction.channel?.isThread?.() ? String(interaction.channelId) : null
            },
            userId: String(interaction.user.id),
            username: interaction.user.username,
            displayName: (interaction.member && (interaction.member.displayName || interaction.member.nickname)) || interaction.user.username,
            text: commandText,
            raw: interaction,
            messageId: String(interaction.id),
            createdAt: interaction.createdTimestamp,
            apiPing: client.ws.ping,
            chatType: interaction.guild ? "group" : "private",
            isPrivate,
            botId: String(client.user.id),
            botUsername: client.user.username,
            mentionedJids: [],
            mentionedChannelIds: [],
            sender: {
                isAdmin,
                canManageMessages,
                canManageRoles
            },
            quoted: null,
            delete: async function () {
                try {
                    await interaction.deleteReply();
                    return true;
                } catch (err) {
                    console.error("❌[DISCORD] Falha ao deletar resposta de interação:", err);
                    return false;
                }
            },
            media: null,
            reply: async function (data) {
                try {
                    if (data?.embed) {
                        const embed = new EmbedBuilder(data.embed);
                        const components = data.components || [];
                        const replyPayload = {
                            embeds: [embed],
                            components,
                            ...(Array.isArray(data.files) && data.files.length ? { files: data.files } : {}),
                            ...(data.text ? { content: data.text } : {}),
                            ...(data.allowedMentions ? { allowedMentions: data.allowedMentions } : {})
                        };
                        if (!repliedToInteraction) {
                            repliedToInteraction = true;
                            if (interaction.deferred || interaction.replied) {
                                return await interaction.editReply(replyPayload);
                            }
                            return await interaction.reply(replyPayload);
                        }
                        if (interaction.deferred || interaction.replied) {
                            return await interaction.followUp(replyPayload);
                        }
                        return await interaction.channel.send(replyPayload);
                    }
                    if (typeof data === "object" && data !== null && (data.image || data.photo || data.file || data.url || data.media?.buffer || data.media?.url)) {
                        const image = data.image || data.photo || data.file || data.url || data.media?.buffer || data.media?.url;
                        return await this.replyImg({ image, caption: data.caption || data.text || "" });
                    }

                    let text = "";
                    if (typeof data === "string") {
                        text = data;
                    } else if (data && data.text) {
                        text = data.text;
                    }

                    if (!text) return null;

                    const MAX_LEN = 2000;
                    const chunks = [];
                    let remaining = text;
                    while (remaining.length > 0) {
                        if (remaining.length <= MAX_LEN) {
                            chunks.push(remaining);
                            break;
                        }
                        let cutIndex = remaining.lastIndexOf("\n", MAX_LEN);
                        if (cutIndex <= 0) cutIndex = MAX_LEN;
                        chunks.push(remaining.substring(0, cutIndex));
                        remaining = remaining.substring(cutIndex).replace(/^\n/, "");
                    }

                    for (let i = 0; i < chunks.length; i++) {
                        const chunk = chunks[i];
                        if (!repliedToInteraction) {
                            repliedToInteraction = true;
                            if (interaction.deferred || interaction.replied) {
                                await interaction.editReply({
                                    content: chunk,
                                    components: i === 0 ? (data.components || []) : []
                                });
                            } else {
                                await interaction.reply({
                                    content: chunk,
                                    components: i === 0 ? (data.components || []) : []
                                });
                            }
                        } else {
                            if (interaction.deferred || interaction.replied) {
                                await interaction.followUp({
                                    content: chunk,
                                    components: i === 0 ? (data.components || []) : []
                                });
                            } else {
                                await interaction.channel.send({
                                    content: chunk,
                                    components: i === 0 ? (data.components || []) : []
                                });
                            }
                        }
                    }
                } catch (err) {
                    const reason = err && err.message ? err.message : String(err);
                    console.warn(`[DISCORD] ⚠️ Falha ao responder interação: ${reason}`);
                    return null;
                }
            },
            react: async function (emoji) {
                try {
                    const replyMsg = await interaction.fetchReply();
                    if (replyMsg) await replyMsg.react(emoji);
                } catch (err) {
                    console.error("❌[DISCORD] Falha ao reagir em resposta de interação:", err);
                }
            },
            replyImg: async function (data) {
                const caption = data.caption || data.text || "";
                const image = data.url || data.image || data.file;
                if (!image) throw new Error("❌[DISCORD] replyImg precisa de url, image ou file.");

                let payload = {};
                if (Buffer.isBuffer(image)) {
                    const fileName = imageAttachmentName(image, data.fileName || data.name);
                    const embed = new EmbedBuilder().setImage(`attachment://${fileName}`);
                    if (caption) embed.setDescription(caption);
                    payload = {
                        embeds: [embed],
                        files: [{ attachment: image, name: fileName }],
                        components: data.components || []
                    };
                } else if (typeof image === "string" && /^https?:\/\//i.test(image)) {
                    const embed = new EmbedBuilder().setImage(image);
                    if (caption) embed.setDescription(caption);
                    payload = {
                        embeds: [embed],
                        components: data.components || []
                    };
                } else {
                    payload = { content: caption, files: [image], components: data.components || [] };
                }

                if (!repliedToInteraction && (interaction.deferred || interaction.replied)) {
                    repliedToInteraction = true;
                    await interaction.editReply(payload);
                } else if (!repliedToInteraction) {
                    repliedToInteraction = true;
                    await interaction.reply(payload);
                } else {
                    await interaction.followUp(payload);
                }
            },
            replyVideo: async function (data) {
                const caption = data.caption || data.text || "";
                const video = data.url || data.video || data.file;
                if (!video) throw new Error("❌[DISCORD] replyVideo precisa de url, video ou file.");

                let payload = {};
                if (Buffer.isBuffer(video)) {
                    payload = { content: caption, files: [{ attachment: video, name: "video.mp4" }] };
                } else if (typeof video === "string" && /^https?:\/\//i.test(video)) {
                    payload = { content: `${caption}${caption ? "\n" : ""}${video}` };
                } else {
                    payload = { content: caption, files: [video] };
                }

                if (!repliedToInteraction && (interaction.deferred || interaction.replied)) {
                    repliedToInteraction = true;
                    await interaction.editReply(payload);
                } else if (!repliedToInteraction) {
                    repliedToInteraction = true;
                    await interaction.reply(payload);
                } else {
                    await interaction.followUp(payload);
                }
            },
            replyAudio: async function (data) {
                const caption = data.caption || data.text || "";
                const audio = data.url || data.audio || data.file;
                if (!audio) throw new Error("❌[DISCORD] replyAudio precisa de url, audio ou file.");

                let payload = {};
                if (Buffer.isBuffer(audio)) {
                    payload = {
                        content: caption,
                        files: [{ attachment: audio, name: data.filename || "audio.mp3" }]
                    };
                } else if (typeof audio === "string" && /^https?:\/\//i.test(audio)) {
                    payload = { content: `${caption}${caption ? "\n" : ""}${audio}` };
                } else {
                    payload = { content: caption, files: [audio] };
                }

                if (!repliedToInteraction && (interaction.deferred || interaction.replied)) {
                    repliedToInteraction = true;
                    await interaction.editReply(payload);
                } else if (!repliedToInteraction) {
                    repliedToInteraction = true;
                    await interaction.reply(payload);
                } else {
                    await interaction.followUp(payload);
                }
            },
            replyFile: async function (data) {
                const caption = data.caption || data.text || "";
                const file = data.url || data.file || data.document;
                if (!file) throw new Error("❌[DISCORD] replyFile precisa de url, file ou document.");

                let fileData = file;
                if (Buffer.isBuffer(file)) {
                    fileData = { attachment: file, name: data.filename || "file.bin" };
                }
                const payload = { content: caption, files: [fileData] };

                if (!repliedToInteraction && (interaction.deferred || interaction.replied)) {
                    repliedToInteraction = true;
                    await interaction.editReply(payload);
                } else if (!repliedToInteraction) {
                    repliedToInteraction = true;
                    await interaction.reply(payload);
                } else {
                    await interaction.followUp(payload);
                }
            }
        };

        await onMessage(message);
    });

    client.on("messageCreate", async (msg) => {

        if (msg.partial) {
            try {
                await msg.fetch();
            } catch (err) {
                console.error("❌[DISCORD] Erro ao buscar mensagem partial:", err);
                return;
            }
        }

        if (msg.channel?.partial && typeof msg.channel.isDMBased === "function" && !msg.channel.isDMBased()) {
            try {
                await msg.channel.fetch();
            } catch (err) {
                console.error("❌[DISCORD] Erro ao buscar canal partial:", err);
            }
        }

        if (!msg.author || msg.author.bot) {
            return;
        }

        const isPrivate = !msg.guild;

        if (msg.guild && !syncedGuilds.has(msg.guild.id)) {
            syncGuild(msg.guild);
            syncedGuilds.add(msg.guild.id);
        }

        const isAdmin = isPrivate ? true : (msg.member?.permissions.has(PermissionFlagsBits.Administrator) || false);
        const canManageMessages = isPrivate ? true : (msg.member?.permissions.has(PermissionFlagsBits.ManageMessages) || false);
        const canManageRoles = isPrivate ? true : (msg.member?.permissions.has(PermissionFlagsBits.ManageRoles) || false);

        let quoted = null;
        if (msg.reference && msg.reference.messageId) {
            try {
                const quotedMsg = msg.channel.messages.cache.get(msg.reference.messageId) ||
                    await msg.channel.messages.fetch(msg.reference.messageId);
                if (quotedMsg) {
                    quoted = {
                        messageId: String(quotedMsg.id),
                        userId: String(quotedMsg.author.id),
                        username: quotedMsg.author.username,
                        displayName: quotedMsg.member?.displayName ||
                            quotedMsg.author.globalName ||
                            quotedMsg.author.username,
                        createdAt: quotedMsg.createdTimestamp,
                        fromMe: String(quotedMsg.author.id) === String(client.user.id),
                        isBot: quotedMsg.author.bot,
                        text: quotedMsg.content,
                        raw: quotedMsg,
                        media: extractDiscordMedia(quotedMsg)
                    };
                }
            } catch (err) {
                console.error("❌[DISCORD] Falha ao buscar mensagem citada:", err);
            }
        }

        const mentionedJids = msg.mentions?.users ? msg.mentions.users.map(u => String(u.id)) : [];
        const mentionedChannelIds = msg.mentions?.channels ? msg.mentions.channels.map(c => String(c.id)) : [];

        const message = {

            platform: "discord",

            chatId: String(msg.channel.id),

            threadId:

                msg.channel.isThread?.()
                    ? String(msg.channel.id)
                    : null,

            target: {

                chatId:
                    String(msg.channel.id),

                threadId:

                    msg.channel.isThread?.()
                        ? String(
                            msg.channel.id
                        )
                        : null

            },

            userId: String(msg.author.id),

            username: msg.author.username,
            displayName: (msg.member && (msg.member.displayName || msg.member.nickname)) || msg.author.username,

            text: msg.content,

            raw: msg,

            // NOVOS CAMPOS

            messageId: String(msg.id),

            createdAt:
                msg.createdTimestamp,

            apiPing:
                client.ws.ping,

            chatType:
                msg.guild
                    ? "group"
                    : "private",

            isPrivate,

            botId:
                String(client.user.id),

            botUsername:
                client.user.username,

            mentionedJids,

            mentionedChannelIds,

            sender: {
                isAdmin,
                canManageMessages,
                canManageRoles
            },

            quoted,

            delete: async function (messageId) {
                try {
                    const targetMsg = msg.channel.messages.cache.get(messageId) ||
                        await msg.channel.messages.fetch(messageId);
                    if (targetMsg) {
                        await targetMsg.delete();
                        return true;
                    }
                } catch (err) {
                    console.error("❌[DISCORD] Falha ao deletar mensagem:", err);
                    throw err;
                }
                return false;
            },

            media: extractDiscordMedia(msg),

            reply: async function (data) {
                try {
                    if (data?.embed) {
                        const options = {
                            embeds: [new EmbedBuilder(data.embed)],
                            components: data.components || [],
                            ...(Array.isArray(data.files) && data.files.length ? { files: data.files } : {}),
                            ...(data.allowedMentions ? { allowedMentions: data.allowedMentions } : {})
                        };
                        if (data.text) options.content = data.text;
                        return await msg.reply(options);
                    }
                    if (typeof data === "object" && data !== null && (data.image || data.photo || data.file || data.url || data.media?.buffer || data.media?.url)) {
                        const image = data.image || data.photo || data.file || data.url || data.media?.buffer || data.media?.url;
                        return await this.replyImg({ image, caption: data.caption || data.text || "" });
                    }

                    let text = "";
                    if (typeof data === "string") {
                        text = data;
                    } else if (data && data.text) {
                        text = data.text;
                    }

                    if (!text) return;

                    const MAX_LEN = 2000;
                    if (text.length <= MAX_LEN) {
                        const components = data && typeof data === "object" ? data.components || [] : [];
                        if (data && typeof data === "object" && data.allowedMentions) {
                            await msg.reply({ content: text, allowedMentions: data.allowedMentions, components });
                        } else if (components.length) {
                            await msg.reply({ content: text, components });
                        } else {
                            await msg.reply(text);
                        }
                        return;
                    }

                    // Split long messages into chunks respecting newlines
                    const chunks = [];
                    let remaining = text;
                    while (remaining.length > 0) {
                        if (remaining.length <= MAX_LEN) {
                            chunks.push(remaining);
                            break;
                        }
                        let cutIndex = remaining.lastIndexOf("\n", MAX_LEN);
                        if (cutIndex <= 0) {
                            cutIndex = MAX_LEN;
                        }
                        chunks.push(remaining.substring(0, cutIndex));
                        remaining = remaining.substring(cutIndex).replace(/^\n/, "");
                    }

                    for (let i = 0; i < chunks.length; i++) {
                        if (i === 0) {
                            if (data && typeof data === "object" && data.allowedMentions) {
                                await msg.reply({ content: chunks[i], allowedMentions: data.allowedMentions });
                            } else {
                                await msg.reply(chunks[i]);
                            }
                        } else {
                            await msg.channel.send(chunks[i]);
                        }
                    }
                } catch (err) {
                    const reason = err && err.message ? err.message : String(err);
                    const code = err && err.code ? ` [${err.code}]` : "";
                    console.warn(`[DISCORD] ⚠️ Falha ao responder mensagem, ignorando para não derrubar o bot.${code} ${reason}`);
                    if (data && typeof data === "object" && data.allowedMentions) {
                        throw err;
                    }
                    return null;
                }
            },
            react: async function (emoji, add = true) {
                if (add) {
                    await msg.react(emoji);
                } else {
                    const reaction = msg.reactions.cache.get(emoji);
                    if (reaction) {
                        await reaction.users.remove(msg.client.user.id);
                    }
                }
            },

            replyImg: async function (data) {
                const caption = data.caption || data.text || "";
                const image = data.url || data.image || data.file;

                if (!image) {
                    throw new Error(
                        "❌[DISCORD] replyImg precisa de `url`, `image` ou `file`."
                    );
                }

                if (Buffer.isBuffer(image)) {
                    const fileName = imageAttachmentName(image, data.fileName || data.name);
                    const embed = new EmbedBuilder().setImage(`attachment://${fileName}`);
                    if (caption) embed.setDescription(caption);
                    await msg.reply({
                        embeds: [embed],
                        files: [{ attachment: image, name: fileName }],
                        components: data.components || []
                    });
                } else if (typeof image === "string" && /^https?:\/\//i.test(image)) {
                    const embed = new EmbedBuilder().setImage(image);
                    if (caption) embed.setDescription(caption);
                    await msg.reply({
                        embeds: [embed],
                        components: data.components || []
                    });
                } else {
                    await msg.reply({
                        content: caption,
                        files: [image],
                        components: data.components || []
                    });
                }
            },

            replyVideo: async function (data) {
                const caption = data.caption || data.text || "";
                const video = data.url || data.video || data.file;

                if (!video) {
                    throw new Error(
                        "❌[DISCORD] replyVideo precisa de `url`, `video` ou `file`."
                    );
                }

                if (Buffer.isBuffer(video)) {
                    await msg.reply({
                        content: caption,
                        files: [{ attachment: video, name: "video.mp4" }],
                        allowedMentions: { users: data.mentions || [] }
                    });
                } else if (typeof video === "string" && /^https?:\/\//i.test(video)) {
                    await msg.reply(`${caption}${caption ? "\n" : ""}${video}`);
                } else {
                    await msg.reply({
                        content: caption,
                        files: [video]
                    });
                }
            },

            replyAudio: async function (data) {
                const caption = data.caption || data.text || "";
                const audio = data.url || data.audio || data.file;

                if (!audio) {
                    throw new Error(
                        "❌[DISCORD] replyAudio precisa de `url`, `audio` ou `file`."
                    );
                }

                if (Buffer.isBuffer(audio)) {
                    await msg.reply({
                        content: caption,
                        files: [{ attachment: audio, name: data.filename || "audio.mp3" }],
                        allowedMentions: { users: data.mentions || [] }
                    });
                } else if (typeof audio === "string" && /^https?:\/\//i.test(audio)) {
                    await msg.reply(`${caption}${caption ? "\n" : ""}${audio}`);
                } else {
                    await msg.reply({
                        content: caption,
                        files: [audio]
                    });
                }
            },

            replyFile: async function (data) {
                const caption = data.caption || data.text || "";
                const file = data.url || data.file || data.document;

                if (!file) {
                    throw new Error(
                        "❌[DISCORD] replyFile precisa de `url`, `file` ou `document`."
                    );
                }

                if (Buffer.isBuffer(file)) {
                    await msg.reply({
                        content: caption,
                        files: [{ attachment: file, name: data.filename || "file.bin" }]
                    });
                } else if (typeof file === "string" && /^https?:\/\//i.test(file)) {
                    await msg.reply(`${caption}${caption ? "\n" : ""}${file}`);
                } else {
                    await msg.reply({
                        content: caption,
                        files: [file]
                    });
                }
            }

        };

        await onMessage(message);

    });

    try {
        await client.login(token);
        reconnectAttempts = 0;
    } catch (error) {
        if (isInvalidDiscordToken(error)) {
            console.error("❌[DISCORD] Token inválido. Reconexão automática suspensa:", error.message || error);
            throw error;
        }
        scheduleDiscordReconnect(onMessage, error);
    }
}

async function getDiscordChannel(chatId) {
    if (!global.discordClient || !chatId) return null;
    let channel = global.discordClient.channels.cache.get(String(chatId));
    if (channel) return channel;

    try {
        channel = await global.discordClient.channels.fetch(String(chatId));
        if (channel) return channel;
    } catch {
        // Ignora falha de fetch no canal (ocorre em canais privados DM)
    }

    try {
        const user = await global.discordClient.users.fetch(String(chatId));
        if (user) {
            return await user.createDM();
        }
    } catch {
        // Ignora se não for ID de usuário
    }

    return null;
}

async function sendText(
    chatId,
    threadId,
    text,
    options = {}
) {

    if (!global.discordClient) {

        throw new Error(
            "⛔[DISCORD] Cliente não iniciado."
        );

    }

    const channel = await getDiscordChannel(chatId);

    if (!channel) {

        throw new Error(
            "❌[DISCORD] Canal não encontrado."
        );

    }

    const sendPayload = options.embed
        ? {
            embeds: [options.embed],
            ...(options.components?.length ? { components: options.components } : {}),
            ...(options.content ? { content: options.content } : {}),
            ...(Array.isArray(options.files) && options.files.length ? { files: options.files } : {}),
            allowedMentions: options.allowedMentions || { parse: [] }
        }
        : options.disableMentions
            ? {
                content: text,
                ...(options.components?.length ? { components: options.components } : {}),
                allowedMentions: { parse: [] }
            }
            : options.allowedMentions
                ? {
                    content: text,
                    ...(options.components?.length ? { components: options.components } : {}),
                    allowedMentions: options.allowedMentions
                }
                : text;
    const msg = await channel.send(sendPayload);

    return msg.id;

}


async function sendImg(
    chatId,
    threadId,
    image,
    caption,
    filename
) {

    const { Readable } = require('stream');
    // Helper to convert Buffer to a readable stream for Discord API
    function bufferToStream(buffer) {
        return Readable.from(buffer);
    }

    if (!global.discordClient) {
        throw new Error(
            "⛔[DISCORD] Cliente não iniciado."
        );
    }

    const channel = await getDiscordChannel(threadId || chatId);

    if (!channel) {

        throw new Error(
            "❌[DISCORD] Canal não encontrado."
        );

    }

    const isRemoteUrl =
        typeof image === "string" &&
        /^https?:\/\//i.test(image);

    let msg;
    if (Buffer.isBuffer(image)) {
        // Buffer from WhatsApp, send as file (use Buffer directly)
        msg = await channel.send({
            files: [{ attachment: image, name: imageAttachmentName(image, filename) }],
            content: caption || ""
        });
    } else if (isRemoteUrl) {
        msg = await channel.send({
            embeds: [
                new EmbedBuilder()
                    .setImage(image)
                    .setDescription(
                        caption || ""
                    )
            ]
        });
    } else {
        msg = await channel.send({
            content:
                caption || "",
            files: [image]
        });
    }

    return msg.id;

}

async function sendVideo(
    chatId,
    threadId,
    video,
    caption,
    filename
) {

    const { Readable } = require('stream');
    // Helper to convert Buffer to a readable stream for Discord API
    function bufferToStream(buffer) {
        return Readable.from(buffer);
    }
    if (!global.discordClient) {
        throw new Error(
            "⛔[DISCORD] Cliente não iniciado."
        );
    }

    const channel = await getDiscordChannel(threadId || chatId);

    if (!channel) {

        throw new Error(
            "❌[DISCORD] Canal não encontrado."
        );

    }

    const isRemoteUrl =
        typeof video === "string" &&
        /^https?:\/\//i.test(video);

    let msg;
    if (Buffer.isBuffer(video)) {
        // Buffer from WhatsApp, send as file (assume mp4)
        msg = await channel.send({
            files: [{ attachment: video, name: filename || 'video.mp4' }],
            content: caption || ""
        });
    } else if (isRemoteUrl) {
        msg = await channel.send({
            content: `${caption || ""}${caption ? "\n" : ""}${video}`
        });
    } else {
        msg = await channel.send({
            content: caption || "",
            files: [video]
        });
    }

    return msg.id;

}

async function sendAudio(
    chatId,
    threadId,
    audio,
    caption,
    filename
) {

    const { Readable } = require('stream');
    // Helper to convert Buffer to a readable stream for Discord API
    function bufferToStream(buffer) {
        return Readable.from(buffer);
    }

    if (!global.discordClient) {
        throw new Error(
            "⛔[DISCORD] Cliente não iniciado."
        );
    }

    const channel = await getDiscordChannel(threadId || chatId);

    if (!channel) {

        throw new Error(
            "❌[DISCORD] Canal não encontrado."
        );

    }

    const isRemoteUrl =
        typeof audio === "string" &&
        /^https?:\/\//i.test(audio);

    let msg;
    if (Buffer.isBuffer(audio)) {
        // Buffer from WhatsApp, send as file (assume mp3)
        msg = await channel.send({
            files: [{ attachment: audio, name: filename || 'audio.mp3' }],
            content: caption || ""
        });
    } else if (isRemoteUrl) {
        msg = await channel.send({
            content: `${caption || ""}${caption ? "\n" : ""}${audio}`
        });
    } else {
        msg = await channel.send({
            content: caption || "",
            files: [audio]
        });
    }

    return msg.id;

}

async function sendFile(
    chatId,
    threadId,
    file,
    caption,
    filename
) {
    if (!global.discordClient) {
        throw new Error(
            "⛔[DISCORD] Cliente não iniciado."
        );
    }

    const channel = await getDiscordChannel(threadId || chatId);

    if (!channel) {
        throw new Error(
            "❌[DISCORD] Canal não encontrado."
        );
    }

    let fileData = file;
    if (Buffer.isBuffer(file)) {
        fileData = { attachment: file, name: filename || "file.bin" };
    }

    const msg = await channel.send({
        content: caption || "",
        files: [fileData]
    });

    return msg.id;
}

/**
 * Verifica se o BOT possui a permissão necessária para executar uma ação no canal.
 * @param {string} chatId  ID do canal
 * @param {string} action  'delete' | 'kick' | 'ban' | 'mute' | 'unmute'
 * @returns {Promise<boolean>}
 */
async function checkBotPermission(chatId, action) {
    if (!global.discordClient) return false;
    try {
        const channel = await getDiscordChannel(chatId);
        if (!channel || !channel.guild) return true; // DM — sem restrição
        const me = channel.guild.members.me;
        if (!me) return false;
        const perms = channel.permissionsFor(me);
        if (!perms) return false;
        if (action === "manageChat") return perms.has(PermissionFlagsBits.ManageChannels);
        if (action === "invite") return perms.has(PermissionFlagsBits.CreateInstantInvite);
        if (action === "delete" || action === "warn") return perms.has(PermissionFlagsBits.ManageMessages);
        if (action === "kick") return perms.has(PermissionFlagsBits.KickMembers);
        if (action === "ban") return perms.has(PermissionFlagsBits.BanMembers);
        if (action === "mute" || action === "unmute") return perms.has(PermissionFlagsBits.ModerateMembers);
        return false;
    } catch {
        return false;
    }
}

/**
 * Verifica permissões do membro no canal; kick/ban exigem a permissão da ação.
 * @param {string} chatId  ID do canal
 * @param {string} userId  ID do usuário
 * @param {string} [action] 'invite' | 'delete' | 'kick' | 'ban' | 'mute' | 'unmute'
 * @returns {Promise<boolean>}
 */
async function checkUserPermission(chatId, userId, action) {
    if (!global.discordClient) return false;
    try {
        const channel = await getDiscordChannel(chatId);
        if (!channel || !channel.guild) return true; // DM
        const member = await channel.guild.members.fetch(userId).catch(() => null);
        if (!member) return false;
        const perms = channel.permissionsFor(member);
        if (!perms) return false;
        if (action === "invite") return perms.has(PermissionFlagsBits.CreateInstantInvite);
        if (action === "delete" || action === "warn") return perms.has(PermissionFlagsBits.ManageMessages);
        if (action === "kick") return perms.has(PermissionFlagsBits.KickMembers);
        if (action === "ban") return perms.has(PermissionFlagsBits.BanMembers);
        if (action === "mute" || action === "unmute") return perms.has(PermissionFlagsBits.ModerateMembers);
        if (action === "manageChat") return perms.has(PermissionFlagsBits.ManageChannels);
        return (
            perms.has(PermissionFlagsBits.Administrator) ||
            perms.has(PermissionFlagsBits.ManageGuild) ||
            perms.has(PermissionFlagsBits.ManageChannels)
        );
    } catch {
        return false;
    }
}

async function setChatOpen(chatId, isOpen) {
    const channel = await getDiscordChannel(chatId);
    if (!channel || !channel.guild) {
        throw new Error("[DISCORD] Canal do servidor não encontrado.");
    }
    if (channel.isThread?.() || !channel.permissionOverwrites?.edit ||
        typeof channel.isTextBased !== "function" || !channel.isTextBased()) {
        throw new Error("[DISCORD] O controle de abertura não funciona em threads.");
    }

    const everyoneRole = channel.guild.roles?.everyone || channel.guild.id;
    const everyonePermissions = channel.permissionsFor(everyoneRole);
    if (!everyonePermissions) {
        throw new Error("[DISCORD] Não foi possível ler as permissões do canal.");
    }
    if (everyonePermissions.has(PermissionFlagsBits.SendMessages) === Boolean(isOpen)) {
        return false;
    }

    await channel.permissionOverwrites.edit(everyoneRole, {
        SendMessages: Boolean(isOpen)
    });
    return true;
}

async function getChatOpen(chatId) {
    const channel = await getDiscordChannel(chatId);
    if (!channel || !channel.guild || channel.isThread?.() ||
        typeof channel.isTextBased !== "function" || !channel.isTextBased()) {
        throw new Error("[DISCORD] Não foi possível consultar o estado deste canal.");
    }
    const everyoneRole = channel.guild.roles?.everyone || channel.guild.id;
    const permissions = channel.permissionsFor(everyoneRole);
    if (!permissions) throw new Error("[DISCORD] Não foi possível ler as permissões do canal.");
    return permissions.has(PermissionFlagsBits.SendMessages);
}

async function checkChatControlSupport(chatId) {
    const channel = await getDiscordChannel(chatId);
    return Boolean(channel?.guild && !channel.isThread?.() &&
        typeof channel.isTextBased === "function" && channel.isTextBased() &&
        typeof channel.permissionOverwrites?.edit === "function");
}

module.exports = {

    name: "discord",

    start,
    findDiscordGuildInviter,

    sendText,

    sendImg,

    sendVideo,

    sendAudio,

    sendFile,

    checkChatControlSupport,

    setChatOpen,
    getChatOpen,

    checkBotPermission,

    checkUserPermission

};