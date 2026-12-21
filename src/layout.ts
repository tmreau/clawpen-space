// Disposition de l'immeuble : étages, pôles et couleurs, calculés à partir des agents, des sessions
// et de la configuration des familles. Logique pure (sans DOM), partagée par la vue hôtel et la vue du haut.
//
// - RDC (étage 0) : la direction (agent par défaut, un seul pôle) et la salle de détente.
// - +1 : l'open space des agents sans famille, avec un pôle dev (agent « dev », sinon pôle générique).
// - +2, +3… : un étage par famille configurée (dans l'ordre de la config), avec son propre pôle dev
//   (agent « <préfixe>dev », ex. make-dev). Un groupe qui dépasse son nombre de pôles par étage
//   continue à l'étage suivant.

import { DEFAULT_CONFIG, type OpenSpaceConfig } from "./config-schema.js";

export const DEV_COLOR = "#22c55e";
export const DIRECTOR_COLOR = "#e3b341";
const AGENT_COLORS = ["#3d7bfd", "#ec4899", "#9b51e0", "#e5484d", "#12a5b8", "#f08c2e", "#7c8b2a", "#c2410c"];

export const LOBBY = "lobby";
export const OPEN = "open";

export type LayoutAgent = { id: string; name: string; emoji: string };
export type LayoutSession = { key: string; agentId: string; role: "main" | "sub" | "cron"; dev?: boolean; cwd?: string | null };

export type FloorInfo = {
  /** Numéro d'étage : 0 = RDC. */
  n: number;
  group: string;
  label: string;
  emoji: string;
  lobby: boolean;
  /** L'emplacement 1 de cet étage est le pôle dev du groupe. */
  devSlot: boolean;
  /** Emplacements utilisés (1..slots) sur un étage de travail. */
  slots: number;
};

export type PoleInfo = {
  key: string;
  floor: number;
  /** 0 = bureau de direction (RDC) ; 1..6 = îlots d'un étage de travail. */
  slot: number;
  group: string;
  /** Agent titulaire ; null pour un pôle dev générique (aucun agent dev dans le groupe). */
  agentId: string | null;
  director: boolean;
  dev: boolean;
  color: string;
  name: string;
  emoji: string;
};

export type Layout = {
  directorId: string;
  floors: FloorInfo[];
  poles: PoleInfo[];
  poleOfAgent: Map<string, PoleInfo>;
  groupOfAgent: Map<string, string>;
  colorOfAgent: Map<string, string>;
  /** Pôle d'une session : pôle dev de son groupe pour le développement, sinon le pôle de son agent. */
  poleOfSession: (s: LayoutSession) => PoleInfo | null;
  /** Clé de pièce pour la vue du haut : id d'agent, ou « __dev:<groupe> » pour un pôle dev générique. */
  roomOf: (p: PoleInfo) => string;
};

const DEV_ID = /(^|[-_])dev$/i;

/** Nom d'un étage tel qu'affiché : « RDC », « +1 »… */
export const floorName = (n: number) => (n === 0 ? "RDC" : `+${n}`);

