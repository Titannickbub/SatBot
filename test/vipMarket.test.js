const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const economy = require("../functions/economy");
const webServer = require("../functions/webServer");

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
        assert.ok(offer);

        const items = economy.getCommunityVipMarketItems(message);
        assert.equal(items.length, 1);
        assert.equal(items[0].id, `vip-${offer.id}`);
        assert.equal(items[0].category, "VIP local");

        const html = webServer.renderShopCatalog({
            platform: "whatsapp",
            groupId: chatId,
            groupName: "Mercado VIP",
            store: {
                title: "Mercado Local",
                notice: "Produtos locais",
                items
            },
            balance: 1000,
            account: { balance: 1000 },
            profileBackground: null,
            profileOutline: null
        }, "market");

        assert.match(html, /VIP local/);
        assert.match(html, new RegExp(`data-shop-purchase="vip-${offer.id}"`));
    } finally {
        fs.rmSync(filePath, { force: true });
    }
});
