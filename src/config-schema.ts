// Configuration du plugin (plugins.entries.clawpen-space.config) : familles d'agents et étages.
// Fichier sans dépendance : partagé par le backend (validation, opération « layout »),
// la page du Control UI et le script qui écrit le schéma dans openclaw.plugin.json.

export const MAX_POLES_PER_FLOOR = 6;

export type FamilyConfig = {
  /** Identifiant stable de la famille (ex. « makeorg »). */
  id: string;
  /** Nom affiché sur l'étage (ex. « Make.org »). */
  label: string;
  /** Préfixe d'id des agents de la famille (ex. « make- »). */
  prefix: string;
  /** Emoji affiché devant le nom de l'étage. */
  emoji: string;
  /** Fragments de chemin : une session de développement qui travaille dans l'un d'eux relève de la famille. */
  paths: string[];
  /** Pôles par étage pour cette famille (pôle dev compris). */
  polesPerFloor: number;
};

export type OpenSpaceConfig = {
  /** Titre de la page ; vide : « <nom de l'agent par défaut> Corp ». */
  title: string;
  /** Pôles par étage par défaut (pôle dev compris), de 1 à 6. */
  polesPerFloor: number;
  /** Nom de l'étage des agents sans famille (+1). */
  openSpaceLabel: string;
  /** Familles d'agents, une par étage (ou plus si elle déborde), dans l'ordre des étages. */
  families: FamilyConfig[];
};

const poles = {
  type: "integer",
  minimum: 1,
  maximum: MAX_POLES_PER_FLOOR,
} as const;

/** Schéma JSON de la configuration (écrit tel quel dans openclaw.plugin.json). */
export const CONFIG_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    title: {
      type: "string",
      maxLength: 60,
      description: "Titre de la page. Par défaut : le nom de l'agent par défaut suivi de « Corp » (ex. « Whisky Corp »).",
    },
    polesPerFloor: {
      ...poles,
      default: MAX_POLES_PER_FLOOR,
      description: "Nombre de pôles par étage, pôle dev compris (1 à 6). La direction a toujours un seul pôle, au RDC.",
    },
    openSpaceLabel: {
      type: "string",
      minLength: 1,
      maxLength: 40,
      default: "Open Space",
      description: "Nom de l'étage des agents sans famille (+1).",
    },
    families: {
      type: "array",
      maxItems: 12,
      default: [],
      description: "Familles d'agents. Chaque famille a son étage (+2, +3…, dans cet ordre), avec son propre pôle dev.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "prefix"],
        properties: {
          id: { type: "string", pattern: "^[a-z0-9][a-z0-9_-]{0,31}$", description: "Identifiant de la famille (ex. makeorg)." },
          label: { type: "string", minLength: 1, maxLength: 40, description: "Nom de l'étage (ex. Make.org). Par défaut : l'id." },
          prefix: { type: "string", minLength: 1, maxLength: 32, description: "Préfixe d'id des agents de la famille (ex. make-)." },
          emoji: { type: "string", maxLength: 16, description: "Emoji de l'étage." },
          paths: {
            type: "array",
            maxItems: 8,
            items: { type: "string", minLength: 2, maxLength: 200 },
            description: "Fragments de chemin (ex. /Workspace/makeorg) : le travail de développement fait dans ces dossiers va au pôle dev de la famille.",
          },
          polesPerFloor: { ...poles, description: "Pôles par étage pour cette famille (remplace la valeur globale)." },
        },
      },
    },
  },
} as const;

export const DEFAULT_CONFIG: OpenSpaceConfig = { title: "", polesPerFloor: MAX_POLES_PER_FLOOR, openSpaceLabel: "Open Space", families: [] };

const int = (v: unknown, d: number) => (typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= MAX_POLES_PER_FLOOR ? v : d);
const text = (v: unknown, d: string, max = 40) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : d);

/** Configuration complète à partir d'une valeur brute (tolérante : ignore ce qui est invalide). */
export function normalizeConfig(raw: unknown): OpenSpaceConfig {
  const r = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const polesPerFloor = int(r.polesPerFloor, MAX_POLES_PER_FLOOR);
  const families: FamilyConfig[] = [];
  const seen = new Set<string>();
  for (const f of Array.isArray(r.families) ? r.families : []) {
    if (!f || typeof f !== "object") continue;
    const o = f as Record<string, unknown>;
    const id = typeof o.id === "string" ? o.id.trim().toLowerCase() : "";
    const prefix = typeof o.prefix === "string" ? o.prefix.trim().toLowerCase() : "";
    if (!/^[a-z0-9][a-z0-9_-]{0,31}$/.test(id) || !prefix || seen.has(id) || id === "open" || id === "lobby") continue;
    seen.add(id);
    families.push({
      id,
      label: text(o.label, id),
      prefix,
      emoji: text(o.emoji, "", 16),
      paths: (Array.isArray(o.paths) ? o.paths : []).filter((p): p is string => typeof p === "string" && p.trim().length >= 2).map((p) => p.trim()).slice(0, 8),
      polesPerFloor: int(o.polesPerFloor, polesPerFloor),
    });
  }
  return { title: typeof r.title === "string" ? r.title.trim().slice(0, 60) : "", polesPerFloor, openSpaceLabel: text(r.openSpaceLabel, DEFAULT_CONFIG.openSpaceLabel), families };
}
