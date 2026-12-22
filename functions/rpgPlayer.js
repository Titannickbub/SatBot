const itemRarity = require("./itemRarity");

function getStartingCharacters(catalog) {
    return catalog.personagens.filter(character => character.raridade === itemRarity.COMMON);
}

function prepareMoveState(characterSave) {
    if (!Array.isArray(characterSave.learnedMoveIds)) {
        throw new Error("A lista de golpes aprendidos do personagem é inválida.");
    }
    for (const field of ["forgottenMoveIds", "pendingMoveNoticeIds"]) {
        if (!Object.prototype.hasOwnProperty.call(characterSave, field)) {
            characterSave[field] = [];
        }
        if (!Array.isArray(characterSave[field]) ||
            characterSave[field].some(id => !Number.isSafeInteger(id) || id < 0)) {
            throw new Error(`A lista ${field} do personagem é inválida.`);
        }
        characterSave[field] = [...new Set(characterSave[field])];
    }
    characterSave.learnedMoveIds = [...new Set(characterSave.learnedMoveIds)];
}

function processAvailableMoves(characterSave, character, catalog, { notifyPending = true } = {}) {
    prepareMoveState(characterSave);
    const knownMoveIds = new Set(characterSave.learnedMoveIds);
    const forgottenMoveIds = new Set(characterSave.forgottenMoveIds);
    const moveIds = character.podeClonarGolpes
        ? [character.golpeClonagemId]
        : character.golpesPermanentes;
    const learnedMoves = [];
    const pendingMoves = [];

    for (const moveId of moveIds) {
        if (knownMoveIds.has(moveId) || forgottenMoveIds.has(moveId)) continue;
        const move = catalog.golpes.find(entry => entry.id === moveId);
        if (!move || move.nivelDesbloqueio > characterSave.level) continue;
        if (!character.podeClonarGolpes &&
            character.limiteGolpesAprendidos !== null &&
            Number.isInteger(character.limiteGolpesAprendidos) &&
            knownMoveIds.size >= character.limiteGolpesAprendidos) {
            pendingMoves.push(move);
            continue;
        }
        knownMoveIds.add(moveId);
        characterSave.learnedMoveIds.push(moveId);
        learnedMoves.push(move);
        if (character.podeClonarGolpes) break;
    }

    const notifiedIds = new Set(characterSave.pendingMoveNoticeIds);
    const newlyPendingMoves = notifyPending
        ? pendingMoves.filter(move => !notifiedIds.has(move.id))
        : [];
    if (notifyPending) {
        for (const move of newlyPendingMoves) notifiedIds.add(move.id);
        characterSave.pendingMoveNoticeIds = [...notifiedIds];
    }

    return { learnedMoves, pendingMoves, newlyPendingMoves };
}

function getLearnableMoves(characterSave, character, catalog) {
    prepareMoveState(characterSave);
    if (character.podeClonarGolpes) return [];
    const knownMoveIds = new Set(characterSave.learnedMoveIds);
    return character.golpesPermanentes
        .filter(moveId => !knownMoveIds.has(moveId))
        .map(moveId => catalog.golpes.find(move => move.id === moveId))
        .filter(move => move && move.nivelDesbloqueio <= characterSave.level);
}

function learnMove(characterSave, character, catalog, learnMoveId, forgetMoveId = null) {
    prepareMoveState(characterSave);
    const moveId = Number(learnMoveId);
    const forgetId = forgetMoveId === null ? null : Number(forgetMoveId);
    if (!Number.isSafeInteger(moveId) || moveId < 0 ||
        (forgetId !== null && (!Number.isSafeInteger(forgetId) || forgetId < 0))) {
        throw new Error("Informe IDs válidos para os golpes.");
    }
    if (character.podeClonarGolpes || !character.golpesPermanentes.includes(moveId)) {
        throw new Error("Esse personagem não pode aprender esse golpe pela progressão permanente.");
    }
    const move = catalog.golpes.find(entry => entry.id === moveId);
    if (!move || move.nivelDesbloqueio > characterSave.level) {
        throw new Error("Esse golpe ainda não está desbloqueado para o personagem.");
    }
    if (characterSave.learnedMoveIds.includes(moveId)) {
        throw new Error("O personagem já conhece esse golpe.");
    }

    const currentLimit = character.limiteGolpesAprendidos;
    const hasLimit = currentLimit !== null && Number.isInteger(currentLimit);
    const currentCount = characterSave.learnedMoveIds.length;
    if (hasLimit && currentCount >= currentLimit && forgetId === null) {
        throw new Error("O personagem atingiu o limite. Informe qual golpe deseja esquecer para aprender este.");
    }

    let forgottenMove = null;
    if (forgetId !== null) {
        if (forgetId === moveId || !characterSave.learnedMoveIds.includes(forgetId)) {
            throw new Error("Escolha um golpe diferente que o personagem conheça para esquecer.");
        }
        if (character.podeClonarGolpes && forgetId === character.golpeClonagemId) {
            throw new Error("O golpe fixo de clonagem não pode ser esquecido.");
        }
        forgottenMove = catalog.golpes.find(entry => entry.id === forgetId) || null;
        if (!forgottenMove || forgottenMove.podeEsquecer === false || forgottenMove.nome === "Clone Travado") {
            throw new Error("Esse golpe não pode ser esquecido.");
        }
        characterSave.learnedMoveIds = characterSave.learnedMoveIds.filter(id => id !== forgetId);
        if (character.golpesPermanentes.includes(forgetId) && !characterSave.forgottenMoveIds.includes(forgetId)) {
            characterSave.forgottenMoveIds.push(forgetId);
        }
    }

    if (hasLimit && characterSave.learnedMoveIds.length >= currentLimit) {
        throw new Error("Não há espaço para aprender esse golpe. Escolha um golpe para esquecer.");
    }
    characterSave.learnedMoveIds.push(moveId);
    characterSave.forgottenMoveIds = characterSave.forgottenMoveIds.filter(id => id !== moveId);
    characterSave.pendingMoveNoticeIds = characterSave.pendingMoveNoticeIds.filter(id => id !== moveId);
    return { move, forgottenMove };
}

