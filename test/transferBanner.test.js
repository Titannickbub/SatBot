const assert = require("node:assert/strict");
const test = require("node:test");
const sharp = require("sharp");
const { renderTransferBanner } = require("../functions/transferBanner");

test("transfer receipt banner renders a branded PNG", async () => {
    const banner = await renderTransferBanner({
        senderName: "Conta de origem",
        senderId: "sender-123",
        recipientName: "Conta de destino",
        recipientId: "recipient-456",
        amount: "125.50💷",
        reference: "SAT-ABC123",
        transferredAt: new Date("2026-12-11T12:00:00.000Z"),
        platform: "whatsapp",
        groupId: "group@g.us"
    });
    const metadata = await sharp(banner).metadata();

    assert.equal(metadata.format, "png");
    assert.equal(metadata.width, 1200);
    assert.equal(metadata.height, 1500);
});
