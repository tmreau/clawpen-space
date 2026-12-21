# Logo clawpp en pixel-art 32×32 : une pince de homard qui tient une cigarette (clope ↔ clawpp), fumée qui monte.
# Usage : python3 scripts/logo.py  → écrit assets/logo.svg (source vectorielle, pixels nets).
# assets/icon.png (512×512, icône du plugin dans OpenClaw) est le rendu de ce SVG, par exemple :
#   npx @resvg/resvg-js-cli --fit-width 512 assets/logo.svg assets/icon.png
import os
N = 32
EMPTY = None
grid = [[EMPTY] * N for _ in range(N)]
mask = {}  # forme -> ensemble de pixels

def inpoly(x, y, pts):
    c = False
    for i in range(len(pts)):
        (x1, y1), (x2, y2) = pts[i], pts[i - 1]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            c = not c
    return c

def shape(name, test):
    mask[name] = {(x, y) for y in range(N) for x in range(N) if test(x + .5, y + .5)}

ell = lambda cx, cy, rx, ry: (lambda x, y: ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1)
poly = lambda pts: (lambda x, y: inpoly(x, y, pts))
union = lambda *fs: (lambda x, y: any(f(x, y) for f in fs))

# Pince de homard de profil : deux longues mâchoires effilées qui s'ouvrent en V et ne pincent la cigarette qu'aux pointes.
shape("claw", union(
    ell(9, 21.8, 7.2, 6.8),                                                       # corps (propode)
    poly([(0, 26), (4, 23.6), (7.4, 29), (4, 32), (0, 32)]),                      # avant-bras, vers le coin
    poly([(5.4, 16.5), (6, 11), (8.5, 7.4), (12.5, 5.6), (17, 5.8), (21, 7.6), (24, 10.2), (25.2, 12.6),
          (23, 12.4), (19.6, 10.2), (16, 9.2), (12.8, 9.6), (10.6, 11.8), (9.8, 15.8)]),   # mâchoire mobile (haut)
    poly([(12.4, 27.4), (17, 25.6), (21, 22.8), (23.8, 19.2), (25.2, 14.6),
          (23.2, 15.4), (21, 17.8), (17.5, 19.8), (13.5, 20.4)]),                  # mâchoire fixe (bas)
))
cig_y0, cig_y1 = 12.2, 15
shape("filter", lambda x, y: 21.5 <= x < 24.5 and cig_y0 <= y < cig_y1)
shape("paper", lambda x, y: 24.5 <= x < 29.5 and cig_y0 <= y < cig_y1)
shape("ember", lambda x, y: 29.5 <= x < 31.5 and cig_y0 <= y < cig_y1)

PAL = {
    "claw": ("#ff8a7a", "#ef4444", "#b42323"),
    "filter": ("#f3c27a", "#e09a45", "#b8742c"),
    "paper": ("#ffffff", "#f1eee7", "#cfc9bd"),
    "ember": ("#ffe27a", "#ff7a1a", "#d9480f"),
}
order = ["filter", "paper", "ember", "claw"]   # les doigts passent devant la cigarette (elle est pincée)
owner = {}
for n in order:
    for p in mask[n]:
        owner[p] = n
for (x, y), n in owner.items():
    hi, mid, lo = PAL[n]
    up_out = owner.get((x, y - 1)) != n or owner.get((x - 1, y)) != n
    dn_out = owner.get((x, y + 1)) != n or owner.get((x + 1, y)) != n
    grid[y][x] = hi if up_out and not dn_out else lo if dn_out and not up_out else mid
# Points du filtre, cendre grise au bout de la braise.
for (x, y) in [(22, 13), (23, 14)]:
    if owner.get((x, y)) == "filter": grid[y][x] = "#c98536"
pass
# Dents claires sur l'intérieur des doigts, articulation du carpe.
for (x, y) in [(14, 9), (17, 9), (20, 10), (16, 20), (19, 18), (22, 16)]:
    if owner.get((x, y)) == "claw": grid[y][x] = "#ffd0c8"
for (x, y) in [(4, 27), (5, 28), (6, 29), (7, 30)]:
    if owner.get((x, y)) == "claw": grid[y][x] = "#b42323"
# Contour sombre façon Habbo.
OUT = "#1d1915"
for y in range(N):
    for x in range(N):
        if (x, y) in owner: continue
        if any((x + dx, y + dy) in owner for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
            grid[y][x] = OUT
# Fumée : deux volutes depuis la braise.
smoke = [(30, 10), (30, 9), (29, 8), (29, 7), (30, 6), (31, 5), (31, 4), (30, 3), (28, 5), (27, 4), (27, 3)]
for i, (x, y) in enumerate(smoke):
    if 0 <= x < N and 0 <= y < N and grid[y][x] is None:
        grid[y][x] = "#cfe9f7" if i < 8 else "#9fb6c4"

def svg(bg=True):
    px = []
    for y in range(N):
        for x in range(N):
            c = grid[y][x]
            if c: px.append(f'<rect x="{x}" y="{y}" width="1.02" height="1.02" fill="{c}"/>')
    back = ('<rect width="32" height="32" rx="6" fill="#1e2233"/>'
            '<rect x="0.5" y="0.5" width="31" height="31" rx="5.6" fill="none" stroke="#2f3650"/>') if bg else ""
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 34 34" shape-rendering="crispEdges">{back}<g transform="translate(0.5 0.5) scale(0.97)">{"".join(px)}</g></svg>'

out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "logo.svg")
open(out, "w").write(svg() + "\n")
print("écrit", os.path.normpath(out))
