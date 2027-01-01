const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const centralAccounts = require("./centralAccounts");
const vipHelper = require("./vipHelper");
const itemRarity = require("./itemRarity");
const profileCosmetics = require("./profileCosmetics");
const auditLogs = require("./auditLogs");
const rpgCatalog = require("./rpgMaker");
const rpgPlayer = require("./rpgPlayer");
const defaultRpgGroupStore = require("./rpgGroupStore");

function recordAuditLog(message, category, detail) {
    auditLogs.log(message, category, detail).catch(error => {
        console.error(`[AUDIT_LOG] Falha ao registrar ${category}:`, error.message || error);
    });
}
function formatAuditValue(value) {
    if (value === null) return "infinito/nenhum";
    if (typeof value === "number") return value;
    if (typeof value === "string") return value;
    return JSON.stringify(value);
}

const economyDir = path.join(__dirname, "..", "settings", "economy");
const SPECIALIZED_SEARCH_CONFIG_PATH = path.join(economyDir, "busca-especializada.json");
const DAILY_REWARD = 2000;
const SATCOIN_SYMBOL = "💷";
const MAX_WORKS_PER_DAY = 2;
const DAILY_WORK_REWARDS = Object.freeze({
    badMin: 5000,
    badMax: 10000,
    goodMin: 8000,
    goodMax: 16000,
    epicMultiplier: 2,
    badChance: 0.20,
    neutralChance: 0.15,
    goodChance: 0.55
});
const MAX_CASINO_PER_DAY = 5;
const CASINO_JACKPOT_PAYOUT_MULTIPLIER = 11;
const MAX_TRANSFERS_PER_DAY = 3;
const MAX_ROBBERIES_PER_DAY = 3;
const RPG_BATTLE_REWARD_STOCK = 5;
const RPG_BATTLE_REWARD_MIN = 5000;
const RPG_BATTLE_REWARD_MAX = 15000;
const RPG_BATTLE_RESET_PRICE = 30000;
const VELHA_REWARD_STOCK = RPG_BATTLE_REWARD_STOCK;
const VELHA_REWARD_MIN = DAILY_WORK_REWARDS.goodMin;
const VELHA_REWARD_MAX = DAILY_WORK_REWARDS.goodMax;
const VELHA_RESET_PRICE = 10000;
const FORCA_REWARD_STOCK = RPG_BATTLE_REWARD_STOCK;
const FORCA_REWARD_MIN = VELHA_REWARD_MIN;
const FORCA_REWARD_MAX = VELHA_REWARD_MAX;
const FORCA_RESET_PRICE = VELHA_RESET_PRICE;
const RODA_RODA_REWARD_STOCK = RPG_BATTLE_REWARD_STOCK;
const RODA_RODA_REWARD_MIN = VELHA_REWARD_MIN;
const RODA_RODA_REWARD_MAX = VELHA_REWARD_MAX;
const RODA_RODA_RESET_PRICE = VELHA_RESET_PRICE;
const WEB_ECONOMY_TASKS = new Set(["resgate", "trabalho", "pesca", "mineracao", "cassino", "roubo"]);
const MIN_TRANSFER_AMOUNT = 1000;
const MIN_VAULT_DEPOSIT = 50000;
const MAX_VIP_VAULT_WITHDRAWALS_PER_DAY = 100;
const VAULT_TAX_INTERVAL_MS = 60 * 60 * 1000;
const VAULT_MODES = Object.freeze(["secure", "tax", "robbery"]);
const MIN_ROBBABLE_BALANCE = 2000;
const STORE_ROBBERY_PRICE = 20000;
const MIN_SHIELD_BALANCE = 50000;
const STORE_SHIELD_PRICE = 20000;
const SHIELD_DURABILITY = 5;
const LEVEL_UP_REWARD_BASE = 1500;
const COMMUNITY_STORE_DEFAULT_TITLE = "🛍️ LOJA LOCAL";
const COMMUNITY_STORE_DEFAULT_NOTICE = "Itens especiais disponíveis neste grupo/servidor.";
const COMMUNITY_STORE_FIRST_ITEM_ID = 1001;
const MONOCHROME_STORE_KEY = "monocromo";
const SIGNAL_SEARCH_LEVELS = Object.freeze({
    especializada: Object.freeze({
        label: "Especializada",
        price: 50000,
        cashMin: 2000,
        cashMax: 10000,
        weights: Object.freeze({ money: 55, reset: 20, cosmetic: 25 })
    })
});
const SIGNAL_SEARCH_BUNDLES = Object.freeze({
    congelado_azul: Object.freeze({
        key: "congelado_azul",
        label: "Pacote Congelado Azul-claro",
        rarity: itemRarity.EPIC,
        duplicateReward: 25000,
        contentsLabel: "Fundo Grafite + outline e círculo Congelado Azul-claro + efeito Congelado",
        backgrounds: Object.freeze(["grafite"]),
        outlines: Object.freeze(["congelado_azul"]),
        circles: Object.freeze(["congelado_azul"]),
        effects: Object.freeze(["congelado"])
    })
});
const LOCAL_SIGNAL_RARITIES = Object.freeze([
    itemRarity.COMMON,
    itemRarity.UNCOMMON,
    itemRarity.RARE,
    itemRarity.EPIC,
    itemRarity.LEGENDARY
]);
const STORE_ITEMS = [
    { key: "work", name: "resetar trabalho", aliases: ["trabalho", "work"], price: 10000, rarity: itemRarity.COMMON, date: "workDate", count: "workCount", max: MAX_WORKS_PER_DAY },
    { key: "fishing", name: "resetar pesca", aliases: ["pesca", "pescar", "fishing"], price: 10000, rarity: itemRarity.COMMON, date: "fishingDate", count: "fishingCount", max: MAX_WORKS_PER_DAY },
    { key: "mining", name: "resetar mineração", aliases: ["mineracao", "mineração", "minerar", "mining"], price: 10000, rarity: itemRarity.COMMON, date: "miningDate", count: "miningCount", max: MAX_WORKS_PER_DAY },
    { key: "casino", name: "resetar cassino", aliases: ["cassino", "casino"], price: 5000, rarity: itemRarity.COMMON, date: "casinoDate", count: "casinoCount", max: MAX_CASINO_PER_DAY },
    { key: "transfer", name: "resetar transferência", aliases: ["transferencia", "transferência", "transferir", "transfer"], price: 10000, rarity: itemRarity.COMMON, date: "transferDate", count: "transferCount", max: MAX_TRANSFERS_PER_DAY },
    { key: "robbery", name: "resetar roubo", aliases: ["roubo", "roubar", "robbery"], price: STORE_ROBBERY_PRICE, rarity: itemRarity.COMMON, date: "robberyDate", count: "robberyCount", max: MAX_ROBBERIES_PER_DAY },
    { key: "all", name: "resetar todos", aliases: ["todos", "all"], price: 62000, rarity: itemRarity.EPIC },
    { key: "shield", name: "escudo anti-roubo", aliases: ["escudo", "shield"], price: STORE_SHIELD_PRICE, rarity: itemRarity.RARE, product: true },
    { key: MONOCHROME_STORE_KEY, name: "monocromo", aliases: ["monocromos", "mono", "ticket"], price: SIGNAL_SEARCH_LEVELS.especializada.price, rarity: itemRarity.COMMON, product: true },
    { key: "rpg_battle", name: "resetar recompensas de batalha", aliases: ["batalha", "batalha rpg", "recompensas batalha"], price: RPG_BATTLE_RESET_PRICE, rarity: itemRarity.COMMON },
    { key: "velha", name: "resetar recompensas de jogo da velha", aliases: ["velha", "jogo da velha", "recompensas velha"], price: VELHA_RESET_PRICE, rarity: itemRarity.COMMON },
    { key: "forca", name: "resetar recompensas de forca", aliases: ["forca", "recompensas forca"], price: FORCA_RESET_PRICE, rarity: itemRarity.COMMON },
    { key: "roda_roda", name: "resetar recompensas de roda a roda", aliases: ["roda", "roda roda", "roda a roda", "recompensas roda"], price: RODA_RODA_RESET_PRICE, rarity: itemRarity.COMMON }
];
const POLYCHROME_MARKET_ITEM_ID = STORE_ITEMS.length + 1;
const DAILY_PROFIT_KEYS = [
    "resgate",
    "trabalho",
    "pesca",
    "mineracao",
    "cassino",
    "transferenciaEnviada",
    "transferenciaRecebida",
    "roubo",
    "rouboSofrido",
    "rpgBattle",
    "velha",
    "forca",
    "rodaRoda",
    "loja",
    "busca",
    "impostoCofre"
];

const scopeCache = new Map();

