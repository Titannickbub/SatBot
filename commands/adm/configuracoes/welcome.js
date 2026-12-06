/*
=================================================================

COMANDO: !welcome / !boasvindas

Gerencia o sistema de Boas-Vindas (Welcome) aos novos membros.
Apenas administradores do chat podem usar este comando.

Regras e Limitações por Plataforma:

  🎮 Discord:
    • O welcome é ativo por canal de texto ou thread.
    • REGRA DE CANAL ÚNICO: Apenas 1 (um) único canal de boas-vindas pode
      estar ativo por servidor ao mesmo tempo. Ativar em outro canal desativa o anterior.

  ✈️ Telegram:
    • Pode ser configurado em um tópico específico ou no chat principal.

  📱 WhatsApp:
    • Suportado exclusivamente em GRUPOS (chatType = group).
    • NÃO disponível em Comunidades ou mensagens privadas.

Armazenamento Otimizado de Mídias:
  • Mídias enviadas com !welcome media são armazenadas automaticamente
    no melhor provedor disponível: Discord CDN, Telegram ou disco local.
  • A prioridade é: Discord configurado → Telegram configurado → disco local.
  • Isso economiza espaço em disco independente da plataforma usada.

Sub-comandos:
  !welcome status
  !welcome on | off
  !welcome mode texto | media | banner
  !welcome text <texto...>
  !welcome media [url]
  !welcome reset
  !welcome test
  !welcome help

=================================================================
*/

const {
    getWelcomeConfig,
    getGoodbyeConfig,
    saveWelcomeConfig,
    saveGoodbyeConfig,
    getDefaultWelcomeConfig,
    getDefaultGoodbyeConfig,
    downloadAndSaveMediaLocally,
    storeMedia,
    formatWelcomeText,
    createWelcomeBanner
} = require("../../../functions/welcomeHelper");
const { isOwner } = require("../../../functions/owners");
const path = require("path");

const DESCRIPTION = `👋 Configura mensagens automáticas para receber novos membros no grupo ou servidor.

🔐 Disponível para administradores do chat e superusuários.
📌 No Discord, só pode haver um canal de boas-vindas ativo por servidor. No Telegram, a configuração vale para o chat ou tópico atual. No WhatsApp, funciona apenas em grupos.

📝 1. Defina o texto da mensagem:
{prefix}welcome text <mensagem>
{prefix}welcome text Seja bem-vindo(a) ao {group}, {user}! Agora somos {count} membros.

Variáveis que serão substituídas ao entrar alguém:
{user} ou {mention} — menção ou nome do novo membro.
{group} ou {server} — nome do grupo ou servidor.
{count} ou {members} — quantidade de membros.

🎨 2. Escolha o formato:
{prefix}welcome mode texto
{prefix}welcome mode media
{prefix}welcome mode banner

O modo texto envia apenas a mensagem. O modo media envia texto com uma imagem, vídeo ou GIF configurado. O modo banner gera uma imagem com nome, foto do perfil e logo do grupo quando disponível; uma imagem estática configurada pode ser usada como fundo.

🖼️ 3. Configure a mídia (opcional):
{prefix}welcome media <URL>

Ou envie uma imagem, vídeo ou GIF com o comando na legenda, ou responda à mídia com o comando. Se a legenda não for uma URL, ela também será usada como texto de boas-vindas. A mídia enviada ou baixada é salva pelo bot.

🧪 4. Teste a prévia:
{prefix}welcome test

✅ 5. Ative as boas-vindas:
{prefix}welcome on

🔕 Para desativar sem apagar as configurações:
{prefix}welcome off

📋 Consulte o estado e as configurações:
{prefix}welcome status`;

function helpText(message) {
    return DESCRIPTION.replaceAll("{prefix}", message.prefix || "!");
}

