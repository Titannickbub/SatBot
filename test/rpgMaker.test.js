const assert = require("node:assert/strict");
const test = require("node:test");
const rpgMaker = require("../functions/rpgMaker");

test("global RPG definitions receive sequential IDs and reject duplicate names", () => {
    const catalog = rpgMaker.emptyCatalog();

    assert.deepEqual(rpgMaker.createAttribute(catalog, "Fogo"), { id: 0, nome: "Fogo" });
    assert.deepEqual(rpgMaker.createAttribute(catalog, "Água"), { id: 1, nome: "Água" });
    assert.throws(() => rpgMaker.createAttribute(catalog, "fogo"), /Já existe/);
});

test("effects store an affinity type and passive round damage", () => {
    const catalog = rpgMaker.emptyCatalog();
    rpgMaker.createAttribute(catalog, "Gelo");

    const effect = rpgMaker.createEffect(catalog, "Congelado", {
        afinidadeId: 0,
        danoPassivoPorRodada: 4
    });
    assert.deepEqual(effect, {
        id: 0,
        nome: "Congelado",
        afinidadeId: 0,
        danoPassivoPorRodada: 4
    });
    assert.throws(() => rpgMaker.createEffect(catalog, "Inválido", {
        afinidadeId: 3,
        danoPassivoPorRodada: 4
    }), /afinidade inexistente/);
    assert.throws(() => rpgMaker.createEffect(catalog, "Inválido", {
        afinidadeId: 0,
        danoPassivoPorRodada: 1.5
    }), /inteiro não negativo/);
});

test("move creation validates its global references and required costs", () => {
    const catalog = rpgMaker.emptyCatalog();
    rpgMaker.createAttribute(catalog, "Fogo");
    rpgMaker.createEffect(catalog, "Congelado");

    const move = rpgMaker.createMove(catalog, {
        nome: "Chama",
        dano: 10,
        custo: { mana: 2, stamina: 1, hp: 0 },
        tipoFraquezaId: 0,
        tipoAcao: "cura",
        nivelDesbloqueio: 1,
        frases: ["{personagem} atinge {alvo}"],
        efeitos: [0]
    });

    test("combined moves reference a secondary character and validate its resource costs", () => {
        const catalog = rpgMaker.emptyCatalog();
        rpgMaker.createAttribute(catalog, "Fogo");
        const cloneMove = rpgMaker.ensureCloneMove(catalog);
        catalog.personagens.push({
            id: 0,
            nome: "Secundário",
            base: "Original",
            sexo: "masculino",
            raridade: "comum",
            media: [{ type: "photo", file: "0.png" }],
            hp: 10,
            mana: 10,
            stamina: 10,
            agilidade: 1,
            fraquezas: [0],
            podeClonarGolpes: true,
            golpeClonagemId: cloneMove.id,
            respawnLevel: null,
            limiteGolpesAprendidos: null
        });

        const move = rpgMaker.createMove(catalog, {
            nome: "Golpe combinado",
            dano: 10,
            custo: { mana: 2, stamina: 1, hp: 0 },
            custoSecundario: { mana: 3, stamina: 2, hp: 1 },
            personagemSecundarioId: 0,
            tipoFraquezaId: 0,
            nivelDesbloqueio: 2,
            frases: ["{personagem} atinge {alvo}"],
            efeitos: []
        });

        assert.equal(move.personagemSecundarioId, 0);
        assert.deepEqual(move.custoSecundario, { mana: 3, stamina: 2, hp: 1 });
        assert.throws(() => rpgMaker.createMove(catalog, {
            nome: "Combinação inválida",
            dano: 1,
            custo: { mana: 0, stamina: 0, hp: 0 },
            custoSecundario: { mana: 0, stamina: 0, hp: 0 },
            personagemSecundarioId: 99,
            tipoFraquezaId: null,
            nivelDesbloqueio: 1,
            frases: ["Ataque"],
            efeitos: []
        }), /personagem secundário inexistente/);
    });

    assert.equal(move.id, 0);
    assert.equal(move.tipoAcao, "cura");
    assert.throws(() => rpgMaker.createMove(catalog, {
        nome: "Inválido",
        dano: 1,
        custo: { mana: 0, stamina: 0, hp: 0 },
        tipoFraquezaId: 4,
        nivelDesbloqueio: 1,
        frases: ["Ataque"],
        efeitos: []
    }), /fraqueza inexistente/);
});