function sanitizeFilename(value) {
    return String(value).replace(/[\\/:*?"<>|]/g, "_");
}

function getScopeFile(scope) {
    const filename = `${sanitizeFilename(scope.platform)}_${sanitizeFilename(scope.id)}.json`;
    return path.join(economyDir, filename);
}

function createCommunityStore() {
    return {
        title: COMMUNITY_STORE_DEFAULT_TITLE,
        notice: COMMUNITY_STORE_DEFAULT_NOTICE,
        nextItemId: COMMUNITY_STORE_FIRST_ITEM_ID,
        nextOrderId: 1,
        items: [],
        orders: [],
        localSignalSearch: createLocalSignalSearch(),
        polychromeMarket: { unitPrice: 0, quantityDiscounts: [] },
        polychromeConverterEnabled: false
    };
}

function createCommunityVip() {
    return {
        members: {},
        shopOffers: [],
        manualOffers: [],
        orders: [],
        vipCommands: [],
        discordRoleId: null,
        followGlobalVip: false,
        stickerDescription: null,
        customStickerTagVipOnly: false,
        vaultTaxDiscountType: "percent",
        vaultTaxDiscountBasisPoints: 0,
        vaultTaxDiscountAmount: 0,
        vaultWithdrawalsPerDay: 1,
        purchaseDiscountBasisPoints: 0,
        purchaseDiscountStores: [],
        dailyBonusSatcoins: 0,
        dailyBonusMonochromes: 0,
        nextOfferId: 1,
        nextOrderId: 1
    };
}

function normalizeQuantityDiscounts(value) {
    if (!Array.isArray(value)) return [];
    const discounts = value
        .filter(tier => tier && Number.isSafeInteger(tier.quantity) && tier.quantity >= 2 &&
            Number.isSafeInteger(tier.percent) && tier.percent >= 1 && tier.percent <= 90)
        .map(tier => ({ quantity: tier.quantity, percent: tier.percent }))
        .sort((left, right) => left.quantity - right.quantity);
    return discounts.filter((tier, index) =>
        index === 0 || tier.quantity !== discounts[index - 1].quantity
    );
}

function normalizeVipOffers(value, currency) {
    if (!Array.isArray(value)) return [];
    return value.filter(offer =>
        offer && typeof offer === "object" &&
        Number.isSafeInteger(Number(offer.id)) && Number(offer.id) > 0 &&
        Number.isSafeInteger(Number(offer.durationMs)) && Number(offer.durationMs) > 0 &&
        Number.isSafeInteger(Number(currency === "satcoins" ? offer.price : offer.priceCents)) &&
        Number(currency === "satcoins" ? offer.price : offer.priceCents) >= 0
    ).map(offer => ({
        id: Number(offer.id),
        durationMs: Number(offer.durationMs),
        ...(currency === "satcoins"
            ? { price: Number(offer.price) }
            : { priceCents: Number(offer.priceCents) })
    }));
}

function normalizeCommunityVip(value) {
    const defaults = createCommunityVip();
    if (!value || typeof value !== "object" || Array.isArray(value)) return defaults;

    const legacyShopPrice = Number(value.shop?.price);
    const legacyManualPrice = Number(value.manualSale?.priceCents);
    const shopOffers = normalizeVipOffers(value.shopOffers || value.shop?.offers, "satcoins");
    const manualOffers = normalizeVipOffers(value.manualOffers || value.manualSale?.offers, "reais");
    if (!shopOffers.length && Number.isSafeInteger(legacyShopPrice) && legacyShopPrice >= 0) {
        shopOffers.push({ id: 1, durationMs: 30 * 24 * 60 * 60 * 1000, price: legacyShopPrice });
    }
    if (!manualOffers.length && Number.isSafeInteger(legacyManualPrice) && legacyManualPrice >= 0) {
        manualOffers.push({ id: 1, durationMs: 30 * 24 * 60 * 60 * 1000, priceCents: legacyManualPrice });
    }

    const members = {};
    if (value.members && typeof value.members === "object" && !Array.isArray(value.members)) {
        for (const [userId, member] of Object.entries(value.members)) {
            if (!member || typeof member !== "object") continue;
            members[String(userId)] = {
                permanent: member.permanent === true,
                startedAt: typeof member.startedAt === "string" ? member.startedAt : null,
                expiresAt: typeof member.expiresAt === "string" ? member.expiresAt : null,
                updatedAt: typeof member.updatedAt === "string" ? member.updatedAt : null
            };
        }
    }
    const orders = Array.isArray(value.orders)
        ? value.orders.filter(order => order && typeof order === "object" &&
            Number.isSafeInteger(Number(order.id)) &&
            ["pending", "approved", "rejected"].includes(order.status) &&
            typeof order.userId === "string"
        ).map(order => ({
            ...order,
            id: Number(order.id),
            durationMs: Number.isSafeInteger(Number(order.durationMs)) && Number(order.durationMs) > 0
                ? Number(order.durationMs)
                : 30 * 24 * 60 * 60 * 1000,
            priceCents: Math.max(0, Number(order.priceCents) || 0)
        }))
        : [];
    const maxOfferId = [...shopOffers, ...manualOffers].reduce((max, offer) => Math.max(max, offer.id), 0);
    return {
        members,
        shopOffers,
        manualOffers,
        orders,
        vipCommands: Array.isArray(value.vipCommands)
            ? [...new Set(value.vipCommands.map(command => String(command).trim().toLowerCase())
                .filter(command => /^[a-z0-9_-]{1,64}$/.test(command)))]
            : [],
        discordRoleId: typeof value.discordRoleId === "string" && value.discordRoleId ? value.discordRoleId : null,
        followGlobalVip: value.followGlobalVip === true,
        stickerDescription: typeof value.stickerDescription === "string" &&
            value.stickerDescription.trim().length <= 500
            ? value.stickerDescription.trim() || null
            : null,
        customStickerTagVipOnly: value.customStickerTagVipOnly === true,
        vaultTaxDiscountType: value.vaultTaxDiscountType === "fixed" ? "fixed" : "percent",
        vaultTaxDiscountBasisPoints: Number.isSafeInteger(value.vaultTaxDiscountBasisPoints) &&
            value.vaultTaxDiscountBasisPoints >= 0 && value.vaultTaxDiscountBasisPoints <= 10000
            ? value.vaultTaxDiscountBasisPoints : 0,
        vaultTaxDiscountAmount: Number.isSafeInteger(value.vaultTaxDiscountAmount) &&
            value.vaultTaxDiscountAmount >= 0 ? value.vaultTaxDiscountAmount : 0,
        vaultWithdrawalsPerDay: Number.isSafeInteger(value.vaultWithdrawalsPerDay) &&
            value.vaultWithdrawalsPerDay >= 1 &&
            value.vaultWithdrawalsPerDay <= MAX_VIP_VAULT_WITHDRAWALS_PER_DAY
            ? value.vaultWithdrawalsPerDay : 1,
        purchaseDiscountBasisPoints: Number.isSafeInteger(value.purchaseDiscountBasisPoints) &&
            value.purchaseDiscountBasisPoints >= 0 && value.purchaseDiscountBasisPoints <= 9000
            ? value.purchaseDiscountBasisPoints : 0,
        purchaseDiscountStores: Array.isArray(value.purchaseDiscountStores)
            ? [...new Set(value.purchaseDiscountStores.filter(store =>
                ["bot_store", "resets", "community_market", "cosmetics"].includes(store)
            ))]
            : [],
        dailyBonusSatcoins: Number.isSafeInteger(value.dailyBonusSatcoins) &&
            value.dailyBonusSatcoins >= 0 ? value.dailyBonusSatcoins : 0,
        dailyBonusMonochromes: Number.isSafeInteger(value.dailyBonusMonochromes) &&
            value.dailyBonusMonochromes >= 0 ? value.dailyBonusMonochromes : 0,
        nextOfferId: Math.max(maxOfferId + 1, Number(value.nextOfferId) || 1),
        nextOrderId: Math.max(1, Number(value.nextOrderId) || 1, ...orders.map(order => order.id + 1))
    };
}

function createVaultConfig() {
    return {
        mode: "secure",
        minimumMovement: MIN_VAULT_DEPOSIT,
        taxType: "percent",
        taxRateBasisPoints: 100,
        taxFixedAmount: 100,
        robberyVaultChance: 40
    };
}

function normalizeVaultConfig(value) {
    const defaults = createVaultConfig();
    if (!value || typeof value !== "object" || Array.isArray(value)) return defaults;
    return {
        mode: VAULT_MODES.includes(value.mode) ? value.mode : defaults.mode,
        minimumMovement: Number.isSafeInteger(value.minimumMovement) && value.minimumMovement >= 0
            ? value.minimumMovement : defaults.minimumMovement,
        taxType: ["percent", "fixed"].includes(value.taxType) ? value.taxType : defaults.taxType,
        taxRateBasisPoints: Number.isSafeInteger(value.taxRateBasisPoints) &&
            value.taxRateBasisPoints >= 0 && value.taxRateBasisPoints <= 10000
            ? value.taxRateBasisPoints : defaults.taxRateBasisPoints,
        taxFixedAmount: Number.isSafeInteger(value.taxFixedAmount) && value.taxFixedAmount >= 0
            ? value.taxFixedAmount : defaults.taxFixedAmount,
        robberyVaultChance: Number.isSafeInteger(value.robberyVaultChance) &&
            value.robberyVaultChance >= 0 && value.robberyVaultChance <= 100
            ? value.robberyVaultChance : defaults.robberyVaultChance
    };
}

function createLocalSignalSearch() {
    return {
        enabled: false,
        specializedEnabled: true,
        price: 10000,
        tiers: Object.fromEntries(LOCAL_SIGNAL_RARITIES.map(rarity => [rarity, {
            chance: 0,
            guaranteeAfter: null,
            cashMin: null,
            cashMax: null,
            botItems: [],
            marketItems: [],
            backgrounds: [],
            outlines: [],
            characters: []
        }])),
        featured: []
    };
}

function normalizeLocalSignalSearch(value) {
    const defaults = createLocalSignalSearch();
    if (!value || typeof value !== "object" || Array.isArray(value)) return defaults;
    const tiers = {};
    for (const rarity of LOCAL_SIGNAL_RARITIES) {
        const tier = value.tiers?.[rarity];
        const defaultTier = defaults.tiers[rarity];
        tiers[rarity] = {
            chance: Number.isSafeInteger(tier?.chance) && tier.chance >= 0 && tier.chance <= 100
                ? tier.chance : defaultTier.chance,
            guaranteeAfter: Number.isSafeInteger(tier?.guaranteeAfter) && tier.guaranteeAfter >= 1 && tier.guaranteeAfter <= 10000
                ? tier.guaranteeAfter : null,
            cashMin: Number.isSafeInteger(tier?.cashMin) && tier.cashMin >= 0 ? tier.cashMin : null,
            cashMax: Number.isSafeInteger(tier?.cashMax) && tier.cashMax >= 0 ? tier.cashMax : null,
            botItems: Array.isArray(tier?.botItems)
                ? [...new Set(tier.botItems.filter(key => STORE_ITEMS.some(item => item.key === key)))]
                : [],
            marketItems: Array.isArray(tier?.marketItems)
                ? [...new Set(tier.marketItems.filter(id => Number.isSafeInteger(id) && id >= COMMUNITY_STORE_FIRST_ITEM_ID))]
                : [],
            backgrounds: Array.isArray(tier?.backgrounds)
                ? [...new Set(tier.backgrounds.map(profileCosmetics.normalizeProfileBackground).filter(Boolean))]
                : [],
            outlines: Array.isArray(tier?.outlines)
                ? [...new Set(tier.outlines.map(profileCosmetics.normalizeProfileOutline).filter(Boolean))]
                : [],
            characters: Array.isArray(tier?.characters)
                ? [...new Set(tier.characters.filter(id => Number.isSafeInteger(id) && id >= 0))]
                : []
        };
        if (tiers[rarity].cashMin === null || tiers[rarity].cashMax === null ||
            tiers[rarity].cashMax < tiers[rarity].cashMin) {
            tiers[rarity].cashMin = null;
            tiers[rarity].cashMax = null;
        }
    }
    const featured = Array.isArray(value.featured)
        ? value.featured.slice(0, 1).filter(item =>
            item && typeof item === "object" &&
            (item.type === "bot" && STORE_ITEMS.some(candidate => candidate.key === item.key) ||
                item.type === "market" && Number.isSafeInteger(item.id) && item.id >= COMMUNITY_STORE_FIRST_ITEM_ID ||
                item.type === "background" && Boolean(profileCosmetics.normalizeProfileBackground(item.key)) ||
                item.type === "outline" && Boolean(profileCosmetics.normalizeProfileOutline(item.key)) ||
                item.type === "character" && Number.isSafeInteger(item.id) && item.id >= 0)
        ).map(item => item.type === "bot"
            ? { type: "bot", key: item.key }
            : item.type === "market"
                ? { type: "market", id: item.id }
                : item.type === "character"
                    ? { type: "character", id: item.id }
                : { type: item.type, key: item.key })
        : [];
    return {
        enabled: value.enabled === true,
        specializedEnabled: value.specializedEnabled !== false,
        price: Number.isSafeInteger(value.price) && value.price > 0 ? value.price : defaults.price,
        tiers,
        featured
    };
}

function normalizeItemRarity(value) {
    const rarity = String(value || "").trim().normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
    return Object.values(itemRarity).includes(rarity) ? rarity : null;
}

function normalizeCommunityStore(value) {
    const defaults = createCommunityStore();
    if (!value || typeof value !== "object" || Array.isArray(value)) return defaults;

    const items = Array.isArray(value.items)
        ? value.items.filter(item =>
            item && typeof item === "object" &&
            Number.isSafeInteger(Number(item.id)) &&
            Number(item.id) >= COMMUNITY_STORE_FIRST_ITEM_ID &&
            typeof item.name === "string" &&
            typeof item.category === "string" &&
            Number.isSafeInteger(Number(item.price)) &&
            Number(item.price) >= 0 &&
            (item.quantity === null || (Number.isSafeInteger(Number(item.quantity)) && Number(item.quantity) >= 0))
        ).map(item => ({
            id: Number(item.id),
            name: item.name,
            category: item.category,
            price: Number(item.price),
            quantity: item.quantity === null ? null : Number(item.quantity),
            rarity: normalizeItemRarity(item.rarity)
        }))
        : [];
    const orders = Array.isArray(value.orders)
        ? value.orders.filter(order =>
            order && typeof order === "object" &&
            Number.isSafeInteger(Number(order.id)) &&
            ["pending", "delivered", "cancelled"].includes(order.status)
        )
        : [];
    const nextItemId = Number(value.nextItemId);
    const nextOrderId = Number(value.nextOrderId);

    return {
        title: typeof value.title === "string" && value.title.trim()
            ? value.title.trim()
            : defaults.title,
        notice: typeof value.notice === "string" ? value.notice : defaults.notice,
        nextItemId: Number.isSafeInteger(nextItemId)
            ? Math.max(COMMUNITY_STORE_FIRST_ITEM_ID, nextItemId, ...items.map(item => item.id + 1))
            : Math.max(COMMUNITY_STORE_FIRST_ITEM_ID, ...items.map(item => item.id + 1)),
        nextOrderId: Number.isSafeInteger(nextOrderId)
            ? Math.max(1, nextOrderId, ...orders.map(order => Number(order.id) + 1))
            : Math.max(1, ...orders.map(order => Number(order.id) + 1)),
        items,
        orders,
        localSignalSearch: normalizeLocalSignalSearch(value.localSignalSearch),
        polychromeMarket: {
            unitPrice: Number.isSafeInteger(value.polychromeMarket?.unitPrice) &&
                value.polychromeMarket.unitPrice >= 0
                ? value.polychromeMarket.unitPrice
                : 0,
            quantityDiscounts: normalizeQuantityDiscounts(value.polychromeMarket?.quantityDiscounts)
        },
        polychromeConverterEnabled: value.polychromeConverterEnabled === true
    };
}

function loadScope(scope) {
    if (scopeCache.has(scope.key)) return scopeCache.get(scope.key);

    const dataFile = getScopeFile(scope);
    let data = {
        platform: scope.platform,
        scopeId: scope.id,
        scopeName: scope.name,
        enabled: false,
        createdAt: new Date().toISOString(),
        resetAt: null,
        includeVaultInRanking: false,
        vaultConfig: createVaultConfig(),
        accounts: {},
        communityStore: createCommunityStore(),
        communityVip: createCommunityVip()
    };

    if (fs.existsSync(dataFile)) {
        try {
            const parsed = JSON.parse(fs.readFileSync(dataFile, "utf8"));
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                data = {
                    platform: parsed.platform || scope.platform,
                    scopeId: parsed.scopeId || scope.id,
                    scopeName: parsed.scopeName || scope.name,
                    enabled: parsed.enabled === true,
                    createdAt: normalizeDate(parsed.createdAt) || getFileCreationDate(dataFile),
                    resetAt: normalizeDate(parsed.resetAt),
                    includeVaultInRanking: parsed.includeVaultInRanking === true,
                    vaultConfig: normalizeVaultConfig(parsed.vaultConfig),
                    accounts: parsed.accounts && typeof parsed.accounts === "object" && !Array.isArray(parsed.accounts)
                        ? parsed.accounts
                        : {},
                    communityStore: normalizeCommunityStore(parsed.communityStore),
                    communityVip: normalizeCommunityVip(parsed.communityVip)
                };
            }
        } catch (err) {
            console.error(`[ECONOMY] Falha ao carregar ${dataFile}:`, err);
            throw new Error("Não foi possível carregar os dados da economia deste grupo.");
        }
    }

    scopeCache.set(scope.key, data);
    return data;
}

function normalizeDate(value) {
    if (value === null || value === undefined || value === "") return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function getFileCreationDate(dataFile) {
    try {
        const birthtimeMs = fs.statSync(dataFile).birthtimeMs;
        if (Number.isFinite(birthtimeMs) && birthtimeMs > 0) {
            return new Date(birthtimeMs).toISOString();
        }
    } catch {
        // O arquivo será criado novamente com a data atual.
    }
    return new Date().toISOString();
}

function saveScope(scope, data) {
    fs.mkdirSync(economyDir, { recursive: true });
    const dataFile = getScopeFile(scope);
    const temporaryFile = `${dataFile}.${process.pid}.${Date.now()}.tmp`;

    try {
        fs.writeFileSync(temporaryFile, JSON.stringify(data, null, 2), "utf8");
        if (fs.existsSync(dataFile)) {
            fs.rmSync(dataFile, { force: true });
        }
        fs.renameSync(temporaryFile, dataFile);
    } catch (err) {
        if (fs.existsSync(temporaryFile)) {
            fs.rmSync(temporaryFile, { force: true });
        }
        throw err;
    }
}

function getScope(message) {
    const platform = String(message?.platform || "unknown");
    const raw = message?.raw || {};

    if (message?.isPrivate || message?.chatType === "private" || (platform === "discord" && !raw.guild && !raw.guildId && !message?.guildId)) {
        return null;
    }

    let id;
    let name;
    let type = "grupo";

    if (platform === "discord") {
        id = raw.guild?.id || raw.guildId || message?.guildId;
        name = raw.guild?.name || null;
        type = "servidor";
    } else {
        id = message?.chatId;
        name = message?.groupName || message?.chatName || raw.chat?.title || raw.chat?.name || raw.metadata?.subject || null;
    }

    if (!id) return null;

    return {
        platform,
        id: String(id),
        name: name || `${type} ${id}`,
        type,
        key: `${platform}:${String(id)}`
    };
}

function invalidateScope(platform, id) {
    scopeCache.delete(`${String(platform || "unknown")}:${String(id || "")}`);
}

function isRpgEnabled(message) {
    const store = message?.functions?.rpgGroupStore || global.rpgGroupStore || defaultRpgGroupStore;
    return store.isEnabled(message);
}

function isEnabled(message) {
    const scope = getScope(message);
    if (!scope) return false;
    return loadScope(scope).enabled === true;
}

function getSystemMetadata(message) {
    const scope = getScope(message);
    if (!scope) return null;
    const data = loadScope(scope);
    return {
        createdAt: data.createdAt,
        resetAt: data.resetAt
    };
}

function isSpecializedSignalSearchEnabled(message) {
    const scope = getScope(message);
    if (!scope) return false;
    const config = loadScope(scope).communityStore.localSignalSearch;
    return normalizeLocalSignalSearch(config).specializedEnabled;
}

function setEnabled(message, enabled) {
    const scope = getScope(message);
    if (!scope) return null;
    const data = loadScope(scope);
    data.enabled = Boolean(enabled);
    saveScope(scope, data);
    return data.enabled;
}

function getIncludeVaultInRanking(message) {
    const scope = getScope(message);
    return scope ? loadScope(scope).includeVaultInRanking === true : false;
}

function setIncludeVaultInRanking(message, enabled) {
    const scope = getScope(message);
    if (!scope) return false;
    const data = loadScope(scope);
    data.includeVaultInRanking = Boolean(enabled);
    saveScope(scope, data);
    return data.includeVaultInRanking;
}

function getVaultConfig(message) {
    const scope = getScope(message);
    return scope ? normalizeVaultConfig(loadScope(scope).vaultConfig) : null;
}

function getVaultTaxPreview(message) {
    const scope = getScope(message);
    if (!scope) return null;
    const store = loadScope(scope);
    const account = store.accounts[String(message.userId)];
    const config = normalizeVaultConfig(store.vaultConfig);
    if (!account || typeof account !== "object") {
        return { amount: 0, periods: 0, mode: config.mode };
    }
    const tax = config.mode === "tax"
        ? calculateVaultTax(
            Math.max(0, Number(account.vaultBalance) || 0),
            account.vaultLastOperationAt,
            config,
            Date.now()
        )
        : { amount: 0, periods: 0 };
    const discounted = applyVipVaultTaxDiscount(message, tax.amount);
    return { ...tax, amount: discounted.amount, taxBeforeVipDiscount: tax.amount, vipDiscount: discounted.discount, mode: config.mode };
}

function updateVaultConfig(message, updates) {
    const scope = getScope(message);
    if (!scope || !updates || typeof updates !== "object" || Array.isArray(updates)) return null;
    const store = loadScope(scope);
    const config = normalizeVaultConfig({ ...store.vaultConfig, ...updates });
    const valid =
        (!Object.prototype.hasOwnProperty.call(updates, "mode") || VAULT_MODES.includes(updates.mode)) &&
        (!Object.prototype.hasOwnProperty.call(updates, "minimumMovement") ||
            Number.isSafeInteger(updates.minimumMovement) && updates.minimumMovement >= 0) &&
        (!Object.prototype.hasOwnProperty.call(updates, "taxType") || ["percent", "fixed"].includes(updates.taxType)) &&
        (!Object.prototype.hasOwnProperty.call(updates, "taxRateBasisPoints") ||
            Number.isSafeInteger(updates.taxRateBasisPoints) &&
            updates.taxRateBasisPoints >= 0 && updates.taxRateBasisPoints <= 10000) &&
        (!Object.prototype.hasOwnProperty.call(updates, "taxFixedAmount") ||
            Number.isSafeInteger(updates.taxFixedAmount) && updates.taxFixedAmount >= 0) &&
        (!Object.prototype.hasOwnProperty.call(updates, "robberyVaultChance") ||
            Number.isSafeInteger(updates.robberyVaultChance) &&
            updates.robberyVaultChance >= 0 && updates.robberyVaultChance <= 100);
    if (!valid) return null;
    store.vaultConfig = config;
    saveScope(scope, store);
    return { ...config };
}

function rewardLevelUp(message, level, levelsGained = 1) {
    if (!isEnabled(message)) return null;
    const normalizedLevel = Number(level);
    const normalizedLevelsGained = Number(levelsGained);
    if (!Number.isSafeInteger(normalizedLevel) || normalizedLevel < 1 ||
        !Number.isSafeInteger(normalizedLevelsGained) || normalizedLevelsGained < 1) return null;

    const { account, scope } = getAccount(message);
    const amount = LEVEL_UP_REWARD_BASE * normalizedLevel;
    account.balance += amount;
    const monochromeGranted = isSpecializedSignalSearchEnabled(message);
    const monochromesGranted = monochromeGranted ? normalizedLevelsGained : 0;
    account.monochromes += monochromesGranted;
    saveScope(scope, loadScope(scope));
    return {
        amount,
        balance: account.balance,
        monochromeGranted,
        monochromesGranted,
        monochromes: account.monochromes,
        scope
    };
}

function getAccount(message) {
    const scope = getScope(message);
    if (!scope) {
        throw new Error("A economia não está disponível em conversas privadas.");
    }
    const store = loadScope(scope);
    const accountKey = String(message.userId);

    if (!store.accounts[accountKey]) {
        store.accounts[accountKey] = {
            platform: scope.platform,
            scopeId: scope.id,
            userId: String(message.userId),
            displayName: message.displayName || null,
            username: message.username || null,
            balance: 0,
            vaultBalance: 0,
            monochromes: 0,
            polychromes: 0,
            lastClaimDate: null,
            workDate: null,
            workCount: 0,
            lastJob: null,
            fishingDate: null,
            fishingCount: 0,
            casinoDate: null,
            casinoCount: 0,
            miningDate: null,
            miningCount: 0,
            transferDate: null,
            transferCount: 0,
            robberyDate: null,
            robberyCount: 0,
            robbedUserIds: [],
            robberyReceivedDate: null,
            robbedByUserIds: [],
            vaultDepositDate: null,
            vaultDepositCount: 0,
            vaultWithdrawDate: null,
            vaultWithdrawCount: 0,
            vaultLastOperationAt: null,
            shieldCharges: 0,
            dailyProfitDate: null,
            dailyProfits: createDailyProfits()
        };
        saveScope(scope, store);
    }

    const currentDisplayName = message.displayName || null;
    const currentUsername = message.username || null;
    let profileChanged = false;
    if (currentDisplayName && store.accounts[accountKey].displayName !== currentDisplayName) {
        store.accounts[accountKey].displayName = currentDisplayName;
        profileChanged = true;
    }
    if (currentUsername && store.accounts[accountKey].username !== currentUsername) {
        store.accounts[accountKey].username = currentUsername;
        profileChanged = true;
    }
    if (profileChanged) {
        saveScope(scope, store);
    }

    if (!Object.prototype.hasOwnProperty.call(store.accounts[accountKey], "workDate")) {
        store.accounts[accountKey].workDate = null;
        store.accounts[accountKey].workCount = 0;
        store.accounts[accountKey].lastJob = null;
        store.accounts[accountKey].fishingDate = null;
        store.accounts[accountKey].fishingCount = 0;
        store.accounts[accountKey].casinoDate = null;
        store.accounts[accountKey].casinoCount = 0;
        store.accounts[accountKey].miningDate = null;
        store.accounts[accountKey].miningCount = 0;
        store.accounts[accountKey].transferDate = null;
        store.accounts[accountKey].transferCount = 0;
        saveScope(scope, store);
    }

    if (!Object.prototype.hasOwnProperty.call(store.accounts[accountKey], "fishingDate")) {
        store.accounts[accountKey].fishingDate = null;
        store.accounts[accountKey].fishingCount = 0;
        saveScope(scope, store);
    }

    if (!Object.prototype.hasOwnProperty.call(store.accounts[accountKey], "casinoDate")) {
        store.accounts[accountKey].casinoDate = null;
        store.accounts[accountKey].casinoCount = 0;
        saveScope(scope, store);
    }

    if (!Object.prototype.hasOwnProperty.call(store.accounts[accountKey], "miningDate")) {
        store.accounts[accountKey].miningDate = null;
        store.accounts[accountKey].miningCount = 0;
        saveScope(scope, store);
    }

    if (!Object.prototype.hasOwnProperty.call(store.accounts[accountKey], "transferDate")) {
        store.accounts[accountKey].transferDate = null;
        store.accounts[accountKey].transferCount = 0;
        saveScope(scope, store);
    }

    if (!Object.prototype.hasOwnProperty.call(store.accounts[accountKey], "robberyDate")) {
        store.accounts[accountKey].robberyDate = null;
        store.accounts[accountKey].robberyCount = 0;
        store.accounts[accountKey].robbedUserIds = [];
        saveScope(scope, store);
    }

    if (!Object.prototype.hasOwnProperty.call(store.accounts[accountKey], "robberyReceivedDate")) {
        store.accounts[accountKey].robberyReceivedDate = null;
        store.accounts[accountKey].robbedByUserIds = [];
        saveScope(scope, store);
    }

    if (!Object.prototype.hasOwnProperty.call(store.accounts[accountKey], "shieldCharges")) {
        store.accounts[accountKey].shieldCharges = 0;
        saveScope(scope, store);
    }

    if (!Object.prototype.hasOwnProperty.call(store.accounts[accountKey], "monochromes")) {
        store.accounts[accountKey].monochromes = 0;
        saveScope(scope, store);
    } else if (!Number.isSafeInteger(store.accounts[accountKey].monochromes) ||
        store.accounts[accountKey].monochromes < 0) {
        throw new Error("O saldo de monocromos desta conta está inválido.");
    }

    if (!Object.prototype.hasOwnProperty.call(store.accounts[accountKey], "polychromes")) {
        store.accounts[accountKey].polychromes = 0;
        saveScope(scope, store);
    } else if (!Number.isSafeInteger(store.accounts[accountKey].polychromes) ||
        store.accounts[accountKey].polychromes < 0) {
        throw new Error("O saldo de policromos desta conta está inválido.");
    }

    if (!Object.prototype.hasOwnProperty.call(store.accounts[accountKey], "vaultBalance")) {
        store.accounts[accountKey].vaultBalance = 0;
        saveScope(scope, store);
    } else {
        const vaultBalance = Number(store.accounts[accountKey].vaultBalance);
        if (!Number.isSafeInteger(vaultBalance) || vaultBalance < 0) {
            throw new Error("O saldo do cofre desta conta está inválido.");
        }
        store.accounts[accountKey].vaultBalance = vaultBalance;
    }

    for (const field of ["vaultDepositDate", "vaultWithdrawDate", "vaultLastOperationAt"]) {
        if (!Object.prototype.hasOwnProperty.call(store.accounts[accountKey], field)) {
            store.accounts[accountKey][field] = null;
            saveScope(scope, store);
        }
    }
    if (!Object.prototype.hasOwnProperty.call(store.accounts[accountKey], "vaultDepositCount")) {
        store.accounts[accountKey].vaultDepositCount =
            store.accounts[accountKey].vaultDepositDate === getLocalDate() ? 1 : 0;
        saveScope(scope, store);
    } else if (!Number.isSafeInteger(store.accounts[accountKey].vaultDepositCount) ||
        store.accounts[accountKey].vaultDepositCount < 0) {
        throw new Error("A contagem diária de depósitos do cofre desta conta está inválida.");
    }
    if (!Object.prototype.hasOwnProperty.call(store.accounts[accountKey], "vaultWithdrawCount")) {
        store.accounts[accountKey].vaultWithdrawCount =
            store.accounts[accountKey].vaultWithdrawDate === getLocalDate() ? 1 : 0;
        saveScope(scope, store);
    } else if (!Number.isSafeInteger(store.accounts[accountKey].vaultWithdrawCount) ||
        store.accounts[accountKey].vaultWithdrawCount < 0) {
        throw new Error("A contagem diária de saques do cofre desta conta está inválida.");
    }

    ensureDailyProfitData(store.accounts[accountKey]);

    return {
        account: store.accounts[accountKey],
        scope
    };
}

function getBalance(message) {
    return getAccount(message).account.balance;
}

function getTotalBalance(account) {
    return (Number(account?.balance) || 0) + (Number(account?.vaultBalance) || 0);
}

function moveToVault(message, amount, operation) {
    const { account, scope } = getAccount(message);
    const store = loadScope(scope);
    const config = normalizeVaultConfig(store.vaultConfig);
    const today = getLocalDate();
    const dateField = operation === "deposit" ? "vaultDepositDate" : "vaultWithdrawDate";
    const countField = operation === "deposit" ? "vaultDepositCount" : "vaultWithdrawCount";
    const result = {
        moved: false,
        reason: null,
        amount: 0,
        requestedAmount: amount,
        taxPaid: 0,
        taxPeriods: 0,
        mode: config.mode,
        minimumMovement: config.minimumMovement,
        balance: account.balance,
        vaultBalance: account.vaultBalance,
        totalBalance: getTotalBalance(account),
        scope
    };

    if (!Number.isSafeInteger(amount) || amount <= 0 || amount < config.minimumMovement) {
        result.reason = "invalid_amount";
        return result;
    }
    const vip = isCommunityVipActive(message, message.userId)
        ? store.communityVip
        : null;
    const dailyLimit = vip?.vaultWithdrawalsPerDay || 1;
    const usedToday = account[dateField] === today
        ? account[countField]
        : 0;
    if (usedToday >= dailyLimit) {
        result.reason = "daily_limit";
        return result;
    }

    const balance = Number(account.balance) || 0;
    const vaultBalance = Number(account.vaultBalance) || 0;
    if (operation === "deposit" && balance < amount) {
        result.reason = "insufficient_balance";
        return result;
    }
    if (operation === "withdraw" && vaultBalance <= 0) {
        result.reason = "insufficient_vault";
        return result;
    }

    const now = Date.now();
    const calculatedTax = config.mode === "tax"
        ? calculateVaultTax(vaultBalance, account.vaultLastOperationAt, config, now)
        : { amount: 0, periods: 0 };
    const vipTax = applyVipVaultTaxDiscount(message, calculatedTax.amount);
    const tax = { ...calculatedTax, amount: vipTax.amount };
    result.taxBeforeVipDiscount = calculatedTax.amount;
    result.vipTaxDiscount = vipTax.discount;
    const availableVault = vaultBalance - tax.amount;

    if (operation === "deposit") {
        if (!Number.isSafeInteger(availableVault + amount)) {
            result.reason = "invalid_amount";
            return result;
        }
        account.balance = balance - amount;
        account.vaultBalance = availableVault + amount;
        result.amount = amount;
    } else {
        const withdrawn = Math.min(amount, availableVault);
        if (!Number.isSafeInteger(balance + withdrawn)) {
            result.reason = "invalid_amount";
            return result;
        }
        account.vaultBalance = availableVault - withdrawn;
        account.balance = balance + withdrawn;
        result.amount = withdrawn;
        result.shortfall = amount - withdrawn;
    }

    account[dateField] = today;
    account[countField] = usedToday + 1;
    account.vaultLastOperationAt = now;
    if (tax.amount > 0) recordDailyProfit(account, "impostoCofre", -tax.amount);
    saveScope(scope, loadScope(scope));
    recordAuditLog(
        message,
        "vault",
        `${auditLogs.formatMember(message, message.userId, message.displayName || message.username)} ` +
            `${operation === "deposit" ? "depositou" : "sacou"} ${formatMoney(result.amount)}. ` +
            `Carteira: ${formatMoney(account.balance)} · Cofre: ${formatMoney(account.vaultBalance)}` +
            (tax.amount > 0 ? ` · Imposto: ${formatMoney(tax.amount)}` : "")
    );
    return {
        ...result,
        moved: true,
        taxPaid: tax.amount,
        taxPeriods: tax.periods,
        balance: account.balance,
        vaultBalance: account.vaultBalance,
        totalBalance: getTotalBalance(account)
    };
}

function calculateVaultTax(balance, lastOperationAt, config, now) {
    const lastOperation = Number(lastOperationAt);
    if (!Number.isFinite(lastOperation) || lastOperation <= 0 || balance <= 0 ||
        now - lastOperation <= VAULT_TAX_INTERVAL_MS) {
        return { amount: 0, periods: 0 };
    }
    const periods = Math.floor((now - lastOperation - VAULT_TAX_INTERVAL_MS) / VAULT_TAX_INTERVAL_MS);
    if (periods <= 0) return { amount: 0, periods: 0 };

    let remaining = balance;
    if (config.taxType === "fixed") {
        const total = BigInt(config.taxFixedAmount) * BigInt(periods) / 24n;
        remaining = Math.max(0, balance - Number(total > BigInt(balance) ? BigInt(balance) : total));
    } else {
        const denominator = 10000n;
        const retainedRate = BigInt(10000 - config.taxRateBasisPoints);
        const fullDays = Math.floor(periods / 24);
        const partialDayHours = periods % 24;
        for (let period = 0; period < fullDays && remaining > 0; period++) {
            const next = Number((BigInt(remaining) * retainedRate) / denominator);
            if (next === remaining) break;
            remaining = next;
        }
        if (partialDayHours > 0 && remaining > 0) {
            const partialTax = BigInt(remaining) * BigInt(config.taxRateBasisPoints) *
                BigInt(partialDayHours) / (denominator * 24n);
            remaining -= Number(partialTax);
        }
    }
    return { amount: balance - remaining, periods };
}

function depositToVault(message, amount) {
    return moveToVault(message, amount, "deposit");
}

function withdrawFromVault(message, amount) {
    return moveToVault(message, amount, "withdraw");
}

function getAccountByUser(message, userId) {
    const scope = getScope(message);
    if (!scope || userId === null || userId === undefined) return null;
    const store = loadScope(scope);
    const account = store.accounts[String(userId)];
    return account && typeof account === "object" ? account : null;
}

function getProfileCosmetics(message, userId = message?.userId) {
    const scope = getScope(message);
    if (!scope || userId === null || userId === undefined) {
        return {
            background: null, ownedBackgrounds: [],
            outline: null, ownedOutlines: [],
            circle: null, ownedCircles: [],
            effect: null, ownedEffects: []
        };
    }
    const account = loadScope(scope).accounts[String(userId)];
    const cosmetics = account?.cosmetics;
    const ownedBackgrounds = Array.isArray(cosmetics?.backgrounds)
        ? [...new Set(cosmetics.backgrounds.map(profileCosmetics.normalizeProfileBackground).filter(Boolean))]
        : [];
    const selected = profileCosmetics.normalizeProfileBackground(cosmetics?.background);
    const ownedOutlines = Array.isArray(cosmetics?.outlines)
        ? [...new Set(cosmetics.outlines.map(profileCosmetics.normalizeProfileOutline).filter(Boolean))]
        : [];
    const selectedOutline = profileCosmetics.normalizeProfileOutline(cosmetics?.outline);
    const ownedCircles = Array.isArray(cosmetics?.circles)
        ? [...new Set(cosmetics.circles.map(profileCosmetics.normalizeProfileCircle).filter(Boolean))]
        : [];
    const selectedCircle = profileCosmetics.normalizeProfileCircle(cosmetics?.circle);
    const ownedEffects = Array.isArray(cosmetics?.effects)
        ? [...new Set(cosmetics.effects.map(profileCosmetics.normalizeProfileEffect).filter(Boolean))]
        : [];
    const selectedEffect = profileCosmetics.normalizeProfileEffect(cosmetics?.effect);
    return {
        background: selected && ownedBackgrounds.includes(selected) ? selected : null,
        ownedBackgrounds,
        outline: selectedOutline && ownedOutlines.includes(selectedOutline) ? selectedOutline : null,
        ownedOutlines,
        circle: selectedCircle && ownedCircles.includes(selectedCircle) ? selectedCircle : null,
        ownedCircles,
        effect: selectedEffect && ownedEffects.includes(selectedEffect) ? selectedEffect : null,
        ownedEffects
    };
}

function setProfileBackground(message, background) {
    const backgroundKey = profileCosmetics.normalizeProfileBackground(background);
    if (!backgroundKey) return { purchased: false, reason: "invalid-background" };
    const { account, scope } = getAccount(message);
    const cosmetics = account.cosmetics && typeof account.cosmetics === "object"
        ? account.cosmetics
        : { backgrounds: [], background: null };
    const ownedBackgrounds = Array.isArray(cosmetics.backgrounds)
        ? cosmetics.backgrounds.map(profileCosmetics.normalizeProfileBackground).filter(Boolean)
        : [];
    const alreadyOwned = ownedBackgrounds.includes(backgroundKey);
    const regularPrice = profileCosmetics.getProfileBackgroundPrice(backgroundKey);
    const price = getDiscountedPurchasePrice(message, "cosmetics", regularPrice);
    if (!alreadyOwned && account.balance < price.price) {
        return {
            purchased: false,
            reason: "insufficient-balance",
            price: price.price,
            regularPrice,
            discountBasisPoints: price.discountBasisPoints,
            balance: account.balance
        };
    }
    if (!alreadyOwned) {
        account.balance -= price.price;
        ownedBackgrounds.push(backgroundKey);
    }
    account.cosmetics = {
        ...cosmetics,
        backgrounds: [...new Set(ownedBackgrounds)],
        background: backgroundKey
    };
    saveScope(scope, loadScope(scope));
    return {
        purchased: true,
        boughtNow: !alreadyOwned,
        background: backgroundKey,
        price: price.price,
        regularPrice,
        discountBasisPoints: price.discountBasisPoints,
        balance: account.balance
    };
}

function setProfileOutline(message, outline) {
    const outlineKey = profileCosmetics.normalizeProfileOutline(outline);
    if (!outlineKey) return { purchased: false, reason: "invalid-outline" };
    const { account, scope } = getAccount(message);
    const cosmetics = account.cosmetics && typeof account.cosmetics === "object"
        ? account.cosmetics
        : { outlines: [], outline: null };
    const ownedOutlines = Array.isArray(cosmetics.outlines)
        ? cosmetics.outlines.map(profileCosmetics.normalizeProfileOutline).filter(Boolean)
        : [];
    const alreadyOwned = ownedOutlines.includes(outlineKey);
    const regularPrice = profileCosmetics.getProfileOutlinePrice(outlineKey);
    const price = getDiscountedPurchasePrice(message, "cosmetics", regularPrice);
    if (!alreadyOwned && account.balance < price.price) {
        return {
            purchased: false,
            reason: "insufficient-balance",
            price: price.price,
            regularPrice,
            discountBasisPoints: price.discountBasisPoints,
            balance: account.balance
        };
    }
    if (!alreadyOwned) {
        account.balance -= price.price;
        ownedOutlines.push(outlineKey);
    }
    account.cosmetics = {
        ...cosmetics,
        outlines: [...new Set(ownedOutlines)],
        outline: outlineKey
    };
    saveScope(scope, loadScope(scope));
    return {
        purchased: true,
        boughtNow: !alreadyOwned,
        outline: outlineKey,
        price: price.price,
        regularPrice,
        discountBasisPoints: price.discountBasisPoints,
        balance: account.balance
    };
}

function setProfileCircle(message, circle) {
    const circleKey = profileCosmetics.normalizeProfileCircle(circle);
    if (!circleKey) return { purchased: false, reason: "invalid-circle" };
    const { account, scope } = getAccount(message);
    const cosmetics = account.cosmetics && typeof account.cosmetics === "object" ? account.cosmetics : {};
    const ownedCircles = Array.isArray(cosmetics.circles)
        ? cosmetics.circles.map(profileCosmetics.normalizeProfileCircle).filter(Boolean)
        : [];
    const alreadyOwned = ownedCircles.includes(circleKey);
    const regularPrice = profileCosmetics.getProfileCirclePrice(circleKey);
    const price = getDiscountedPurchasePrice(message, "cosmetics", regularPrice);
    if (!alreadyOwned && account.balance < price.price) {
        return { purchased: false, reason: "insufficient-balance", price: price.price, regularPrice, discountBasisPoints: price.discountBasisPoints, balance: account.balance };
    }
    if (!alreadyOwned) {
        account.balance -= price.price;
        ownedCircles.push(circleKey);
    }
    account.cosmetics = {
        ...cosmetics,
        circles: [...new Set(ownedCircles)],
        circle: circleKey
    };
    saveScope(scope, loadScope(scope));
    return { purchased: true, boughtNow: !alreadyOwned, circle: circleKey, price: price.price, regularPrice, discountBasisPoints: price.discountBasisPoints, balance: account.balance };
}

function setProfileEffect(message, effect) {
    const effectKey = profileCosmetics.normalizeProfileEffect(effect);
    if (!effectKey) return { purchased: false, reason: "invalid-effect" };
    const { account, scope } = getAccount(message);
    const cosmetics = account.cosmetics && typeof account.cosmetics === "object" ? account.cosmetics : {};
    const ownedEffects = Array.isArray(cosmetics.effects)
        ? cosmetics.effects.map(profileCosmetics.normalizeProfileEffect).filter(Boolean)
        : [];
    const alreadyOwned = ownedEffects.includes(effectKey);
    const regularPrice = profileCosmetics.getProfileEffectPrice(effectKey);
    const price = getDiscountedPurchasePrice(message, "cosmetics", regularPrice);
    if (!alreadyOwned && account.balance < price.price) {
        return { purchased: false, reason: "insufficient-balance", price: price.price, regularPrice, discountBasisPoints: price.discountBasisPoints, balance: account.balance };
    }
    if (!alreadyOwned) {
        account.balance -= price.price;
        ownedEffects.push(effectKey);
    }
    account.cosmetics = {
        ...cosmetics,
        effects: [...new Set(ownedEffects)],
        effect: effectKey
    };
    saveScope(scope, loadScope(scope));
    return { purchased: true, boughtNow: !alreadyOwned, effect: effectKey, price: price.price, regularPrice, discountBasisPoints: price.discountBasisPoints, balance: account.balance };
}

function grantProfileCosmetic(message, target, cosmeticId) {
    const targetId = String(target?.userId || "").trim();
    const idText = String(cosmeticId || "").trim();
    if (!targetId || !/^\d+$/.test(idText)) {
        return { granted: false, reason: "invalid-target-or-id" };
    }

    const numericId = Number(idText);
    if (!Number.isSafeInteger(numericId)) return { granted: false, reason: "invalid-cosmetic" };

    const catalogs = [
        {
            type: "background",
            field: "backgrounds",
            items: profileCosmetics.PROFILE_BACKGROUNDS,
            normalize: profileCosmetics.normalizeProfileBackground
        },
        {
            type: "outline",
            field: "outlines",
            items: profileCosmetics.PROFILE_OUTLINES,
            normalize: profileCosmetics.normalizeProfileOutline
        },
        {
            type: "circle",
            field: "circles",
            items: profileCosmetics.PROFILE_CIRCLES,
            normalize: profileCosmetics.normalizeProfileCircle
        },
        {
            type: "effect",
            field: "effects",
            items: profileCosmetics.PROFILE_EFFECTS,
            normalize: profileCosmetics.normalizeProfileEffect
        }
    ];
    const match = catalogs
        .map(catalog => ({
            ...catalog,
            entry: Object.entries(catalog.items).find(([, item]) => item.id === numericId)
        }))
        .find(catalog => catalog.entry);
    if (!match) return { granted: false, reason: "invalid-cosmetic" };

    const { account, scope } = getAccount({
        ...message,
        userId: targetId,
        displayName: target.displayName || null,
        username: target.username || null
    });
    const cosmetics = account.cosmetics && typeof account.cosmetics === "object"
        ? account.cosmetics
        : {};
    const owned = Array.isArray(cosmetics[match.field])
        ? cosmetics[match.field].map(match.normalize).filter(Boolean)
        : [];
    const [key, item] = match.entry;
    if (owned.includes(key)) {
        return { granted: false, reason: "already-owned", type: match.type, key, item };
    }

    account.cosmetics = {
        ...cosmetics,
        [match.field]: [...new Set([...owned, key])]
    };
    saveScope(scope, loadScope(scope));
    return { granted: true, type: match.type, key, item };
}

function buyProfileCosmetic(message, selection) {
    const value = String(selection || "").trim().normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
    const outlinePrefix = /^(?:linha|linhas|outline|contorno|contornos)\s+/.test(value);
    const backgroundPrefix = /^(?:fundo|fundos|background|backgrounds)\s+/.test(value);
    const circlePrefix = /^(?:circulo|circulos|anel|aneis|circle|circles)\s+/.test(value);
    const effectPrefix = /^(?:efeito|efeitos|effect|effects)\s+/.test(value);
    const numericId = /^\d+$/.test(value) ? Number(value) : null;
    const isCosmeticId = Number.isSafeInteger(numericId) && numericId >= 2000;
    if (!outlinePrefix && !backgroundPrefix && !circlePrefix && !effectPrefix && !isCosmeticId) return { matched: false };

    const type = effectPrefix || (numericId !== null && numericId >= 5000)
        ? "effect"
        : circlePrefix || (numericId !== null && numericId >= 4000 && numericId < 5000)
            ? "circle"
            : outlinePrefix || (numericId !== null && numericId >= 3000 && numericId < 4000)
                ? "outline"
                : "background";
    const item = type === "effect"
        ? profileCosmetics.resolveProfileEffect(value)
        : type === "circle"
            ? profileCosmetics.resolveProfileCircle(value)
            : type === "outline"
                ? profileCosmetics.resolveProfileOutline(value)
                : profileCosmetics.resolveProfileBackground(value);
    if (!item) {
        return { matched: true, type, purchased: false, reason: "invalid-cosmetic" };
    }

    const purchase = type === "effect"
        ? setProfileEffect(message, item.key)
        : type === "circle"
            ? setProfileCircle(message, item.key)
            : type === "outline"
                ? setProfileOutline(message, item.key)
                : setProfileBackground(message, item.key);
    return { matched: true, type, ...purchase, item };
}

function buyProfileBackground(message, selection) {
    return buyProfileCosmetic(message, selection);
}

function resetProfileBackground(message) {
    const { account, scope } = getAccount(message);
    const cosmetics = account.cosmetics;
    if (!cosmetics || typeof cosmetics !== "object") {
        return { changed: false };
    }
    const changed = Boolean(cosmetics.background);
    cosmetics.background = null;
    saveScope(scope, loadScope(scope));
    return { changed };
}

function sellProfileCosmetic(message, cosmeticId) {
    const idText = String(cosmeticId || "").trim();
    if (!/^\d+$/.test(idText)) return { sold: false, reason: "invalid-id" };
    const id = Number(idText);
    if (!Number.isSafeInteger(id)) return { sold: false, reason: "invalid-id" };
    const categories = [
        { type: "background", field: "backgrounds", selectedField: "background", items: profileCosmetics.PROFILE_BACKGROUNDS, normalize: profileCosmetics.normalizeProfileBackground, getPrice: profileCosmetics.getProfileBackgroundPrice },
        { type: "outline", field: "outlines", selectedField: "outline", items: profileCosmetics.PROFILE_OUTLINES, normalize: profileCosmetics.normalizeProfileOutline, getPrice: profileCosmetics.getProfileOutlinePrice },
        { type: "circle", field: "circles", selectedField: "circle", items: profileCosmetics.PROFILE_CIRCLES, normalize: profileCosmetics.normalizeProfileCircle, getPrice: profileCosmetics.getProfileCirclePrice },
        { type: "effect", field: "effects", selectedField: "effect", items: profileCosmetics.PROFILE_EFFECTS, normalize: profileCosmetics.normalizeProfileEffect, getPrice: profileCosmetics.getProfileEffectPrice }
    ];
    const category = categories.find(entry =>
        Object.values(entry.items).some(item => item.id === id)
    );
    if (!category) return { sold: false, reason: "invalid-cosmetic" };
    const item = Object.values(category.items).find(candidate => candidate.id === id);
    const key = Object.keys(category.items).find(candidate => category.items[candidate] === item);
    const { account, scope } = getAccount(message);
    const cosmetics = account.cosmetics && typeof account.cosmetics === "object"
        ? account.cosmetics
        : {};
    const owned = Array.isArray(cosmetics[category.field])
        ? cosmetics[category.field].map(category.normalize).filter(Boolean)
        : [];
    if (!owned.includes(key)) {
        return { sold: false, reason: "not-owned", item, type: category.type };
    }
    const price = Math.floor(category.getPrice(key) / 2);
    if (!Number.isSafeInteger(account.balance + price)) {
        throw new Error("O saldo ultrapassaria o limite permitido.");
    }
    account.balance += price;
    account.cosmetics = {
        ...cosmetics,
        [category.field]: owned.filter(ownedKey => ownedKey !== key),
        [category.selectedField]: cosmetics[category.selectedField] === key
            ? null
            : cosmetics[category.selectedField]
    };
    saveScope(scope, loadScope(scope));
    return {
        sold: true,
        type: category.type,
        item,
        price,
        balance: account.balance
    };
}

function resetProfileOutline(message) {
    const { account, scope } = getAccount(message);
    const cosmetics = account.cosmetics;
    if (!cosmetics || typeof cosmetics !== "object") {
        return { changed: false };
    }
    const changed = Boolean(cosmetics.outline);
    cosmetics.outline = null;
    saveScope(scope, loadScope(scope));
    return { changed };
}

function resetProfileCircle(message) {
    const { account, scope } = getAccount(message);
    const cosmetics = account.cosmetics;
    if (!cosmetics || typeof cosmetics !== "object") return { changed: false };
    const changed = Boolean(cosmetics.circle);
    cosmetics.circle = null;
    saveScope(scope, loadScope(scope));
    return { changed };
}

function resetProfileEffect(message) {
    const { account, scope } = getAccount(message);
    const cosmetics = account.cosmetics;
    if (!cosmetics || typeof cosmetics !== "object") return { changed: false };
    const changed = Boolean(cosmetics.effect);
    cosmetics.effect = null;
    saveScope(scope, loadScope(scope));
    return { changed };
}

function listAccounts(message) {
    const scope = getScope(message);
    if (!scope) return [];
    return Object.values(loadScope(scope).accounts)
        .filter(account => account && typeof account === "object")
        .sort((left, right) =>
            getTotalBalance(right) - getTotalBalance(left) ||
            String(left.displayName || left.username || left.userId).localeCompare(
                String(right.displayName || right.username || right.userId),
                "pt-BR"
            )
        );
}

function getRobberyHistory(message, direction) {
    if (direction !== "outgoing" && direction !== "incoming") {
        throw new Error("Tipo de histórico de roubo inválido.");
    }

    const { account, scope } = getAccount(message);
    const store = loadScope(scope);
    const today = getLocalDate();
    let userIds;
    let changed = false;

    if (direction === "outgoing") {
        if (account.robberyDate !== today) {
            if (!Array.isArray(account.robbedUserIds) || account.robbedUserIds.length) {
                account.robbedUserIds = [];
                changed = true;
            }
            userIds = [];
        } else if (Array.isArray(account.robbedUserIds)) {
            userIds = account.robbedUserIds;
        } else {
            account.robbedUserIds = [];
            userIds = account.robbedUserIds;
            changed = true;
        }
    } else {
        if (account.robberyReceivedDate !== today) {
            account.robberyReceivedDate = today;
            account.robbedByUserIds = [];
            changed = true;
        } else if (Array.isArray(account.robbedByUserIds)) {
            userIds = account.robbedByUserIds;
        } else {
            account.robbedByUserIds = [];
            userIds = account.robbedByUserIds;
            changed = true;
        }
        userIds = account.robbedByUserIds;
    }

    if (changed) saveScope(scope, store);
    return userIds
        .map(userId => ({ userId, account: store.accounts[String(userId)] }))
        .filter(entry => entry.account && typeof entry.account === "object")
        .map(({ userId, account: other }) => ({
            userId: String(other.userId || userId),
            name: other.displayName || other.username || String(other.userId || userId)
        }));
}

function refreshNames(message) {
    const scope = getScope(message);
    if (!scope) return false;
    const dataFile = getScopeFile(scope);
    if (!fs.existsSync(dataFile)) return false;
    try {
        JSON.parse(fs.readFileSync(dataFile, "utf8"));
    } catch (error) {
        console.error(`[ECONOMY] Não foi possível atualizar nomes em ${dataFile}:`, error);
        return false;
    }
    const data = loadScope(scope);
    let changed = false;
    if (scope.name && data.scopeName !== scope.name) {
        data.scopeName = scope.name;
        changed = true;
    }
    const account = data.accounts[String(message.userId)];
    if (account) {
        if (message.displayName && account.displayName !== message.displayName) {
            account.displayName = message.displayName;
            changed = true;
        }
        if (message.username && account.username !== message.username) {
            account.username = message.username;
            changed = true;
        }
    }
    if (changed) saveScope(scope, data);
    return changed;
}

function resetBalance(message, userId) {
    const scope = getScope(message);
    if (!scope || userId === null || userId === undefined) return null;
    const store = loadScope(scope);
    const account = store.accounts[String(userId)];
    if (!account || typeof account !== "object") return null;
    const previousBalance = Math.max(0, Number(account.balance) || 0);
    const previousVaultBalance = Math.max(0, Number(account.vaultBalance) || 0);
    account.balance = 0;
    account.vaultBalance = 0;
    store.resetAt = new Date().toISOString();
    saveScope(scope, store);
    recordAuditLog(message, "balance",
        `👤 ${auditLogs.describeActor(message)}\n` +
        `👥 Membro: ${auditLogs.formatMember(message, userId, account.displayName || account.username)}\n` +
        `💳 Carteira: ${formatMoney(previousBalance)} → ${formatMoney(0)}\n` +
        `🔒 Cofre: ${formatMoney(previousVaultBalance)} → ${formatMoney(0)}`);
    return { ...account, previousBalance, previousVaultBalance };
}

function resetAllBalances(message) {
    const scope = getScope(message);
    if (!scope) return null;
    const store = loadScope(scope);
    const accounts = Object.values(store.accounts)
        .filter(account => account && typeof account === "object");
    for (const account of accounts) {
        account.balance = 0;
        account.vaultBalance = 0;
    }
    store.resetAt = new Date().toISOString();
    saveScope(scope, store);
    recordAuditLog(message, "balance",
        `${auditLogs.describeActor(message)} zerou os saldos de todos os membros (${accounts.length} contas).`);
    return accounts.length;
}

function getBalancePosition(message, userId) {
    const scope = getScope(message);
    if (!scope || userId === null || userId === undefined) return null;
    const store = loadScope(scope);
    const accounts = Object.values(store.accounts)
        .filter(account => account && typeof account === "object")
        .sort((a, b) => {
            const balance = account => store.includeVaultInRanking
                ? getTotalBalance(account)
                : Number(account.balance) || 0;
            return balance(b) - balance(a);
        });
    const index = accounts.findIndex(account => String(account.userId) === String(userId));
    return index === -1 ? null : index + 1;
}

function adjustBalance(message, target, amount, operation) {
    const scope = getScope(message);
    if (!scope) {
        throw new Error("A economia não está disponível em conversas privadas.");
    }
    if (!target || !target.userId) {
        return null;
    }

    const store = loadScope(scope);
    const account = store.accounts[String(target.userId)];
    if (!account || typeof account !== "object") {
        return null;
    }

    const previousBalance = Number(account.balance) || 0;

    if (operation === "set") {
        account.balance = amount;
    } else if (operation === "add") {
        account.balance = previousBalance + amount;
    } else {
        account.balance = previousBalance - amount;
    }

    saveScope(scope, store);
    const change = account.balance - previousBalance;
    recordAuditLog(message, "balance",
        `👤 Responsável: ${auditLogs.describeActor(message)}\n` +
        `👥 Membro: ${auditLogs.formatMember(message, target.userId, target.displayName || target.username || account.displayName || account.username)}\n` +
        `💰 Ação: ${operation === "set" ? "saldo definido" : operation === "add" ? "saldo adicionado" : "saldo removido"}\n` +
        `📊 Saldo: ${formatMoney(previousBalance)} → ${formatMoney(account.balance)}\n` +
        `↕️ Variação: ${change >= 0 ? "+" : ""}${formatMoney(change)}`);
    return {
        previousBalance,
        balance: account.balance,
        account,
        scope
    };
}

function adjustMonochromes(message, target, quantity, operation) {
    const scope = getScope(message);
    if (!scope) {
        throw new Error("A economia não está disponível em conversas privadas.");
    }
    if (!target || !target.userId) return null;
    if (!Number.isSafeInteger(quantity) || quantity < 0 ||
        !["set", "add", "remove"].includes(operation)) {
        throw new Error("Quantidade ou operação de monocromos inválida.");
    }

    const store = loadScope(scope);
    const account = store.accounts[String(target.userId)];
    if (!account || typeof account !== "object") return null;
    const previousMonochromes = Object.prototype.hasOwnProperty.call(account, "monochromes")
        ? account.monochromes
        : 0;
    if (!Number.isSafeInteger(previousMonochromes) || previousMonochromes < 0) {
        throw new Error("O saldo de monocromos desta conta está inválido.");
    }
    if (operation === "remove" && quantity > previousMonochromes) {
        return { insufficient: true, previousMonochromes };
    }

    const monochromes = operation === "set"
        ? quantity
        : operation === "add"
            ? previousMonochromes + quantity
            : previousMonochromes - quantity;
    if (!Number.isSafeInteger(monochromes) || monochromes < 0) {
        return { limitExceeded: true, previousMonochromes };
    }

    account.monochromes = monochromes;
    saveScope(scope, store);
    recordAuditLog(message, "balance",
        `🎟️ Responsável: ${auditLogs.describeActor(message)}\n` +
        `👥 Membro: ${auditLogs.formatMember(message, target.userId, target.displayName || target.username || account.displayName || account.username)}\n` +
        `🎟️ Ação: ${operation === "set" ? "monocromos definidos" : operation === "add" ? "monocromos adicionados" : "monocromos removidos"}\n` +
        `📊 Monocromos: ${previousMonochromes} → ${monochromes}`);
    return { previousMonochromes, monochromes, account, scope };
}

function adjustPolychromes(message, target, quantity, operation) {
    const scope = getScope(message);
    if (!scope) {
        throw new Error("A economia não está disponível em conversas privadas.");
    }
    if (!target || !target.userId) return null;
    if (!Number.isSafeInteger(quantity) || quantity < 0 ||
        !["set", "add", "remove"].includes(operation)) {
        throw new Error("Quantidade ou operação de policromos inválida.");
    }

    const store = loadScope(scope);
    const account = store.accounts[String(target.userId)];
    if (!account || typeof account !== "object") return null;
    const previousPolychromes = Object.prototype.hasOwnProperty.call(account, "polychromes")
        ? account.polychromes
        : 0;
    if (!Number.isSafeInteger(previousPolychromes) || previousPolychromes < 0) {
        throw new Error("O saldo de policromos desta conta está inválido.");
    }
    if (operation === "remove" && quantity > previousPolychromes) {
        return { insufficient: true, previousPolychromes };
    }

    const polychromes = operation === "set"
        ? quantity
        : operation === "add"
            ? previousPolychromes + quantity
            : previousPolychromes - quantity;
    if (!Number.isSafeInteger(polychromes) || polychromes < 0) {
        return { limitExceeded: true, previousPolychromes };
    }

    account.polychromes = polychromes;
    saveScope(scope, store);
    recordAuditLog(message, "balance",
        `🎟️ Responsável: ${auditLogs.describeActor(message)}\n` +
        `👥 Membro: ${auditLogs.formatMember(message, target.userId, target.displayName || target.username || account.displayName || account.username)}\n` +
        `🎟️ Ação: ${operation === "set" ? "policromos definidos" : operation === "add" ? "policromos adicionados" : "policromos removidos"}\n` +
        `📊 Policromos: ${previousPolychromes} → ${polychromes}`);
    return { previousPolychromes, polychromes, account, scope };
}

function createDailyProfits() {
    return DAILY_PROFIT_KEYS.reduce((profits, key) => {
        profits[key] = 0;
        return profits;
    }, {});
}

function ensureDailyProfitData(account) {
    if (!account.dailyProfitDate) account.dailyProfitDate = null;
    if (!account.dailyProfits || typeof account.dailyProfits !== "object" || Array.isArray(account.dailyProfits)) {
        account.dailyProfits = createDailyProfits();
    }
    for (const key of DAILY_PROFIT_KEYS) {
        if (!Number.isFinite(Number(account.dailyProfits[key]))) {
            account.dailyProfits[key] = 0;
        }
    }
}

function recordDailyProfit(account, key, amount) {
    ensureDailyProfitData(account);
    const today = getLocalDate();
    if (account.dailyProfitDate !== today) {
        account.dailyProfitDate = today;
        account.dailyProfits = createDailyProfits();
    }
    if (Object.prototype.hasOwnProperty.call(account.dailyProfits, key)) {
        account.dailyProfits[key] += Number(amount) || 0;
    }
}

function ensureDailyRewardStock(account, cfg) {
    const today = getLocalDate();
    if (account[cfg.dateField] !== today) {
        account[cfg.dateField] = today;
        account[cfg.remainingField] = cfg.stock;
    } else if (!Number.isSafeInteger(account[cfg.remainingField]) ||
        account[cfg.remainingField] < 0 ||
        account[cfg.remainingField] > cfg.stock) {
        throw new Error(`A cota diária de recompensas (${cfg.label}) está inválida.`);
    }

    if (!Object.prototype.hasOwnProperty.call(account, cfg.ledgerField)) {
        account[cfg.ledgerField] = [];
    } else if (!Array.isArray(account[cfg.ledgerField]) ||
        account[cfg.ledgerField].some(entry =>
            !entry || typeof entry !== "object" || typeof entry.id !== "string" ||
            !entry.id || !Number.isSafeInteger(entry.amount) || entry.amount < 0 ||
            typeof entry.awarded !== "boolean"
        ) ||
        new Set(account[cfg.ledgerField].map(entry => entry.id)).size !== account[cfg.ledgerField].length) {
        throw new Error(`O histórico de recompensas (${cfg.label}) está inválido.`);
    }
}

function claimDailyRewardStock(message, rewardId, amount, cfg) {
    if (typeof rewardId !== "string" || !rewardId ||
        !Number.isSafeInteger(amount) || amount < 0 ||
        amount > cfg.maxAmount) {
        throw new Error(`A recompensa (${cfg.label}) é inválida.`);
    }

    const { account, scope } = getAccount(message);
    ensureDailyRewardStock(account, cfg);
    const previous = account[cfg.ledgerField].find(entry => entry.id === rewardId);
    if (previous) {
        return {
            awarded: previous.awarded,
            alreadyApplied: true,
            amount: previous.amount,
            remaining: account[cfg.remainingField]
        };
    }
    if (account[cfg.remainingField] <= 0) {
        return {
            awarded: false,
            alreadyApplied: false,
            amount: 0,
            remaining: 0
        };
    }
    if (!Number.isSafeInteger(account.balance + amount)) {
        throw new Error("O saldo SatCoins ultrapassou o limite permitido.");
    }

    account[cfg.remainingField] -= 1;
    account.balance += amount;
    account[cfg.ledgerField].push({
        id: rewardId,
        amount,
        awarded: true
    });
    recordDailyProfit(account, cfg.profitKey, amount);
    saveScope(scope, loadScope(scope));
    return {
        awarded: true,
        alreadyApplied: false,
        amount,
        remaining: account[cfg.remainingField]
    };
}

const RPG_REWARD_CFG = {
    label: "RPG",
    dateField: "rpgBattleRewardDate",
    remainingField: "rpgBattleRewardRemaining",
    ledgerField: "rpgBattleRewardLedger",
    profitKey: "rpgBattle",
    stock: RPG_BATTLE_REWARD_STOCK,
    maxAmount: RPG_BATTLE_REWARD_MAX
};

const VELHA_REWARD_CFG = {
    label: "Jogo da Velha",
    dateField: "velhaRewardDate",
    remainingField: "velhaRewardRemaining",
    ledgerField: "velhaRewardLedger",
    profitKey: "velha",
    stock: VELHA_REWARD_STOCK,
    maxAmount: VELHA_REWARD_MAX
};

const FORCA_REWARD_CFG = {
    label: "Forca",
    dateField: "forcaRewardDate",
    remainingField: "forcaRewardRemaining",
    ledgerField: "forcaRewardLedger",
    profitKey: "forca",
    stock: FORCA_REWARD_STOCK,
    maxAmount: FORCA_REWARD_MAX
};

const RODA_RODA_REWARD_CFG = {
    label: "Roda a Roda",
    dateField: "rodaRodaRewardDate",
    remainingField: "rodaRodaRewardRemaining",
    ledgerField: "rodaRodaRewardLedger",
    profitKey: "rodaRoda",
    stock: RODA_RODA_REWARD_STOCK,
    maxAmount: RODA_RODA_REWARD_MAX
};

function ensureRpgBattleRewardStock(account) {
    return ensureDailyRewardStock(account, RPG_REWARD_CFG);
}

function claimRpgBattleReward(message, rewardId, amount) {
    return claimDailyRewardStock(message, rewardId, amount, RPG_REWARD_CFG);
}

function ensureVelhaRewardStock(account) {
    return ensureDailyRewardStock(account, VELHA_REWARD_CFG);
}

function claimVelhaReward(message, rewardId, amount) {
    return claimDailyRewardStock(message, rewardId, amount, VELHA_REWARD_CFG);
}

function claimForcaReward(message, rewardId, amount) {
    return claimDailyRewardStock(message, rewardId, amount, FORCA_REWARD_CFG);
}

function claimRodaRodaReward(message, rewardId, amount) {
    return claimDailyRewardStock(message, rewardId, amount, RODA_RODA_REWARD_CFG);
}

function getDailyProfits(message) {
    const { account } = getAccount(message);
    ensureDailyProfitData(account);
    if (account.dailyProfitDate !== getLocalDate()) {
        return {
            date: getLocalDate(),
            profits: createDailyProfits(),
            total: 0
        };
    }
    const profits = { ...createDailyProfits(), ...account.dailyProfits };
    return {
        date: account.dailyProfitDate,
        profits,
        total: Object.values(profits).reduce((total, amount) => total + Number(amount || 0), 0)
    };
}

function getDailyTaskStatuses(message) {
    const { account, scope } = getAccount(message);
    const store = loadScope(scope);
    const today = getLocalDate();
    const now = new Date();
    const resetAt = new Date(now);
    resetAt.setHours(24, 0, 0, 0);
    const secondsUntilReset = Math.max(0, Math.ceil((resetAt.getTime() - now.getTime()) / 1000));
    const vip = isCommunityVipActive(message, message.userId)
        ? store.communityVip
        : null;
    const vaultDailyLimit = vip?.vaultWithdrawalsPerDay || 1;
    const tasks = [
        { key: "resgate", name: "Resgate diário", emoji: "🎁", command: "resgatar", date: account.lastClaimDate, count: account.lastClaimDate === today ? 1 : 0, limit: 1 },
        { key: "trabalho", name: "Trabalho", emoji: "💼", command: "trabalhar", date: account.workDate, count: account.workCount, limit: MAX_WORKS_PER_DAY },
        { key: "pesca", name: "Pesca", emoji: "🎣", command: "pescar", date: account.fishingDate, count: account.fishingCount, limit: MAX_WORKS_PER_DAY },
        { key: "mineracao", name: "Mineração", emoji: "⛏️", command: "minerar", date: account.miningDate, count: account.miningCount, limit: MAX_WORKS_PER_DAY },
        { key: "cassino", name: "Cassino", emoji: "🎰", command: "cassino", date: account.casinoDate, count: account.casinoCount, limit: MAX_CASINO_PER_DAY },
        { key: "transferencia", name: "Transferências", emoji: "📤", command: "transferir", date: account.transferDate, count: account.transferCount, limit: MAX_TRANSFERS_PER_DAY },
        { key: "roubo", name: "Roubos", emoji: "🥷", command: "roubar", date: account.robberyDate, count: account.robberyCount, limit: MAX_ROBBERIES_PER_DAY },
        { key: "depositoCofre", name: "Depósito no cofre", emoji: "🏦", command: "cofre depositar", date: account.vaultDepositDate, count: account.vaultDepositCount, limit: vaultDailyLimit },
        { key: "saqueCofre", name: "Saque do cofre", emoji: "🏧", command: "cofre sacar", date: account.vaultWithdrawDate, count: account.vaultWithdrawCount, limit: vaultDailyLimit }
    ];
    if (isRpgEnabled(message)) {
        const remaining = Number.isSafeInteger(account.rpgBattleRewardRemaining)
            ? Math.max(0, Math.min(RPG_BATTLE_REWARD_STOCK, account.rpgBattleRewardRemaining))
            : RPG_BATTLE_REWARD_STOCK;
        tasks.push({
            key: "rpgBatalha",
            name: "Recompensas de batalha",
            emoji: "⚔️",
            command: "rpg",
            date: account.rpgBattleRewardDate,
            count: account.rpgBattleRewardDate === today ? RPG_BATTLE_REWARD_STOCK - remaining : 0,
            limit: RPG_BATTLE_REWARD_STOCK
        });
    }
    if (isEnabled(message)) {
        const remainingVelha = Number.isSafeInteger(account.velhaRewardRemaining)
            ? Math.max(0, Math.min(VELHA_REWARD_STOCK, account.velhaRewardRemaining))
            : VELHA_REWARD_STOCK;
        tasks.push({
            key: "velha",
            name: "Recompensas de jogo da velha",
            emoji: "❌",
            command: "velha",
            date: account.velhaRewardDate,
            count: account.velhaRewardDate === today ? VELHA_REWARD_STOCK - remainingVelha : 0,
            limit: VELHA_REWARD_STOCK
        });
        const remainingForca = Number.isSafeInteger(account.forcaRewardRemaining)
            ? Math.max(0, Math.min(FORCA_REWARD_STOCK, account.forcaRewardRemaining))
            : FORCA_REWARD_STOCK;
        tasks.push({
            key: "forca",
            name: "Recompensas de forca",
            emoji: "🪢",
            command: "forca",
            date: account.forcaRewardDate,
            count: account.forcaRewardDate === today ? FORCA_REWARD_STOCK - remainingForca : 0,
            limit: FORCA_REWARD_STOCK
        });
        const remainingRoda = Number.isSafeInteger(account.rodaRodaRewardRemaining)
            ? Math.max(0, Math.min(RODA_RODA_REWARD_STOCK, account.rodaRodaRewardRemaining))
            : RODA_RODA_REWARD_STOCK;
        tasks.push({
            key: "rodaRoda",
            name: "Recompensas de roda a roda",
            emoji: "🎡",
            command: "roda",
            date: account.rodaRodaRewardDate,
            count: account.rodaRodaRewardDate === today ? RODA_RODA_REWARD_STOCK - remainingRoda : 0,
            limit: RODA_RODA_REWARD_STOCK
        });
    }

    return tasks.map(task => {
        const used = task.date === today
            ? Math.min(task.limit, Math.max(0, Math.floor(Number(task.count) || 0)))
            : 0;
        const remaining = task.limit - used;
        return {
            key: task.key,
            name: task.name,
            emoji: task.emoji,
            command: task.command,
            used,
            limit: task.limit,
            remaining,
            available: remaining > 0,
            secondsUntilReset
        };
    });
}

function findAccount(message, identifier) {
    const scope = getScope(message);
    if (!scope || identifier === null || identifier === undefined) {
        return null;
    }

    const normalized = String(identifier).trim().replace(/^@/, "").toLowerCase();
    if (!normalized) return null;

    const store = loadScope(scope);
    const account = Object.values(store.accounts).find(item => {
        if (!item || typeof item !== "object") return false;
        const matches = [item.userId, item.username, item.displayName]
            .filter(Boolean)
            .some(value => String(value).replace(/^@/, "").toLowerCase() === normalized);
        if (matches) return true;

        if (scope.platform === "whatsapp") {
            const identifierDigits = normalized.replace(/\D/g, "");
            return identifierDigits.length > 0 &&
                String(item.userId).replace(/\D/g, "") === identifierDigits;
        }

        return false;
    });

    return account || null;
}

function getRanking(message, order = "rich", limit = 5) {
    const scope = getScope(message);
    if (!scope) {
        throw new Error("A economia não está disponível em conversas privadas.");
    }

    const store = loadScope(scope);
    return Object.values(store.accounts)
        .filter(account => account && typeof account === "object")
        .sort((a, b) => {
            const getRankBalance = account => store.includeVaultInRanking
                ? getTotalBalance(account)
                : Number(account.balance) || 0;
            const difference = getRankBalance(b) - getRankBalance(a);
            return order === "poor" ? -difference : difference;
        })
        .slice(0, limit)
        .map(account => {
            const central = typeof centralAccounts.findByPlatform === "function"
                ? centralAccounts.findByPlatform(scope.platform, String(account.userId))
                : null;
            const platformAccount = central?.platformAccounts?.find(item =>
                item.platform === scope.platform && String(item.platformId) === String(account.userId)
            );

            return {
                userId: String(account.userId),
                username: account.username || platformAccount?.username || null,
                name: account.displayName || account.username || platformAccount?.displayName || platformAccount?.username || central?.name || "Usuário",
                balance: store.includeVaultInRanking
                    ? getTotalBalance(account)
                    : Number(account.balance) || 0,
                walletBalance: Number(account.balance) || 0,
                vaultBalance: Number(account.vaultBalance) || 0,
                includesVault: store.includeVaultInRanking
            };
        });
}

function canClaimDaily(message) {
    return getAccount(message).account.lastClaimDate !== getLocalDate();
}

function claimDaily(message) {
    const { account, scope } = getAccount(message);
    const today = getLocalDate();

    if (account.lastClaimDate === today) {
        return {
            claimed: false,
            amount: 0,
            balance: account.balance,
            monochromeGranted: false,
            monochromesGranted: 0,
            monochromes: account.monochromes,
            vipBonusSatcoins: 0,
            vipBonusMonochromes: 0,
            scope
        };
    }

    const vipBonus = getCommunityVipDailyBonus(message);
    const amount = DAILY_REWARD + vipBonus.satcoins;
    if (!Number.isSafeInteger(amount) || !Number.isSafeInteger(account.balance + amount) ||
        !Number.isSafeInteger(account.monochromes + vipBonus.monochromes)) {
        throw new Error("O bônus diário excede o limite seguro da economia.");
    }
    account.balance += amount;
    recordDailyProfit(account, "resgate", amount);
    account.lastClaimDate = today;
    const baseMonochromeGranted = isSpecializedSignalSearchEnabled(message) &&
        account.monochromes === 0;
    const monochromesGranted = (baseMonochromeGranted ? 1 : 0) + vipBonus.monochromes;
    account.monochromes += monochromesGranted;
    saveScope(scope, loadScope(scope));

    return {
        claimed: true,
        amount,
        baseAmount: DAILY_REWARD,
        vipBonusSatcoins: vipBonus.satcoins,
        vipBonusMonochromes: vipBonus.monochromes,
        balance: account.balance,
        monochromeGranted: monochromesGranted > 0,
        monochromesGranted,
        monochromes: account.monochromes,
        scope
    };
}

function rollDailyWorkOutcome() {
    const roll = Math.random();
    if (roll < DAILY_WORK_REWARDS.badChance) {
        return {
            type: "bad",
            amount: -randomInteger(DAILY_WORK_REWARDS.badMin, DAILY_WORK_REWARDS.badMax)
        };
    }
    if (roll < DAILY_WORK_REWARDS.badChance + DAILY_WORK_REWARDS.neutralChance) {
        return { type: "neutral", amount: 0 };
    }
    if (roll < DAILY_WORK_REWARDS.badChance + DAILY_WORK_REWARDS.neutralChance + DAILY_WORK_REWARDS.goodChance) {
        return {
            type: "good",
            amount: randomInteger(DAILY_WORK_REWARDS.goodMin, DAILY_WORK_REWARDS.goodMax)
        };
    }
    return {
        type: "epic",
        amount: randomInteger(DAILY_WORK_REWARDS.goodMin, DAILY_WORK_REWARDS.goodMax) * DAILY_WORK_REWARDS.epicMultiplier
    };
}

function work(message, jobs, events) {
    const { account, scope } = getAccount(message);
    const today = getLocalDate();

    if (account.workDate !== today) {
        account.workDate = today;
        account.workCount = 0;
    }

    if (account.workCount >= MAX_WORKS_PER_DAY) {
        return {
            worked: false,
            remaining: 0,
            balance: account.balance,
            scope
        };
    }

    const availableJobs = jobs.filter(job => job.name !== account.lastJob);
    const job = pickRandom(availableJobs.length ? availableJobs : jobs);
    const { type: outcome, amount } = rollDailyWorkOutcome();
    let event = null;

    if (outcome === "bad") {
        event = pickRandom(events.bad);
    } else if (outcome === "neutral") {
        event = pickRandom(events.neutral);
    } else if (outcome === "epic") {
        event = pickRandom(events.epic);
    }

    account.balance += amount;
    recordDailyProfit(account, "trabalho", amount);
    account.workCount += 1;
    account.lastJob = job.name;
    saveScope(scope, loadScope(scope));

    return {
        worked: true,
        job: job.name,
        description: job.description,
        event,
        outcome,
        amount,
        remaining: MAX_WORKS_PER_DAY - account.workCount,
        balance: account.balance,
        scope
    };
}

function canWork(message) {
    const { account } = getAccount(message);
    return account.workDate !== getLocalDate() || account.workCount < MAX_WORKS_PER_DAY;
}

function fish(message, events) {
    const { account, scope } = getAccount(message);
    const today = getLocalDate();

    if (account.fishingDate !== today) {
        account.fishingDate = today;
        account.fishingCount = 0;
    }

    if (account.fishingCount >= MAX_WORKS_PER_DAY) {
        return {
            fished: false,
            remaining: 0,
            balance: account.balance,
            scope
        };
    }

    const { type, amount } = rollDailyWorkOutcome();
    const event = pickRandom(events[type]);

    account.balance += amount;
    recordDailyProfit(account, "pesca", amount);
    account.fishingCount += 1;
    saveScope(scope, loadScope(scope));

    return {
        fished: true,
        type,
        event,
        amount,
        remaining: MAX_WORKS_PER_DAY - account.fishingCount,
        balance: account.balance,
        scope
    };
}

function canFish(message) {
    const { account } = getAccount(message);
    return account.fishingDate !== getLocalDate() || account.fishingCount < MAX_WORKS_PER_DAY;
}

function mine(message, events) {
    const { account, scope } = getAccount(message);
    const today = getLocalDate();

    if (account.miningDate !== today) {
        account.miningDate = today;
        account.miningCount = 0;
    }

    if (account.miningCount >= MAX_WORKS_PER_DAY) {
        return {
            mined: false,
            remaining: 0,
            balance: account.balance,
            scope
        };
    }

    const { type, amount } = rollDailyWorkOutcome();
    let event;
    let mineral = null;

    if (type === "good" || type === "epic") {
        mineral = pickRandom(events.minerals[type]);
        event = pickRandom(events[type]).replace("{mineral}", mineral);
    } else {
        event = pickRandom(events[type]);
    }

    account.balance += amount;
    recordDailyProfit(account, "mineracao", amount);
    account.miningCount += 1;
    saveScope(scope, loadScope(scope));

    return {
        mined: true,
        type,
        mineral,
        event,
        amount,
        remaining: MAX_WORKS_PER_DAY - account.miningCount,
        balance: account.balance,
        scope
    };
}

function canMine(message) {
    const { account } = getAccount(message);
    return account.miningDate !== getLocalDate() || account.miningCount < MAX_WORKS_PER_DAY;
}

function getWebTaskState(message) {
    const { account } = getAccount(message);
    return account.webTask && typeof account.webTask === "object"
        ? { ...account.webTask }
        : null;
}

function startWebTask(message, task, cooldownMs, now = Date.now(), options = {}) {
    if (!WEB_ECONOMY_TASKS.has(task)) throw new Error("Tarefa econômica inválida.");
    if (!Number.isSafeInteger(cooldownMs) || cooldownMs < 1 ||
        !Number.isSafeInteger(now) || now < 0 ||
        !Number.isSafeInteger(now + cooldownMs)) {
        throw new Error("Intervalo da tarefa inválido.");
    }
    if (task === "cassino" && (!Number.isSafeInteger(options?.bet) || options.bet <= 0)) {
        throw new Error("Aposta inválida.");
    }
    const targetId = task === "roubo" ? String(options?.targetId || "").trim() : null;
    if (task === "roubo" && (!targetId || !getAccountByUser(message, targetId))) {
        throw new Error("Selecione uma vítima com carteira neste grupo ou servidor.");
    }
    if (task === "roubo" && targetId === String(message.userId)) {
        throw new Error("Você não pode roubar a si mesmo.");
    }

    const { account, scope } = getAccount(message);
    if (account.webTask?.status === "pending") {
        return {
            ...account.webTask,
            reused: account.webTask.task === task,
            conflict: account.webTask.task !== task
        };
    }

    account.webTask = {
        id: crypto.randomBytes(16).toString("hex"),
        task,
        ...(task === "cassino" ? { bet: options.bet } : {}),
        ...(task === "roubo" ? { targetId } : {}),
        status: "pending",
        startedAt: now,
        completesAt: now + cooldownMs,
        result: null
    };
    saveScope(scope, loadScope(scope));
    return { ...account.webTask, reused: false, conflict: false };
}

function normalizeWebTaskResult(result) {
    if (typeof result === "string") return result.slice(0, 2000);
    if (!result || typeof result !== "object" || Array.isArray(result)) {
        throw new Error("Resultado da tarefa inválido.");
    }

    const allowedFields = new Set([
        "type", "title", "icon", "success", "message", "amountLabel",
        "amountFormatted", "balanceFormatted", "monochromeText", "resultLabel",
        "resultValue", "extraLabel", "extraValue", "remainingLabel", "remaining", "xp"
    ]);
    const normalized = {};
    for (const [key, value] of Object.entries(result)) {
        if (!allowedFields.has(key)) continue;
        if (typeof value === "string") normalized[key] = value.slice(0, 500);
        else if (typeof value === "number" && Number.isFinite(value)) normalized[key] = value;
        else if (typeof value === "boolean" || value === null) normalized[key] = value;
    }
    if (!Object.keys(normalized).length) throw new Error("Resultado da tarefa inválido.");
    return normalized;
}

function completeWebTask(message, taskId, result, now = Date.now()) {
    if (typeof taskId !== "string" || !taskId ||
        !Number.isSafeInteger(now) || now < 0) {
        throw new Error("Conclusão da tarefa inválida.");
    }
    const safeResult = normalizeWebTaskResult(result);

    const { account, scope } = getAccount(message);
    const task = account.webTask;
    if (!task || task.id !== taskId) {
        return { completed: false, reason: "not_found", state: task ? { ...task } : null };
    }
    if (task.status === "completed") {
        return { completed: true, replayed: true, state: { ...task } };
    }
    if (task.status !== "pending") {
        return { completed: false, reason: "not_pending", state: { ...task } };
    }
    if (now < task.completesAt) {
        return {
            completed: false,
            reason: "cooldown",
            remainingMs: task.completesAt - now,
            state: { ...task }
        };
    }

    account.webTask = {
        ...task,
        status: "completed",
        completedAt: now,
        result: safeResult
    };
    saveScope(scope, loadScope(scope));
    return { completed: true, replayed: false, state: { ...account.webTask } };
}

function clearWebTask(message, taskId) {
    if (typeof taskId !== "string" || !taskId) {
        return { cleared: false, reason: "invalid_id" };
    }
    const { account, scope } = getAccount(message);
    const task = account.webTask;
    if (!task || task.id !== taskId) {
        return { cleared: false, reason: "not_found", state: task ? { ...task } : null };
    }
    if (task.status === "completed") {
        return { cleared: false, reason: "already_completed", state: { ...task } };
    }
    account.webTask = null;
    saveScope(scope, loadScope(scope));
    return { cleared: true, state: null };
}

function transfer(message, recipientId, amount) {
    const senderData = getAccount(message);
    const { scope, account: sender } = senderData;
    const today = getLocalDate();

    if (sender.transferDate !== today) {
        sender.transferDate = today;
        sender.transferCount = 0;
    }

    const result = {
        transferred: false,
        reason: null,
        amount,
        balance: sender.balance,
        remaining: Math.max(0, MAX_TRANSFERS_PER_DAY - sender.transferCount),
        scope
    };

    if (!Number.isInteger(amount) || amount < MIN_TRANSFER_AMOUNT) {
        result.reason = "invalid_amount";
        return result;
    }

    if (sender.transferCount >= MAX_TRANSFERS_PER_DAY) {
        result.reason = "limit";
        return result;
    }

    if (String(sender.userId) === String(recipientId)) {
        result.reason = "self";
        return result;
    }

    if (sender.balance < amount) {
        result.reason = "insufficient_balance";
        return result;
    }

    const store = loadScope(scope);
    const recipient = store.accounts[String(recipientId)];
    if (!recipient || typeof recipient !== "object") {
        result.reason = "recipient_not_found";
        return result;
    }

    sender.balance -= amount;
    recordDailyProfit(sender, "transferenciaEnviada", -amount);
    recipient.balance = Number(recipient.balance) || 0;
    recipient.balance += amount;
    recordDailyProfit(recipient, "transferenciaRecebida", amount);
    sender.transferCount += 1;
    saveScope(scope, store);

    return {
        ...result,
        transferred: true,
        balance: sender.balance,
        recipientBalance: recipient.balance,
        remaining: MAX_TRANSFERS_PER_DAY - sender.transferCount
    };
}

function canTransfer(message) {
    const { account } = getAccount(message);
    return account.transferDate !== getLocalDate() || account.transferCount < MAX_TRANSFERS_PER_DAY;
}

function rob(message, victimId) {
    const { account: thief, scope } = getAccount(message);
    const today = getLocalDate();
    const result = {
        robbed: false,
        outcome: null,
        amount: 0,
        balance: thief.balance,
        remaining: MAX_ROBBERIES_PER_DAY,
        scope
    };

    if (thief.robberyDate !== today) {
        thief.robberyDate = today;
        thief.robberyCount = 0;
        thief.robbedUserIds = [];
    }
    if (!Array.isArray(thief.robbedUserIds)) thief.robbedUserIds = [];
    result.remaining = Math.max(0, MAX_ROBBERIES_PER_DAY - thief.robberyCount);

    if (String(thief.userId) === String(victimId)) {
        result.outcome = "self";
        return result;
    }
    if (thief.robberyCount >= MAX_ROBBERIES_PER_DAY) {
        result.outcome = "limit";
        return result;
    }
    if (thief.robbedUserIds.includes(String(victimId))) {
        result.outcome = "already_targeted";
        return result;
    }

    const store = loadScope(scope);
    const victim = store.accounts[String(victimId)];
    if (!victim || typeof victim !== "object") {
        result.outcome = "victim_not_found";
        return result;
    }

    if (victim.robberyReceivedDate !== today) {
        victim.robberyReceivedDate = today;
        victim.robbedByUserIds = [];
    }
    if (!Array.isArray(victim.robbedByUserIds)) victim.robbedByUserIds = [];
    if (!victim.robbedByUserIds.includes(String(thief.userId))) {
        victim.robbedByUserIds.push(String(thief.userId));
    }

    thief.robberyCount += 1;
    thief.robbedUserIds.push(String(victimId));
    result.remaining = MAX_ROBBERIES_PER_DAY - thief.robberyCount;

    if (Number(victim.shieldCharges) > 0) {
        victim.shieldCharges -= 1;
        result.outcome = "shield";
        result.shieldCharges = victim.shieldCharges;
        saveScope(scope, store);
        return result;
    }

    const vaultConfig = normalizeVaultConfig(store.vaultConfig);
    const targetsVault = vaultConfig.mode === "robbery" &&
        Math.random() * 100 < vaultConfig.robberyVaultChance;
    const targetBalanceField = targetsVault ? "vaultBalance" : "balance";
    victim[targetBalanceField] = Math.max(0, Number(victim[targetBalanceField]) || 0);
    result.source = targetsVault ? "vault" : "wallet";
    if (Number(victim[targetBalanceField]) < MIN_ROBBABLE_BALANCE) {
        result.outcome = "nothing";
        saveScope(scope, store);
        return result;
    }

    const wealthyVictim = Number(victim[targetBalanceField]) > 200000;
    const roll = Math.random() * 100;
    const partialChance = wealthyVictim ? 35 : 23.333333;
    const neutralChance = wealthyVictim ? 25 : 46.666667;
    const thiefLossChance = wealthyVictim ? 15 : 10;
    const totalChance = 10;
    let threshold = partialChance;

    if (roll < threshold) {
        const amount = randomInteger(MIN_ROBBABLE_BALANCE, Math.max(MIN_ROBBABLE_BALANCE, Math.floor(victim[targetBalanceField])));
        thief.balance += amount;
        victim[targetBalanceField] -= amount;
        recordDailyProfit(thief, "roubo", amount);
        recordDailyProfit(victim, "rouboSofrido", -amount);
        result.robbed = true;
        result.outcome = "partial";
        result.amount = amount;
    } else if (roll < (threshold += neutralChance)) {
        result.outcome = "failed";
    } else if (roll < (threshold += thiefLossChance)) {
        const amount = randomInteger(500, 1000);
        thief.balance -= amount;
        victim[targetBalanceField] += amount;
        recordDailyProfit(thief, "roubo", -amount);
        recordDailyProfit(victim, "rouboSofrido", amount);
        result.outcome = "caught";
        result.amount = amount;
    } else if (roll < (threshold += totalChance)) {
        const amount = Number(victim[targetBalanceField]);
        thief.balance += amount;
        victim[targetBalanceField] = 0;
        recordDailyProfit(thief, "roubo", amount);
        recordDailyProfit(victim, "rouboSofrido", -amount);
        result.robbed = true;
        result.outcome = "total";
        result.amount = amount;
    } else {
        const amount = randomInteger(5000, 15000);
        thief.balance -= amount;
        victim[targetBalanceField] += amount;
        recordDailyProfit(thief, "roubo", -amount);
        recordDailyProfit(victim, "rouboSofrido", amount);
        result.outcome = "lawsuit";
        result.amount = amount;
    }

    result.balance = thief.balance;
    saveScope(scope, store);
    return result;
}

function canRob(message) {
    const { account } = getAccount(message);
    return account.robberyDate !== getLocalDate() || account.robberyCount < MAX_ROBBERIES_PER_DAY;
}

function getStoreItems() {
    return STORE_ITEMS.map((item, index) => ({
        ...item,
        position: index + 1
    }));
}

function getCommunityVip(message) {
    const scope = getScope(message);
    if (!scope) return null;
    const vip = loadScope(scope).communityVip;
    return {
        ...vip,
        members: Object.fromEntries(Object.entries(vip.members).map(([userId, member]) => [userId, { ...member }])),
        shopOffers: vip.shopOffers.map(offer => ({ ...offer })),
        manualOffers: vip.manualOffers.map(offer => ({ ...offer })),
        orders: vip.orders.map(order => ({ ...order })),
        vipCommands: [...vip.vipCommands]
    };
}

function getCommunityVipPurchasePrice(message, storeType, regularPrice, userId = message?.userId) {
    const price = Number(regularPrice);
    if (!Number.isSafeInteger(price) || price < 0) {
        throw new Error("O preço para calcular o desconto VIP é inválido.");
    }
    const scope = getScope(message);
    if (!scope || !isCommunityVipActive(message, userId)) {
        return { regularPrice: price, price, discountBasisPoints: 0 };
    }
    const vip = normalizeCommunityVip(loadScope(scope).communityVip);
    const discountBasisPoints = vip.purchaseDiscountStores.includes(storeType)
        ? vip.purchaseDiscountBasisPoints
        : 0;
    const discountedPrice = discountBasisPoints
        ? Math.max(price > 0 ? 1 : 0, Math.round(price * (10000 - discountBasisPoints) / 10000))
        : price;
    return {
        regularPrice: price,
        price: discountedPrice,
        discountBasisPoints: discountBasisPoints && price > 0
            ? Math.round((price - discountedPrice) * 10000 / price)
            : 0
    };
}

function getDiscountedPurchasePrice(message, storeType, regularPrice, volumeDiscountPercent = 0, userId = message?.userId) {
    const vipPrice = getCommunityVipPurchasePrice(message, storeType, regularPrice, userId);
    const discountBasisPoints = Math.max(
        vipPrice.discountBasisPoints,
        Number.isSafeInteger(volumeDiscountPercent) ? volumeDiscountPercent * 100 : 0
    );
    const price = discountBasisPoints
        ? Math.max(regularPrice > 0 ? 1 : 0, Math.round(regularPrice * (10000 - discountBasisPoints) / 10000))
        : regularPrice;
    return {
        regularPrice,
        price,
        discountBasisPoints: regularPrice > 0
            ? Math.round((regularPrice - price) * 10000 / regularPrice)
            : 0
    };
}

function applyVipVaultTaxDiscount(message, taxAmount) {
    const tax = Number.isSafeInteger(taxAmount) && taxAmount > 0 ? taxAmount : 0;
    const scope = getScope(message);
    if (!scope || tax === 0 || !isCommunityVipActive(message, message?.userId)) {
        return { amount: tax, discount: 0 };
    }
    const vip = normalizeCommunityVip(loadScope(scope).communityVip);
    const discount = vip.vaultTaxDiscountType === "fixed"
        ? Math.min(tax, vip.vaultTaxDiscountAmount)
        : Math.floor(tax * vip.vaultTaxDiscountBasisPoints / 10000);
    return { amount: tax - discount, discount };
}

function getCommunityVipDailyBonus(message, userId = message?.userId) {
    const scope = getScope(message);
    if (!scope || !isCommunityVipActive(message, userId)) {
        return { satcoins: 0, monochromes: 0 };
    }
    const vip = normalizeCommunityVip(loadScope(scope).communityVip);
    return {
        satcoins: vip.dailyBonusSatcoins,
        monochromes: vip.dailyBonusMonochromes
    };
}

function getCommunityVipMarketItems(message) {
    const vip = getCommunityVip(message);
    if (!vip) return [];
    return [
        ...vip.shopOffers.map(offer => ({
            id: `vip-${offer.id}`,
            name: `VIP local · ${vipHelper.formatDurationText(offer.durationMs)}`,
            category: "VIP local",
            price: offer.price,
            quantity: null,
            rarity: null,
            vipOfferId: offer.id
        })),
        ...vip.manualOffers.map(offer => ({
            id: `vip-order-${offer.id}`,
            name: `VIP local · ${vipHelper.formatDurationText(offer.durationMs)}`,
            category: "VIP local",
            price: 0,
            priceCents: offer.priceCents,
            quantity: null,
            rarity: null,
            vipOrderOfferId: offer.id
        }))
    ];
}

function isCommunityVipActive(message, userId, now = Date.now()) {
    const vip = getCommunityVip(message);
    const member = vip?.members[String(userId)];
    if (member && (member.permanent ||
        (member.expiresAt && new Date(member.expiresAt).getTime() > now))) return true;
    if (!vip?.followGlobalVip) return false;

    const central = centralAccounts.findByPlatform?.(
        String(message?.platform || "").toLowerCase(),
        String(userId)
    );
    return Boolean(central && vipHelper.hasVip(central.id));
}

function grantCommunityVip(vip, userId, durationMs, permanent = false, now = Date.now()) {
    const id = String(userId || "").trim();
    if (!id) throw new Error("ID de membro inválido.");
    if (permanent) {
        vip.members[id] = {
            permanent: true,
            startedAt: new Date(now).toISOString(),
            expiresAt: null,
            updatedAt: new Date(now).toISOString()
        };
        return vip.members[id];
    }
    if (vip.members[id]?.permanent) {
        throw new Error("O membro já possui VIP permanente.");
    }
    if (!Number.isSafeInteger(durationMs) || durationMs <= 0) {
        throw new Error("A duração do VIP deve ser maior que zero.");
    }
    const previous = vip.members[id];
    const previousExpiry = Math.max(now, new Date(previous?.expiresAt || 0).getTime() || 0);
    const startedAt = previousExpiry > now && previous?.startedAt
        ? previous.startedAt
        : new Date(now).toISOString();
    vip.members[id] = {
        permanent: false,
        startedAt,
        expiresAt: new Date(previousExpiry + durationMs).toISOString(),
        updatedAt: new Date(now).toISOString()
    };
    return vip.members[id];
}

function setCommunityVip(message, userId, durationMs, permanent = false) {
    const scope = getScope(message);
    if (!scope) return null;
    const data = loadScope(scope);
    const member = grantCommunityVip(data.communityVip, userId, durationMs, permanent);
    saveScope(scope, data);
    return { ...member };
}

function removeCommunityVip(message, userId) {
    const scope = getScope(message);
    if (!scope) return false;
    const data = loadScope(scope);
    const removed = delete data.communityVip.members[String(userId)];
    if (removed) saveScope(scope, data);
    return removed;
}

function removeCommunityVipDuration(message, userId, durationMs) {
    const scope = getScope(message);
    if (!scope || !Number.isSafeInteger(durationMs) || durationMs <= 0) return null;
    const data = loadScope(scope);
    const id = String(userId);
    const member = data.communityVip.members[id];
    if (!member || member.permanent) return { member: member ? { ...member } : null, expired: false, permanent: Boolean(member?.permanent) };
    const expiresAt = new Date(member.expiresAt || 0).getTime();
    const nextExpiry = expiresAt - durationMs;
    if (!Number.isFinite(expiresAt) || nextExpiry <= Date.now()) {
        delete data.communityVip.members[id];
        saveScope(scope, data);
        return { member: null, expired: true, permanent: false };
    }
    member.expiresAt = new Date(nextExpiry).toISOString();
    member.updatedAt = new Date().toISOString();
    saveScope(scope, data);
    return { member: { ...member }, expired: false, permanent: false };
}

function setCommunityVipRole(message, roleId) {
    const scope = getScope(message);
    if (!scope) return null;
    const data = loadScope(scope);
    data.communityVip.discordRoleId = roleId ? String(roleId) : null;
    saveScope(scope, data);
    return data.communityVip.discordRoleId;
}

function updateCommunityVipSettings(message, updates) {
    const scope = getScope(message);
    if (!scope || !updates || typeof updates !== "object" || Array.isArray(updates)) return null;
    const next = {};
    for (const key of ["followGlobalVip", "customStickerTagVipOnly"]) {
        if (updates[key] !== undefined) {
            if (typeof updates[key] !== "boolean") return null;
            next[key] = updates[key];
        }
    }
    if (updates.vaultTaxDiscountType !== undefined) {
        if (!["percent", "fixed"].includes(updates.vaultTaxDiscountType)) return null;
        next.vaultTaxDiscountType = updates.vaultTaxDiscountType;
    }
    for (const key of [
        "vaultTaxDiscountBasisPoints",
        "vaultTaxDiscountAmount",
        "vaultWithdrawalsPerDay",
        "purchaseDiscountBasisPoints",
        "dailyBonusSatcoins",
        "dailyBonusMonochromes"
    ]) {
        if (updates[key] === undefined) continue;
        const value = updates[key];
        const maximum = key === "vaultTaxDiscountBasisPoints" ? 10000
            : key === "vaultWithdrawalsPerDay" ? MAX_VIP_VAULT_WITHDRAWALS_PER_DAY
                : key === "purchaseDiscountBasisPoints" ? 9000
                    : Number.MAX_SAFE_INTEGER;
        const minimum = key === "vaultWithdrawalsPerDay" ? 1 : 0;
        if (!Number.isSafeInteger(value) || value < minimum || value > maximum) return null;
        next[key] = value;
    }
    if (updates.purchaseDiscountStores !== undefined) {
        const validStores = ["bot_store", "resets", "community_market", "cosmetics"];
        if (!Array.isArray(updates.purchaseDiscountStores) ||
            updates.purchaseDiscountStores.some(store => !validStores.includes(store))) return null;
        next.purchaseDiscountStores = [...new Set(updates.purchaseDiscountStores)];
    }
    if (updates.stickerDescription !== undefined) {
        if (updates.stickerDescription !== null && typeof updates.stickerDescription !== "string") return null;
        const description = String(updates.stickerDescription || "").trim();
        if (description.length > 500) return null;
        next.stickerDescription = description || null;
    }
    if (!Object.keys(next).length) return null;
    const data = loadScope(scope);
    Object.assign(data.communityVip, next);
    saveScope(scope, data);
    return { ...data.communityVip };
}

function updateCommunityVipCommand(message, command, enabled) {
    const scope = getScope(message);
    const name = String(command || "").trim().replace(/^!/, "").toLowerCase();
    if (!scope || !/^[a-z0-9_-]{1,64}$/.test(name) ||
        ["vip", "premium", "set_vip", "setvip", "set_vipg", "setvipg"].includes(name)) return null;
    const data = loadScope(scope);
    const commands = data.communityVip.vipCommands;
    const exists = commands.includes(name);
    if (enabled && !exists) commands.push(name);
    if (!enabled && exists) commands.splice(commands.indexOf(name), 1);
    saveScope(scope, data);
    return { changed: exists !== enabled, commands: [...commands] };
}

function upsertCommunityVipOffer(message, type, offer, offerId = null) {
    const scope = getScope(message);
    if (!scope || !["shop", "manual"].includes(type)) return null;
    const durationMs = Number(offer?.durationMs);
    const price = Number(type === "shop" ? offer?.price : offer?.priceCents);
    if (!Number.isSafeInteger(durationMs) || durationMs <= 0 ||
        !Number.isSafeInteger(price) || price < 0) return null;
    const data = loadScope(scope);
    const key = type === "shop" ? "shopOffers" : "manualOffers";
    const offers = data.communityVip[key];
    const existing = offerId === null ? null : offers.find(item => item.id === Number(offerId));
    if (offerId !== null && !existing) return null;
    const next = {
        id: existing?.id || data.communityVip.nextOfferId++,
        durationMs,
        ...(type === "shop" ? { price } : { priceCents: price })
    };
    if (existing) Object.assign(existing, next);
    else offers.push(next);
    saveScope(scope, data);
    return { ...next };
}

function removeCommunityVipOffer(message, type, offerId) {
    const scope = getScope(message);
    if (!scope || !["shop", "manual"].includes(type)) return null;
    const data = loadScope(scope);
    const key = type === "shop" ? "shopOffers" : "manualOffers";
    const index = data.communityVip[key].findIndex(offer => offer.id === Number(offerId));
    if (index < 0) return null;
    const [removed] = data.communityVip[key].splice(index, 1);
    saveScope(scope, data);
    return { ...removed };
}

function buyCommunityVipOffer(message, userId, offerId) {
    const scope = getScope(message);
    if (!scope) return { purchased: false, reason: "invalid_scope" };
    const data = loadScope(scope);
    const offer = data.communityVip.shopOffers.find(item => item.id === Number(offerId));
    if (!offer) return { purchased: false, reason: "not_found" };
    if (data.communityVip.members[String(userId)]?.permanent) {
        return { purchased: false, reason: "already_permanent" };
    }
    const account = getAccount({ ...message, userId: String(userId) }).account;
    const pricing = getDiscountedPurchasePrice(
        message,
        "community_market",
        offer.price,
        0,
        String(userId)
    );
    if (account.balance < pricing.price) {
        return {
            purchased: false,
            reason: "insufficient_balance",
            balance: account.balance,
            offer: { ...offer },
            regularPrice: pricing.regularPrice,
            price: pricing.price,
            discountBasisPoints: pricing.discountBasisPoints
        };
    }
    account.balance -= pricing.price;
    recordDailyProfit(account, "loja", -pricing.price);
    const member = grantCommunityVip(data.communityVip, userId, offer.durationMs);
    saveScope(scope, data);
    recordAuditLog(message, "store", `${auditLogs.describeActor(message)} comprou VIP local por ${pricing.price} SatCoins.`);
    return {
        purchased: true,
        offer: { ...offer },
        member: { ...member },
        regularPrice: pricing.regularPrice,
        price: pricing.price,
        discountBasisPoints: pricing.discountBasisPoints,
        balance: account.balance
    };
}

function createCommunityVipOrder(message, userId, offerId) {
    const scope = getScope(message);
    if (!scope) return null;
    const data = loadScope(scope);
    const offer = data.communityVip.manualOffers.find(item => item.id === Number(offerId));
    if (!offer) return null;
    if (data.communityVip.members[String(userId)]?.permanent) {
        return { error: "already_permanent" };
    }
    const order = {
        id: data.communityVip.nextOrderId++,
        offerId: offer.id,
        durationMs: offer.durationMs,
        priceCents: offer.priceCents,
        userId: String(userId),
        displayName: message.displayName || message.username || String(userId),
        status: "pending",
        createdAt: new Date().toISOString()
    };
    data.communityVip.orders.push(order);
    saveScope(scope, data);
    return { ...order };
}

function getCommunityVipOrders(message, status = null) {
    const vip = getCommunityVip(message);
    if (!vip) return null;
    return vip.orders.filter(order => !status || order.status === status);
}

function resolveCommunityVipOrder(message, orderId, status) {
    const scope = getScope(message);
    if (!scope || !["approved", "rejected"].includes(status)) return null;
    const data = loadScope(scope);
    const order = data.communityVip.orders.find(item =>
        item.id === Number(orderId) && item.status === "pending"
    );
    if (!order) return null;
    if (status === "approved") grantCommunityVip(data.communityVip, order.userId, order.durationMs);
    order.status = status;
    order.resolvedAt = new Date().toISOString();
    order.resolvedBy = String(message.userId);
    saveScope(scope, data);
    return {
        ...order,
        member: data.communityVip.members[order.userId] ? { ...data.communityVip.members[order.userId] } : null
    };
}

function getCommunityStore(message) {
    const scope = getScope(message);
    if (!scope) return null;
    const store = loadScope(scope).communityStore;
    return {
        title: store.title,
        notice: store.notice,
        items: store.items.map(item => ({ ...item })),
        localSignalSearch: normalizeLocalSignalSearch(store.localSignalSearch),
        polychromeMarket: {
            unitPrice: store.polychromeMarket.unitPrice,
            quantityDiscounts: store.polychromeMarket.quantityDiscounts.map(tier => ({ ...tier }))
        },
        polychromeConverterEnabled: store.polychromeConverterEnabled
    };
}

function getPolychromeMarket(message) {
    const scope = getScope(message);
    if (!scope) return null;
    const data = loadScope(scope);
    const account = data.accounts[String(message.userId)];
    const market = data.communityStore.polychromeMarket;
    return {
        unitPrice: market.unitPrice,
        quantityDiscounts: market.quantityDiscounts.map(tier => ({ ...tier })),
        converterEnabled: data.communityStore.polychromeConverterEnabled,
        localSearchEnabled: normalizeLocalSignalSearch(data.communityStore.localSignalSearch).enabled,
        balance: Number(account?.balance) || 0,
        monochromes: Number(account?.monochromes) || 0,
        polychromes: Number(account?.polychromes) || 0
    };
}

function updatePolychromeConfig(message, updates) {
    const scope = getScope(message);
    if (!scope || !updates || typeof updates !== "object" || Array.isArray(updates)) return null;
    const data = loadScope(scope);
    const current = data.communityStore.polychromeMarket;
    const next = {
        unitPrice: updates.unitPrice === undefined ? current.unitPrice : updates.unitPrice,
        quantityDiscounts: updates.quantityDiscounts === undefined
            ? current.quantityDiscounts
            : normalizeQuantityDiscounts(updates.quantityDiscounts)
    };
    if (!Number.isSafeInteger(next.unitPrice) || next.unitPrice < 0 ||
        (updates.quantityDiscounts !== undefined &&
            (!Array.isArray(updates.quantityDiscounts) ||
                next.quantityDiscounts.length !== updates.quantityDiscounts.length))) return null;
    const converterEnabled = updates.converterEnabled === undefined
        ? data.communityStore.polychromeConverterEnabled
        : updates.converterEnabled;
    if (typeof converterEnabled !== "boolean") return null;

    data.communityStore.polychromeMarket = next;
    data.communityStore.polychromeConverterEnabled = converterEnabled;
    saveScope(scope, data);
    return getPolychromeMarket(message);
}

function buyPolychromes(message, quantity) {
    const { account, scope } = getAccount(message);
    const data = loadScope(scope);
    const market = data.communityStore.polychromeMarket;
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 10000) {
        return { purchased: false, reason: "invalid_quantity", scope };
    }
    if (!Number.isSafeInteger(market.unitPrice) || market.unitPrice <= 0) {
        return { purchased: false, reason: "unavailable", scope };
    }
    if (!Number.isSafeInteger(account.polychromes + quantity)) {
        return { purchased: false, reason: "invalid_quantity", scope };
    }
    const pricing = getPolychromePurchasePrice(message, quantity);
    if (!pricing) {
        return { purchased: false, reason: "invalid_quantity", scope };
    }
    const { regularPrice, price, discountBasisPoints } = pricing;
    if (account.balance < price) {
        return {
            purchased: false,
            reason: "insufficient_balance",
            regularPrice,
            price,
            discountBasisPoints,
            balance: account.balance,
            scope
        };
    }
    account.balance -= price;
    account.polychromes += quantity;
    recordDailyProfit(account, "loja", -price);
    saveScope(scope, data);
    return {
        purchased: true,
        quantity,
        regularPrice,
        price,
        discountBasisPoints,
        balance: account.balance,
        polychromes: account.polychromes,
        scope
    };
}

function getPolychromePurchasePrice(message, quantity) {
    const scope = getScope(message);
    if (!scope || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 10000) return null;
    const market = loadScope(scope).communityStore.polychromeMarket;
    if (!Number.isSafeInteger(market.unitPrice) || market.unitPrice <= 0) return null;
    const regularPrice = market.unitPrice * quantity;
    if (!Number.isSafeInteger(regularPrice)) return null;
    const volumeDiscountPercent = market.quantityDiscounts
        .filter(tier => quantity >= tier.quantity)
        .reduce((highest, tier) => Math.max(highest, tier.percent), 0);
    return {
        ...getDiscountedPurchasePrice(
            message,
            "resets",
            regularPrice,
            volumeDiscountPercent
        ),
        quantity
    };
}

function convertMonochromesToPolychromes(message, quantity) {
    const { account, scope } = getAccount(message);
    const data = loadScope(scope);
    if (!data.communityStore.polychromeConverterEnabled) {
        return { converted: false, reason: "disabled", monochromes: account.monochromes, polychromes: account.polychromes };
    }
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
        return { converted: false, reason: "invalid_quantity", monochromes: account.monochromes, polychromes: account.polychromes };
    }
    if (account.monochromes < quantity) {
        return {
            converted: false,
            reason: "insufficient_monochromes",
            quantity,
            monochromes: account.monochromes,
            polychromes: account.polychromes
        };
    }
    if (!Number.isSafeInteger(account.polychromes + quantity)) {
        return { converted: false, reason: "invalid_quantity", monochromes: account.monochromes, polychromes: account.polychromes };
    }
    account.monochromes -= quantity;
    account.polychromes += quantity;
    saveScope(scope, data);
    return {
        converted: true,
        monochromesConverted: quantity,
        polychromesGained: quantity,
        monochromes: account.monochromes,
        polychromes: account.polychromes,
        scope
    };
}

