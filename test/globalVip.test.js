const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const globalVip = require("../functions/globalVipService");
const globalVipDashboard = require("../functions/globalVipDashboard");

function createHarness({ automatic = false, paymentStatus = "approved", notificationHandler } = {}) {
    const central = {
        id: "central-user",
        name: "Teste",
        email: "",
        platformAccounts: [{ platform: "whatsapp", platformId: "user-1" }]
    };
    const status = { active: false, permanent: false, display: "Inativo", remainingText: "Não ativo" };
    let addedDuration = 0;
    let permanentGrants = 0;
    let setDuration = 0;
    let paymentRequest = null;
    let saveCount = 0;
    const notices = [];
    const aliases = new Set();
    const centralAccountsStore = {
        getCentralById: id => id === central.id || aliases.has(id) ? central : null,
        getAllCentralAccounts: () => [central],
        findByPlatform: (platform, id) =>
            platform === "whatsapp" && id === "user-1" ? central : null,
        async getOrCreateByPlatform(platform, id) {
            if (platform !== "whatsapp" || id !== "user-1") throw new Error("invalid target");
            return central;
        },
        async setEmail(id, email) {
            assert.equal(id, central.id);
            assert.match(email, /^[^@]+@[^@]+$/);
            central.email = email.toLowerCase();
            return central.email;
        },
        markDirty() {},
        async saveNow() {
            saveCount++;
        }
    };
    const vip = {
        getVipStatus: () => ({ ...status }),
        addVipDuration(id, duration) {
            assert.equal(id, central.id);
            addedDuration += duration;
            status.active = true;
            status.display = "VIP ativo";
            status.remainingText = "VIP ativo";
        },
        setVipDuration(id, duration) {
            assert.equal(id, central.id);
            setDuration = duration;
            status.active = duration > 0;
            status.display = "VIP ativo";
            status.remainingText = "VIP ativo";
        },
        setPermanentVip(id) {
            assert.equal(id, central.id);
            permanentGrants++;
            status.active = true;
            status.permanent = true;
            status.display = "Permanente";
            status.remainingText = "Permanente";
        },
        resetVip(id) {
            assert.equal(id, central.id);
            status.active = false;
            status.permanent = false;
        }
    };
    let currentPaymentStatus = paymentStatus;
    const paymentGateway = {
        isAutomaticEnabled: () => automatic,
        async createPixPayment(request) {
            paymentRequest = request;
            return {
                paymentId: "98765",
                qrCode: "pix-copy-code",
                ticketUrl: "https://mercadopago.example/payment",
                expiresAt: Date.now() + globalVip.DAY_MS
            };
        },
        async getPayment(id) {
            return {
                id,
                external_reference: paymentRequest.externalReference,
                payment_method_id: "pix",
                currency_id: "BRL",
                transaction_amount: paymentRequest.order.priceCents / 100,
                status: currentPaymentStatus
            };
        },
        async cancelPayment() {}
    };
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "satbot-global-vip-"));
    const service = globalVip.createGlobalVipService({
        filePath: path.join(directory, "vip-global.json"),
        centralAccountsStore,
        vip,
        paymentGateway,
        notificationHandler: notificationHandler || (async (order, reason) => {
            notices.push({ orderId: order.id, reason });
        })
    });
    return {
        central,
        service,
        status,
        get addedDuration() { return addedDuration; },
        get permanentGrants() { return permanentGrants; },
        get setDuration() { return setDuration; },
        get paymentRequest() { return paymentRequest; },
        get saveCount() { return saveCount; },
        notices,
        setPaymentStatus(value) { currentPaymentStatus = value; },
        mergeCentralId(newId) {
            aliases.add(central.id);
            central.id = newId;
        },
        cleanup() {
            fs.rmSync(directory, { recursive: true, force: true });
        }
    };
}

