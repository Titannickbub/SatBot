const fs = require("fs");
const path = require("path");

const DEFAULT_FILE = path.join(__dirname, "..", "settings", "rpg", "grupos.json");

function emptyProfile() {
    return {
        ascensao: 0,
        ascensionRewardIds: [],
        initialCharacterId: null,
        teamCharacterIds: [],
        characters: []
    };
}

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function normalizeProfile(profile) {
    const value = profile || emptyProfile();
    if (!value || typeof value !== "object" || Array.isArray(value) ||
        (value.initialCharacterId !== null &&
            (!Number.isSafeInteger(value.initialCharacterId) || value.initialCharacterId < 0)) ||
        !Array.isArray(value.characters)) {
        throw new Error("Perfil RPG do grupo inválido.");
    }
    if (!Object.prototype.hasOwnProperty.call(value, "ascensao")) {
        value.ascensao = 0;
    }
    if (!Number.isSafeInteger(value.ascensao) || value.ascensao < 0) {
        throw new Error("Perfil RPG do grupo inválido.");
    }
    if (!Object.prototype.hasOwnProperty.call(value, "teamCharacterIds")) {
        value.teamCharacterIds = [];
    }
    if (!Array.isArray(value.teamCharacterIds) ||
        value.teamCharacterIds.length > 3 ||
        value.teamCharacterIds.some(id => !Number.isSafeInteger(id) || id < 0) ||
        new Set(value.teamCharacterIds).size !== value.teamCharacterIds.length) {
        throw new Error("Equipe RPG do grupo inválida.");
    }
    if (!Object.prototype.hasOwnProperty.call(value, "ascensionRewardIds")) {
        value.ascensionRewardIds = [];
    }
    if (!Array.isArray(value.ascensionRewardIds) ||
        value.ascensionRewardIds.some(id => typeof id !== "string" || !id) ||
        new Set(value.ascensionRewardIds).size !== value.ascensionRewardIds.length) {
        throw new Error("Recompensas de Ascensão do grupo inválidas.");
    }
    delete value.xp;
    delete value.battleRewardIds;
    delete value.globalCurrency;
    delete value.rpgCurrency;

    const seenCharacters = new Set();
    for (const character of value.characters) {
        if (!character || !Number.isSafeInteger(character.characterId) || character.characterId < 0 ||
            !Number.isSafeInteger(character.level) || character.level < 1 ||
            !Array.isArray(character.learnedMoveIds) ||
            character.learnedMoveIds.some(id => !Number.isSafeInteger(id) || id < 0) ||
            seenCharacters.has(character.characterId)) {
            throw new Error("Save de personagem RPG do grupo inválido.");
        }
        character.learnedMoveIds = [...new Set(character.learnedMoveIds)];
        for (const field of ["forgottenMoveIds", "pendingMoveNoticeIds"]) {
            if (!Object.prototype.hasOwnProperty.call(character, field)) {
                character[field] = [];
            }
            if (!Array.isArray(character[field]) ||
                character[field].some(id => !Number.isSafeInteger(id) || id < 0)) {
                throw new Error("Save de personagem RPG do grupo inválido.");
            }
            character[field] = [...new Set(character[field])];
        }
        seenCharacters.add(character.characterId);
    }
    if (value.teamCharacterIds.some(id => !seenCharacters.has(id))) {
        throw new Error("A equipe RPG do grupo referencia um personagem não adquirido.");
    }
    return value;
}

