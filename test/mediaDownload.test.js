const assert = require("node:assert/strict");
const test = require("node:test");
const { validateMediaBuffer } = require("../functions/api");

test("incomplete media downloads are rejected before reaching FFmpeg", () => {
    assert.throws(
        () => validateMediaBuffer(Buffer.from("partial"), { fileLength: 10 }),
        /baixada incompleta \(7\/10 bytes\)/
    );
});

test("media downloads are trimmed to the declared file length", () => {
    const buffer = Buffer.from("complete-extra");
    const result = validateMediaBuffer(buffer, { fileLength: 8 });

    assert.deepEqual(result, Buffer.from("complete"));
});

test("media length supports protobuf Long values", () => {
    const result = validateMediaBuffer(Buffer.from("valid"), {
        fileLength: { toNumber: () => 5 }
    });

    assert.deepEqual(result, Buffer.from("valid"));
});
