const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const ROOT_DIR = path.join(__dirname, "..");
const DEFAULT_FILE_PATH = path.join(ROOT_DIR, "settings", "restart-notice.json");
const DEFAULT_PACKAGE_PATH = path.join(ROOT_DIR, "package.json");
const TOKEN_MAX_AGE_MS = 24 * 60 * 60 * 1000;

function createRestartNoticeService({
    filePath = DEFAULT_FILE_PATH,
    packagePath = DEFAULT_PACKAGE_PATH,
    platformRegistry = () => global.platformRegistry,
    now = () => Date.now()
} = {}) {
    function readPackageVersion() {
        return String(JSON.parse(fs.readFileSync(packagePath, "utf8")).version || "0.0.0");
    }

    function readPending() {
        if (!fs.existsSync(filePath)) return null;
        const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
        if (!parsed || typeof parsed !== "object" ||
            typeof parsed.token !== "string" ||
            !["restart", "update"].includes(parsed.kind) ||
            typeof parsed.platform !== "string" ||
            !parsed.chatId) return null;
        return parsed;
    }

    function writePending(pending) {
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        const temporaryFile = `${filePath}.${process.pid}.tmp`;
        fs.writeFileSync(temporaryFile, JSON.stringify(pending, null, 2), {
            encoding: "utf8",
            mode: 0o600
        });
        fs.renameSync(temporaryFile, filePath);
    }

    function clearPending(token = null) {
        const pending = readPending();
        if (!pending || (token && pending.token !== token)) return false;
        fs.rmSync(filePath, { force: true });
        return true;
    }

    function createToken(message, kind = "restart") {
        if (!["restart", "update"].includes(kind)) throw new Error("Tipo de retorno inválido.");
        const platform = String(message?.platform || "").toLowerCase();
        const chatId = String(message?.chatId || "").trim();
        if (!platform || !chatId) throw new Error("Não foi possível identificar o chat para avisar após o reinício.");
        const pending = {
            token: crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString("hex"),
            kind,
            platform,
            chatId,
            threadId: message?.threadId ? String(message.threadId) : null,
            previousVersion: readPackageVersion(),
            createdAt: now()
        };
        writePending(pending);
        return pending.token;
    }

    async function notifyPending() {
        const pending = readPending();
        if (!pending) return false;
        if (now() - Number(pending.createdAt) > TOKEN_MAX_AGE_MS) {
            clearPending(pending.token);
            return false;
        }

        const registry = platformRegistry();
        const platform = registry?.[pending.platform];
        if (!platform || typeof platform.sendText !== "function") {
            throw new Error(`Plataforma ${pending.platform} indisponível para o aviso de reinício.`);
        }

        const currentVersion = readPackageVersion();
        const updated = pending.kind === "update" ||
            currentVersion !== String(pending.previousVersion || "");
        const text = pending.kind === "update"
            ? "✅ Atualização concluída. O bot foi reiniciado e está pronto."
            : updated
                ? "✅ Atualização e reinicialização concluídas. O bot está pronto."
                : "✅ Reinicialização concluída. O bot está pronto.";

        await platform.sendText(pending.chatId, pending.threadId, text);
        clearPending(pending.token);
        return true;
    }

    return {
        createToken,
        clearPending,
        notifyPending,
        readPending
    };
}

module.exports = {
    ...createRestartNoticeService(),
    createRestartNoticeService
};
