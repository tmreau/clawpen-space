// Vue « hôtel » isométrique façon Habbo Hotel : un open space de startup, un bureau de direction vitré
// et un îlot de bureaux par pôle d'agent. Les sessions invoquées (spawnedBy) entrent par la porte et
// vont s'asseoir à leur bureau. L'immeuble a plusieurs étages reliés par un ascenseur : la direction et la
// détente au RDC, l'open space au +1, un étage par famille d'agents ensuite (voir layout.ts).
import { DEV_COLOR, floorName } from "./layout.js";
const NS = "http://www.w3.org/2000/svg";
const HW = 16;
const HH = 8;
// RDC : direction + salle de détente (bande compacte). Étages de travail : salle carrée, allée centrale
// dans l'axe de l'ascenseur, 3 îlots de chaque côté.
const LOBBY_W = 30;
const LOBBY_D = 8;
const WORK_W = 15;
const WORK_D = 17;
const GD = Math.max(LOBBY_D, WORK_D); // repère commun de projection
const WALL = 72;
const OX = GD * HW + 20;
const OY = WALL + 34;
const SPEED = 3.2;
const PX = 1.3; // taille d'un pixel de personnage
const DESK_H = 12;
const SEATS_PER_POLE = 6;
const OUTLINE = "rgba(28,22,18,.6)";
const STORE_KEY = "clawpen-space:hotel-hidden";
// Circulation : porte d'entrée sur le mur du fond, couloirs, porte du bureau de direction.
const DOOR_X = 13.5;
const ENTRY = { x: DOOR_X, y: 0.5 };
const OUTSIDE = { x: DOOR_X, y: -0.7 };
const OFFICE_ROW = 6.5; // couloir intérieur du bureau de direction (passe par la porte vitrée)
// Ascenseur sur le mur du fond : à gauche de la porte d'entrée au RDC, dans l'axe de l'allée centrale aux étages.
const LOBBY_ELEV_X = 11.9;
const WORK_ELEV_X = WORK_W / 2;
const elevX = (floor) => (floor === 0 ? LOBBY_ELEV_X : WORK_ELEV_X);
const elevAt = (floor) => ({ x: elevX(floor), y: 0.6 });
const elevIn = (floor) => ({ x: elevX(floor), y: -0.6 });
const RIDE_BASE = 0.7; // durée d'un trajet en ascenseur (s), plus RIDE_PER_FLOOR par étage
const RIDE_PER_FLOOR = 0.35;
const FLOOR_KEY = "clawpen-space:hotel-floor";
const HAIRS = ["#3b2a20", "#1d1d1d", "#a0622d", "#e0b866", "#6d4c41", "#b8b8b8", "#c0392b", "#2d5bd1"];
const PANTS = ["#33415c", "#2c3e50", "#4a3b2a", "#5b6170", "#1f2933"];
const SKINS = ["#f6d2b5", "#ecb78f", "#cf9466", "#9a6141", "#6e4430"];
const STATE_COLOR = { work: "#2fbf71", wait: "#f0b429", block: "#e5484d", idle: "#8a96a3" };
const STATE_LABEL = { work: "au travail", wait: "en attente", block: "bloquée", idle: "en pause" };
const BUBBLE = { work: "…", wait: "?", block: "!", idle: "zZ" };
// Îlots : 4 tuiles de large (chaises, 2 bureaux, chaises) × 3 de profondeur.
const POLES = [
    { idx: 0, ox: 2, oy: 2, director: true, aisle: OFFICE_ROW },
    { idx: 1, ox: 2, oy: 3, director: false, aisle: 0, dev: true }, // pôle dev : à gauche, près de l'ascenseur et du tableau blanc
    { idx: 2, ox: 9, oy: 3, director: false, aisle: 0 },
    { idx: 3, ox: 2, oy: 8, director: false, aisle: 0 },
    { idx: 4, ox: 9, oy: 8, director: false, aisle: 0 },
    { idx: 5, ox: 2, oy: 13, director: false, aisle: 0 },
    { idx: 6, ox: 9, oy: 13, director: false, aisle: 0 },
];
function seatsOf(p) {
    const out = [];
    for (let k = 0; k < 3; k++) {
        out.push({ pole: p.idx, i: out.length, tile: { x: p.ox, y: p.oy + k }, desk: { x: p.ox + 1, y: p.oy + k }, face: "px" });
        out.push({ pole: p.idx, i: out.length, tile: { x: p.ox + 3, y: p.oy + k }, desk: { x: p.ox + 2, y: p.oy + k }, face: "nx" });
    }
    return out;
}
const SEATS = POLES.map(seatsOf);
const makeGrid = (w, d, wall = () => false) => ({ w, d, blocked: new Uint8Array(w * d), tcost: new Float32Array(w * d).fill(1), wall });
const inside = (gr, x, y) => x >= 0 && y >= 0 && x < gr.w && y < gr.d;
function blockRect(gr, x0, y0, x1, y1, c = 0) {
    for (let x = Math.floor(x0 + 0.02); x <= Math.floor(x1 - 0.02); x++) {
        for (let y = Math.floor(y0 + 0.02); y <= Math.floor(y1 - 0.02); y++) {
            if (!inside(gr, x, y))
                continue;
            if (c)
                gr.tcost[y * gr.w + x] = Math.max(gr.tcost[y * gr.w + x], c);
            else
                gr.blocked[y * gr.w + x] = 1;
        }
    }
}
/** RDC : cloison vitrée du bureau de direction en x = 9, porte en y = 6. */
const LOBBY_G = makeGrid(LOBBY_W, LOBBY_D, (ax, ay, bx, by) => ay === by && Math.min(ax, bx) === 8 && Math.max(ax, bx) === 9 && ay !== 6);
const WORK_G = makeGrid(WORK_W, WORK_D);
const gridOf = (floor) => (floor === 0 ? LOBBY_G : WORK_G);
function astar(gr, sx0, sy0, gx, gy) {
    const W = gr.w, N = gr.w * gr.d, start = sy0 * W + sx0, goal = gy * W + gx;
    const { blocked, tcost, wall } = gr;
    const g = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), done = new Uint8Array(N);
    const open = [start];
    g[start] = 0;
    const hfn = (i) => { const dx = Math.abs((i % W) - gx), dy = Math.abs(Math.floor(i / W) - gy); return Math.max(dx, dy) + 0.41 * Math.min(dx, dy); };
    while (open.length) {
        let bi = 0;
        for (let k = 1; k < open.length; k++)
            if (g[open[k]] + hfn(open[k]) < g[open[bi]] + hfn(open[bi]))
                bi = k;
        const cur = open.splice(bi, 1)[0];
        if (cur === goal)
            break;
        if (done[cur])
            continue;
        done[cur] = 1;
        const cx = cur % W, cy = Math.floor(cur / W);
        for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
                if (!dx && !dy)
                    continue;
                const nx = cx + dx, ny = cy + dy;
                if (!inside(gr, nx, ny))
                    continue;
                const ni = ny * W + nx;
                if (blocked[ni] && ni !== goal)
                    continue;
                if (dx && dy) {
                    // Pas de diagonale qui coupe un coin d'obstacle ou une cloison.
                    if (blocked[cy * W + nx] || blocked[ny * W + cx])
                        continue;
                    if (wall(cx, cy, nx, cy) || wall(nx, cy, nx, ny) || wall(cx, cy, cx, ny) || wall(cx, ny, nx, ny))
                        continue;
                }
                else if (wall(cx, cy, nx, ny))
                    continue;
                const ng = g[cur] + (dx && dy ? 1.41 : 1) * tcost[ni];
                if (ng < g[ni]) {
                    g[ni] = ng;
                    from[ni] = cur;
                    open.push(ni);
                }
            }
        }
    }
    if (from[goal] === -1 && goal !== start)
        return null;
    const out = [];
    for (let c = goal; c !== start && c !== -1; c = from[c])
        out.push({ x: (c % W) + 0.5, y: Math.floor(c / W) + 0.5 });
    return out.reverse();
}
const tileOf = (gr, p) => ({ x: Math.min(gr.w - 1, Math.max(0, Math.floor(p.x))), y: Math.min(gr.d - 1, Math.max(0, Math.floor(p.y))) });
/** Chemin de `from` jusqu'au point `to` (dernier point exact) sur la grille d'un étage. */
function route(gr, from, to) {
    const a = tileOf(gr, from), b = tileOf(gr, to);
    if (a.x === b.x && a.y === b.y)
        return [to];
    const r = astar(gr, a.x, a.y, b.x, b.y);
    if (r) {
        r.pop();
        return [...r, to];
    }
    // Place enclavée dans le mobilier (canapé, tabouret) : chemin jusqu'à la case libre la plus proche, puis le dernier pas.
    const near = [];
    for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
            const x = b.x + dx, y = b.y + dy;
            if ((dx || dy) && inside(gr, x, y) && !gr.blocked[y * gr.w + x])
                near.push({ x, y, dist: Math.hypot(dx, dy) });
        }
    near.sort((m, n) => m.dist - n.dist);
    for (const n of near) {
        const q = n.x === a.x && n.y === a.y ? [] : astar(gr, a.x, a.y, n.x, n.y);
        if (q)
            return [...q, to];
    }
    return [to];
}
// Obstacles : bureaux des îlots (les chaises restent franchissables mais coûteuses).
for (const p of POLES) {
    const gr = p.director ? LOBBY_G : WORK_G;
    blockRect(gr, p.ox + 1, p.oy, p.ox + 3, p.oy + 3);
    blockRect(gr, p.ox, p.oy, p.ox + 1, p.oy + 3, 4);
    blockRect(gr, p.ox + 3, p.oy, p.ox + 4, p.oy + 3, 4);
}
// Obstacles : mobilier (mêmes emprises que le décor dessiné dans mountHotel).
for (const r of [
    // Bureau de direction.
    [5.6, 0, 8.6, 0.55], [0, 0, 1, 1], [8, 7, 9, 8], [0.05, 4.2, 1, 5.2], [7.2, 1.1, 8.2, 2.1], [0.05, 5.3, 0.95, 7.3], [7.3, 4.2, 8.3, 5.1],
    // Entrée (fontaine à eau ; l'ascenseur est dans le mur).
    [10.45, 0.35, 10.95, 0.85],
    // Coin bar, près de la porte d'entrée.
    [15.2, 0, 20.6, 1], [16.25, 1.75, 16.65, 2.15], [17.45, 1.75, 17.85, 2.15], [18.65, 1.75, 19.05, 2.15], [21.1, 0.25, 21.9, 1.05], [20.7, 2.5, 21.1, 2.9],
    // Salon Club, dans l'angle du fond.
    [23.6, 0.2, 25.6, 1.1], [26.1, 0.2, 27.1, 1.1], [27.3, 0.2, 29.3, 1.1], [22.4, 1.5, 23.3, 3.5],
    [22.4, 0.4, 22.8, 0.8], [29.4, 1.9, 29.8, 2.3], [29.1, 3.4, 30, 4.4],
    // Jeux.
    [16.0, 4.4, 19.0, 6.0], [24.0, 6.0, 26.0, 7.0], [29.3, 5.3, 29.7, 5.7],
])
    blockRect(LOBBY_G, r[0], r[1], r[2], r[3]);
// Mobilier bas du salon (table basse, coussins) : franchissable mais coûteux, pour ne pas enclaver les canapés.
for (const r of [[24.2, 1.8, 26.2, 3.2], [26.65, 1.95, 27.35, 2.65], [26.75, 3.15, 27.45, 3.85], [24.75, 3.65, 25.45, 4.35]])
    blockRect(LOBBY_G, r[0], r[1], r[2], r[3], 6);
for (const r of [
    // Palier : fontaine, bibliothèque ; baie de serveurs près du pôle dev ; plantes et lampes dans les marges.
    [1.15, 0.35, 1.65, 0.85], [9.4, 0, 12.4, 0.55], [0.1, 2.9, 0.9, 3.7], [14, 0, 15, 1],
    [0, 6.5, 1, 7.5], [14.3, 6.8, 14.7, 7.2], [0, 11.5, 1, 12.5], [14.3, 11.8, 14.7, 12.2], [0, 16, 1, 17], [14, 16, 15, 17],
])
    blockRect(WORK_G, r[0], r[1], r[2], r[3]);