function getCommunityMarket(message) {
    const store = getCommunityStore(message);
    if (!store) return null;
    return {
        ...store,
        items: [
            ...store.items,
            ...getCommunityVipMarketItems(message)
        ]
    };
}

function getLocalSignalSearch(message) {
    const scope = getScope(message);
    if (!scope) return null;
    const store = loadScope(scope).communityStore;
    const config = normalizeLocalSignalSearch(store.localSignalSearch);
    const rpgEnabled = isRpgEnabled(message);
    const characters = rpgCatalog.readCatalog().personagens.map(character => ({
        id: character.id,
        name: character.nome,
        rarity: character.raridade
    }));
    const account = getAccountByUser(message);
    const progress = account ? getSignalSearchProgress(account, "local") : {
        pullsSinceRarity: {}
    };
    const marketItems = store.items.map(item => ({ ...item }));
    return {
        ...config,
        rpgEnabled,
        marketItems,
        polychromeMarket: {
            unitPrice: store.polychromeMarket.unitPrice,
            quantityDiscounts: store.polychromeMarket.quantityDiscounts.map(tier => ({ ...tier }))
        },
        polychromeConverterEnabled: store.polychromeConverterEnabled,
        polychromes: Number(account?.polychromes) || 0,
        botItems: getStoreItems().map(item => ({
            key: item.key,
            name: item.name,
            price: item.price,
            rarity: item.rarity,
            product: Boolean(item.product)
        })),
        backgrounds: Object.entries(profileCosmetics.PROFILE_BACKGROUNDS).map(([key, item]) => ({
            key,
            name: item.label,
            rarity: item.rarity,
            price: profileCosmetics.getProfileBackgroundPrice(key)
        })),
        outlines: Object.entries(profileCosmetics.PROFILE_OUTLINES).map(([key, item]) => ({
            key,
            name: item.label,
            rarity: item.rarity,
            price: profileCosmetics.getProfileOutlinePrice(key)
        })),
        characters,
        pullsUntilGuarantee: Object.fromEntries(LOCAL_SIGNAL_RARITIES.map(rarity => {
            const guaranteeAfter = config.tiers[rarity].guaranteeAfter;
            const pullsSince = Number(progress.pullsSinceRarity?.[rarity]) || 0;
            return [rarity, guaranteeAfter ? Math.max(0, guaranteeAfter - pullsSince) : null];
        }))
    };
}

