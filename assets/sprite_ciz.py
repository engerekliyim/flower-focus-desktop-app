import math, os
import numpy as np
from PIL import Image

S = 48
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sprites")

def hexc(h):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)

PAL = {
    "outline": hexc("1b1024"),
    # pot
    "pot": hexc("5b2a91"), "pot_d": hexc("3f1a6b"), "pot_l": hexc("7f45bf"), "pot_ll": hexc("a070dc"),
    "rim": hexc("39d353"), "rim_d": hexc("1f9e3a"), "rim_l": hexc("8dff8a"),
    "soil": hexc("3a2418"), "soil_l": hexc("5a3a26"),
    "soil_dry": hexc("6e5038"), "soil_dry_l": hexc("8c6a4c"),
    "seed": hexc("d9b26f"), "seed_d": hexc("a8803f"),
}
HEALTHY = {
    "stem": hexc("2f9e44"), "stem_d": hexc("1f7a33"),
    "leaf_l": hexc("7ee87a"), "leaf": hexc("3fbf4f"), "leaf_d": hexc("278f3a"),
    "pet_l": hexc("ffa3cf"), "pet": hexc("ff5fa8"), "pet_d": hexc("c93a7f"),
    "cen": hexc("ffd43b"), "cen_d": hexc("e0a800"),
    "bud": hexc("e0559a"), "bud_l": hexc("ff8fc0"),
}
WILT = {
    "stem": hexc("8a7a3a"), "stem_d": hexc("6b5a2a"),
    "leaf_l": hexc("cdbd62"), "leaf": hexc("a8963f"), "leaf_d": hexc("7d6a2b"),
    "pet_l": hexc("d6b3c2"), "pet": hexc("b98a9e"), "pet_d": hexc("8a6072"),
    "cen": hexc("c9a64a"), "cen_d": hexc("9c7e30"),
    "bud": hexc("a5708a"), "bud_l": hexc("c095aa"),
}

class Canvas:
    def __init__(self):
        self.a = np.zeros((S, S, 4), np.uint8)
    def px(self, x, y, c):
        x, y = int(x), int(y)
        if 0 <= x < S and 0 <= y < S:
            self.a[y, x] = c
    def filled(self, x, y):
        return 0 <= x < S and 0 <= y < S and self.a[y, x, 3] > 0

def draw_pot(cv, dry=False):
    soil, soil_l = (PAL["soil_dry"], PAL["soil_dry_l"]) if dry else (PAL["soil"], PAL["soil_l"])
    # soil mound
    for x in range(15, 33):
        cv.px(x, 31, soil)
    for x in range(17, 31):
        cv.px(x, 30, soil)
    for x in (18, 19, 25, 26):
        cv.px(x, 30, soil_l)
    if dry:  # cracks
        for (x, y) in [(20, 31), (21, 30), (28, 31)]:
            cv.px(x, y, PAL["soil"])
    # rim
    for y in range(32, 35):
        for x in range(13, 35):
            c = PAL["rim"]
            if y == 32: c = PAL["rim_l"] if 15 <= x <= 20 else PAL["rim"]
            if y == 34: c = PAL["rim_d"]
            if x >= 32 and y > 32: c = PAL["rim_d"]
            cv.px(x, y, c)
    # body
    for y in range(35, 46):
        inset = (y - 35) // 5
        x0, x1 = 15 + inset, 32 - inset
        for x in range(x0, x1 + 1):
            c = PAL["pot"]
            if x <= x0 + 1: c = PAL["pot_l"]
            if x == x0 + 1 and 36 <= y <= 40: c = PAL["pot_ll"]
            if x >= x1 - 2: c = PAL["pot_d"]
            if y == 45: c = PAL["pot_d"]
            if y == 35: c = PAL["pot_d"] if x > x0 + 1 else PAL["pot"]
            cv.px(x, y, c)

def stem_points(length, wilt, base=(23.5, 30.0), tip_droop=0.0):
    """Integrate a stem path; angle from vertical grows with height when wilted."""
    pts = []
    x, y = base
    maxang = math.radians(115) * wilt
    steps = int(length * 4)
    for i in range(steps + 1):
        t = i / max(steps, 1)
        ang = maxang * (t ** 1.8) + math.radians(tip_droop) * max(0.0, (t - 0.65) / 0.35) ** 1.5
        pts.append((x, y, ang, t))
        x += math.sin(ang) * 0.25
        y -= math.cos(ang) * 0.25
    return pts

