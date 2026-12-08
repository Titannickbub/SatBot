const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const core = require("../core");
const command = require("../commands/info");

test("info rpg returns the full tutorial in the format suited to each platform", async () => {
    const commandDirectory = path.join(__dirname, "..", "commands", "economia", "rpg");
    const rpgCommands = fs.readdirSync(commandDirectory)
        .filter(file => file.endsWith(".js"))
        .map(file => require(path.join(commandDirectory, file)));
    const previousGetCommands = core.getCommands;
    core.getCommands = () => Object.fromEntries(rpgCommands.map(entry => [entry.name, {
        ...entry,
        file: `economia/rpg/${entry.name}.js`
    }]));

    try {
        for (const platform of ["whatsapp", "telegram", "discord"]) {
            let payload;
            await command.execute({
                platform,
                prefix: "!",
                args: ["rpg"],
                reply: async value => {
                    payload = value;
                    return value;
                }
            });

            const text = platform === "discord" ? payload.embed.description : payload.text;
            assert.match(text, /TUTORIAL COMPLETO DO RPG/);
            assert.match(text, /personagens adicionais/i);
            assert.match(text, /!desafiar/);
            assert.match(text, /ascensao/);
            if (platform === "discord") {
                assert.ok(payload.embed.description.length <= 4096, payload.embed.description.length);
            } else if (platform === "telegram") {
                assert.equal(payload.parse_mode, "HTML");
                assert.match(payload.text, /&lt;número ou nome&gt;/);
            } else {
                assert.match(payload.text, /^\*ℹ️ rpg\*/);
            }
        }

        assert.equal(typeof rpgCommands.find(entry => entry.name === "rpg").info, "function");
    } finally {
        core.getCommands = previousGetCommands;
    }
});
