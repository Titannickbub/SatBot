const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const economy = require("../functions/economy");
const webServer = require("../functions/webServer");
const loja2Command = require("../commands/economia/loja2");
const buyCommand = require("../commands/economia/comprar");

test("local VIP offers appear in the Mercado Local catalog", () => {
    const chatId = `vip-market-${process.pid}-${Date.now()}`;
    const message = {
        platform: "whatsapp",
        chatId,
        chatName: "Mercado VIP",
        userId: "user-1",
        isPrivate: false
    };
    const filePath = path.join(__dirname, "..", "settings", "economy", `whatsapp_${chatId}.json`);

    try {
        const offer = economy.upsertCommunityVipOffer(message, "shop", {
            durationMs: 24 * 60 * 60 * 1000,
            price: 500
        });
        const manualOffer = economy.upsertCommunityVipOffer(message, "manual", {
            durationMs: 2 * 24 * 60 * 60 * 1000,
            priceCents: 1500
        });

        assert.ok(offer);
        assert.ok(manualOffer);

        const market = economy.getCommunityMarket(message);
        assert.ok(market);
        const vipItem = market.items.find(item => item.id === `vip-${offer.id}`);
        assert.ok(vipItem);
        assert.equal(vipItem.category, "VIP local");
        const manualVipItem = market.items.find(item => item.id === `vip-order-${manualOffer.id}`);
        assert.ok(manualVipItem);
        assert.equal(manualVipItem.vipOrderOfferId, manualOffer.id);

        const html = webServer.renderShopCatalog({
            platform: "whatsapp",
            groupId: chatId,
            groupName: "Mercado VIP",
            store: {
                title: "Mercado Local",
                notice: "Produtos locais",
                items: market.items
            },
            balance: 1000,
            account: { balance: 1000 },
            profileBackground: null,
            profileOutline: null
        }, "market");

        assert.match(html, /VIP local/);
        assert.match(html, new RegExp(`data-shop-purchase="vip-${offer.id}"`));
        assert.match(html, new RegExp(`data-shop-purchase="vip-order-${manualOffer.id}"`));
        assert.match(html, /Criar pedido/);
        assert.match(html, /R\$ 15,00/);
    } finally {
        fs.rmSync(filePath, { force: true });
    }
});

test("the Discord Mercado Local lists and buys VIP local offers", async () => {
    const chatId = `vip-store-${process.pid}-${Date.now()}`;
    const filePath = path.join(__dirname, "..", "settings", "economy", `discord_${chatId}.json`);
    const message = {
        platform: "discord",
        chatId,
        chatType: "group",
        userId: "user-1",
        prefix: "!",
        command: "loja2",
        args: [],
        raw: { guild: { id: chatId } },
        isPrivate: false,
        reply: async payload => payload
    };

    try {
        economy.setEnabled(message, true);
        const offer = economy.upsertCommunityVipOffer(message, "shop", {
            durationMs: 24 * 60 * 60 * 1000,
            price: 70000
        });

        test("local VIP manual orders are approved once and grant the saved duration", () => {
            const chatId = `vip-order-${process.pid}-${Date.now()}`;
            const filePath = path.join(__dirname, "..", "settings", "economy", `whatsapp_${chatId}.json`);
            const message = {
                platform: "whatsapp",
                chatId,
                chatName: "VIP order",
                userId: "buyer-1",
                displayName: "Comprador",
                isPrivate: false
            };

            try {
                const offer = economy.upsertCommunityVipOffer(message, "manual", {
                    durationMs: 2 * 24 * 60 * 60 * 1000,
                    priceCents: 1000
                });
                assert.ok(offer);

                const order = economy.createCommunityVipOrder(message, message.userId, offer.id);
                assert.equal(order.status, "pending");
                assert.equal(order.durationMs, 2 * 24 * 60 * 60 * 1000);

                const approved = economy.resolveCommunityVipOrder(message, order.id, "approved");
                assert.equal(approved.status, "approved");
                assert.equal(economy.isCommunityVipActive(message, message.userId), true);
                assert.equal(economy.resolveCommunityVipOrder(message, order.id, "approved"), null);
            } finally {
                fs.rmSync(filePath, { force: true });
            }
        });
        assert.ok(offer);

        const storeResponse = await loja2Command.execute(message);
        assert.match(storeResponse.embed.description, /VIP local · 1 dia/);
        assert.match(storeResponse.embed.description, /VIP local · 1 dia\*\*\nPreço:/);
        assert.match(storeResponse.embed.description, /700\.00/);
        assert.ok(storeResponse.components.some(row =>
            row.components.some(menu => menu.toJSON().options
                ?.some(option => option.value === `vip-${offer.id}`))
        ));

        economy.getAccount(message);
        economy.adjustBalance(message, { userId: message.userId }, 70000, "set");
        message.command = "comprar";
        message.args = ["vip", "local"];
        const purchaseResponse = await buyCommand.execute(message);

        assert.match(purchaseResponse.embed.description, /VIP local adquirido por 1 dia/);
        assert.equal(economy.getAccount(message).account.balance, 0);
        assert.equal(economy.isCommunityVipActive(message, message.userId), true);
    } finally {
        fs.rmSync(filePath, { force: true });
    }
});