module.exports = {
    name: "welcome",
    aliases: ["boasvindas", "welc"],
    category: "adm/configurações",
    description: DESCRIPTION,
    usage: "{prefix}welcome help",
    examples: [
        "{prefix}welcome status",
        "{prefix}welcome on",
        "{prefix}welcome mode media",
        "{prefix}welcome mode banner",
        "{prefix}welcome text Seja bem-vindo(a) ao {group}, {user}! Somos {count} membros.",
        "{prefix}welcome media <URL>",
        "{prefix}welcome media",
        "{prefix}welcome media https://cdn.discordapp.com/attachments/exemplo.png",
        "{prefix}welcome test",
        "{prefix}welcome off",
        "{prefix}welcome status",
        "{prefix}welcome help"
    ],

    info(message) {
        return helpText(message);
    },

    async execute(message) {
        // ── 1. Bloqueio em chats privados ──────────────────────────────
        if (message.isPrivate) {
            return message.reply({ text: "❌ Este comando só pode ser usado em grupos ou servidores." });
        }

        // ── 2. Bloqueio específico do WhatsApp (somente grupos) ──────────
        if (message.platform === "whatsapp" && !message.chatId.endsWith("@g.us")) {
            return message.reply({
                text: "❌ O sistema de boas-vindas no WhatsApp está disponível apenas em grupos de conversa.\n\n⚠️ *Não disponível em comunidades ou mensagens diretas.*"
            });
        }

        // ── 3. Permissão do USUÁRIO ─────────────────────────────────────
        const adapter = (message.platforms || []).find(p => p.name === message.platform);
        const userOk = isOwner(message) || (adapter?.checkUserPermission
            ? await adapter.checkUserPermission(message.chatId, message.userId)
            : (message.sender?.isAdmin || message.sender?.isOwner));

        if (!userOk) {
            return message.reply({ text: "❌ Apenas administradores do grupo/servidor podem configurar o sistema de boas-vindas." });
        }

        const args = message.args || [];

        // Sem argumentos → exibe a ajuda completa
        if (!args.length) {
            return message.reply({ text: helpText(message) });
        }

        const subCommand = args[0].toLowerCase();
        const platform = message.platform;
        const chatId = message.chatId;
        const threadId = message.threadId || null;
        const serverId = platform === "discord" ? String(message.raw?.guild?.id || "") : null;

        // Busca a configuração atual
        const { config: currentConfig } = getWelcomeConfig(platform, serverId, chatId, threadId);

        // ── AJUDA / HELP ────────────────────────────────────────────────
        if (subCommand === "help" || subCommand === "ajuda") {
            return message.reply({ text: helpText(message) });
        }

        // ── STATUS ──────────────────────────────────────────────────────
        if (subCommand === "status") {
            return message.reply({ text: _status(message, currentConfig) });
        }

        // ── ON / OFF ────────────────────────────────────────────────────
        if (subCommand === "on" || subCommand === "off") {
            const enabling = subCommand === "on";

            try {
                saveWelcomeConfig(platform, serverId, chatId, threadId, { enabled: enabling });

                if (enabling) {
                    let msg = `✅ *Sistema de Boas-Vindas ATIVADO neste chat!*\n\n`;
                    msg += `🎨 *Modo atual:* ${currentConfig.mode === "media" ? "🖼️ Mídia + Texto" : currentConfig.mode === "banner" ? "🎨 Banner de boas-vindas" : "📝 Apenas Texto"}\n`;
                    msg += `💬 *Mensagem:* "${currentConfig.text}"\n`;

                    if (platform === "discord") {
                        msg += `\nℹ️ *Nota Discord:* Este é agora o **único canal ativo** de boas-vindas do servidor. Se havia outro canal ativo, ele foi desativado automaticamente.`;
                    }
                    return message.reply({ text: msg });
                } else {
                    return message.reply({ text: `🔕 *Sistema de Boas-Vindas DESATIVADO neste chat.*` });
                }
            } catch (err) {
                console.error("[WELCOME] Erro ao alterar estado:", err);
                return message.reply({ text: "❌ Não foi possível alterar o welcome. Tente novamente." });
            }
        }

        // ── MODE (texto | media | banner) ──────────────────────────────
        if (subCommand === "mode" || subCommand === "modo") {
            const modeArg = String(args[1] || "").trim().toLowerCase();

            if (!["texto", "media", "text", "midia", "banner"].includes(modeArg)) {
                let errText = `❌ *Modo inválido.*\n\n`;
                errText += `Modos disponíveis:\n`;
                errText += `  • \`${message.prefix}welcome mode texto\` → Envia apenas a mensagem de texto\n`;
                errText += `  • \`${message.prefix}welcome mode media\` → Envia a imagem/vídeo/GIF acompanhado do texto\n`;
                errText += `  • \`${message.prefix}welcome mode banner\` → Gera um banner com nome e foto de perfil\n\n`;
                errText += `Exemplo:\n  \`${message.prefix}welcome mode banner\``;
                return message.reply({ text: errText });
            }

            const targetMode = (modeArg === "text" || modeArg === "texto")
                ? "texto"
                : modeArg === "banner" ? "banner" : "media";
            saveWelcomeConfig(platform, serverId, chatId, threadId, { mode: targetMode });

            let modeMsg = `✅ *Modo de Boas-Vindas atualizado!*\n\n`;
            if (targetMode === "banner") {
                modeMsg += `🎨 *Novo Modo:* **Banner de boas-vindas**\n`;
                if (currentConfig.media?.type === "photo") {
                    modeMsg += `🖼️ A imagem configurada será usada como fundo.`;
                } else {
                    modeMsg += `🖼️ O banner usará um fundo estilizado. Se configurar uma imagem, ela será usada como fundo.`;
                }
            } else if (targetMode === "media") {
                modeMsg += `🖼️ *Novo Modo:* **Mídia + Texto**\n`;
                if (!currentConfig.media?.url) {
                    modeMsg += `⚠️ *Atenção:* Nenhuma mídia está configurada ainda. Anexe ou responda a uma imagem/vídeo/GIF usando \`${message.prefix}welcome media\`.`;
                } else {
                    modeMsg += `🔗 *Mídia ativa:* [Link Discord CDN](${currentConfig.media.url})`;
                }
            } else {
                modeMsg += `📝 *Novo Modo:* **Apenas Texto**`;
            }

            return message.reply({ text: modeMsg });
        }

        // ── TEXT (mensagem de boas-vindas) ─────────────────────────────
        if (subCommand === "text" || subCommand === "texto" || subCommand === "message" || subCommand === "mensagem") {
            const newText = (message.getArgText ? message.getArgText(1) : args.slice(1).join(" ")).trim();

            if (!newText) {
                let textHelp = `❌ *Por favor, digite o texto da mensagem de boas-vindas.*\n\n`;
                textHelp += `Exemplo:\n`;
                textHelp += `  \`${message.prefix}welcome text Seja muito bem-vindo(a) ao grupo {group}, {user}! Agora somos {count} membros.\`\n\n`;
                textHelp += `⚙️ *Variáveis suportadas:*\n`;
                textHelp += `  • \`{user}\` ou \`{mention}\` → Marca/menciona o novo membro\n`;
                textHelp += `  • \`{group}\` ou \`{server}\` → Nome do grupo ou servidor\n`;
                textHelp += `  • \`{count}\` ou \`{members}\` → Quantidade total de membros`;
                return message.reply({ text: textHelp });
            }

            saveWelcomeConfig(platform, serverId, chatId, threadId, { text: newText });

            let responseText = `✅ *Mensagem de Boas-Vindas atualizada com sucesso!*\n\n`;
            responseText += `💬 *Nova mensagem:*\n"${newText}"\n\n`;
            responseText += `💡 *Dica:* Teste o visual da mensagem digitando \`${message.prefix}welcome test\`.`;
            return message.reply({ text: responseText });
        }

        // ── MEDIA (configuração de mídias) ─────────────────────────────
        if (subCommand === "media" || subCommand === "midia") {
            let mediaUrlArg = args[1] ? args[1].trim() : null;

            // 1. URL direta via argumento (baixa e armazena localmente)
            if (mediaUrlArg && (mediaUrlArg.startsWith("http://") || mediaUrlArg.startsWith("https://"))) {
                await message.reply({ text: `⏳ *Baixando mídia do link e salvando permanentemente no disco local...*` });

                try {
                    const saved = await downloadAndSaveMediaLocally(mediaUrlArg, "welcome_media");

                    saveWelcomeConfig(platform, serverId, chatId, threadId, {
                        media: { url: saved.url, type: saved.type, fileName: saved.fileName }
                    });

                    let responseMsg = `✅ *Mídia de Boas-Vindas baixada e salva com sucesso!*\n\n`;
                    responseMsg += `📁 *Arquivo:* \`${saved.fileName}\`\n`;
                    responseMsg += `📁 *Tipo:* ${saved.type.toUpperCase()}\n`;
                    responseMsg += `📊 *Tamanho:* ${(saved.size / (1024 * 1024)).toFixed(2)} MB\n`;
                    responseMsg += `💾 *Armazenamento:* Disco Local Permanente (não expira).\n\n`;
                    responseMsg += `🎨 *Dica:* Se necessário, ative o modo com \`${message.prefix}welcome mode media\`.`;
                    return message.reply({ text: responseMsg });
                } catch (err) {
                    console.error("[welcome command] Erro ao baixar mídia da URL:", err);
                    return message.reply({ text: `❌ Não foi possível baixar a imagem/vídeo a partir do link fornecido. Verifique a URL ou envie o arquivo diretamente.` });
                }
            }

            // 2. Anexo na mensagem atual ou mensagem citada (quoted)
            const targetMedia = message.media || message.quoted?.media;

            if (targetMedia && typeof targetMedia.getBuffer === "function") {
                await message.reply({ text: `⏳ *Armazenando mídia no disco local...*` });

                try {
                    const buffer = await targetMedia.getBuffer();
                    if (!buffer) {
                        return message.reply({ text: `❌ Não foi possível extrair o conteúdo da mídia.` });
                    }

                    const uploaded = await storeMedia(
                        platform,
                        message,
                        buffer,
                        targetMedia.fileName || "welcome_media",
                        targetMedia.mimeType || "image/png"
                    );

                    const updateData = {
                        media: {
                            url: uploaded.url,
                            type: uploaded.type,
                            fileName: uploaded.fileName || "welcome_media"
                        }
                    };

                    const captionText = (message.getArgText ? message.getArgText(1) : "").trim();
                    if (captionText && !captionText.startsWith("http://") && !captionText.startsWith("https://")) {
                        updateData.text = captionText;
                    }

                    saveWelcomeConfig(platform, serverId, chatId, threadId, updateData);

                    let successMsg = `✅ *Mídia de Boas-Vindas armazenada com sucesso!*\n\n`;
                    successMsg += `📁 *Arquivo:* \`${uploaded.fileName}\`\n`;
                    successMsg += `📁 *Tipo de Mídia:* ${uploaded.type.toUpperCase()}\n`;
                    successMsg += `📊 *Tamanho:* ${(uploaded.size / (1024 * 1024)).toFixed(2)} MB\n`;
                    successMsg += `💾 *Armazenamento:* Disco Local Permanente (não expira).\n\n`;
                    successMsg += `💡 *Dica:* Se necessário, altere o modo para mídia com \`${message.prefix}welcome mode media\`.`;

                    return message.reply({ text: successMsg });
                } catch (err) {
                    console.error("[welcome command] Erro ao processar e salvar mídia:", err);
                    return message.reply({ text: "❌ Não foi possível processar essa mídia. Verifique o arquivo e tente novamente." });
                }
            }

            return message.reply({
                text: `❌ Nenhuma mídia foi detectada. Envie uma imagem/vídeo/GIF ou use um link com \`${message.prefix}welcome media <url>\`.`
            });
        }

        if (subCommand === "test" || subCommand === "teste") {
            // No Discord, a mencião real é <@userId> (renderizada pelo cliente)
            const sampleUser = platform === "discord"
                ? `<@${message.userId}>`
                : (message.username ? `@${message.username}` : `@Usuário Teste`);
            const sampleGroup = platform === "discord"
                ? (message.raw?.guild?.name || "Servidor de Demonstração")
                : (message.chatType === "group" ? "Grupo de Demonstração" : "Servidor de Demonstração");

            const previewText = formatWelcomeText(currentConfig.text, {
                user: sampleUser,
                group: sampleGroup,
                count: 100
            });

            const testHeader = `🧪 *[DEMONSTRAÇÃO / TESTE DE BOAS-VINDAS]*\n\n`;

            if (currentConfig.mode === "banner") {
                try {
                    const banner = await createWelcomeBanner({
                        platform,
                        config: currentConfig,
                        memberId: String(message.userId),
                        memberName: message.displayName || message.username || String(message.userId),
                        groupName: message.groupName || sampleGroup,
                        memberCount: Number(message.raw?.guild?.memberCount) || 100,
                        raw: message.raw,
                        ctx: platform === "telegram" ? message.raw : null,
                        sock: platform === "whatsapp" ? global.whatsappSock : null,
                        chatId: message.chatId,
                        avatarUrl: platform === "discord"
                            ? message.raw?.author?.displayAvatarURL?.({ extension: "png", size: 256 })
                            : null
                    });
                    const fullCaption = `${testHeader}${previewText}`;
                    const captionLimit = platform === "discord" ? 4096 : 1024;
                    const caption = fullCaption.length <= captionLimit ? fullCaption : testHeader.trim();
                    await message.replyImg({
                        image: banner,
                        caption,
                        ...(platform === "telegram" ? { parse_mode: "Markdown" } : {}),
                        ...(platform === "whatsapp" ? { mentions: [String(message.userId)] } : {})
                    });
                    if (caption !== fullCaption) {
                        return message.reply({ text: fullCaption });
                    }
                    return;
                } catch (err) {
                    console.error("[welcome test] Erro ao gerar preview do banner:", err);
                    return message.reply({ text: "❌ Não foi possível gerar a prévia do banner de boas-vindas." });
                }
            }

            if (currentConfig.mode === "media" && currentConfig.media?.url) {
                const isVideo = currentConfig.media.type === "video";
                const replyMedia = isVideo ? message.replyVideo : message.replyImg;
                if (typeof replyMedia === "function") {
                    try {
                        return await replyMedia.call(message, {
                            url: currentConfig.media.url,
                            caption: `${testHeader}${previewText}`
                        });
                    } catch (err) {
                        console.error("[welcome test] Erro ao enviar preview de mídia:", err);
                    }
                }
            }

            return message.reply({ text: `${testHeader}${previewText}` });
        }

        // Subcomando inválido
        return message.reply({ text: helpText(message) });
    }
};