// Spots de la zone de détente (dans l'ordre de préférence) et du bureau de direction.
const LOUNGE = [
    { id: "sofa-a1", pos: { x: 24.1, y: 0.72 }, face: "py", pose: "sit", lift: 9, act: "sofa", floor: 0 },
    { id: "sofa-a2", pos: { x: 25.1, y: 0.72 }, face: "py", pose: "sit", lift: 9, act: "sofa", floor: 0 },
    { id: "pp-1", pos: { x: 15.55, y: 5.2 }, face: "px", pose: "stand", lift: 0, act: "pingpong", floor: 0 },
    { id: "pp-2", pos: { x: 19.45, y: 5.2 }, face: "nx", pose: "stand", lift: 0, act: "pingpong", floor: 0 },
    { id: "bar-1", pos: { x: 16.45, y: 1.95 }, face: "ny", pose: "sit", lift: 12, act: "bar", floor: 0 },
    { id: "sofa-b1", pos: { x: 22.95, y: 2.0 }, face: "px", pose: "sit", lift: 9, act: "sofa", floor: 0 },
    { id: "bf-1", pos: { x: 25.0, y: 5.65 }, face: "py", pose: "stand", lift: 0, act: "babyfoot", floor: 0 },
    { id: "bf-2", pos: { x: 25.0, y: 7.45 }, face: "ny", pose: "stand", lift: 0, act: "babyfoot", floor: 0 },
    { id: "arm-1", pos: { x: 26.6, y: 0.72 }, face: "py", pose: "sit", lift: 9, act: "sofa", floor: 0 },
    { id: "bar-2", pos: { x: 17.65, y: 1.95 }, face: "ny", pose: "sit", lift: 12, act: "bar", floor: 0 },
    { id: "sofa-b2", pos: { x: 22.95, y: 3.0 }, face: "px", pose: "sit", lift: 9, act: "sofa", floor: 0 },
    { id: "pil-1", pos: { x: 27.0, y: 2.3 }, face: "nx", pose: "sit", lift: 3, act: "pillow", floor: 0 },
    { id: "sofa-c1", pos: { x: 27.8, y: 0.72 }, face: "py", pose: "sit", lift: 9, act: "sofa", floor: 0 },
    { id: "bar-3", pos: { x: 18.85, y: 1.95 }, face: "ny", pose: "sit", lift: 12, act: "bar", floor: 0 },
    { id: "ice", pos: { x: 21.5, y: 1.5 }, face: "ny", pose: "stand", lift: 0, act: "snack", floor: 0 },
    { id: "sofa-c2", pos: { x: 28.8, y: 0.72 }, face: "py", pose: "sit", lift: 9, act: "sofa", floor: 0 },
    { id: "pil-2", pos: { x: 27.1, y: 3.5 }, face: "nx", pose: "sit", lift: 3, act: "pillow", floor: 0 },
    { id: "cooler", pos: { x: 10.7, y: 1.3 }, face: "ny", pose: "stand", lift: 0, act: "snack", floor: 0 },
    { id: "pil-3", pos: { x: 25.1, y: 4.0 }, face: "ny", pose: "sit", lift: 3, act: "pillow", floor: 0 },
];
const OFFICE_LOUNGE = [
    { id: "throne", pos: { x: 7.7, y: 1.75 }, face: "py", pose: "sit", lift: 10, act: "sofa", office: true, floor: 0 },
    { id: "off-sofa1", pos: { x: 0.6, y: 5.8 }, face: "px", pose: "sit", lift: 9, act: "sofa", office: true, floor: 0 },
    { id: "off-sofa2", pos: { x: 0.6, y: 6.8 }, face: "px", pose: "sit", lift: 9, act: "sofa", office: true, floor: 0 },
    { id: "off-arm", pos: { x: 7.8, y: 4.72 }, face: "py", pose: "sit", lift: 9, act: "sofa", office: true, floor: 0 },
];
const deskCache = new Map();
/** Bureaux d'un pôle : îlot `slot` de l'étage `floor` (clé de pôle « étage:emplacement »). */
function deskSpots(floor, slot) {
    const key = `${floor}:${slot}`;
    let list = deskCache.get(key);
    if (!list) {
        list = SEATS[slot].map((st) => ({
            id: `desk-${floor}-${slot}-${st.i}`, pos: { x: st.tile.x + 0.5, y: st.tile.y + 0.5 }, face: st.face, pose: "sit", lift: 8, act: "desk", floor, pole: key, seat: st.i,
        }));
        deskCache.set(key, list);
    }
    return list;
}
const sx = (x, y) => (x - y) * HW + OX;
const sy = (x, y) => (x + y) * HH + OY;
const at = (x, y, up = 0) => [sx(x, y), sy(x, y) - up];
function hash(input) {
    let h = 0;
    for (let i = 0; i < input.length; i++)
        h = (h * 31 + input.charCodeAt(i)) | 0;
    return Math.abs(h);
}
function sv(tag, attrs = {}) {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs))
        e.setAttribute(k, String(v));
    return e;
}
function poly(pts, attrs = {}) {
    return sv("polygon", { points: pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" "), ...attrs });
}
function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const c = (v) => Math.max(0, Math.min(255, Math.round(f >= 1 ? v + (255 - v) * (f - 1) : v * f)));
    return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => c(v).toString(16).padStart(2, "0")).join("")}`;
}
/** Boîte isométrique façon Habbo : 3 faces ombrées et contour sombre. */
function box(x0, y0, x1, y1, h, z, color, g = sv("g"), opts = {}) {
    const st = { stroke: opts.stroke ?? OUTLINE, "stroke-width": 0.9, "stroke-linejoin": "round" };
    g.append(poly([at(x0, y1, z), at(x1, y1, z), at(x1, y1, z + h), at(x0, y1, z + h)], { fill: shade(color, 0.82), ...st }), poly([at(x1, y0, z), at(x1, y1, z), at(x1, y1, z + h), at(x1, y0, z + h)], { fill: shade(color, 0.66), ...st }), poly([at(x0, y0, z + h), at(x1, y0, z + h), at(x1, y1, z + h), at(x0, y1, z + h)], { fill: opts.top ?? color, ...st }));
    return g;
}
function flat(x0, y0, x1, y1, fill, attrs = {}) {
    return poly([at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)], { fill, ...attrs });
}
// ---------- Personnages façon Habbo (grille 13 × 25, contour automatique) ----------
const HAIR_F = [
    ["....HHHHH....", "...HHHHHHH...", "..HHHHHHHHH..", "..HHHHHHHHH..", "..HSSSSSSSH.."], // court
    ["..H.HH.HH.H..", "..HHHHHHHHH..", "..HHHHHHHHH..", "..HHHHHHHHH..", "..HSSSSSSSH.."], // en pics
    ["....HHHHH....", "...HHHHHHH...", "..HHHHHHHHH..", "..HHHHHHHHH..", "..HHSSSSSHH.."], // long (côtés)
    ["....YYYYY....", "...YYYYYYY...", "..YYYYYYYYY..", "..YYYYYYYYYYY", "..HSSSSSSSH.."], // casquette
    [".....HHH.....", "....HHHHH....", "..HHHHHHHHH..", "..HHHHHHHHH..", "..HSSSSSSSH.."], // chignon
];
const FACE = ["..SSSSSSSSS..", "..SSESSSESS..", "..SSESSSESS..", "..SSSSSSSSS..", "..SSSMMMSSS..", "...SSSSSSS..."];
const FACE_LONG = ["..HSSSSSSSH..", "..HSESSSESH..", "..HSESSSESH..", "..HSSSSSSSH..", "..HSSMMMSSH..", "..HHSSSSSHH.."];
const BACK_HEAD = ["....HHHHH....", "...HHHHHHH...", "..HHHHHHHHH..", "..HHHHHHHHH..", "..HHHHHHHHH..", "..HHHHHHHHH..", "..HHHHHHHHH..", "..HHHHHHHHH..", "..HHHHHHHHH..", "..HHHHHHHHH..", "...SSSSSSS..."];
const ROBOT_F = ["......A......", "....GGGGG....", "...GGGGGGG...", "..GGGGGGGGG..", "..GGGGGGGGG..", "..GVVVVVVVG..", "..GVOVVVOVG..", "..GVVVVVVVG..", "..GGGGGGGGG..", "..GGGLLLGGG..", "...GGGGGGG..."];
const ROBOT_B = ["......A......", "....GGGGG....", "...GGGGGGG...", "..GGGGGGGGG..", "..GGGGGGGGG..", "..GGGGGGGGG..", "..GGGGGGGGG..", "..GGGGGGGGG..", "..GGGGGGGGG..", "..GGGGGGGGG..", "...GGGGGGG..."];
const NECK = ".....SSS.....";
const TORSO_F = ["...BBCTCBB...", "..BBBBTBBBB..", ".ABBBBTBBBBA.", ".ABBBBTBBBBA.", ".ABBBBBBBBBA.", ".ABBBBBBBBBA.", ".hBBBBBBBBBh."];
const TORSO_B = ["...BBBBBBB...", "..BBBBBBBBB..", ".ABBBBBBBBBA.", ".ABBBBBBBBBA.", ".ABBBBBBBBBA.", ".ABBBBBBBBBA.", ".hBBBBBBBBBh."];
const LEGS = {
    stand: ["..PPPPPPPPP..", "..PPPP.PPPP..", "..PPPP.PPPP..", "..PPPP.PPPP..", "..PPPP.PPPP..", "..KKKK.KKKK.."],
    w1: ["..PPPPPPPPP..", "..PPPP.PPPP..", "..PPPP.PPPP..", "..PPPP.PPPP..", "..KKKK.PPPP..", ".......KKKK.."],
    w2: ["..PPPPPPPPP..", "..PPPP.PPPP..", "..PPPP.PPPP..", "..PPPP.PPPP..", "..PPPP.KKKK..", "..KKKK......."],
    sit: ["..PPPPPPPPP..", "..PPPPPPPPP..", "..KKKK.KKKK.."],
};
function avatarRows(look, view, pose) {
    let head;
    if (look.robot)
        head = view === "f" ? ROBOT_F : ROBOT_B;
    else if (view === "b")
        head = look.hairStyle === 3 ? ["....YYYYY....", "...YYYYYYY...", "..YYYYYYYYY..", ...BACK_HEAD.slice(3)] : BACK_HEAD;
    else
        head = [...HAIR_F[look.hairStyle], ...(look.hairStyle === 2 ? FACE_LONG : FACE)];
    if (look.dev && !look.robot) {
        // Casque audio : arceau sur le dessus, oreillettes sur les côtés.
        head = head.map((row, y) => {
            const r = row.split("");
            if (y === 0)
                for (let x = 4; x <= 8; x++)
                    r[x] = "q";
            if (y === 1 || y === 2) {
                r[2] = "q";
                r[10] = "q";
            }
            if (y >= 3 && y <= 7) {
                r[1] = "Q";
                r[2] = "Q";
                r[10] = "Q";
                r[11] = "Q";
            }
            return r.join("");
        });
    }
    return [...head, NECK, ...(view === "f" ? TORSO_F : TORSO_B), ...LEGS[pose]];
}
function drawAvatar(rows, pal, flip) {
    const h = rows.length, w = 13;
    const grid = [];
    for (let y = -1; y <= h; y++) {
        const line = [];
        for (let x = -1; x <= w; x++) {
            const c = rows[y]?.[x];
            line.push(c && c !== "." ? pal[c] ?? null : null);
        }
        grid.push(line);
    }
    // Contour sombre façon Habbo autour de la silhouette.
    const out = grid.map((l) => l.slice());
    for (let y = 0; y < grid.length; y++) {
        for (let x = 0; x < grid[0].length; x++) {
            if (grid[y][x])
                continue;
            if (grid[y - 1]?.[x] || grid[y + 1]?.[x] || grid[y][x - 1] || grid[y][x + 1])
                out[y][x] = "#1d1915";
        }
    }
    const g = sv("g", { "shape-rendering": "crispEdges" });
    const cols = out[0].length;
    out.forEach((line, y) => {
        let x = 0;
        while (x < cols) {
            const c = line[x];
            let n = 1;
            while (x + n < cols && line[x + n] === c)
                n++;
            if (c) {
                const px = flip ? cols - x - n : x;
                g.append(sv("rect", { x: ((px - cols / 2) * PX).toFixed(2), y: ((y - out.length + 1) * PX).toFixed(2), width: (n * PX + 0.05).toFixed(2), height: (PX + 0.05).toFixed(2), fill: c }));
            }
            x += n;
        }
    });
    return g;
}
function viewOf(dir) {
    switch (dir) {
        case "px": return { view: "f", flip: false };
        case "py": return { view: "f", flip: true };
        case "nx": return { view: "b", flip: true };
        default: return { view: "b", flip: false };
    }
}
function plant(x, y, big = false) {
    const g = box(x + 0.3, y + 0.3, x + 0.7, y + 0.7, 9, 0, "#f2f2ee");
    const [cx, cy] = at(x + 0.5, y + 0.5, 9);
    const r = big ? 1.25 : 1;
    const leaf = (dx, dy, rr, c) => sv("circle", { cx: cx + dx * r, cy: cy + dy * r, r: rr * r, fill: c, stroke: OUTLINE, "stroke-width": 0.9 });
    g.append(leaf(0, -8, 8, "#3f8f4a"), leaf(-6, -13, 6, "#4fa85b"), leaf(6, -14, 6, "#4fa85b"), leaf(0, -19, 6, "#62bf6e"));
    if (big)
        g.append(leaf(-3, -25, 5, "#62bf6e"), leaf(4, -24, 4.5, "#73cc7e"));
    return { el: g, d: x + y + 1 };
}
function pingPong(x0, y0) {
    const g = sv("g");
    const x1 = x0 + 3, y1 = y0 + 1.6;
    for (const [lx, ly] of [[x0 + 0.2, y0 + 0.2], [x1 - 0.3, y0 + 0.2], [x0 + 0.2, y1 - 0.3], [x1 - 0.3, y1 - 0.3]])
        box(lx, ly, lx + 0.1, ly + 0.1, 11, 0, "#3b3b3b", g);
    box(x0, y0, x1, y1, 2, 11, "#1f7a4d", g);
    const ym = (y0 + y1) / 2, xm = (x0 + x1) / 2;
    g.append(poly([at(x0 + 0.05, ym, 13.1), at(x1 - 0.05, ym, 13.1)], { stroke: "#fff", "stroke-width": 1, fill: "none" }));
    g.append(poly([at(xm, y0, 13), at(xm, y1, 13), at(xm, y1, 18), at(xm, y0, 18)], { fill: "rgba(255,255,255,.55)", stroke: OUTLINE, "stroke-width": 0.8 }));
    return { el: g, d: xm + ym + 0.5 };
}
function babyfoot(x0, y0) {
    const g = sv("g");
    const x1 = x0 + 2, y1 = y0 + 1;
    box(x0 + 0.1, y0 + 0.1, x0 + 0.25, y1 - 0.1, 9, 0, "#5a3a22", g);
    box(x1 - 0.25, y0 + 0.1, x1 - 0.1, y1 - 0.1, 9, 0, "#5a3a22", g);
    box(x0, y0, x1, y1, 5, 9, "#a0673a", g, { top: "#2e9a55" });
    for (let i = 1; i < 6; i++) {
        const rx = x0 + (i * (x1 - x0)) / 6;
        g.append(poly([at(rx, y0 - 0.2, 15), at(rx, y1 + 0.2, 15)], { stroke: "#cfd5db", "stroke-width": 1.2, fill: "none" }));
    }
    return { el: g, d: x0 + 1 + y0 + 0.5 + 0.5 };
}
function counter(x0, x1) {
    const g = sv("g");
    box(x0, 0, x1, 1, 14, 0, "#f4f1ea", g, { top: "#c7a074" });
    // Machine à café + mugs.
    // Mochamaster (cafetière Habbo).
    box(x0 + 0.4, 0.15, x0 + 1.1, 0.7, 4, 14, "#5a3a22", g);
    box(x0 + 0.45, 0.2, x0 + 0.75, 0.65, 14, 18, "#efe2c6", g);
    box(x0 + 0.4, 0.15, x0 + 1.1, 0.7, 3, 32, "#5a3a22", g);
    box(x0 + 0.8, 0.3, x0 + 1.0, 0.55, 7, 18, "#cfe8f7", g);
    g.append(sv("circle", { cx: at(x0 + 0.6, 0.65, 24)[0], cy: at(x0 + 0.6, 0.65, 24)[1], r: 1.4, fill: "#e5484d" }));
    box(x0 + 1.5, 0.3, x0 + 1.7, 0.5, 4, 14, "#ffffff", g);
    box(x0 + 1.9, 0.35, x0 + 2.1, 0.55, 4, 14, "#3d7bfd", g);
    // Frigo.
    box(x1, 0, x1 + 1, 0.9, 40, 0, "#e9edf1", g);
    g.append(poly([at(x1 + 0.1, 0.9, 25), at(x1 + 0.9, 0.9, 25)], { stroke: OUTLINE, "stroke-width": 0.8, fill: "none" }));
    return { el: g, d: (x0 + x1 + 1) / 2 + 0.5 };
}
function stool(x, y, color) {
    const g = box(x + 0.45, y + 0.45, x + 0.55, y + 0.55, 12, 0, "#8a8f96");
    const [cx, cy] = at(x + 0.5, y + 0.5, 13);
    g.append(sv("ellipse", { cx, cy, rx: 7, ry: 3.5, fill: color, stroke: OUTLINE, "stroke-width": 0.9 }));
    return { el: g, d: x + y + 1 };
}
function waterCooler(x, y) {
    const g = box(x + 0.25, y + 0.25, x + 0.75, y + 0.75, 20, 0, "#eef1f4");
    const [cx, cy] = at(x + 0.5, y + 0.5, 20);
    g.append(sv("rect", { x: cx - 5, y: cy - 14, width: 10, height: 14, rx: 4, fill: "rgba(80,170,255,.75)", stroke: OUTLINE, "stroke-width": 0.9 }));
    return { el: g, d: x + y + 1 };
}
function bookshelf(x0, x1) {
    const g = box(x0, 0.05, x1, 0.55, 38, 0, "#7a4e2d");
    const books = ["#e5484d", "#3d7bfd", "#f0b429", "#22a565", "#9b51e0", "#f2f2ee"];
    for (const shelf of [8, 20, 31]) {
        let x = x0 + 0.08, i = shelf;
        while (x < x1 - 0.12) {
            const w = 0.09 + ((i * 7) % 3) * 0.03;
            g.append(poly([at(x, 0.55, shelf), at(x + w, 0.55, shelf), at(x + w, 0.55, shelf + 7 + (i % 3)), at(x, 0.55, shelf + 7 + (i % 3))], { fill: books[i % books.length], stroke: OUTLINE, "stroke-width": 0.5 }));
            x += w + 0.02;
            i++;
        }
    }
    return { el: g, d: (x0 + x1) / 2 + 0.3 };
}
/** Canapé Club (HC) : cuir capitonné, accoudoirs roulés, clous dorés, pieds en bois. len = nombre de places. */
function hcSofa(x0, y0, len, facing, leather = "#6e3b1f") {
    const g = sv("g");
    const px = facing === "px";
    const x1 = px ? x0 + 0.9 : x0 + len, y1 = px ? y0 + len : y0 + 0.9;
    for (const [fx, fy] of [[x0 + 0.08, y0 + 0.08], [x1 - 0.16, y0 + 0.08], [x0 + 0.08, y1 - 0.16], [x1 - 0.16, y1 - 0.16]])
        box(fx, fy, fx + 0.08, fy + 0.08, 3, 0, "#3a2412", g);
    const bt = 0.28; // épaisseur du dossier
    const arm = 0.2;
    // Dossier capitonné.
    if (px)
        box(x0, y0, x0 + bt, y1, 24, 3, shade(leather, 0.95), g);
    else
        box(x0, y0, x1, y0 + bt, 24, 3, shade(leather, 0.95), g);
    const tuft = (pt) => g.append(sv("circle", { cx: pt[0], cy: pt[1], r: 0.9, fill: shade(leather, 0.55) }));
    const n = len * 3;
    for (let k = 1; k < n; k++) {
        const f = k / n;
        for (const z of [13, 20])
            tuft(px ? at(x0 + bt, y0 + arm + (y1 - y0 - 2 * arm) * f, z) : at(x0 + arm + (x1 - x0 - 2 * arm) * f, y0 + bt, z));
    }
    // Accoudoir du fond.
    if (px)
        box(x0, y0, x1, y0 + arm, 10, 3, leather, g, { top: shade(leather, 1.18) });
    else
        box(x0, y0, x0 + arm, y1, 10, 3, leather, g, { top: shade(leather, 1.18) });
    // Assise : base + coussins (un par place).
    const bx0 = px ? x0 + bt : x0 + arm, by0 = px ? y0 + arm : y0 + bt, bx1 = px ? x1 : x1 - arm, by1 = px ? y1 - arm : y1;
    box(bx0, by0, bx1, by1, 6, 3, shade(leather, 0.9), g);
    for (let k = 0; k < len; k++) {
        const a = k / len, b = (k + 1) / len;
        if (px)
            box(bx0, by0 + (by1 - by0) * a + 0.02, bx1 - 0.02, by0 + (by1 - by0) * b - 0.02, 3, 9, leather, g, { top: shade(leather, 1.12) });
        else
            box(bx0 + (bx1 - bx0) * a + 0.02, by0, bx0 + (bx1 - bx0) * b - 0.02, by1 - 0.02, 3, 9, leather, g, { top: shade(leather, 1.12) });
    }
    // Clous dorés sur la façade.
    for (let k = 0; k <= len * 6; k++) {
        const f = k / (len * 6);
        const p = px ? at(x1, by0 + (by1 - by0) * f, 7.5) : at(bx0 + (bx1 - bx0) * f, y1, 7.5);
        g.append(sv("circle", { cx: p[0], cy: p[1], r: 0.7, fill: "#f2c94c" }));
    }
    // Accoudoir de devant.
    if (px)
        box(x0, y1 - arm, x1, y1, 10, 3, leather, g, { top: shade(leather, 1.18) });
    else
        box(x1 - arm, y0, x1, y1, 10, 3, leather, g, { top: shade(leather, 1.18) });
    return { el: g, d: (x0 + x1) / 2 + (y0 + y1) / 2 };
}
/** Trône (rare Habbo) : cadre doré, velours rouge, couronne. Tourné vers +y. */
function throne(x, y) {
    const g = sv("g");
    const gold = "#e0a823";
    box(x + 0.1, y + 0.05, x + 0.9, y + 0.3, 42, 0, gold, g);
    g.append(poly([at(x + 0.22, y + 0.3, 16), at(x + 0.78, y + 0.3, 16), at(x + 0.78, y + 0.3, 37), at(x + 0.22, y + 0.3, 37)], { fill: "#a3122b", stroke: OUTLINE, "stroke-width": 0.8 }));
    for (const f of [0.22, 0.5, 0.78]) {
        const [cx, cy] = at(x + f, y + 0.3, 42);
        g.append(poly([[cx - 3.5, cy + 1], [cx + 3.5, cy + 1], [cx, cy - 7]], { fill: gold, stroke: OUTLINE, "stroke-width": 0.8 }));
        g.append(sv("circle", { cx, cy: cy - 1.5, r: 1.3, fill: f === 0.5 ? "#3d7bfd" : "#e5484d" }));
    }
    box(x + 0.1, y + 0.3, x + 0.9, y + 0.95, 10, 0, gold, g);
    box(x + 0.18, y + 0.32, x + 0.82, y + 0.9, 3, 10, "#b3122e", g, { top: "#cf1f3d" });
    box(x + 0.06, y + 0.3, x + 0.2, y + 0.95, 7, 10, gold, g);
    box(x + 0.8, y + 0.3, x + 0.94, y + 0.95, 7, 10, gold, g);
    return { el: g, d: x + y + 1.1 };
}
/** Lampe Club (HC) : pied doré, abat-jour crème, halo. */
function hcLamp(x, y) {
    const g = sv("g");
    box(x + 0.3, y + 0.3, x + 0.7, y + 0.7, 3, 0, "#b8901f", g);
    box(x + 0.46, y + 0.46, x + 0.54, y + 0.54, 30, 3, "#e3b341", g);
    const [cx, cy] = at(x + 0.5, y + 0.5, 33);
    g.append(sv("circle", { cx, cy: cy - 6, r: 16, fill: "#fff1a8", opacity: 0.22 }));
    g.append(poly([[cx - 8, cy], [cx + 8, cy], [cx + 5, cy - 12], [cx - 5, cy - 12]], { fill: "#fff3c4", stroke: OUTLINE, "stroke-width": 0.9 }));
    g.append(sv("ellipse", { cx, cy, rx: 8, ry: 2.5, fill: "#f2dc8c", stroke: OUTLINE, "stroke-width": 0.8 }));
    return { el: g, d: x + y + 1 };
}
/** Bonsaï Habbo. */
function bonsai(x, y) {
    const g = box(x + 0.2, y + 0.3, x + 0.8, y + 0.7, 5, 0, "#2d5bd1", sv("g"), { top: "#5a3a22" });
    const [cx, cy] = at(x + 0.5, y + 0.5, 5);
    g.append(sv("path", { d: `M${cx - 1},${cy} q-1,-7 4,-11 q-6,-2 -8,-8`, stroke: "#5a3a22", "stroke-width": 2.2, fill: "none" }));
    for (const [dx, dy, rx] of [[3, -12, 8], [-5, -18, 7], [1, -24, 6]]) {
        g.append(sv("ellipse", { cx: cx + dx, cy: cy + dy, rx, ry: rx * 0.45, fill: "#2f7d3a", stroke: OUTLINE, "stroke-width": 0.8 }));
        g.append(sv("ellipse", { cx: cx + dx - 1, cy: cy + dy - 1, rx: rx * 0.6, ry: rx * 0.22, fill: "#4fa85b" }));
    }
    return { el: g, d: x + y + 1 };
}
/** Ventilateur rare, pales qui tournent. */
function rareFan(x, y, color) {
    const g = sv("g");
    box(x + 0.3, y + 0.3, x + 0.7, y + 0.7, 3, 0, color, g);
    box(x + 0.46, y + 0.46, x + 0.54, y + 0.54, 18, 3, "#c9ced4", g);
    const [cx, cy] = at(x + 0.5, y + 0.5, 28);
    g.append(sv("circle", { cx, cy, r: 9, fill: shade(color, 1.25), stroke: OUTLINE, "stroke-width": 1 }));
    const blades = sv("g", { class: "mos-h-blades" });
    blades.style.transformOrigin = `${cx.toFixed(1)}px ${cy.toFixed(1)}px`;
    for (const a of [0, 120, 240])
        blades.append(sv("ellipse", { cx, cy: cy - 4.2, rx: 2.6, ry: 4.4, fill: color, stroke: OUTLINE, "stroke-width": 0.6, transform: `rotate(${a} ${cx} ${cy})` }));
    g.append(blades, sv("circle", { cx, cy, r: 1.8, fill: "#f2f4f6", stroke: OUTLINE, "stroke-width": 0.6 }));
    return { el: g, d: x + y + 1 };
}
/** Machine à glaces (rare Habbo). */
function iceCream(x, y) {
    const g = box(x + 0.1, y + 0.1, x + 0.9, y + 0.9, 24, 0, "#f7c6d9", sv("g"), { top: "#ffffff" });
    box(x + 0.1, y + 0.1, x + 0.9, y + 0.9, 5, 24, "#e5487f", g);
    for (const [f, c] of [[0.28, "#fff6e0"], [0.5, "#7a4e2d"], [0.72, "#f59ac0"]]) {
        const [cx, cy] = at(x + f, y + 0.9, 10);
        g.append(poly([[cx - 2.5, cy - 3], [cx + 2.5, cy - 3], [cx, cy + 3]], { fill: "#d9a25b", stroke: OUTLINE, "stroke-width": 0.6 }));
        g.append(sv("circle", { cx, cy: cy - 4.5, r: 2.6, fill: c, stroke: OUTLINE, "stroke-width": 0.6 }));
    }
    return { el: g, d: x + y + 1 };
}
/** Téléporteur Habbo (cabine). */
function teleport(x, y) {
    const g = box(x + 0.1, y + 0.1, x + 0.9, y + 0.9, 50, 0, "#4b5563");
    g.append(poly([at(x + 0.22, y + 0.9, 3), at(x + 0.78, y + 0.9, 3), at(x + 0.78, y + 0.9, 42), at(x + 0.22, y + 0.9, 42)], { fill: "#7cc8f2", stroke: OUTLINE, "stroke-width": 0.9 }));
    g.append(poly([at(x + 0.3, y + 0.9, 10), at(x + 0.42, y + 0.9, 36)], { stroke: "rgba(255,255,255,.75)", "stroke-width": 1.5 }));
    const [cx, cy] = at(x + 0.5, y + 0.5, 50);
    g.append(sv("ellipse", { cx, cy, rx: 4, ry: 2, fill: "#ffd84a", stroke: OUTLINE, "stroke-width": 0.8 }));
    return { el: g, d: x + y + 1 };
}
/** Coussin rare (pillow) au sol. */
function pillow(x, y, color) {
    const g = box(x + 0.15, y + 0.15, x + 0.85, y + 0.85, 4, 0, color);
    g.append(poly([at(x + 0.5, y + 0.22, 4), at(x + 0.78, y + 0.5, 4), at(x + 0.5, y + 0.78, 4), at(x + 0.22, y + 0.5, 4)], { fill: shade(color, 1.3) }));
    return { el: g, d: x + y + 1 };
}
/** Baie de serveurs avec LED clignotantes (pôle dev). */
function serverRack(x, y) {
    const g = box(x, y, x + 0.8, y + 0.8, 44, 0, "#2a2e35");
    for (let k = 0; k < 6; k++) {
        const z = 6 + k * 6.3;
        g.append(poly([at(x + 0.8, y + 0.1, z), at(x + 0.8, y + 0.7, z), at(x + 0.8, y + 0.7, z + 4.2), at(x + 0.8, y + 0.1, z + 4.2)], { fill: "#3a3f47", stroke: OUTLINE, "stroke-width": 0.5 }));
        const [lx, ly] = at(x + 0.8, y + 0.2, z + 2.1);
        g.append(sv("circle", { cx: lx, cy: ly, r: 0.9, fill: k % 3 ? DEV_COLOR : "#38bdf8", class: `mos-h-led mos-h-led${k % 3}` }));
    }
    return { el: g, d: x + y + 0.8 };
}
/** Table basse en verre (Club). */
function glassTable(x0, y0, x1, y1) {
    const g = sv("g");
    for (const [lx, ly] of [[x0 + 0.1, y0 + 0.1], [x1 - 0.18, y0 + 0.1], [x0 + 0.1, y1 - 0.18], [x1 - 0.18, y1 - 0.18]])
        box(lx, ly, lx + 0.08, ly + 0.08, 7, 0, "#c9ced4", g);
    const top = box(x0, y0, x1, y1, 1.5, 7, "#a9d6ef");
    top.setAttribute("opacity", "0.8");
    g.append(top);
    box(x0 + 0.4, y0 + 0.35, x0 + 0.6, y0 + 0.55, 3, 8.5, "#ffffff", g);
    return { el: g, d: (x0 + x1) / 2 + (y0 + y1) / 2 };
}
/** Affiche « clawpen » encadrée, posée à plat sur le mur du fond (y = 0). x0 = bord gauche, top = hauteur du haut. */
function clawpenSign(x0, top) {
    // Repère local du mur : u vers la droite le long du mur (px), v vers le bas (px).
    const g = sv("g", { transform: `matrix(1,0.5,0,1,${sx(x0, 0).toFixed(1)},${(sy(x0, 0) - top).toFixed(1)})` });
    const Wd = 72, Ht = 30;
    // Spots au-dessus de l'affiche.
    for (const u of [14, Wd - 14]) {
        g.append(sv("rect", { x: u - 3, y: -5, width: 6, height: 3, fill: "#3b3f45", stroke: OUTLINE, "stroke-width": 0.6 }));
        g.append(sv("path", { d: `M${u - 3},-2 L${u - 9},${Ht * 0.7} L${u + 9},${Ht * 0.7} L${u + 3},-2 Z`, fill: "#fff6c8", opacity: 0.18 }));
    }
    g.append(sv("rect", { x: 0, y: 0, width: Wd, height: Ht, rx: 2, fill: "#8a5a32", stroke: OUTLINE, "stroke-width": 1 }));
    g.append(sv("rect", { x: 2.5, y: 2.5, width: Wd - 5, height: Ht - 5, rx: 1, fill: "#1e2233" }));
    // Pince de crabe en pixel art.
    const claw = ["..RRRR..", ".RRRRRR.", "RRR..RRR", "RR....RR", "RR...R..", "RRR.....", ".RRRRRR.", "..RRRRRR", "....RRR."];
    const P2 = 1.9, ox = 6, oy = 6.5;
    claw.forEach((row, yy) => {
        for (let xx = 0; xx < row.length; xx++)
            if (row[xx] === "R")
                g.append(sv("rect", { x: ox + xx * P2, y: oy + yy * P2, width: P2 + 0.05, height: P2 + 0.05, fill: yy < 2 ? "#ff8a7a" : "#ef4444" }));
    });
    const t = sv("text", { x: 25, y: 15.5, class: "mos-h-neon" });
    t.textContent = "clawpen";
    const st = sv("text", { x: 25.5, y: 23.5, class: "mos-h-neon2" });
    st.textContent = "S P A C E";
    g.append(t, st);
    return g;
}
export function mountHotel(opts) {
    const root = document.createElement("section");
    root.className = "mos-hotel";
    const head = document.createElement("div");
    head.className = "mos-h-head";
    const h2 = document.createElement("h2");
    h2.textContent = "Vue hôtel";
    const info = document.createElement("span");
    info.className = "mos-h-info";
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "mos-h-toggle";
    head.append(h2, info, toggle);
    const body = document.createElement("div");
    body.className = "mos-h-bodywrap";
    const svg = sv("svg", { class: "mos-h-svg", role: "img", "aria-label": "Plan isométrique de l'open space" });
    const floorL = sv("g");
    const objL = sv("g");
    const signL = sv("g");
    svg.append(floorL, objL, signL);
    const legend = document.createElement("div");
    legend.className = "mos-h-legend";
    const caption = document.createElement("div");
    caption.className = "mos-h-cap";
    caption.setAttribute("aria-live", "polite");
    const tabs = document.createElement("div");
    tabs.className = "mos-h-floors";
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute("aria-label", "Étages");
    body.append(tabs, svg, legend, caption);
    root.append(head, body);
    const tagged = [];
    const only = (el, grp) => { tagged.push({ el, grp }); return el; };
    // ---------- Sol, murs, cloisons (une pièce par type d'étage) ----------
    const wallL = "#c5d3dd", wallR = "#dbe5ec", cap = "#f4f7f9";
    const room = (w, d, grp, tile) => {
        const add = (e) => floorL.append(only(e, grp));
        // Épaisseur du plancher (bords avant), comme une pièce Habbo.
        add(poly([at(0, d), at(w, d), at(w, d, -9), at(0, d, -9)], { fill: "#8f877b", stroke: OUTLINE, "stroke-width": 0.9 }));
        add(poly([at(w, 0), at(w, d), at(w, d, -9), at(w, 0, -9)], { fill: "#a69e91", stroke: OUTLINE, "stroke-width": 0.9 }));
        for (let x = 0; x < w; x++)
            for (let y = 0; y < d; y++) {
                const [f, st] = tile(x, y);
                add(flat(x, y, x + 1, y + 1, f, { stroke: st, "stroke-width": 0.6 }));
            }
        // Murs du fond : gauche (x = 0) et droit (y = 0), avec chaperon épais et plinthe.
        add(poly([at(0, 0), at(0, d), at(0, d, WALL), at(0, 0, WALL)], { fill: wallL, stroke: OUTLINE, "stroke-width": 0.9 }));
        add(poly([at(0, 0), at(w, 0), at(w, 0, WALL), at(0, 0, WALL)], { fill: wallR, stroke: OUTLINE, "stroke-width": 0.9 }));
        add(poly([at(0, 0), at(0, d), at(0, d, 5), at(0, 0, 5)], { fill: "#7c8b96" }));
        add(poly([at(0, 0), at(w, 0), at(w, 0, 5), at(0, 0, 5)], { fill: "#8d9ba5" }));
        add(poly([at(-0.35, d, WALL), at(-0.35, -0.35, WALL), at(w, -0.35, WALL), at(w, 0, WALL), at(0, 0, WALL), at(0, d, WALL)], { fill: cap, stroke: OUTLINE, "stroke-width": 0.9 }));
    };
    const plain = (x, y) => [(x + y) % 2 ? "#e6e2da" : "#dcd7cd", "rgba(0,0,0,.06)"];
    // RDC : parquet dans le bureau de direction.
    room(LOBBY_W, LOBBY_D, "lobby", (x, y) => (x < 9 ? [y % 2 ? "#c99a64" : "#bf8f5a", "rgba(90,55,25,.25)"] : plain(x, y)));
    room(WORK_W, WORK_D, "work", plain);
    const onWallR = (x0, x1, z0, z1, attrs) => poly([at(x0, 0, z0), at(x1, 0, z0), at(x1, 0, z1), at(x0, 0, z1)], { stroke: OUTLINE, "stroke-width": 0.9, ...attrs });
    const onWallL = (y0, y1, z0, z1, attrs) => poly([at(0, y0, z0), at(0, y1, z0), at(0, y1, z1), at(0, y0, z1)], { stroke: OUTLINE, "stroke-width": 0.9, ...attrs });
    const windowR = (a, b, grp) => {
        floorL.append(only(onWallR(a, b, 22, 60, { fill: "#bfe3ff" }), grp));
        floorL.append(only(poly([at((a + b) / 2, 0, 22), at((a + b) / 2, 0, 60)], { stroke: "#ffffff", "stroke-width": 2 }), grp));
    };
    // RDC : fenêtres, tableau du bureau de direction, enseigne clawpen, tableau du salon.
    windowR(2.3, 5.2, "lobby");
    windowR(27.9, 29.7, "lobby");
    floorL.append(only(onWallL(2, 5, 22, 60, { fill: "#bfe3ff" }), "lobby"));
    floorL.append(only(onWallL(5.6, 7.4, 28, 50, { fill: "#f0b429" }), "lobby"), only(onWallL(5.85, 7.15, 32, 46, { fill: "#e5484d" }), "lobby"));
    floorL.append(only(clawpenSign(14.5, 66), "lobby"));
    floorL.append(only(onWallR(23.4, 27.2, 34, 50, { fill: "#f4f1ea" }), "lobby"));
    for (const [k, c] of [[0, "#e5484d"], [1, "#3d7bfd"], [2, "#22a565"]])
        floorL.append(only(poly([at(23.8, 0, 45 - k * 4), at(25.6 + k * 0.4, 0, 45 - k * 4)], { stroke: c, "stroke-width": 1.4, fill: "none" }), "lobby"));
    // Étages : fenêtres, tableau blanc près du pôle dev, affiches.
    windowR(1.6, 4.6, "work");
    floorL.append(only(onWallR(12.8, 14.6, 28, 50, { fill: "#9b51e0" }), "work"));
    floorL.append(only(onWallL(4.2, 7.6, 24, 52, { fill: "#ffffff" }), "work"));
    for (const [y, z, c] of [[4.7, 44, "#3d7bfd"], [5.2, 38, "#e5484d"], [5.9, 31, "#22a565"]]) {
        floorL.append(only(poly([at(0, y, z), at(0, y + 1.6, z - 3)], { stroke: c, "stroke-width": 1.6, fill: "none" }), "work"));
    }
    floorL.append(only(onWallL(9.2, 10.7, 28, 50, { fill: "#f0b429" }), "work"), only(onWallL(11.3, 12.7, 30, 48, { fill: "#12a5b8" }), "work"));
    floorL.append(only(onWallL(13.6, 16.4, 22, 60, { fill: "#bfe3ff" }), "work"));
    // Porte d'entrée sur le mur du fond (RDC).
    floorL.append(only(onWallR(DOOR_X - 0.62, DOOR_X + 0.62, 0, 50, { fill: "#6b4f3a" }), "lobby"), only(onWallR(DOOR_X - 0.5, DOOR_X + 0.5, 0, 46, { fill: "#2f2621" }), "lobby"), only(flat(DOOR_X - 0.5, 0, DOOR_X + 0.5, 1, "#c0392b", { opacity: 0.85 }), "lobby"));
    // Ascenseur : portes inox, palier, voyant d'étage au-dessus.
    const elevTexts = [];
    for (const [ex0, grp] of [[LOBBY_ELEV_X, "lobby"], [WORK_ELEV_X, "work"]]) {
        floorL.append(only(onWallR(ex0 - 0.72, ex0 + 0.72, 0, 52, { fill: "#8d99a4" }), grp), only(onWallR(ex0 - 0.58, ex0 - 0.015, 0, 46, { fill: "#d5dce2" }), grp), only(onWallR(ex0 + 0.015, ex0 + 0.58, 0, 46, { fill: "#cbd3da" }), grp), only(flat(ex0 - 0.6, 0, ex0 + 0.6, 0.9, "#6b7680", { opacity: 0.45 }), grp));
        const [ex, ey] = at(ex0, 0, 56);
        floorL.append(only(sv("rect", { x: ex - 12, y: ey - 6, width: 24, height: 10, rx: 2, fill: "#1d2530", stroke: OUTLINE, "stroke-width": 0.8 }), grp));
        const t = sv("text", { class: "mos-h-elev", "text-anchor": "middle", x: ex.toFixed(1), y: (ey + 1.8).toFixed(1) });
        elevTexts.push(only(t, grp));
        floorL.append(t);
    }
    // Étages : tapis d'allée, de l'ascenseur au fond de la salle.
    floorL.append(only(flat(WORK_ELEV_X - 1.3, 0.9, WORK_ELEV_X + 1.3, WORK_D - 0.2, "#5b6b7a", { opacity: 0.16, stroke: OUTLINE, "stroke-width": 0.5 }), "work"));
    /** Cadrage de la pièce affichée. */
    const viewBoxOf = (w, d) => {
        const left = sx(0, d) - 24, right = sx(w, 0) + 24, top = sy(0, 0) - WALL - 26, bottom = sy(w, d) + 22;
        return `${left.toFixed(0)} ${top.toFixed(0)} ${(right - left).toFixed(0)} ${(bottom - top).toFixed(0)}`;
    };
    // Tapis : bureau de direction, salon.
    floorL.append(only(flat(1.4, 1.4, 6.6, 5.6, "#7a1f2b", { opacity: 0.55, stroke: "#e3b341", "stroke-width": 1.2 }), "lobby"));
    floorL.append(only(flat(21.8, 0.05, 29.95, 4.7, "#f08c2e", { opacity: 0.28, stroke: OUTLINE, "stroke-width": 0.6 }), "lobby"));
    const statics = [];
    // Cloisons vitrées du bureau de direction (x = 9 et y = 8), porte entre y = 6 et 7.
    const glassSeg = (x0, y0, x1, y1) => {
        const g = sv("g");
        g.append(poly([at(x0, y0), at(x1, y1), at(x1, y1, 44), at(x0, y0, 44)], { fill: "rgba(170,215,240,.38)", stroke: "#5f6f7a", "stroke-width": 1.2 }));
        g.append(poly([at(x0, y0, 44), at(x1, y1, 44)], { stroke: "#5f6f7a", "stroke-width": 3 }));
        g.append(poly([at(x0 + (x1 - x0) * 0.2, y0 + (y1 - y0) * 0.2, 12), at(x0 + (x1 - x0) * 0.45, y0 + (y1 - y0) * 0.45, 36)], { stroke: "rgba(255,255,255,.7)", "stroke-width": 1.3 }));
        statics.push({ el: only(g, "lobby"), d: (x0 + x1) / 2 + (y0 + y1) / 2 });
    };
    for (let y = 0; y < 8; y++)
        if (y !== 6)
            glassSeg(9, y, 9, y + 1);
    const post = (x, y) => { const g = box(x - 0.06, y - 0.06, x + 0.06, y + 0.06, 46, 0, "#5f6f7a"); statics.push({ el: only(g, "lobby"), d: x + y + 0.1 }); };
    post(9, 6);
    post(9, 7);
    const put = (grp, ...objs) => { for (const o of objs) {
        if (grp)
            only(o.el, grp);
        statics.push(o);
    } };
    // Déco : bureau de direction (RDC).
    put("lobby", bookshelf(5.6, 8.6), plant(0, 0, true), bonsai(8, 7), hcLamp(0.05, 4.2), throne(7.2, 1.1));
    put("lobby", hcSofa(0.05, 5.3, 2, "px"), hcSofa(7.3, 4.2, 1, "py"));
    // Déco : au RDC, fontaine près de l'ascenseur, coin bar, salon Club et jeux (salle de détente).
    put("lobby", waterCooler(10.2, 0.1));
    put("lobby", counter(15.2, 19.6), stool(15.95, 1.45, "#e5484d"), stool(17.15, 1.45, "#3d7bfd"), stool(18.35, 1.45, "#22a565"));
    put("lobby", iceCream(21.0, 0.15), rareFan(20.4, 2.2, "#22a565"));
    put("lobby", hcSofa(23.6, 0.2, 2, "py"), hcSofa(26.1, 0.2, 1, "py"), hcSofa(27.3, 0.2, 2, "py", "#3b2a6b"), hcSofa(22.4, 1.5, 2, "px"));
    put("lobby", glassTable(24.2, 1.8, 26.2, 3.2), pillow(26.5, 1.8, "#e5484d"), pillow(26.6, 3.0, "#3d7bfd"), pillow(24.6, 3.5, "#f0b429"));
    put("lobby", hcLamp(22.1, 0.1), rareFan(29.1, 1.6, "#9b51e0"), plant(29.1, 3.4, true));
    put("lobby", pingPong(16.0, 4.4), babyfoot(24.0, 6.0), rareFan(29, 5.0, "#e5487f"));
    // Déco des étages : palier (fontaine, bibliothèque), baie de serveurs près du pôle dev, plantes et lampes dans les marges.
    put("work", waterCooler(0.9, 0.1), bookshelf(9.4, 12.4), plant(14, 0, true));
    put("dev", serverRack(0.1, 2.9));
    put("work", plant(0, 6.5), hcLamp(14, 6.5), plant(0, 11.5), hcLamp(14, 11.5), bonsai(0, 16), plant(14, 16, true));
    const islands = [];
    const addIsland = (slot, director, dev) => { islands.push({ k: islands.length, slot, p: POLES[slot], director, dev, els: [] }); };
    addIsland(0, true, false);
    addIsland(1, false, true);
    for (let k = 1; k < POLES.length; k++)
        addIsland(k, false, false);
    const deskParts = [];
    const chairs = [];
    const rugs = [];
    for (const isl of islands) {
        const p = isl.p;
        const rug = flat(p.ox - 0.3, p.oy - 0.3, p.ox + 4.3, p.oy + 3.3, "#999", { opacity: isl.director ? 0 : isl.dev ? 0.85 : 0.24 });
        rugs.push(rug);
        isl.els.push(rug);
        floorL.append(rug);
        for (const s of SEATS[p.idx]) {
            const dg = sv("g");
            const top = isl.director ? "#5c3a21" : isl.dev ? "#23272e" : "#f7f7f4";
            const leg = isl.director ? "#3d2716" : isl.dev ? "#111317" : "#4a4f57";
            const dx0 = s.desk.x + 0.03, dx1 = s.desk.x + 0.97, dy0 = s.desk.y + 0.05, dy1 = s.desk.y + 0.95;
            if (isl.director)
                box(dx0 + 0.05, dy0 + 0.05, dx1 - 0.05, dy1 - 0.05, DESK_H - 2, 0, "#6b4428", dg);
            else {
                box(dx0, dy0 + 0.05, dx0 + 0.08, dy1 - 0.05, DESK_H - 2, 0, leg, dg);
                box(dx1 - 0.08, dy0 + 0.05, dx1, dy1 - 0.05, DESK_H - 2, 0, leg, dg);
            }
            box(dx0, dy0, dx1, dy1, 2, DESK_H - 2, top, dg);
            // Clavier côté chaise.
            const kx = s.face === "px" ? s.desk.x + 0.15 : s.desk.x + 0.62;
            box(kx, s.desk.y + 0.3, kx + 0.22, s.desk.y + 0.7, 1, DESK_H, "#2b2f36", dg);
            // Écran façon iMac : tourné vers la chaise ; on voit l'écran côté droit, le dos côté gauche.
            const mx = s.face === "px" ? s.desk.x + 0.6 : s.desk.x + 0.32;
            box(mx + 0.03, s.desk.y + 0.45, mx + 0.07, s.desk.y + 0.55, 4, DESK_H, "#c9ced4", dg);
            box(mx, s.desk.y + 0.18, mx + 0.08, s.desk.y + 0.82, 12, DESK_H + 4, "#f2f4f6", dg);
            let screen = null;
            if (isl.dev) {
                // Second écran, en biais, pour les devs.
                const m2 = s.face === "px" ? s.desk.x + 0.5 : s.desk.x + 0.42;
                box(m2, s.desk.y + 0.02, m2 + 0.08, s.desk.y + 0.3, 11, DESK_H + 4, "#1a1d22", dg);
            }
            if (s.face === "nx") {
                // Écran visible depuis la chaise de droite : face +x.
                screen = poly([at(mx + 0.08, s.desk.y + 0.24, DESK_H + 6), at(mx + 0.08, s.desk.y + 0.76, DESK_H + 6), at(mx + 0.08, s.desk.y + 0.76, DESK_H + 14), at(mx + 0.08, s.desk.y + 0.24, DESK_H + 14)], { fill: "#2b3440" });
                dg.append(screen);
            }
            const [lx, ly] = at(mx + 0.08, s.desk.y + 0.5, DESK_H + 9);
            const led = sv("circle", { cx: s.face === "nx" ? lx : lx - 3, cy: ly, r: 1.6, fill: "transparent" });
            dg.append(led);
            if (screen && isl.dev) {
                // Lignes de code sur l'écran visible.
                for (let k = 0; k < 4; k++) {
                    const z = DESK_H + 12.5 - k * 1.8, a0 = s.desk.y + 0.3 + (k % 2) * 0.06, a1 = a0 + 0.18 + ((k * 7) % 3) * 0.08;
                    dg.append(poly([at(mx + 0.085, a0, z), at(mx + 0.085, a1, z)], { stroke: ["#a7f3d0", "#93c5fd", "#fde68a", "#f9a8d4"][k], "stroke-width": 0.9, class: "mos-h-code" }));
                }
            }
            if (isl.dev && s.i === 3) {
                // Canard en caoutchouc (classique Habbo) pour le rubber duck debugging.
                const [dx, dy] = at(s.desk.x + 0.25, s.desk.y + 0.8, DESK_H);
                dg.append(sv("ellipse", { cx: dx, cy: dy - 2, rx: 3.2, ry: 2.2, fill: "#ffd84a", stroke: OUTLINE, "stroke-width": 0.7 }), sv("circle", { cx: dx + 1.6, cy: dy - 4.6, r: 1.7, fill: "#ffd84a", stroke: OUTLINE, "stroke-width": 0.7 }), sv("path", { d: `M${dx + 3},${dy - 4.8} l1.8,0.5 l-1.8,0.5 z`, fill: "#f08c2e" }));
            }
            deskParts.push({ slot: isl.slot, seat: s.i, led, screen });
            statics.push({ el: dg, d: s.desk.x + s.desk.y + 1 });
            isl.els.push(dg);
            // Chaise de bureau : pied, assise, dossier côté opposé au bureau.
            const cx0 = s.tile.x + 0.22, cx1 = s.tile.x + 0.78, cy0 = s.tile.y + 0.22, cy1 = s.tile.y + 0.78;
            const seatG = sv("g");
            box(s.tile.x + 0.46, s.tile.y + 0.46, s.tile.x + 0.54, s.tile.y + 0.54, 6, 0, "#3b3f45", seatG);
            box(s.tile.x + 0.3, s.tile.y + 0.3, s.tile.x + 0.7, s.tile.y + 0.7, 1, 0, "#3b3f45", seatG);
            const cushion = sv("g", { class: "mos-h-cushion" });
            seatG.append(cushion);
            statics.push({ el: seatG, d: s.tile.x + s.tile.y + 0.9 });
            isl.els.push(seatG);
            const backG = sv("g", { class: "mos-h-chairback" });
            statics.push({ el: backG, d: s.tile.x + s.tile.y + (s.face === "px" ? 0.6 : 1.95) });
            isl.els.push(backG);
            chairs.push({ isl: isl.k, seat: cushion, back: backG });
            void cx0;
            void cx1;
            void cy0;
            void cy1;
        }
    }
    function paintChairs(colors) {
        let i = 0;
        for (const isl of islands) {
            for (const s of SEATS[isl.p.idx]) {
                const c = chairs[i++];
                const col = isl.director ? "#2b1d16" : isl.dev ? "#1f2329" : colors.get(isl.k) ?? "#9aa3ad";
                c.seat.replaceChildren(box(s.tile.x + 0.22, s.tile.y + 0.22, s.tile.x + 0.78, s.tile.y + 0.78, 3, 6, col));
                const bx0 = s.face === "px" ? s.tile.x + 0.14 : s.tile.x + 0.74;
                c.back.replaceChildren(box(bx0, s.tile.y + 0.24, bx0 + 0.12, s.tile.y + 0.76, isl.director ? 20 : isl.dev ? 19 : 14, 8, col));
                if (isl.dev)
                    c.back.append(box(bx0 - 0.01, s.tile.y + 0.42, bx0 + 0.13, s.tile.y + 0.58, 17, 9, DEV_COLOR));
            }
        }
    }
    // Plaques de pôle.
    const signs = islands.map((isl) => {
        const p = isl.p;
        // La direction a son enseigne au-dessus de la porte vitrée ; les pôles, une plaque devant l'îlot.
        const fx = isl.director ? 9 : p.ox + 2.6, fy = isl.director ? 6.5 : p.oy + 3.7;
        const g = sv("g", { transform: `translate(${sx(fx, fy).toFixed(1)},${(sy(fx, fy) - (isl.director ? 58 : 0)).toFixed(1)})` });
        const bg = sv("rect", { x: -40, y: -8, width: 80, height: 20, rx: isl.director ? 3 : 6, fill: isl.director ? "#e3b341" : "#ffffff", stroke: OUTLINE, "stroke-width": 1 });
        const dot = sv("circle", { cx: -32, cy: 2, r: 4, fill: "#999", stroke: OUTLINE, "stroke-width": 0.8 });
        const title = sv("text", { x: 0, y: 1.5, "text-anchor": "middle", class: "mos-h-sign" });
        const sub = sv("text", { x: 0, y: 9.5, "text-anchor": "middle", class: "mos-h-sign2" });
        g.append(bg, dot, title, sub);
        signL.append(g);
        isl.els.push(g);
        return { g, bg, dot, title, sub };
    });
    // ---------- Personnages ----------
    const chars = new Map();
    const taken = new Map(); // spot.id → clé de session
    let selected = null;
    let initialized = false;
    let instantNext = false;
    let hostPaused = false;
    let hidden = false;
    try {
        hidden = localStorage.getItem(STORE_KEY) === "1";
    }
    catch { /* stockage indisponible */ }
    const paused = () => hostPaused || hidden;
    let raf = 0;
    let last = 0;
    let orderSig = "";
    let layout = null;
    let viewFloor = 0;
    try {
        viewFloor = Math.max(0, Number(localStorage.getItem(FLOOR_KEY)) || 0);
    }
    catch { /* stockage indisponible */ }
    let followSel = null;
    let lastQueued = new Map();
    let tabsSig = "";
    const ids = new WeakMap();
    let nextId = 1;
    const idOf = (e) => { let v = ids.get(e); if (v == null) {
        v = nextId++;
        ids.set(e, v);
    } return v; };
    // Balle de ping-pong (visible quand deux joueurs sont en place).
    const ball = sv("circle", { r: 1.8, fill: "#ffffff", stroke: OUTLINE, "stroke-width": 0.6, class: "mos-h-ball" });
    {
        const a = at(16.1, 5.2, 16), b = at(18.9, 5.2, 16), m = at(17.5, 5.2, 26);
        const mo = sv("animateMotion", { dur: "1.1s", repeatCount: "indefinite", path: `M${a[0]},${a[1]} Q${m[0]},${m[1] - 10} ${b[0]},${b[1]} Q${m[0]},${m[1] - 10} ${a[0]},${a[1]}` });
        ball.append(mo);
        ball.style.display = "none";
        signL.append(ball);
    }
    function lookOf(s) {
        const h = hash(s.key);
        const accent = layout?.colorOfAgent.get(s.agentId) ?? "#9aa3ad";
        const pole = poleFor(s);
        const director = !!pole?.director;
        const dev = !!pole?.dev;
        return {
            hair: HAIRS[h % HAIRS.length],
            hairStyle: (h >> 3) % HAIR_F.length,
            skin: SKINS[(h >> 6) % SKINS.length],
            shirt: director ? "#2a3140" : accent,
            pants: director ? "#2a3140" : PANTS[(h >> 9) % PANTS.length],
            suit: director,
            robot: s.role === "cron",
            accent,
            dev,
        };
    }
    function buildChar(s) {
        const g = sv("g", { class: "mos-h-ch", tabindex: "0", role: "button" });
        const ring = sv("ellipse", { cx: 0, cy: 0, rx: 12, ry: 6, class: "mos-h-ring" });
        const shadow = sv("ellipse", { cx: 0, cy: 0, rx: 9, ry: 4, fill: "rgba(0,0,0,.18)" });
        const b = sv("g", { class: "mos-h-body" });
        const bubble = sv("g", { class: "mos-h-bub" });
        g.append(sv("title"), ring, shadow, b, bubble);
        const ch = { key: s.key, spot: null, floor: 0, goal: null, rideNext: false, ride: 0, pos: { ...OUTSIDE }, path: [], mode: "rest", dir: "px", look: lookOf(s), data: s, g, body: b, bubble, spriteKey: "", stepT: 0, alpha: 1, note: null };
        const pick = () => opts.onSelect(s.key);
        g.addEventListener("click", pick);
        g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            pick();
        } });
        return ch;
    }
    const resting = (ch) => ch.mode === "rest" && !!ch.spot;
    function paint(ch) {
        const rest = resting(ch);
        const sp = rest ? ch.spot : null;
        const walking = ch.path.length > 0;
        const pose = sp?.pose === "sit" ? "sit" : walking ? (Math.floor(ch.stepT * 7) % 2 ? "w1" : "w2") : "stand";
        const { view, flip } = viewOf(ch.dir);
        const L = ch.look;
        const key = `${view}${flip ? 1 : 0}${pose}${L.shirt}${L.robot}${L.dev}${L.suit}`;
        if (key !== ch.spriteKey) {
            ch.spriteKey = key;
            const pal = L.robot
                ? { G: "#b7c0ca", V: "#203040", O: "#3ff2ff", A: "#e5484d", L: "#5b6672", S: "#9aa6b2", B: L.accent, C: shade(L.accent, 0.8), T: shade(L.accent, 0.8), h: "#9aa6b2", P: "#5b6672", K: "#2e353d" }
                : {
                    H: L.hair, Y: L.accent, S: L.skin, E: "#1d1915", M: "#b0574f", h: L.skin, Q: "#22c55e", q: "#1f2937",
                    B: L.shirt, A: shade(L.shirt, 0.86), C: L.suit ? "#ffffff" : shade(L.shirt, 0.86), T: L.suit ? "#e3b341" : L.shirt,
                    P: L.pants, K: "#2a2420",
                };
            ch.body.replaceChildren(drawAvatar(avatarRows(L, view, pose), pal, flip));
        }
        const lift = sp ? sp.lift : 0;
        ch.body.setAttribute("transform", `translate(0,${-lift})`);
        const rows = pose === "sit" ? 22 : 25;
        const top = -(rows + 1) * PX - lift - 5;
        // Bulle : note d'arrivée, état au bureau, rien en détente (l'activité suffit).
        const label = ch.note ?? (sp?.act === "desk" ? BUBBLE[ch.data.s] : null);
        const bk = `${label}|${ch.data.s}|${top}`;
        if (ch.bubble.dataset.k !== bk) {
            ch.bubble.dataset.k = bk;
            ch.bubble.replaceChildren();
            if (label) {
                const w = ch.note ? label.length * 4.6 + 16 : 22;
                const y0 = top - 13;
                ch.bubble.append(sv("path", { d: `M${-w / 2 + 5},${y0} h${w - 10} a5,5 0 0 1 5,5 v3 a5,5 0 0 1 -5,5 h${-(w / 2 - 8)} l-3,4 l-3,-4 h${-(w / 2 - 8)} a5,5 0 0 1 -5,-5 v-3 a5,5 0 0 1 5,-5 z`, fill: "#ffffff", stroke: "#1d1915", "stroke-width": 1 }), sv("circle", { cx: -w / 2 + 6, cy: y0 + 6.5, r: 2.6, fill: ch.note ? ch.look.accent : STATE_COLOR[ch.data.s] }));
                const t = sv("text", { x: 3, y: y0 + 9.2, "text-anchor": "middle", class: ch.note ? "mos-h-note" : "mos-h-bubt" });
                t.textContent = label;
                ch.bubble.append(t);
            }
        }
        ch.g.classList.toggle("mos-h-work", !!sp && sp.act === "desk" && ch.data.s === "work");
        ch.g.classList.toggle("mos-h-play", !!sp && (sp.act === "pingpong" || sp.act === "babyfoot"));
        ch.g.classList.toggle("mos-h-sel", selected === ch.key);
        const where = sp ? (sp.act === "desk" ? "au bureau" : "en détente") : ch.mode === "leave" ? "sort" : "se déplace";
        ch.g.setAttribute("aria-label", `${ch.data.title} — ${ch.data.agentId} · ${STATE_LABEL[ch.data.s]} · ${where}`);
        ch.g.firstElementChild.textContent = `${ch.data.title}\nPôle ${ch.data.agentId} · ${STATE_LABEL[ch.data.s]} · ${where}${ch.data.by ? `\nInvoquée par ${ch.data.by.split(":")[1] ?? "?"}` : ""}`;
        ch.g.setAttribute("transform", `translate(${sx(ch.pos.x, ch.pos.y).toFixed(1)},${sy(ch.pos.x, ch.pos.y).toFixed(1)})`);
        ch.g.style.opacity = String(ch.alpha);
        ch.g.style.display = ch.floor === viewFloor && ch.ride <= 0 ? "" : "none";
    }
    function placeAt(ch, spot) {
        ch.spot = spot;
        ch.floor = spot.floor;
        ch.goal = null;
        ch.rideNext = false;
        ch.ride = 0;
        ch.pos = { ...spot.pos };
        ch.path = [];
        ch.mode = "rest";
        ch.dir = spot.face;
        ch.note = null;
        ch.alpha = 1;
    }
    const dirToward = (a, b) => {
        const dx = b.x - a.x, dy = b.y - a.y;
        if (Math.abs(dx) >= Math.abs(dy))
            return dx >= 0 ? "px" : "nx";
        return dy >= 0 ? "py" : "ny";
    };
    const isActive = (s) => s.s !== "idle";
    function grab(list, key) {
        for (const sp of list)
            if (!taken.has(sp.id)) {
                taken.set(sp.id, key);
                return sp;
            }
        return null;
    }
    function release(ch) {
        if (ch.spot && taken.get(ch.spot.id) === ch.key)
            taken.delete(ch.spot.id);
    }
    /** Place voulue : bureau du pôle si la session est active, salle de détente du RDC sinon (bureau en secours). */
    function wanted(s, pole) {
        const desk = deskSpots(pole.floor, pole.slot);
        if (isActive(s))
            return [desk];
        return pole.director ? [OFFICE_LOUNGE, LOUNGE, desk] : [LOUNGE, desk];
    }
    const fits = (sp, s, pole) => !!sp && (isActive(s) ? sp.act === "desk" && sp.pole === pole.key : sp.act !== "desk");
    /** Chemin vers l'objectif : à pied s'il est sur le même étage, sinon jusqu'à l'ascenseur. */
    function plan(ch) {
        const goal = ch.goal;
        if (!goal)
            return;
        const pre = [];
        let from = ch.pos;
        if (ch.pos.y < 0) {
            // Dehors (porte du RDC) ou dans la cabine : on repart du seuil le plus proche.
            const sill = ch.floor === 0 && Math.abs(ch.pos.x - DOOR_X) < Math.abs(ch.pos.x - elevX(0)) ? ENTRY : elevAt(ch.floor);
            pre.push(sill);
            from = sill;
        }
        const gr = gridOf(ch.floor);
        if (ch.floor === goal.floor) {
            ch.path = goal.leave ? [...pre, ...route(gr, from, ENTRY), OUTSIDE] : [...pre, ...route(gr, from, goal.dest)];
            ch.rideNext = false;
        }
        else {
            ch.path = [...pre, ...route(gr, from, elevAt(ch.floor)), elevIn(ch.floor)];
            ch.rideNext = true;
        }
    }
    function startRide(ch) {
        ch.rideNext = false;
        ch.path = [];
        ch.ride = RIDE_BASE + RIDE_PER_FLOOR * Math.abs((ch.goal?.floor ?? ch.floor) - ch.floor);
    }
    /** Envoie un personnage vers une place (à pied et en ascenseur si possible, sinon téléportation). */
    function sendTo(ch, spot, instant) {
        ch.spot = spot;
        if (instant) {
            placeAt(ch, spot);
            return;
        }
        ch.goal = { floor: spot.floor, dest: spot.pos, leave: false };
        ch.mode = "walk";
        if (ch.ride <= 0)
            plan(ch);
        kick();
    }
    function leave(ch, instant) {
        release(ch);
        ch.spot = null;
        if (instant) {
            ch.g.remove();
            chars.delete(ch.key);
            return;
        }
        ch.mode = "leave";
        ch.note = null;
        ch.goal = { floor: 0, dest: OUTSIDE, leave: true };
        if (ch.ride <= 0)
            plan(ch);
        kick();
    }
    /** Pôle d'une session (voir layout.ts) : pôle dev de son groupe pour le développement, sinon le pôle de son agent. */
    const poleFor = (s) => layout?.poleOfSession(s) ?? null;
    let lastU = null;
    function update(u) {
        lastU = u;
        if (hidden)
            return;
        const instant = !initialized || instantNext || opts.reducedMotion() || paused();
        instantNext = false;
        selected = u.selected;
        layout = u.layout;
        const rank = { work: 0, wait: 1, block: 2, idle: 3 };
        const want = new Map(u.sessions.map((s) => [s.key, s]));
        // 1. Sorties : sessions masquées (filtre, archivage) ou sans pôle.
        for (const ch of [...chars.values()]) {
            if (ch.mode === "leave")
                continue;
            const s = want.get(ch.key);
            if (!s || poleFor(s) == null)
                leave(ch, instant);
        }
        // 2. Déplacements : une session qui change d'état change de zone (bureau ⇄ détente).
        const queued = new Map();
        const order = [...u.sessions].sort((a, b) => rank[a.s] - rank[b.s]);
        for (const s of order) {
            const ch = chars.get(s.key);
            const pole = poleFor(s);
            if (!ch || ch.mode === "leave" || pole == null)
                continue;
            ch.data = s;
            const nl = lookOf(s);
            if (nl.shirt !== ch.look.shirt || nl.accent !== ch.look.accent || nl.dev !== ch.look.dev || nl.suit !== ch.look.suit) {
                ch.look = nl;
                ch.spriteKey = "";
            }
            if (fits(ch.spot, s, pole))
                continue;
            let next = null;
            for (const list of wanted(s, pole)) {
                next = grab(list, s.key);
                if (next)
                    break;
            }
            // Pas de meilleure place libre : un inactif reste où il est ; un actif sans bureau patiente.
            if (!next) {
                if (isActive(s))
                    queued.set(pole.key, (queued.get(pole.key) ?? 0) + 1);
                continue;
            }
            if (next.act === "desk" && ch.spot?.act === "desk" && !isActive(s) && ch.spot.pole === pole.key) {
                taken.delete(next.id);
                continue;
            }
            release(ch);
            sendTo(ch, next, instant);
        }
        // 3. Entrées : toute session qui devient visible entre par la porte.
        for (const s of order) {
            const pole = poleFor(s);
            if (pole == null)
                continue;
            let ch = chars.get(s.key);
            if (ch && ch.mode === "leave") {
                // Elle revient avant d'être sortie : on lui redonne une place.
                ch.data = s;
            }
            else if (ch)
                continue;
            let spot = null;
            for (const list of wanted(s, pole)) {
                spot = grab(list, s.key);
                if (spot)
                    break;
            }
            if (!spot) {
                queued.set(pole.key, (queued.get(pole.key) ?? 0) + 1);
                continue;
            }
            if (!ch) {
                ch = buildChar(s);
                chars.set(s.key, ch);
                objL.append(ch.g);
                if (instant) {
                    placeAt(ch, spot);
                    continue;
                }
                ch.pos = { ...OUTSIDE };
                ch.alpha = 0;
                if (s.by && u.fresh.has(s.key)) {
                    const from = s.by.split(":")[1] ?? "?";
                    ch.note = from !== s.agentId ? `envoyé par ${from}` : "nouveau sous-agent";
                }
            }
            sendTo(ch, spot, instant);
        }
        if (u.loaded)
            initialized = true;
        lastQueued = queued;
        // Une sélection faite ailleurs (vue du haut) affiche l'étage du personnage.
        if (selected !== followSel) {
            followSel = selected;
            const sc = selected ? chars.get(selected) : undefined;
            if (sc && sc.mode !== "leave")
                viewFloor = sc.goal?.floor ?? sc.floor;
        }
        paintFloor();
        const unplaced = u.sessions.filter((s) => poleFor(s) == null).length;
        const present = [...chars.values()].filter((c) => c.mode !== "leave");
        const chill = present.filter((c) => c.spot && c.spot.act !== "desk").length;
        const nq = [...queued.values()].reduce((a, b) => a + b, 0);
        info.textContent = `${present.length} personnage${present.length > 1 ? "s" : ""}${chill ? ` · ${chill} en détente` : ""}`
            + (nq ? ` · ${nq} sans place libre` : "") + (unplaced ? ` · ${unplaced} session${unplaced > 1 ? "s" : ""} d'agents sans pôle` : "");
        const sel = selected ? chars.get(selected) : undefined;
        caption.textContent = sel ? `Sélection : ${sel.data.title} — pôle ${sel.data.agentId} · ${STATE_LABEL[sel.data.s]} (détail dans le panneau en haut)` : "Clique sur un personnage pour le sélectionner.";
        for (const ch of chars.values())
            paint(ch);
        sortObjects();
    }
    /** Décor de l'étage affiché : îlots visibles, couleurs, plaques, légende, voyant de l'ascenseur, onglets. */
    function paintFloor() {
        const floors = layout?.floors ?? [];
        if (viewFloor >= floors.length)
            viewFloor = Math.max(0, floors.length - 1);
        const f = floors[viewFloor];
        const lobby = !f || f.lobby;
        for (const t of tagged)
            t.el.style.display = (t.grp === "lobby" ? lobby : t.grp === "dev" ? !!f?.devSlot : !lobby) ? "" : "none";
        const visible = new Set();
        for (const isl of islands) {
            const on = isl.director ? lobby : !lobby && !!f && isl.slot <= f.slots && isl.dev === (isl.slot === 1 && f.devSlot);
            if (on)
                visible.add(isl.k);
            for (const e of isl.els)
                e.style.display = on ? "" : "none";
        }
        const poleAt = new Map();
        for (const p of layout?.poles ?? [])
            if (p.floor === viewFloor)
                poleAt.set(p.slot, p);
        const counts = new Map();
        for (const ch of chars.values()) {
            if (ch.mode === "leave")
                continue;
            const pole = poleFor(ch.data);
            if (!pole)
                continue;
            const c = counts.get(pole.key) ?? { n: 0, busy: 0, chill: 0 };
            if (ch.spot?.act === "desk") {
                c.n++;
                if (ch.data.s === "work")
                    c.busy++;
            }
            else
                c.chill++;
            counts.set(pole.key, c);
        }
        const chairColors = new Map();
        legend.replaceChildren();
        for (const isl of islands) {
            if (!visible.has(isl.k))
                continue;
            const pole = poleAt.get(isl.slot);
            const sg = signs[isl.k];
            if (pole && !isl.director && !isl.dev)
                chairColors.set(isl.k, pole.color);
            if (!isl.director)
                rugs[isl.k].setAttribute("fill", isl.dev ? "#1b1f24" : pole ? pole.color : "#b9b4aa");
            const name = pole ? `${pole.emoji ? pole.emoji + " " : ""}${pole.name}` : "Pôle libre";
            const c = pole ? counts.get(pole.key) : undefined;
            const q = pole ? lastQueued.get(pole.key) ?? 0 : 0;
            sg.title.textContent = name;
            sg.sub.textContent = pole ? `${c?.n ?? 0}/${SEATS_PER_POLE}${c?.busy ? ` · ${c.busy} au travail` : ""}${c?.chill ? ` · ${c.chill} en détente` : ""}${q ? ` · +${q}` : ""}` : "";
            if (isl.dev) {
                sg.bg.setAttribute("fill", "#1b1f24");
                sg.title.classList.add("mos-h-sign-dev");
                sg.sub.classList.add("mos-h-sign-dev2");
                sg.dot.setAttribute("fill", DEV_COLOR);
            }
            else {
                sg.dot.setAttribute("fill", pole ? pole.color : "#c9c4ba");
                sg.g.classList.toggle("mos-h-free", !pole);
            }
            sg.title.setAttribute("y", pole ? "1.5" : "4.5");
            sg.bg.setAttribute("height", pole ? "20" : "14");
            const w = Math.max(76, Math.max(sg.title.textContent.length * 5.6, sg.sub.textContent.length * 4.3) + 26);
            sg.bg.setAttribute("width", String(w));
            sg.bg.setAttribute("x", String(-w / 2));
            sg.dot.setAttribute("cx", String(-w / 2 + 8));
            if (pole) {
                const it = document.createElement("span");
                it.className = "mos-h-lg";
                const sw = document.createElement("i");
                sw.style.background = pole.color;
                it.append(sw, document.createTextNode(`${name}${isl.director ? " (direction)" : isl.dev ? " (pôle dev de l'étage)" : ""}`));
                legend.append(it);
            }
        }
        if (lobby) {
            const it = document.createElement("span");
            it.className = "mos-h-lg";
            it.textContent = "Salle de détente : les sessions en pause de tous les étages";
            legend.append(it);
        }
        paintChairs(chairColors);
        for (const t of elevTexts)
            t.textContent = floorName(viewFloor);
        svg.setAttribute("viewBox", lobby ? viewBoxOf(LOBBY_W, LOBBY_D) : viewBoxOf(WORK_W, WORK_D));
        renderTabs();
        for (const ch of chars.values())
            ch.g.style.display = ch.floor === viewFloor && ch.ride <= 0 ? "" : "none";
        refreshDecor();
    }
    /** Onglets d'étage, avec le nombre de personnages présents (ou en route) sur chacun. */
    function renderTabs() {
        const floors = layout?.floors ?? [];
        const per = new Map();
        for (const ch of chars.values()) {
            if (ch.mode === "leave")
                continue;
            const fl = ch.ride > 0 || ch.rideNext ? ch.goal?.floor ?? ch.floor : ch.floor;
            per.set(fl, (per.get(fl) ?? 0) + 1);
        }
        const sig = floors.map((f) => `${f.n}${f.emoji}${f.label}:${per.get(f.n) ?? 0}`).join("|") + "#" + viewFloor;
        if (sig === tabsSig)
            return;
        tabsSig = sig;
        tabs.replaceChildren(...floors.map((f) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "mos-h-floor" + (f.n === viewFloor ? " mos-on" : "");
            b.setAttribute("role", "tab");
            b.setAttribute("aria-selected", String(f.n === viewFloor));
            const nb = document.createElement("b");
            nb.textContent = floorName(f.n);
            const cnt = document.createElement("span");
            cnt.className = "mos-h-fc";
            const n = per.get(f.n) ?? 0;
            cnt.textContent = String(n);
            cnt.title = `${n} personnage${n > 1 ? "s" : ""}`;
            b.append(nb, document.createTextNode(`${f.emoji ? f.emoji + " " : ""}${f.label}`), cnt);
            b.addEventListener("click", () => setView(f.n));
            return b;
        }));
    }
    function setView(n) {
        try {
            localStorage.setItem(FLOOR_KEY, String(n));
        }
        catch { /* stockage indisponible */ }
        if (n === viewFloor)
            return;
        viewFloor = n;
        paintFloor();
        for (const ch of chars.values())
            paint(ch);
        sortObjects();
    }
    /** Écrans/LED des bureaux et balle de ping-pong, d'après les personnages en place. */
    function refreshDecor() {
        const at2 = new Map();
        for (const ch of chars.values())
            if (resting(ch))
                at2.set(ch.spot.id, ch);
        for (const dp of deskParts) {
            const ch = at2.get(`desk-${viewFloor}-${dp.slot}-${dp.seat}`);
            const col = ch ? STATE_COLOR[ch.data.s] : null;
            dp.led.setAttribute("fill", col ?? "transparent");
            dp.screen?.setAttribute("fill", col ?? "#2b3440");
            dp.screen?.classList.toggle("mos-h-glow", !!ch && ch.data.s === "work");
        }
        ball.style.display = viewFloor === 0 && at2.has("pp-1") && at2.has("pp-2") && !opts.reducedMotion() ? "" : "none";
    }
    function sortObjects() {
        const items = [...statics];
        for (const ch of chars.values())
            items.push({ el: ch.g, d: ch.pos.x + ch.pos.y + (resting(ch) ? 0.75 : 0.5) });
        items.sort((a, b) => a.d - b.d);
        const sig = items.map((i) => idOf(i.el)).join(",");
        if (sig === orderSig)
            return;
        orderSig = sig;
        for (const it of items)
            objL.append(it.el);
    }
    function step(t) {
        raf = 0;
        if (paused())
            return;
        const dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016;
        last = t;
        let moving = false, arrived = false, floorsChanged = false;
        for (const ch of [...chars.values()]) {
            if (ch.ride > 0) {
                // Dans la cabine : à l'arrivée, il sort sur l'étage visé et repart à pied.
                moving = true;
                ch.ride -= dt;
                if (ch.ride <= 0) {
                    ch.ride = 0;
                    ch.floor = ch.goal?.floor ?? ch.floor;
                    ch.pos = { ...elevIn(ch.floor) };
                    ch.alpha = 0;
                    plan(ch);
                    floorsChanged = true;
                }
                paint(ch);
                continue;
            }
            if (!ch.path.length)
                continue;
            moving = true;
            ch.stepT += dt;
            let budget = SPEED * dt;
            while (budget > 0 && ch.path.length) {
                const tgt = ch.path[0];
                const dx = tgt.x - ch.pos.x, dy = tgt.y - ch.pos.y;
                const dist = Math.hypot(dx, dy);
                if (dist > 0.001)
                    ch.dir = dirToward(ch.pos, tgt);
                if (dist <= budget) {
                    ch.pos = { ...tgt };
                    ch.path.shift();
                    budget -= dist;
                }
                else {
                    ch.pos = { x: ch.pos.x + (dx / dist) * budget, y: ch.pos.y + (dy / dist) * budget };
                    budget = 0;
                }
            }
            // Fondu en passant une porte (entrée du RDC ou ascenseur).
            const out = ch.path.length ? ch.path[ch.path.length - 1].y < 0 : ch.rideNext || ch.mode === "leave";
            if (out && ch.pos.y < 0.3)
                ch.alpha = Math.max(0, ch.alpha - dt * 3);
            else if (ch.alpha < 1)
                ch.alpha = Math.min(1, ch.alpha + dt * 3);
            if (!ch.path.length) {
                if (ch.rideNext) {
                    startRide(ch);
                    floorsChanged = true;
                }
                else if (ch.mode === "leave") {
                    ch.g.remove();
                    chars.delete(ch.key);
                    continue;
                }
                else if (ch.spot) {
                    placeAt(ch, ch.spot);
                    arrived = true;
                }
            }
            paint(ch);
        }
        if (arrived)
            refreshDecor();
        if (floorsChanged)
            renderTabs();
        sortObjects();
        if (moving)
            kick();
        else
            last = 0;
    }
    function kick() {
        if (!raf && !paused())
            raf = requestAnimationFrame(step);
    }
    function finishMoves() {
        if (raf)
            cancelAnimationFrame(raf);
        raf = 0;
        last = 0;
        for (const ch of [...chars.values()]) {
            if (ch.mode === "leave") {
                ch.g.remove();
                chars.delete(ch.key);
                continue;
            }
            if (ch.spot)
                placeAt(ch, ch.spot);
            paint(ch);
        }
        refreshDecor();
        sortObjects();
    }
    function applyHidden() {
        root.classList.toggle("mos-h-hidden", hidden);
        body.hidden = hidden;
        toggle.textContent = hidden ? "Afficher" : "Masquer";
        toggle.setAttribute("aria-expanded", String(!hidden));
        toggle.title = hidden ? "Afficher la vue hôtel" : "Masquer la vue hôtel";
    }
    toggle.addEventListener("click", () => {
        hidden = !hidden;
        try {
            localStorage.setItem(STORE_KEY, hidden ? "1" : "0");
        }
        catch { /* stockage indisponible */ }
        applyHidden();
        if (hidden)
            finishMoves();
        else if (lastU) {
            instantNext = true;
            update(lastU);
        }
    });
    applyHidden();
    paintChairs(new Map());
    sortObjects();
    return {
        el: root,
        update,
        setPaused(p) {
            hostPaused = p;
            root.classList.toggle("mos-paused", p);
            if (p)
                finishMoves();
            else {
                instantNext = true;
                kick();
            }
        },
        dispose() {
            if (raf)
                cancelAnimationFrame(raf);
            raf = 0;
            root.remove();
        },
    };
}
