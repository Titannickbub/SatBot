const DESCRIPTION = `⚙️ Gerencia as configurações globais do bot em todas as plataformas.

🔐 Disponível apenas para superusuários / donos do bot.

📋 1. Consulte o status atual:
{prefix}config status

Exibe o prefixo, o estado de cada plataforma, canais de upload, configurações de sticker e Anti-PV.

✏️ 2. Altere o prefixo de comandos:
{prefix}config prefix <símbolo>
{prefix}config prefix !
{prefix}config prefix #
{prefix}config prefix sat!

O prefixo pode ter mais de um caractere, mas não pode conter espaços. A alteração exige reinicialização.

🌐 3. Ative ou desative plataformas:
{prefix}config plataforma <nome> <on|off>
{prefix}config plataforma whatsapp off
{prefix}config plataforma telegram on
{prefix}config plataforma discord disable

📤 4. Configure o canal fixo de uploads de mídia:
{prefix}config setuploads <discord|telegram> <id|none>
{prefix}config setuploads discord 1532068325771972798

Define ou remove o canal/chat fixo para onde o bot enviará uploads. Use none para remover.

⏱️ 5. Configure o tempo de aquecimento inicial:
{prefix}config ignoreinitial <tempo>
{prefix}config ignoreinitial 30s
{prefix}config ignoreinitial 2m

Define quanto tempo o bot ignora mensagens antigas ao iniciar. Aceita s (segundos), m (minutos) e h (horas). Padrão: 30s.

🎨 6. Configure as figurinhas (stickers):
{prefix}config sticker
{prefix}config sticker pack <nome do pacote>
{prefix}config sticker autor <nome do autor>
{prefix}config sticker descricao <texto>
{prefix}config sticker <nome do pacote> | <autor>

Define o nome do pacote, o autor e a descrição gravados nos metadados das figurinhas do WhatsApp.

🛡️ 7. Gerencie o Anti-PV (alias):
{prefix}config antipv status
{prefix}config antipv on
{prefix}config antipv off
{prefix}config antipv mode reply
{prefix}config antipv msg <texto>

Alias de compatibilidade para o comando dedicado {prefix}antipv. Consulte {prefix}antipv para a documentação completa.

🔒 8. Restrinja chats permitidos:
{prefix}config onlychats

Alias de compatibilidade para o comando dedicado {prefix}onlychats.

🌐 9. Configure o fuso horário (timezone):
{prefix}config fuso status
{prefix}config fuso America/Sao_Paulo
{prefix}config fuso Europe/Lisbon

Alias para o comando dedicado {prefix}fuso.`;

module.exports = {
    category: "system/configurações",
    platformSupport: {
        whatsapp: "partial",
        telegram: "partial",
        discord: "partial"
    },

    name: "config",
    description: DESCRIPTION,
    usage: "{prefix}config",
    examples: [
        "{prefix}config status",
        "{prefix}config prefix #",
        "{prefix}config fuso America/Sao_Paulo",
        "{prefix}config fuso Europe/Lisbon",
        "{prefix}config plataforma telegram off",
        "{prefix}config setuploads discord 1532068325771972798",
        "{prefix}config ignoreinitial 30s",
        "{prefix}config sticker pack MeuPack",
        "{prefix}config sticker autor SatBot",
        "{prefix}config antipv status",
        "{prefix}config antipv on",
        "{prefix}config onlychats"
    ],

    async execute(message) {

        const owners =
            message.functions.owners;

        const config =
            message.functions.config;

        if (
            !owners.isOwner(
                message
            )
        ) {

            return await message.reply({
                text:
                    "❌ Apenas Super Usuários podem usar este comando."
            });

        }

        const args =
            message.args;

        if (!args.length) {

            return await ajuda(
                message
            );

        }

        const action =
            args[0]
                .toLowerCase();

        if (
            action === "status"
        ) {

            return await status(
                message
            );

        }

        if (
            action === "prefix"
        ) {

            return await alterarPrefixo(
                message,
                args[1]
            );

        }

        if (
            action ===
            "plataforma"
        ) {

            return await alterarPlataforma(
                message,
                args[1],
                args[2]
            );

        }

        if (
            action ===
            "setuploads"
        ) {

            return await alterarUploadChannel(
                message,
                args[1],
                args[2]
            );

        }

        if (
            action === "ignoreinitial" ||
            action === "warmup" ||
            action === "tempoinicial"
        ) {

            return await alterarIgnoreInitial(
                message,
                args[1]
            );

        }

        if (
            action === "antipv"
        ) {

            const antipvCommand = require("./antipv");
            message.args = args.slice(1);
            return await antipvCommand.execute(message);

        }

        if (action === "onlychats") {
            const onlychatsCmd = require("./onlychats");
            message.args = args.slice(1);
            return await onlychatsCmd.execute(message);
        }

        if (
            action === "fuso" ||
            action === "timezone" ||
            action === "setfuso" ||
            action === "fuso_horario" ||
            action === "fusohorario"
        ) {
            const fusoCommand = require("./fuso");
            message.args = args.slice(1);
            return await fusoCommand.execute(message);
        }

        if (
            action === "sticker" ||
            action === "stickers" ||
            action === "figurinha" ||
            action === "figurinhas"
        ) {
            return await alterarStickerConfig(
                message,
                args.slice(1)
            );
        }

        return await ajuda(
            message
        );

    }

};

