import { defineFeatureContract } from "openclaw/plugin-sdk/feature-contract";
import { defineFeaturePlugin } from "openclaw/plugin-sdk/feature-plugin";
// Aucune opération côté serveur : la page native lit agents et sessions via l'hôte.
export const contract = defineFeatureContract({
    pluginId: "make-open-space",
    operations: {},
    events: {},
});
export default defineFeaturePlugin({
    contract,
    name: "Open space",
    description: "Vue « open-space » en temps réel des agents et de leurs sessions, avec les liens d'invocation entre sessions.",
    setup: () => ({}),
});