function updateLocalSignalSearch(message, updates) {
    const scope = getScope(message);
    if (!scope || !updates || typeof updates !== "object" || Array.isArray(updates)) return null;
    const store = loadScope(scope);
    const config = normalizeLocalSignalSearch(updates);
    if (!Number.isSafeInteger(updates.price) || updates.price <= 0 ||
        !updates.tiers || typeof updates.tiers !== "object" || Array.isArray(updates.tiers)) return null;
    const totalChance = LOCAL_SIGNAL_RARITIES.reduce((total, rarity) => {
        const tier = updates.tiers[rarity];
        if (!tier || !Number.isSafeInteger(tier.chance) || tier.chance < 0 || tier.chance > 100) return NaN;
        return total + tier.chance;
    }, 0);
    if (totalChance !== 100) return null;
    for (const rarity of LOCAL_SIGNAL_RARITIES) {
        const tier = config.tiers[rarity];
        const rawTier = updates.tiers[rarity];
        if (!Array.isArray(rawTier.botItems) || !Array.isArray(rawTier.marketItems) ||
            !Array.isArray(rawTier.backgrounds) || !Array.isArray(rawTier.outlines) ||
            !Array.isArray(rawTier.characters)) return null;
        if (tier.backgrounds.length !== rawTier.backgrounds.length ||
            tier.outlines.length !== rawTier.outlines.length) return null;
        if (rawTier.guaranteeAfter !== null && rawTier.guaranteeAfter !== undefined &&
            (!Number.isSafeInteger(rawTier.guaranteeAfter) || rawTier.guaranteeAfter < 1 || rawTier.guaranteeAfter > 10000)) return null;
        if (tier.chance === 0 && tier.guaranteeAfter !== null) return null;
        if ((tier.cashMin === null) !== (tier.cashMax === null)) return null;
        if (tier.cashMin !== null && (tier.cashMax < tier.cashMin || tier.cashMin < 0)) return null;
        if (tier.marketItems.some(id => !store.communityStore.items.some(item => item.id === id))) return null;
        if (tier.backgrounds.some(key => !profileCosmetics.PROFILE_BACKGROUNDS[key])) return null;
        if (tier.outlines.some(key => !profileCosmetics.PROFILE_OUTLINES[key])) return null;
        const catalogCharacters = rpgCatalog.readCatalog().personagens;
        if (tier.characters.some(id => !catalogCharacters.some(character =>
            character.id === id && character.raridade === rarity
        ))) return null;
        if (tier.chance > 0) {
            const hasCash = tier.cashMin !== null;
            const hasBotItem = tier.botItems.length > 0;
            const hasMarketItem = tier.marketItems.length > 0;
            const hasCosmetic = tier.backgrounds.length > 0 || tier.outlines.length > 0;
            if (!hasCash && !hasBotItem && !hasMarketItem && !hasCosmetic && !tier.characters.length) return null;
        }
    }

    if (!Array.isArray(updates.featured) || updates.featured.length > 1) return null;
    const featuredKeys = new Set();
    for (const item of config.featured) {
        const key = item.type === "market" || item.type === "character"
            ? `${item.type}:${item.id}`
            : `${item.type}:${item.key}`;
        if (featuredKeys.has(key)) return null;
        featuredKeys.add(key);
        const exists = item.type === "bot"
            ? STORE_ITEMS.some(candidate => candidate.key === item.key)
            : item.type === "market"
                ? store.communityStore.items.some(candidate => candidate.id === item.id)
                : item.type === "background"
                    ? Boolean(profileCosmetics.normalizeProfileBackground(item.key))
                    : item.type === "outline"
                        ? Boolean(profileCosmetics.normalizeProfileOutline(item.key))
                        : rpgCatalog.readCatalog().personagens.some(character => character.id === item.id);
        const configuredAsPrize = Object.values(config.tiers).some(tier => item.type === "bot"
            ? tier.botItems.includes(item.key)
            : item.type === "market"
                ? tier.marketItems.includes(item.id)
                : item.type === "background"
                    ? tier.backgrounds.includes(item.key)
                    : item.type === "outline"
                        ? tier.outlines.includes(item.key)
                        : tier.characters.includes(item.id));
        if (!exists || !configuredAsPrize) return null;
    }
    if (config.featured.length !== updates.featured.length) return null;
    config.enabled = updates.enabled === true;
    config.specializedEnabled = updates.specializedEnabled !== false;
    const previousConfig = normalizeLocalSignalSearch(store.communityStore.localSignalSearch);
    store.communityStore.localSignalSearch = config;
    saveScope(scope, loadScope(scope));
    recordAuditLog(message, "signals",
        `${auditLogs.describeActor(message)} atualizou a loja de sinais local. Alterações: ${describeSignalChanges(previousConfig, config)}.`);
    return getLocalSignalSearch(message);
}