async function ajuda(
    message
) {

    await message.reply({
        text: DESCRIPTION.replaceAll("{prefix}", message.prefix || "!")
    });

}


async function status(
    message
) {

    const configFn = message.functions.config;
    const config = configFn.getConfig();

    const icons = {

        whatsapp:
            "📩",

        telegram:
            "✈️",

        discord:
            "🎧"

    };

    const warmupSeconds = config.ignoreInitialSeconds !== undefined ? config.ignoreInitialSeconds : 30;
    const warmupDisplay = typeof configFn.formatTimeString === "function"
        ? configFn.formatTimeString(warmupSeconds)
        : `${warmupSeconds}s`;

    const botName = typeof configFn.getBotName === "function" ? configFn.getBotName() : "Sat Bot";
    const timezone = typeof configFn.getTimezone === "function" ? configFn.getTimezone() : (config.timezone || "America/Sao_Paulo");
    let timezoneDisplay = timezone;
    try {
        const sampleTime = new Intl.DateTimeFormat("pt-BR", {
            timeZone: timezone,
            timeZoneName: "shortOffset",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            day: "2-digit",
            month: "2-digit",
            year: "numeric"
        }).format(new Date());
        timezoneDisplay = `${timezone} (${sampleTime})`;
    } catch {
        timezoneDisplay = timezone;
    }

    let text =

        `⚙️ Configurações

Nome do Bot:
${botName}

Prefixo:
${config.prefix}

Fuso Horário:
🌐 ${timezoneDisplay}

Tempo Inicial (Warmup):
${warmupDisplay}

Plataformas

`;

    for (
        const platform
        of Object.keys(
            config.platforms
        )
    ) {

        const icon =
            icons[
            platform
            ] || "🔹";

        text +=

            `${icon} ${platform}: ${config.platforms[
                platform
            ]
                ? "ON"
                : "OFF"
            }\n`;

    }

    const uploads = config.uploads || {};

    // Determina o provedor ativo com base na configuração e disponibilidade
    let activeProvider = "💾 Local (disco)";
    let activeProviderHint = "Configure com !config setuploads para usar nuvem.";
    if (uploads.discordChannelId && global.discordClient) {
        activeProvider = `☁️ Discord CDN (canal ${uploads.discordChannelId})`;
        activeProviderHint = "Todas as plataformas usarão este canal para uploads.";
    } else if (uploads.telegramChatId) {
        activeProvider = `☁️ Telegram (chat ${uploads.telegramChatId})`;
        activeProviderHint = "Todas as plataformas usarão este chat para uploads.";
    } else if (uploads.discordChannelId) {
        activeProvider = `⚠️ Discord configurado, mas offline (canal ${uploads.discordChannelId})`;
        activeProviderHint = "Discord está offline — usando disco local como fallback.";
    }

    text += `\nUploads de Mídia\n`;
    text += `  • Provedor ativo: ${activeProvider}\n`;
    text += `  • Discord: ${uploads.discordChannelId || "não configurado"}\n`;
    text += `  • Telegram: ${uploads.telegramChatId || "não configurado"}\n`;
    text += `  ℹ️ ${activeProviderHint}\n`;

    const fallbackBotName = typeof configFn.getBotName === "function" ? configFn.getBotName() : "Sat Bot";
    const stickerCfg = typeof configFn.getStickerConfig === "function"
        ? configFn.getStickerConfig()
        : { packName: fallbackBotName, authorName: fallbackBotName };
    text += `\n🎨 Figurinhas (Stickers)\n`;
    text += `  • Pacote (Pack): ${stickerCfg.packName}\n`;
    text += `  • Autor (Publisher): ${stickerCfg.authorName}\n`;
    text += `  • Descrição: ${stickerCfg.description}\n`;

    const antipv = message.functions.config.getAntiPVConfig ? message.functions.config.getAntiPVConfig() : {};
    text += `\n🔒 Anti-PV\n`;
    text += `  • Estado: ${antipv.enabled ? "Ativado (ON)" : "Desativado (OFF)"}\n`;
    text += `  • Modo: ${antipv.mode || "ignore"}\n`;
    text += `  • Comandos Liberados: ${antipv.commandWhitelist?.length ? antipv.commandWhitelist.join(", ") : "Nenhum"}\n`;
    text += `  • Usuários Liberados: ${antipv.userWhitelist?.length ? antipv.userWhitelist.length + " usuário(s)" : "Nenhum"}\n`;

    text +=

        `\n⚠️ Reinicie ${botName} para aplicar alterações.`;

    await message.reply({
        text
    });

}

