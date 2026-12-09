const assert = require("node:assert/strict");
const test = require("node:test");
const command = require("../commands/contas/conectar/unir_contas");

test("account merging is rejected outside private chats before accessing the store", async () => {
    let storeCalls = 0;
    let reply = "";
    await command.execute({
        isPrivate: false,
        chatType: "group",
        args: ["codigo"],
        functions: {
            centralAccounts: {
                findByPlatform: () => {
                    storeCalls++;
                    return { id: "central-1" };
                }
            }
        },
        reply: async payload => {
            reply = payload.text;
        }
    });

    assert.match(reply, /somente no privado/);
    assert.equal(storeCalls, 0);
});

test("account merging accepts accented action names in private chats", async () => {
    const calls = [];
    const replies = [];
    const store = {
        findByPlatform: (platform, userId) => {
            calls.push(["find", platform, userId]);
            return { id: "central-1" };
        },
        generateMergeCode: async centralId => {
            calls.push(["generate", centralId]);
            return { code: "AB12CD34", expiresAt: "2026-12-10T00:00:00.000Z" };
        },
        useMergeCode: async (code, centralId, options) => {
            calls.push(["merge", code, centralId, options]);
            return { id: centralId };
        }
    };
    const message = {
        isPrivate: true,
        chatType: "private",
        platform: "discord",
        userId: "user-1",
        prefix: "!",
        functions: { centralAccounts: store },
        reply: async payload => {
            replies.push(payload.text);
        }
    };

    await command.execute({ ...message, args: ["CÓDIGO"] });
    await command.execute({ ...message, args: ["login", "AB12CD34"] });

    assert.ok(replies[0].includes("AB12CD34"));
    assert.match(replies[1], /Contas unidas com sucesso/);
    assert.deepEqual(calls, [
        ["find", "discord", "user-1"],
        ["generate", "central-1"],
        ["find", "discord", "user-1"],
        ["merge", "AB12CD34", "central-1", { keepCodeOwner: true }]
    ]);
});
