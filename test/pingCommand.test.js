const assert = require("node:assert/strict");
const test = require("node:test");
const pingCommand = require("../commands/system/ping");

test("ping reports latency, uptime, CPU, RAM, and storage usage", async () => {
    const replies = [];

    await pingCommand.execute({
        messagePing: 12,
        apiPing: 34,
        uptime: 123000,
        reply: async payload => replies.push(payload.text)
    });

    assert.equal(replies.length, 1);
    assert.match(replies[0], /📨 Latência:\n12 ms/);
    assert.match(replies[0], /📡 API:\n34 ms/);
    assert.match(replies[0], /⏱️ Uptime:\n2m 3s/);
    assert.match(replies[0], /• CPU do bot: .+% da capacidade total \(\d+ núcleos lógicos\)/);
    assert.match(replies[0], /• RAM do bot: .+ RSS \/ .+ heap/);
    assert.match(replies[0], /• RAM do sistema: .+ \(.+%\)/);
    assert.match(replies[0], /• Armazenamento do volume do bot: .+/);
});