test("manual VIP Global orders require a reported payment and add the plan duration once", async t => {
    const harness = createHarness();
    t.after(() => harness.cleanup());
    const { service } = harness;
    const plan = service.createPlan({
        name: "30 dias",
        priceCents: 500,
        durationMs: 30 * globalVip.DAY_MS
    });
    service.setManualPayment({ pixKey: "pix@example.com", instructions: "Envie o comprovante." });

    const order = await service.createOrder({ centralId: "central-user", planId: plan.id });
    assert.equal(order.paymentProvider, "manual");
    assert.equal(order.manualPixKey, null);
    assert.equal(order.status, "pending");
    const sent = service.sendManualPix(order.id, "pix@example.com", "su");
    assert.equal(sent.status, "awaiting_payment");
    assert.equal(sent.manualPixKey, "pix@example.com");
    await assert.rejects(service.approveManualOrder(order.id, "su"), /ainda não informou/);

    await assert.rejects(
        service.createOrder({ centralId: "central-user", planId: plan.id }),
        /já possui um pedido/
    );
    service.reportPayment("central-user", order.id);
    const approved = await service.approveManualOrder(order.id, "su");
    await service.approveManualOrder(order.id, "su");

    assert.equal(approved.status, "approved");
    assert.equal(harness.addedDuration, 30 * globalVip.DAY_MS);
    assert.equal(harness.saveCount, 1);
    assert.equal(service.getUserData("central-user").vipStatus.active, true);
});

test("pending VIP Global orders remain available after the buyer merges Central Accounts", async t => {
    const harness = createHarness();
    t.after(() => harness.cleanup());
    const plan = harness.service.createPlan({
        name: "30 dias",
        priceCents: 500,
        durationMs: 30 * globalVip.DAY_MS
    });
    harness.service.setManualPayment({ pixKey: "pix@example.com" });
    const order = await harness.service.createOrder({ centralId: "central-user", planId: plan.id });

    harness.mergeCentralId("central-merged");
    assert.equal(harness.service.getUserData("central-merged").orders[0].id, order.id);
    harness.service.sendManualPix(order.id, "pix@example.com", "su");
    harness.service.reportPayment("central-merged", order.id);
    await harness.service.approveManualOrder(order.id, "su");

    assert.equal(harness.service.getUserData("central-merged").orders[0].status, "approved");
    assert.equal(harness.addedDuration, 30 * globalVip.DAY_MS);
});

test("Mercado Pago VIP Global payments use a unique reference and activate only after validation", async t => {
    const harness = createHarness({ automatic: true });
    t.after(() => harness.cleanup());
    const plan = harness.service.createPlan({
        name: "Permanente",
        priceCents: 2500,
        permanent: true
    });

    const order = await harness.service.createOrder({
        centralId: "central-user",
        planId: plan.id,
        email: "buyer@example.com"
    });
    assert.equal(order.status, "awaiting_payment");
    assert.equal(order.qrCode, "pix-copy-code");
    assert.equal(harness.paymentRequest.externalReference, `satbot:vipg:${order.id}`);
    assert.match(harness.paymentRequest.description, /VIP Global/);

    await harness.service.runMaintenance();
    await harness.service.runMaintenance();
    const approved = harness.service.getUserData("central-user").orders[0];
    assert.equal(approved.status, "approved");
    assert.equal(harness.permanentGrants, 1);
});

test("verified Mercado Pago payments can activate after the Pix expiration window", async t => {
    const harness = createHarness({ automatic: true, paymentStatus: "pending" });
    t.after(() => harness.cleanup());
    const plan = harness.service.createPlan({
        name: "30 dias",
        priceCents: 500,
        durationMs: 30 * globalVip.DAY_MS
    });
    const order = await harness.service.createOrder({
        centralId: "central-user",
        planId: plan.id,
        email: "buyer@example.com"
    });
    const afterExpiry = order.paymentExpiresAt + 1;

    await harness.service.runMaintenance(afterExpiry);
    assert.equal(harness.service.getUserData("central-user").orders[0].status, "expired");
    assert.deepEqual(harness.notices, [{ orderId: order.id, reason: "expired" }]);

    harness.setPaymentStatus("approved");
    await harness.service.runMaintenance(afterExpiry + 1000);
    assert.equal(harness.service.getUserData("central-user").orders[0].status, "approved");
    assert.equal(harness.addedDuration, 30 * globalVip.DAY_MS);
});

