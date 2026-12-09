const assert = require("node:assert/strict");
const Module = require("node:module");
const test = require("node:test");

test("menu hides incompatible commands by default and shows them when enabled", async () => {
    const commandPath = require.resolve("../commands/menu");
    const corePath = require.resolve("../core");
    const configPath = require.resolve("../functions/config");
    const commands = {
        common: {
            name: "comum",
            category: "diversao",
            usage: "{prefix}comum",
            platformSupport: { whatsapp: "full" }
        },
        partial: {
            name: "parcial",
            category: "diversao",
            usage: "{prefix}parcial",
            platformSupport: { whatsapp: "partial" }
        },
        incompatible: {
            name: "discord-only",
            category: "diversao",
            usage: "{prefix}discord-only",
            platformSupport: { whatsapp: "none", discord: "full" }
        },
        hiddenCategory: {
            name: "telegram-only",
            category: "oculta/telegram",
            usage: "{prefix}telegram-only",
            platformSupport: { whatsapp: "none", telegram: "full" }
        }
    };
    let showIncompatibleMenuCommands = false;
    const moduleMocks = new Map([
        [corePath, {
            getCommands: () => commands,
            normalizeCommandName: value => String(value || "").trim().toLowerCase()
        }],
        [configPath, {
            getConfig: () => ({ showIncompatibleMenuCommands })
        }]
    ]);
    const originalCache = new Map(
        [...moduleMocks.keys(), commandPath].map(filename => [filename, require.cache[filename]])
    );

    for (const [filename, exports] of moduleMocks) {
        const mock = new Module(filename, module);
        mock.filename = filename;
        mock.loaded = true;
        mock.exports = exports;
        require.cache[filename] = mock;
    }

    delete require.cache[commandPath];
    try {
        const command = require(commandPath);
        const render = async args => {
            let text = "";
            await command.execute({
                platform: "whatsapp",
                prefix: "!",
                args,
                reply: async payload => {
                    text = payload.text;
                }
            });
            return text;
        };

        const defaultCategory = await render(["diversao"]);
        assert.ok(defaultCategory.includes("!comum"));
        assert.ok(defaultCategory.includes("🟡 !parcial"));
        assert.ok(!defaultCategory.includes("!discord-only"));

        const defaultMenu = await render([]);
        assert.ok(!defaultMenu.includes("!menu oculta"));

        showIncompatibleMenuCommands = true;
        const expandedCategory = await render(["diversao"]);
        assert.ok(expandedCategory.includes("🔴 !discord-only"));

        const expandedMenu = await render([]);
        assert.ok(expandedMenu.includes("!menu oculta"));
    } finally {
        for (const [filename, original] of originalCache) {
            if (original) require.cache[filename] = original;
            else delete require.cache[filename];
        }
    }
});