export function computeLayout(
  agents: readonly LayoutAgent[],
  sessions: readonly LayoutSession[],
  directorHint: string | null,
  config: OpenSpaceConfig = DEFAULT_CONFIG,
): Layout {
  const byId = new Map<string, LayoutAgent>();
  for (const a of agents) byId.set(a.id, a);
  for (const s of sessions) if (!byId.has(s.agentId)) byId.set(s.agentId, { id: s.agentId, name: s.agentId, emoji: "" });
  const ids = [...byId.keys()];
  const directorId = directorHint && byId.has(directorHint) ? directorHint : byId.has("main") ? "main" : ids[0] ?? "main";

  // Familles par préfixe le plus long d'abord (make-ops-x ira chez « make-ops- » avant « make- »).
  const fams = [...config.families].sort((a, b) => b.prefix.length - a.prefix.length);
  const familyOfId = (id: string) => fams.find((f) => id.toLowerCase().startsWith(f.prefix))?.id ?? null;

  const groupOfAgent = new Map<string, string>();
  const members = new Map<string, string[]>([[OPEN, []], ...config.families.map((f) => [f.id, []] as [string, string[]])]);
  for (const id of ids) {
    if (id === directorId) { groupOfAgent.set(id, LOBBY); continue; }
    const g = familyOfId(id) ?? OPEN;
    groupOfAgent.set(id, g);
    members.get(g)!.push(id);
  }

  // Agent dev de chaque groupe : « dev » pour l'open space, « <préfixe>dev » pour une famille.
  const devAgent = new Map<string, string | null>();
  for (const [g, list] of members) {
    const fam = config.families.find((f) => f.id === g);
    const exact = fam ? `${fam.prefix}dev` : "dev";
    devAgent.set(g, list.find((id) => id.toLowerCase() === exact) ?? list.find((id) => DEV_ID.test(id)) ?? null);
  }

  const floors: FloorInfo[] = [{ n: 0, group: LOBBY, label: "Direction & Détente", emoji: "", lobby: true, devSlot: false, slots: 0 }];
  const poles: PoleInfo[] = [];
  const poleOfAgent = new Map<string, PoleInfo>();
  const colorOfAgent = new Map<string, string>();
  let colorIx = 0;

  const dir = byId.get(directorId);
  const dirPole: PoleInfo = { key: "0:0", floor: 0, slot: 0, group: LOBBY, agentId: directorId, director: true, dev: false, color: DIRECTOR_COLOR, name: dir?.name ?? directorId, emoji: dir?.emoji ?? "" };
  poles.push(dirPole);
  poleOfAgent.set(directorId, dirPole);
  colorOfAgent.set(directorId, DIRECTOR_COLOR);

  const devPoleOfGroup = new Map<string, PoleInfo>();
  const groups: { id: string; label: string; emoji: string; per: number }[] = [
    { id: OPEN, label: config.openSpaceLabel, emoji: "", per: config.polesPerFloor },
    ...config.families.map((f) => ({ id: f.id, label: f.label, emoji: f.emoji, per: f.polesPerFloor })),
  ];
  for (const g of groups) {
    const dev = devAgent.get(g.id) ?? null;
    const queue = members.get(g.id)!.filter((id) => id !== dev);
    let part = 0;
    // Premier étage du groupe : pôle dev à l'emplacement 1, puis les agents.
    do {
      const n = floors.length;
      const first = part === 0;
      const slots = g.per;
      const floor: FloorInfo = { n, group: g.id, label: part ? `${g.label} (${part + 1})` : g.label, emoji: g.emoji, lobby: false, devSlot: first, slots };
      floors.push(floor);
      let slot = 1;
      if (first) {
        const a = dev ? byId.get(dev) : undefined;
        const p: PoleInfo = { key: `${n}:1`, floor: n, slot: 1, group: g.id, agentId: dev, director: false, dev: true, color: DEV_COLOR, name: a?.name ?? "Pôle dev", emoji: a?.emoji ?? "" };
        poles.push(p);
        devPoleOfGroup.set(g.id, p);
        if (dev) { poleOfAgent.set(dev, p); colorOfAgent.set(dev, DEV_COLOR); }
        slot = 2;
      }
      for (; slot <= slots && queue.length; slot++) {
        const id = queue.shift()!;
        const a = byId.get(id)!;
        const color = AGENT_COLORS[colorIx++ % AGENT_COLORS.length]!;
        const p: PoleInfo = { key: `${n}:${slot}`, floor: n, slot, group: g.id, agentId: id, director: false, dev: false, color, name: a.name, emoji: a.emoji };
        poles.push(p);
        poleOfAgent.set(id, p);
        colorOfAgent.set(id, color);
      }
      part++;
    } while (queue.length);
  }

  const familyOfPath = (cwd: string | null | undefined) => {
    if (!cwd) return null;
    for (const f of config.families) if (f.paths.some((frag) => cwd.includes(frag))) return f.id;
    return null;
  };
  /** Groupe d'une session de développement : celui de sa famille, sinon d'après son dossier, sinon l'open space. */
  const devGroupOf = (s: LayoutSession) => {
    const g = groupOfAgent.get(s.agentId);
    if (g && g !== LOBBY && g !== OPEN) return g;
    return familyOfPath(s.cwd) ?? OPEN;
  };

  return {
    directorId,
    floors,
    poles,
    poleOfAgent,
    groupOfAgent,
    colorOfAgent,
    poleOfSession: (s) => (s.dev && s.role !== "cron" ? devPoleOfGroup.get(devGroupOf(s)) ?? null : poleOfAgent.get(s.agentId) ?? null),
    roomOf: (p) => p.agentId ?? `__dev:${p.group}`,
  };
}
