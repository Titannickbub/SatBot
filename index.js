const fs = require("fs");
const path = require("path");

const rootDir = __dirname;
const sourceDirs = ["commands", "functions", "middlewares", "platforms"];

let restartTimer = null;

function scheduleRestart(file) {
  if (restartTimer) {
    return;
  }

  restartTimer = setTimeout(() => {
    restartTimer = null;
    console.log(`🗃️[WATCHER] Arquivo alterado: ${file}. Efetuando Cold Boot...`);
    process.exit(0);
  }, 200);
}

function handleFileChange(eventType, filename) {
  if (global.__manualUpdateInProgress) {
    return;
  }
  if (!filename || path.extname(filename) !== ".js") {
    return;
  }

  scheduleRestart(filename);
}

const watchers = [
  fs.watch(rootDir, handleFileChange),
  ...sourceDirs.map(dir => fs.watch(path.join(rootDir, dir), { recursive: true }, handleFileChange))
];

process.on("SIGINT", () => {
  watchers.forEach(watcher => watcher.close());
  process.exit(0);
});

process.on("SIGTERM", () => {
  watchers.forEach(watcher => watcher.close());
  process.exit(0);
});

const config = require("./functions/config");
process.env.TZ = config.getTimezone() || "America/Sao_Paulo";

require("./functions/webServer").start();

const { checkAndUpdate } = require("./functions/autoUpdate");
const restartNotice = require("./functions/restartNotice");

async function startCoreAndNotify() {
  const core = require("./core");
  await core.start();
  try {
    await restartNotice.notifyPending();
  } catch (error) {
    console.error("[RESTART-NOTICE] Falha ao avisar no chat de origem:", error.message || error);
  }
}

checkAndUpdate()
  .then((updated) => {
    if (updated) {
      process.exit(0);
      return;
    }
    return startCoreAndNotify();
  })
  .catch((error) => {
    console.error("[AUTO-UPDATE] Falha inesperada:", error);
    return startCoreAndNotify();
  });