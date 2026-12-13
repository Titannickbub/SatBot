const assert = require("node:assert/strict");
const Module = require("node:module");
const test = require("node:test");

test("VIP command explains global, local, and rental access paths", async () => {
    const commandPath = require.resolve("../commands/contas/exibir/vip");
    let selectedPlanId = "";
    let automaticReply = null;
    const dependencyMocks = new Map([
        [require.resolve("../functions/economy"), {
            getScope: () => ({ type: "grupo" }),
            getCommunityVip: () => ({
                members: {},
                shopOffers: [{ id: 7, durationMs: 86400000, price: 50 }],
                manualOffers: []
            }),
            isCommunityVipActive: () => false,
            getCommunityVipOrders: () => [],
            formatMoney: value => `${value} SatCoins`
        }],
        [require.resolve("../functions/vipHelper"), {
            getVipStatus: () => ({
                active: false,
                permanent: false,
                remainingText: "0 minutos",
                expiresAt: null
            }),
            formatDurationText: () => "1 dia"
        }],
        [require.resolve("../functions/communityVip"), {}],
        [require.resolve("../functions/globalVipService"), {
            getUserData: () => ({
                vipStatus: {
                    active: false,
                    permanent: false,
                    remainingText: "0 minutos"
                },
                plans: [
                    {
                        id: "GVIP-P000001",
                        name: "30 dias",
                        priceCents: 500,
                        durationMs: 2592000000,
                        permanent: false
                    },
                    {
                        id: "GVIP-P000002",
                        name: "90 dias",
                        priceCents: 1200,
                        durationMs: 7776000000,
                        permanent: false
                    }
                ],
                orders: []
            }),
            createOrder: async ({ planId }) => {
                selectedPlanId = planId;
                return {
                    id: "GVIP-O000001",
                    planName: "30 dias",
                    priceCents: 500,
                    paymentProvider: planId === "GVIP-P000002" ? "mercado_pago" : "manual",
                    ...(planId === "GVIP-P000002"
                        ? { qrCode: "pix-automatic-code", ticketUrl: "https://pagamento.example/pedido" }
                        : {})
                };
            },
            reportPayment: () => true,
            retryPayment: async () => ({ id: "GVIP-O000001", qrCode: "pix-code" })
        }],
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
        let replyText = "";
        await command.execute({
            platform: "whatsapp",
            userId: "user-1",
            text: "!vip",
            prefix: "!",
            functions: {
                centralAccounts: {
                    findByPlatform: () => ({ id: "central-1" })
                }
            },
            reply: async ({ text }) => {
                replyText = text;
            }
        });

        assert.match(replyText, /!vip ajuda/);
        assert.doesNotMatch(replyText, /Loja VIP local/);

        await command.execute({
            platform: "whatsapp",
            userId: "user-1",
            text: "!vip ajuda",
            prefix: "!",
            command: "vip",
            functions: {
                centralAccounts: {
                    findByPlatform: () => ({ id: "central-1" })
                }
            },
            reply: async ({ text }) => {
                replyText = text;
            }
        });

        assert.match(replyText, /Mercado Local/);
        assert.match(replyText, /!vip comprar <id>/);
        assert.match(replyText, /!vipg/);
        assert.match(replyText, /!alugar status/);
        assert.doesNotMatch(replyText, /https?:\/\//);
        assert.match(replyText, /não envia avisos automáticos/);
        assert.match(replyText, /não gera multa ou penalidade/);

        await command.execute({
            platform: "whatsapp",
            userId: "user-1",
            text: "!vip global planos",
            prefix: "!",
            command: "vip",
            functions: {
                centralAccounts: {
                    findByPlatform: () => ({ id: "central-1" })
                }
            },
            reply: async ({ text }) => {
                replyText = text;
            }
        });

        assert.match(replyText, /GVIP-P000001/);
        assert.match(replyText, /1\. 30 dias — GVIP-P000001\n  Valor: R\$ 5,00\n  Duração: 1 dia/);
        assert.match(replyText, /!vipg comprar <1\|2\|3\|ID>/);

        await command.execute({
            platform: "whatsapp",
            userId: "user-1",
            text: "!vip global comprar GVIP-P000001",
            prefix: "!",
            command: "vip",
            functions: {
                centralAccounts: {
                    findByPlatform: () => ({ id: "central-1" })
                }
            },
            reply: async ({ text }) => {
                replyText = text;
            }
        });

        assert.match(replyText, /Pedido VIP Global GVIP-O000001 criado/);
        assert.match(replyText, /Aguarde o SU enviar a chave Pix pelo painel/);

        await command.execute({
            platform: "whatsapp",
            userId: "user-1",
            text: "!vipg 1",
            prefix: "!",
            command: "vipg",
            functions: {
                centralAccounts: {
                    findByPlatform: () => ({ id: "central-1" })
                }
            },
            reply: async ({ text }) => {
                replyText = text;
            }
        });
        assert.equal(selectedPlanId, "GVIP-P000001");
        assert.match(replyText, /Pedido VIP Global GVIP-O000001 criado/);

        await command.execute({
            platform: "whatsapp",
            userId: "user-1",
            text: "!vipg 2",
            prefix: "!",
            command: "vipg",
            functions: {
                centralAccounts: {
                    findByPlatform: () => ({ id: "central-1" })
                }
            },
            replyImg: async payload => {
                automaticReply = payload;
            },
            reply: async ({ text }) => {
                replyText = text;
            }
        });
        assert.equal(selectedPlanId, "GVIP-P000002");
        assert.ok(Buffer.isBuffer(automaticReply.image));
        assert.match(automaticReply.caption, /Link de pagamento: https:\/\/pagamento\.example\/pedido/);
        assert.doesNotMatch(automaticReply.caption, /copia e cola/i);
    } finally {
        for (const [filename, cached] of originalCache) {
            if (cached) require.cache[filename] = cached;
            else delete require.cache[filename];
        }
    }
});
