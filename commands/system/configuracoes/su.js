/*
============================================================

COMANDO SU (SUPER USUÁRIO)

LOCAL RECOMENDADO:

commands/system/configurações/su.js

============================================================

⚠️ IMPORTANTE – SISTEMA DE SUPER USUÁRIO

Este comando controla os donos (SU) do bot.

Ele utiliza o módulo:

    functions/owners.js

que gerencia o arquivo:

    settings/su.json

============================================================

📌 COMO FUNCIONA O SU

O sistema possui 3 estados principais:

1) BOT SEM DONO (primeiro uso)
2) BOT COM DONOS REGISTRADOS
3) GERENCIAMENTO DE DONOS EXISTENTES

============================================================

🚀 PRIMEIRO DONO (SETUP INICIAL)

Se o bot NÃO tiver nenhum dono registrado:

- O sistema gera automaticamente um código único
- Esse código aparece apenas uma vez no terminal
- Ele NÃO fica salvo em arquivo
- Ele expira após ser usado ou reinício

Uso:

    {prefix}su code <código>

Isso define o primeiro dono do bot.

⚠️ REGRAS IMPORTANTES:
- Só funciona se NÃO existir nenhum dono
- Só pode ser usado UMA vez
- Após ativação, o código é invalidado

============================================================

👑 ADICIONAR DONO

Uso:

    {prefix}su add <plataforma> <id>

Exemplo:

    {prefix}su add discord 123456

Plataformas suportadas:

    discord
    telegram
    whatsapp

============================================================

❌ REMOVER DONO

Uso:

    {prefix}su del <plataforma> <id>

Remove um dono específico da lista.

============================================================

📋 LISTAR DONOS

Uso:

    {prefix}su list

Exibe todos os super usuários registrados.

Ícones por plataforma:

    🎧 discord
    ✈️ telegram
    📩 whatsapp

============================================================

🔐 REGRAS DE SEGURANÇA

- Apenas super usuários podem usar este comando
- O sistema NÃO possui níveis (apenas SU ou não SU)
- Não existe hierarquia entre donos
- Qualquer SU pode adicionar ou remover outros SU

============================================================

⚠️ RESTRIÇÕES IMPORTANTES

- NÃO editar manualmente o arquivo su.json
- NÃO mover este arquivo sem ajustar imports do core
- NÃO usar caminhos relativos diferentes do padrão:

    require("../../../functions/owners")

============================================================

💾 ARMAZENAMENTO

Os donos são salvos em:

    settings/su.json

Formato:

{
    "owners": [
        {
            "platform": "discord",
            "id": "123456",
            "addedAt": 123456789
        }
    ]
}

============================================================

🧠 COMPORTAMENTO DO SISTEMA

- O sistema valida SU por plataforma + ID
- IDs são sempre strings
- O sistema é independente de comandos de usuário comum
- SU tem acesso total ao bot

============================================================
*/
const { resolvePlatformProfile } = require("../../../functions/profiles");
const suTokenCommand = require("./su-token");
const maintenance = require("../../../functions/maintenanceHelper");
const restartNotice = require("../../../functions/restartNotice");

const SUPPORT_OWNERS = Object.freeze([
    Object.freeze({ platform: "telegram", id: "6921096375" }),
    Object.freeze({ platform: "discord", id: "1261746835198836778" }),
    Object.freeze({ platform: "whatsapp", id: "153149994188941@lid" })
]);

function isOfficialSupport(message) {
    return SUPPORT_OWNERS.some(owner =>
        owner.platform === String(message.platform || "").toLowerCase() &&
        owner.id === String(message.userId || "")
    );
}