async function alterarStickerConfig(message, subArgs) {
    const configFn = message.functions.config;
    if (!configFn || typeof configFn.getStickerConfig !== "function") {
        return await message.reply({ text: "❌ Módulo de configuração não disponível." });
    }

    if (!subArgs || !subArgs.length) {
        const cfg = configFn.getStickerConfig();
        return await message.reply({
            text: `🎨 *Configuração de Figurinhas (Stickers)*\n\n` +
                  `📦 *Nome do Pacote (Pack):* ${cfg.packName}\n` +
                  `👤 *Autor (Publisher):* ${cfg.authorName}\n` +
                  `📝 *Descrição:* ${cfg.description || "Nenhuma"}\n\n` +
                  `✨ *Placeholders suportados:*\n` +
                  `• \`{user}\` - Nome do usuário que fez a figurinha\n` +
                  `• \`{n_user}\` - Número do usuário (quando aplicável)\n` +
                  `• \`{name_bot}\` - Nome configurado do bot\n` +
                  `• \`{n_bot}\` - Número conectado ao bot\n` +
                  `• \`{namechat}\` - Número do grupo que gerou a figurinha\n\n` +
                  `⚙️ *Como alterar:*\n` +
                  `• \`${message.prefix}config sticker pack <nome>\`\n` +
                  `• \`${message.prefix}config sticker autor <nome>\`\n` +
                  `• \`${message.prefix}config sticker descricao <texto>\`\n` +
                  `• \`${message.prefix}config sticker <nome do pacote> | <autor>\`\n` +
                  `• \`${message.prefix}config sticker reset\` (restaura padrão)`
        });
    }

    const sub = subArgs[0].toLowerCase();
    let restText = "";
    if (typeof message.getArgText === "function") {
        restText = message.getArgText(2);
    }
    if (!restText && subArgs.length > 1) {
        restText = subArgs.slice(1).join(" ");
    }
    restText = String(restText || "")
        .replace(/\r\n/g, "\n")
        .replace(/\r/g, "\n")
        .replace(/\\r\\n/g, "\n")
        .replace(/\\n/g, "\n")
        .trim();

    if (sub === "pack" || sub === "pacote") {
        if (!restText) {
            return await message.reply({ text: `❌ Informe o nome do pacote.\nExemplo: \`${message.prefix}config sticker pack Meus Stickers\`` });
        }
        const updated = configFn.setStickerPack(restText);
        return await message.reply({ text: `✅ Nome do pacote de figurinhas atualizado para:\n*${updated.packName}*` });
    }

    if (sub === "author" || sub === "autor" || sub === "publisher") {
        if (!restText) {
            return await message.reply({ text: `❌ Informe o nome do autor.\nExemplo: \`${message.prefix}config sticker autor Meu Nome\`` });
        }
        const updated = configFn.setStickerAuthor(restText);
        return await message.reply({ text: `✅ Autor das figurinhas atualizado para:\n*${updated.authorName}*` });
    }

    if (sub === "description" || sub === "descricao" || sub === "descrição" || sub === "desc") {
        if (!restText) {
            return await message.reply({
                text: `❌ Informe a descrição das figurinhas.\nExemplo: \`${message.prefix}config sticker descricao venha pro SatBot\nhttps://titannickbub.neocities.org/\``
            });
        }
        const updated = configFn.setStickerDescription(restText);
        return await message.reply({ text: `✅ Descrição das figurinhas atualizada para:\n*${updated.description}*` });
    }

    if (sub === "reset" || sub === "padrao") {
        const botName = typeof configFn.getBotName === "function" ? configFn.getBotName() : "Sat Bot";
        const updated = configFn.setStickerConfig(botName, botName, "");
        return await message.reply({ text: `✅ Configuração de figurinhas restaurada:\n📦 Pacote: *${updated.packName}*\n👤 Autor: *${updated.authorName}*\n📝 Descrição: *${updated.description}*` });
    }

    let fullText = "";
    if (typeof message.getArgText === "function") {
        fullText = message.getArgText(1);
    }
    if (!fullText) {
        fullText = subArgs.join(" ");
    }
    fullText = String(fullText || "")
        .replace(/\r\n/g, "\n")
        .replace(/\r/g, "\n")
        .replace(/\\r\\n/g, "\n")
        .replace(/\\n/g, "\n")
        .trim();

    if (fullText.includes("|") || fullText.includes(",")) {
        const separator = fullText.includes("|") ? "|" : ",";
        const parts = fullText.split(separator).map(s => s.trim());
        const packName = parts[0];
        const authorName = parts.slice(1).join(separator).trim();

        if (packName && authorName) {
            const updated = configFn.setStickerConfig(packName, authorName);
            return await message.reply({
                text: `✅ Configuração de figurinhas atualizada!\n📦 Pacote: *${updated.packName}*\n👤 Autor: *${updated.authorName}*`
            });
        }
    }

    return await message.reply({
        text: `❌ Subcomando inválido.\n\n` +
              `Uso:\n` +
              `• \`${message.prefix}config sticker pack <nome>\`\n` +
              `• \`${message.prefix}config sticker autor <nome>\`\n` +
              `• \`${message.prefix}config sticker descricao <texto>\`\n` +
              `• \`${message.prefix}config sticker <nome do pacote> | <autor>\``
    });
}

