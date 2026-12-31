const rpgCommands = require("../../../functions/rpgUserCommands");
const rpgMaker = require("../../../functions/rpgMaker");
const makeRpgErrorPayload = require("../../../functions/rpgErrorPayload");

// Tamanho da página usado pelo módulo de comandos RPG (mesmo valor usado na UI de botões)
const PAGE_SIZE = 10;

/**
 * Retorna a lista de bases únicas presentes no catálogo, ordenadas alfabeticamente.
 */
function getBases() {
    const catalog = rpgMaker.readCatalog();
    const basesSet = new Set();
    for (const char of catalog.personagens) {
        if (char.base && typeof char.base === "string") {
            basesSet.add(char.base.trim());
        }
    }
    return Array.from(basesSet).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}

/**
 * Formata e envia a lista de bases disponíveis.
 */
async function sendBases(message) {
    const bases = getBases();
    if (!bases.length) {
        await message.reply(makeRpgErrorPayload(
            message,
            new Error("Nenhuma base encontrada no catálogo."),
            "catalog"
        ));
        return;
    }
    const prefix = message.prefix;
    let text = "📚 *Bases disponíveis*\n";
    bases.forEach((b, i) => {
        text += `${i + 1}. ${b}\n`;
    });
    text += `\nUse ${prefix}catalogo base <número> ou ${prefix}catalogo base <nome> para listar os personagens.\n`;
    text += `Exemplo: ${prefix}catalogo base 1`;
    await message.reply({ text });
}

/**
 * Retorna o conjunto de IDs de personagens que o usuário possui neste grupo.
 */
function getOwnedCharacterIds(message) {
    try {
        const centralAccounts = message.functions?.centralAccounts || global.centralAccounts;
        if (!centralAccounts || typeof centralAccounts.findByPlatform !== "function") {
            return new Set();
        }
        const central = centralAccounts.findByPlatform(message.platform, message.userId);
        if (!central) return new Set();
        const rpgGroupStore = message.functions?.rpgGroupStore || global.rpgGroupStore;
        const rpgAccounts = rpgGroupStore
            ? rpgGroupStore.forScope(rpgGroupStore.getGroupKey(message))
            : centralAccounts;
        const profile = rpgAccounts.getRpgProfile(central.id);
        return new Set((profile?.characters || []).map(save => save.characterId));
    } catch {
        return new Set();
    }
}

/**
 * Lista os personagens de uma base, paginada.
 */
async function sendCharacters(message, baseName, page = 1) {
    const catalog = rpgMaker.readCatalog();
    const chars = catalog.personagens.filter(c => String(c.base).toLowerCase() === baseName.toLowerCase());
    if (!chars.length) {
        await message.reply(makeRpgErrorPayload(
            message,
            new Error(`Nenhum personagem encontrado na base "${baseName}".`),
            "catalog"
        ));
        return;
    }
    const totalPages = Math.max(1, Math.ceil(chars.length / PAGE_SIZE));
    if (page < 1 || page > totalPages) {
        await message.reply(makeRpgErrorPayload(
            message,
            new Error(`Página ${page} inválida. Existem ${totalPages} páginas para a base "${baseName}".`),
            "catalog"
        ));
        return;
    }
    const start = (page - 1) * PAGE_SIZE;
    const slice = chars.slice(start, start + PAGE_SIZE);
    const ownedIds = getOwnedCharacterIds(message);
    const prefix = message.prefix;
    let text = `📜 *Base:* ${baseName} – página ${page}/${totalPages}\n`;
    text += `✅ Você já tem · ❇️ Ainda não tem\n\n`;
    slice.forEach(ch => {
        const icon = ownedIds.has(ch.id) ? "✅" : "❇️";
        const rarity = rpgMaker.RARITY_LABELS[ch.raridade] || ch.raridade;
        text += `• ${icon} *${ch.nome}* · ID ${ch.id} · ✨ ${rarity}\n`;
    });
    text += `\nPara ver o card de um personagem use ${prefix}personagem <id ou nome>.\n`;
    if (page < totalPages) {
        text += `Próxima página: ${prefix}catalogo base ${baseName} ${page + 1}`;
    }
    await message.reply({ text });
}

/**
 * Manipulação principal do comando `!catalogo`
 *
 * Sintaxe de texto (WhatsApp e plataformas sem UI rica):
 *   !catalogo                          → lista as bases disponíveis
 *   !catalogo base <nome|número> [pág] → lista personagens da base, paginado
 *   !catalogo help                     → exibe ajuda do comando
 *   !catalogo escolher <id>            → escolhe personagem inicial
 *   !personagem <id ou nome>           → exibe o card de um personagem do catálogo
 *
 * Em Discord e Telegram os botões continuam funcionando normalmente via handleInteraction.
 */