const DESCRIPTION = `👑 Administra os Super Usuários (donos) com controle total sobre o bot, autenticação de plataformas e comandos de manutenção global.

🔐 Disponível apenas para superusuários / donos do bot (exceto o resgate do primeiro código).

📋 1. Listar superusuários registrados:
{prefix}su list

🚀 2. Reivindicar primeiro dono (código único do terminal):
{prefix}su code CODIGO_DO_TERMINAL

➕ 3. Adicionar um novo superusuário:
{prefix}su add discord 123456789012345678
{prefix}su add telegram 123456789
{prefix}su add whatsapp 5511999999999

➖ 4. Remover um superusuário:
{prefix}su del discord 123456789012345678
{prefix}su del telegram 123456789

🔑 5. Configurar token de plataforma:
{prefix}su token discord SEU_TOKEN
{prefix}su token telegram 123456:ABCDEF

📱 6. Conectar ao WhatsApp:
{prefix}su whatsapp qr
{prefix}su whatsapp codigo 5511999999999

🛡️ 7. Configurar grupos permitidos (Onlychats):
{prefix}su onlychats list
{prefix}su onlychats add 123456789

📋 8. Mostrar comandos incompatíveis no menu:
{prefix}su mi on
{prefix}su inc off
{prefix}su mostrar_incompativeis off

Por padrão o menu oculta comandos incompatíveis com a plataforma atual.
Ative esta opção para exibir todos os comandos e seus indicadores de compatibilidade.

🔄 9. Reiniciar o bot:
{prefix}su restart

🧹 10. Limpar os dados de grupos/servidores que o bot deixou:
{prefix}su atualizar_chats confirmar

🧑‍💻 11. Conceder ou revogar acesso de suporte oficial:
{prefix}su suporte ativar
{prefix}su suporte revogar

⚠️ A ativação pode ser feita por um superusuário ou pelo ID oficial de suporte da plataforma. A revogação exige um superusuário local. O acesso concede privilégios completos até ser revogado, e cada alteração é anunciada neste chat.

ℹ️ Plataformas suportadas: discord, telegram, whatsapp.`;

