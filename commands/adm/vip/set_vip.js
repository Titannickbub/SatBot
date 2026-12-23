const { PermissionFlagsBits } = require("discord.js");
const { isOwner } = require("../../../functions/owners");
const economy = require("../../../functions/economy");
const communityVip = require("../../../functions/communityVip");
const vipHelper = require("../../../functions/vipHelper");

const DESCRIPTION = `Gerencia o VIP local deste grupo ou servidor.

Disponível para administradores e membros com permissão para gerenciar membros/cargos.

Exemplos:
{prefix}set_vip @membro 30d
{prefix}set_vip @membro permanente
{prefix}set_vip @membro remover
{prefix}set_vip loja add 30d 5000
{prefix}set_vip manual add 30d 10,00
{prefix}set_vip seguirglobal on
{prefix}set_vip beneficios
{prefix}set_vip imposto percentual 25
{prefix}set_vip imposto fixo 500
{prefix}set_vip desconto 10 loja resets mercado cosmeticos
{prefix}set_vip desconto off
{prefix}set_vip diario 500,00 2
{prefix}set_vip sticker descricao Minha descrição do grupo
{prefix}set_vip sticker vip on
{prefix}set_vip pedidos
{prefix}set_vip aprovar 1`;

function parsePrice(value, manual) {
    const text = String(value || "").trim();
    if (manual) {
        if (!/^\d+(?:[.,]\d{1,2})?$/.test(text)) return null;
        const [units, cents = ""] = text.replace(",", ".").split(".");
        return Number(units) * 100 + Number(cents.padEnd(2, "0"));
    }
    if (!/^\d+(?:[.,]\d{1,2})?$/.test(text)) return null;
    const [units, cents = ""] = text.replace(",", ".").split(".");
    return Number(units) * 100 + Number(cents.padEnd(2, "0"));
}

function parsePercentBasisPoints(value, maximum = 100) {
    const text = String(value || "").trim().replace(/%$/, "").replace(",", ".");
    if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return null;
    const basisPoints = Math.round(Number(text) * 100);
    return Number.isSafeInteger(basisPoints) && basisPoints >= 0 &&
        basisPoints <= maximum * 100 ? basisPoints : null;
}

function renderBenefitSettings(vip, prefix) {
    const stores = {
        bot_store: "loja do bot",
        resets: "resets",
        community_market: "Mercado Local",
        cosmetics: "cosméticos"
    };
    const selectedStores = vip.purchaseDiscountStores.map(store => stores[store]).filter(Boolean);
    const taxDiscount = vip.vaultTaxDiscountType === "percent"
        ? `${(vip.vaultTaxDiscountBasisPoints / 100).toLocaleString("pt-BR")}% do imposto`
        : `${economy.formatMoney(vip.vaultTaxDiscountAmount)} abatidos do imposto`;
    return [
        "👑 BENEFÍCIOS DO VIP LOCAL",
        `Imposto do cofre: ${taxDiscount}`,
        `Saques do cofre por dia: ${vip.vaultWithdrawalsPerDay} para VIPs`,
        `Desconto nas compras: ${(vip.purchaseDiscountBasisPoints / 100).toLocaleString("pt-BR")}% · ${selectedStores.length ? selectedStores.join(", ") : "nenhuma loja"}`,
        `Bônus diário extra: ${economy.formatMoney(vip.dailyBonusSatcoins)} e ${vip.dailyBonusMonochromes} Monocromo(s)`,
        "",
        `Configurar imposto: ${prefix}set_vip imposto <percentual|fixo> <valor>`,
        `Configurar desconto: ${prefix}set_vip desconto <percentual> <loja|resets|mercado|cosmeticos...>`,
        `Remover desconto: ${prefix}set_vip desconto off`,
        `Configurar bônus diário: ${prefix}set_vip diario <SatCoins> <Monocromos>`
    ].join("\n");
}

function targetId(message, raw) {
    const mention = message.raw?.mentions?.members?.first?.() ||
        message.raw?.mentions?.users?.first?.();
    return String(mention?.id || raw || "").replace(/[<@!>]/g, "").trim();
}

function formatOffer(offer, type) {
    const price = type === "shop"
        ? `${economy.formatMoney(offer.price)}`
        : `R$ ${(offer.priceCents / 100).toFixed(2).replace(".", ",")}`;
    return `#${offer.id} · ${vipHelper.formatDurationText(offer.durationMs)} · ${price}`;
}