def draw_stem(cv, pts, P, thick):
    for (x, y, ang, t) in pts:
        if thick >= 2 and t < 0.75:
            cv.px(math.floor(x - 0.5), y, P["stem"])
            cv.px(math.floor(x + 0.5), y, P["stem_d"])
        else:
            cv.px(math.floor(x), y, P["stem"])

def point_at(pts, t):
    best = min(pts, key=lambda p: abs(p[3] - t))
    return best

def draw_leaf(cv, sx, sy, side, L, W, ang_deg, P):
    th = math.radians(ang_deg)
    ux, uy = side * math.cos(th), math.sin(th)       # along leaf
    vx, vy = -uy * side, ux * side                     # perpendicular ("up" side for healthy)
    cx, cy = sx + ux * L / 2, sy + uy * L / 2
    a, b = L / 2, W / 2
    for y in range(int(cy - L), int(cy + L) + 1):
        for x in range(int(cx - L), int(cx + L) + 1):
            dx, dy = x + 0.5 - cx, y + 0.5 - cy
            u = dx * ux + dy * uy
            v = dx * vx + dy * vy
            # pointed leaf: width narrows toward the tip
            taper = 1.0 - max(0.0, u / a) * 0.35
            if (u / a) ** 2 + (v / (b * taper)) ** 2 <= 1.0:
                # shade by vertical position within the leaf
                rel = (dy) / max(b, 1)
                if rel < -0.35: c = P["leaf_l"]
                elif rel > 0.45: c = P["leaf_d"]
                else: c = P["leaf"]
                cv.px(x, y, c)