async function chooseInitialCharacter(centralAccounts, centralId, catalog, characterId) {
    const id = Number(characterId);
    if (!Number.isInteger(id) || id < 0) throw new Error("ID de personagem inválido.");
    const character = getStartingCharacters(catalog).find(entry => entry.id === id);
    if (!character) throw new Error("Personagem inicial não encontrado. Só personagens de raridade comum podem ser escolhidos.");

    const characterSave = {
        characterId: id,
        level: 1,
        learnedMoveIds: [],
        forgottenMoveIds: [],
        pendingMoveNoticeIds: []
    };
    processAvailableMoves(characterSave, character, catalog, { notifyPending: false });

    const profile = await centralAccounts.updateRpgProfile(centralId, current => {
        if (current.initialCharacterId !== null) {
            throw new Error("Você já escolheu seu personagem inicial. Essa escolha não pode ser repetida.");
        }
        if (current.characters.some(entry => entry.characterId === id)) {
            throw new Error("Você já possui esse personagem; escolha outro personagem comum para sua escolha inicial.");
        }
        current.initialCharacterId = id;
        current.characters.push(characterSave);
        return current;
    });

    return { character, profile };
}

function getCharacterSave(profile, characterId) {
    return profile.characters.find(entry => entry.characterId === characterId) || null;
}

function getCharacterStats(character, characterSave = null) {
    const attributes = ["hp", "mana", "stamina", "agilidade"];
    const stats = Object.fromEntries(attributes.map(attribute => [
        attribute,
        character[attribute]
    ]));
    if (!characterSave) return stats;
    if (characterSave.characterId !== character.id ||
        !Number.isSafeInteger(characterSave.level) || characterSave.level < 1) {
        throw new Error("Save do personagem inválido.");
    }

    const growthPercent = 100 + 5 * (characterSave.level - 1);
    if (!Number.isSafeInteger(growthPercent)) {
        throw new Error("O nível do personagem ultrapassou o limite de cálculo.");
    }
    for (const attribute of attributes) {
        const baseValue = character[attribute];
        if (!Number.isFinite(baseValue) || baseValue < 0) {
            throw new Error(`O atributo ${attribute} do personagem ${character.id} é inválido.`);
        }
        const effectiveValue = Math.floor(baseValue * growthPercent / 100);
        if (!Number.isSafeInteger(effectiveValue)) {
            throw new Error(`O atributo ${attribute} do personagem ${character.id} excede o limite.`);
        }
        stats[attribute] = effectiveValue;
    }
    return stats;
}

async function ascendCharacter(centralAccounts, centralId, characterId, catalog) {
    const id = Number(characterId);
    if (!Number.isSafeInteger(id) || id < 0) {
        throw new Error("ID de personagem inválido.");
    }
    let character;
    let moveProgress = { learnedMoves: [], pendingMoves: [], newlyPendingMoves: [] };
    const profile = await centralAccounts.updateRpgProfile(centralId, current => {
        character = getCharacterSave(current, id);
        if (!character) throw new Error("Você não possui esse personagem.");
        if (current.ascensao < 1) throw new Error("Você não tem pontos de Ascensão disponíveis.");
        if (!Number.isSafeInteger(character.level + 1)) {
            throw new Error("O nível desse personagem ultrapassou o limite permitido.");
        }
        if (!catalog || !Array.isArray(catalog.personagens) || !Array.isArray(catalog.golpes)) {
            throw new Error("O catálogo RPG não está disponível para aprender golpes.");
        }
        const definition = catalog.personagens.find(entry => entry.id === id);
        if (!definition) throw new Error("A definição desse personagem não foi encontrada no catálogo.");
        current.ascensao -= 1;
        character.level += 1;
        moveProgress = processAvailableMoves(character, definition, catalog);
        return current;
    });
    return { character, profile, ...moveProgress };
}

async function sellCharacter(centralAccounts, centralId, characterId) {
    const id = Number(characterId);
    if (!Number.isSafeInteger(id) || id < 0) {
        throw new Error("ID de personagem inválido.");
    }
    let soldCharacter;
    let wasOnTeam = false;
    const profile = await centralAccounts.updateRpgProfile(centralId, current => {
        const index = current.characters.findIndex(entry => entry.characterId === id);
        if (index < 0) throw new Error("Você não possui esse personagem.");
        if (current.characters.length <= 1) {
            throw new Error("Você não pode vender seu último personagem; o RPG exige que você possua pelo menos um.");
        }
        if (!Number.isSafeInteger(current.ascensao + 1)) {
            throw new Error("Os pontos de Ascensão ultrapassaram o limite permitido.");
        }
        wasOnTeam = current.teamCharacterIds.includes(id);
        [soldCharacter] = current.characters.splice(index, 1);
        current.teamCharacterIds = current.teamCharacterIds.filter(teamId => teamId !== id);
        current.ascensao += 1;
        return current;
    });
    return { character: soldCharacter, profile, wasOnTeam };
}

module.exports = {
    getStartingCharacters,
    processAvailableMoves,
    getLearnableMoves,
    learnMove,
    chooseInitialCharacter,
    getCharacterSave,
    getCharacterStats,
    ascendCharacter,
    sellCharacter,
};
