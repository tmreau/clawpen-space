// Vue « hôtel » isométrique façon Habbo Hotel : un open space de startup, un bureau de direction vitré
// et un îlot de bureaux par pôle d'agent. Les sessions invoquées (spawnedBy) entrent par la porte et
// vont s'asseoir à leur bureau.
const NS = "http://www.w3.org/2000/svg";
const HW = 16;
const HH = 8;
const W = 28;
const D = 21;
const WALL = 72;
const OX = D * HW + 20;
const OY = WALL + 34;
const VW = (W + D) * HW + 40;
const VH = OY + (W + D) * HH + 30;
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
const ROW_A = 9.5; // couloir au-dessus de la rangée A
const ROW_B = 14.5; // couloir entre les rangées A et B
const OFFICE_ROW = 6.5; // couloir intérieur du bureau de direction (passe par la porte vitrée)
const AGENT_COLORS = ["#e3b341", "#3d7bfd", "#22a565", "#9b51e0", "#e5484d", "#12a5b8", "#f08c2e"];
const HAIRS = ["#3b2a20", "#1d1d1d", "#a0622d", "#e0b866", "#6d4c41", "#b8b8b8", "#c0392b", "#2d5bd1"];
const PANTS = ["#33415c", "#2c3e50", "#4a3b2a", "#5b6170", "#1f2933"];
const SKINS = ["#f6d2b5", "#ecb78f", "#cf9466", "#9a6141", "#6e4430"];
const STATE_COLOR = { work: "#2fbf71", wait: "#f0b429", block: "#e5484d", idle: "#8a96a3" };
const STATE_LABEL = { work: "au travail", wait: "en attente", block: "bloquée", idle: "en pause" };
const BUBBLE = { work: "…", wait: "?", block: "!", idle: "zZ" };
// Îlots : 4 tuiles de large (chaises, 2 bureaux, chaises) × 3 de profondeur.
const POLES = [
    { idx: 0, ox: 2, oy: 2, director: true, aisle: OFFICE_ROW },
    { idx: 1, ox: 2, oy: 11, director: false, aisle: ROW_A },
    { idx: 2, ox: 9, oy: 11, director: false, aisle: ROW_A },
    { idx: 3, ox: 16, oy: 11, director: false, aisle: ROW_A },
    { idx: 4, ox: 2, oy: 16, director: false, aisle: ROW_B },
    { idx: 5, ox: 9, oy: 16, director: false, aisle: ROW_B },
    { idx: 6, ox: 16, oy: 16, director: false, aisle: ROW_B },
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
function pathTo(seat) {
    const p = POLES[seat.pole];
    const c = { x: seat.tile.x + 0.5, y: seat.tile.y + 0.5 };
    return [ENTRY, { x: DOOR_X, y: p.aisle }, { x: c.x, y: p.aisle }, c];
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
function sofa(x0, y0, x1, y1, color, backSide) {
    const g = sv("g");
    box(x0, y0, x1, y1, 7, 0, color, g);
    if (backSide === "x")
        box(x1 - 0.25, y0, x1, y1, 9, 7, shade(color, 0.92), g);
    else
        box(x0, y1 - 0.25, x1, y1, 9, 7, shade(color, 0.92), g);
    return { el: g, d: (x0 + x1) / 2 + (y0 + y1) / 2 + 0.2 };
}
function beanbag(x, y, color) {
    const [cx, cy] = at(x + 0.5, y + 0.5);
    const g = sv("g");
    g.append(sv("ellipse", { cx, cy: cy - 4, rx: 13, ry: 7.5, fill: shade(color, 0.75), stroke: OUTLINE, "stroke-width": 0.9 }), sv("ellipse", { cx: cx - 1, cy: cy - 8, rx: 11, ry: 7, fill: color, stroke: OUTLINE, "stroke-width": 0.9 }), sv("ellipse", { cx: cx - 4, cy: cy - 11, rx: 4, ry: 2, fill: shade(color, 1.35) }));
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
function arcade(x, y) {
    const g = box(x + 0.15, y + 0.15, x + 0.85, y + 0.85, 34, 0, "#5b2bbf");
    // Écran sur la face avant (côté +y).
    g.append(poly([at(x + 0.25, y + 0.85, 18), at(x + 0.75, y + 0.85, 18), at(x + 0.75, y + 0.85, 29), at(x + 0.25, y + 0.85, 29)], { fill: "#16f2c4", stroke: OUTLINE, "stroke-width": 0.8 }));
    g.append(poly([at(x + 0.2, y + 0.85, 31), at(x + 0.8, y + 0.85, 31), at(x + 0.8, y + 0.85, 34), at(x + 0.2, y + 0.85, 34)], { fill: "#ffcf3f" }));
    g.append(box(x + 0.2, y + 0.85, x + 0.8, y + 1.05, 2, 14, "#3a1c80"));
    return { el: g, d: x + y + 1 };
}
function counter(x0, x1) {
    const g = sv("g");
    box(x0, 0, x1, 1, 14, 0, "#f4f1ea", g, { top: "#c7a074" });
    // Machine à café + mugs.
    box(x0 + 0.4, 0.15, x0 + 1.1, 0.7, 12, 14, "#2c2c2c", g);
    g.append(poly([at(x0 + 0.55, 0.7, 18), at(x0 + 0.95, 0.7, 18), at(x0 + 0.95, 0.7, 23), at(x0 + 0.55, 0.7, 23)], { fill: "#e5484d" }));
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
function floorLamp(x, y) {
    const g = box(x + 0.42, y + 0.42, x + 0.58, y + 0.58, 30, 0, "#3b3b3b");
    const [cx, cy] = at(x + 0.5, y + 0.5, 30);
    g.append(poly([[cx - 7, cy + 2], [cx + 7, cy + 2], [cx + 4, cy - 8], [cx - 4, cy - 8]], { fill: "#ffe7a3", stroke: OUTLINE, "stroke-width": 0.9 }));
    return { el: g, d: x + y + 1 };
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
    const svg = sv("svg", { viewBox: `0 0 ${VW} ${VH}`, class: "mos-h-svg", role: "img", "aria-label": "Plan isométrique de l'open space" });
    const floorL = sv("g");
    const objL = sv("g");
    const signL = sv("g");
    svg.append(floorL, objL, signL);
    const legend = document.createElement("div");
    legend.className = "mos-h-legend";
    const caption = document.createElement("div");
    caption.className = "mos-h-cap";
    caption.setAttribute("aria-live", "polite");
    body.append(svg, legend, caption);
    root.append(head, body);
    // ---------- Sol, murs, cloisons ----------
    // Épaisseur du plancher (bords avant), comme une pièce Habbo.
    floorL.append(poly([at(0, D), at(W, D), at(W, D, -9), at(0, D, -9)], { fill: "#8f877b", stroke: OUTLINE, "stroke-width": 0.9 }), poly([at(W, 0), at(W, D), at(W, D, -9), at(W, 0, -9)], { fill: "#a69e91", stroke: OUTLINE, "stroke-width": 0.9 }));
    for (let x = 0; x < W; x++) {
        for (let y = 0; y < D; y++) {
            const office = x < 9 && y < 8;
            const fill = office ? (y % 2 ? "#c99a64" : "#bf8f5a") : (x + y) % 2 ? "#e6e2da" : "#dcd7cd";
            floorL.append(flat(x, y, x + 1, y + 1, fill, { stroke: office ? "rgba(90,55,25,.25)" : "rgba(0,0,0,.06)", "stroke-width": 0.6 }));
        }
    }
    // Murs du fond : gauche (x = 0) et droit (y = 0), avec chaperon épais et plinthe.
    const wallL = "#c5d3dd", wallR = "#dbe5ec", cap = "#f4f7f9";
    floorL.append(poly([at(0, 0), at(0, D), at(0, D, WALL), at(0, 0, WALL)], { fill: wallL, stroke: OUTLINE, "stroke-width": 0.9 }), poly([at(0, 0), at(W, 0), at(W, 0, WALL), at(0, 0, WALL)], { fill: wallR, stroke: OUTLINE, "stroke-width": 0.9 }), poly([at(0, 0), at(0, D), at(0, D, 5), at(0, 0, 5)], { fill: "#7c8b96" }), poly([at(0, 0), at(W, 0), at(W, 0, 5), at(0, 0, 5)], { fill: "#8d9ba5" }), poly([at(-0.35, D, WALL), at(-0.35, -0.35, WALL), at(W, -0.35, WALL), at(W, 0, WALL), at(0, 0, WALL), at(0, D, WALL)], { fill: cap, stroke: OUTLINE, "stroke-width": 0.9 }));
    const onWallR = (x0, x1, z0, z1, attrs) => poly([at(x0, 0, z0), at(x1, 0, z0), at(x1, 0, z1), at(x0, 0, z1)], { stroke: OUTLINE, "stroke-width": 0.9, ...attrs });
    const onWallL = (y0, y1, z0, z1, attrs) => poly([at(0, y0, z0), at(0, y1, z0), at(0, y1, z1), at(0, y0, z1)], { stroke: OUTLINE, "stroke-width": 0.9, ...attrs });
    // Fenêtres.
    for (const [a, b] of [[2.3, 5.2], [24.6, 27.4]]) {
        floorL.append(onWallR(a, b, 22, 60, { fill: "#bfe3ff" }));
        floorL.append(poly([at((a + b) / 2, 0, 22), at((a + b) / 2, 0, 60)], { stroke: "#ffffff", "stroke-width": 2 }));
    }
    floorL.append(onWallL(2, 5, 22, 60, { fill: "#bfe3ff" }));
    // Tableau dans le bureau de direction, néon, tableau blanc, affiches.
    floorL.append(onWallL(5.6, 7.4, 28, 50, { fill: "#f0b429" }), onWallL(5.85, 7.15, 32, 46, { fill: "#e5484d" }));
    floorL.append(onWallR(15.2, 18, 40, 56, { fill: "#2a1f3d" }));
    const neon = sv("text", { class: "mos-h-neon", transform: `translate(${sx(16.6, 0).toFixed(1)},${(sy(16.6, 0) - 45).toFixed(1)}) skewY(26.57)`, "text-anchor": "middle" });
    neon.textContent = "clawpen";
    floorL.append(neon);
    floorL.append(onWallL(11.5, 15, 24, 52, { fill: "#ffffff" }));
    for (const [y, z, c] of [[12, 44, "#3d7bfd"], [12.5, 38, "#e5484d"], [13.2, 31, "#22a565"]]) {
        floorL.append(poly([at(0, y, z), at(0, y + 1.6, z - 3)], { stroke: c, "stroke-width": 1.6, fill: "none" }));
    }
    floorL.append(onWallL(16.5, 18, 28, 50, { fill: "#9b51e0" }), onWallL(18.6, 20, 30, 48, { fill: "#12a5b8" }));
    floorL.append(onWallR(19.2, 23.6, 34, 48, { fill: "#f4f1ea" }));
    // Porte d'entrée sur le mur du fond.
    floorL.append(onWallR(DOOR_X - 0.62, DOOR_X + 0.62, 0, 50, { fill: "#6b4f3a" }), onWallR(DOOR_X - 0.5, DOOR_X + 0.5, 0, 46, { fill: "#2f2621" }), flat(DOOR_X - 0.5, 0, DOOR_X + 0.5, 1, "#c0392b", { opacity: 0.85 }));
    // Tapis : bureau de direction, salon.
    floorL.append(flat(1.4, 1.4, 6.6, 5.6, "#7a1f2b", { opacity: 0.55, stroke: "#e3b341", "stroke-width": 1.2 }));
    floorL.append(flat(21.6, 12, 27.4, 19.2, "#f08c2e", { opacity: 0.28, stroke: OUTLINE, "stroke-width": 0.6 }));
    const statics = [];
    // Cloisons vitrées du bureau de direction (x = 9 et y = 8), porte entre y = 6 et 7.
    const glassSeg = (x0, y0, x1, y1) => {
        const g = sv("g");
        g.append(poly([at(x0, y0), at(x1, y1), at(x1, y1, 44), at(x0, y0, 44)], { fill: "rgba(170,215,240,.38)", stroke: "#5f6f7a", "stroke-width": 1.2 }));
        g.append(poly([at(x0, y0, 44), at(x1, y1, 44)], { stroke: "#5f6f7a", "stroke-width": 3 }));
        g.append(poly([at(x0 + (x1 - x0) * 0.2, y0 + (y1 - y0) * 0.2, 12), at(x0 + (x1 - x0) * 0.45, y0 + (y1 - y0) * 0.45, 36)], { stroke: "rgba(255,255,255,.7)", "stroke-width": 1.3 }));
        statics.push({ el: g, d: (x0 + x1) / 2 + (y0 + y1) / 2 });
    };
    for (let y = 0; y < 8; y++)
        if (y !== 6)
            glassSeg(9, y, 9, y + 1);
    for (let x = 0; x < 9; x++)
        glassSeg(x, 8, x + 1, 8);
    const post = (x, y) => { const g = box(x - 0.06, y - 0.06, x + 0.06, y + 0.06, 46, 0, "#5f6f7a"); statics.push({ el: g, d: x + y + 0.1 }); };
    post(9, 6);
    post(9, 7);
    post(9, 8);
    const doorSign = sv("g", { transform: `translate(${sx(9, 6.5).toFixed(1)},${(sy(9, 6.5) - 54).toFixed(1)})` });
    doorSign.append(sv("rect", { x: -26, y: -7, width: 52, height: 13, rx: 3, fill: "#e3b341", stroke: OUTLINE, "stroke-width": 0.9 }));
    const dst = sv("text", { x: 0, y: 3, "text-anchor": "middle", class: "mos-h-doorsign" });
    dst.textContent = "DIRECTION";
    doorSign.append(dst);
    signL.append(doorSign);
    // Déco : bureau de direction.
    statics.push(bookshelf(5.6, 8.6), plant(0, 0, true), plant(8, 7), floorLamp(0, 4.2));
    statics.push(sofa(0.05, 5.3, 1, 7.8, "#3a2a22", "y"));
    // Déco : open space startup.
    statics.push(counter(19, 23.6), stool(19.6, 1.3, "#e5484d"), stool(20.8, 1.3, "#3d7bfd"), stool(22, 1.3, "#22a565"));
    statics.push(waterCooler(10.2, 0.1), plant(11.4, 0.1), plant(15.5, 0.1), plant(27, 0.1, true));
    statics.push(pingPong(17.5, 4.2), babyfoot(23.6, 7.4), arcade(26.6, 8.6), arcade(25.7, 8.6));
    statics.push(beanbag(22.3, 13.1, "#e5484d"), beanbag(24.3, 12.5, "#3d7bfd"), beanbag(25.9, 14.3, "#f0b429"), beanbag(22.8, 15.6, "#22a565"));
    statics.push(sofa(23, 18.2, 26.6, 19, "#3d7bfd", "y"), plant(27, 18.6, true), plant(0, 9.6), plant(0, 20), plant(21, 20), floorLamp(21.6, 17.6));
    // ---------- Îlots de bureaux ----------
    const deskParts = [];
    const chairs = [];
    const rugs = [];
    for (const p of POLES) {
        const rug = flat(p.ox - 0.3, p.oy - 0.3, p.ox + 4.3, p.oy + 3.3, "#999", { opacity: p.director ? 0 : 0.24 });
        rugs.push(rug);
        floorL.append(rug);
        for (const s of SEATS[p.idx]) {
            const dg = sv("g");
            const top = p.director ? "#5c3a21" : "#f7f7f4";
            const leg = p.director ? "#3d2716" : "#4a4f57";
            const dx0 = s.desk.x + 0.03, dx1 = s.desk.x + 0.97, dy0 = s.desk.y + 0.05, dy1 = s.desk.y + 0.95;
            if (p.director)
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
            if (s.face === "nx") {
                // Écran visible depuis la chaise de droite : face +x.
                screen = poly([at(mx + 0.08, s.desk.y + 0.24, DESK_H + 6), at(mx + 0.08, s.desk.y + 0.76, DESK_H + 6), at(mx + 0.08, s.desk.y + 0.76, DESK_H + 14), at(mx + 0.08, s.desk.y + 0.24, DESK_H + 14)], { fill: "#2b3440" });
                dg.append(screen);
            }
            const [lx, ly] = at(mx + 0.08, s.desk.y + 0.5, DESK_H + 9);
            const led = sv("circle", { cx: s.face === "nx" ? lx : lx - 3, cy: ly, r: 1.6, fill: "transparent" });
            dg.append(led);
            deskParts.push({ pole: p.idx, seat: s.i, led, screen });
            statics.push({ el: dg, d: s.desk.x + s.desk.y + 1 });
            // Chaise de bureau : pied, assise, dossier côté opposé au bureau.
            const cx0 = s.tile.x + 0.22, cx1 = s.tile.x + 0.78, cy0 = s.tile.y + 0.22, cy1 = s.tile.y + 0.78;
            const seatG = sv("g");
            box(s.tile.x + 0.46, s.tile.y + 0.46, s.tile.x + 0.54, s.tile.y + 0.54, 6, 0, "#3b3f45", seatG);
            box(s.tile.x + 0.3, s.tile.y + 0.3, s.tile.x + 0.7, s.tile.y + 0.7, 1, 0, "#3b3f45", seatG);
            const cushion = sv("g", { class: "mos-h-cushion" });
            seatG.append(cushion);
            statics.push({ el: seatG, d: s.tile.x + s.tile.y + 0.9 });
            const backG = sv("g", { class: "mos-h-chairback" });
            statics.push({ el: backG, d: s.tile.x + s.tile.y + (s.face === "px" ? 0.6 : 1.95) });
            chairs.push({ pole: p.idx, seat: cushion, back: backG });
            void cx0;
            void cx1;
            void cy0;
            void cy1;
        }
    }
    function paintChairs(colors) {
        let i = 0;
        for (const p of POLES) {
            for (const s of SEATS[p.idx]) {
                const c = chairs[i++];
                const col = p.director ? "#2b1d16" : colors.get(p.idx) ?? "#9aa3ad";
                c.seat.replaceChildren(box(s.tile.x + 0.22, s.tile.y + 0.22, s.tile.x + 0.78, s.tile.y + 0.78, 3, 6, col));
                const bx0 = s.face === "px" ? s.tile.x + 0.14 : s.tile.x + 0.74;
                c.back.replaceChildren(box(bx0, s.tile.y + 0.24, bx0 + 0.12, s.tile.y + 0.76, p.director ? 20 : 14, 8, col));
            }
        }
    }
    // Plaques de pôle.
    const signs = POLES.map((p) => {
        const fx = p.ox + (p.director ? 1.4 : 2.6), fy = p.oy + (p.director ? 3.6 : 4.35);
        const g = sv("g", { transform: `translate(${sx(fx, fy).toFixed(1)},${sy(fx, fy).toFixed(1)})` });
        const bg = sv("rect", { x: -40, y: -8, width: 80, height: 20, rx: 6, fill: "#ffffff", stroke: OUTLINE, "stroke-width": 1 });
        const dot = sv("circle", { cx: -32, cy: 2, r: 4, fill: "#999", stroke: OUTLINE, "stroke-width": 0.8 });
        const title = sv("text", { x: 0, y: 1.5, "text-anchor": "middle", class: "mos-h-sign" });
        const sub = sv("text", { x: 0, y: 9.5, "text-anchor": "middle", class: "mos-h-sign2" });
        g.append(bg, dot, title, sub);
        signL.append(g);
        return { g, bg, dot, title, sub };
    });
    // ---------- Personnages ----------
    const chars = new Map();
    const seatOwner = POLES.map(() => new Array(SEATS_PER_POLE).fill(null));
    let selected = null;
    let initialized = false;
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
    let poleOf = new Map();
    let colorOf = new Map();
    const ids = new WeakMap();
    let nextId = 1;
    const idOf = (e) => { let v = ids.get(e); if (v == null) {
        v = nextId++;
        ids.set(e, v);
    } return v; };
    function lookOf(s) {
        const h = hash(s.key);
        const accent = colorOf.get(s.agentId) ?? "#9aa3ad";
        const director = poleOf.get(s.agentId) === 0;
        return {
            hair: HAIRS[h % HAIRS.length],
            hairStyle: (h >> 3) % HAIR_F.length,
            skin: SKINS[(h >> 6) % SKINS.length],
            shirt: director ? "#2a3140" : accent,
            pants: director ? "#2a3140" : PANTS[(h >> 9) % PANTS.length],
            suit: director,
            robot: s.role === "cron",
            accent,
        };
    }
    function buildChar(s) {
        const g = sv("g", { class: "mos-h-ch", tabindex: "0", role: "button" });
        const ring = sv("ellipse", { cx: 0, cy: 0, rx: 12, ry: 6, class: "mos-h-ring" });
        const shadow = sv("ellipse", { cx: 0, cy: 0, rx: 9, ry: 4, fill: "rgba(0,0,0,.18)" });
        const b = sv("g", { class: "mos-h-body" });
        const bubble = sv("g", { class: "mos-h-bub" });
        g.append(sv("title"), ring, shadow, b, bubble);
        const ch = { key: s.key, seat: null, pos: { ...OUTSIDE }, path: [], mode: "sit", dir: "px", look: lookOf(s), data: s, g, body: b, bubble, spriteKey: "", stepT: 0, alpha: 1, note: null };
        const pick = () => opts.onSelect(s.key);
        g.addEventListener("click", pick);
        g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            pick();
        } });
        return ch;
    }
    function paint(ch) {
        const sit = ch.mode === "sit";
        const walking = ch.path.length > 0;
        const pose = sit ? "sit" : walking ? (Math.floor(ch.stepT * 7) % 2 ? "w1" : "w2") : "stand";
        const { view, flip } = viewOf(ch.dir);
        const L = ch.look;
        const key = `${view}${flip ? 1 : 0}${pose}${L.shirt}${L.robot}`;
        if (key !== ch.spriteKey) {
            ch.spriteKey = key;
            const pal = L.robot
                ? { G: "#b7c0ca", V: "#203040", O: "#3ff2ff", A: "#e5484d", L: "#5b6672", S: "#9aa6b2", B: L.accent, C: shade(L.accent, 0.8), T: shade(L.accent, 0.8), h: "#9aa6b2", P: "#5b6672", K: "#2e353d" }
                : {
                    H: L.hair, Y: L.accent, S: L.skin, E: "#1d1915", M: "#b0574f", h: L.skin,
                    B: L.shirt, A: shade(L.shirt, 0.86), C: L.suit ? "#ffffff" : shade(L.shirt, 0.86), T: L.suit ? "#e3b341" : L.shirt,
                    P: L.pants, K: "#2a2420",
                };
            ch.body.replaceChildren(drawAvatar(avatarRows(L, view, pose), pal, flip));
        }
        const lift = sit ? 8 : 0;
        ch.body.setAttribute("transform", `translate(0,${-lift})`);
        const rows = sit ? 22 : 25;
        const top = -(rows + 1) * PX - lift - 5;
        const label = ch.note ?? (sit ? BUBBLE[ch.data.s] : null);
        const bk = `${label}|${ch.data.s}|${top}`;
        if (ch.bubble.dataset.k !== bk) {
            ch.bubble.dataset.k = bk;
            ch.bubble.replaceChildren();
            if (label) {
                // Bulle façon Habbo : blanche, contour sombre, petite queue.
                const w = ch.note ? label.length * 4.6 + 16 : 22;
                const y0 = top - 13;
                ch.bubble.append(sv("path", { d: `M${-w / 2 + 5},${y0} h${w - 10} a5,5 0 0 1 5,5 v3 a5,5 0 0 1 -5,5 h${-(w / 2 - 8)} l-3,4 l-3,-4 h${-(w / 2 - 8)} a5,5 0 0 1 -5,-5 v-3 a5,5 0 0 1 5,-5 z`, fill: "#ffffff", stroke: "#1d1915", "stroke-width": 1 }), sv("circle", { cx: -w / 2 + 6, cy: y0 + 6.5, r: 2.6, fill: ch.note ? ch.look.accent : STATE_COLOR[ch.data.s] }));
                const t = sv("text", { x: 3, y: y0 + 9.2, "text-anchor": "middle", class: ch.note ? "mos-h-note" : "mos-h-bubt" });
                t.textContent = label;
                ch.bubble.append(t);
            }
        }
        ch.g.classList.toggle("mos-h-work", sit && ch.data.s === "work");
        ch.g.classList.toggle("mos-h-idle", sit && ch.data.s === "idle");
        ch.g.classList.toggle("mos-h-sel", selected === ch.key);
        ch.g.setAttribute("aria-label", `${ch.data.title} — ${ch.data.agentId} · ${STATE_LABEL[ch.data.s]}`);
        ch.g.firstElementChild.textContent = `${ch.data.title}\nPôle ${ch.data.agentId} · ${STATE_LABEL[ch.data.s]}${ch.data.by ? `\nInvoquée par ${ch.data.by.split(":")[1] ?? "?"}` : ""}`;
        ch.g.setAttribute("transform", `translate(${sx(ch.pos.x, ch.pos.y).toFixed(1)},${sy(ch.pos.x, ch.pos.y).toFixed(1)})`);
        ch.g.style.opacity = String(ch.alpha);
    }
    function sitAt(ch, seat) {
        ch.seat = seat;
        ch.pos = { x: seat.tile.x + 0.5, y: seat.tile.y + 0.5 };
        ch.path = [];
        ch.mode = "sit";
        ch.dir = seat.face;
        ch.note = null;
        ch.alpha = 1;
    }
    const dirToward = (a, b) => {
        const dx = b.x - a.x, dy = b.y - a.y;
        if (Math.abs(dx) >= Math.abs(dy))
            return dx >= 0 ? "px" : "nx";
        return dy >= 0 ? "py" : "ny";
    };
    function freeSeat(pole, key) {
        const own = seatOwner[pole];
        const i = own.indexOf(null);
        if (i < 0)
            return null;
        own[i] = key;
        return SEATS[pole][i];
    }
    function releaseSeat(ch) {
        if (!ch.seat)
            return;
        const own = seatOwner[ch.seat.pole];
        if (own[ch.seat.i] === ch.key)
            own[ch.seat.i] = null;
    }
    function leave(ch) {
        releaseSeat(ch);
        if (opts.reducedMotion() || paused()) {
            ch.g.remove();
            chars.delete(ch.key);
            return;
        }
        const back = ch.seat ? pathTo(ch.seat).slice(0, -1).reverse() : [ENTRY];
        ch.mode = "leave";
        ch.note = null;
        ch.path = [...back, OUTSIDE];
        ch.seat = null;
        kick();
    }
    function assignPoles(agents, sessions) {
        const map = new Map();
        const director = agents.find((a) => a.id === "main")?.id ?? agents[0]?.id ?? "main";
        map.set(director, 0);
        let next = 1;
        for (const id of [...agents.map((a) => a.id), ...sessions.map((s) => s.agentId)]) {
            if (map.has(id) || next >= POLES.length)
                continue;
            map.set(id, next++);
        }
        return map;
    }
    let lastU = null;
    function update(u) {
        lastU = u;
        if (hidden)
            return;
        selected = u.selected;
        poleOf = assignPoles(u.agents, u.sessions);
        colorOf = new Map([...poleOf.entries()].map(([id, i]) => [id, AGENT_COLORS[i]]));
        const byId = new Map(u.agents.map((a) => [a.id, a]));
        const rank = { work: 0, wait: 1, block: 2, idle: 3 };
        const want = new Map(u.sessions.map((s) => [s.key, s]));
        for (const ch of [...chars.values()]) {
            if (ch.mode === "leave")
                continue;
            const s = want.get(ch.key);
            const pole = s ? poleOf.get(s.agentId) : undefined;
            if (!s || pole == null || (ch.seat && ch.seat.pole !== pole))
                leave(ch);
        }
        const queued = new Map();
        for (const s of [...u.sessions].sort((a, b) => rank[a.s] - rank[b.s])) {
            const pole = poleOf.get(s.agentId);
            if (pole == null)
                continue;
            let ch = chars.get(s.key);
            if (ch && ch.mode === "leave") {
                ch.g.remove();
                chars.delete(s.key);
                ch = undefined;
            }
            if (ch) {
                ch.data = s;
                const nl = lookOf(s);
                if (nl.shirt !== ch.look.shirt || nl.accent !== ch.look.accent) {
                    ch.look = nl;
                    ch.spriteKey = "";
                }
                continue;
            }
            const seat = freeSeat(pole, s.key);
            if (!seat) {
                queued.set(pole, (queued.get(pole) ?? 0) + 1);
                continue;
            }
            ch = buildChar(s);
            chars.set(s.key, ch);
            objL.append(ch.g);
            const walkIn = initialized && u.loaded && !!s.by && u.fresh.has(s.key) && !opts.reducedMotion() && !paused();
            if (walkIn) {
                ch.seat = seat;
                ch.mode = "enter";
                ch.pos = { ...OUTSIDE };
                ch.path = pathTo(seat);
                ch.alpha = 0;
                const from = s.by.split(":")[1] ?? "?";
                ch.note = from !== s.agentId ? `envoyé par ${from}` : "nouveau sous-agent";
                kick();
            }
            else
                sitAt(ch, seat);
        }
        if (u.loaded)
            initialized = true;
        // Couleurs d'agent : chaises, tapis, plaques, légende.
        const poleColor = new Map();
        for (const [, i] of poleOf)
            poleColor.set(i, AGENT_COLORS[i]);
        paintChairs(poleColor);
        const agentOfPole = new Map([...poleOf.entries()].map(([id, i]) => [i, id]));
        const counts = new Map();
        for (const ch of chars.values()) {
            if (!ch.seat || ch.mode === "leave")
                continue;
            const c = counts.get(ch.seat.pole) ?? { n: 0, busy: 0 };
            c.n++;
            if (ch.data.s === "work")
                c.busy++;
            counts.set(ch.seat.pole, c);
        }
        legend.replaceChildren();
        POLES.forEach((p, i) => {
            const id = agentOfPole.get(i);
            const a = id ? byId.get(id) : undefined;
            const col = AGENT_COLORS[i];
            if (!p.director)
                rugs[i].setAttribute("fill", id ? col : "#b9b4aa");
            const sg = signs[i];
            const name = id ? `${a?.emoji ? a.emoji + " " : ""}${a?.name ?? id}` : "Pôle libre";
            sg.title.textContent = name;
            const c = counts.get(i);
            const q = queued.get(i) ?? 0;
            sg.sub.textContent = id ? `${p.director ? "direction · " : ""}${c?.n ?? 0}/${SEATS_PER_POLE}${c?.busy ? ` · ${c.busy} au travail` : ""}${q ? ` · +${q}` : ""}` : "";
            sg.title.setAttribute("y", id ? "1.5" : "4.5");
            sg.bg.setAttribute("height", id ? "20" : "14");
            sg.dot.setAttribute("fill", id ? col : "#c9c4ba");
            sg.g.classList.toggle("mos-h-free", !id);
            const w = Math.max(76, Math.max(name.length * 5.6, sg.sub.textContent.length * 4.3) + 26);
            sg.bg.setAttribute("width", String(w));
            sg.bg.setAttribute("x", String(-w / 2));
            sg.dot.setAttribute("cx", String(-w / 2 + 8));
            if (id) {
                const it = document.createElement("span");
                it.className = "mos-h-lg";
                const sw = document.createElement("i");
                sw.style.background = col;
                it.append(sw, document.createTextNode(`${name}${p.director ? " (direction)" : ""}`));
                legend.append(it);
            }
        });
        for (const dp of deskParts) {
            const owner = seatOwner[dp.pole][dp.seat];
            const ch = owner ? chars.get(owner) : undefined;
            const on = !!ch && ch.mode === "sit";
            const col = on ? STATE_COLOR[ch.data.s] : null;
            dp.led.setAttribute("fill", col ?? "transparent");
            dp.screen?.setAttribute("fill", col ?? "#2b3440");
            dp.screen?.classList.toggle("mos-h-glow", on && ch.data.s === "work");
        }
        const unplaced = u.sessions.filter((s) => !poleOf.has(s.agentId)).length;
        const seated = [...chars.values()].filter((c) => c.mode !== "leave").length;
        const nq = [...queued.values()].reduce((a, b) => a + b, 0);
        info.textContent = `${seated} personnage${seated > 1 ? "s" : ""}` + (nq ? ` · ${nq} sans bureau libre` : "") + (unplaced ? ` · ${unplaced} session${unplaced > 1 ? "s" : ""} d'agents sans pôle` : "");
        const sel = selected ? chars.get(selected) : undefined;
        caption.textContent = sel ? `Sélection : ${sel.data.title} — pôle ${sel.data.agentId} · ${STATE_LABEL[sel.data.s]} (détail dans le panneau en haut)` : "Clique sur un personnage pour le sélectionner.";
        for (const ch of chars.values())
            paint(ch);
        sortObjects();
    }
    function sortObjects() {
        const items = [...statics];
        for (const ch of chars.values())
            items.push({ el: ch.g, d: ch.pos.x + ch.pos.y + (ch.mode === "sit" ? 0.75 : 0.5) });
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
        let moving = false;
        for (const ch of [...chars.values()]) {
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
            if (ch.mode === "enter") {
                ch.alpha = Math.min(1, ch.alpha + dt * 3);
                if (!ch.path.length && ch.seat) {
                    sitAt(ch, ch.seat);
                    if (lastU)
                        update(lastU);
                }
            }
            else if (ch.mode === "leave") {
                if (ch.pos.y < 0.3)
                    ch.alpha = Math.max(0, ch.alpha - dt * 3);
                if (!ch.path.length) {
                    ch.g.remove();
                    chars.delete(ch.key);
                    continue;
                }
            }
            paint(ch);
        }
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
            if (ch.mode === "enter" && ch.seat)
                sitAt(ch, ch.seat);
            else if (ch.mode === "leave") {
                ch.g.remove();
                chars.delete(ch.key);
                continue;
            }
            paint(ch);
        }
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
        else if (lastU)
            update(lastU);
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
            else
                kick();
        },
        dispose() {
            if (raf)
                cancelAnimationFrame(raf);
            raf = 0;
            root.remove();
        },
    };
}
