const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_CACHE_DIRECTORY = path.join(__dirname, "..", "settings", "profile-avatars");

function createProfileAvatarCache({
  directory = DEFAULT_CACHE_DIRECTORY,
  maxAgeMs = 90 * DAY_MS,
  refreshIntervalMs = DAY_MS,
  maxEntries = 500
} = {}) {
  function getFilePath(platform, userId) {
    const identity = `${String(platform)}:${String(userId)}`;
    const fileName = `${crypto.createHash("sha256").update(identity).digest("hex")}.webp`;
    return path.join(directory, fileName);
  }

  async function read(platform, userId) {
    const filePath = getFilePath(platform, userId);
    let stats;
    try {
      stats = await fs.promises.stat(filePath);
    } catch (error) {
      if (error.code === "ENOENT") return null;
      throw error;
    }

    const ageMs = Math.max(0, Date.now() - stats.mtimeMs);
    if (ageMs > maxAgeMs) {
      await fs.promises.unlink(filePath);
      return null;
    }

    return {
      buffer: await fs.promises.readFile(filePath),
      ageMs
    };
  }

  async function prune() {
    const files = await fs.promises.readdir(directory);
    const cachedFiles = files.filter(file => /^[a-f0-9]{64}\.webp$/.test(file));
    const entries = await Promise.all(cachedFiles.map(async file => {
      const filePath = path.join(directory, file);
      try {
        const stats = await fs.promises.stat(filePath);
        return { filePath, mtimeMs: stats.mtimeMs };
      } catch (error) {
        if (error.code === "ENOENT") return null;
        throw error;
      }
    }));
    const currentEntries = entries.filter(Boolean);
    const expired = currentEntries.filter(entry => Date.now() - entry.mtimeMs > maxAgeMs);
    const retained = currentEntries
      .filter(entry => Date.now() - entry.mtimeMs <= maxAgeMs)
      .sort((left, right) => right.mtimeMs - left.mtimeMs);
    const excess = retained.slice(Math.max(0, maxEntries));

    for (const entry of [...expired, ...excess]) {
      try {
        await fs.promises.unlink(entry.filePath);
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
  }

  async function write(platform, userId, buffer) {
    if (!Buffer.isBuffer(buffer)) {
      throw new TypeError("O avatar em cache precisa ser um Buffer.");
    }

    await fs.promises.mkdir(directory, { recursive: true });
    const filePath = getFilePath(platform, userId);
    const temporaryPath = `${filePath}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`;
    await fs.promises.writeFile(temporaryPath, buffer);
    try {
      await fs.promises.rename(temporaryPath, filePath);
    } catch (error) {
      try {
        await fs.promises.unlink(temporaryPath);
      } catch (cleanupError) {
        if (cleanupError.code !== "ENOENT") {
          console.warn("[WEB] Não foi possível remover um arquivo temporário de avatar:", cleanupError.message || cleanupError);
        }
      }
      throw error;
    }
    await prune();
  }

  return {
    read,
    write,
    refreshIntervalMs
  };
}

const cache = createProfileAvatarCache();
cache.createProfileAvatarCache = createProfileAvatarCache;

module.exports = cache;