// ─────────────────────────────────────────────────────────────
//  FUNÇÕES DE RESPOSTA FORMATADA (AJUDA E STATUS DETALHADOS)
// ─────────────────────────────────────────────────────────────

function _status(message, cfg) {
    const plat = message.platform;

    let header = `👋 *SISTEMA DE BOAS-VINDAS — STATUS*`;
    if (plat === "discord") header = `🎮 *SISTEMA DE BOAS-VINDAS (Discord) — STATUS*`;
    else if (plat === "whatsapp") header = `📱 *SISTEMA DE BOAS-VINDAS (WhatsApp) — STATUS*`;
    else if (plat === "telegram") header = `✈️ *SISTEMA DE BOAS-VINDAS (Telegram) — STATUS*`;

    const statusIcon = cfg.enabled ? "✅ ATIVADO" : "🔕 DESATIVADO";
    const modeTxt = cfg.mode === "media"
        ? "🖼️ Mídia + Texto"
        : cfg.mode === "banner" ? "🎨 Banner de boas-vindas" : "📝 Apenas Texto";
    const msgTxt = cfg.text ? `"${cfg.text}"` : "(mensagem padrão)";

    let mediaTxt = "Nenhuma mídia vinculada";
    if (cfg.media?.url) {
        const typeLabel = (cfg.media.type || "foto").toUpperCase();
        const isWeb = String(cfg.media.url).startsWith("http://") || String(cfg.media.url).startsWith("https://");
        if (isWeb) {
            mediaTxt = `\n     • Link: ${cfg.media.url}\n     • Tipo: ${typeLabel}\n     ⚠️ *Aviso de Mídia Expirável:* Esta mídia foi configurada com um link web antigo que pode expirar. Recomendamos redefinir a mídia enviando a imagem diretamente com \`${message.prefix}welcome media\` para salvá-la permanentemente no bot!`;
        } else {
            mediaTxt = `\n     • Arquivo: \`${path.basename(cfg.media.url)}\`\n     • Tipo: ${typeLabel}\n     💾 *Armazenamento:* Disco Local Permanente (não expira)`;
        }
    }

    let platRules = "";
    if (plat === "discord") {
        platRules = `\nℹ️ *Escopo Discord:* REGRA DE CANAL ÚNICO. Apenas 1 canal ativo por servidor.`;
    } else if (plat === "telegram") {
        platRules = `\nℹ️ *Escopo Telegram:* Ativo no tópico/chat atual (${message.threadId ? "Tópico ID: " + message.threadId : "Chat Principal"}).`;
    } else if (plat === "whatsapp") {
        platRules = `\nℹ️ *Escopo WhatsApp:* Ativo apenas no Grupo (${message.chatId}).`;
    }

    return (
`${header}

📌 *ESTADO E CONFIGURAÇÕES:*
  • *Estado:*           ${statusIcon}
  • *Modo de Envio:*    ${modeTxt}
  • *Mensagem:*         ${msgTxt}
  • *Mídia Anexada:*    ${mediaTxt}${platRules}

⚙️ *VARIÁVEIS NO TEXTO:*
  • \`{user}\` / \`{mention}\` → Novo membro
  • \`{group}\` / \`{server}\` → Grupo ou Servidor
  • \`{count}\` / \`{members}\` → Total de membros

💡 Para alterar as configurações, use \`${message.prefix}welcome help\`.`
    );
}