function createRpgGroupStore({ filePath = DEFAULT_FILE } = {}) {
    let data = { groups: {} };
    let initialized = false;

    function save() {
        if (!filePath) throw new Error("Caminho dos dados RPG dos grupos não configurado.");
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        const temporaryPath = `${filePath}.${process.pid}.tmp`;
        fs.writeFileSync(temporaryPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
        fs.renameSync(temporaryPath, filePath);
    }

    function ensureInitialized() {
        if (!initialized) throw new Error("O armazenamento RPG dos grupos não foi inicializado.");
    }

    function getGroupKey(message) {
        const platform = String(message?.platform || "unknown");
        const raw = message?.raw || {};
        if (message?.isPrivate || message?.chatType === "private" ||
            (platform === "discord" && !raw.guild && !raw.guildId && !message?.guildId)) {
            throw new Error("O RPG só pode ser usado em grupos ou servidores.");
        }
        const id = platform === "discord"
            ? raw.guild?.id || raw.guildId || message?.guildId
            : message?.chatId;
        if (!id) throw new Error("Não foi possível identificar este grupo ou servidor.");
        return `${platform}:${String(id)}`;
    }

    function getGroup(groupKey) {
        ensureInitialized();
        if (!groupKey) throw new Error("Grupo RPG não identificado.");
        if (!data.groups[groupKey]) data.groups[groupKey] = { enabled: false, users: {} };
        return data.groups[groupKey];
    }

    function getRpgProfile(groupKey, centralId) {
        if (!centralId) throw new Error("Conta Central não identificada.");
        const group = getGroup(groupKey);
        return clone(normalizeProfile(group.users[centralId]));
    }

    async function updateRpgProfile(groupKey, centralId, update) {
        if (!centralId) throw new Error("Conta Central não identificada.");
        if (typeof update !== "function") throw new Error("A atualização do perfil RPG deve ser uma função.");
        const group = getGroup(groupKey);
        const profile = normalizeProfile(clone(group.users[centralId] || emptyProfile()));
        const updatedProfile = normalizeProfile(update(profile));
        group.users[centralId] = clone(updatedProfile);
        save();
        return clone(updatedProfile);
    }

    function forScope(groupKey) {
        return {
            getRpgProfile: centralId => getRpgProfile(groupKey, centralId),
            updateRpgProfile: (centralId, update) => updateRpgProfile(groupKey, centralId, update)
        };
    }

    function isEnabled(message) {
        return getGroup(getGroupKey(message)).enabled !== false;
    }

    function setEnabled(message, enabled) {
        const group = getGroup(getGroupKey(message));
        group.enabled = Boolean(enabled);
        save();
        return group.enabled;
    }

    async function init(nextFilePath = filePath) {
        if (!nextFilePath) throw new Error("Caminho dos dados RPG dos grupos não configurado.");
        filePath = nextFilePath;
        try {
            const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
            if (!parsed || typeof parsed !== "object" ||
                !parsed.groups || typeof parsed.groups !== "object" || Array.isArray(parsed.groups)) {
                throw new Error("Arquivo de dados RPG dos grupos inválido.");
            }
            data = parsed;
        } catch (error) {
            if (error.code !== "ENOENT") throw error;
            data = { groups: {} };
            fs.mkdirSync(path.dirname(filePath), { recursive: true });
            save();
        }
        initialized = true;
        const originalData = JSON.stringify(data);
        for (const group of Object.values(data.groups)) {
            if (!group || typeof group !== "object" || Array.isArray(group)) {
                throw new Error("Dados RPG de grupo inválidos.");
            }
            if (typeof group.enabled !== "boolean") group.enabled = false;
            if (!group.users || typeof group.users !== "object" || Array.isArray(group.users)) {
                group.users = {};
            }
            for (const [centralId, profile] of Object.entries(group.users)) {
                group.users[centralId] = normalizeProfile(profile);
            }
        }
        if (JSON.stringify(data) !== originalData) save();
        return data;
    }

    return {
        init,
        getGroupKey,
        getRpgProfile,
        updateRpgProfile,
        forScope,
        isEnabled,
        setEnabled,
        get data() {
            return clone(data);
        },
        get filePath() {
            return filePath;
        }
    };
}

const defaultStore = createRpgGroupStore();
module.exports = defaultStore;
module.exports.createRpgGroupStore = createRpgGroupStore;