function updateLocalSignalSearchDraft(message, updates) {
    const scope = getScope(message);
    if (!scope || !updates || typeof updates !== "object" || Array.isArray(updates)) return null;
    const store = loadScope(scope);
    if (!Number.isSafeInteger(updates.price) || updates.price <= 0 ||
        typeof updates.enabled !== "boolean" ||
        typeof updates.specializedEnabled !== "boolean" ||
        !updates.tiers || typeof updates.tiers !== "object" || Array.isArray(updates.tiers) ||
        !Array.isArray(updates.featured)) return null;

    const tierKeys = new Set(LOCAL_SIGNAL_RARITIES);
    if (Object.keys(updates.tiers).length !== tierKeys.size ||
        Object.keys(updates.tiers).some(rarity => !tierKeys.has(rarity))) return null;
    const validMarketIds = new Set(store.communityStore.items.map(item => item.id));
    for (const rarity of LOCAL_SIGNAL_RARITIES) {
        const tier = updates.tiers[rarity];
        if (!tier || typeof tier !== "object" || Array.isArray(tier) ||
            !Number.isSafeInteger(tier.chance) || tier.chance < 0 || tier.chance > 100 ||
            !(tier.guaranteeAfter === null || tier.guaranteeAfter === undefined ||
                Number.isSafeInteger(tier.guaranteeAfter) && tier.guaranteeAfter >= 1 && tier.guaranteeAfter <= 10000) ||
            ![tier.botItems, tier.marketItems, tier.backgrounds, tier.outlines, tier.characters].every(Array.isArray) ||
            ![tier.botItems, tier.marketItems, tier.backgrounds, tier.outlines, tier.characters].every(items => new Set(items).size === items.length) ||
            !(tier.cashMin === null && tier.cashMax === null ||
                Number.isSafeInteger(tier.cashMin) && tier.cashMin >= 0 &&
                Number.isSafeInteger(tier.cashMax) && tier.cashMax >= tier.cashMin) ||
            tier.botItems.some(key => !STORE_ITEMS.some(item => item.key === key)) ||
            tier.marketItems.some(id => !validMarketIds.has(id)) ||
            tier.backgrounds.some(key => !profileCosmetics.PROFILE_BACKGROUNDS[key]) ||
            tier.outlines.some(key => !profileCosmetics.PROFILE_OUTLINES[key]) ||
            tier.characters.some(id => !rpgCatalog.readCatalog().personagens.some(character =>
                character.id === id && character.raridade === rarity
            )) ||
            tier.chance === 0 && tier.guaranteeAfter !== null && tier.guaranteeAfter !== undefined) return null;
    }

    if (updates.featured.length > 1) return null;
    const featuredKeys = new Set();
    for (const item of updates.featured) {
        if (!item || typeof item !== "object" || Array.isArray(item)) return null;
        const key = item.type === "market" && Number.isSafeInteger(item.id)
            ? `market:${item.id}`
            : ["bot", "background", "outline"].includes(item.type) && typeof item.key === "string"
                ? `${item.type}:${item.key}`
                : item.type === "character" && Number.isSafeInteger(item.id)
                    ? `character:${item.id}`
                : null;
        if (!key || featuredKeys.has(key)) return null;
        featuredKeys.add(key);
        const exists = item.type === "bot"
            ? STORE_ITEMS.some(candidate => candidate.key === item.key)
            : item.type === "market"
                ? validMarketIds.has(item.id)
                : item.type === "background"
                    ? Boolean(profileCosmetics.normalizeProfileBackground(item.key))
                    : item.type === "outline"
                        ? Boolean(profileCosmetics.normalizeProfileOutline(item.key))
                        : rpgCatalog.readCatalog().personagens.some(character => character.id === item.id);
        const configuredAsPrize = Object.values(updates.tiers).some(tier => item.type === "bot"
            ? tier.botItems.includes(item.key)
            : item.type === "market"
                ? tier.marketItems.includes(item.id)
                : item.type === "background"
                    ? tier.backgrounds.includes(item.key)
                    : item.type === "outline"
                        ? tier.outlines.includes(item.key)
                        : tier.characters.includes(item.id));
        if (!exists || !configuredAsPrize) return null;
    }

    const config = normalizeLocalSignalSearch(updates);
    config.enabled = updates.enabled === true;
    config.specializedEnabled = updates.specializedEnabled;
    if (config.enabled) return updateLocalSignalSearch(message, config);
    const previousConfig = normalizeLocalSignalSearch(store.communityStore.localSignalSearch);
    store.communityStore.localSignalSearch = config;
    saveScope(scope, store);
    recordAuditLog(message, "signals",
        `${auditLogs.describeActor(message)} atualizou a loja de sinais local. Alterações: ${describeSignalChanges(previousConfig, config)}.`);
    return getLocalSignalSearch(message);
}