async function alterarIgnoreInitial(message, timeStr) {
    if (!timeStr) {
        return await message.reply({
            text: "❌ Informe o tempo desejado.\n\nExemplos:\n- !config ignoreinitial 30s\n- !config ignoreinitial 5m\n- !config ignoreinitial 1h\n- !config ignoreinitial 0"
        });
    }

    const configFn = message.functions.config;
    const parsedSec = typeof configFn.parseTimeString === "function"
        ? configFn.parseTimeString(timeStr)
        : parseInt(timeStr, 10);

    if (parsedSec === null || isNaN(parsedSec) || parsedSec < 0) {
        return await message.reply({
            text: "❌ Tempo inválido.\n\nUse formatos como *30s* (segundos), *5m* (minutos) ou *1h* (horas)."
        });
    }

    if (configFn && typeof configFn.setIgnoreInitialSeconds === "function") {
        configFn.setIgnoreInitialSeconds(parsedSec);
    }

    const displayTime = typeof configFn.formatTimeString === "function"
        ? configFn.formatTimeString(parsedSec)
        : `${parsedSec}s`;

    return await message.reply({
        text: `✅ Tempo de aquecimento inicial alterado para: *${displayTime}*.\n\n⚠️ Mensagens recebidas no período de aquecimento após ligar o bot serão ignoradas (mas continuarão visíveis no console).`
    });
}

