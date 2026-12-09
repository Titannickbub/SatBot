const centralAccountsStore = require("../functions/centralAccounts");

module.exports = {
    name: "trackInteraction",
    description: "Registra a última interação para contas centrais.",
    priority: 20,
    runOn: "all",
    async execute(message) {
        if (!message || !message.platform || !message.userId) return true;

        try {
            const store = (message.functions && message.functions.centralAccounts) || global.centralAccounts || centralAccountsStore;
            if (store && typeof store.getOrCreateByPlatform === "function") {
                const central = await store.getOrCreateByPlatform(message.platform, message.userId, {
                    username: message.username,
                    displayName: message.displayName || message.name || message.username || null
                });
                if (central && typeof store.setLastInteraction === "function") {
                    await store.setLastInteraction(central.id, new Date().toISOString());
                }
            }
        } catch (err) {
            console.error("[TRACK_INTERACTION] Erro ao atualizar interação:", err);
        }

        return true;
    }
};
