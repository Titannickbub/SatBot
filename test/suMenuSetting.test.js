const assert = require("node:assert/strict");
const Module = require("node:module");
const test = require("node:test");

test("SU can toggle incompatible menu commands using short and long subcommands", async () => {
    const commandPath = require.resolve("../commands/system/configuracoes/su");
    const mockedModules = [
        [require.resolve("../functions/profiles"), {
            resolvePlatformProfile: async () => null
        }],
        [require.resolve("../commands/system/configuracoes/su-token"), {
            execute: async () => null
        }],
        [require.resolve("../functions/maintenanceHelper"), {
            updateOrphanedChats: async () => ({})
        }]
    ];
    const originalCache = new Map(
        [...mockedModules.map(([filename]) => filename), commandPath]
            .map(filename => [filename, require.cache[filename]])
    );

    for (const [filename, exports] of mockedModules) {
        const mock = new Module(filename, module);
        mock.filename = filename;
        mock.loaded = true;
        mock.exports = exports;
        require.cache[filename] = mock;
    }

    delete require.cache[commandPath];
    try {
        const command = require(commandPath);
        let enabled = false;
        const config = {
            getConfig: () => ({ showIncompatibleMenuCommands: enabled }),
            setShowIncompatibleMenuCommands: value => {
                enabled = value;
            }
        };
        const run = async args => {
            let reply = "";
            await command.execute({
                args,
                prefix: "!",
                functions: {
                    owners: { isOwner: () => true },
                    config
                },
                reply: async payload => {
                    reply = payload.text;
                }
            });
            return reply;
        };

        assert.match(await run(["mi", "on"]), /agora mostra comandos de todas as plataformas/);
        assert.equal(enabled, true);
        assert.match(await run(["mostrar_incompativeis", "off"]), /agora oculta comandos incompatíveis/);
        assert.equal(enabled, false);
        assert.match(await run(["inc", "status"]), /Desativado/);
    } finally {
        for (const [filename, original] of originalCache) {
            if (original) require.cache[filename] = original;
            else delete require.cache[filename];
        }
    }
});
