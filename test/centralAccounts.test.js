const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const centralAccounts = require("../functions/centralAccounts");
const vipHelper = require("../functions/vipHelper");

test("linking and unlinking platforms retains the central account identity and login", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-central-accounts-"));
    const previousData = centralAccounts.data;
    const previousFilePath = centralAccounts.filePath;
    const previousDirty = centralAccounts.dirty;

    try {
        await centralAccounts.init(path.join(directory, "central-accounts.json"));
        const target = await centralAccounts.getOrCreateByPlatform("discord", "target-user", {
            username: "target-login",
            displayName: "Receiving account"
        });
        const source = await centralAccounts.getOrCreateByPlatform("telegram", "source-user", {
            username: "source-login"
        });
        const cachedGroups = centralAccounts.cachePlatformGroups(target.id, "discord", [{
            id: "guild-1",
            name: "Saved guild",
            type: "server",
            canManage: true
        }]);
        assert.deepEqual(cachedGroups, [{
            id: "guild-1",
            name: "Saved guild",
            type: "server"
        }]);
        await centralAccounts.saveNow();
        const savedGroups = JSON.parse(await fs.readFile(centralAccounts.filePath, "utf8"))
            .centralAccounts[target.id].platformAccounts[0].cachedGroups;
        assert.deepEqual(savedGroups, cachedGroups);

        target.webAuth = {
            username: "central-login",
            passwordSalt: "target-salt",
            passwordHash: "target-password-hash",
            rememberedSessions: [{ tokenHash: "target-session" }]
        };
        target.name = "Receiving account";
        centralAccounts._markDirty();
        await centralAccounts.saveNow();

        const { code } = await centralAccounts.generateMergeCode(source.id);
        const savedCode = JSON.parse(await fs.readFile(centralAccounts.filePath, "utf8")).mergeCodes[code];
        assert.equal(savedCode.centralId, source.id);

        const merged = await centralAccounts.useMergeCode(code, target.id);
        const saved = JSON.parse(await fs.readFile(centralAccounts.filePath, "utf8"));

        assert.equal(merged.id, target.id);
        assert.equal(merged.name, "Receiving account");
        assert.deepEqual(merged.webAuth, {
            username: "central-login",
            passwordSalt: "target-salt",
            passwordHash: "target-password-hash",
            rememberedSessions: [{ tokenHash: "target-session" }]
        });
        assert.deepEqual(merged.platformAccounts.map(account => account.platformId), [
            "target-user",
            "source-user"
        ]);
        assert.equal(saved.centralAccounts[target.id].id, target.id);
        assert.deepEqual(saved.centralAccounts[target.id].webAuth, merged.webAuth);
        assert.equal(saved.centralAccounts[source.id], undefined);
        assert.equal(saved.mergeCodes[code], undefined);

        const unlinked = await centralAccounts.unlinkPlatform(target.id, "telegram");
        assert.equal(unlinked.platformId, "source-user");
        assert.equal(merged.id, target.id);
        assert.deepEqual(merged.webAuth, saved.centralAccounts[target.id].webAuth);
        assert.deepEqual(merged.platformAccounts.map(account => account.platformId), ["target-user"]);

        const savedAfterUnlink = JSON.parse(await fs.readFile(centralAccounts.filePath, "utf8"));
        assert.equal(savedAfterUnlink.centralAccounts[target.id].id, target.id);
        assert.deepEqual(savedAfterUnlink.centralAccounts[target.id].webAuth, merged.webAuth);
        assert.deepEqual(
            savedAfterUnlink.centralAccounts[target.id].platformAccounts.map(account => account.platformId),
            ["target-user"]
        );

        await assert.rejects(centralAccounts.unlinkPlatform(target.id, "discord"), {
            message: "last platform"
        });
        assert.deepEqual(merged.platformAccounts.map(account => account.platformId), ["target-user"]);
    } finally {
        centralAccounts.data = previousData;
        centralAccounts.filePath = previousFilePath;
        centralAccounts.dirty = previousDirty;
        await fs.rm(directory, { recursive: true, force: true });
    }
});

test("legacy profile data is discarded from central accounts on startup", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-central-rpg-progression-"));
    const previousData = centralAccounts.data;
    const previousFilePath = centralAccounts.filePath;
    const previousDirty = centralAccounts.dirty;

    try {
        const filePath = path.join(directory, "central-accounts.json");
        await fs.writeFile(filePath, JSON.stringify({
            centralAccounts: {
                account: {
                    id: "account",
                    platformAccounts: [],
                    rpg: { xp: 99, characters: [{ characterId: 1 }] },
                    nofap: { startedAt: "2026-01-01T00:00:00.000Z" },
                    webAuth: { username: "preserved" }
                }
            },
            mergeCodes: {}
        }));
        await centralAccounts.init(filePath);

        const saved = JSON.parse(await fs.readFile(filePath, "utf8"));
        assert.equal(saved.centralAccounts.account.rpg, undefined);
        assert.equal(saved.centralAccounts.account.nofap, undefined);
        assert.deepEqual(saved.centralAccounts.account.webAuth, { username: "preserved" });
    } finally {
        centralAccounts.data = previousData;
        centralAccounts.filePath = previousFilePath;
        centralAccounts.dirty = previousDirty;
        await fs.rm(directory, { recursive: true, force: true });
    }
});

