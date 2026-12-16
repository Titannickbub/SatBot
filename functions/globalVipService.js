const fs = require("fs");
const path = require("path");
const centralAccounts = require("./centralAccounts");
const vipHelper = require("./vipHelper");
const mercadoPago = require("./mercadoPago");

const SETTINGS_FILE = path.join(__dirname, "..", "settings", "global-vip.json");
const DAY_MS = 24 * 60 * 60 * 1000;
const PAYMENT_WINDOW_MS = DAY_MS;
const MAX_DURATION_MS = 10 * 365 * DAY_MS;
const MAX_LATE_PAYMENT_MS = 7 * DAY_MS;
const MAX_PRICE_CENTS = 100_000_000;

function formatOrderNotice(order, reason) {
    const orderId = String(order?.id || "—");
    if (reason === "expired") {
        return `❌ Seu pedido ${orderId} de VIP Global expirou. O prazo para pagamento terminou. Você pode criar um novo pedido pelo painel da Conta Central.`;
    }
    return `❌ Seu pedido ${orderId} de VIP Global foi recusado. Se você tiver dúvidas sobre o pagamento, fale com o suporte.`;
}

async function sendOrderNotice(order, reason, centralAccountsStore) {
    const central = centralAccountsStore.getCentralById(order.centralId);
    const accounts = (central?.platformAccounts || []).filter(account =>
        ["discord", "telegram", "whatsapp"].includes(account.platform) && account.platformId
    );
    if (!accounts.length) return false;

    const text = formatOrderNotice(order, reason);
    const results = await Promise.allSettled(accounts.map(async account => {
        const platform = account.platform;
        const module = require(`../platforms/${platform}`);
        if (typeof module.sendText !== "function") {
            throw new Error(`Envio de texto indisponível para ${platform}.`);
        }
        await module.sendText(String(account.platformId), null, text);
    }));
    const failures = results.filter(result => result.status === "rejected");
    if (failures.length) {
        console.error(
            `[VIP_GLOBAL] Falha ao enviar aviso do pedido ${order.id} para ${failures.length} plataforma(s):`,
            failures.map(result => result.reason?.message || result.reason).join("; ")
        );
    }
    const sent = results.some(result => result.status === "fulfilled");
    if (!sent) throw new Error("Não foi possível enviar o aviso do pedido em nenhuma plataforma vinculada.");
    return true;
}

function defaultStore() {
    return {
        version: 1,
        nextPlanId: 1,
        nextOrderId: 1,
        payment: { pixKey: "", instructions: "" },
        plans: [],
        orders: []
    };
}

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function formatDuration(durationMs) {
    const totalMinutes = Math.floor(Number(durationMs) / 60_000);
    const days = Math.floor(totalMinutes / (24 * 60));
    const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
    const minutes = totalMinutes % 60;
    const parts = [];
    if (days) parts.push(`${days} ${days === 1 ? "dia" : "dias"}`);
    if (hours) parts.push(`${hours} ${hours === 1 ? "hora" : "horas"}`);
    if (minutes || !parts.length) parts.push(`${minutes} ${minutes === 1 ? "minuto" : "minutos"}`);
    return parts.join(", ");
}

