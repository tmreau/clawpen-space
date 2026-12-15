// Vue « hôtel » isométrique façon Habbo : une pièce, un îlot de bureaux par pôle d'agent.
// Les sessions invoquées (spawnedBy) entrent par la porte et vont s'asseoir à leur bureau.
const NS = "http://www.w3.org/2000/svg";
const HW = 16; // demi-largeur d'une tuile
const HH = 8; // demi-hauteur d'une tuile
const W = 24; // tuiles en x
const D = 18; // tuiles en y
const WALL = 64;
const OX = D * HW + 24;
const OY = WALL + 40;
const VW = (W + D) * HW + 48;
const VH = OY + (W + D) * HH + 36;
const SPEED = 3.2; // tuiles par seconde
const P = 1.6; // taille d'un pixel de sprite
const DESK_H = 12;
const SEATS_PER_POLE = 6;
const DOOR = { x: 0.5, y: 11.5 };
const OUTSIDE = { x: -0.6, y: 11.5 };
const AISLE_ROW = 11.5; // couloir principal (porte)
const AISLE_TOP = 5.5; // couloir devant le pôle directeur
const AISLE_COL = 7.5; // couloir vertical vers le pôle directeur
const POLE_COLORS = ["#e3b341", "#4f7cff", "#2ea36b", "#a35cf0", "#e2574c", "#1aa3b8", "#e39b2d"];
const SHIRTS = ["#4f7cff", "#e2574c", "#2ea36b", "#a35cf0", "#e39b2d", "#1aa3b8", "#d4478f", "#6b7a8f"];
const HAIRS = ["#3b2a20", "#1d1d1d", "#a0622d", "#d9b26f", "#6d4c41", "#9e9e9e", "#c0392b"];
const PANTS = ["#3a4352", "#2c3e50", "#4a3b2a", "#24323f"];
const SKINS = ["#f1c9a5", "#e0ac7e", "#c68c5a", "#8d5a3b", "#f5d6bf"];
const STATE_COLOR = { work: "#3ccf7a", wait: "#f0b429", block: "#ef4444", idle: "#7b8794" };
const STATE_LABEL = { work: "au travail", wait: "en attente", block: "bloquée", idle: "en pause" };
const BUBBLE = { work: "…", wait: "?", block: "!", idle: "z" };
// 4 tuiles de large (chaises, 2 bureaux, chaises) × 3 de profondeur.
const POLES = [
    { idx: 0, ox: 10, oy: 1, director: true, color: POLE_COLORS[0] },
    { idx: 1, ox: 2, oy: 7, director: false, color: POLE_COLORS[1] },
    { idx: 2, ox: 9, oy: 7, director: false, color: POLE_COLORS[2] },
    { idx: 3, ox: 16, oy: 7, director: false, color: POLE_COLORS[3] },
    { idx: 4, ox: 2, oy: 13, director: false, color: POLE_COLORS[4] },
    { idx: 5, ox: 9, oy: 13, director: false, color: POLE_COLORS[5] },
    { idx: 6, ox: 16, oy: 13, director: false, color: POLE_COLORS[6] },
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
    if (p.director) {
        return [DOOR, { x: AISLE_COL, y: AISLE_ROW }, { x: AISLE_COL, y: AISLE_TOP }, { x: c.x, y: AISLE_TOP }, c];
    }
    return [DOOR, { x: c.x, y: AISLE_ROW }, c];
}
const sx = (x, y) => (x - y) * HW + OX;
const sy = (x, y) => (x + y) * HH + OY;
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
/** Boîte isométrique entre (x0,y0) et (x1,y1), de hauteur h, posée à l'altitude z. */
function box(x0, y0, x1, y1, h, z, top, left, right) {
    const g = sv("g");
    const P2 = (x, y, up) => [sx(x, y), sy(x, y) - up];
    g.append(poly([P2(x0, y1, z), P2(x1, y1, z), P2(x1, y1, z + h), P2(x0, y1, z + h)], { fill: left }), poly([P2(x1, y0, z), P2(x1, y1, z), P2(x1, y1, z + h), P2(x1, y0, z + h)], { fill: right }), poly([P2(x0, y0, z + h), P2(x1, y0, z + h), P2(x1, y1, z + h), P2(x0, y1, z + h)], { fill: top }));
    return g;
}
function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const c = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
    return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`;
}
// ---------- Sprites (pixel art, 11 px de large) ----------
const HEAD_F = ["...HHHHH...", "..HHHHHHH..", ".HHHHHHHHH.", ".HSSSSSSSH.", ".SSESSSESS.", ".SSSSSSSSS.", "..SSSMSSS..", "...SSSSS...", "....SSS...."];
const HEAD_B = ["...HHHHH...", "..HHHHHHH..", ".HHHHHHHHH.", ".HHHHHHHHH.", ".HHHHHHHHH.", ".HHHHHHHHH.", "..HHHHHHH..", "...SSSSS...", "....SSS...."];
const HEAD_R = ["...GGGGG...", "..GGGGGGG..", ".GGGGGGGGG.", ".GVVVVVVVG.", ".GVVGGGVVG.", ".GGGGGGGGG.", "..GGGAGGG..", "...GGGGG...", "....GGG...."];
const HEAD_RB = ["...GGGGG...", "..GGGGGGG..", ".GGGGGGGGG.", ".GGGGGGGGG.", ".GGGGGGGGG.", ".GGGGGGGGG.", "..GGGGGGG..", "...GGGGG...", "....GGG...."];
const TORSO = ["..BBBBBBB..", ".BBBBBBBBB.", "SBBBBBBBBBS", "SBBBBBBBBBS", "S.BBBBBBB.S"];
const LEGS_STAND = ["..PPPPPPP..", "..PPP.PPP..", "..PPP.PPP..", "..PPP.PPP..", "..PPP.PPP..", "..KKK.KKK.."];
const LEGS_W1 = ["..PPPPPPP..", "..PPP.PPP..", "..PPP.PPP..", "..PPP.PPP..", "..KKK.PPP..", "......KKK.."];
const LEGS_W2 = ["..PPPPPPP..", "..PPP.PPP..", "..PPP.PPP..", "..PPP.PPP..", "..PPP.KKK..", "..KKK......"];
const LEGS_SIT = ["..PPPPPPP..", "..PPPPPPP..", "..KKK.KKK.."];
function spriteRows(view, pose, robot) {
    const head = robot ? (view === "f" ? HEAD_R : HEAD_RB) : view === "f" ? HEAD_F : HEAD_B;
    const legs = pose === "sit" ? LEGS_SIT : pose === "w1" ? LEGS_W1 : pose === "w2" ? LEGS_W2 : LEGS_STAND;
    return [...head, ...TORSO, ...legs];
}
function drawSprite(rows, pal, flip) {
    const g = sv("g", { "shape-rendering": "crispEdges" });
    const h = rows.length;
    rows.forEach((row, y) => {
        let x = 0;
        while (x < row.length) {
            const c = row[x];
            let w = 1;
            while (x + w < row.length && row[x + w] === c)
                w++;
            const fill = pal[c];
            if (c !== "." && fill) {
                const px = flip ? row.length - x - w : x;
                g.append(sv("rect", { x: ((px - row.length / 2) * P).toFixed(1), y: ((y - h) * P).toFixed(1), width: (w * P).toFixed(1), height: P.toFixed(1), fill }));
            }
            x += w;
        }
    });
    return g;
}
function lookOf(s) {
    const h = hash(s.key);
    return {
        hair: HAIRS[h % HAIRS.length],
        skin: SKINS[(h >> 4) % SKINS.length],
        shirt: SHIRTS[(h >> 7) % SHIRTS.length],
        pants: PANTS[(h >> 10) % PANTS.length],
        robot: s.role === "cron",
    };
}
// Direction écran : +x = bas-droite, +y = bas-gauche.
function viewOf(dir) {
    switch (dir) {
        case "px": return { view: "f", flip: false };
        case "py": return { view: "f", flip: true };
        case "nx": return { view: "b", flip: true };
        default: return { view: "b", flip: false };
    }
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
    head.append(h2, info);
    const svg = sv("svg", { viewBox: `0 0 ${VW} ${VH}`, class: "mos-h-svg", role: "img", "aria-label": "Plan isométrique de l'open space" });
    const floorL = sv("g");
    const signL = sv("g");
    const objL = sv("g");
    svg.append(floorL, objL, signL);
    const caption = document.createElement("div");
    caption.className = "mos-h-cap";
    caption.setAttribute("aria-live", "polite");
    root.append(head, svg, caption);
    // ---------- Décor statique ----------
    const tileA = "#d8cdbd", tileB = "#cdc1b0";
    for (let x = 0; x < W; x++) {
        for (let y = 0; y < D; y++) {
            floorL.append(poly([[sx(x, y), sy(x, y)], [sx(x + 1, y), sy(x + 1, y)], [sx(x + 1, y + 1), sy(x + 1, y + 1)], [sx(x, y + 1), sy(x, y + 1)]], { fill: (x + y) % 2 ? tileA : tileB }));
        }
    }
    // Murs du fond (gauche le long de x=0, droit le long de y=0).
    const wl = (x, y, up) => [sx(x, y), sy(x, y) - up];
    floorL.append(poly([wl(0, 0, 0), wl(0, D, 0), wl(0, D, WALL), wl(0, 0, WALL)], { fill: "#8fa6bd" }), poly([wl(0, 0, 0), wl(W, 0, 0), wl(W, 0, WALL), wl(0, 0, WALL)], { fill: "#adc0d3" }), poly([wl(0, D, WALL), wl(0, 0, WALL), wl(W, 0, WALL), wl(W, 0, WALL + 5), wl(0, 0, WALL + 5), wl(0, D, WALL + 5)], { fill: "#6f8499" }));
    // Fenêtres sur le mur droit.
    for (const wx of [3, 9, 15, 20]) {
        floorL.append(poly([wl(wx, 0, 22), wl(wx + 2.4, 0, 22), wl(wx + 2.4, 0, 52), wl(wx, 0, 52)], { fill: "#d7ecff", stroke: "#5b7189", "stroke-width": 1.5 }));
    }
    // Porte sur le mur gauche, au bout du couloir principal.
    floorL.append(poly([wl(0, 11, 0), wl(0, 12, 0), wl(0, 12, 44), wl(0, 11, 44)], { fill: "#3b2f2a" }), poly([wl(0, 11, 0), wl(0, 11, 44), wl(0, 12, 44), wl(0, 12, 0), wl(0, 12.15, 0), wl(0, 12.15, 47), wl(0, 10.85, 47), wl(0, 10.85, 0)], { fill: "#6b4f3a" }), poly([[sx(0, 11), sy(0, 11)], [sx(1, 11), sy(1, 11)], [sx(1, 12), sy(1, 12)], [sx(0, 12), sy(0, 12)]], { fill: "#9c3d32", opacity: 0.85 }));
    // Plante décorative.
    const plant = (x, y) => {
        const g = box(x + 0.3, y + 0.3, x + 0.7, y + 0.7, 9, 0, "#a0522d", "#7a3e22", "#8b4726");
        const cx = sx(x + 0.5, y + 0.5), cy = sy(x + 0.5, y + 0.5) - 9;
        g.append(sv("circle", { cx, cy: cy - 10, r: 9, fill: "#3f8f4a" }), sv("circle", { cx: cx - 5, cy: cy - 15, r: 6, fill: "#4fa85b" }), sv("circle", { cx: cx + 5, cy: cy - 17, r: 6, fill: "#5cb868" }));
        return g;
    };
    const statics = [];
    statics.push({ el: plant(22, 1), d: 23.5 }, { el: plant(1, 1), d: 2.5 }, { el: plant(22, 16), d: 38.5 });
    const monitors = new Map(); // `${pole}:${seat}` → écran
    for (const p of POLES) {
        // Tapis de pôle.
        const r = [[p.ox - 0.35, p.oy - 0.35], [p.ox + 4.35, p.oy - 0.35], [p.ox + 4.35, p.oy + 3.35], [p.ox - 0.35, p.oy + 3.35]];
        floorL.append(poly(r.map(([x, y]) => [sx(x, y), sy(x, y)]), { fill: p.color, opacity: p.director ? 0.32 : 0.22 }));
        for (const s of SEATS[p.idx]) {
            const dk = box(s.desk.x + 0.04, s.desk.y + 0.06, s.desk.x + 0.96, s.desk.y + 0.94, DESK_H, 0, p.director ? "#7a4e2d" : "#caa77b", p.director ? "#5c3a21" : "#a8865c", p.director ? "#6a4428" : "#957650");
            // Écran posé sur le bureau, orienté vers la chaise.
            const mx = s.face === "px" ? s.desk.x + 0.62 : s.desk.x + 0.38;
            const y0 = s.desk.y + 0.22, y1 = s.desk.y + 0.78;
            const scr = poly([[sx(mx, y0), sy(mx, y0) - DESK_H - 2], [sx(mx, y1), sy(mx, y1) - DESK_H - 2], [sx(mx, y1), sy(mx, y1) - DESK_H - 13], [sx(mx, y0), sy(mx, y0) - DESK_H - 13]], { fill: "#2b3440", stroke: "#1b2129", "stroke-width": 1 });
            dk.append(scr);
            monitors.set(`${p.idx}:${s.i}`, scr);
            statics.push({ el: dk, d: s.desk.x + s.desk.y + 1 });
            // Chaise : assise + dossier du côté opposé au bureau.
            const cx0 = s.tile.x + 0.25, cx1 = s.tile.x + 0.75, cy0 = s.tile.y + 0.25, cy1 = s.tile.y + 0.75;
            const seat = box(cx0, cy0, cx1, cy1, 3, 6, p.color, shade(p.color, 0.7), shade(p.color, 0.82));
            seat.prepend(box(s.tile.x + 0.45, s.tile.y + 0.45, s.tile.x + 0.55, s.tile.y + 0.55, 6, 0, "#555", "#333", "#444"));
            statics.push({ el: seat, d: s.tile.x + s.tile.y + 0.9 });
            const bx0 = s.face === "px" ? s.tile.x + 0.16 : s.tile.x + 0.74;
            const back = box(bx0, cy0, bx0 + 0.1, cy1, 14, 8, shade(p.color, 1.1), shade(p.color, 0.65), shade(p.color, 0.8));
            statics.push({ el: back, d: s.tile.x + s.tile.y + (s.face === "px" ? 0.6 : 1.95) });
        }
    }
    // Plaques de pôle (couche au sol, sous les personnages).
    const signs = POLES.map((p) => {
        const fx = p.ox + 2.4, fy = p.oy + 4.5;
        const g = sv("g", { transform: `translate(${sx(fx, fy).toFixed(1)},${sy(fx, fy).toFixed(1)})` });
        const bg = sv("rect", { x: -40, y: -8, width: 80, height: 21, rx: 4, fill: "rgba(20,24,30,.72)", stroke: p.color, "stroke-width": 1.2 });
        const title = sv("text", { x: 0, y: 2, "text-anchor": "middle", class: "mos-h-sign" });
        const sub = sv("text", { x: 0, y: 10.5, "text-anchor": "middle", class: "mos-h-sign2" });
        g.append(bg, title, sub);
        signL.append(g);
        return { g, title, sub, bg };
    });
    // ---------- Personnages ----------
    const chars = new Map();
    const seatOwner = POLES.map(() => new Array(SEATS_PER_POLE).fill(null));
    let selected = null;
    let initialized = false;
    let paused = false;
    let raf = 0;
    let last = 0;
    let orderSig = "";
    let poleOf = new Map();
    const ids = new WeakMap();
    let nextId = 1;
    const idOf = (e) => { let v = ids.get(e); if (v == null) {
        v = nextId++;
        ids.set(e, v);
    } return v; };
    function buildChar(s) {
        const g = sv("g", { class: "mos-h-ch", tabindex: "0", role: "button" });
        const ring = sv("ellipse", { cx: 0, cy: 0, rx: 11, ry: 5.5, class: "mos-h-ring" });
        const shadow = sv("ellipse", { cx: 0, cy: 0, rx: 8, ry: 3.5, fill: "rgba(0,0,0,.22)" });
        const body = sv("g", { class: "mos-h-body" });
        const bubble = sv("g", { class: "mos-h-bub" });
        const t = sv("title");
        g.append(t, ring, shadow, body, bubble);
        const ch = {
            key: s.key, seat: null, pos: { ...OUTSIDE }, path: [], mode: "stand", dir: "px", look: lookOf(s), data: s,
            g, body, bubble, ring, spriteKey: "", stepT: 0, alpha: 1, note: null,
        };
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
        const key = `${view}${flip ? 1 : 0}${pose}`;
        if (key !== ch.spriteKey) {
            ch.spriteKey = key;
            const L = ch.look;
            const pal = L.robot
                ? { G: "#9aa7b5", V: "#38e0ff", A: "#ff6b6b", B: "#7d8a99", S: "#9aa7b5", P: "#5f6b78", K: "#3d4650" }
                : { H: L.hair, S: L.skin, E: "#2b2b2b", M: "#a0524a", B: L.shirt, P: L.pants, K: "#222" };
            ch.body.replaceChildren(drawSprite(spriteRows(view, pose, L.robot), pal, flip));
        }
        const lift = sit ? 7 : 0;
        ch.body.setAttribute("transform", `translate(0,${-lift})`);
        const top = -(sit ? 17 : 20) * P - lift - 6;
        // Bulle d'état au-dessus de la tête (ou note d'arrivée).
        const label = ch.note ?? (sit ? BUBBLE[ch.data.s] : null);
        const bk = `${label}|${ch.data.s}|${top}`;
        if (ch.bubble.dataset.k !== bk) {
            ch.bubble.dataset.k = bk;
            ch.bubble.replaceChildren();
            if (label) {
                const w = ch.note ? Math.max(40, label.length * 5.6 + 12) : 16;
                const col = ch.note ? "#ffffff" : STATE_COLOR[ch.data.s];
                ch.bubble.append(sv("rect", { x: -w / 2, y: top - 13, width: w, height: 13, rx: 6, fill: col, stroke: "#1b2129", "stroke-width": 1 }), sv("text", { x: 0, y: top - 3.2, "text-anchor": "middle", class: ch.note ? "mos-h-note" : "mos-h-bubt" }));
                ch.bubble.lastElementChild.textContent = label;
            }
        }
        ch.g.classList.toggle("mos-h-work", sit && ch.data.s === "work");
        ch.g.classList.toggle("mos-h-idle", sit && ch.data.s === "idle");
        ch.g.classList.toggle("mos-h-sel", selected === ch.key);
        ch.g.setAttribute("aria-label", `${ch.data.title} — ${STATE_LABEL[ch.data.s]}`);
        ch.g.firstElementChild.textContent = `${ch.data.title}\n${ch.data.agentId} · ${STATE_LABEL[ch.data.s]}${ch.data.by ? `\nInvoquée par ${ch.data.by.split(":")[1] ?? "?"}` : ""}`;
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
    function dirToward(a, b) {
        const dx = b.x - a.x, dy = b.y - a.y;
        if (Math.abs(dx) >= Math.abs(dy))
            return dx >= 0 ? "px" : "nx";
        return dy >= 0 ? "py" : "ny";
    }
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
        if (opts.reducedMotion() || paused) {
            ch.g.remove();
            chars.delete(ch.key);
            return;
        }
        ch.mode = "leave";
        ch.note = null;
        const from = ch.seat ? pathTo(ch.seat).slice(0, -1).reverse() : [DOOR];
        ch.path = [...from, OUTSIDE];
        ch.seat = null;
        kick();
    }
    function assignPoles(agents, sessions) {
        const map = new Map();
        const director = agents.find((a) => a.id === "main")?.id ?? agents[0]?.id ?? "main";
        map.set(director, 0);
        let next = 1;
        const ids = [...agents.map((a) => a.id), ...sessions.map((s) => s.agentId)];
        for (const id of ids) {
            if (map.has(id) || next >= POLES.length)
                continue;
            map.set(id, next++);
        }
        return map;
    }
    function update(u) {
        selected = u.selected;
        poleOf = assignPoles(u.agents, u.sessions);
        const byId = new Map(u.agents.map((a) => [a.id, a]));
        const rank = { work: 0, wait: 1, block: 2, idle: 3 };
        const want = new Map(u.sessions.map((s) => [s.key, s]));
        // Départs.
        for (const ch of [...chars.values()]) {
            if (ch.mode === "leave")
                continue;
            const s = want.get(ch.key);
            const pole = s ? poleOf.get(s.agentId) : undefined;
            if (!s || pole == null || (ch.seat && ch.seat.pole !== pole))
                leave(ch);
        }
        // Arrivées, par priorité (actives d'abord).
        const queued = new Map();
        const ordered = [...u.sessions].sort((a, b) => rank[a.s] - rank[b.s]);
        for (const s of ordered) {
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
            const walkIn = initialized && u.loaded && !!s.by && u.fresh.has(s.key) && !opts.reducedMotion() && !paused;
            if (walkIn) {
                ch.seat = seat;
                ch.mode = "enter";
                ch.pos = { ...OUTSIDE };
                ch.path = pathTo(seat);
                ch.alpha = 0;
                const from = s.by.split(":")[1] ?? "?";
                ch.note = from !== s.agentId ? `envoyé par ${from}` : "sous-agent";
                kick();
            }
            else {
                sitAt(ch, seat);
            }
        }
        if (u.loaded)
            initialized = true;
        // Plaques et écrans.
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
        const agentOfPole = new Map([...poleOf.entries()].map(([id, i]) => [i, id]));
        POLES.forEach((p, i) => {
            const id = agentOfPole.get(i);
            const a = id ? byId.get(id) : undefined;
            const sg = signs[i];
            const name = id ? `${a?.emoji ? a.emoji + " " : ""}${a?.name ?? id}` : "Pôle libre";
            sg.title.textContent = p.director ? `★ ${name}` : name;
            const c = counts.get(i);
            const q = queued.get(i) ?? 0;
            sg.sub.textContent = id
                ? `${p.director ? "pôle directeur · " : ""}${c?.n ?? 0}/${SEATS_PER_POLE}${c?.busy ? ` · ${c.busy} au travail` : ""}${q ? ` · +${q} en attente` : ""}`
                : "aucun agent";
            sg.g.classList.toggle("mos-h-free", !id);
            const w = Math.max(70, Math.max(sg.title.textContent.length * 5.4, sg.sub.textContent.length * 4.1) + 12);
            sg.bg.setAttribute("width", String(w));
            sg.bg.setAttribute("x", String(-w / 2));
        });
        for (const p of POLES) {
            for (const s of SEATS[p.idx]) {
                const owner = seatOwner[p.idx][s.i];
                const ch = owner ? chars.get(owner) : undefined;
                const on = ch && ch.mode === "sit";
                const m = monitors.get(`${p.idx}:${s.i}`);
                m.setAttribute("fill", on ? STATE_COLOR[ch.data.s] : "#2b3440");
                m.classList.toggle("mos-h-glow", !!on && ch.data.s === "work");
            }
        }
        const unplaced = u.sessions.filter((s) => !poleOf.has(s.agentId)).length;
        const seated = [...chars.values()].filter((c) => c.mode !== "leave").length;
        info.textContent = `${seated} personnage${seated > 1 ? "s" : ""} dans la pièce`
            + ([...queued.values()].reduce((a, b) => a + b, 0) ? ` · ${[...queued.values()].reduce((a, b) => a + b, 0)} sans bureau libre` : "")
            + (unplaced ? ` · ${unplaced} session${unplaced > 1 ? "s" : ""} d'agents sans pôle` : "");
        const sel = selected ? chars.get(selected) : undefined;
        caption.textContent = sel ? `Sélection : ${sel.data.title} — ${sel.data.agentId} · ${STATE_LABEL[sel.data.s]} (détail dans le panneau en haut)` : "Clique sur un personnage pour le sélectionner.";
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
        if (paused)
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
                    refreshMonitor(ch);
                }
            }
            else if (ch.mode === "leave") {
                if (ch.pos.x < 0.4)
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
    function refreshMonitor(ch) {
        if (!ch.seat)
            return;
        const m = monitors.get(`${ch.seat.pole}:${ch.seat.i}`);
        m?.setAttribute("fill", STATE_COLOR[ch.data.s]);
        m?.classList.toggle("mos-h-glow", ch.data.s === "work");
    }
    function kick() {
        if (!raf && !paused)
            raf = requestAnimationFrame(step);
    }
    sortObjects();
    return {
        el: root,
        update,
        setPaused(p) {
            paused = p;
            root.classList.toggle("mos-paused", p);
            if (p) {
                if (raf)
                    cancelAnimationFrame(raf);
                raf = 0;
                last = 0;
                // En pause, on termine les trajets immédiatement.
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