function describeSignalChanges(previous, current) {
    const changes = [];
    if (previous.enabled !== current.enabled) changes.push(`status: ${previous.enabled ? "ativado" : "desativado"} → ${current.enabled ? "ativado" : "desativado"}`);
    if (previous.specializedEnabled !== current.specializedEnabled) changes.push(`Busca Especializada: ${previous.specializedEnabled ? "ativada" : "desativada"} → ${current.specializedEnabled ? "ativada" : "desativada"}`);
    if (previous.price !== current.price) changes.push(`preço: ${formatMoney(previous.price)} → ${formatMoney(current.price)}`);
    for (const rarity of LOCAL_SIGNAL_RARITIES) {
        if (JSON.stringify(previous.tiers[rarity]) !== JSON.stringify(current.tiers[rarity])) {
            changes.push(`nível ${rarity}: ${JSON.stringify(previous.tiers[rarity])} → ${JSON.stringify(current.tiers[rarity])}`);
        }
    }
    if (JSON.stringify(previous.featured) !== JSON.stringify(current.featured)) {
        changes.push(`destaques: ${JSON.stringify(previous.featured)} → ${JSON.stringify(current.featured)}`);
    }
    return changes.length ? changes.join("; ").slice(0, 3000) : "configuração salva sem diferenças detectáveis";
}

function setCommunityStoreText(message, field, value) {
    if (!["title", "notice"].includes(field) || typeof value !== "string" || !value.trim()) {
        return false;
    }
    const scope = getScope(message);
    if (!scope) return false;
    const data = loadScope(scope);
    const previousValue = data.communityStore[field];
    data.communityStore[field] = value.trim();
    saveScope(scope, data);
    recordAuditLog(message, "store",
        `${auditLogs.describeActor(message)} editou ${field === "title" ? "o título" : "o aviso"} da loja local: ` +
        `${JSON.stringify(previousValue)} → ${JSON.stringify(data.communityStore[field])}.`);
    return true;
}

function updateCommunityStoreDetails(message, title, notice) {
    if (typeof title !== "string" || !title.trim() ||
        typeof notice !== "string" || !notice.trim()) return false;
    const scope = getScope(message);
    if (!scope) return false;
    const data = loadScope(scope);
    const previousTitle = data.communityStore.title;
    const previousNotice = data.communityStore.notice;
    data.communityStore.title = title.trim();
    data.communityStore.notice = notice.trim();
    saveScope(scope, data);
    recordAuditLog(message, "store",
        `${auditLogs.describeActor(message)} editou os detalhes da loja local: título ${JSON.stringify(previousTitle)} → ${JSON.stringify(data.communityStore.title)}; ` +
        `aviso ${JSON.stringify(previousNotice)} → ${JSON.stringify(data.communityStore.notice)}.`);
    return true;
}

function addCommunityStoreItem(message, item) {
    const scope = getScope(message);
    if (!scope || !item || typeof item.name !== "string" || !item.name.trim() ||
        typeof item.category !== "string" || !item.category.trim() ||
        !Number.isSafeInteger(item.price) || item.price < 0 ||
        !(item.quantity === null || (Number.isSafeInteger(item.quantity) && item.quantity >= 0))) {
        return null;
    }
    if (item.rarity !== undefined && item.rarity !== null &&
        normalizeItemRarity(item.rarity) !== item.rarity) return null;
    const data = loadScope(scope);
    const store = data.communityStore;
    const newItem = {
        id: store.nextItemId++,
        name: item.name.trim(),
        category: item.category.trim(),
        price: item.price,
        quantity: item.quantity,
        rarity: normalizeItemRarity(item.rarity)
    };
    store.items.push(newItem);
    saveScope(scope, data);
    recordAuditLog(message, "store",
        `${auditLogs.describeActor(message)} criou o item #${newItem.id} "${newItem.name}" na loja local: ` +
        `${formatMoney(newItem.price)}, categoria ${newItem.category}, estoque ${formatAuditValue(newItem.quantity)}, importância ${formatAuditValue(newItem.rarity)}.`);
    return { ...newItem };
}