test("manual VIP Global rejection notifies the buyer automatically", async t => {
    const harness = createHarness();
    t.after(() => harness.cleanup());
    const plan = harness.service.createPlan({
        name: "30 dias",
        priceCents: 500,
        durationMs: 30 * globalVip.DAY_MS
    });
    harness.service.setManualPayment({ pixKey: "pix@example.com" });
    const order = await harness.service.createOrder({ centralId: "central-user", planId: plan.id });

    await harness.service.rejectOrder(order.id, "su");

    assert.deepEqual(harness.notices, [{ orderId: order.id, reason: "rejected" }]);
});

test("admin can manually set, grant permanent VIP, and remove it by platform or central ID", async t => {
    const harness = createHarness();
    t.after(() => harness.cleanup());

    await harness.service.updateVipUser({
        targetId: "user-1",
        platform: "whatsapp",
        mode: "duration",
        operation: "set",
        durationMs: 7 * globalVip.DAY_MS
    });
    assert.equal(harness.setDuration, 7 * globalVip.DAY_MS);

    await harness.service.updateVipUser({
        targetId: "central-user",
        platform: "whatsapp",
        mode: "permanent"
    });
    assert.equal(harness.permanentGrants, 1);

    await harness.service.updateVipUser({
        targetId: "central-user",
        platform: "whatsapp",
        mode: "reset"
    });
    assert.equal(harness.status.active, false);
    assert.equal(harness.saveCount, 3);
});

test("global VIP dashboards render safe forms and valid browser scripts", () => {
    const store = globalVipDashboard.renderStore({
        plans: [{ id: "GVIP-P000001", name: "<VIP>", priceCents: 500, durationMs: globalVip.DAY_MS }],
        vipStatus: { active: false, permanent: false, remainingText: "Não ativo" },
        paymentMode: "manual",
        manualPaymentAvailable: true,
        email: "",
        orders: [{
            id: "GVIP-O000001",
            planName: "30 dias",
            priceCents: 500,
            paymentProvider: "mercado_pago",
            status: "awaiting_payment",
            createdAt: Date.now(),
            qrCode: "pix-automatic-code",
            ticketUrl: "https://pagamento.example/pedido"
        }]
    });
    const admin = globalVipDashboard.renderAdmin({
        plans: [],
        orders: [{
            id: "GVIP-O000001",
            planName: "30 dias",
            priceCents: 500,
            permanent: false,
            durationMs: globalVip.DAY_MS,
            paymentProvider: "manual",
            status: "pending",
            centralId: "central-user",
            createdAt: Date.now()
        }],
        payment: { pixKey: "", instructions: "" },
        vipUsers: [],
        mercadoPago: { automaticEnabled: false }
    }, "whatsapp");

    assert.match(store, /&lt;VIP&gt;/);
    assert.match(store, /Assinar|Solicitar assinatura/);
    assert.match(store, /data:image\/svg\+xml/);
    assert.match(store, /Abrir link de pagamento/);
    assert.doesNotMatch(store, /Pix copia e cola/);
    assert.match(admin, /Concessão e edição manual/);
    assert.match(admin, /\/api\/account\/su\/global-vip/);
    assert.match(admin, /Instruções do pagamento manual/);
    assert.match(admin, /data-send-pix="GVIP-O000001"/);
    for (const html of [store, admin]) {
        for (const [, script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
            assert.doesNotThrow(() => new Function(script));
        }
    }
});