function createGlobalVipService({
    filePath = SETTINGS_FILE,
    centralAccountsStore = centralAccounts,
    vip = vipHelper,
    paymentGateway = mercadoPago,
    notificationHandler = (order, reason) => sendOrderNotice(order, reason, centralAccountsStore)
} = {}) {
    let maintenanceTimer = null;
    let maintenanceRunning = false;
    const activationLocks = new Set();
    const paymentPollErrors = new Map();

    function readStore() {
        if (!fs.existsSync(filePath)) return defaultStore();
        let parsed;
        try {
            parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
        } catch (error) {
            throw new Error(`Não foi possível ler ${path.basename(filePath)}: ${error.message || error}`);
        }
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            throw new Error(`O arquivo ${path.basename(filePath)} possui um formato inválido.`);
        }
        if ((parsed.plans !== undefined && !Array.isArray(parsed.plans)) ||
            (parsed.orders !== undefined && !Array.isArray(parsed.orders)) ||
            (parsed.payment !== undefined &&
                (!parsed.payment || typeof parsed.payment !== "object" || Array.isArray(parsed.payment))) ||
            (parsed.payment?.pixKey !== undefined && typeof parsed.payment.pixKey !== "string") ||
            (parsed.payment?.instructions !== undefined && typeof parsed.payment.instructions !== "string")) {
            throw new Error(`O arquivo ${path.basename(filePath)} possui campos inválidos.`);
        }
        return {
            ...defaultStore(),
            ...parsed,
            nextPlanId: Number.isSafeInteger(parsed.nextPlanId) && parsed.nextPlanId > 0 ? parsed.nextPlanId : 1,
            nextOrderId: Number.isSafeInteger(parsed.nextOrderId) && parsed.nextOrderId > 0 ? parsed.nextOrderId : 1,
            payment: {
                pixKey: typeof parsed.payment?.pixKey === "string" ? parsed.payment.pixKey : "",
                instructions: typeof parsed.payment?.instructions === "string" ? parsed.payment.instructions : ""
            },
            plans: Array.isArray(parsed.plans) ? parsed.plans : [],
            orders: Array.isArray(parsed.orders) ? parsed.orders : []
        };
    }

    function saveStore(store) {
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        const temporaryFile = `${filePath}.${process.pid}.tmp`;
        fs.writeFileSync(temporaryFile, JSON.stringify(store, null, 2), {
            encoding: "utf8",
            mode: 0o600
        });
        fs.renameSync(temporaryFile, filePath);
    }

    function updateStore(updater) {
        const store = readStore();
        const result = updater(store);
        saveStore(store);
        return result === undefined ? undefined : clone(result);
    }

    function findPlan(store, id) {
        return store.plans.find(plan => String(plan.id) === String(id)) || null;
    }

    function findOrder(store, id) {
        return store.orders.find(order => String(order.id) === String(id)) || null;
    }

    function orderBelongsToAccount(orderCentralId, central) {
        const orderAccount = centralAccountsStore.getCentralById(orderCentralId);
        return orderAccount ? orderAccount.id === central.id : orderCentralId === central.id;
    }

    function validatePlanInput(input = {}) {
        const name = String(input.name || "").trim();
        const priceCents = Number(input.priceCents);
        const permanent = input.permanent === true;
        const durationMs = permanent ? 0 : Number(input.durationMs);
        if (!name || name.length > 80) throw new Error("Informe um nome de plano com até 80 caracteres.");
        if (!Number.isSafeInteger(priceCents) || priceCents < 1 || priceCents > MAX_PRICE_CENTS) {
            throw new Error("O preço precisa ser maior que zero e não pode ultrapassar R$ 1.000.000,00.");
        }
        if (!permanent && (!Number.isSafeInteger(durationMs) || durationMs < 60_000 || durationMs > MAX_DURATION_MS)) {
            throw new Error("A duração deve ser de pelo menos 1 minuto e no máximo 10 anos.");
        }
        return { name, priceCents, durationMs, permanent };
    }

    function listPlans() {
        return readStore().plans.map(plan => ({ ...plan }));
    }

    function createPlan(input) {
        return updateStore(store => {
            const values = validatePlanInput(input);
            if (store.plans.some(plan => plan.active !== false &&
                String(plan.name).toLowerCase() === values.name.toLowerCase())) {
                throw new Error("Já existe um plano ativo com esse nome.");
            }
            const plan = {
                id: `GVIP-P${String(store.nextPlanId++).padStart(6, "0")}`,
                ...values,
                active: true,
                createdAt: Date.now(),
                updatedAt: Date.now()
            };
            store.plans.push(plan);
            return plan;
        });
    }

    function editPlan(id, input) {
        return updateStore(store => {
            const plan = findPlan(store, id);
            if (!plan) throw new Error("Plano VIP global não encontrado.");
            const values = validatePlanInput(input);
            if (store.plans.some(other => other.id !== plan.id && other.active !== false &&
                String(other.name).toLowerCase() === values.name.toLowerCase())) {
                throw new Error("Já existe outro plano ativo com esse nome.");
            }
            Object.assign(plan, values, {
                active: input.active === false ? false : plan.active !== false,
                updatedAt: Date.now()
            });
            return plan;
        });
    }

    function archivePlan(id) {
        return updateStore(store => {
            const plan = findPlan(store, id);
            if (!plan) throw new Error("Plano VIP global não encontrado.");
            plan.active = false;
            plan.updatedAt = Date.now();
            return plan;
        });
    }

    function setManualPayment(payment = {}) {
        const pixKey = String(payment.pixKey || "").trim();
        const instructions = String(payment.instructions || "").trim();
        if (pixKey.length > 250 || instructions.length > 1000) {
            throw new Error("A chave Pix deve ter até 250 caracteres e as instruções até 1.000.");
        }
        return updateStore(store => {
            store.payment = { pixKey, instructions };
            return store.payment;
        });
    }

    function sendManualPix(orderId, pixKey, actorId) {
        const key = String(pixKey || "").trim().replace(/\s+/g, " ");
        if (!key || key.length > 250) {
            throw new Error("Informe uma chave Pix válida, com até 250 caracteres.");
        }
        return updateOrder(orderId, order => {
            if (order.paymentProvider !== "manual" || order.status !== "pending") {
                throw new Error("A chave Pix só pode ser enviada para pedidos manuais que aguardam o SU.");
            }
            const now = Date.now();
            order.status = "awaiting_payment";
            order.manualPixKey = key;
            order.manualPixSentAt = now;
            order.manualPixSentBy = String(actorId || "");
            order.paymentExpiresAt = now + PAYMENT_WINDOW_MS;
            return order;
        });
    }

    function getPaymentMode() {
        return paymentGateway.isAutomaticEnabled() ? "mercado_pago" : "manual";
    }

    function getUserData(centralId) {
        const central = centralAccountsStore.getCentralById(centralId);
        if (!central) throw new Error("Conta Central não encontrada.");
        const store = readStore();
        const mode = getPaymentMode();
        return {
            plans: store.plans.filter(plan => plan.active !== false).map(plan => ({ ...plan })),
            vipStatus: vip.getVipStatus(central.id),
            paymentMode: mode,
            manualPaymentAvailable: Boolean(store.payment.pixKey),
            email: typeof central.email === "string" ? central.email : "",
            orders: store.orders
                .filter(order => orderBelongsToAccount(order.centralId, central))
                .sort((a, b) => Number(b.createdAt) - Number(a.createdAt))
                .slice(0, 20)
                .map(order => ({
                    id: order.id,
                    planName: order.planName,
                    priceCents: order.priceCents,
                    permanent: order.permanent,
                    durationMs: order.durationMs,
                    paymentProvider: order.paymentProvider,
                    status: order.status,
                    createdAt: order.createdAt,
                    paymentExpiresAt: order.paymentExpiresAt,
                    paymentReportedAt: order.paymentReportedAt,
                    manualPixSentAt: order.manualPixSentAt,
                    qrCode: order.qrCode,
                    ticketUrl: order.ticketUrl,
                    manualPixKey: order.manualPixKey,
                    manualInstructions: order.manualInstructions,
                    paymentError: order.paymentError,
                    paymentWarning: order.paymentWarning
                }))
        };
    }

    function getAdminData() {
        const store = readStore();
        const accounts = centralAccountsStore.getAllCentralAccounts();
        const vipUsers = accounts.flatMap(account => {
            const status = vip.getVipStatus(account.id);
            if (!status.active && !status.permanent) return [];
            return [{
                centralId: account.id,
                name: account.name || account.platformAccounts?.[0]?.displayName ||
                    account.platformAccounts?.[0]?.username || "Usuário",
                platformAccounts: (account.platformAccounts || []).map(platformAccount => ({
                    platform: platformAccount.platform,
                    platformId: platformAccount.platformId,
                    username: platformAccount.username || null
                })),
                status
            }];
        }).sort((a, b) => String(a.name).localeCompare(String(b.name), "pt-BR"));
        return {
            plans: store.plans.map(plan => ({ ...plan })),
            orders: store.orders.slice().sort((a, b) => Number(b.createdAt) - Number(a.createdAt)),
            payment: { ...store.payment },
            vipUsers
        };
    }

    function updateOrder(id, updater) {
        return updateStore(store => {
            const order = findOrder(store, id);
            if (!order) throw new Error("Pedido de VIP global não encontrado.");
            return updater(order, store);
        });
    }

    async function notifyOrderResult(order, reason) {
        if (!order || typeof notificationHandler !== "function") return false;
        try {
            return await notificationHandler(order, reason);
        } catch (error) {
            console.error(
                `[VIP_GLOBAL] Não foi possível notificar o pedido ${order.id} (${reason}):`,
                error.message || error
            );
            return false;
        }
    }

    async function transitionOrder(orderId, status, expectedStatuses, decidedAt, decidedBy) {
        const before = findOrder(readStore(), orderId);
        if (!before || !expectedStatuses.includes(before.status)) return null;
        const updated = updateOrder(orderId, current => {
            if (!expectedStatuses.includes(current.status)) return current;
            current.status = status;
            current.decidedAt = decidedAt;
            current.decidedBy = decidedBy;
            return current;
        });
        if (updated.status === status) {
            await notifyOrderResult(updated, status);
        }
        return updated;
    }

    async function persistCentralAccountChanges() {
        if (typeof centralAccountsStore._persistSensitiveUpdate === "function") {
            await centralAccountsStore._persistSensitiveUpdate();
            return;
        }
        if (typeof centralAccountsStore.markDirty === "function") centralAccountsStore.markDirty();
        else if (typeof centralAccountsStore._markDirty === "function") centralAccountsStore._markDirty();
        await centralAccountsStore.saveNow();
    }

    async function createMercadoPagoPayment(order, email) {
        try {
            const payment = await paymentGateway.createPixPayment({
                platform: "vipg",
                order: { id: order.id, planName: order.planName, priceCents: order.priceCents },
                email,
                idempotencyKey: order.paymentIdempotencyKey,
                externalReference: order.mercadoPagoExternalReference,
                description: `VIP Global SatBot - ${order.planName}`
            });
            return updateOrder(order.id, current => {
                if (!["creating_payment", "payment_error"].includes(current.status)) return current;
                current.status = "awaiting_payment";
                current.paymentId = payment.paymentId;
                current.qrCode = payment.qrCode;
                current.ticketUrl = payment.ticketUrl;
                current.paymentExpiresAt = payment.expiresAt;
                current.paymentError = null;
                return current;
            });
        } catch (error) {
            updateOrder(order.id, current => {
                if (current.status === "creating_payment") current.status = "payment_error";
                current.paymentError = String(error?.message || error).slice(0, 300);
                return current;
            });
            console.error(`[VIP_GLOBAL] Falha ao criar Pix do pedido ${order.id}:`, error.message || error);
            throw new Error(`Não foi possível gerar o Pix do VIP global. ${error.message || error}`);
        }
    }

    async function createOrder({ centralId, planId, email = "" } = {}) {
        const central = centralAccountsStore.getCentralById(centralId);
        if (!central) throw new Error("Conta Central não encontrada.");
        const accountId = central.id;
        if (vip.getVipStatus(accountId).permanent) {
            throw new Error("Sua Conta Central já possui VIP Global permanente.");
        }
        const store = readStore();
        const plan = findPlan(store, planId);
        if (!plan || plan.active === false) throw new Error("Esse plano VIP global não está disponível.");
        const mode = getPaymentMode();
        let payerEmail = "";
        if (mode === "mercado_pago") {
            const suppliedEmail = String(email || "").trim();
            if (suppliedEmail) {
                payerEmail = await centralAccountsStore.setEmail(accountId, suppliedEmail);
            } else {
                payerEmail = String(central.email || "");
            }
            if (!payerEmail) {
                throw new Error("Informe seu e-mail para gerar o Pix do Mercado Pago.");
            }
        }

        const createdOrder = updateStore(currentStore => {
            if (currentStore.orders.some(order =>
                orderBelongsToAccount(order.centralId, central) &&
                ["pending", "creating_payment", "payment_error", "awaiting_payment"].includes(order.status))) {
                throw new Error("Você já possui um pedido de VIP global aguardando pagamento.");
            }
            const now = Date.now();
            const orderId = `GVIP-O${String(currentStore.nextOrderId++).padStart(6, "0")}`;
            const order = {
                id: orderId,
                centralId: accountId,
                planId: plan.id,
                planName: plan.name,
                priceCents: plan.priceCents,
                permanent: plan.permanent === true,
                durationMs: plan.permanent ? 0 : plan.durationMs,
                paymentProvider: mode,
                status: mode === "mercado_pago" ? "creating_payment" : "pending",
                createdAt: now,
                paymentExpiresAt: mode === "mercado_pago" ? now + PAYMENT_WINDOW_MS : null,
                paymentReportedAt: null,
                decidedAt: null,
                decidedBy: null,
                paymentIdempotencyKey: mode === "mercado_pago"
                    ? `satbot-vipg-${typeof crypto.randomUUID === "function" ? crypto.randomUUID() : crypto.randomBytes(16).toString("hex")}`
                    : null,
                mercadoPagoExternalReference: mode === "mercado_pago" ? `satbot:vipg:${orderId}` : null,
                paymentId: null,
                qrCode: null,
                ticketUrl: null,
                manualPixKey: null,
                manualInstructions: mode === "manual" ? currentStore.payment.instructions : null
            };
            currentStore.orders.push(order);
            return order;
        });

        if (mode === "manual") return createdOrder;
        return createMercadoPagoPayment(createdOrder, payerEmail);
    }

    async function retryPayment(centralId, orderId) {
        const central = centralAccountsStore.getCentralById(centralId);
        const order = central && readStore().orders.find(item =>
            item.id === orderId && orderBelongsToAccount(item.centralId, central)
        );
        if (!order || order.status !== "payment_error" || order.paymentProvider !== "mercado_pago") {
            throw new Error("Esse pedido não pode gerar outro Pix agora.");
        }
        if (Number(order.paymentExpiresAt) <= Date.now()) {
            throw new Error("O prazo para gerar o Pix deste pedido terminou.");
        }
        if (!central?.email) throw new Error("Configure um e-mail na Conta Central antes de tentar novamente.");
        return createMercadoPagoPayment(order, central.email);
    }

    function reportPayment(centralId, orderId) {
        return updateOrder(orderId, order => {
            const central = centralAccountsStore.getCentralById(centralId);
            if (!central || !orderBelongsToAccount(order.centralId, central)) {
                throw new Error("Pedido de VIP global não encontrado.");
            }
            if (order.paymentProvider !== "manual" || order.status !== "awaiting_payment") {
                throw new Error("Este pedido não aceita confirmação manual de pagamento.");
            }
            if (Number(order.paymentExpiresAt) <= Date.now()) {
                throw new Error("O prazo para pagamento deste pedido terminou.");
            }
            order.paymentReportedAt = Date.now();
            return order;
        });
    }

    async function activateOrder(orderId, actorId, {
        verifiedPayment = false,
        allowExpiredPayment = false
    } = {}) {
        if (activationLocks.has(orderId)) throw new Error("A ativação deste VIP já está sendo processada.");
        activationLocks.add(orderId);
        try {
            let order = readStore().orders.find(item => item.id === orderId);
            if (!order) throw new Error("Pedido de VIP global não encontrado.");
            if (order.status === "approved") return order;
            if (order.status !== "awaiting_payment" &&
                !(verifiedPayment && allowExpiredPayment && order.status === "expired")) {
                throw new Error("O pedido não está aguardando pagamento.");
            }
            if (order.paymentProvider === "mercado_pago" && !verifiedPayment) {
                throw new Error("O Mercado Pago ainda não confirmou este pagamento.");
            }
            if (order.paymentProvider === "manual" && !order.paymentReportedAt) {
                throw new Error("O solicitante ainda não informou que pagou.");
            }
            if (order.paymentProvider === "manual" && Number(order.paymentExpiresAt) <= Date.now()) {
                throw new Error("O prazo de pagamento deste pedido terminou.");
            }
            const central = centralAccountsStore.getCentralById(order.centralId);
            if (!central) throw new Error("A Conta Central do comprador não foi encontrada.");
            const activatedOrders = Array.isArray(central.vipGlobalPurchaseOrderIds)
                ? central.vipGlobalPurchaseOrderIds
                : [];
            if (!activatedOrders.includes(order.id)) {
                if (order.permanent) vip.setPermanentVip(central.id);
                else vip.addVipDuration(central.id, order.durationMs);
                central.vipGlobalPurchaseOrderIds = [...activatedOrders, order.id];
            }
            await persistCentralAccountChanges();
            order = updateOrder(order.id, current => {
                current.status = "approved";
                current.decidedAt = Date.now();
                current.decidedBy = String(actorId || "mercado_pago");
                current.paymentError = null;
                return current;
            });
            return order;
        } finally {
            activationLocks.delete(orderId);
        }
    }

    async function approveManualOrder(orderId, actorId) {
        const order = readStore().orders.find(item => item.id === orderId);
        if (!order || order.paymentProvider !== "manual") {
            throw new Error("Pedido manual de VIP global não encontrado.");
        }
        return activateOrder(orderId, actorId);
    }

    async function rejectOrder(orderId, actorId) {
        const order = readStore().orders.find(item => item.id === orderId);
        if (!order || !["pending", "creating_payment", "payment_error", "awaiting_payment"].includes(order.status)) {
            throw new Error("Esse pedido não pode ser recusado.");
        }
        if (order.paymentProvider === "mercado_pago" && order.paymentId) {
            await paymentGateway.cancelPayment(order.paymentId);
        }
        const updated = updateOrder(orderId, current => {
            if (!["pending", "creating_payment", "payment_error", "awaiting_payment"].includes(current.status)) {
                throw new Error("O status do pedido mudou. Atualize a página e tente novamente.");
            }
            current.status = "rejected";
            current.decidedAt = Date.now();
            current.decidedBy = String(actorId || "");
            return current;
        });
        await notifyOrderResult(updated, "rejected");
        return updated;
    }

    async function updateVipUser({ targetId, platform, mode, operation = "set", durationMs } = {}) {
        const id = String(targetId || "").trim();
        if (!id || id.length > 200) throw new Error("Informe um ID central ou ID de plataforma válido.");
        let account = centralAccountsStore.getCentralById(id);
        if (!account) account = centralAccountsStore.findByPlatform(String(platform || "").toLowerCase(), id);
        if (!account) {
            const normalizedPlatform = String(platform || "").toLowerCase();
            if (!["discord", "telegram", "whatsapp"].includes(normalizedPlatform)) {
                throw new Error("Selecione uma plataforma válida para localizar este usuário.");
            }
            account = await centralAccountsStore.getOrCreateByPlatform(
                normalizedPlatform,
                id,
                { username: id, displayName: id }
            );
        }
        if (mode === "permanent") {
            vip.setPermanentVip(account.id);
        } else if (mode === "reset") {
            vip.resetVip(account.id);
        } else if (mode === "duration") {
            const duration = Number(durationMs);
            if (!Number.isSafeInteger(duration) || duration < 60_000 || duration > MAX_DURATION_MS) {
                throw new Error("A duração deve ser de pelo menos 1 minuto e no máximo 10 anos.");
            }
            if (operation === "add" && vip.getVipStatus(account.id).permanent) {
                throw new Error("Não é possível adicionar tempo: a Conta Central já possui VIP permanente.");
            }
            if (operation === "add") vip.addVipDuration(account.id, duration);
            else if (operation === "set") vip.setVipDuration(account.id, duration);
            else throw new Error("Operação VIP inválida.");
        } else {
            throw new Error("Escolha duração, permanente ou remover VIP.");
        }
        await persistCentralAccountChanges();
        return {
            centralId: account.id,
            name: account.name || id,
            status: vip.getVipStatus(account.id)
        };
    }

    async function processMercadoPagoOrder(orderSnapshot, now) {
        let order = readStore().orders.find(item => item.id === orderSnapshot.id);
        if (!order) return;
        if (order.status === "creating_payment") {
            if (Number(order.paymentExpiresAt) <= now) {
                await transitionOrder(order.id, "expired", ["creating_payment"], now, "system");
                return;
            }
            const central = centralAccountsStore.getCentralById(order.centralId);
            if (!central?.email) return;
            try {
                await createMercadoPagoPayment(order, central.email);
            } catch (error) {
                return;
            }
            order = readStore().orders.find(item => item.id === order.id);
        }
        if (!order || !["awaiting_payment", "expired"].includes(order.status) ||
            order.paymentProvider !== "mercado_pago" || !order.paymentId) return;

        try {
            const payment = await paymentGateway.getPayment(order.paymentId);
            const amountCents = Math.round(Number(payment.transaction_amount) * 100);
            if (String(payment.id) !== String(order.paymentId) ||
                payment.external_reference !== order.mercadoPagoExternalReference ||
                payment.payment_method_id !== "pix" ||
                payment.currency_id !== "BRL" ||
                !Number.isSafeInteger(amountCents) ||
                amountCents !== order.priceCents) {
                const warning = "Os dados do pagamento no Mercado Pago não correspondem ao pedido.";
                if (order.paymentWarning !== warning) {
                    updateOrder(order.id, current => {
                        current.paymentWarning = warning;
                        return current;
                    });
                    console.error(`[VIP_GLOBAL] ${warning} Pedido ${order.id}.`);
                }
                return;
            }
            if (["refunded", "charged_back"].includes(payment.status)) {
                updateOrder(order.id, current => {
                    current.paymentWarning = `O Mercado Pago informou o status "${payment.status}". Verifique a transação.`;
                    return current;
                });
                return;
            }
            if (payment.status === "approved") {
                await activateOrder(order.id, "mercado_pago", {
                    verifiedPayment: true,
                    allowExpiredPayment: true
                });
                paymentPollErrors.delete(order.id);
                return;
            }
            if (["rejected", "cancelled"].includes(payment.status)) {
                await transitionOrder(
                    order.id,
                    "rejected",
                    ["awaiting_payment", "expired"],
                    now,
                    "mercado_pago"
                );
                return;
            }
            if (order.status === "awaiting_payment" && Number(order.paymentExpiresAt) <= now) {
                await transitionOrder(order.id, "expired", ["awaiting_payment"], now, "system");
            }
            paymentPollErrors.delete(order.id);
        } catch (error) {
            const message = String(error?.message || error);
            if (paymentPollErrors.get(order.id) !== message) {
                console.error(`[VIP_GLOBAL] Falha ao verificar pagamento do pedido ${order.id}:`, message);
                paymentPollErrors.set(order.id, message);
            }
        }
    }

    async function runMaintenance(now = Date.now()) {
        if (maintenanceRunning) return false;
        maintenanceRunning = true;
        try {
            const store = readStore();
            for (const order of store.orders) {
                if (order.paymentProvider === "mercado_pago" &&
                    order.status === "payment_error" &&
                    Number(order.paymentExpiresAt) <= now) {
                    await transitionOrder(order.id, "expired", ["payment_error"], now, "system");
                    continue;
                }
                if (order.paymentProvider === "mercado_pago" &&
                    (["creating_payment", "awaiting_payment"].includes(order.status) ||
                        order.status === "expired" &&
                        now <= Number(order.paymentExpiresAt) + MAX_LATE_PAYMENT_MS)) {
                    await processMercadoPagoOrder(order, now);
                } else if (order.paymentProvider === "manual" &&
                    order.status === "awaiting_payment" &&
                    Number(order.paymentExpiresAt) <= now) {
                    await transitionOrder(order.id, "expired", ["awaiting_payment"], now, "system");
                }
            }
            return true;
        } finally {
            maintenanceRunning = false;
        }
    }

    function startMaintenance(intervalMs = 60_000) {
        if (maintenanceTimer) return false;
        if (!Number.isSafeInteger(intervalMs) || intervalMs < 10_000) {
            throw new Error("O intervalo de verificação do VIP global precisa ser de pelo menos 10 segundos.");
        }
        maintenanceTimer = setInterval(() => {
            runMaintenance().catch(error =>
                console.error("[VIP_GLOBAL] Falha ao verificar pagamentos e expirações:", error.message || error)
            );
        }, intervalMs);
        if (typeof maintenanceTimer.unref === "function") maintenanceTimer.unref();
        runMaintenance().catch(error =>
            console.error("[VIP_GLOBAL] Falha na verificação inicial:", error.message || error)
        );
        return true;
    }

    function stopMaintenance() {
        if (!maintenanceTimer) return false;
        clearInterval(maintenanceTimer);
        maintenanceTimer = null;
        return true;
    }

    return {
        listPlans,
        createPlan,
        editPlan,
        archivePlan,
        setManualPayment,
        sendManualPix,
        getUserData,
        getAdminData,
        createOrder,
        retryPayment,
        reportPayment,
        approveManualOrder,
        rejectOrder,
        updateVipUser,
        runMaintenance,
        startMaintenance,
        stopMaintenance,
        formatDuration,
        DAY_MS
    };
}

module.exports = {
    ...createGlobalVipService(),
    createGlobalVipService,
    DAY_MS,
    MAX_DURATION_MS
};
