const fs = require("fs");
const path = require("path");

const preferencesPath = path.join(__dirname, "..", "settings", "sticker-preferences.json");
const MAX_AUTHOR_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 500;

function createStickerPreferencesStore(filePath = preferencesPath) {
    let cache = null;

    function readData() {
        if (cache) return cache;
        try {
            const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
            if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
                throw new Error("O arquivo de preferências de figurinhas tem formato inválido.");
            }
            cache = Object.assign(Object.create(null), parsed);
        } catch (error) {
            if (error.code === "ENOENT") {
                cache = Object.create(null);
                return cache;
            }
            throw error;
        }
        return cache;
    }

    function normalizeUserId(userId) {
        const id = String(userId || "").trim();
        if (!id || id.length > 128) throw new Error("ID de usuário inválido.");
        return id;
    }

    function saveData() {
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        const temporaryPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
        try {
            fs.writeFileSync(temporaryPath, JSON.stringify(cache, null, 2), "utf8");
            if (fs.existsSync(filePath)) fs.rmSync(filePath, { force: true });
            fs.renameSync(temporaryPath, filePath);
        } catch (error) {
            if (fs.existsSync(temporaryPath)) fs.rmSync(temporaryPath, { force: true });
            throw error;
        }
    }

    function getPreferences(userId) {
        const id = String(userId || "").trim();
        if (!id) return { authorName: null, description: null };
        const preferences = readData()[id];
        return {
            authorName: typeof preferences?.authorName === "string" ? preferences.authorName : null,
            description: typeof preferences?.description === "string" ? preferences.description : null
        };
    }

    function setMany(userId, updates) {
        const id = normalizeUserId(userId);
        if (!updates || typeof updates !== "object" || Array.isArray(updates)) {
            throw new Error("Preferências de figurinha inválidas.");
        }
        const next = {};
        for (const [field, value] of Object.entries(updates)) {
            if (!["authorName", "description"].includes(field) || typeof value !== "string") {
                throw new Error("Preferência de figurinha inválida.");
            }
            const text = value.trim();
            const maxLength = field === "authorName" ? MAX_AUTHOR_LENGTH : MAX_DESCRIPTION_LENGTH;
            if (!text || text.length > maxLength) {
                throw new Error(`O ${field === "authorName" ? "autor" : "texto"} deve ter entre 1 e ${maxLength} caracteres.`);
            }
            next[field] = text;
        }
        if (!Object.keys(next).length) throw new Error("Informe ao menos uma preferência de figurinha.");
        const data = readData();
        data[id] = { ...(data[id] || {}), ...next };
        saveData();
        return getPreferences(id);
    }

    return {
        get: getPreferences,

        set(userId, field, value) {
            return setMany(userId, { [field]: value });
        },

        setMany,

        reset(userId, field = null) {
            const id = normalizeUserId(userId);
            if (field !== null && !["authorName", "description"].includes(field)) {
                throw new Error("Preferência de figurinha inválida.");
            }
            const data = readData();
            const preferences = data[id];
            if (!preferences) return false;
            if (field === null) {
                delete data[id];
            } else {
                delete preferences[field];
                if (!preferences.authorName && !preferences.description) delete data[id];
            }
            saveData();
            return true;
        }
    };
}

module.exports = createStickerPreferencesStore();
module.exports.createStickerPreferencesStore = createStickerPreferencesStore;
module.exports.MAX_AUTHOR_LENGTH = MAX_AUTHOR_LENGTH;
module.exports.MAX_DESCRIPTION_LENGTH = MAX_DESCRIPTION_LENGTH;