test("editing definitions preserves IDs and rejects invalid references without changing the saved move", () => {
    const catalog = rpgMaker.emptyCatalog();
    rpgMaker.createAttribute(catalog, "Fogo");
    rpgMaker.createEffect(catalog, "Queimado");
    const move = rpgMaker.createMove(catalog, {
        nome: "Chama",
        dano: 10,
        custo: { mana: 2, stamina: 1, hp: 0 },
        tipoFraquezaId: 0,
        nivelDesbloqueio: 1,
        frases: ["{personagem} atinge {alvo}"],
        efeitos: [0]
    });

    rpgMaker.updateAttribute(catalog, 0, "Fogo azul");
    rpgMaker.updateEffect(catalog, 0, "Queimadura");
    const updated = rpgMaker.updateMove(catalog, move.id, {
        nome: "Chama intensa",
        dano: 20,
        custo: { mana: 3, stamina: 1, hp: 0 },
        tipoFraquezaId: 0,
        nivelDesbloqueio: 2,
        frases: ["{personagem} atingiu {alvo}"],
        efeitos: [0]
    });

    assert.equal(updated.id, 0);
    assert.equal(updated.dano, 20);
    assert.equal(catalog.fraquezas[0].id, 0);
    assert.equal(catalog.efeitos[0].id, 0);
    assert.throws(() => rpgMaker.updateMove(catalog, 0, {
        nome: "Inválido",
        dano: 1,
        custo: { mana: 0, stamina: 0, hp: 0 },
        tipoFraquezaId: 99,
        nivelDesbloqueio: 1,
        frases: ["Ataque"],
        efeitos: []
    }), /fraqueza inexistente/);
    assert.equal(catalog.golpes[0].dano, 20);
});

test("characters require a valid weakness and clonable characters require Clone Travado", () => {
    const catalog = rpgMaker.emptyCatalog();
    rpgMaker.createAttribute(catalog, "Fogo");
    const presenceEffect = rpgMaker.createEffect(catalog, "Miasma", {
        afinidadeId: null,
        danoPassivoPorRodada: 3
    });
    const cloneMove = rpgMaker.ensureCloneMove(catalog);
    const character = {
        id: 0,
        nome: "Exemplo",
        base: "Original",
        sexo: "masculino",
        raridade: "comum",
        media: [{ type: "photo", file: "0.png" }],
        hp: 10,
        mana: 0,
        stamina: 0,
        agilidade: 1,
        fraquezas: [],
        podeClonarGolpes: true,
        golpeClonagemId: cloneMove.id,
        respawnLevel: null,
        limiteGolpesAprendidos: null
    };
    catalog.personagens.push(character);

    assert.throws(() => rpgMaker.validateCatalog(catalog), /fraquezas inválidas/);
    character.fraquezas = [0];
    character.efeitosPresenca = [presenceEffect.id];
    character.respawnName = "Retorno";
    assert.doesNotThrow(() => rpgMaker.validateCatalog(catalog));
    character.efeitosPresenca = [99];
    assert.throws(() => rpgMaker.validateCatalog(catalog), /efeitos de presença inválidos/);
    character.efeitosPresenca = [presenceEffect.id];
    character.respawnName = " ".repeat(1);
    assert.throws(() => rpgMaker.validateCatalog(catalog), /Nome do respawn/);
    character.respawnName = "Respawn";

    character.base = "";
    assert.throws(() => rpgMaker.validateCatalog(catalog), /Base do personagem/);
    character.base = "Original";
    assert.doesNotThrow(() => rpgMaker.validateCatalog(catalog));

    character.sexo = "invalid";
    assert.throws(() => rpgMaker.validateCatalog(catalog), /sexo válido/);
    character.sexo = "masculino";
    assert.doesNotThrow(() => rpgMaker.validateCatalog(catalog));

    character.respawnLevel = 0;
    assert.throws(() => rpgMaker.validateCatalog(catalog), /nível de respawn/);
    character.respawnLevel = 2;
    assert.doesNotThrow(() => rpgMaker.validateCatalog(catalog));
    character.respawnLevel = null;
    assert.doesNotThrow(() => rpgMaker.validateCatalog(catalog));

    character.golpeClonagemId = 99;
    assert.throws(() => rpgMaker.validateCatalog(catalog), /golpe de clonagem/);
});

test("image validation accepts supported signatures and enforces the size limit", () => {
    const pngHeader = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

    assert.equal(rpgMaker.detectImageFormat(pngHeader).ext, "png");
    assert.throws(() => rpgMaker.detectImageFormat(Buffer.from("not an image")), /Formato de imagem inválido/);
    assert.throws(() => rpgMaker.detectImageFormat(Buffer.alloc(rpgMaker.MAX_IMAGE_BYTES + 1)), /até 8 MB/);
});
