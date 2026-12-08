const assert = require("node:assert/strict");
const test = require("node:test");
const { buildFfmpegArgs } = require("../functions/mediaEditor");

test("video audio filters explicitly map the audio stream", () => {
    const args = buildFfmpegArgs("input.mp4", "output.mp4", "video", {
        audioFilter: "areverse"
    });

    const audioMapIndex = args.indexOf("0:a:0?");
    const audioFilterIndex = args.indexOf("-af");
    assert.ok(audioMapIndex > args.indexOf("0:v:0?"));
    assert.equal(args[audioMapIndex - 1], "-map");
    assert.equal(args[audioFilterIndex + 1], "areverse");
});