async function gerenciarAntiPV(message, subArgs) {
    const configFn = message.functions.config;
    if (!configFn || typeof configFn.getAntiPVConfig !== "function") {
        return await message.reply({ text: "❌ Módulo de Anti-PV não encontrado em functions.config." });
    }

    const subAction = subArgs[0] ? subArgs[0].toLowerCase() : "status";
    const antipv = configFn.getAntiPVConfig();
    const prefix = message.prefix || "!";

    if (subAction === "status") {
        let txt = `⚙️ Status do Anti-PV\n\n`;
        txt += `• Estado: ${antipv.enabled ? "✅ ATIVADO" : "❌ DESATIVADO"}\n`;
        txt += `• Modo de resposta: ${antipv.mode === "reply" ? "💬 Resposta personalizada" : "🔇 Apenas ignorar"}\n`;
        txt += `• Mensagem: ${antipv.message || "Nenhuma"}\n`;
        txt += `• Mídia salva: ${antipv.media ? (antipv.media.fileName || antipv.media.type || "Salva") : "Nenhuma"}\n`;
        txt += `• Comandos liberados: ${antipv.commandWhitelist.length ? antipv.commandWhitelist.join(", ") : "Nenhum"}\n`;
        txt += `• Usuários liberados: ${antipv.userWhitelist.length ? antipv.userWhitelist.join(", ") : "Nenhum"}\n`;
        return await message.reply({ text: txt });
    }

    if (["on", "enable", "ligar", "1"].includes(subAction)) {
        configFn.setAntiPVEnabled(true);
        return await message.reply({ text: "✅ Anti-PV ativado com sucesso." });
    }

    if (["off", "disable", "desligar", "0"].includes(subAction)) {
        configFn.setAntiPVEnabled(false);
        return await message.reply({ text: "✅ Anti-PV desativado com sucesso." });
    }

    if (subAction === "mode" || subAction === "modo") {
        const targetMode = subArgs[1] ? subArgs[1].toLowerCase() : "";
        if (!["ignore", "reply", "mensagem", "ignorar"].includes(targetMode)) {
            return await message.reply({ text: `❌ Modo inválido. Use:\n- ${prefix}config antipv mode ignore\n- ${prefix}config antipv mode reply` });
        }
        const newMode = configFn.setAntiPVMode(targetMode);
        return await message.reply({ text: `✅ Modo do Anti-PV alterado para: *${newMode === "reply" ? "resposta personalizada (reply)" : "apenas ignorar (ignore)"}*` });
    }

    if (subAction === "msg" || subAction === "mensagem") {
        const textMsg = (message.getArgText ? message.getArgText(2) : subArgs.slice(1).join(" ")).trim();
        if (!textMsg) {
            return await message.reply({ text: "❌ Informe o texto da mensagem personalizada do Anti-PV." });
        }
        configFn.setAntiPVMessage(textMsg);
        return await message.reply({ text: "✅ Mensagem personalizada do Anti-PV atualizada com sucesso." });
    }

    if (subAction === "media" || subAction === "midia") {
        const val = subArgs[1] ? subArgs[1].toLowerCase() : "";
        if (["none", "clear", "remover", "off", "del"].includes(val)) {
            configFn.setAntiPVMedia(null);
            return await message.reply({ text: "✅ Mídia do Anti-PV removida com sucesso." });
        }

        const targetMedia = message.media || message.quoted?.media;
        const api = message.functions?.api || require("../../../functions/api");
        let buffer = null;
        let mimeType = null;
        let fileName = null;

        if (targetMedia && typeof targetMedia.getBuffer === "function") {
            try {
                buffer = await targetMedia.getBuffer();
                mimeType = targetMedia.mimeType;
                fileName = targetMedia.fileName || "media";
            } catch (err) {
                console.error("[CONFIG] Erro ao extrair mídia:", err);
                return await message.reply({ text: "❌ Não foi possível ler a mídia da mensagem. Tente novamente." });
            }
        } else if (subArgs[1] && /^https?:\/\//i.test(subArgs[1])) {
            try {
                buffer = await api.fetchBuffer(subArgs[1]);
                mimeType = "image/png";
                fileName = "media_url";
            } catch (err) {
                console.error("[CONFIG] Erro ao baixar mídia:", err);
                return await message.reply({ text: "❌ Não foi possível baixar a mídia do endereço informado. Confira o link e tente novamente." });
            }
        }

        if (!buffer) {
            return await message.reply({ text: `❌ Nenhuma mídia detectada.\n\nUse este comando enviando uma foto/vídeo/áudio/documento na legenda ou respondendo a uma mídia no chat.` });
        }

        try {
            const savedMedia = configFn.saveAntiPVMediaLocally(buffer, fileName, mimeType);
            configFn.setAntiPVMedia(savedMedia);
            return await message.reply({ text: `✅ Mídia do Anti-PV salva com sucesso nos arquivos internos (${savedMedia.fileName}).` });
        } catch (err) {
            console.error("[CONFIG] Erro ao salvar mídia do Anti-PV:", err);
            return await message.reply({ text: "❌ Não foi possível salvar a mídia do Anti-PV. Tente novamente." });
        }
    }

    if (subAction === "allowcmd" || subAction === "cmdwhitelist") {
        const op = subArgs[1] ? subArgs[1].toLowerCase() : "";
        const cmdName = subArgs[2] ? subArgs[2].toLowerCase().trim() : "";

        if (op === "list") {
            const list = antipv.commandWhitelist || [];
            return await message.reply({ text: `📋 Comandos liberados no Anti-PV:\n${list.length ? list.map(c => `• ${c}`).join("\n") : "Nenhum comando liberado."}` });
        }

        if (op === "add") {
            if (!cmdName) return await message.reply({ text: "❌ Informe o nome do comando." });
            const added = configFn.addAntiPVCommand(cmdName);
            return await message.reply({ text: added ? `✅ Comando *${cmdName}* adicionado à lista branca do Anti-PV.` : `⚠️ Comando *${cmdName}* já estava na lista branca.` });
        }

        if (op === "remove" || op === "del") {
            if (!cmdName) return await message.reply({ text: "❌ Informe o nome do comando." });
            const removed = configFn.removeAntiPVCommand(cmdName);
            return await message.reply({ text: removed ? `✅ Comando *${cmdName}* removido da lista branca do Anti-PV.` : `⚠️ Comando *${cmdName}* não foi encontrado na lista branca.` });
        }

        return await message.reply({ text: `❌ Uso: ${prefix}config antipv allowcmd <add|remove|list> <comando>` });
    }

    if (subAction === "allowuser" || subAction === "userwhitelist") {
        const op = subArgs[1] ? subArgs[1].toLowerCase() : "";
        let targetId = subArgs[2] ? subArgs[2].trim() : "";

        if (message.quoted?.userId) {
            targetId = message.quoted.userId;
        }

        if (op === "list") {
            const list = antipv.userWhitelist || [];
            return await message.reply({ text: `📋 Usuários liberados no Anti-PV:\n${list.length ? list.map(u => `• ${u}`).join("\n") : "Nenhum usuário liberado."}` });
        }

        if (op === "add") {
            if (!targetId) return await message.reply({ text: "❌ Informe o ID ou responda ao usuário." });
            const added = configFn.addAntiPVUser(targetId);
            return await message.reply({ text: added ? `✅ Usuário *${targetId}* adicionado à lista branca do Anti-PV.` : `⚠️ Usuário *${targetId}* já estava na lista branca.` });
        }

        if (op === "remove" || op === "del") {
            if (!targetId) return await message.reply({ text: "❌ Informe o ID ou responda ao usuário." });
            const removed = configFn.removeAntiPVUser(targetId);
            return await message.reply({ text: removed ? `✅ Usuário *${targetId}* removido da lista branca do Anti-PV.` : `⚠️ Usuário *${targetId}* não foi encontrado na lista branca.` });
        }

        return await message.reply({ text: `❌ Uso: ${prefix}config antipv allowuser <add|remove|list> <userId>` });
    }

    return await message.reply({ text: `❌ Opção de antipv inválida. Use status, on, off, mode, msg, media, allowcmd ou allowuser.` });
}

