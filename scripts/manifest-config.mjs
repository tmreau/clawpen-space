// Vérifie que `openclaw plugins build` a bien écrit le schéma de configuration (src/config-schema.ts)
// dans openclaw.plugin.json. Échoue sinon : la Gateway refuserait la configuration des familles.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const { CONFIG_JSON_SCHEMA } = await import(join(root, "dist", "config-schema.js"));
const manifest = JSON.parse(readFileSync(join(root, "openclaw.plugin.json"), "utf8"));
if (JSON.stringify(manifest.configSchema) !== JSON.stringify(CONFIG_JSON_SCHEMA)) {
  console.error("manifest-config: openclaw.plugin.json ne contient pas le schéma de configuration attendu");
  process.exit(1);
}
console.log("manifest-config: schéma de configuration présent dans openclaw.plugin.json");