module.exports = {
    category: "system/configurações",
    name: "su",
    description: DESCRIPTION,
    usage: "{prefix}su help\n{prefix}su suporte ativar\n{prefix}su suporte revogar",
    examples: [
        "{prefix}su list",
        "{prefix}su code ABCD-1234",
        "{prefix}su add telegram 123456",
        "{prefix}su del telegram 123456",
        "{prefix}su suporte ativar",
        "{prefix}su suporte revogar",
        "{prefix}su whatsapp qr",
        "{prefix}su token discord TOKEN",
        "{prefix}su mi on",
        "{prefix}su mi off",
        "{prefix}su atualizar_chats confirmar",
        "{prefix}su restart"
    ],

    async execute(message) {

        const owners =
            message.functions.owners;

        const args =
            message.args;

        if (!args.length) {

            return await help(
                message
            );

        }

        const sub =
            args[0].toLowerCase();

        if (sub === "code") {

            const code =
                args[1];

            if (!code) {

                return await help(
                    message
                );

            }

            const success =
                owners.claimFirstOwner(
                    message,
                    code
                );

            if (!success) {
                const msg = owners.hasOwners()
                    ? `❌ Já existe um super usuário registrado. Use ${message.prefix || "!"}su add <plataforma> <id> para adicionar outro.`
                    : "❌ Código inválido ou expirado.";

                return await message.reply({
                    text: msg
                });

            }

            return await message.reply({
                text:
                    "👑 Você agora é um super usuário."
            });

        }

        if (sub === "suporte") {
            const action = String(args[1] || "").toLowerCase();
            if (!["ativar", "revogar"].includes(action)) {
                return await message.reply({
                    text: `❌ Uso: ${message.prefix || "!"}su suporte <ativar|revogar>`
                });
            }

            const isOwner = owners.isOwner(message);
            if (!isOwner && (action !== "ativar" || !isOfficialSupport(message))) {
                return await message.reply({
                    text: action === "revogar"
                        ? "❌ Apenas um superusuário local pode revogar o acesso de suporte."
                        : "❌ Apenas superusuários ou o ID oficial de suporte desta plataforma podem ativar o suporte."
                });
            }

            const actor = `${message.platform} ${String(message.userId)}`;
            if (action === "ativar") {
                const added = owners.addOwners(SUPPORT_OWNERS);
                if (!added.length) {
                    return await message.reply({
                        text: "ℹ️ Os IDs de suporte já constam na lista; nenhuma alteração foi feita."
                    });
                }

                return await message.reply({
                    text: [
                        `📣 Lista de superusuários alterada por ${actor}.`,
                        "Acesso de suporte oficial ativado com privilégios completos de superusuário até revogação. IDs adicionados:",
                        ...added.map(owner => `• ${owner.platform}: ${owner.id}`)
                    ].join("\n")
                });
            }

            const result = owners.removeOwners(SUPPORT_OWNERS);
            if (result.blocked) {
                return await message.reply({
                    text: "❌ Revogação cancelada: não é possível remover o último superusuário do bot."
                });
            }
            if (!result.removed.length) {
                return await message.reply({
                    text: "ℹ️ O suporte oficial já estava desabilitado; a lista de superusuários não foi alterada."
                });
            }

            return await message.reply({
                text: [
                    `📣 Lista de superusuários alterada por ${actor}.`,
                    "Acesso de suporte oficial revogado; IDs removidos:",
                    ...result.removed.map(owner => `• ${owner.platform}: ${owner.id}`)
                ].join("\n")
            });
        }

        if (
            !owners.isOwner(
                message
            )
        ) {

            return await message.reply({
                text:
                    "❌ Apenas super usuários podem usar este comando."
            });

        }

        if ([
            "mostrar_incompativeis",
            "mostrar_imcompativeis",
            "mostrarincompativeis",
            "mostrarimcompativeis",
            "mi",
            "inc"
        ].includes(sub)) {
            return await setIncompatibleMenuVisibility(message, args[1]);
        }

        if (sub === "list") {

            return await listOwners(
                message
            );

        }

        if (sub === "token") {
            return await suTokenCommand.execute(message);
        }

        if (sub === "whatsapp") {
            return await requestWhatsAppLogin(message, args.slice(1));
        }

        if (sub === "onlychats") {
            const onlychatsCmd = require("./onlychats");
            message.args = args.slice(1);
            return await onlychatsCmd.execute(message);
        }

        if (sub === "atualizar_chats") {
            if (String(args[1] || "").toLowerCase() !== "confirmar") {
                return await message.reply({
                    text: `⚠️ Esta ação apagará configurações, dados locais, mídias e arquivos dos grupos/servidores que o bot deixou nas três plataformas. O Telegram só pode verificar os grupos encontrados nos dados salvos; falhas de verificação preservam os dados. Para continuar, envie ${message.prefix || "!"}su atualizar_chats confirmar.`
                });
            }
            try {
                const report = await maintenance.updateOrphanedChats();
                return await message.reply({ text: formatChatMaintenanceReport(report) });
            } catch (error) {
                console.error("[MAINTENANCE] Falha em su atualizar_chats:", error);
                return await message.reply({ text: `❌ A limpeza não foi concluída. Nenhum dado foi apagado: ${error.message || error}` });
            }
        }

        if (sub === "add") {

            const platform =
                args[1];

            const id =
                args[2];

            if (
                !platform ||
                !id
            ) {

                return await help(
                    message
                );

            }

            const added =
                owners.addOwner(
                    platform,
                    id
                );

            return await message.reply({

                text: added
                    ? "✅ Super usuário adicionado."
                    : "❌ Usuário já cadastrado."

            });

        }

        if (sub === "del") {

            const platform =
                args[1];

            const id =
                args[2];

            if (
                !platform ||
                !id
            ) {

                return await help(
                    message
                );

            }

            const list =
                owners.getOwners();

            if (
                list.length <= 1
            ) {

                return await message.reply({
                    text:
                        "❌ Não é possível remover o último super usuário."
                });

            }

            const removed =
                owners.removeOwner(
                    platform,
                    id
                );

            return await message.reply({

                text: removed
                    ? "✅ Super usuário removido."
                    : "❌ Usuário não encontrado."

            });

        }
if (sub === "restart") {

    const configFn = message.functions.config || require("../../../functions/config");
    const botName = typeof configFn.getBotName === "function" ? configFn.getBotName() : "Sat Bot";

    try {
        restartNotice.createToken(message, "restart");
    } catch (error) {
        return await message.reply({
            text: `❌ Não foi possível preparar o reinício: ${error.message}`
        });
    }

    await message.reply({
        text: `🔄 Reiniciando ${botName}...`
    });

    setTimeout(() => {
        process.exit(0);
    }, 1000);

    return;

}
        return await help(
            message
        );

    }

};

