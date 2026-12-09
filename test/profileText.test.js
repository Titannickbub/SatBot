const assert = require("node:assert/strict");
const Module = require("node:module");
const test = require("node:test");

test("text profile includes every visible profile section and its values", async () => {
    const commandPath = require.resolve("../commands/contas/exibir/perfil_text");
    const dependencyMocks = new Map([
        [require.resolve("../functions/profiles"), {
            resolvePlatformProfile: async () => ({ name: "Ana", avatarUrl: null })
        }],
        [require.resolve("../functions/api"), {
            fetchBuffer: async () => Buffer.alloc(0)
        }],
        [require.resolve("../functions/economy"), {
            getScope: () => ({ type: "grupo" }),
            getAccount: () => ({ account: { balance: 1200, vaultBalance: 3400 } }),
            formatMoney: value => `R$ ${value}`,
            getTotalBalance: account => account.balance + account.vaultBalance,
            getBalancePosition: () => 3,
            getCommunityVip: () => ({
                members: { "user-1": { permanent: true } }
            }),
            isCommunityVipActive: () => true,
            getProfileCosmetics: () => ({
                background: "blue",
                outline: "green",
                circle: "gold",
                effect: "snow"
            })
        }],
        [require.resolve("../functions/xp"), {
            load: () => ({ enabled: true, users: { "user-1": { xp: 240 } } }),
            levelForXp: () => ({ level: 8 }),
            position: () => 2
        }],
        [require.resolve("../functions/activity"), {
            ranking: () => ({
                enabled: true,
                users: [
                    { userId: "other", total: 40 },
                    { userId: "user-1", total: 25, messages: 10, commands: 5, stickers: 6, files: 4 }
                ]
            })
        }],
        [require.resolve("../functions/marriageService"), {
            getMarriages: () => [{
                partnerName: "Bia",
                marriedAt: "2026-01-01T00:00:00.000Z"
            }],
            formatDuration: () => "2 dias"
        }],
        [require.resolve("../functions/profileCosmetics"), {
            getProfileBackground: () => ({ label: "Azul" }),
            getProfileOutline: () => ({ label: "Verde" }),
            getProfileCircle: () => ({ label: "Dourado" }),
            getProfileEffect: () => ({ label: "Neve" })
        }]
    ]);
    const originalCache = new Map(
        [...dependencyMocks.keys(), commandPath].map(filename => [filename, require.cache[filename]])
    );

    for (const [filename, exports] of dependencyMocks) {
        const mock = new Module(filename, module);
        mock.filename = filename;
        mock.loaded = true;
        mock.exports = exports;
        require.cache[filename] = mock;
    }

    delete require.cache[commandPath];
    try {
        const command = require(commandPath);
        let caption = "";
        const message = {
            platform: "whatsapp",
            userId: "user-1",
            username: "ana",
            displayName: "Ana",
            chatId: "group-1",
            chatName: "Grupo teste",
            prefix: "!",
            functions: {
                centralAccounts: {
                    findByPlatform: () => ({
                        id: "central-1",
                        platformAccounts: []
                    })
                }
            },
            replyImg: async payload => {
                caption = payload.caption;
                return true;
            },
            reply: async payload => {
                caption = payload.text;
                return true;
            }
        };

        await command.execute(message);

        for (const value of [
            "👤 IDENTIFICAÇÃO",
            "Nome: Ana",
            "ID: user-1",
            "Grupo: Grupo teste",
            "💰 ECONOMIA",
            "R$ 1200",
            "R$ 3400",
            "Rank de economia: #3",
            "⭐ PROGRESSO",
            "XP: 240",
            "Nível: 8",
            "Rank XP: #2",
            "📊 ATIVIDADE",
            "Atividade: 25",
            "Rank atividade: #2",
            "💍 CASAMENTOS",
            "Casamentos: 1",
            "Bia — há 2 dias",
            "👑 VIP LOCAL",
            "Status: Permanente",
            "🎨 COSMÉTICOS",
            "Fundo: Azul",
            "Contorno: Verde",
            "Círculo: Dourado",
            "Efeito: Neve"
        ]) {
            assert.ok(caption.includes(value), `text profile is missing ${value}`);
        }
        assert.ok(!caption.includes("Plataforma:"));
        assert.ok(!caption.includes("Patrimônio total:"));
        assert.ok(!caption.includes("Mensagens:"));
    } finally {
        for (const [filename, original] of originalCache) {
            if (original) require.cache[filename] = original;
            else delete require.cache[filename];
        }
    }
});
