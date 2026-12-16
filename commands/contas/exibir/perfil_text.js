const fs = require("fs");
const path = require("path");
const { resolvePlatformProfile } = require("../../../functions/profiles");
const { fetchBuffer } = require("../../../functions/api");
const economy = require("../../../functions/economy");
const xp = require("../../../functions/xp");
const activity = require("../../../functions/activity");
const marriage = require("../../../functions/marriageService");
const profileCosmetics = require("../../../functions/profileCosmetics");

module.exports = {
    name: "perfil_text",
    aliases: ["perfil-text", "perfiltexto", "profiletext"],
    category: "contas/exibir",
    description: `📄 Exibe a versão em texto do seu perfil no grupo ou servidor atual, acompanhada da sua foto de perfil.

📝 1. Execute o comando dentro de um grupo ou servidor:
{prefix}perfil_text

O bot organiza em blocos os dados principais da conta, economia, progresso, atividade, casamentos, VIP local e cosméticos.

ℹ️ Para gerar a versão visual estilizada em imagem, utilize o comando {prefix}perfil.`,
    usage: "{prefix}perfil_text",

    async execute(message) {
        const platform = message.platform;
        const store = (message.functions && message.functions.centralAccounts) || global.centralAccounts;
        const central = store?.findByPlatform(platform, message.userId);
        const scope = economy.getScope(message);
        const account = scope ? economy.getAccount(message).account : null;
        const xpData = scope ? xp.load(message) : null;
        const xpUser = xpData?.users?.[String(message.userId)] || { xp: 0 };
        const xpLevel = xp.levelForXp(xpUser.xp);
        const xpPosition = xpData?.users?.[String(message.userId)]
            ? xp.position(message, message.userId)
            : null;
        const activityData = scope ? activity.ranking(message) : null;
        const activityUser = activityData?.users?.find(user => String(user.userId) === String(message.userId));
        const activityCount = Number(activityUser?.total) || 0;
        const activityPosition = activityUser
            ? activityData.users.findIndex(user => String(user.userId) === String(message.userId)) + 1
            : null;
        const balancePosition = scope ? economy.getBalancePosition(message, message.userId) : null;
        const unavailable = "Indisponível fora de grupo/servidor";
        const formatRank = position => position ? `#${position}` : "Não classificado";
        const economyRank = scope ? formatRank(balancePosition) : unavailable;
        const xpRank = scope ? formatRank(xpPosition) : unavailable;
        const activityRank = scope ? formatRank(activityPosition) : unavailable;
        const marriages = scope ? marriage.getMarriages(message, message.userId) : [];
        const communityVip = scope ? economy.getCommunityVip(message) : null;
        const communityVipMember = communityVip?.members?.[String(message.userId)];
        const communityVipActive = scope && economy.isCommunityVipActive(message, message.userId);
        const vipStatus = !communityVipActive
            ? "Não ativo"
            : !communityVipMember?.permanent &&
                (!communityVipMember?.expiresAt || new Date(communityVipMember.expiresAt).getTime() <= Date.now())
                ? "Ativo via VIPG global"
                : communityVipMember?.permanent
                ? "Permanente"
                : `Ativo${communityVipMember?.expiresAt ? ` até ${formatProfileDate(communityVipMember.expiresAt)}` : ""}`;
        const cosmetics = scope ? economy.getProfileCosmetics(message, message.userId) : null;
        const getCosmeticLabel = (value, getCosmetic) => {
            if (!cosmetics) return "Indisponível";
            return value ? getCosmetic(value)?.label || "Padrão" : "Padrão";
        };
        const cosmeticLines = [
            `Fundo: ${getCosmeticLabel(cosmetics?.background, profileCosmetics.getProfileBackground)}`,
            `Contorno: ${getCosmeticLabel(cosmetics?.outline, profileCosmetics.getProfileOutline)}`,
            `Círculo: ${getCosmeticLabel(cosmetics?.circle, profileCosmetics.getProfileCircle)}`,
            `Efeito: ${getCosmeticLabel(cosmetics?.effect, profileCosmetics.getProfileEffect)}`
        ];
        const marriageLines = !scope
            ? ["Casamentos: indisponível fora de grupo/servidor"]
            : marriages.length
                ? [
                    `Casamentos: ${marriages.length}`,
                    ...marriages.map(currentMarriage => {
                        const partner = currentMarriage.selfMarriage
                            ? "consigo mesmo(a)"
                            : currentMarriage.partnerName || "parceiro(a)";
                        const marriedAt = formatProfileDate(currentMarriage.marriedAt);
                        return `  • ${partner} — há ${marriage.formatDuration(currentMarriage.marriedAt)} (desde ${marriedAt})`;
                    })
                ]
                : ["Casamentos: solteiro(a)"];
        const profile = await resolvePlatformProfile(platform, message.userId, { raw: message.raw, username: message.username });
        const platformAccount = central?.platformAccounts?.find(account =>
            account.platform === platform && String(account.platformId) === String(message.userId)
        );
        const currentName = message.displayName || message.username || profile?.name ||
            platformAccount?.displayName || platformAccount?.username || central?.name || message.userId;
        const imageUrl = profile?.avatarUrl || null;
        const fallbackImage = path.join(__dirname, "..", "..", "semfoto.jpg");
        const groupName = message.chatName || message.groupName || message.raw?.metadata?.subject ||
            message.raw?.chat?.title || message.raw?.guild?.name || message.chatId || "Grupo atual";

        const lines = [
            "👤 IDENTIFICAÇÃO",
            `Nome: ${currentName}`,
            `ID: ${message.userId}`,
            `Grupo: ${groupName}`,
            "",
            "💰 ECONOMIA",
            `Carteira: ${scope ? economy.formatMoney(account.balance) : unavailable}`,
            `Cofre: ${scope ? economy.formatMoney(account.vaultBalance) : unavailable}`,
            `Rank de economia: ${economyRank}`,
            "",
            "⭐ PROGRESSO",
            `XP: ${scope ? Number(xpUser.xp) || 0 : unavailable}${scope && !xpData?.enabled ? " (sistema desativado)" : ""}`,
            `Nível: ${scope ? xpLevel.level : unavailable}`,
            `Rank XP: ${xpRank}`,
            "",
            "📊 ATIVIDADE",
            `Atividade: ${scope ? activityCount : unavailable}${scope && !activityData?.enabled ? " (sistema desativado)" : ""}`,
            `Rank atividade: ${activityRank}`,
            "",
            "💍 CASAMENTOS",
            ...marriageLines,
            "",
            "👑 VIP LOCAL",
            `Status: ${scope ? vipStatus : unavailable}`,
            "",
            "🎨 COSMÉTICOS",
            ...cosmeticLines
        ].filter(line => line !== null && line !== undefined);

        const caption = lines.join("\n");
        const isWhatsApp = platform === "whatsapp";

        if (imageUrl) {
            if (isWhatsApp) {
                try {
                    const imageBuffer = await fetchBuffer(imageUrl);
                    return await message.replyImg({
                        image: imageBuffer,
                        caption
                    });
                } catch (err) {
                    console.error("[PERFIL_TEXT] Falha ao baixar imagem do WhatsApp:", err.message || err);
                }
            }

            try {
                return await message.replyImg({
                    url: imageUrl,
                    caption
                });
            } catch (err) {
                console.error("[PERFIL_TEXT] Falha ao enviar imagem via URL:", err.message || err);
                try {
                    const imageBuffer = await fetchBuffer(imageUrl);
                    return await message.replyImg({
                        file: imageBuffer,
                        caption
                    });
                } catch (fallbackErr) {
                    console.error("[PERFIL_TEXT] Falha ao enviar imagem via buffer:", fallbackErr.message || fallbackErr);
                }
            }
        }

        if (fs.existsSync(fallbackImage)) {
            try {
                return await message.replyImg({
                    file: fallbackImage,
                    caption
                });
            } catch {
                return await message.reply({ text: caption });
            }
        }

        return message.reply({ text: caption });
    }
};

function formatProfileDate(value) {
    const date = new Date(value);
    if (!value || Number.isNaN(date.getTime())) return "data indisponível";
    return date.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}