async function setDiscordRole(message, value) {
    if (message.platform !== "discord" || !message.raw?.guild) {
        return { error: "O cargo VIP só pode ser configurado no Discord." };
    }
    const guild = message.raw.guild;
    const roleMention = message.raw?.mentions?.roles?.first?.();
    if (!roleMention && !value) {
        return { error: `Uso: ${message.prefix || "!"}set_vip cargo <ID ou menção do cargo>|off.` };
    }
    const roleId = String(roleMention?.id || value || "").replace(/[<@&>]/g, "");
    if (!roleId || roleId.toLowerCase() === "off" || roleId.toLowerCase() === "remover") {
        economy.setCommunityVipRole(message, null);
        return { text: "Cargo VIP automático removido." };
    }
    const role = await guild.roles.fetch(roleId);
    const botMember = guild.members.me || await guild.members.fetchMe();
    if (!role || role.managed || role.id === guild.id) return { error: "Informe um cargo válido e não gerenciado." };
    const actor = message.raw.member;
    if (!actor?.permissions?.has(PermissionFlagsBits.Administrator) &&
        actor?.roles?.highest?.comparePositionTo(role) <= 0 && !isOwner(message)) {
        return { error: "Você só pode configurar um cargo abaixo do seu maior cargo." };
    }
    if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles) ||
        botMember.roles.highest.comparePositionTo(role) <= 0) {
        return { error: "O bot precisa de Gerenciar Cargos e de um cargo acima do cargo VIP." };
    }
    economy.setCommunityVipRole(message, role.id);
    return { text: `Cargo VIP automático definido: ${role.name}.` };
}

