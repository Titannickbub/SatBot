const fs = require("node:fs");
const os = require("node:os");

const DESCRIPTION = `🏓 Mede a velocidade de resposta do bot, a latência de rede com a API da plataforma e o tempo de atividade contínuo (uptime).

🌐 Informações exibidas:
• 📨 Latência de mensagem (ms) — tempo de processamento entre o envio e a execução da resposta.
• 📡 Latência da API (ms) — tempo de resposta da rede com a plataforma (Discord WebSocket, Telegram, etc.).
• ⏱️ Uptime — tempo decorrido desde a inicialização do processo do bot.
• ⚙️ Recursos — CPU e RAM do processo, RAM do sistema e armazenamento do volume onde o bot está executando.

▶️ Como usar:
{prefix}ping`;

function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return "indisponível";
    if (bytes < 1024) return `${bytes} B`;

    const units = ["KB", "MB", "GB", "TB", "PB"];
    let value = bytes;
    for (const unit of units) {
        value /= 1024;
        if (value < 1024 || unit === units[units.length - 1]) {
            return `${value.toFixed(1)} ${unit}`;
        }
    }
}

function percentage(used, total) {
    return Number.isFinite(used) && Number.isFinite(total) && total > 0
        ? `${((used / total) * 100).toFixed(1)}%`
        : "indisponível";
}

async function measureCpuUsage() {
    const logicalCores = os.cpus().length;
    if (!logicalCores) return "indisponível (CPU não detectada)";

    const cpuStart = process.cpuUsage();
    const wallStart = process.hrtime.bigint();
    await new Promise(resolve => setTimeout(resolve, 100));

    const cpuDelta = process.cpuUsage(cpuStart);
    const elapsedMicroseconds = Number(process.hrtime.bigint() - wallStart) / 1000;
    if (elapsedMicroseconds <= 0) return "indisponível (amostra inválida)";

    const cpuMicroseconds = cpuDelta.user + cpuDelta.system;
    const usage = Math.min(100, Math.max(0, (cpuMicroseconds / elapsedMicroseconds / logicalCores) * 100));
    return `${usage.toFixed(1)}% da capacidade total (${logicalCores} núcleos lógicos)`;
}

function readStorageUsage() {
    try {
        const stats = fs.statfsSync(process.cwd());
        const total = stats.blocks * stats.bsize;
        if (!Number.isFinite(total) || total <= 0) {
            return "indisponível (volume sem capacidade reportada)";
        }

        const used = Math.max(0, stats.blocks - stats.bfree) * stats.bsize;
        const available = stats.bavail * stats.bsize;
        return `${formatBytes(used)} / ${formatBytes(total)} (${percentage(used, total)}) · ${formatBytes(available)} livre`;
    } catch (error) {
        const reason = error.code || error.message || "erro de leitura";
        console.error("[PING] Não foi possível consultar o armazenamento:", reason);
        return `indisponível (${reason})`;
    }
}

module.exports = {
    name: "ping",
    category: "system",
    description: DESCRIPTION,
    usage: "{prefix}ping",
    examples: [
        "{prefix}ping"
    ],

    async execute(message) {
        const ping =
            message.messagePing;

        const apiPing =
            message.apiPing;

        // Convertemos o uptime total para segundos
        const totalSeconds = 
            Math.floor(message.uptime / 1000);

        // Cálculos para formatar o tempo
        const days = Math.floor(totalSeconds / 86400);
        const hours = Math.floor((totalSeconds % 86400) / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = totalSeconds % 60;

        // Criamos uma array para juntar apenas o que for maior que zero
        const uptimeArray = [];
        if (days > 0) uptimeArray.push(`${days}d`);
        if (hours > 0) uptimeArray.push(`${hours}h`);
        if (minutes > 0) uptimeArray.push(`${minutes}m`);
        if (seconds > 0 || uptimeArray.length === 0) uptimeArray.push(`${seconds}s`);

        // Junta os elementos com um espaço (Ex: "1d 4h 20m 15s")
        const uptimeFormated = uptimeArray.join(' ');

        const cpuUsage = await measureCpuUsage();
        const processMemory = process.memoryUsage();
        const totalSystemMemory = os.totalmem();
        const usedSystemMemory = totalSystemMemory - os.freemem();
        const systemMemoryUsage = `${formatBytes(usedSystemMemory)} / ${formatBytes(totalSystemMemory)} (${percentage(usedSystemMemory, totalSystemMemory)})`;
        const storageUsage = readStorageUsage();

        let text =
`🏓 Pong!

📨 Latência:
${ping} ms`;

        if (
            apiPing !== null &&
            apiPing !== undefined
        ) {

            text +=
`\n📡 API:
${apiPing} ms`;

        }

        text +=
`\n⏱️ Uptime:
${uptimeFormated}`;

        text +=
`\n\n🖥️ Recursos:
• CPU do bot: ${cpuUsage}
• RAM do bot: ${formatBytes(processMemory.rss)} RSS / ${formatBytes(processMemory.heapUsed)} heap
• RAM do sistema: ${systemMemoryUsage}
• Armazenamento do volume do bot: ${storageUsage}`;

        await message.reply({
            text
        });

    }

};