function editCommunityStoreItem(message, itemId, field, value) {
    const scope = getScope(message);
    if (!scope) return null;
    const data = loadScope(scope);
    const item = data.communityStore.items.find(candidate => candidate.id === Number(itemId));
    if (!item) return null;

    const previousValue = item[field];
    if (field === "name" || field === "category") {
        if (typeof value !== "string" || !value.trim()) return null;
        item[field] = value.trim();
    } else if (field === "price") {
        if (!Number.isSafeInteger(value) || value < 0) return null;
        item.price = value;
    } else if (field === "quantity") {
        if (!(value === null || (Number.isSafeInteger(value) && value >= 0))) return null;
        item.quantity = value;
    } else if (field === "rarity") {
        if (!(value === null || normalizeItemRarity(value) === value)) return null;
        item.rarity = value;
    } else {
        return null;
    }
    saveScope(scope, data);
    recordAuditLog(message, "store",
        `${auditLogs.describeActor(message)} editou o item #${item.id} "${item.name}" na loja local: ` +
        `${field} ${formatAuditValue(previousValue)} → ${formatAuditValue(item[field])}.`);
    return { ...item };
}

function updateCommunityStoreItem(message, itemId, updates) {
    const scope = getScope(message);
    if (!scope || !updates || typeof updates !== "object" || Array.isArray(updates)) return null;
    if (updates.rarity !== undefined && updates.rarity !== null &&
        normalizeItemRarity(updates.rarity) !== updates.rarity) return null;
    const data = loadScope(scope);
    const item = data.communityStore.items.find(candidate => candidate.id === Number(itemId));
    if (!item) return null;
    const previousItem = { ...item };

    const updatedItem = {
        name: updates.name,
        category: updates.category,
        price: updates.price,
        quantity: updates.quantity,
        rarity: updates.rarity === undefined ? item.rarity ?? null : normalizeItemRarity(updates.rarity)
    };
    if (typeof updatedItem.name !== "string" || !updatedItem.name.trim() ||
        typeof updatedItem.category !== "string" || !updatedItem.category.trim() ||
        !Number.isSafeInteger(updatedItem.price) || updatedItem.price < 0 ||
        !(updatedItem.quantity === null ||
            (Number.isSafeInteger(updatedItem.quantity) && updatedItem.quantity >= 0)) ||
        !(updatedItem.rarity === null || normalizeItemRarity(updatedItem.rarity) === updatedItem.rarity)) {
        return null;
    }

    Object.assign(item, {
        name: updatedItem.name.trim(),
        category: updatedItem.category.trim(),
        price: updatedItem.price,
        quantity: updatedItem.quantity,
        rarity: updatedItem.rarity
    });
    saveScope(scope, data);
    const changes = Object.keys(updatedItem)
        .filter(field => previousItem[field] !== item[field])
        .map(field => `${field}: ${formatAuditValue(previousItem[field])} → ${formatAuditValue(item[field])}`);
    recordAuditLog(message, "store",
        `${auditLogs.describeActor(message)} editou o item #${item.id} "${item.name}" na loja local: ` +
        `${changes.length ? changes.join("; ") : "nenhum campo foi alterado"}.`);
    return { ...item };
}

function removeCommunityStoreItem(message, itemId) {
    const scope = getScope(message);
    if (!scope) return null;
    const data = loadScope(scope);
    const index = data.communityStore.items.findIndex(item => item.id === Number(itemId));
    if (index === -1) return null;
    const [removed] = data.communityStore.items.splice(index, 1);
    const config = normalizeLocalSignalSearch(data.communityStore.localSignalSearch);
    for (const tier of Object.values(config.tiers)) {
        tier.marketItems = tier.marketItems.filter(id => id !== removed.id);
    }
    config.featured = config.featured.filter(item => item.type !== "market" || item.id !== removed.id);
    data.communityStore.localSignalSearch = config;
    saveScope(scope, data);
    recordAuditLog(message, "store",
        `${auditLogs.describeActor(message)} excluiu o item #${removed.id} "${removed.name}" da loja local.`);
    return { ...removed };
}

function buyCommunityStoreItem(message, selection) {
    const scope = getScope(message);
    if (!scope) return { purchased: false, reason: "invalid_scope" };
    const store = loadScope(scope);
    const value = String(selection || "").trim();
    const item = store.communityStore.items.find(candidate =>
        String(candidate.id) === value ||
        candidate.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase() ===
            value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase()
    );
    if (!item) return { purchased: false, reason: "not_found" };
    if (item.quantity === 0) return { purchased: false, reason: "out_of_stock", item: { ...item } };

    const { account } = getAccount(message);
    const price = getDiscountedPurchasePrice(message, "community_market", item.price);
    if (account.balance < price.price) {
        return {
            purchased: false,
            reason: "insufficient_balance",
            item: { ...item },
            regularPrice: price.regularPrice,
            price: price.price,
            discountBasisPoints: price.discountBasisPoints,
            balance: account.balance
        };
    }

    account.balance -= price.price;
    recordDailyProfit(account, "loja", -price.price);
    if (item.quantity !== null) item.quantity -= 1;
    const order = {
        id: store.communityStore.nextOrderId++,
        itemId: item.id,
        itemName: item.name,
        category: item.category,
        price: price.price,
        regularPrice: price.regularPrice,
        discountBasisPoints: price.discountBasisPoints,
        userId: String(message.userId),
        displayName: message.displayName || message.username || String(message.userId),
        status: "pending",
        createdAt: Date.now()
    };
    store.communityStore.orders.push(order);
    saveScope(scope, store);
    return {
        purchased: true,
        item: { ...item },
        order: { ...order },
        regularPrice: price.regularPrice,
        price: price.price,
        discountBasisPoints: price.discountBasisPoints,
        balance: account.balance,
        scope
    };
}

function getCommunityStoreOrders(message, status = null) {
    const scope = getScope(message);
    if (!scope) return null;
    return loadScope(scope).communityStore.orders
        .filter(order => !status || order.status === status)
        .map(order => ({ ...order }));
}

function updateCommunityStoreOrder(message, orderId, status) {
    const scope = getScope(message);
    if (!scope || !["delivered", "cancelled"].includes(status)) return null;
    const data = loadScope(scope);
    const communityStore = data.communityStore;
    const order = communityStore.orders.find(candidate =>
        Number(candidate.id) === Number(orderId) && candidate.status === "pending"
    );
    if (!order) return null;

    const account = data.accounts[String(order.userId)];
    if (!account) {
        throw new Error(`A carteira do comprador do pedido ${order.id} não foi encontrada.`);
    }
    if (status === "cancelled") {
        account.balance += order.price;
        recordDailyProfit(account, "loja", order.price);
        const item = communityStore.items.find(candidate => candidate.id === order.itemId);
        if (item && item.quantity !== null) item.quantity += 1;
    }
    order.status = status;
    order.resolvedAt = Date.now();
    order.resolvedBy = String(message.userId);
    saveScope(scope, data);
    return {
        ...order,
        balance: account.balance
    };
}

function getMonochromePurchaseTotal(quantity, unitPrice) {
    const regularTotal = quantity * unitPrice;
    return quantity >= 10 ? Math.round(regularTotal * 0.9) : regularTotal;
}

function buyStoreItem(message, selection, quantity = 1) {
    const { account, scope } = getAccount(message);
    const item = resolveStoreItem(selection);
    const discountStore = item && (item.date || ["all", "rpg_battle", "velha", "forca", "roda_roda"].includes(item.key))
        ? "resets"
        : "bot_store";
    const result = {
        purchased: false,
        reason: null,
        item,
        quantity,
        balance: account.balance,
        monochromes: account.monochromes,
        scope
    };

    if (!item) {
        result.reason = "invalid_item";
        return result;
    }

    if (item.key === MONOCHROME_STORE_KEY) {
        if (!Number.isSafeInteger(quantity) || quantity < 1 ||
            !Number.isSafeInteger(account.monochromes + quantity)) {
            result.reason = "invalid_quantity";
            return result;
        }
        const regularPrice = quantity * item.price;
        const price = getDiscountedPurchasePrice(
            message,
            discountStore,
            regularPrice,
            quantity >= 10 ? 10 : 0
        );
        result.totalPrice = price.price;
        result.regularPrice = price.regularPrice;
        result.discountBasisPoints = price.discountBasisPoints;
        if (!Number.isSafeInteger(price.price)) {
            result.reason = "invalid_quantity";
            return result;
        }
        if (account.balance < price.price) {
            result.reason = "insufficient_balance";
            return result;
        }
        account.balance -= price.price;
        account.monochromes += quantity;
        recordDailyProfit(account, "loja", -price.price);
        saveScope(scope, loadScope(scope));
        return {
            ...result,
            purchased: true,
            activatesReset: false,
            totalPrice: price.price,
            discount: price.discountBasisPoints / 100,
            balance: account.balance,
            monochromes: account.monochromes
        };
    }

    if (quantity !== 1) {
        result.reason = "invalid_quantity";
        return result;
    }

    if (item.key === "shield") {
        if (Number(account.shieldCharges) > 0) {
            result.reason = "shield_active";
            return result;
        }
        if (account.balance < MIN_SHIELD_BALANCE) {
            result.reason = "shield_min_balance";
            return result;
        }
        const price = getDiscountedPurchasePrice(message, discountStore, item.price);
        if (account.balance < price.price) {
            result.reason = "insufficient_balance";
            return result;
        }
        account.balance -= price.price;
        recordDailyProfit(account, "loja", -price.price);
        account.shieldCharges = SHIELD_DURABILITY;
        saveScope(scope, loadScope(scope));
        return {
            ...result,
            purchased: true,
            activatesReset: false,
            regularPrice: price.regularPrice,
            totalPrice: price.price,
            discountBasisPoints: price.discountBasisPoints,
            balance: account.balance,
            shieldCharges: account.shieldCharges
        };
    }

    if (["rpg_battle", "velha", "forca", "roda_roda"].includes(item.key)) {
        const cfgMap = {
            rpg_battle: RPG_REWARD_CFG,
            velha: VELHA_REWARD_CFG,
            forca: FORCA_REWARD_CFG,
            roda_roda: RODA_RODA_REWARD_CFG
        };
        const cfg = cfgMap[item.key];
        ensureDailyRewardStock(account, cfg);
        if (account[cfg.remainingField] > 0) {
            result.reason = "not_ready";
            return result;
        }
        const price = getDiscountedPurchasePrice(message, discountStore, item.price);
        if (account.balance < price.price) {
            result.reason = "insufficient_balance";
            return result;
        }

        account.balance -= price.price;
        account[cfg.remainingField] += cfg.stock;
        recordDailyProfit(account, cfg.profitKey, -price.price);
        saveScope(scope, loadScope(scope));
        return {
            ...result,
            purchased: true,
            regularPrice: price.regularPrice,
            totalPrice: price.price,
            discountBasisPoints: price.discountBasisPoints,
            balance: account.balance,
            remaining: account[cfg.remainingField],
            battleRewardStock: cfg.stock
        };
    }

    const today = getLocalDate();
    const isAtLimit = (storeItem) =>
        account[storeItem.date] === today && account[storeItem.count] >= storeItem.max;

    if (item.key === "all") {
        const resettableItems = STORE_ITEMS.filter(storeItem => ["work", "fishing", "mining", "robbery"].includes(storeItem.key));
        if (!resettableItems.every(isAtLimit)) {
            result.reason = "all_not_ready";
            return result;
        }
    } else if (!isAtLimit(item)) {
        result.reason = "not_ready";
        return result;
    }

    const price = getDiscountedPurchasePrice(message, discountStore, item.price);
    if (account.balance < price.price) {
        result.reason = "insufficient_balance";
        return result;
    }

    const itemsToReset = item.key === "all"
        ? STORE_ITEMS.filter(storeItem => storeItem.date && storeItem.count && storeItem.max)
        : [item];

    for (const storeItem of itemsToReset) {
        account[storeItem.date] = today;
        account[storeItem.count] = 0;
    }
    account.balance -= price.price;
    recordDailyProfit(account, "loja", -price.price);
    saveScope(scope, loadScope(scope));

    return {
        ...result,
        purchased: true,
        regularPrice: price.regularPrice,
        totalPrice: price.price,
        discountBasisPoints: price.discountBasisPoints,
        balance: account.balance
    };
}

function resolveStoreItem(selection) {
    const value = String(selection || "").trim().toLocaleLowerCase();
    if (!value) return null;

    const normalized = value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const position = Number(normalized);
    if (Number.isInteger(position) && position >= 1 && position <= STORE_ITEMS.length) {
        return STORE_ITEMS[position - 1];
    }

    return STORE_ITEMS.find(item =>
        item.key === normalized ||
        item.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "") === normalized ||
        item.aliases.some(alias => alias.normalize("NFD").replace(/[\u0300-\u036f]/g, "") === normalized)
    ) || null;
}

function getSignalSearchProgress(account, level) {
    const stored = account.signalSearch && typeof account.signalSearch === "object"
        ? account.signalSearch
        : {};
    const levelState = stored[level] && typeof stored[level] === "object" ? stored[level] : {};
    return {
        totalPulls: Number.isSafeInteger(levelState.totalPulls) && levelState.totalPulls >= 0
            ? levelState.totalPulls
            : 0,
        pullsSinceEpic: Number.isSafeInteger(levelState.pullsSinceEpic) && levelState.pullsSinceEpic >= 0
            ? levelState.pullsSinceEpic
            : 0,
        pullsSinceRarity: Object.fromEntries(LOCAL_SIGNAL_RARITIES.map(rarity => [
            rarity,
            Number.isSafeInteger(levelState.pullsSinceRarity?.[rarity]) && levelState.pullsSinceRarity[rarity] >= 0
                ? levelState.pullsSinceRarity[rarity]
                : 0
        ]))
    };
}

function getSignalSearchState(message, userId = message?.userId) {
    const account = getAccountByUser(message, userId);
    const levels = Object.fromEntries(Object.entries(SIGNAL_SEARCH_LEVELS).map(([key, config]) => {
        const progress = account ? getSignalSearchProgress(account, key) : {
            totalPulls: 0,
            pullsSinceEpic: 0,
        };
        return [key, {
            label: config.label,
            price: config.price,
            pullsUntilEpic: Math.max(0, 10 - progress.pullsSinceEpic)
        }];
    }));
    return {
        levels,
        balance: Number(account?.balance) || 0,
        monochromes: Number(account?.monochromes) || 0,
        polychromes: Number(account?.polychromes) || 0
    };
}

function getDefaultSpecializedSignalSearchHighlight() {
    const bundle = SIGNAL_SEARCH_BUNDLES.congelado_azul;
    return {
        type: "bundle",
        key: bundle.key,
        name: bundle.label,
        rarity: bundle.rarity,
        detail: bundle.contentsLabel,
        duplicateReward: bundle.duplicateReward
    };
}

function getSpecializedSignalSearchHighlight(message) {
    if (!fs.existsSync(SPECIALIZED_SEARCH_CONFIG_PATH)) {
        return getDefaultSpecializedSignalSearchHighlight();
    }
    let config;
    try {
        config = JSON.parse(fs.readFileSync(SPECIALIZED_SEARCH_CONFIG_PATH, "utf8"));
    } catch (error) {
        throw new Error(`A configuração do destaque da Busca Especializada é inválida: ${error.message}`);
    }
    if (config?.featuredCharacterId === null || config?.featuredCharacterId === undefined) {
        return getDefaultSpecializedSignalSearchHighlight();
    }
    if (message && !isRpgEnabled(message)) return getDefaultSpecializedSignalSearchHighlight();
    const character = rpgCatalog.readCatalog().personagens.find(entry =>
        entry.id === config.featuredCharacterId
    );
    if (!character) throw new Error("O personagem em destaque da Busca Especializada não existe mais no catálogo.");
    return {
        type: "character",
        id: character.id,
        name: character.nome,
        rarity: character.raridade,
        detail: "Personagem RPG",
        duplicateReward: "1 ponto de Ascensão"
    };
}

function setSpecializedSignalSearchHighlight(characterId) {
    let featuredCharacterId = null;
    if (characterId !== null) {
        const id = Number(characterId);
        if (!Number.isSafeInteger(id) || id < 0 ||
            !rpgCatalog.readCatalog().personagens.some(character => character.id === id)) {
            throw new Error("Informe o ID de um personagem RPG existente para o destaque.");
        }
        featuredCharacterId = id;
    }
    fs.mkdirSync(economyDir, { recursive: true });
    const temporaryPath = `${SPECIALIZED_SEARCH_CONFIG_PATH}.${process.pid}.tmp`;
    fs.writeFileSync(temporaryPath, `${JSON.stringify({ featuredCharacterId }, null, 2)}\n`, "utf8");
    fs.renameSync(temporaryPath, SPECIALIZED_SEARCH_CONFIG_PATH);
    return getSpecializedSignalSearchHighlight();
}

function canApplyStoreReset(account, item, today) {
    const isAtLimit = storeItem =>
        account[storeItem.date] === today &&
        Number(account[storeItem.count]) >= storeItem.max;
    if (item.key === "all") {
        return STORE_ITEMS
            .filter(storeItem => ["work", "fishing", "mining", "robbery"].includes(storeItem.key))
            .every(isAtLimit);
    }
    return Boolean(item.date && item.count && item.max && isAtLimit(item));
}

function applyStoreReset(account, item, today) {
    const itemsToReset = item.key === "all"
        ? STORE_ITEMS.filter(storeItem => storeItem.date && storeItem.count && storeItem.max)
        : [item];
    for (const storeItem of itemsToReset) {
        account[storeItem.date] = today;
        account[storeItem.count] = 0;
    }
}

function getSignalSearchEpicItems(message, level) {
    const resetItems = STORE_ITEMS.filter(item => item.rarity === itemRarity.EPIC && !item.product)
        .map(item => ({ type: "reset", item, rarity: item.rarity }));
    const characters = isRpgEnabled(message) ? rpgCatalog.readCatalog().personagens
        .filter(character => character.raridade === itemRarity.EPIC)
        .map(character => ({ type: "character", character, rarity: character.raridade })) : [];
    const cosmetics = [
        ...Object.entries(profileCosmetics.PROFILE_BACKGROUNDS)
            .filter(([, item]) => item.rarity === itemRarity.EPIC)
            .map(([key, item]) => ({ type: "cosmetic", cosmeticType: "background", key, item, rarity: item.rarity })),
        ...Object.entries(profileCosmetics.PROFILE_OUTLINES)
            .filter(([, item]) => item.rarity === itemRarity.EPIC)
            .map(([key, item]) => ({ type: "cosmetic", cosmeticType: "outline", key, item, rarity: item.rarity }))
    ];
    const bundles = Object.values(SIGNAL_SEARCH_BUNDLES)
        .map(item => ({ type: "bundle", key: item.key, item, rarity: item.rarity }));
    return [...resetItems, ...cosmetics, ...bundles, ...characters];
}

function chooseSignalSearchReward(message, level, config, guarantee) {
    if (guarantee === "epic") {
        const epicItems = getSignalSearchEpicItems(message, level);
        if (!epicItems.length) throw new Error(`Nenhum prêmio épico configurado para a busca ${level}.`);
        return { ...pickRandom(epicItems), guarantee };
    }
    const roll = Math.random() * 100;
    if (roll < config.weights.money) {
        return {
            type: "money",
            amount: randomInteger(config.cashMin, config.cashMax),
            rarity: itemRarity.COMMON
        };
    }
    let remainingWeight = config.weights.money;
    if (config.weights.reset && roll < (remainingWeight += config.weights.reset)) {
        const resetItems = STORE_ITEMS.filter(item => !item.product && item.key !== "all" && item.key !== "shield");
        const item = pickRandom(resetItems);
        return { type: "reset", item, rarity: item.rarity };
    }
    if (config.weights.cosmetic) {
        const characters = isRpgEnabled(message)
            ? rpgCatalog.readCatalog().personagens
                .map(character => ({ type: "character", character, rarity: character.raridade }))
            : [];
        const cosmeticItems = [
            ...Object.entries(profileCosmetics.PROFILE_BACKGROUNDS)
                .map(([key, item]) => ({ type: "cosmetic", cosmeticType: "background", key, item, rarity: item.rarity })),
            ...Object.entries(profileCosmetics.PROFILE_OUTLINES)
                .map(([key, item]) => ({ type: "cosmetic", cosmeticType: "outline", key, item, rarity: item.rarity }))
        ];
        const bundleItems = Object.values(SIGNAL_SEARCH_BUNDLES)
            .map(item => ({ type: "bundle", key: item.key, item, rarity: item.rarity }));
        return pickRandom([...cosmeticItems, ...bundleItems, ...characters]);
    }
    throw new Error(`A tabela de prêmios da busca ${level} está inválida.`);
}

function grantSignalCosmetic(account, prize) {
    const field = prize.cosmeticType === "outline" ? "outlines" : "backgrounds";
    const normalizer = prize.cosmeticType === "outline"
        ? profileCosmetics.normalizeProfileOutline
        : profileCosmetics.normalizeProfileBackground;
    const current = account.cosmetics && typeof account.cosmetics === "object" ? account.cosmetics : {};
    const owned = Array.isArray(current[field]) ? current[field].map(normalizer).filter(Boolean) : [];
    if (owned.includes(prize.key)) return false;
    account.cosmetics = { ...current, [field]: [...new Set([...owned, prize.key])] };
    return true;
}

function grantSignalSearchBundle(account, bundle) {
    const current = account.cosmetics && typeof account.cosmetics === "object" ? account.cosmetics : {};
    const fields = [
        { field: "backgrounds", keys: bundle.backgrounds, normalize: profileCosmetics.normalizeProfileBackground },
        { field: "outlines", keys: bundle.outlines, normalize: profileCosmetics.normalizeProfileOutline },
        { field: "circles", keys: bundle.circles, normalize: profileCosmetics.normalizeProfileCircle },
        { field: "effects", keys: bundle.effects, normalize: profileCosmetics.normalizeProfileEffect }
    ];
    const updated = {};
    let granted = false;
    for (const { field, keys, normalize } of fields) {
        const owned = Array.isArray(current[field])
            ? current[field].map(normalize).filter(Boolean)
            : [];
        const additions = keys.map(normalize).filter(key => key && !owned.includes(key));
        if (additions.length) granted = true;
        updated[field] = [...new Set([...owned, ...additions])];
    }
    if (!granted) return false;
    account.cosmetics = { ...current, ...updated };
    return true;
}

async function grantRpgSearchCharacter(message, characterId) {
    const accounts = message.functions?.centralAccounts || global.centralAccounts || centralAccounts;
    const groupStore = message.functions?.rpgGroupStore || global.rpgGroupStore || defaultRpgGroupStore;
    if (!accounts || typeof accounts.findByPlatform !== "function" ||
        !groupStore || typeof groupStore.getGroupKey !== "function") {
        throw new Error("O armazenamento de personagens RPG não está disponível.");
    }
    const central = accounts.findByPlatform(message.platform, message.userId);
    if (!central) throw new Error("Não encontrei sua Conta Central para conceder o personagem RPG.");
    const catalog = rpgCatalog.readCatalog();
    const definition = catalog.personagens.find(character => character.id === characterId);
    if (!definition) throw new Error(`O personagem RPG ${characterId} não existe no catálogo.`);
    const profileStore = groupStore.forScope(groupStore.getGroupKey(message));
    if (!profileStore || typeof profileStore.updateRpgProfile !== "function") {
        throw new Error("O save RPG deste grupo não está disponível.");
    }
    let duplicate = false;
    const profile = await profileStore.updateRpgProfile(central.id, current => {
        const owned = current.characters.find(character => character.characterId === characterId);
        if (owned) {
            if (!Number.isSafeInteger(current.ascensao + 1)) {
                throw new Error("Os pontos de Ascensão ultrapassaram o limite permitido.");
            }
            current.ascensao += 1;
            duplicate = true;
            return current;
        }
        const characterSave = {
            characterId,
            level: 1,
            learnedMoveIds: [],
            forgottenMoveIds: [],
            pendingMoveNoticeIds: []
        };
        rpgPlayer.processAvailableMoves(characterSave, definition, catalog, { notifyPending: false });
        current.characters.push(characterSave);
        return current;
    });
    return { duplicate, profile };
}