module.exports = {
    name: "set_vip",
    aliases: ["setvip"],
    category: "adm/vip",
    description: DESCRIPTION,
    usage: "{prefix}set_vip help",
    examples: ["{prefix}set_vip @membro 30d", "{prefix}set_vip loja add 30d 5000"],

    async execute(message) {
        if (!communityVip.canManageCommunityVip(message) && !isOwner(message)) {
            return message.reply({ text: "⚠️ Você precisa de permissão para gerenciar membros ou cargos neste grupo/servidor." });
        }
        if (!economy.getScope(message)) {
            return message.reply({ text: "⚠️ Este comando só pode ser usado em um grupo ou servidor." });
        }

        const args = String(message.text || "").trim().split(/\s+/).slice(1);
        if (!args.length || args[0].toLowerCase() === "help") {
            return message.reply({ text: DESCRIPTION.replaceAll("{prefix}", message.prefix || "!") });
        }

        const first = args[0].toLowerCase();
        try {
            if (first === "beneficios" || first === "benefícios" || first === "economia") {
                return message.reply({
                    text: renderBenefitSettings(economy.getCommunityVip(message), message.prefix || "!")
                });
            }
            if (first === "imposto" || first === "cofre") {
                const type = String(args[1] || "").toLowerCase();
                const value = args[2];
                if (!["percentual", "percent", "fixo", "fixed"].includes(type) ||
                    value === undefined || args.length !== 3) {
                    return message.reply({ text: `Uso: ${message.prefix || "!"}set_vip imposto <percentual|fixo> <valor>.` });
                }
                if (["percentual", "percent"].includes(type)) {
                    const basisPoints = parsePercentBasisPoints(value);
                    if (basisPoints === null) {
                        return message.reply({ text: "Informe um desconto percentual entre 0 e 100%. Exemplo: imposto percentual 25." });
                    }
                    economy.updateCommunityVipSettings(message, {
                        vaultTaxDiscountType: "percent",
                        vaultTaxDiscountBasisPoints: basisPoints
                    });
                    return message.reply({ text: `✅ Desconto VIP no imposto configurado para ${(basisPoints / 100).toLocaleString("pt-BR")}% do imposto.` });
                }
                const amount = parsePrice(value, true);
                if (amount === null) return message.reply({ text: "Informe um valor fixo válido em SatCoins. Exemplo: imposto fixo 500." });
                economy.updateCommunityVipSettings(message, {
                    vaultTaxDiscountType: "fixed",
                    vaultTaxDiscountAmount: amount
                });
                return message.reply({ text: `✅ Até ${economy.formatMoney(amount)} serão abatidos do imposto do cofre para VIPs.` });
            }
            if (first === "desconto") {
                if (["off", "desativar", "remover"].includes(String(args[1] || "").toLowerCase())) {
                    economy.updateCommunityVipSettings(message, {
                        purchaseDiscountBasisPoints: 0,
                        purchaseDiscountStores: []
                    });
                    return message.reply({ text: "✅ Desconto VIP de compras desativado." });
                }
                const basisPoints = parsePercentBasisPoints(args[1], 90);
                const storeAliases = {
                    loja: "bot_store",
                    bot: "bot_store",
                    bot_store: "bot_store",
                    resets: "resets",
                    reset: "resets",
                    mercado: "community_market",
                    local: "community_market",
                    community_market: "community_market",
                    cosmeticos: "cosmetics",
                    cosméticos: "cosmetics",
                    cosmetics: "cosmetics"
                };
                const requestedStores = args.slice(2)
                    .flatMap(value => value.split(","))
                    .map(value => value.trim().toLowerCase())
                    .filter(Boolean);
                const stores = [...new Set(requestedStores.map(value => storeAliases[value]).filter(Boolean))];
                if (basisPoints === null || !requestedStores.length || stores.length !== requestedStores.length) {
                    return message.reply({
                        text: `Uso: ${message.prefix || "!"}set_vip desconto <0-90%> <loja|resets|mercado|cosmeticos...> ou desconto off.`
                    });
                }
                economy.updateCommunityVipSettings(message, {
                    purchaseDiscountBasisPoints: basisPoints,
                    purchaseDiscountStores: stores
                });
                return message.reply({
                    text: `✅ Desconto VIP configurado em ${(basisPoints / 100).toLocaleString("pt-BR")}% para: ${stores.join(", ")}.`
                });
            }
            if (first === "diario" || first === "diário" || first === "bonusdiario") {
                const satcoins = parsePrice(args[1], true);
                const monochromes = /^\d+$/.test(String(args[2] || "")) ? Number(args[2]) : NaN;
                if (args.length !== 3 || satcoins === null || !Number.isSafeInteger(monochromes) ||
                    monochromes < 0) {
                    return message.reply({ text: `Uso: ${message.prefix || "!"}set_vip diario <SatCoins adicionais> <Monocromos adicionais>.` });
                }
                economy.updateCommunityVipSettings(message, {
                    dailyBonusSatcoins: satcoins,
                    dailyBonusMonochromes: monochromes
                });
                return message.reply({
                    text: `✅ Bônus diário VIP configurado: +${economy.formatMoney(satcoins)} e +${monochromes} Monocromo(s). Policromos não fazem parte do resgate diário.`
                });
            }
            if (first === "loja" || first === "manual") {
                const type = first === "loja" ? "shop" : "manual";
                const action = String(args[1] || "listar").toLowerCase();
                const vip = economy.getCommunityVip(message);
                const offers = type === "shop" ? vip.shopOffers : vip.manualOffers;
                if (action === "listar" || action === "list") {
                    return message.reply({
                        text: offers.length
                            ? `Ofertas ${first} VIP:\n${offers.map(offer => formatOffer(offer, type)).join("\n")}`
                            : `Nenhuma oferta cadastrada para ${first} VIP.`
                    });
                }
                if (action === "rem" || action === "remover") {
                    const removed = economy.removeCommunityVipOffer(message, type, args[2]);
                    return message.reply({ text: removed ? `Oferta removida: #${removed.id}.` : "Oferta não encontrada." });
                }
                const editing = action === "edit" || action === "editar";
                if (!editing && !["add", "adicionar"].includes(action)) {
                    return message.reply({ text: `Use listar, add, edit ou rem em ${message.prefix || "!"}set_vip ${first}.` });
                }
                const durationText = args[editing ? 3 : 2];
                const priceText = args[editing ? 4 : 3];
                const durationMs = vipHelper.parseDurationString(durationText);
                const price = parsePrice(priceText, type === "manual");
                if (!durationMs || price === null || !Number.isSafeInteger(price)) {
                    return message.reply({
                        text: `Uso: ${message.prefix || "!"}set_vip ${first} ${editing ? "edit <id> " : "add "}<duração> <${type === "shop" ? "SatCoins inteiros" : "preço em reais"}>.`
                    });
                }
                const offer = economy.upsertCommunityVipOffer(
                    message,
                    type,
                    type === "shop" ? { durationMs, price } : { durationMs, priceCents: price },
                    editing ? args[2] : null
                );
                return message.reply({ text: offer ? `Oferta ${editing ? "atualizada" : "adicionada"}: ${formatOffer(offer, type)}.` : "Não foi possível salvar a oferta." });
            }

            if (["seguirglobal", "global"].includes(first)) {
                const value = String(args[1] || "").toLowerCase();
                if (!["on", "off", "ativar", "desativar"].includes(value)) {
                    return message.reply({ text: `Uso: ${message.prefix || "!"}set_vip seguirglobal [on|off].` });
                }
                const followGlobalVip = ["on", "ativar"].includes(value);
                economy.updateCommunityVipSettings(message, { followGlobalVip });
                return message.reply({
                    text: `VIPG global ${followGlobalVip ? "passará a contar" : "não contará"} como VIP local neste grupo/servidor.`
                });
            }

            if (first === "sticker" || first === "stickerlocal") {
                const action = String(args[1] || "").toLowerCase();
                if (["descricao", "descrição", "description", "desc"].includes(action)) {
                    const description = args.slice(2).join(" ").trim();
                    if (["reset", "limpar", "padrao", "padrão"].includes(description.toLowerCase())) {
                        economy.updateCommunityVipSettings(message, { stickerDescription: null });
                        return message.reply({ text: "Descrição local de figurinha removida; o padrão global será usado." });
                    }
                    if (!description || description.length > 500) {
                        return message.reply({ text: `Informe uma descrição de até 500 caracteres ou use \`${message.prefix || "!"}set_vip sticker descricao reset\`.` });
                    }
                    economy.updateCommunityVipSettings(message, { stickerDescription: description });
                    return message.reply({ text: "Descrição local das figurinhas salva para o WhatsApp." });
                }
                if (["vip", "viptag", "vip-only"].includes(action)) {
                    const value = String(args[2] || "").toLowerCase();
                    if (!["on", "off", "ativar", "desativar"].includes(value)) {
                        return message.reply({ text: `Uso: ${message.prefix || "!"}set_vip sticker vip [on|off].` });
                    }
                    const customStickerTagVipOnly = ["on", "ativar"].includes(value);
                    economy.updateCommunityVipSettings(message, { customStickerTagVipOnly });
                    return message.reply({
                        text: `Tag pessoal de figurinha ${customStickerTagVipOnly ? "exigirá VIP ativo" : "liberada para todos"} neste grupo/servidor.`
                    });
                }
                return message.reply({
                    text: `Use \`${message.prefix || "!"}set_vip sticker descricao <texto|reset>\` ou \`${message.prefix || "!"}set_vip sticker vip [on|off]\`.`
                });
            }

            if (first === "pedidos" || first === "aprovar" || first === "rejeitar") {
                if (first === "pedidos") {
                    const orders = economy.getCommunityVipOrders(message, "pending");
                    return message.reply({
                        text: orders.length
                            ? `Pedidos VIP pendentes:\n${orders.map(order => `#${order.id} · ${order.displayName} (${order.userId}) · R$ ${(order.priceCents / 100).toFixed(2).replace(".", ",")}`).join("\n")}`
                            : "Não há pedidos VIP pendentes."
                    });
                }
                const status = first === "aprovar" ? "approved" : "rejected";
                const order = economy.resolveCommunityVipOrder(message, args[1], status);
                if (!order) return message.reply({ text: "Pedido pendente não encontrado." });
                let roleWarning = "";
                if (status === "approved" && message.platform === "discord") {
                    try {
                        await communityVip.syncMessageVipRole({ ...message, userId: order.userId });
                    } catch (error) {
                        console.error("[VIP_LOCAL_COMMAND] Pedido aprovado, mas falhou sincronização do cargo:", error.message || error);
                        roleWarning = ` O VIP foi concedido, mas o cargo não foi sincronizado: ${error.message || "erro desconhecido"}`;
                    }
                }
                return message.reply({ text: `Pedido #${order.id} ${status === "approved" ? "aprovado; VIP concedido" : "recusado"}.${roleWarning}` });
            }

            if (first === "cargo") {
                const result = await setDiscordRole(message, args[1]);
                return message.reply({ text: result.error || result.text });
            }

            if (first === "comandos") {
                const action = String(args[1] || "listar").toLowerCase();
                const name = args[2];
                if (action === "listar" || action === "list") {
                    const commands = economy.getCommunityVip(message).vipCommands;
                    return message.reply({ text: commands.length ? `Comandos VIP locais: ${commands.join(", ")}` : "Nenhum comando VIP local configurado." });
                }
                if (!["add", "adicionar", "rem", "remover"].includes(action)) {
                    return message.reply({ text: `Uso: ${message.prefix || "!"}set_vip comandos [add|rem] <comando>.` });
                }
                const result = economy.updateCommunityVipCommand(message, name, ["add", "adicionar"].includes(action));
                if (!result) return message.reply({ text: `Uso: ${message.prefix || "!"}set_vip comandos [add|rem] <comando>.` });
                return message.reply({ text: `Comando ${name} ${["add", "adicionar"].includes(action) ? "adicionado à" : "removido da"} lista VIP local.` });
            }

            if (first === "check" || first === "consulta") {
                const userId = targetId(message, args[1] || message.userId);
                const vip = economy.getCommunityVip(message);
                const member = vip.members[userId];
                const active = economy.isCommunityVipActive(message, userId);
                const status = !active ? "Inativo"
                    : member?.permanent ? "Permanente"
                        : member?.expiresAt && new Date(member.expiresAt).getTime() > Date.now()
                            ? `Ativo até ${vipHelper.formatDateTimeDetailed(member.expiresAt)}`
                            : "Ativo via VIPG global";
                return message.reply({ text: `VIP local de ${userId}: ${status}.` });
            }

            const explicitActions = ["set", "add", "rem", "perm", "permanente", "reset", "cancel", "remove", "remover"];
            const explicit = explicitActions.includes(first);
            const userId = targetId(message, explicit ? args[1] : first);
            const action = explicit ? first : String(args[1] || "").toLowerCase();
            const durationArgs = explicit ? args.slice(2) : args.slice(1);
            if (!userId || !action) {
                return message.reply({ text: `Uso: ${message.prefix || "!"}set_vip <membro> <duração|permanente|remover>.` });
            }
            if (["remover", "remove", "reset", "cancel"].includes(action)) {
                const result = await communityVip.removeMember(message, userId);
                return message.reply({
                    text: `${result.removed ? `VIP local removido de ${userId}.` : `O membro ${userId} não tinha VIP local.`}${result.roleSyncWarning ? ` Aviso: ${result.roleSyncWarning}` : ""}`
                });
            }
            const permanent = ["permanente", "perm"].includes(action);
            const durationMs = permanent ? 0 : vipHelper.parseDurationString(durationArgs.join(" "));
            if (!permanent && !durationMs) {
                return message.reply({ text: `Duração inválida. Exemplo: ${message.prefix || "!"}set_vip ${userId} 30d.` });
            }
            if (action === "set" || !explicit) await communityVip.removeMember(message, userId);
            if (action === "rem") {
                const result = await communityVip.removeDuration(message, userId, durationMs);
                return message.reply({
                    text: `${result?.permanent
                        ? `O VIP permanente de ${userId} não foi alterado.`
                        : result?.expired
                            ? `O VIP local de ${userId} expirou e foi removido.`
                            : result?.member
                                ? `Tempo removido do VIP local de ${userId}. Nova expiração: ${vipHelper.formatDateTimeDetailed(result.member.expiresAt)}.`
                                : `O membro ${userId} não tinha VIP local ativo.`}${result?.roleSyncWarning ? ` Aviso: ${result.roleSyncWarning}` : ""}`
                });
            }
            const member = await communityVip.setMember(message, userId, durationMs, permanent);
            const status = member.permanent ? "permanente" : `até ${vipHelper.formatDateTimeDetailed(member.expiresAt)}`;
            return message.reply({ text: `VIP local concedido a ${userId} ${status}.${member.roleSyncWarning ? ` Aviso: ${member.roleSyncWarning}` : ""}` });
        } catch (error) {
            console.error("[VIP_LOCAL_COMMAND]", error);
            return message.reply({ text: `❌ ${error.message || "Não foi possível concluir a operação de VIP local."}` });
        }
    }
};
