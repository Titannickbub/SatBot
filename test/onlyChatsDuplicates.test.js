const assert = require("node:assert/strict");
const test = require("node:test");
const { dedupeOnlyChatsItems } = require("../functions/config");

test("OnlyChats removes duplicate group IDs while preserving the first entry", () => {
    const first = { id: " 12345 ", name: "Grupo principal" };
    const items = [
        first,
        { id: "12345", name: "Grupo repetido" },
        "12345"
    ];

    assert.deepEqual(dedupeOnlyChatsItems(items, "chats"), [first]);
});

test("OnlyChats recognizes duplicate command entries regardless of case or prefix", () => {
    const items = [{ id: "ping", name: "Ping" }, "!PING", "Ping"];

    assert.deepEqual(dedupeOnlyChatsItems(items, "commands"), [items[0]]);
});
