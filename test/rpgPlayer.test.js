const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const rpgPlayer = require("../functions/rpgPlayer");
const { createRpgGroupStore } = require("../functions/rpgGroupStore");

test("a central account can claim one common initial character with only level-one moves", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-rpg-player-"));
    try {
        const groupStore = createRpgGroupStore({
            filePath: path.join(directory, "grupos.json")
        });
        await groupStore.init();
        const centralId = "rpg-player";
        const profiles = groupStore.forScope("discord:guild-rpg");
        const catalog = {
            fraquezas: [{ id: 0, nome: "Fogo" }],
            efeitos: [],
            golpes: [
                {
                    id: 0, nome: "Ataque inicial", frases: ["{personagem} atinge {alvo}"],
                    dano: 10, custo: { mana: 0, stamina: 0, hp: 0 },
                    tipoFraquezaId: 0, nivelDesbloqueio: 1, efeitos: []
                },
                {
                    id: 1, nome: "Ataque avançado", frases: ["{personagem} atinge {alvo}"],
                    dano: 20, custo: { mana: 0, stamina: 0, hp: 0 },
                    tipoFraquezaId: 0, nivelDesbloqueio: 2, efeitos: []
                },
                {
                    id: 2, nome: "Ataque final", frases: ["{personagem} atinge {alvo}"],
                    dano: 30, custo: { mana: 0, stamina: 0, hp: 0 },
                    tipoFraquezaId: 0, nivelDesbloqueio: 4, efeitos: []
                }
            ],
            personagens: [
                {
                    id: 0, nome: "Personagem comum", sexo: "feminino", raridade: "comum",
                    media: [{ type: "photo", file: "0.png" }],
                    hp: 100, mana: 50, stamina: 50, agilidade: 10, fraquezas: [0],
                    golpesPermanentes: [0, 1, 2], podeClonarGolpes: false,
                    limiteGolpesAprendidos: 2
                },
                {
                    id: 1, nome: "Personagem raro", sexo: "masculino", raridade: "raro",
                    media: [{ type: "photo", file: "1.png" }],
                    hp: 100, mana: 50, stamina: 50, agilidade: 10, fraquezas: [0],
                    golpesPermanentes: [0], podeClonarGolpes: false,
                    limiteGolpesAprendidos: 1
                }
            ]
        };
        const startingCharacters = rpgPlayer.getStartingCharacters(catalog);
        assert.ok(startingCharacters.length > 0);
        await assert.rejects(
            rpgPlayer.chooseInitialCharacter(profiles, centralId, catalog, 1),
            /raridade comum/
        );

        const { character, profile } = await rpgPlayer.chooseInitialCharacter(
            profiles,
            centralId,
            catalog,
            0
        );
        assert.equal(profile.initialCharacterId, character.id);
        assert.deepEqual(profile.characters[0], {
            characterId: character.id,
            level: 1,
            learnedMoveIds: [0],
            forgottenMoveIds: [],
            pendingMoveNoticeIds: []
        });

        test("owned character stats gain five percent of base per level and leave zero attributes at zero", () => {
            const character = {
                id: 8,
                hp: 101,
                mana: 0,
                stamina: 51,
                agilidade: 11
            };
            const levelTwo = rpgPlayer.getCharacterStats(character, {
                characterId: 8,
                level: 2
            });
            const levelSix = rpgPlayer.getCharacterStats(character, {
                characterId: 8,
                level: 6
            });

            assert.deepEqual(levelTwo, {
                hp: 106,
                mana: 0,
                stamina: 53,
                agilidade: 11
            });
            assert.deepEqual(levelSix, {
                hp: 126,
                mana: 0,
                stamina: 63,
                agilidade: 13
            });
            assert.deepEqual(character, {
                id: 8,
                hp: 101,
                mana: 0,
                stamina: 51,
                agilidade: 11
            });
            assert.deepEqual(rpgPlayer.getCharacterStats(character), {
                hp: 101,
                mana: 0,
                stamina: 51,
                agilidade: 11
            });
        });
        assert.equal(JSON.parse(await fs.readFile(groupStore.filePath, "utf8"))
            .groups["discord:guild-rpg"].users[centralId].initialCharacterId, character.id);

        const ascensionProfile = await profiles.updateRpgProfile(centralId, current => {
            current.ascensao = 2;
            return current;
        });
        assert.equal(ascensionProfile.xp, undefined);

        const firstAscension = await rpgPlayer.ascendCharacter(profiles, centralId, 0, catalog);
        assert.equal(firstAscension.character.level, 2);
        assert.deepEqual(firstAscension.character.learnedMoveIds, [0, 1]);
        assert.deepEqual(firstAscension.learnedMoves.map(move => move.id), [1]);
        assert.equal(firstAscension.profile.ascensao, 1);
        const secondAscension = await rpgPlayer.ascendCharacter(profiles, centralId, 0, catalog);
        assert.equal(secondAscension.character.level, 3);
        assert.deepEqual(secondAscension.character.learnedMoveIds, [0, 1]);
        assert.deepEqual(secondAscension.learnedMoves, []);
        assert.equal(secondAscension.profile.ascensao, 0);
        await assert.rejects(
            rpgPlayer.ascendCharacter(profiles, centralId, 0, catalog),
            /pontos de Ascensão/
        );

        await assert.rejects(
            rpgPlayer.chooseInitialCharacter(profiles, centralId, catalog, 0),
            /já escolheu/
        );
        assert.equal(profiles.getRpgProfile(centralId).characters.length, 1);
    } finally {
        await fs.rm(directory, { recursive: true, force: true });
    }
});

test("full move slots notify once and forgotten permanent moves stay optional until relearned", () => {
    const character = {
        id: 8,
        podeClonarGolpes: false,
        golpesPermanentes: [0, 1],
        limiteGolpesAprendidos: 1
    };
    const catalog = {
        golpes: [
            { id: 0, nome: "Golpe atual", nivelDesbloqueio: 1 },
            { id: 1, nome: "Golpe novo", nivelDesbloqueio: 2 }
        ]
    };
    const save = {
        characterId: 8,
        level: 2,
        learnedMoveIds: [0],
        forgottenMoveIds: [],
        pendingMoveNoticeIds: []
    };

    const firstCheck = rpgPlayer.processAvailableMoves(save, character, catalog);
    assert.deepEqual(firstCheck.learnedMoves, []);
    assert.deepEqual(firstCheck.pendingMoves.map(move => move.id), [1]);
    assert.deepEqual(firstCheck.newlyPendingMoves.map(move => move.id), [1]);
    const secondCheck = rpgPlayer.processAvailableMoves(save, character, catalog);
    assert.deepEqual(secondCheck.newlyPendingMoves, []);

    const replacement = rpgPlayer.learnMove(save, character, catalog, 1, 0);
    assert.equal(replacement.move.id, 1);
    assert.equal(replacement.forgottenMove.id, 0);
    assert.deepEqual(save.learnedMoveIds, [1]);
    assert.deepEqual(save.forgottenMoveIds, [0]);
    assert.deepEqual(rpgPlayer.processAvailableMoves(save, character, catalog).learnedMoves, []);

    rpgPlayer.learnMove(save, character, catalog, 0, 1);
    assert.deepEqual(save.learnedMoveIds, [0]);
    assert.deepEqual(save.forgottenMoveIds, [1]);
});