def disk(cv, cx, cy, r, c):
    for y in range(int(cy - r - 1), int(cy + r + 2)):
        for x in range(int(cx - r - 1), int(cx + r + 2)):
            if (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r:
                cv.px(x, y, c)

def petal(cv, cx, cy, a, dist, L, W, c, c_edge):
    ux, uy = math.cos(a), math.sin(a)
    pcx, pcy = cx + ux * dist, cy + uy * dist
    for y in range(int(pcy - L - 1), int(pcy + L + 2)):
        for x in range(int(pcx - L - 1), int(pcx + L + 2)):
            dx, dy = x + 0.5 - pcx, y + 0.5 - pcy
            u = dx * ux + dy * uy
            v = -dx * uy + dy * ux
            r = (u / L) ** 2 + (v / W) ** 2
            if r <= 1.0:
                cv.px(x, y, c_edge if r > 0.55 and u > 0 else c)

def draw_flower(cv, x, y, ang, P, wilt):
    dirx, diry = math.sin(ang), -math.cos(ang)
    cx, cy = x + dirx * 3.2, y + diry * 3.2
    n = 8
    for i in range(n):
        a = i * 2 * math.pi / n + math.pi / 8
        if wilt >= 0.5:
            # petals hang toward the ground
            a = a * 0.55 + math.pi / 2 * 0.45 + 0.4
            col = P["pet"] if i % 2 else P["pet_d"]
            petal(cv, cx, cy, a, 2.8, 2.6, 1.3, col, P["pet_d"])
        else:
            col = P["pet_l"] if i % 2 == 0 else P["pet"]
            petal(cv, cx, cy, a, 3.4, 2.9, 1.6, col, P["pet_d"])
    disk(cv, cx, cy, 1.9, P["cen"])
    cv.px(cx + 0.7, cy + 0.7, P["cen_d"]); cv.px(cx - 0.3, cy + 0.9, P["cen_d"])
    if wilt < 0.5:
        cv.px(cx - 0.9, cy - 0.9, hexc("fff3b0"))

def draw_bud(cv, x, y, ang, P):
    dirx, diry = math.sin(ang), -math.cos(ang)
    cx, cy = x + dirx * 2.6, y + diry * 2.6
    for yy in range(int(cy - 5), int(cy + 5)):
        for xx in range(int(cx - 5), int(cx + 5)):
            dx, dy = xx + 0.5 - cx, yy + 0.5 - cy
            u = dx * dirx + dy * diry
            v = -dx * diry + dy * dirx
            taper = 1.0 - max(0.0, u / 3.4) * 0.45
            if (u / 3.4) ** 2 + (v / (2.4 * taper)) ** 2 <= 1:
                cv.px(xx, yy, P["bud_l"] if v < -0.4 else P["bud"])
    # sepals hugging the base of the bud
    for s in (-1, 1):
        for k in range(3):
            cv.px(x + dirx * (0.5 + k) + (-diry) * s * (1.6 - k * 0.4), y + diry * (0.5 + k) + dirx * s * (1.6 - k * 0.4), P["leaf"] if k < 2 else P["leaf_l"])

def outline(cv):
    a = cv.a
    filled = a[:, :, 3] > 0
    out = a.copy()
    for y in range(S):
        for x in range(S):
            if filled[y, x]:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < S and 0 <= ny < S and filled[ny, nx]:
                    out[y, x] = PAL["outline"]
                    break
    cv.a = out

# stage definitions: stem length, thickness, leaves (t, L, W), top
STAGES = [
    dict(name="1_tohum", length=0, thick=1, leaves=[], top=None),
    dict(name="2_filiz", length=7, thick=1, leaves=[(1.0, 6, 3.4)], top=None),
    dict(name="3_fide", length=14, thick=2, leaves=[(0.45, 8, 4.2), (0.85, 7, 3.6), (1.0, 4, 2.4)], top=None),
    dict(name="4_tomurcuk", length=19, thick=2, leaves=[(0.3, 9, 4.4), (0.58, 8, 4.0), (0.85, 6, 3.2)], top="bud"),
    dict(name="5_cicek", length=20, thick=2, leaves=[(0.3, 9, 4.4), (0.58, 8, 4.0), (0.85, 6, 3.2)], top="flower"),
]

def render(stage, wilt):
    cv = Canvas()
    P = WILT if wilt else HEALTHY
    draw_pot(cv, dry=bool(wilt))
    if stage["length"] == 0:
        # seed peeking from soil
        sc, sd = (PAL["seed"], PAL["seed_d"])
        if wilt:
            sc, sd = hexc("a8916a"), hexc("7d6a4a")
        for (x, y, c) in [(22, 29, sc), (23, 28, sc), (24, 28, sc), (25, 29, sd), (23, 29, sc), (24, 29, sd)]:
            cv.px(x, y, c)
        if not wilt:
            cv.px(24, 27, HEALTHY["leaf"]); cv.px(24, 26, HEALTHY["leaf"]); cv.px(25, 25, HEALTHY["leaf_l"]); cv.px(23, 25, HEALTHY["leaf_l"])
    else:
        w = 1.0 if wilt else 0.0
        pts = stem_points(stage["length"], 0.55 * w, tip_droop=(75 if (wilt and stage["top"]) else 0))
        # leaves first (behind stem)
        for i, (t, L, W) in enumerate(stage["leaves"]):
            x, y, ang, _ = point_at(pts, t)
            for side in (-1, 1):
                if wilt:
                    a = 38 + 8 * i
                    LL = L * 0.85
                else:
                    a = -28 - 8 * i
                    LL = L
                # stagger: right leaf slightly higher
                yy = y - (1 if side == 1 and not wilt else 0)
                draw_leaf(cv, x, yy, side, LL, W * (0.85 if wilt else 1), a, P)
        draw_stem(cv, pts, P, stage["thick"])
        tx, ty, tang, _ = pts[-1]
        if stage["top"] == "bud":
            draw_bud(cv, tx, ty, tang, P)
        elif stage["top"] == "flower":
            draw_flower(cv, tx, ty, tang, P, w)
    outline(cv)
    return Image.fromarray(cv.a, "RGBA")

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    imgs = {}
    for st in STAGES:
        for wilt in (0, 1):
            im = render(st, wilt)
            name = st["name"] + ("_solgun" if wilt else "")
            im.save(os.path.join(OUT, name + ".png"))
            imgs[name] = im
    # preview: healthy row on top, wilted row below, 8x, dark background
    sc = 8
    pad = 4
    W = len(STAGES) * (S + pad) + pad
    H = 2 * (S + pad) + pad
    bg = Image.new("RGBA", (W, H), (22, 18, 34, 255))
    for i, st in enumerate(STAGES):
        bg.alpha_composite(imgs[st["name"]], (pad + i * (S + pad), pad))
        bg.alpha_composite(imgs[st["name"] + "_solgun"], (pad + i * (S + pad), pad + S + pad))
    bg.resize((W * sc, H * sc), Image.NEAREST).save(os.path.join(os.path.dirname(OUT), "onizleme.png"))
    print("done")