module.exports = {
    name: "catalogo",
    aliases: ["meus_personagens"],
    category: "economia/rpg",
    description: `📚 Consulta as bases e os personagens do catálogo global (com status de posse: ✅ já tem / ❇️ ainda não tem); permite escolher seu personagem inicial gratuito.

📌 Como navegar:
• {prefix}catalogo (ou {prefix}meus_personagens) — lista as bases.
• {prefix}catalogo base <número ou nome> [página] — lista os personagens de uma base.
• {prefix}personagem <id ou nome> — abre o card (padrão se não possui, atualizado se já possui).
• Escolha no card um personagem comum como inicial. No WhatsApp, use {prefix}catalogo escolher <id>.
• {prefix}catalogo help — mostra a sintaxe e exemplos.

A escolha inicial pode ser feita uma única vez por grupo.`,
    usage: "{prefix}catalogo [help | base <número ou nome> [página] | escolher <id>]",
    async execute(message) {
        // Em plataformas com interface rica (Discord, Telegram) delegamos ao fluxo original que gera embeds e botões.
        if (message.platform !== "whatsapp") {
            return rpgCommands.execute(message, "catalog", message.args || []);
        }

        // ── Lógica de texto para WhatsApp (e plataformas sem botões) ──
        const args = message.args || [];
        const prefix = message.prefix;

        // Sem argumentos → lista bases
        if (!args.length) {
            await sendBases(message);
            return;
        }

        const subcmd = args[0].toLowerCase();
        const bases = getBases();

        // !catalogo help / !catalogo ajuda
        if (subcmd === "help" || subcmd === "ajuda") {
            const help =
                `📖 *Como usar ${prefix}catalogo*\n` +
                `• ${prefix}catalogo — lista todas as bases disponíveis.\n` +
                `• ${prefix}catalogo base <número> [página] — lista personagens da base pelo número.\n` +
                `• ${prefix}catalogo base <nome> [página] — lista personagens da base pelo nome.\n` +
                `• ${prefix}personagem <id ou nome> — mostra o card de qualquer personagem do catálogo.\n` +
                `• ${prefix}catalogo escolher <id> — escolhe um personagem comum como inicial.\n` +
                `\nExemplos:\n` +
                `  ${prefix}catalogo base rezero\n` +
                `  ${prefix}catalogo base 1 2\n` +
                `  ${prefix}personagem 0`;
            await message.reply({ text: help });
            return;
        }

        // !catalogo base <nome|número> [página]
        if (subcmd === "base") {
            const baseArg = args[1];
            if (!baseArg) {
                await message.reply(makeRpgErrorPayload(
                    message,
                    new Error(`Informe o nome ou número da base. Exemplo: ${prefix}catalogo base 1`),
                    "catalog"
                ));
                return;
            }
            let baseName;
            if (!isNaN(baseArg)) {
                // Argumento numérico → índice da lista
                const idx = parseInt(baseArg, 10) - 1;
                if (idx < 0 || idx >= bases.length) {
                    await message.reply(makeRpgErrorPayload(
                        message,
                        new Error(`Base número ${baseArg} não encontrada. Use ${prefix}catalogo para ver a lista.`),
                        "catalog"
                    ));
                    return;
                }
                baseName = bases[idx];
            } else {
                // Argumento textual → nome da base (busca case-insensitive e alfanumérica)
                baseName = bases.find(b =>
                    b.toLowerCase() === baseArg.toLowerCase() ||
                    b.toLowerCase().replace(/[^a-z0-9]/g, '') === baseArg.toLowerCase().replace(/[^a-z0-9]/g, '')
                );
                if (!baseName) {
                    await message.reply(makeRpgErrorPayload(
                        message,
                        new Error(`Base "${baseArg}" não encontrada. Use ${prefix}catalogo para ver a lista de bases.`),
                        "catalog"
                    ));
                    return;
                }
            }
            const page = args[2] && !isNaN(args[2]) ? parseInt(args[2], 10) : 1;
            await sendCharacters(message, baseName, page);
            return;
        }

        // !catalogo <nome da base> [página] (ex: !catalogo rezero 1)
        const possibleBase = bases.find(b =>
            b.toLowerCase() === subcmd ||
            b.toLowerCase().replace(/[^a-z0-9]/g, '') === subcmd.replace(/[^a-z0-9]/g, '')
        );
        if (possibleBase) {
            const page = args[1] && !isNaN(args[1]) ? parseInt(args[1], 10) : 1;
            await sendCharacters(message, possibleBase, page);
            return;
        }

        // !catalogo <número da base> [página] (ex: !catalogo 1 1)
        if (!isNaN(subcmd)) {
            const idx = parseInt(subcmd, 10) - 1;
            if (idx >= 0 && idx < bases.length) {
                const page = args[1] && !isNaN(args[1]) ? parseInt(args[1], 10) : 1;
                await sendCharacters(message, bases[idx], page);
                return;
            }
        }

        // Direciona o formato antigo ao comando separado.
        if (subcmd === "personagem" || subcmd === "ver" || subcmd === "abrir") {
            await message.reply({ text: `Esse formato foi substituído. Use ${prefix}personagem <id ou nome>.` });
            return;
        }

        // !catalogo escolher <id>
        if (subcmd === "escolher" || subcmd === "inicial") {
            return rpgCommands.execute(message, "catalog", args);
        }

        await message.reply(makeRpgErrorPayload(
            message,
            new Error(`Subcomando desconhecido. Use ${prefix}catalogo help para ver as opções disponíveis.`),
            "catalog"
        ));
    },
    async handleInteraction(interaction) {
        // Botões existentes de catalogo e do antigo meus_personagens continuam funcionando.
        return rpgCommands.handleInteraction(interaction, ["catalogo", "meus_personagens"]);
    }
};
