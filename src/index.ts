import { Type } from "typebox";
import { defineFeatureContract } from "openclaw/plugin-sdk/feature-contract";
import { defineFeaturePlugin } from "openclaw/plugin-sdk/feature-plugin";
import { buildJsonPluginConfigSchema } from "openclaw/plugin-sdk/plugin-entry";
import { CONFIG_JSON_SCHEMA, MAX_POLES_PER_FLOOR, normalizeConfig } from "./config-schema.js";

const Poles = Type.Integer({ minimum: 1, maximum: MAX_POLES_PER_FLOOR });

// Une seule opération, en lecture : la page lit la configuration des familles et des étages.
export const contract = defineFeatureContract({
  pluginId: "clawpen-space",
  operations: {
    layout: {
      kind: "query",
      description: "Configuration de l'immeuble Open Space : titre, pôles par étage et familles d'agents.",
      input: Type.Object({}, { additionalProperties: false }),
      output: Type.Object({
        title: Type.String({ maxLength: 60 }),
        polesPerFloor: Poles,
        openSpaceLabel: Type.String({ maxLength: 40 }),
        families: Type.Array(Type.Object({
          id: Type.String({ maxLength: 32 }),
          label: Type.String({ maxLength: 40 }),
          prefix: Type.String({ maxLength: 32 }),
          emoji: Type.String({ maxLength: 16 }),
          paths: Type.Array(Type.String({ maxLength: 200 }), { maxItems: 8 }),
          polesPerFloor: Poles,
        }, { additionalProperties: false }), { maxItems: 12 }),
      }, { additionalProperties: false }),
    },
  },
  events: {},
});

const plugin = defineFeaturePlugin({
  contract,
  name: "Open Space",
  description: "Vue « open-space » en temps réel des agents et de leurs sessions, avec les liens d'invocation entre sessions.",
  setup: (api) => ({
    // Relu à chaque appel : une modification de la config est prise en compte sans réinstaller.
    layout: (_input, context) => normalizeConfig(context.api.pluginConfig ?? api.pluginConfig),
  }),
});

// defineFeaturePlugin n'accepte pas de schéma de configuration : on remplace le schéma vide par défaut,
// sinon la Gateway refuserait toute configuration (« config must be empty »).
// Les métadonnées lues par `openclaw plugins build` (rangées sous une clé symbole par le SDK) reçoivent
// le même schéma, pour qu'il soit écrit dans openclaw.plugin.json ; scripts/manifest-config.mjs vérifie le résultat.
const configSchema = buildJsonPluginConfigSchema(CONFIG_JSON_SCHEMA as unknown as Parameters<typeof buildJsonPluginConfigSchema>[0]);
Object.defineProperty(plugin, "configSchema", { get: () => configSchema, enumerable: true, configurable: true });
for (const key of Object.getOwnPropertySymbols(plugin)) {
  const meta = (plugin as unknown as Record<symbol, unknown>)[key];
  if (meta && typeof meta === "object" && "configSchema" in meta) (meta as { configSchema: unknown }).configSchema = CONFIG_JSON_SCHEMA;
}

export default plugin;