async function awardSignalSearchPrize(message, account, prize, today) {
    if (prize.type === "money") {
        account.balance += prize.amount;
        recordDailyProfit(account, "busca", prize.amount);
        return { type: "money", name: "Prêmio em SatCoins", amount: prize.amount, rarity: prize.rarity, isNew: false };
    }
    if (prize.type === "reset") {
        if (!canApplyStoreReset(account, prize.item, today)) {
            const amount = Math.floor(prize.item.price / 2);
            account.balance += amount;
            recordDailyProfit(account, "busca", amount);
            return {
                type: "money",
                name: prize.item.name,
                amount,
                rarity: prize.rarity,
                isNew: false,
                converted: true,
                guarantee: prize.guarantee || null
            };
        }
        applyStoreReset(account, prize.item, today);
        return {
            type: "reset",
            name: prize.item.name,
            itemKey: prize.item.key,
            rarity: prize.rarity,
            isNew: true,
            guarantee: prize.guarantee || null
        };
    }
    if (prize.type === "cosmetic") {
        if (!grantSignalCosmetic(account, prize)) {
            const storePrice = prize.cosmeticType === "outline"
                ? profileCosmetics.getProfileOutlinePrice(prize.key)
                : profileCosmetics.getProfileBackgroundPrice(prize.key);
            const amount = Math.floor(storePrice / 2);
            account.balance += amount;
            recordDailyProfit(account, "busca", amount);
            return {
                type: "money",
                name: `${prize.item.label} (duplicado)`,
                amount,
                rarity: prize.rarity,
                isNew: false,
                converted: true
            };
        }
        return {
            type: "cosmetic",
            name: `${prize.cosmeticType === "outline" ? "Outline" : "Fundo"} ${prize.item.label}`,
            cosmeticType: prize.cosmeticType,
            cosmeticKey: prize.key,
            rarity: prize.rarity,
            isNew: true
        };
    }
    if (prize.type === "bundle") {
        const bundle = prize.item;
        if (!grantSignalSearchBundle(account, bundle)) {
            const amount = bundle.duplicateReward;
            account.balance += amount;
            recordDailyProfit(account, "busca", amount);
            return {
                type: "money",
                name: `${bundle.label} (repetido)`,
                amount,
                rarity: bundle.rarity,
                isNew: false,
                duplicateBundle: true,
                guarantee: prize.guarantee || null
            };
        }
        return {
            type: "bundle",
            name: bundle.label,
            bundleKey: bundle.key,
            contentsLabel: bundle.contentsLabel,
            rarity: bundle.rarity,
            isNew: true,
            guarantee: prize.guarantee || null
        };
    }
    if (prize.type === "character") {
        const grant = await grantRpgSearchCharacter(message, prize.character.id);
        return {
            type: "character",
            name: prize.character.nome,
            characterId: prize.character.id,
            rarity: prize.character.raridade,
            isNew: !grant.duplicate,
            duplicate: grant.duplicate,
            ascensionGranted: grant.duplicate,
            guarantee: prize.guarantee || null
        };
    }
    throw new Error("Tipo de prêmio da busca inválido.");
}

async function searchSignals(message, level, quantity = 1) {
    const config = SIGNAL_SEARCH_LEVELS[level];
    if (!config) return { searched: false, reason: "invalid-level" };
    if (quantity !== 1 && quantity !== 10) return { searched: false, reason: "invalid-quantity" };
    const { account, scope } = getAccount(message);
    if (!normalizeLocalSignalSearch(loadScope(scope).communityStore.localSignalSearch).specializedEnabled) {
        return { searched: false, reason: "disabled" };
    }
    const monochromesUsed = level === "especializada"
        ? Math.min(account.monochromes, quantity)
        : 0;
    const paidSearches = quantity - monochromesUsed;
    const totalPrice = config.price * paidSearches;
    if (!Number.isSafeInteger(totalPrice) || account.balance < totalPrice) {
        return {
            searched: false,
            reason: "insufficient-balance",
            price: totalPrice,
            balance: account.balance,
            monochromesUsed,
            monochromes: account.monochromes,
            scope
        };
    }

    const today = getLocalDate();
    account.monochromes -= monochromesUsed;
    account.balance -= totalPrice;
    if (totalPrice > 0) recordDailyProfit(account, "busca", -totalPrice);
    const rewards = [];
    for (let index = 0; index < quantity; index++) {
        const progress = getSignalSearchProgress(account, level);
        const epicDue = progress.pullsSinceEpic + 1 >= 10;
        const prize = chooseSignalSearchReward(message, level, config, epicDue ? "epic" : null);
        const reward = await awardSignalSearchPrize(message, account, prize, today);
        reward.guarantee = prize.guarantee || null;
        rewards.push(reward);

        const updatedProgress = getSignalSearchProgress(account, level);
        updatedProgress.totalPulls += 1;
        updatedProgress.pullsSinceEpic = prize.rarity === itemRarity.EPIC ? 0 : progress.pullsSinceEpic + 1;
        account.signalSearch = {
            ...(account.signalSearch && typeof account.signalSearch === "object" ? account.signalSearch : {}),
            [level]: updatedProgress
        };
    }
    saveScope(scope, loadScope(scope));
    return {
        searched: true,
        level,
        quantity,
        price: totalPrice,
        fullPrice: config.price * quantity,
        monochromesUsed,
        rewards,
        balance: account.balance,
        monochromes: account.monochromes,
        state: getSignalSearchState(message),
        scope
    };
}

function getLocalSignalTierPrizes(config, tier, store, rarity, rpgEnabled) {
    const prizes = [];
    if (tier.cashMin !== null && tier.cashMax !== null) {
        prizes.push({ type: "money", min: tier.cashMin, max: tier.cashMax });
    }
    for (const key of tier.botItems) {
        const item = STORE_ITEMS.find(candidate => candidate.key === key);
        if (item) prizes.push({ type: "bot", item });
    }
    for (const id of tier.marketItems) {
        const item = store.communityStore.items.find(candidate => candidate.id === id);
        if (item && item.quantity !== 0) prizes.push({ type: "market", item });
    }
    for (const key of tier.backgrounds) {
        const item = profileCosmetics.PROFILE_BACKGROUNDS[key];
        if (item) prizes.push({ type: "cosmetic", cosmeticType: "background", key, item, rarity: item.rarity });
    }
    for (const key of tier.outlines) {
        const item = profileCosmetics.PROFILE_OUTLINES[key];
        if (item) prizes.push({ type: "cosmetic", cosmeticType: "outline", key, item, rarity: item.rarity });
    }
    if (rpgEnabled) {
        const characters = rpgCatalog.readCatalog().personagens;
        for (const id of tier.characters) {
            const character = characters.find(candidate => candidate.id === id);
            if (character && character.raridade === rarity) {
                prizes.push({ type: "character", character, rarity: character.raridade });
            }
        }
    }
    return prizes;
}

function chooseLocalSignalRarity(config, progress) {
    const dueRarity = [...LOCAL_SIGNAL_RARITIES].reverse().find(rarity => {
        const tier = config.tiers[rarity];
        return tier.chance > 0 && tier.guaranteeAfter &&
            progress.pullsSinceRarity[rarity] + 1 >= tier.guaranteeAfter;
    });
    if (dueRarity) return { rarity: dueRarity, guarantee: true };
    const roll = Math.random() * 100;
    let cumulativeChance = 0;
    for (const rarity of LOCAL_SIGNAL_RARITIES) {
        cumulativeChance += config.tiers[rarity].chance;
        if (roll < cumulativeChance) return { rarity, guarantee: false };
    }
    throw new Error("As probabilidades da Busca Local estão inválidas.");
}

async function awardLocalSignalPrize(message, account, prize, rarity, guarantee, today, store) {
    if (prize.type === "money") {
        const amount = randomInteger(prize.min, prize.max);
        account.balance += amount;
        recordDailyProfit(account, "busca", amount);
        return {
            type: "money",
            name: "Prêmio em SatCoins",
            amount,
            rarity,
            guarantee: guarantee ? rarity : null,
            isNew: rarity === itemRarity.EPIC || rarity === itemRarity.LEGENDARY
        };
    }
    if (prize.type === "bot") {
        if (prize.item.key === MONOCHROME_STORE_KEY) {
            account.monochromes += 1;
            return {
                type: "reset",
                name: prize.item.name,
                itemKey: prize.item.key,
                rarity,
                isNew: true,
                guarantee: guarantee || null
            };
        }
        const item = prize.item;
        if (item.key === "shield") {
            if (Number(account.shieldCharges) > 0) {
                const amount = Math.floor(item.price / 2);
                account.balance += amount;
                recordDailyProfit(account, "busca", amount);
                return {
                    type: "money",
                    name: `${item.name} (convertido)`,
                    amount,
                    rarity,
                    guarantee: guarantee ? rarity : null,
                    converted: true,
                    isNew: false
                };
            }
            account.shieldCharges = SHIELD_DURABILITY;
            return {
                type: "reset",
                name: item.name,
                itemKey: item.key,
                rarity,
                guarantee: guarantee ? rarity : null,
                isNew: true
            };
        }
        if (!canApplyStoreReset(account, item, today)) {
            const amount = Math.floor(item.price / 2);
            account.balance += amount;
            recordDailyProfit(account, "busca", amount);
            return {
                type: "money",
                name: `${item.name} (convertido)`,
                amount,
                rarity,
                guarantee: guarantee ? rarity : null,
                converted: true,
                isNew: false
            };
        }
        applyStoreReset(account, item, today);
        return {
            type: "reset",
            name: item.name,
            itemKey: item.key,
            rarity,
            guarantee: guarantee ? rarity : null,
            isNew: true
        };
    }
    if (prize.type === "market") {
        const item = store.communityStore.items.find(candidate => candidate.id === prize.item.id);
        if (!item || item.quantity === 0) {
            throw new Error("Um prêmio do Mercado Local acabou de ficar indisponível. Tente a busca novamente.");
        }
        if (item.quantity !== null) item.quantity -= 1;
        const order = {
            id: store.communityStore.nextOrderId++,
            itemId: item.id,
            itemName: item.name,
            category: item.category,
            price: 0,
            userId: String(account.userId),
            displayName: account.displayName || account.username || String(account.userId),
            status: "pending",
            createdAt: Date.now(),
            source: "local-signal-search"
        };
        store.communityStore.orders.push(order);
        return {
            type: "market",
            name: item.name,
            itemId: item.id,
            category: item.category,
            orderId: order.id,
            rarity,
            guarantee: guarantee ? rarity : null,
            isNew: true
        };
    }
    if (prize.type === "cosmetic") {
        if (!grantSignalCosmetic(account, prize)) {
            const price = prize.cosmeticType === "outline"
                ? profileCosmetics.getProfileOutlinePrice(prize.key)
                : profileCosmetics.getProfileBackgroundPrice(prize.key);
            const amount = Math.floor(price / 2);
            account.balance += amount;
            recordDailyProfit(account, "busca", amount);
            return {
                type: "money",
                name: `${prize.cosmeticType === "outline" ? "Outline" : "Fundo"} ${prize.item.label} (duplicado)`,
                amount,
                rarity,
                guarantee: guarantee ? rarity : null,
                converted: true,
                isNew: false
            };
        }
        return {
            type: "cosmetic",
            name: `${prize.cosmeticType === "outline" ? "Outline" : "Fundo"} ${prize.item.label}`,
            cosmeticType: prize.cosmeticType,
            cosmeticKey: prize.key,
            rarity,
            guarantee: guarantee ? rarity : null,
            isNew: true
        };
    }
    if (prize.type === "character") {
        const grant = await grantRpgSearchCharacter(message, prize.character.id);
        return {
            type: "character",
            name: prize.character.nome,
            characterId: prize.character.id,
            rarity,
            guarantee: guarantee ? rarity : null,
            isNew: !grant.duplicate,
            duplicate: grant.duplicate,
            ascensionGranted: grant.duplicate
        };
    }
    throw new Error("Tipo de prêmio da Busca Local inválido.");
}

async function searchLocalSignals(message, quantity = 1) {
    if (quantity !== 1 && quantity !== 10) return { searched: false, reason: "invalid-quantity" };
    const { scope } = getAccount(message);
    const store = loadScope(scope);
    const config = normalizeLocalSignalSearch(store.communityStore.localSignalSearch);
    const rpgEnabled = isRpgEnabled(message);
    if (!config.enabled) return { searched: false, reason: "disabled" };
    const accountId = String(message.userId);
    const currentAccount = store.accounts[accountId];
    if (!currentAccount) return { searched: false, reason: "missing-account" };
    const polychromesUsed = Math.min(Number(currentAccount.polychromes) || 0, quantity);
    const satcoinSearches = quantity - polychromesUsed;
    const totalPrice = config.price * satcoinSearches;
    if (!Number.isSafeInteger(totalPrice) || currentAccount.balance < totalPrice) {
        return {
            searched: false,
            reason: "insufficient-balance",
            price: totalPrice,
            polychromesUsed,
            satcoinSearches,
            balance: currentAccount.balance,
            polychromes: Number(currentAccount.polychromes) || 0,
            scope
        };
    }
    if (LOCAL_SIGNAL_RARITIES.some(rarity => config.tiers[rarity].chance > 0 &&
        !getLocalSignalTierPrizes(config, config.tiers[rarity], store, rarity, rpgEnabled).length)) {
        return { searched: false, reason: "unavailable-prizes", scope };
    }

    const workingStore = JSON.parse(JSON.stringify(store));
    const account = workingStore.accounts[accountId];
    account.balance -= totalPrice;
    account.polychromes -= polychromesUsed;
    recordDailyProfit(account, "busca", -totalPrice);
    const today = getLocalDate();
    const rewards = [];
    let progress = getSignalSearchProgress(account, "local");
    for (let index = 0; index < quantity; index++) {
        const { rarity, guarantee } = chooseLocalSignalRarity(config, progress);
        const prizes = getLocalSignalTierPrizes(config, config.tiers[rarity], workingStore, rarity, rpgEnabled);
        if (!prizes.length) return { searched: false, reason: "unavailable-prizes", scope };
        const prize = pickRandom(prizes);
        const reward = await awardLocalSignalPrize(message, account, prize, rarity, guarantee, today, workingStore);
        rewards.push(reward);
        progress.totalPulls += 1;
        progress.pullsSinceRarity = Object.fromEntries(LOCAL_SIGNAL_RARITIES.map(candidate => [
            candidate,
            LOCAL_SIGNAL_RARITIES.indexOf(candidate) <= LOCAL_SIGNAL_RARITIES.indexOf(rarity)
                ? 0
                : progress.pullsSinceRarity[candidate] + 1
        ]));
        account.signalSearch = {
            ...(account.signalSearch && typeof account.signalSearch === "object" ? account.signalSearch : {}),
            local: progress
        };
    }
    store.accounts[accountId] = account;
    store.communityStore = workingStore.communityStore;
    saveScope(scope, store);
    return {
        searched: true,
        level: "local",
        quantity,
        price: totalPrice,
        regularPrice: config.price * quantity,
        polychromesUsed,
        polychromes: account.polychromes,
        satcoinSearches,
        rewards,
        balance: account.balance,
        state: getLocalSignalSearch(message),
        scope
    };
}

function casino(message, bet, fruits) {
    const { account, scope } = getAccount(message);
    const today = getLocalDate();

    if (account.casinoDate !== today) {
        account.casinoDate = today;
        account.casinoCount = 0;
    }

    if (account.casinoCount >= MAX_CASINO_PER_DAY) {
        return {
            played: false,
            reason: "limit",
            remaining: 0,
            balance: account.balance,
            scope
        };
    }

    if (!Number.isInteger(bet) || bet <= 0) {
        return {
            played: false,
            reason: "invalid_bet",
            remaining: MAX_CASINO_PER_DAY - account.casinoCount,
            balance: account.balance,
            scope
        };
    }

    if (account.balance < bet) {
        return {
            played: false,
            reason: "insufficient_balance",
            remaining: MAX_CASINO_PER_DAY - account.casinoCount,
            balance: account.balance,
            scope
        };
    }

    const result = [pickRandom(fruits), pickRandom(fruits), pickRandom(fruits)];
    const won = result[0] === result[1] && result[1] === result[2];
    const payout = won ? bet * CASINO_JACKPOT_PAYOUT_MULTIPLIER : 0;

    account.balance += payout - bet;
    recordDailyProfit(account, "cassino", payout - bet);
    account.casinoCount += 1;
    saveScope(scope, loadScope(scope));

    return {
        played: true,
        result,
        won,
        bet,
        payout,
        amount: payout - bet,
        remaining: MAX_CASINO_PER_DAY - account.casinoCount,
        balance: account.balance,
        scope
    };
}

function canCasino(message) {
    const { account } = getAccount(message);
    return account.casinoDate !== getLocalDate() || account.casinoCount < MAX_CASINO_PER_DAY;
}

function randomInteger(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickRandom(items) {
    return items[Math.floor(Math.random() * items.length)];
}

function formatMoney(satcoins) {
    const value = Number(satcoins) / 100;
    return `${value.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, " ")}${SATCOIN_SYMBOL}`;
}

function getLocalDate() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

module.exports = {
    DAILY_REWARD,
    MAX_CASINO_PER_DAY,
    MAX_WORKS_PER_DAY,
    MAX_TRANSFERS_PER_DAY,
    MAX_VIP_VAULT_WITHDRAWALS_PER_DAY,
    POLYCHROME_MARKET_ITEM_ID,
    RPG_BATTLE_REWARD_STOCK,
    RPG_BATTLE_REWARD_MIN,
    RPG_BATTLE_REWARD_MAX,
    RPG_BATTLE_RESET_PRICE,
    VELHA_REWARD_STOCK,
    VELHA_REWARD_MIN,
    VELHA_REWARD_MAX,
    VELHA_RESET_PRICE,
    FORCA_REWARD_STOCK,
    FORCA_REWARD_MIN,
    FORCA_REWARD_MAX,
    FORCA_RESET_PRICE,
    RODA_RODA_REWARD_STOCK,
    RODA_RODA_REWARD_MIN,
    RODA_RODA_REWARD_MAX,
    RODA_RODA_RESET_PRICE,
    MIN_TRANSFER_AMOUNT,
    MIN_VAULT_DEPOSIT,
    VAULT_MODES,
    SATCOIN_SYMBOL,
    canWork,
    claimDaily,
    canClaimDaily,
    getWebTaskState,
    startWebTask,
    completeWebTask,
    clearWebTask,
    formatMoney,
    getAccount,
    listAccounts,
    getBalance,
    getTotalBalance,
    depositToVault,
    withdrawFromVault,
    getAccountByUser,
    getRobberyHistory,
    getProfileCosmetics,
    setProfileBackground,
    setProfileOutline,
    setProfileCircle,
    setProfileEffect,
    grantProfileCosmetic,
    sellProfileCosmetic,
    resetProfileOutline,
    resetProfileCircle,
    resetProfileEffect,
    buyProfileBackground,
    buyProfileCosmetic,
    resetProfileBackground,
    ITEM_RARITY: itemRarity,
    PROFILE_BACKGROUNDS: profileCosmetics.PROFILE_BACKGROUNDS,
    PROFILE_OUTLINES: profileCosmetics.PROFILE_OUTLINES,
    PROFILE_CIRCLES: profileCosmetics.PROFILE_CIRCLES,
    PROFILE_EFFECTS: profileCosmetics.PROFILE_EFFECTS,
    PROFILE_BACKGROUND_PRICE: profileCosmetics.PROFILE_BACKGROUND_PRICE,
    PROFILE_OUTLINE_PRICE: profileCosmetics.PROFILE_OUTLINE_PRICE,
    PROFILE_CIRCLE_PRICE: profileCosmetics.PROFILE_CIRCLE_PRICE,
    PROFILE_EFFECT_PRICE: profileCosmetics.PROFILE_EFFECT_PRICE,
    getProfileBackgroundPrice: profileCosmetics.getProfileBackgroundPrice,
    getProfileOutlinePrice: profileCosmetics.getProfileOutlinePrice,
    getProfileCirclePrice: profileCosmetics.getProfileCirclePrice,
    getProfileEffectPrice: profileCosmetics.getProfileEffectPrice,
    resetBalance,
    resetAllBalances,
    getBalancePosition,
    getIncludeVaultInRanking,
    setIncludeVaultInRanking,
    getVaultConfig,
    getVaultTaxPreview,
    updateVaultConfig,
    adjustBalance,
    adjustMonochromes,
    adjustPolychromes,
    claimRpgBattleReward,
    claimVelhaReward,
    claimForcaReward,
    claimRodaRodaReward,
    getDailyProfits,
    getDailyTaskStatuses,
    findAccount,
    getRanking,
    getScope,
    isRpgEnabled,
    invalidateScope,
    getLocalDate,
    isEnabled,
    getSystemMetadata,
    setEnabled,
    refreshNames,
    LEVEL_UP_REWARD_BASE,
    rewardLevelUp,
    canCasino,
    casino,
    canFish,
    fish,
    canMine,
    mine,
    work,
    canTransfer,
    transfer,
    MAX_ROBBERIES_PER_DAY,
    MIN_ROBBABLE_BALANCE,
    MIN_SHIELD_BALANCE,
    SHIELD_DURABILITY,
    rob,
    canRob,
    getStoreItems,
    buyStoreItem,
    getMonochromePurchaseTotal,
    SIGNAL_SEARCH_LEVELS,
    SIGNAL_SEARCH_BUNDLES,
    getSpecializedSignalSearchHighlight,
    setSpecializedSignalSearchHighlight,
    LOCAL_SIGNAL_RARITIES,
    getSignalSearchState,
    searchSignals,
    searchLocalSignals,
    getLocalSignalSearch,
    updateLocalSignalSearch,
    updateLocalSignalSearchDraft,
    getCommunityStore,
    getCommunityMarket,
    getPolychromeMarket,
    getPolychromePurchasePrice,
    updatePolychromeConfig,
    buyPolychromes,
    convertMonochromesToPolychromes,
    getCommunityVip,
    getCommunityVipMarketItems,
    isCommunityVipActive,
    setCommunityVip,
    removeCommunityVip,
    removeCommunityVipDuration,
    setCommunityVipRole,
    updateCommunityVipSettings,
    getCommunityVipPurchasePrice,
    getDiscountedPurchasePrice,
    getCommunityVipDailyBonus,
    updateCommunityVipCommand,
    upsertCommunityVipOffer,
    removeCommunityVipOffer,
    buyCommunityVipOffer,
    createCommunityVipOrder,
    getCommunityVipOrders,
    resolveCommunityVipOrder,
    setCommunityStoreText,
    updateCommunityStoreDetails,
    addCommunityStoreItem,
    editCommunityStoreItem,
    updateCommunityStoreItem,
    removeCommunityStoreItem,
    buyCommunityStoreItem,
    getCommunityStoreOrders,
    updateCommunityStoreOrder
};