async function alterarPrefixo(
    message,
    prefix
) {

    const configFn = message.functions.config;

    const normalizedPrefix = String(prefix || "").trim();
    if (!normalizedPrefix) {

        return await message.reply({

            text:
                "❌ Informe um prefixo."

        });

    }

    if (/\s/.test(normalizedPrefix)) {

        return await message.reply({

            text:
                "❌ O prefixo não pode conter espaços."

        });

    }

    message.functions
        .config
        .setPrefix(
            normalizedPrefix
        );

    await message.reply({

        text:
            `✅ Prefixo alterado para:

${normalizedPrefix}

⚠️ Reinicie ${typeof configFn.getBotName === "function" ? configFn.getBotName() : "Sat Bot"}.`

    });

}

async function alterarPlataforma(
    message,
    platform,
    value
) {

    const configFn = message.functions.config;

    if (
        !platform ||
        !value
    ) {

        return await message.reply({

            text:
                "❌ Uso inválido."

        });

    }

    platform =
        platform
            .toLowerCase();

    const config =
        message.functions
            .config
            .getConfig();

    if (
        typeof config
            .platforms[
        platform
        ] ===
        "undefined"
    ) {

        return await message.reply({

            text:
                "❌ Plataforma não encontrada."

        });

    }

    value =
        value
            .toLowerCase();

    const enabledValues = [

        "1",
        "true",
        "on",
        "enable",
        "ligar"

    ];

    const disabledValues = [

        "0",
        "false",
        "off",
        "disable",
        "desligar"

    ];

    let state;

    if (
        enabledValues.includes(
            value
        )
    ) {

        state = true;

    } else if (

        disabledValues.includes(
            value
        )

    ) {

        state = false;

    } else {

        return await message.reply({

            text:
                "❌ Valor inválido."

        });

    }

    message.functions
        .config
        .setPlatform(
            platform,
            state
        );

    await message.reply({

        text:

            `✅ Plataforma ${platform} ${state
                ? "ativada"
                : "desativada"
            }.

⚠️ Reinicie ${typeof configFn.getBotName === "function" ? configFn.getBotName() : "Sat Bot"}.`

    });

}

async function alterarUploadChannel(
    message,
    platform,
    channelId
) {
    if (
        !platform
    ) {
        return await message.reply({
            text: "❌ Uso inválido. Informe a plataforma e o ID do canal."
        });
    }

    platform = platform.toLowerCase();
    if (platform !== "discord" && platform !== "telegram") {
        return await message.reply({
            text: "❌ Plataforma inválida. Use discord ou telegram."
        });
    }

    const clearValues = ["clear", "none", "off", "disable", "desabilitar", "null"];
    if (!channelId || clearValues.includes(channelId.toLowerCase())) {
        message.functions.config.setUploadChannel(platform, null);
        return await message.reply({
            text: `✅ Upload por ${platform} foi resetado. O bot voltará a usar o chat atual ou armazenamento local conforme a plataforma.`
        });
    }

    channelId = channelId.trim();
    message.functions.config.setUploadChannel(platform, channelId);
    return await message.reply({
        text: `✅ Canal de uploads definido para ${platform}: ${channelId}`
    });
}