test("VIP changes mark the central account store dirty and persist", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-central-vip-"));
    const previousData = centralAccounts.data;
    const previousFilePath = centralAccounts.filePath;
    const previousDirty = centralAccounts.dirty;

    try {
        const filePath = path.join(directory, "central-accounts.json");
        await centralAccounts.init(filePath);
        const account = await centralAccounts.getOrCreateByPlatform("whatsapp", "vip-user");
        await centralAccounts.saveNow();
        centralAccounts.dirty = false;

        vipHelper.setPermanentVip(account.id);
        assert.equal(centralAccounts.dirty, true);
        await centralAccounts.saveNow();

        const saved = JSON.parse(await fs.readFile(filePath, "utf8"));
        assert.equal(saved.centralAccounts[account.id].vip.permanent, true);
    } finally {
        centralAccounts.data = previousData;
        centralAccounts.filePath = previousFilePath;
        centralAccounts.dirty = previousDirty;
        await fs.rm(directory, { recursive: true, force: true });
    }
});

test("merging central accounts preserves VIP entitlements, purchase history, and old IDs", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-central-vip-merge-"));
    const previousData = centralAccounts.data;
    const previousFilePath = centralAccounts.filePath;
    const previousDirty = centralAccounts.dirty;

    try {
        const filePath = path.join(directory, "central-accounts.json");
        await centralAccounts.init(filePath);
        const target = await centralAccounts.getOrCreateByPlatform("discord", "vip-merge-target");
        const source = await centralAccounts.getOrCreateByPlatform("telegram", "vip-merge-source");
        vipHelper.setVipDuration(target.id, 7 * 24 * 60 * 60 * 1000);
        vipHelper.setPermanentVip(source.id);
        target.vipGlobalPurchaseOrderIds = ["target-order"];
        source.vipGlobalPurchaseOrderIds = ["source-order"];

        const { code } = await centralAccounts.generateMergeCode(source.id);
        const merged = await centralAccounts.useMergeCode(code, target.id);
        await centralAccounts.saveNow();

        assert.equal(merged.id, target.id);
        assert.equal(merged.vip.permanent, true);
        assert.deepEqual(merged.vipGlobalPurchaseOrderIds.sort(), ["source-order", "target-order"]);
        assert.equal(centralAccounts.getCentralById(source.id).id, target.id);
        assert.deepEqual(centralAccounts.getCentralIdAliases(target.id), [source.id]);

        const saved = JSON.parse(await fs.readFile(filePath, "utf8"));
        assert.equal(saved.centralAccountAliases[source.id], target.id);
    } finally {
        centralAccounts.data = previousData;
        centralAccounts.filePath = previousFilePath;
        centralAccounts.dirty = previousDirty;
        await fs.rm(directory, { recursive: true, force: true });
    }
});

test("relinking with a platform code keeps the code owner's web session", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "satbot-central-relink-"));
    const previousData = centralAccounts.data;
    const previousFilePath = centralAccounts.filePath;
    const previousDirty = centralAccounts.dirty;

    try {
        await centralAccounts.init(path.join(directory, "central-accounts.json"));
        const codeOwner = await centralAccounts.getOrCreateByPlatform("whatsapp", "original-user", {
            username: "original-login"
        });
        codeOwner.webAuth = {
            username: "central-login",
            passwordSalt: "salt",
            passwordHash: "hash",
            authVersion: 1,
            rememberedSessions: []
        };
        centralAccounts._markDirty();
        await centralAccounts.saveNow();
        const sessionToken = await centralAccounts.createRememberedWebSession(codeOwner.id);

        const reconnectedAccount = await centralAccounts.getOrCreateByPlatform("discord", "reconnected-user");
        const { code } = await centralAccounts.generateMergeCode(codeOwner.id);
        const merged = await centralAccounts.useMergeCode(code, reconnectedAccount.id, {
            keepCodeOwner: true
        });

        assert.equal(merged.id, codeOwner.id);
        assert.equal(centralAccounts.getCentralById(reconnectedAccount.id).id, codeOwner.id);
        assert.deepEqual(merged.platformAccounts.map(account => account.platformId), [
            "original-user",
            "reconnected-user"
        ]);
        assert.equal(
            (await centralAccounts.getCentralByRememberedWebSession(sessionToken)).id,
            codeOwner.id
        );
    } finally {
        centralAccounts.data = previousData;
        centralAccounts.filePath = previousFilePath;
        centralAccounts.dirty = previousDirty;
        await fs.rm(directory, { recursive: true, force: true });
    }
});