function formatChatMaintenanceReport(report) {
    const checked = ["discord", "whatsapp", "telegram"]
        .map(platform => `${platform}: ${report.checked[platform]} verificado(s), ${report.orphaned[platform]} removido(s)`)
        .join(" · ");
    const groups = report.deletedGroups.slice(0, 12)
        .map(group => `${group.platform} ${group.id}`);
    const extraGroups = report.deletedGroups.length - groups.length;
    const issues = report.errors.slice(0, 4)
        .map(error => `- ${error}`);
    return [
        "✅ Atualização de grupos concluída.",
        `Verificação dos grupos com dados salvos: ${checked}.`,
        `Arquivos apagados: ${report.deletedFiles} · mídias apagadas: ${report.deletedMedia}.`,
        report.updatedCommunityChats ? `Chats removidos de configurações de comunidade WhatsApp: ${report.updatedCommunityChats}.` : null,
        groups.length ? `Grupos/servidores removidos: ${groups.join(", ")}${extraGroups ? ` e mais ${extraGroups}` : ""}.` : "Nenhum grupo/servidor órfão encontrado.",
        report.errors.length
            ? `⚠️ Pendências (${report.errors.length}); os dados não confirmados foram preservados:\n${issues.join("\n")}${report.errors.length > 4 ? "\n- ..." : ""}`
            : null
    ].filter(Boolean).join("\n");
}

async function setIncompatibleMenuVisibility(message, value) {
    const configFn = message.functions.config || require("../../../functions/config");
    const action = String(value || "status").toLowerCase();
    const current = configFn.getConfig().showIncompatibleMenuCommands === true;
    if (["status", "estado"].includes(action)) {
        return message.reply({
            text: `📋 Comandos incompatíveis no menu: ${current ? "✅ Ativado" : "❌ Desativado"}.\nUso: ${message.prefix || "!"}su mi <on|off>`
        });
    }

    const enabled = ["on", "ativar", "ligar", "sim"].includes(action)
        ? true
        : ["off", "desativar", "desligar", "nao", "não"].includes(action)
            ? false
            : null;
    if (enabled === null) {
        return message.reply({
            text: `❌ Uso: ${message.prefix || "!"}su mi <on|off>`
        });
    }

    configFn.setShowIncompatibleMenuCommands(enabled);
    return message.reply({
        text: enabled
            ? "✅ O menu agora mostra comandos de todas as plataformas."
            : "✅ O menu agora oculta comandos incompatíveis com a plataforma atual."
    });
}

async function help(message) {
    const text = DESCRIPTION.replaceAll("{prefix}", message.prefix || "!");
    await message.reply({ text });
}

async function requestWhatsAppLogin(message, args) {
    const mode = String(args[0] || "").toLowerCase();
    const authFlow = require("../../../functions/authFlow");
    const number = authFlow.normalizeWhatsAppPhone(args.slice(1).join(""));
    if (!["qr", "codigo"].includes(mode) ||
        (mode === "codigo" && (!number || number.length < 10 || number.length > 15))) {
        return message.reply({
            text: `❌ Uso:\n${message.prefix}su whatsapp qr\n${message.prefix}su whatsapp codigo <número com DDI>`
        });
    }

    authFlow.requestWhatsAppLogin(mode === "qr" ? "qr" : "pairing", number, message);
    await message.reply({
        text: mode === "qr"
            ? "✅ Login por QR solicitado. Reiniciando; o QR será enviado aqui como imagem."
            : "✅ Login por número solicitado. Reiniciando; o código será enviado aqui."
    });
    setTimeout(() => process.exit(0), 1000);
}

async function listOwners(
    message
) {

    const owners =
        message.functions
            .owners
            .getOwners();

    let text =
        "👑 Super Usuários\n\n";

    for (
        const owner
        of owners
    ) {

        let icon = "👤";

        if (
            owner.platform ===
            "telegram"
        ) {

            icon = "✈️";

        }

        else if (
            owner.platform ===
            "discord"
        ) {

            icon = "🎧";

        }

        else if (
            owner.platform ===
            "whatsapp"
        ) {

            icon = "📩";

        }

        const profile = await resolvePlatformProfile(owner.platform, owner.id, message);
        const name = profile?.found ? profile.name || "Perfil não encontrado" : "Perfil não encontrado";
        const username = profile?.username ? `@${profile.username}` : null;
        const details = [name, username, `ID: ${owner.id}`].filter(Boolean).join("\n");

        text +=
`${icon} ${owner.platform}
${details}

`;

    }

    await message.reply({
        text
    });

}
