const fs = require("fs");
const path = require("path");

const DEFAULT_DIR = path.join(__dirname, "..", "settings", "rpg", "grupos");
const DEFAULT_LEGACY_FILE = path.join(__dirname, "..", "settings", "rpg", "grupos.json");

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

function sanitizeGroupFileName(groupKey) {
    const raw = String(groupKey || "").trim();
    if (!raw) throw new Error("Grupo RPG não identificado.");
    const safe = raw.replace(/[\\/:*?"<>|]/g, "_");
    if (!safe || safe === "." || safe === "..") {
        throw new Error("Identificador de arquivo de grupo RPG inválido.");
    }
    return `${safe}.json`;
}

function resolveGroupFile(dirPath, groupKey) {
    const resolvedDir = path.resolve(dirPath);
    const resolvedFile = path.resolve(resolvedDir, sanitizeGroupFileName(groupKey));
    if (path.dirname(resolvedFile) !== resolvedDir) {
        throw new Error("Caminho de arquivo de grupo RPG inválido.");
    }
    return resolvedFile;
}

function writeJsonAtomic(filePath, payload) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const temporaryPath = `${filePath}.${process.pid}.tmp`;
    fs.writeFileSync(temporaryPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
    fs.renameSync(temporaryPath, filePath);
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

function normalizeGroup(group) {
    if (!group || typeof group !== "object" || Array.isArray(group)) {
        throw new Error("Dados RPG de grupo inválidos.");
    }
    const normalized = {
        enabled: typeof group.enabled === "boolean" ? group.enabled : false,
        users: {}
    };
    const rawUsers = group.users && typeof group.users === "object" && !Array.isArray(group.users)
        ? group.users
        : {};
    for (const [centralId, profile] of Object.entries(rawUsers)) {
        normalized.users[centralId] = normalizeProfile(clone(profile));
    }
    return normalized;
}

function resolvePaths(nextPath, explicitLegacyPath = null) {
    if (!nextPath) {
        return {
            dirPath: DEFAULT_DIR,
            legacyFilePath: explicitLegacyPath || DEFAULT_LEGACY_FILE
        };
    }
    if (String(nextPath).toLowerCase().endsWith(".json")) {
        const legacy = explicitLegacyPath || nextPath;
        return {
            dirPath: path.join(path.dirname(nextPath), path.basename(nextPath, ".json")),
            legacyFilePath: legacy
        };
    }
    return {
        dirPath: nextPath,
        legacyFilePath: explicitLegacyPath || path.join(path.dirname(nextPath), "grupos.json")
    };
}

function createRpgGroupStore({ dirPath = DEFAULT_DIR, filePath = null, legacyFilePath = null } = {}) {
    const initialPaths = resolvePaths(filePath || dirPath, legacyFilePath);
    let currentDir = initialPaths.dirPath;
    let currentLegacyFile = initialPaths.legacyFilePath;
    let data = { groups: {} };
    let groupFiles = new Map();
    let initialized = false;

    function getGroupFilePath(groupKey) {
        if (groupFiles.has(groupKey)) return groupFiles.get(groupKey);
        return resolveGroupFile(currentDir, groupKey);
    }

    function saveGroup(groupKey) {
        if (!currentDir) throw new Error("Diretório dos dados RPG dos grupos não configurado.");
        const group = data.groups[groupKey] || { enabled: false, users: {} };
        const targetFile = getGroupFilePath(groupKey);
        writeJsonAtomic(targetFile, {
            groupKey,
            enabled: Boolean(group.enabled),
            users: group.users
        });
        groupFiles.set(groupKey, targetFile);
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
        saveGroup(groupKey);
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
        const groupKey = getGroupKey(message);
        const group = getGroup(groupKey);
        group.enabled = Boolean(enabled);
        saveGroup(groupKey);
        return group.enabled;
    }

    function migrateLegacyFile() {
        if (!currentLegacyFile || !fs.existsSync(currentLegacyFile)) return { migrated: 0, skipped: 0 };
        let parsed;
        try {
            parsed = JSON.parse(fs.readFileSync(currentLegacyFile, "utf8"));
            if (!parsed || typeof parsed !== "object" ||
                !parsed.groups || typeof parsed.groups !== "object" || Array.isArray(parsed.groups)) {
                throw new Error("Arquivo legado grupos.json inválido.");
            }
        } catch (error) {
            console.error("[RPG_GROUP_STORE] Falha ao ler arquivo legado grupos.json:", error.message || error);
            return { migrated: 0, skipped: 0, error };
        }

        let migrated = 0;
        let skipped = 0;
        let errors = 0;
        for (const [groupKey, rawGroup] of Object.entries(parsed.groups)) {
            try {
                const targetFile = resolveGroupFile(currentDir, groupKey);
                if (data.groups[groupKey] || fs.existsSync(targetFile)) {
                    skipped += 1;
                    continue;
                }
                const normalized = normalizeGroup(rawGroup);
                data.groups[groupKey] = normalized;
                groupFiles.set(groupKey, targetFile);
                saveGroup(groupKey);
                migrated += 1;
            } catch (error) {
                errors += 1;
                console.error(`[RPG_GROUP_STORE] Falha ao migrar grupo "${groupKey}":`, error.message || error);
            }
        }

        if (errors === 0) {
            let backupPath = `${currentLegacyFile}.migrated.bak`;
            if (fs.existsSync(backupPath)) {
                backupPath = `${currentLegacyFile}.migrated.${Date.now()}.bak`;
            }
            fs.renameSync(currentLegacyFile, backupPath);
            console.log(`[RPG_GROUP_STORE] Migração concluída: ${migrated} grupo(s) migrado(s), ${skipped} já existente(s). Backup legado salvo em ${path.basename(backupPath)}.`);
        }

        return { migrated, skipped, errors };
    }

    async function init(nextPath = currentDir, options = {}) {
        const explicitLegacy = nextPath !== currentDir
            ? (options.legacyFilePath || null)
            : (options.legacyFilePath || currentLegacyFile);
        const resolved = resolvePaths(nextPath, explicitLegacy);
        currentDir = resolved.dirPath;
        currentLegacyFile = resolved.legacyFilePath;
        data = { groups: {} };
        groupFiles = new Map();

        fs.mkdirSync(currentDir, { recursive: true });
        initialized = true;

        const entries = fs.readdirSync(currentDir, { withFileTypes: true });
        for (const entry of entries) {
            if (!entry.isFile() || !entry.name.toLowerCase().endsWith(".json")) continue;
            const entryPath = path.join(currentDir, entry.name);
            try {
                const rawText = fs.readFileSync(entryPath, "utf8");
                const parsed = JSON.parse(rawText);
                const groupKey = typeof parsed?.groupKey === "string" && parsed.groupKey.trim()
                    ? parsed.groupKey.trim()
                    : path.basename(entry.name, ".json");
                const normalized = normalizeGroup(parsed);
                data.groups[groupKey] = normalized;
                groupFiles.set(groupKey, entryPath);

                const expectedPayload = {
                    groupKey,
                    enabled: normalized.enabled,
                    users: normalized.users
                };
                if (JSON.stringify(parsed) !== JSON.stringify(expectedPayload)) {
                    writeJsonAtomic(entryPath, expectedPayload);
                }
            } catch (error) {
                console.error(`[RPG_GROUP_STORE] Ignorando arquivo de grupo inválido/corrompido (${entry.name}):`, error.message || error);
            }
        }

        migrateLegacyFile();
        return data;
    }

    return {
        init,
        getGroupKey,
        getGroupFilePath,
        getRpgProfile,
        updateRpgProfile,
        forScope,
        isEnabled,
        setEnabled,
        get data() {
            return clone(data);
        },
        get dirPath() {
            return currentDir;
        },
        get filePath() {
            return currentDir;
        }
    };
}

const defaultStore = createRpgGroupStore();
module.exports = defaultStore;
module.exports.createRpgGroupStore = createRpgGroupStore;
