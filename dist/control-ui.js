import { defineControlUiPlugin, } from "openclaw/plugin-sdk/control-ui";
import "./control-ui.css";
import { createFeatureClient } from "openclaw/plugin-sdk/feature-contract";
import { mountHotel } from "./hotel.js";
import { computeLayout, floorName } from "./layout.js";
import { DEFAULT_CONFIG, normalizeConfig } from "./config-schema.js";
const PLUGIN_ID = "clawpp";
const PAGE_ID = "open-plan";
const LABEL = "Open plan";
const MAX_DESKS = 9;
const FALLBACK_REFRESH_MS = 12_000;
const CONFIG_REFRESH_MS = 60_000;
const RECENT_MS = 15 * 60_000;
const FRESH_MS = 6_000;
const SESSION_LIMIT = 100;
const PERIOD_MS = { "24h": 86_400_000, "7d": 7 * 86_400_000, all: Infinity };
const LBL = { work: "au travail", wait: "en attente", block: "bloquée", idle: "en pause" };
const ORD = { work: 0, wait: 1, block: 2, idle: 3 };
const RL = { main: "session", sub: "sous-agent", cron: "automation" };
const SPR = {
    p: ["...HHHHHH...", "..HHHHHHHH..", "..HSSSSSSH..", "..SSESSESS..", "..SSSSSSSS..", "...SSSSSS...", "..BBBBBBBB..", ".BBBBBBBBBB.", ".SBBBBBBBBS.", "..BBBBBBBB..", "..LLL..LLL..", "..LLL..LLL.."],
    r: ["....GGGG....", ".....AA.....", "..GGGGGGGG..", "..GVVGGVVG..", "..GGGGGGGG..", "...GGGGGG...", "..GGGGGGGG..", ".GGGGGGGGGG.", ".GGGGGGGGGG.", "..GGGGGGGG..", "..GG....GG..", "..GG....GG.."],
};
const SHIRTS = ["#4f7cff", "#e2574c", "#2ea36b", "#a35cf0", "#e39b2d", "#1aa3b8", "#d4478f", "#6b7a8f"];
const HAIRS = ["#3b2a20", "#1d1d1d", "#a0622d", "#d9b26f", "#6d4c41", "#9e9e9e"];
const NS = "http://www.w3.org/2000/svg";
function hash(input) {
    const s = String(input ?? "");
    let h = 0;
    for (let i = 0; i < s.length; i++)
        h = (h * 31 + s.charCodeAt(i)) | 0;
    return Math.abs(h);
}
function el(tag, cls, txt) {
    const e = document.createElement(tag);
    if (cls)
        e.className = cls;
    if (txt != null)
        e.textContent = txt;
    return e;
}
function sv(tag, attrs = {}) {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs))
        e.setAttribute(k, v);
    return e;
}
function sprite(kind, seed, small) {
    const svg = sv("svg", { viewBox: "0 0 12 12", class: "mos-ch", "shape-rendering": "crispEdges", "aria-hidden": "true" });
    if (small) {
        svg.style.width = "24px";
        svg.style.height = "28px";
        svg.style.left = "9px";
        svg.style.top = "9px";
    }
    const h = hash(seed);
    const pal = kind === "r"
        ? { G: "#9aa7b5", V: "#38e0ff", A: "#ff6b6b" }
        : { H: HAIRS[h % HAIRS.length], S: "#f1c9a5", E: "#2b2b2b", B: SHIRTS[(h >> 3) % SHIRTS.length], L: "#3a4352" };
    SPR[kind].forEach((row, y) => {
        let x = 0;
        while (x < row.length) {
            const c = row[x];
            let w = 1;
            while (x + w < row.length && row[x + w] === c)
                w++;
            const fill = pal[c];
            if (c !== "." && fill)
                svg.append(sv("rect", { x: String(x), y: String(y), width: String(w), height: "1", fill }));
            x += w;
        }
    });
    return svg;
}
function ago(t) {
    if (!t)
        return "—";
    const d = Math.max(0, (Date.now() - t) / 1000);
    if (d < 60)
        return "à l'instant";
    if (d < 3600)
        return `il y a ${Math.round(d / 60)} min`;
    if (d < 86400)
        return `il y a ${Math.round(d / 3600)} h`;
    return `il y a ${Math.round(d / 86400)} j`;
}
function str(v) {
    return typeof v === "string" && v.trim() ? v : null;
}
/** Normalise une ligne de session de l'hôte. Les champs hors schéma (observerDigest, abortedLastRun) sont lus prudemment. */
function norm(row) {
    const x = row;
    const k = String(row.key ?? "");
    const od = (x.observerDigest ?? {});
    const actor = (row.owner?.actor ?? {});
    const role = k.includes(":cron:") || row.createdVia === "cron" ? "cron" : (k.includes(":subagent:") || (row.spawnDepth ?? 0) > 0) ? "sub" : "main";
    const st = row.status ?? null;
    let s;
    if (row.hasActiveRun === true || st === "running")
        s = "work";
    else if (st === "queued" || st === "pending" || st === "waiting")
        s = "wait";
    else if (st === "killed" || st === "failed" || st === "timeout" || st === "interrupted" || st === "error" || x.abortedLastRun === true)
        s = "block";
    else
        s = "idle";
    const rest = k.split(":").slice(2);
    const fallbackTitle = rest.join(":") === "main" ? "Session principale" : rest[0] ?? k;
    return {
        key: k,
        agentId: row.agentId || k.split(":")[1] || "?",
        s,
        raw: st,
        role,
        title: str(row.displayName) ?? str(row.label) ?? str(row.derivedTitle) ?? str(row.autoLabel) ?? fallbackTitle,
        head: str(od.headline) ?? str(row.activitySummary?.text) ?? null,
        owner: actor.label ?? null,
        ownerType: actor.type ?? null,
        upd: Number(row.updatedAt ?? row.lastActivityAt ?? 0) || 0,
        by: str(row.spawnedBy) ?? (k.includes(":subagent:") ? str(row.parentSessionKey) : null),
        tok: row.totalTokens,
        cost: row.estimatedCostUsd,
        dev: looksLikeDev(row, k, role),
        cwd: str(x.spawnedCwd) ?? str(x.execCwd) ?? str(x.workspaceDir) ?? null,
    };
}
// Skills de développement Make.org et vocabulaire « dev » (titres, libellés, groupes).
const DEV_SKILLS = /\bmake-(feature|plan-executor|plan-resume|code-analyzer|impact-analysis|commit|worktree-init|changelog|prd-mockup|claude-settings|jira-subtask-resume)\b/i;
// Vocabulaire volontairement étroit : des mots courants (app, api, plugin, projet, web, git, build…) envoyaient
// au pôle dev des sessions qui n'en relèvent pas. Les indices structurels (dépôt, dossier de code) restent prioritaires.
const DEV_WORDS = /(^|[^\p{L}])(features?|feat|implémen\p{L}*|implement\p{L}*|refacto\p{L}*|merge request|pull request|MR|PR|hotfix|bugfix|worktrees?)(?=$|[^\p{L}])/iu;
const DEV_PATH = /\/(worktrees?|repos?|src|projects?|git)(\/|$)/i;
// Racine des projets de code de Thomas (sensible à la casse pour ne pas attraper ~/.openclaw/workspace).
const CODE_ROOT = /\/home\/[^/]+\/Workspace(\/|$)/;
/** Indices qu'une session lance du développement : worktree/dépôt, dossier de code, skill ou titre « dev ». */
function looksLikeDev(row, key, role) {
    if (role === "cron" || /:main$/.test(key))
        return false;
    const x = row;
    if (x.worktree || x.repository || x.repositoryWorkspaceId)
        return true;
    for (const f of ["spawnedCwd", "execCwd", "workspaceDir"]) {
        const v = str(x[f]);
        if (v && (DEV_PATH.test(v) || CODE_ROOT.test(v)))
            return true;
    }
    const g = str(x.group);
    if (g && /\bdev\b/i.test(g))
        return true;
    const od = (x.observerDigest ?? {});
    const text = [row.displayName, row.label, row.autoLabel, row.derivedTitle, od.headline, x.activitySummary?.text].map(str).filter(Boolean).join(" · ");
    return DEV_SKILLS.test(text) || DEV_WORDS.test(text);
}
const cssEsc = (x) => (typeof window.CSS?.escape === "function" ? window.CSS.escape(x) : x.replace(/["\\]/g, "\\$&"));
function agentInfo(a) {
    return { id: a.id, name: a.identity?.name || a.name || a.id, emoji: a.identity?.emoji || "" };
}
function mountOpenPlan(container, host, signal, initiallyPresented) {
    const uid = `mos${Math.random().toString(36).slice(2, 8)}`;
    const reduceMq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    let RM = !!reduceMq?.matches;
    const state = {
        agents: [],
        sessions: [],
        ts: 0,
        loaded: false,
        loading: true,
        err: null,
        sel: null,
        mode: "live",
        period: "24h",
        presented: initiallyPresented,
    };
    let seen = null;
    let disposed = false;
    const fresh = new Map();
    const flash = [];
    // ---------- Squelette ----------
    const root = el("section", "mos-page");
    // ---------- En-tête : titre + état du direct | filtres ; chiffres clés | légende (repliable) ----------
    const top = el("header", "mos-top");
    const titleBar = el("div", "mos-titlebar");
    const live = el("div", "mos-live");
    const liveDot = el("i", "mos-live-dot");
    const freshLine = el("span", "mos-fresh", "Chargement…");
    freshLine.setAttribute("aria-live", "polite");
    const retry = el("button", "mos-retry", "Réessayer");
    retry.type = "button";
    retry.hidden = true;
    retry.addEventListener("click", () => { void refreshAll(); });
    live.append(liveDot, freshLine, retry);
    const titleLeft = el("div", "mos-title");
    // Bloc de droite : les deux filtres en contrôles segmentés, puis le Statut (pastille « En direct »), chacun avec son intitulé.
    const filters = el("div", "mos-filters");
    const segmented = (label, aria, opts, pick) => {
        const g = el("div", "mos-filter");
        const l = el("span", "mos-filter-l", label);
        const seg = el("div", "mos-seg");
        seg.setAttribute("role", "group");
        seg.setAttribute("aria-label", aria);
        const btns = [];
        for (const [k, txt, tip] of opts) {
            const b = el("button", null, txt);
            b.type = "button";
            b.dataset.k = k;
            b.title = tip;
            b.addEventListener("click", () => pick(k));
            btns.push(b);
            seg.append(b);
        }
        g.append(l, seg);
        filters.append(g);
        return (cur) => btns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.k === cur)));
    };
    const syncPeriods = () => syncPeriod(state.period);
    const syncModes = () => syncMode(state.mode);
    const syncPeriod = segmented("Sessions", "Période des sessions affichées", [
        ["24h", "24 h", "Sessions actives ou mises à jour depuis 24 h"],
        ["7d", "7 jours", "Sessions actives ou mises à jour depuis 7 jours"],
        ["all", "Toutes", "Toutes les sessions"],
    ], (k) => { state.period = k; syncPeriods(); render(); });
    const syncMode = segmented("Liens", "Liens d'invocation affichés", [
        ["live", "En cours", "Liens des sessions en cours"],
        ["recent", "Récents", "En cours, plus ceux des 15 dernières minutes"],
        ["all", "Tous", "Tous les liens d'invocation"],
        ["none", "Aucun", "Masquer les liens d'invocation"],
    ], (k) => { state.mode = k; syncModes(); render(); });
    {
        const g = el("div", "mos-filter mos-filter-status");
        g.append(el("span", "mos-filter-l", "Statut"), live);
        filters.append(g);
    }
    titleBar.append(titleLeft, filters);
    // Chiffres clés.
    const statsBar = el("div", "mos-statsbar");
    const metrics = el("div", "mos-metrics");
    const metric = (label, cls = "") => {
        const d = el("div", "mos-m" + (cls ? " " + cls : ""));
        const b = el("b", null, "–");
        d.append(b, el("span", null, label));
        metrics.append(d);
        return b;
    };
    const mAg = metric("pôles");
    const mWk = metric("au travail", "mos-m-wk");
    const mBl = metric("bloquées", "mos-m-bk");
    const mD1 = metric("actives sur 24 h");
    // Légende : repliée par défaut, ouverte ou fermée au choix (mémorisé).
    const dot = (color, label) => {
        const sp = el("span");
        const i = el("i", "mos-dot");
        i.style.background = color;
        sp.append(i, document.createTextNode(label));
        return sp;
    };
    const lineLegend = (color, label) => {
        const sp = el("span");
        const svg = sv("svg", { width: "26", height: "8", "aria-hidden": "true" });
        svg.append(sv("line", { x1: "1", y1: "4", x2: "25", y2: "4", stroke: color, "stroke-width": "2", "stroke-dasharray": "5 4" }));
        sp.append(svg, document.createTextNode(label));
        return sp;
    };
    // Bouton « Légende » : la légende s'ouvre sur la même ligne, à sa gauche.
    const legendBox = el("div", "mos-legend");
    const legendBody = el("div", "mos-legend-body");
    legendBody.id = `${PLUGIN_ID}-legend`;
    const legendSum = el("button", "mos-legend-btn", "Légende");
    legendSum.type = "button";
    legendSum.setAttribute("aria-controls", legendBody.id);
    const group = (title, ...items) => { const g = el("div", "mos-legend-g"); g.append(el("b", null, title), ...items); return g; };
    legendBox.append(legendBody, legendSum);
    legendBody.append(group("États", dot("var(--ok)", "au travail"), dot("var(--warn)", "en attente"), dot("var(--danger)", "bloquée / interrompue"), dot("var(--muted)", "en pause")), group("Personnages", el("span", null, "🧑 session"), el("span", null, "🧒 sous-agent"), el("span", null, "🤖 automation")), group("Liens", lineLegend("var(--accent)", "entre agents"), lineLegend("var(--ok)", "dans le même pôle")));
    const LEGEND_KEY = `${PLUGIN_ID}:legend-open`;
    const setLegend = (open) => {
        legendBody.hidden = !open;
        legendBox.classList.toggle("mos-open", open);
        legendSum.setAttribute("aria-expanded", String(open));
    };
    let legendOpen = false;
    try {
        legendOpen = localStorage.getItem(LEGEND_KEY) === "1";
    }
    catch { /* stockage indisponible */ }
    setLegend(legendOpen);
    legendSum.addEventListener("click", () => {
        legendOpen = !legendOpen;
        setLegend(legendOpen);
        try {
            localStorage.setItem(LEGEND_KEY, legendOpen ? "1" : "0");
        }
        catch { /* idem */ }
    });
    statsBar.append(metrics, legendBox);
    const flashBox = el("div", "mos-flashbox");
    flashBox.setAttribute("aria-live", "polite");
    top.append(titleBar, statsBar, flashBox);
    const wrap = el("div", "mos-wrap");
    const fwrap = el("div", "mos-fwrap");
    const floor = el("div", "mos-floor");
    const links = sv("svg", { class: "mos-links", "aria-hidden": "true" });
    fwrap.append(floor, links);
    // Détail de la session sélectionnée : placé sous son pôle dans la vue liste, refermable.
    const aside = el("aside", "mos-detail");
    aside.setAttribute("aria-live", "polite");
    wrap.append(fwrap);
    let shownSel = null;
    const hotel = mountHotel({ onSelect: (k) => select(k), reducedMotion: () => RM });
    // Vue liste (pôles par étage + détail) à gauche, vue hôtel à droite ; empilées sur un écran étroit.
    const main = el("div", "mos-main");
    const listCol = el("div", "mos-col-list");
    listCol.append(wrap);
    const hotelCol = el("div", "mos-col-hotel");
    hotelCol.append(hotel.el);
    main.append(listCol, hotelCol);
    // Pleine hauteur : la zone occupe toute la hauteur visible sous l'en-tête ; la vue liste défile dans sa colonne,
    // la vue hôtel remplit la sienne. Écran étroit (colonnes empilées) : hauteur naturelle.
    const narrow = window.matchMedia?.("(max-width: 1100px)");
    // Conteneur de défilement de la page : premier ancêtre en overflow auto/scroll (qu'il déborde ou non,
    // pour que le calcul ne bascule pas d'un conteneur à l'autre entre deux passes).
    const scrollParentOf = (n) => {
        for (let p = n.parentElement; p; p = p.parentElement) {
            const oy = getComputedStyle(p).overflowY;
            if (oy === "auto" || oy === "scroll" || oy === "overlay")
                return p;
        }
        return null;
    };
    const fitHeight = () => {
        if (signal.aborted)
            return;
        if (narrow?.matches || !main.isConnected) {
            main.classList.remove("mos-fit");
            main.style.height = "";
            return;
        }
        const sp = scrollParentOf(main);
        const viewTop = sp ? sp.getBoundingClientRect().top : 0;
        const viewH = sp ? sp.clientHeight : window.innerHeight;
        const scrolled = sp ? sp.scrollTop : window.scrollY;
        const offset = main.getBoundingClientRect().top - viewTop + scrolled;
        main.classList.add("mos-fit");
        let h = Math.max(420, Math.floor(viewH - offset));
        main.style.height = `${h}px`;
        // Débordement résiduel (marges et paddings du conteneur, éléments sous la zone) : on le retranche,
        // pour qu'aucune barre de défilement n'apparaisse et que la vue hôtel ne bouge pas.
        const over = sp ? sp.scrollHeight - sp.clientHeight : document.documentElement.scrollHeight - window.innerHeight;
        if (over > 0)
            h = Math.max(420, h - over);
        const v = `${h}px`;
        main.style.height = v;
        if (sp && over > 0 && sp.scrollHeight <= sp.clientHeight)
            sp.scrollTop = 0;
    };
    // Recalcul quand la place disponible change (fenêtre, conteneur, barre d'outils qui passe sur deux lignes),
    // jamais sur la taille de la zone elle-même : pas de boucle.
    let fitRaf = 0;
    const queueFit = () => { if (!fitRaf)
        fitRaf = requestAnimationFrame(() => { fitRaf = 0; fitHeight(); }); };
    const fitObs = typeof ResizeObserver !== "undefined" ? new ResizeObserver(queueFit) : null;
    window.addEventListener("resize", queueFit);
    narrow?.addEventListener?.("change", queueFit);
    requestAnimationFrame(() => {
        fitHeight();
        const sp = scrollParentOf(main);
        fitObs?.observe(sp ?? document.documentElement);
        fitObs?.observe(top);
    });
    signal.addEventListener("abort", () => { fitObs?.disconnect(); if (fitRaf)
        cancelAnimationFrame(fitRaf); window.removeEventListener("resize", queueFit); narrow?.removeEventListener?.("change", queueFit); }, { once: true });
    // Titre : configurable (config.title), sinon « <nom de l'agent par défaut> Corp ».
    const h1 = el("h1", null, LABEL);
    titleLeft.prepend(h1);
    root.append(top, main);
    container.append(root);
    syncModes();
    syncPeriods();
    // ---------- Données ----------
    /** Direction : l'agent par défaut de la Gateway, sinon « main », sinon le premier agent. */
    const directorOf = () => {
        const ids = host.agents.rows.map((a) => a.id);
        const d = host.agents.defaultId;
        return d && ids.includes(d) ? d : ids.includes("main") ? "main" : ids[0] ?? "main";
    };
    const syncAgents = () => {
        state.agents = host.agents.rows.map(agentInfo);
    };
    // ---------- Immeuble : familles d'agents et étages (configuration du plugin) ----------
    let cfg = DEFAULT_CONFIG;
    let layout = computeLayout([], [], null, cfg);
    const relayout = (vis) => { layout = computeLayout(state.agents, vis, directorOf(), cfg); return layout; };
    /** Pièce de la vue du haut : agent titulaire du pôle de la session, ou pôle dev générique de son groupe. */
    const roomOf = (s) => { const p = layout.poleOfSession(s); return p ? layout.roomOf(p) : s.agentId; };
    const isDevRoom = (id) => layout.poles.some((p) => p.dev && layout.roomOf(p) === id);
    const client = createFeatureClient({ pluginId: PLUGIN_ID, operations: { layout: { kind: "query" } } }, host);
    const loadConfig = async () => {
        try {
            const next = normalizeConfig(await client.invoke("layout", {}));
            if (signal.aborted || JSON.stringify(next) === JSON.stringify(cfg))
                return;
            cfg = next;
            render();
        }
        catch { /* backend indisponible : on garde la dernière configuration connue */ }
    };
    void loadConfig();
    const cfgTimer = setInterval(() => { if (state.presented && !document.hidden)
        void loadConfig(); }, CONFIG_REFRESH_MS);
    signal.addEventListener("abort", () => clearInterval(cfgTimer), { once: true });
    syncAgents();
    const ingest = (rows) => {
        state.sessions = rows.filter((r) => !r.archived && !r.isDock).map(norm);
        // Les sessions lancées par une session dev sont aussi dev (sous-agents d'un make-feature, etc.).
        const devKeys = new Set(state.sessions.filter((d) => d.dev).map((d) => d.key));
        for (let changed = true; changed;) {
            changed = false;
            for (const d of state.sessions)
                if (!d.dev && d.role !== "cron" && d.by && devKeys.has(d.by)) {
                    d.dev = true;
                    devKeys.add(d.key);
                    changed = true;
                }
        }
        state.ts = Date.now();
        const now = Date.now();
        const ks = new Set();
        for (const s of state.sessions) {
            if (!s.by)
                continue;
            ks.add(s.key);
            if (seen && !seen.has(s.key)) {
                fresh.set(s.key, now + FRESH_MS);
                const fa = s.by.split(":")[1] ?? "?";
                flash.push({ text: fa !== s.agentId ? `${fa} invoque ${s.agentId}` : `${fa} lance un sous-agent`, until: now + FRESH_MS });
            }
        }
        seen = ks;
    };
    let sub = host.sessions.observe({ limit: SESSION_LIMIT, archived: false, includeDerivedTitles: true }, (snap) => {
        if (signal.aborted)
            return;
        state.loading = snap.loading;
        state.err = snap.error;
        if (snap.result) {
            ingest(snap.result.sessions);
            state.loaded = true;
        }
        render();
    });
    let refreshing = false;
    async function refreshAll() {
        if (refreshing || signal.aborted || !sub)
            return;
        refreshing = true;
        try {
            await Promise.all([sub.refresh(), host.agents.refresh()]);
            if (!signal.aborted) {
                state.err = null;
                syncAgents();
                render();
            }
        }
        catch (e) {
            if (!signal.aborted) {
                state.err = e instanceof Error ? e.message : String(e);
                render();
            }
        }
        finally {
            refreshing = false;
        }
    }
    // Temps réel : l'observateur de l'hôte suit déjà les événements de session ;
    // on force en plus un rafraîchissement (anti-rebond) sur `sessions.changed`.
    let debounce = null;
    const offChanged = host.onEvent("sessions.changed", () => {
        if (debounce)
            clearTimeout(debounce);
        debounce = setTimeout(() => { debounce = null; if (state.presented && !document.hidden)
            void sub?.refresh().catch(() => { }); }, 600);
    });
    // Agents et clé de session dockée : instantanés de l'hôte.
    let lastAgentsSig = "";
    let lastDock = host.dock?.openSessionKey ?? null;
    const offHost = host.subscribe(() => {
        if (signal.aborted)
            return;
        const sig = host.agents.rows.map((a) => a.id + (a.identity?.name ?? a.name ?? "") + (a.identity?.emoji ?? "")).join("|");
        const dockKey = host.dock?.openSessionKey ?? null;
        if (sig !== lastAgentsSig || dockKey !== lastDock) {
            lastAgentsSig = sig;
            lastDock = dockKey;
            syncAgents();
            render();
        }
    });
    lastAgentsSig = host.agents.rows.map((a) => a.id + (a.identity?.name ?? a.name ?? "") + (a.identity?.emoji ?? "")).join("|");
    void host.agents.refresh().catch(() => { });
    // Secours : rafraîchissement périodique.
    const fallback = setInterval(() => {
        if (state.presented && !document.hidden)
            void sub?.refresh().catch(() => { });
    }, FALLBACK_REFRESH_MS);
    const onVisibility = () => { if (!document.hidden && state.presented)
        void sub?.refresh().catch(() => { }); };
    document.addEventListener("visibilitychange", onVisibility);
    // Expiration des « nouveaux » liens et des bandeaux.
    const expiry = setInterval(() => {
        const n = Date.now();
        let ch = false;
        for (const [k, t] of fresh)
            if (t <= n) {
                fresh.delete(k);
                ch = true;
            }
        for (let i = flash.length - 1; i >= 0; i--)
            if (flash[i].until <= n) {
                flash.splice(i, 1);
                ch = true;
            }
        if (ch)
            render();
    }, 1500);
    // Libellés « il y a … ».
    const clock = setInterval(() => { if (state.presented)
        render(); }, 60_000);
    const onMotion = (e) => { RM = e.matches; links.replaceChildren(); drawLinks(); };
    reduceMq?.addEventListener?.("change", onMotion);
    let rz = 0;
    const reflow = () => { if (rz)
        cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { rz = 0; drawLinks(); }); };
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(reflow) : null;
    ro?.observe(fwrap);
    window.addEventListener("resize", reflow);
    // ---------- Rendu ----------
    const byKey = (k) => state.sessions.find((s) => s.key === k) ?? null;
    const shortK = (k) => { const s = byKey(k); return (k.split(":")[1] ?? "?") + (s ? ` · ${s.title}` : ""); };
    // Une session est visible si elle est active, bloquée, sélectionnée, ouverte à côté,
    // ou mise à jour pendant la période choisie.
    function visibleSessions() {
        const now = Date.now();
        const win = PERIOD_MS[state.period];
        const dockKey = host.dock?.openSessionKey ?? null;
        return state.sessions.filter((s) => s.s === "work" || s.s === "wait" || s.s === "block"
            || s.key === state.sel || s.key === dockKey || (fresh.get(s.key) ?? 0) > now || now - s.upd <= win);
    }
    function edges(vis = visibleSessions()) {
        const now = Date.now();
        const out = [];
        if (state.mode === "none")
            return out;
        for (const c of vis) {
            if (!c.by)
                continue;
            const on = c.s === "work" || c.s === "wait";
            const isNew = (fresh.get(c.key) ?? 0) > now;
            if (!on && !isNew) {
                if (state.mode === "live")
                    continue;
                if (state.mode === "recent" && now - c.upd > RECENT_MS)
                    continue;
            }
            out.push({ id: `${c.by}>${c.key}`, from: c.by, to: c.key, fa: c.by.split(":")[1] ?? "?", ta: c.agentId, fr: (byKey(c.by) ? roomOf(byKey(c.by)) : c.by.split(":")[1] ?? "?"), tr: roomOf(c), on, isNew });
        }
        return out;
    }
    function roleOf(k, list) {
        const r = { caller: false, callee: false };
        for (const e of list) {
            if (!e.on && !e.isNew)
                continue;
            if (e.from === k)
                r.caller = true;
            if (e.to === k)
                r.callee = true;
        }
        return r;
    }
    function select(k) { state.sel = k; render(); }
    function render() {
        if (signal.aborted)
            return;
        const vis = visibleSessions();
        const groups = new Map();
        const known = new Map(state.agents.map((a) => [a.id, a]));
        // Pôles fixes, toujours affichés : la direction (agent par défaut) en premier, puis les pôles dev
        // de chaque groupe (open plan, familles), dans l'ordre des étages.
        relayout(vis);
        const directorId = layout.directorId;
        const title = corpTitle(cfg.title, host) ?? `${known.get(directorId)?.name ?? directorId} Corp`;
        if (h1.textContent !== title)
            h1.textContent = title;
        groups.set(directorId, { a: known.get(directorId) ?? { id: directorId, name: directorId, emoji: "" }, list: [], busy: 0 });
        const poleOrder = new Map();
        layout.poles.forEach((p, i) => poleOrder.set(layout.roomOf(p), i));
        for (const p of layout.poles) {
            if (!p.dev)
                continue;
            const id = layout.roomOf(p);
            const a = p.agentId ? known.get(p.agentId) : undefined;
            const fl = layout.floors[p.floor];
            groups.set(id, { a: { id, name: a ? a.name : `Pôle dev · ${fl?.label ?? p.group}`, emoji: "</> " + (a?.emoji ?? "") }, list: [], busy: 0 });
        }
        // Les autres agents sans session dans la période ne sont affichés qu'en mode « toutes ».
        if (state.period === "all")
            for (const a of state.agents)
                if (!groups.has(a.id))
                    groups.set(a.id, { a, list: [], busy: 0 });
        for (const s of vis) {
            const rk = roomOf(s);
            let g = groups.get(rk);
            if (!g) {
                g = { a: known.get(rk) ?? { id: rk, name: rk, emoji: "" }, list: [], busy: 0 };
                groups.set(rk, g);
            }
            g.list.push(s);
        }
        const rooms = [...groups.values()];
        for (const r of rooms) {
            r.list.sort((a, b) => ORD[a.s] - ORD[b.s] || b.upd - a.upd);
            r.busy = r.list.filter((s) => s.s === "work").length;
        }
        // Même couleur de thème que le pôle de l'agent dans la vue hôtel.
        const colors = layout.colorOfAgent;
        const fixed = (id) => (id === directorId ? 0 : isDevRoom(id) ? 1 : 2);
        rooms.sort((a, b) => fixed(a.a.id) - fixed(b.a.id)
            || (fixed(a.a.id) === 1 ? (poleOrder.get(a.a.id) ?? 0) - (poleOrder.get(b.a.id) ?? 0) : 0)
            || b.busy - a.busy || b.list.length - a.list.length || a.a.id.localeCompare(b.a.id));
        const now = Date.now();
        let wk = 0, bl = 0, d1 = 0;
        for (const s of state.sessions) {
            if (s.s === "work")
                wk++;
            if (s.s === "block")
                bl++;
            if (now - s.upd < 86_400_000)
                d1++;
        }
        mAg.textContent = String(rooms.length);
        mWk.textContent = String(wk);
        mBl.textContent = String(bl);
        mD1.textContent = String(d1);
        live.className = "mos-live" + (state.err ? " mos-err" : !state.loaded ? " mos-wait" : "");
        if (!state.loaded) {
            freshLine.textContent = state.err ? "Chargement impossible" : "Chargement…";
            live.title = state.err ? `Impossible de charger les sessions : ${state.err}` : "";
        }
        else {
            const at = new Date(state.ts).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
            freshLine.textContent = state.err ? `Hors ligne · ${at}` : `En direct · ${at}`;
            live.title = `Actualisé à ${new Date(state.ts).toLocaleTimeString("fr-FR")}`
                + (state.loading ? " · actualisation en cours" : "")
                + (state.err ? `\nÉchec de l'actualisation : ${state.err} (dernières données conservées)` : "")
                + (state.sessions.length >= SESSION_LIMIT ? `\n${SESSION_LIMIT} sessions les plus récentes affichées` : "");
        }
        retry.hidden = !state.err;
        flashBox.replaceChildren(...flash.map((f) => el("div", "mos-flash", `📣 ${f.text}`)));
        const list = edges(vis);
        const dockKey = host.dock?.openSessionKey ?? null;
        floor.replaceChildren();
        // Groupement par étage, comme un immeuble : le plus haut étage en premier, le RDC (direction) en bas.
        const floorOfRoom = (id) => {
            if (id === directorId)
                return 0;
            const p = layout.poles.find((q) => layout.roomOf(q) === id);
            return p ? p.floor : Number.MAX_SAFE_INTEGER;
        };
        const storeys = new Map();
        const storeyOf = (n) => {
            let box = storeys.get(n);
            if (box)
                return box;
            const fl = layout.floors[n];
            const sec = el("section", "mos-storey");
            const rs = rooms.filter((x) => floorOfRoom(x.a.id) === n);
            const busy = rs.reduce((a, x) => a + x.busy, 0), count = rs.reduce((a, x) => a + x.list.length, 0);
            const head = el("h3", "mos-storey-h");
            head.append(el("b", "mos-storey-n", fl ? floorName(n) : "—"), document.createTextNode(fl ? `${fl.emoji ? fl.emoji + " " : ""}${fl.label}` : "Autres"), el("span", "mos-storey-ct", `${busy} au travail · ${count} session${count > 1 ? "s" : ""}`));
            box = el("div", "mos-storey-rooms");
            box.setAttribute("role", "list");
            sec.append(head, box);
            sec.setAttribute("aria-label", fl ? `Étage ${floorName(n)} — ${fl.label}` : "Autres pôles");
            storeys.set(n, box);
            return box;
        };
        const byFloor = [...rooms].sort((a, b) => floorOfRoom(b.a.id) - floorOfRoom(a.a.id));
        for (const n of [...new Set(byFloor.map((x) => floorOfRoom(x.a.id)))])
            floor.append(storeyOf(n).parentElement);
        for (const r of byFloor) {
            const room = el("section", "mos-room" + (r.busy ? " mos-busy" : "") + (isDevRoom(r.a.id) ? " mos-room-dev" : "") + (r.a.id === directorId ? " mos-room-dir" : ""));
            const col = isDevRoom(r.a.id) ? null : colors.get(r.a.id);
            if (col) {
                room.classList.add("mos-room-agent");
                room.style.setProperty("--mos-agent", col);
            }
            room.dataset.agent = r.a.id;
            room.setAttribute("role", "listitem");
            room.setAttribute("aria-label", `Pôle ${r.a.name}`);
            const pl = el("div", "mos-plaque");
            pl.append(el("span", "mos-nm", (r.a.emoji ? r.a.emoji + " " : "") + r.a.name));
            pl.append(el("span", "mos-ct", `${r.busy} au travail · ${r.list.length} session${r.list.length > 1 ? "s" : ""}`));
            room.append(pl);
            const desks = el("div", "mos-desks");
            if (!r.list.length)
                desks.append(el("div", "mos-empty", isDevRoom(r.a.id) ? "Aucune session de développement sur cette période." : "Bureau vide — aucune session."));
            for (const s of r.list.slice(0, MAX_DESKS)) {
                const rl = roleOf(s.key, list);
                const d = el("button", `mos-desk mos-st-${s.s}` + (state.sel === s.key ? " mos-sel" : "") + (rl.caller ? " mos-caller" : "") + (rl.callee ? " mos-callee" : "")
                    + ((fresh.get(s.key) ?? 0) > now ? " mos-ping" : "") + (dockKey === s.key ? " mos-docked" : ""));
                d.type = "button";
                d.dataset.key = s.key;
                d.setAttribute("aria-label", `${s.title} — ${LBL[s.s]} (${RL[s.role]})`);
                d.title = `${s.title}\n${LBL[s.s]} · ${RL[s.role]}${s.owner ? " · " + s.owner : ""}${s.by ? "\nInvoquée par " + shortK(s.by) : ""}\nMis à jour ${ago(s.upd)}`;
                if (s.s === "work" && s.head)
                    d.append(el("div", "mos-bub", s.head));
                const sc = el("div", "mos-scene");
                sc.append(sprite(s.role === "cron" ? "r" : "p", s.role === "main" ? (s.owner ?? s.key) : s.key, s.role === "sub"));
                sc.append(el("div", "mos-mon"), el("div", "mos-tbl"));
                if (s.s === "idle")
                    sc.append(el("span", "mos-cup", "☕"));
                d.append(sc, el("div", "mos-plate", s.title), el("span", "mos-tag", LBL[s.s] + (isDevRoom(r.a.id) && s.agentId !== r.a.id ? ` · ${s.agentId}` : "")));
                d.addEventListener("click", () => select(s.key));
                desks.append(d);
            }
            if (r.list.length > MAX_DESKS)
                desks.append(el("div", "mos-more", `+${r.list.length - MAX_DESKS} autres`));
            room.append(desks);
            storeyOf(floorOfRoom(r.a.id)).append(room);
        }
        if (state.loaded && !rooms.length) {
            floor.append(el("div", "mos-empty", state.sessions.length || state.agents.length
                ? "Aucune session active sur cette période. Choisis « 7 jours » ou « toutes » pour voir les plus anciennes."
                : "Aucun agent ni session visible avec ces droits."));
        }
        const hidden = state.sessions.length - vis.length;
        if (state.loaded && hidden > 0)
            floor.append(el("div", "mos-more", `${hidden} session${hidden > 1 ? "s" : ""} plus ancienne${hidden > 1 ? "s" : ""} masquée${hidden > 1 ? "s" : ""}`));
        placeDetail();
        drawLinks(list);
        const nowF = Date.now();
        hotel.update({
            agents: state.agents,
            layout,
            sessions: vis,
            selected: state.sel,
            fresh: new Set([...fresh].filter(([, t]) => t > nowF).map(([k]) => k)),
            loaded: state.loaded,
        });
    }
    function anchor(key, agent) {
        const esc = (x) => (typeof window.CSS?.escape === "function" ? window.CSS.escape(x) : x.replace(/["\\]/g, "\\$&"));
        let n = fwrap.querySelector(`.mos-desk[data-key="${esc(key)}"] .mos-scene`);
        const isDesk = !!n;
        if (!n)
            n = fwrap.querySelector(`.mos-room[data-agent="${esc(agent)}"] .mos-plaque .mos-nm`);
        if (!n)
            return null;
        const r = n.getBoundingClientRect();
        const b = fwrap.getBoundingClientRect();
        return { x: r.left - b.left + r.width / 2, y: r.top - b.top + r.height / 2, desk: isDesk };
    }
    function drawLinks(list = edges()) {
        if (signal.aborted)
            return;
        if (!links.querySelector("defs")) {
            const df = sv("defs");
            for (const c of ["x", "s"]) {
                const m = sv("marker", { id: `${uid}-ah-${c}`, viewBox: "0 0 10 10", refX: "8.5", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto-start-reverse" });
                m.append(sv("path", { d: "M0,0 L10,5 L0,10 z", fill: c === "x" ? "var(--accent)" : "var(--ok)" }));
                df.append(m);
            }
            links.append(df);
        }
        const want = new Set();
        for (const e of list) {
            const a = anchor(e.from, e.fr);
            const b = anchor(e.to, e.tr);
            if (!a || !b)
                continue;
            if (Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2)
                continue;
            const cross = e.fa !== e.ta;
            const dx = b.x - a.x, dy = b.y - a.y, L = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / L, uy = dy / L;
            const pa = a.desk ? 24 : 14, pb = b.desk ? 26 : 16;
            const x1 = a.x + ux * pa, y1 = a.y + uy * pa, x2 = b.x - ux * pb, y2 = b.y - uy * pb;
            const bend = Math.min(80, Math.max(28, L * 0.22));
            const cx = (x1 + x2) / 2 - uy * bend, cy = (y1 + y2) / 2 + ux * bend;
            const d = `M${x1.toFixed(1)},${y1.toFixed(1)} Q${cx.toFixed(1)},${cy.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`;
            const mx = 0.25 * x1 + 0.5 * cx + 0.25 * x2, my = 0.25 * y1 + 0.5 * cy + 0.25 * y2;
            const id = `${uid}-l-${hash(e.id)}`;
            want.add(id);
            let g = links.querySelector(`#${id}`);
            if (!g) {
                g = sv("g", { id });
                g.append(sv("path", { class: "mos-ln", id: `${id}-p` }));
                if (!RM) {
                    const pk = sv("circle", { class: "mos-pk", r: "3.6" });
                    const am = sv("animateMotion", { dur: "1.6s", repeatCount: "indefinite", rotate: "auto" });
                    const mp = sv("mpath");
                    mp.setAttributeNS("http://www.w3.org/1999/xlink", "href", `#${id}-p`);
                    mp.setAttribute("href", `#${id}-p`);
                    am.append(mp);
                    pk.append(am);
                    g.append(pk);
                }
                const lb = sv("g", { class: "mos-lb" });
                lb.append(sv("rect", { rx: "6", ry: "6", height: "15" }), sv("text", { "text-anchor": "middle", dy: "10.5" }));
                g.append(lb);
                links.append(g);
            }
            const active = e.on || e.isNew;
            g.setAttribute("class", `mos-lk ${cross ? "mos-x" : "mos-s"} ${active ? "mos-on" : "mos-off"}${e.isNew ? " mos-new" : ""}${state.sel === e.from || state.sel === e.to ? " mos-hl" : ""}`);
            const p = g.querySelector("path.mos-ln");
            p.setAttribute("d", d);
            p.setAttribute("marker-end", `url(#${uid}-ah-${cross ? "x" : "s"})`);
            const pk = g.querySelector("circle.mos-pk");
            if (pk)
                pk.style.display = active && state.presented ? "" : "none";
            const lb = g.querySelector(".mos-lb");
            const tx = lb.querySelector("text");
            let t = cross ? `${e.fa} → ${e.ta}` : e.on ? "sous-agent" : "";
            if (e.isNew)
                t = cross ? `${e.fa} invoque ${e.ta}` : "nouveau sous-agent";
            tx.textContent = t;
            lb.style.display = t ? "" : "none";
            const w = Math.max(30, t.length * 6.3 + 12);
            const rect = lb.querySelector("rect");
            rect.setAttribute("width", String(w));
            rect.setAttribute("x", String(-w / 2));
            lb.setAttribute("transform", `translate(${mx.toFixed(1)},${(my - 7.5).toFixed(1)})`);
        }
        links.querySelectorAll("g.mos-lk").forEach((g) => { if (!want.has(g.id))
            g.remove(); });
    }
    function poleLabel(s) {
        const p = layout.poleOfSession(s);
        if (!p)
            return "—";
        const fl = layout.floors[p.floor];
        return `${p.emoji ? p.emoji + " " : ""}${p.name}${p.dev ? " (pôle dev)" : ""} · ${floorName(p.floor)}${fl ? " " + fl.label : ""}`;
    }
    /** Place le détail juste sous le pôle de la session sélectionnée (pleine largeur de l'étage), ou le retire. */
    function placeDetail() {
        const s = state.sel ? byKey(state.sel) : null;
        const room = s ? floor.querySelector(`.mos-room[data-agent="${cssEsc(roomOf(s))}"]`) : null;
        if (!s || !room) {
            aside.remove();
            shownSel = null;
            return;
        }
        if (aside.previousElementSibling !== room)
            room.after(aside);
        detail();
        if (shownSel !== s.key) {
            shownSel = s.key;
            // Amène le détail dans la colonne de la vue liste, sans faire défiler la page (la vue hôtel reste fixe).
            requestAnimationFrame(() => {
                if (!aside.isConnected)
                    return;
                const box = listCol.getBoundingClientRect(), r = aside.getBoundingClientRect(), rr = room.getBoundingClientRect();
                if (r.bottom > box.bottom)
                    listCol.scrollTop += Math.min(r.bottom - box.bottom + 8, rr.top - box.top);
                else if (rr.top < box.top)
                    listCol.scrollTop -= box.top - rr.top + 8;
            });
        }
    }
    function closeDetail() { state.sel = null; render(); }
    aside.addEventListener("keydown", (e) => { if (e.key === "Escape") {
        e.stopPropagation();
        closeDetail();
    } });
    function detail() {
        const s = state.sel ? byKey(state.sel) : null;
        aside.replaceChildren();
        if (!s)
            return;
        const hd = el("div", "mos-detail-h");
        const close = el("button", "mos-close", "×");
        close.type = "button";
        close.title = "Fermer";
        close.setAttribute("aria-label", "Fermer le détail de la session");
        close.addEventListener("click", closeDetail);
        hd.append(el("h4", null, s.title), close);
        aside.append(hd);
        const dl = el("dl");
        const rows = [
            ["Agent", s.agentId],
            ["Pôle", poleLabel(s)],
            ["Rôle", RL[s.role]],
            ["État", LBL[s.s] + (s.raw ? ` (${s.raw})` : "")],
            ["Pilote", s.owner ? s.owner + (s.ownerType === "agent" ? " (agent)" : "") : "—"],
            ["Activité", ago(s.upd)],
            ["Tokens", s.tok != null ? Number(s.tok).toLocaleString("fr-FR") : "—"],
            ["Coût estimé", s.cost != null ? "$" + Number(s.cost).toFixed(3) : "—"],
        ];
        for (const [k, v] of rows)
            dl.append(el("dt", null, k), el("dd", null, v));
        aside.append(dl);
        if (s.head)
            aside.append(el("div", "mos-hlbox", s.head));
        const kids = state.sessions.filter((x) => x.by === s.key);
        if (s.by || kids.length) {
            const rd = el("dl");
            const relBtn = (k, txt) => { const b = el("button", "mos-rel", txt); b.type = "button"; b.addEventListener("click", () => select(k)); return b; };
            if (s.by) {
                rd.append(el("dt", null, "Invoquée par"));
                const dd = el("dd");
                dd.append(byKey(s.by) ? relBtn(s.by, shortK(s.by)) : document.createTextNode(shortK(s.by)));
                rd.append(dd);
            }
            if (kids.length) {
                rd.append(el("dt", null, "A invoqué"));
                const dk = el("dd");
                kids.slice(0, 8).forEach((k, i) => { if (i)
                    dk.append(el("br")); dk.append(relBtn(k.key, `${k.agentId} · ${k.title} (${LBL[k.s]})`)); });
                if (kids.length > 8)
                    dk.append(el("br"), document.createTextNode(`+${kids.length - 8} autres`));
                rd.append(dk);
            }
            aside.append(rd);
        }
        const acts = el("div", "mos-acts");
        const dock = host.dock;
        if (dock) {
            const docked = dock.openSessionKey === s.key;
            const b = el("button", "mos-primary", docked ? "Ouverte à côté ✓" : "Ouvrir à côté");
            b.type = "button";
            b.disabled = docked;
            b.addEventListener("click", () => {
                try {
                    dock.openSession({ sessionKey: s.key, agentId: s.agentId, label: s.title, context: { page: PAGE_ID, detail: { agent: s.agentId } } });
                }
                catch (e) {
                    b.textContent = "Ouverture impossible";
                    b.title = e instanceof Error ? e.message : String(e);
                }
            });
            acts.append(b);
        }
        const op = el("button", dock ? null : "mos-primary", "Aller à la session");
        op.type = "button";
        op.addEventListener("click", () => {
            try {
                host.sessions.open({ sessionKey: s.key, agentId: s.agentId });
            }
            catch (e) {
                op.textContent = "Ouverture impossible";
                op.title = e instanceof Error ? e.message : String(e);
            }
        });
        acts.append(op);
        aside.append(acts);
    }
    render();
    return {
        setPresented(p) {
            state.presented = p;
            root.classList.toggle("mos-paused", !p);
            hotel.setPaused(!p);
            if (p) {
                void sub?.refresh().catch(() => { });
                render();
            }
        },
        dispose() {
            if (disposed)
                return;
            disposed = true;
            clearInterval(fallback);
            clearInterval(expiry);
            clearInterval(clock);
            if (debounce)
                clearTimeout(debounce);
            if (rz)
                cancelAnimationFrame(rz);
            document.removeEventListener("visibilitychange", onVisibility);
            window.removeEventListener("resize", reflow);
            reduceMq?.removeEventListener?.("change", onMotion);
            ro?.disconnect();
            offChanged();
            offHost();
            sub?.dispose();
            sub = null;
            hotel.dispose();
            root.remove();
        },
    };
}
// Icône de barre latérale « sélectionnée » : variante pleine de l'immeuble, comme les icônes intégrées.
// L'hôte rend le SVG de navigation (assets/navigation-icon.svg) en masque CSS ; on remplace ce masque quand
// l'entrée « Open plan » est active. Règle injectée depuis le code : le build refuse une image data: dans le CSS.
// Sans effet si l'hôte change sa structure (l'icône normale reste affichée).
const SELECTED_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill-rule="evenodd" d="'
    + "M4 1h10a2 2 0 0 1 2 2v4h4a2 2 0 0 1 2 2v12h1a1 1 0 0 1 0 2H1a1 1 0 0 1 0-2h1V3a2 2 0 0 1 2-2Z"
    + "M5.5 5h3v2h-3zM9.5 5h3v2h-3zM5.5 9h3v2h-3zM9.5 9h3v2h-3zM5.5 13h3v2h-3zM9.5 13h3v2h-3z"
    + "M7.5 21v-3.5h3V21zM17.5 11h2v2h-2zM17.5 15h2v2h-2z\"/></svg>";
function installSelectedNavIcon(label) {
    const id = `${PLUGIN_ID}-nav-selected`;
    document.getElementById(id)?.remove();
    const url = `url("data:image/svg+xml,${encodeURIComponent(SELECTED_ICON)}")`;
    const style = document.createElement("style");
    style.id = id;
    style.textContent = `:is(.nav-item--active,.nav-item.active)[aria-label="${label}"] .session-css-icon{-webkit-mask-image:${url}!important;mask-image:${url}!important}`;
    document.head.append(style);
    return () => style.remove();
}
/** Titre de l'immeuble : config.title, sinon « <nom de l'agent par défaut> Corp » (page et barre latérale). */
function corpTitle(cfgTitle, host) {
    if (cfgTitle)
        return cfgTitle;
    const rows = host.agents.rows;
    if (!rows.length)
        return null;
    const d = host.agents.defaultId;
    const a = rows.find((r) => r.id === d) ?? rows.find((r) => r.id === "main") ?? rows[0];
    return `${agentInfo(a).name} Corp`;
}
export default defineControlUiPlugin({
    id: PLUGIN_ID,
    activate(host) {
        // Entrée de barre latérale nommée comme la page (« Whisky Corp »). Le nom dépend des agents et de la config,
        // connus après le démarrage : l'entrée est réenregistrée (même id, donc même place) quand il change.
        // Pas d'icône intégrée : la barre latérale utilise assets/navigation-icon.svg (un immeuble), déclaré dans le manifeste.
        let navLabel = "";
        let disposeNav = null;
        let disposeIcon = () => { };
        let cfgTitle = "";
        const syncNav = () => {
            if (host.signal.aborted)
                return;
            const label = corpTitle(cfgTitle, host) ?? navLabel ?? LABEL;
            if (label === navLabel && disposeNav)
                return;
            navLabel = label || LABEL;
            disposeNav?.();
            disposeNav = host.ui.registerNavigation({ id: PAGE_ID, label: navLabel, page: { id: PAGE_ID } });
            disposeIcon();
            disposeIcon = installSelectedNavIcon(navLabel);
        };
        syncNav();
        const unsub = host.subscribe(syncNav);
        const client = createFeatureClient({ pluginId: PLUGIN_ID, operations: { layout: { kind: "query" } } }, host);
        const loadTitle = async () => {
            try {
                cfgTitle = normalizeConfig(await client.invoke("layout", {})).title;
                syncNav();
            }
            catch { /* config indisponible : titre par défaut */ }
        };
        void loadTitle();
        void host.agents.refresh().then(syncNav, () => { });
        const timer = setInterval(() => { if (!document.hidden)
            void loadTitle(); }, CONFIG_REFRESH_MS);
        host.signal.addEventListener("abort", () => { clearInterval(timer); unsub(); disposeIcon(); }, { once: true });
        host.ui.registerPage({
            id: PAGE_ID,
            label: LABEL,
            mount(container, context) {
                const view = mountOpenPlan(container, context.host, context.signal, context.presented);
                if (!context.presented)
                    view.setPresented(false);
                const onAbort = () => view.dispose();
                context.signal.addEventListener("abort", onAbort, { once: true });
                return {
                    update(next) { view.setPresented(next.presented); },
                    dispose() { context.signal.removeEventListener("abort", onAbort); view.dispose(); },
                };
            },
        });
    },
});
