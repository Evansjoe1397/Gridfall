"""Repaints the original Da Orkk art as one of his wizard looks.

    python paint.py SOURCE_DIR LAYER_DIR OUT_DIR LOOK PAINTING
"""
import sys
from pathlib import Path

import numpy as np
import OpenImageIO as oi

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from layout import BANNER, BARE, CANVAS, KNOT, PAD, PROFILE_CANVAS, TATTOOS, WANDS  # noqa: E402

src, lay, out, look, name = sys.argv[1:6]
profile = name == "profile"
k = 2 if profile else 1
W, H = PROFILE_CANVAS[0] if profile else CANVAS
left, top = PROFILE_CANVAS[1] if profile else PAD
rng = np.random.default_rng(sum(map(ord, look + name)))


def read(path):
    a = oi.ImageBuf(str(path)).get_pixels(oi.FLOAT)
    return a if a.shape[-1] == 4 else np.dstack([a, np.ones(a.shape[:2])])


def ramp(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def blur(a, s):
    r = max(1, int(round(s * 1.0)))
    for _ in range(3):
        for axis in (0, 1):
            p = np.concatenate([np.repeat(np.take(a, [0], axis), r + 1, axis), a, np.repeat(np.take(a, [-1], axis), r, axis)], axis)
            c = np.cumsum(p, axis, dtype=np.float64)
            n = a.shape[axis]
            a = (np.take(c, np.arange(n) + 2 * r + 1, axis) - np.take(c, np.arange(n), axis)) / (2 * r + 1)
    return a


def over(base, layer, alpha=None):
    a = layer[..., 3:] if alpha is None else alpha[..., None]
    o = a + base[..., 3:] * (1 - a)
    rgb = (layer[..., :3] * a + base[..., :3] * base[..., 3:] * (1 - a)) / np.maximum(o, 1e-5)
    return np.dstack([rgb, o])


def polygon(points):
    """Mask of a polygon given in original pixels."""
    q = np.array(points, float) * k + (left, top)
    inside = np.zeros((H, W), bool)
    for (x0, y0), (x1, y1) in zip(q, np.roll(q, -1, 0)):
        cross = (yy < y0) != (yy < y1)
        inside ^= cross & (xx < (x1 - x0) * (yy - y0) / ((y1 - y0) or 1e-9) + x0)
    return inside.astype(float)


def noise(size, seed):
    r = np.random.default_rng(seed)
    a = np.zeros((H, W))
    for o, gain in ((1, 1), (2, .5), (4, .25)):
        step = size / o
        g = r.normal(0, 1, (int(H / step) + 3, int(W / step) + 3))
        u, v = yy / step, xx / step
        i, j = u.astype(int), v.astype(int)
        fu, fv = ramp(u - i, 0, 1), ramp(v - j, 0, 1)
        a += gain * ((g[i, j] * (1 - fv) + g[i, j + 1] * fv) * (1 - fu) + (g[i + 1, j] * (1 - fv) + g[i + 1, j + 1] * fv) * fu)
    return a


yy, xx = np.mgrid[0:H, 0:W].astype(float)
art = read(Path(src) / ("orkk.src.png" if profile else f"orkk.{name}.src.png"))
if profile:  # Twice the size, so the new line work stays crisp.
    h, w = art.shape[:2]
    pre = art.copy()
    pre[..., :3] *= pre[..., 3:]
    for axis in (0, 1):
        n = pre.shape[axis]
        at = np.clip((np.arange(n * 2) + .5) / 2 - .5, 0, n - 1)
        i = np.minimum(at.astype(int), n - 2)
        f = (at - i).reshape([-1 if d == axis else 1 for d in range(3)])
        pre = np.take(pre, i, axis) * (1 - f) + np.take(pre, i + 1, axis) * f
    pre[..., :3] /= np.maximum(pre[..., 3:], 1e-5)
    art = pre
C = np.zeros((H, W, 4))
C[top:top + art.shape[0], left:left + art.shape[1]] = art

rgb = C[..., :3]
hi, lo = rgb.max(-1), rgb.min(-1)
d = hi - lo + 1e-6
hue = np.where(hi == rgb[..., 0], ((rgb[..., 1] - rgb[..., 2]) / d) % 6, np.where(hi == rgb[..., 1], (rgb[..., 2] - rgb[..., 0]) / d + 2, (rgb[..., 0] - rgb[..., 1]) / d + 4)) * 60
sat = d / np.maximum(hi, 1e-5)
solid = C[..., 3]
lum = rgb @ np.array((.30, .59, .11))
face = blur(polygon(KNOT[name]["face"]), 2)
skin = ramp(hue, 48, 56) * ramp(hue, 125, 110) * ramp(sat, .22, .34) * (hi > .10)
blue = ramp(hue, 195, 208) * ramp(hue, 275, 255) * ramp(sat, .16 if profile else .24, .28 if profile else .40)
warm = np.maximum(ramp(hue, 46, 38), hue > 350) * ramp(sat, .30, .44) * ramp(hi, .92, .72)
warm = warm * ramp(blur(warm * solid, 9 * k) - blur(skin * solid, 9 * k), -.04, .06)
bare = blur(np.max([polygon(p) for p in BARE[name]] + [np.zeros((H, W))], 0), 3)
leather = (0 if profile else 1) * ramp(hue, 33, 27) * ramp(blur(warm * (hue < 32), 7), .62, .85)  # Skirt caught inside a limb's outline.
warm = warm * (1 - bare * (1 - leather))
if name in BANNER:  # Its navy is nearly grey in these poses.
    blue = np.maximum(blue, blur(polygon(BANNER[name]), 2) * ramp(hue, 190, 205) * ramp(hue, 285, 265) * ramp(lum, .42, .28) * solid)
blue = blue * (1 - .9 * bare * ramp(blur(blue, 7), .8, .5))
hair = blur(polygon(KNOT[name]["knot"]), 2)  # His topknot stays black; only its ring takes the colour of the cloth.
shield = np.zeros((H, W))
if "shield" in name:
    shield = blur(polygon(KNOT[name].get("shield") or KNOT[name]["keep"][3]), 1)
blue, warm = blue * (1 - shield) * (1 - hair), warm * (1 - shield) * (1 - hair)
fur = blur(ramp(lum, .42, .60) * ramp(sat, .55, .40) * solid, 7 * k)
warm = warm * ramp(fur, .42, .18)
if profile:  # Dark steel collar and wraps become cloth.
    steel = blur(polygon(KNOT[name]["collar"]), 2) * ramp(sat, .42, .28) * ramp(hi, .62, .42)
    blue = np.maximum(blue, steel) * blur(polygon(KNOT[name]["collar"]), 2)
keep = np.maximum(face, np.max([blur(polygon(p), 2) for p in KNOT[name]["keep"]] + [np.zeros((H, W))], 0))
blue, warm = blue * (1 - face) * solid, warm * (1 - keep) * (1 - blue) * solid
wand = WANDS.get(name)
if wand:
    cx, cy = np.array(wand["core"]) + PAD
    R = wand["scale"] * .19 if "defend" in name else 121
    far = np.hypot(xx - cx, yy - cy)
    if "attack" in name:
        warm *= ramp(far, 235, 330) + ramp(sat, .86, .70) * (1 - ramp(far, 235, 330))

LOOKS = {
    "professor": dict(cloth=(.56, .075, .105), hide=(.150, .135, .165), metal=((.16, .07, .02), (.74, .47, .14), (1, .90, .56))),
    "stargazer": dict(cloth=(.100, .130, .46), hide=(.085, .090, .30), metal=((.15, .08, .03), (.76, .52, .18), (1, .93, .62))),
    "runebinder": dict(cloth=(.30, .17, .66), hide=None, metal=((.14, .06, .30), (.52, .30, .92), (.93, .84, 1))),
}[look]


def dye(c, m, tone, gamma=.92, spread=1.0):
    if tone is None or m.sum() < 1:
        return c
    mean = (lum * m).sum() / m.sum()
    shade = np.clip(lum / mean, .03, 3.2) ** gamma
    new = np.array(tone) * shade[..., None]
    new = new + np.maximum(shade - 1.7, 0)[..., None] * .10
    return c * (1 - m[..., None]) + np.clip(new, 0, 1) * m[..., None]


paint = dye(dye(rgb.copy(), blue, LOOKS["cloth"]), warm, LOOKS["hide"])
cloth = np.clip(blue + (warm if look == "stargazer" else 0), 0, 1)

if look == "stargazer":  # A night sky drifts through the cloth.
    fold = np.clip(lum / max((lum * cloth).sum() / cloth.sum(), 1e-3), .15, 2.2)[..., None]
    a, b = noise(150 * k, 5), noise(95 * k, 9)
    for m, tone in ((ramp(a, .1, 1.1) * .75, (.34, .16, .62)), (ramp(b, .35, 1.2) * .75, (.10, .42, .72)), (ramp(a + b, 1.1, 2.0) * .8, (.66, .36, .82))):
        m = (m * cloth)[..., None]
        paint = paint * (1 - m) + np.clip(np.array(tone) * fold * .85, 0, 1) * m


def star(cx, cy, r, squash, spin, points=4, inner=.30):
    x, y = xx - cx, yy - cy
    c, s = np.cos(spin), np.sin(spin)
    x, y = (x * c + y * s) / squash, -x * s + y * c
    a, q = np.arctan2(x, y), np.hypot(x, y) / r
    t = np.abs((a / (2 * np.pi / points) + .5) % 1 - .5) * 2
    cn = np.pi / points
    edge = inner * np.sin(cn) / (np.sin(cn * t) * (1 - inner * np.cos(cn)) + inner * np.sin(cn) * np.cos(cn * t))
    return ramp(q / edge, 1.10, .88)


if look != "professor":
    count, area = (150, cloth) if look == "stargazer" else (26, blue * (yy < (440 * k + top)))
    if wand:
        area = area * (far > R + 95)
    spots = np.argwhere(area * blur(area, 5 * k) > .82)
    done, gold = [], np.zeros((H, W))
    for i, j in spots[rng.permutation(len(spots))[:6000]]:
        big = len(done) % 4 == 0
        r = (rng.uniform(15, 21) if big else rng.uniform(6, 11)) * (1.25 if profile else 1)
        if all(np.hypot(i - p, j - q) > (r + s) * 1.7 + 8 for p, q, s in done):
            done.append((i, j, r))
            b = (slice(max(0, int(i - r * 2)), int(i + r * 2)), slice(max(0, int(j - r * 2)), int(j + r * 2)))
            full = (xx, yy)
            xx, yy = full[0][b], full[1][b]
            gold[b] = np.maximum(gold[b], star(j, i, r, rng.uniform(.65, 1), rng.normal(0, .18)))
            xx, yy = full
        if len(done) >= count:
            break
    m = (gold * area)[..., None]
    fold = np.clip(lum / max((lum * area).sum() / area.sum(), 1e-3), .45, 1.5)[..., None]
    paint = paint * (1 - m) + np.clip(np.array((.95, .74, .32)) * (.45 + .55 * fold), 0, 1) * m

glow = np.zeros((H, W, 3))
LIGHT = np.array((.30, .95, 1.0))


def line(points, width):
    """Distance-based stroke through pixels of the original."""
    p = np.array(points, float) * k + (left, top)
    t = np.linspace(0, 1, 40)
    if len(p) == 3:  # Quadratic through the middle point.
        mid = 2 * p[1] - (p[0] + p[2]) / 2
        p = (1 - t)[:, None] ** 2 * p[0] + 2 * (t * (1 - t))[:, None] * mid + t[:, None] ** 2 * p[2]
    m = np.full((H, W), 1e9)
    for a, b in zip(p[:-1], p[1:]):
        e = b - a
        u = np.clip(((xx - a[0]) * e[0] + (yy - a[1]) * e[1]) / max(e @ e, 1e-6), 0, 1)
        m = np.minimum(m, np.hypot(xx - a[0] - u * e[0], yy - a[1] - u * e[1]))
    return ramp(m, width * k + .8, width * k - .8)


if look == "runebinder":
    mark = np.zeros((H, W))
    design = TATTOOS[name]
    for a, b, c in design["bands"]:  # Two rings with a zigzag between them.
        a, b, c = (np.array(v, float) for v in (a, b, c))
        n = c - a
        n = np.array((-n[1], n[0])) / np.hypot(*n) * 11
        for s, w in ((-1.25, 2.6), (1.25, 2.6)):
            mark = np.maximum(mark, line([a + n * s, b + n * s, c + n * s], w))
        t = np.linspace(0, 1, 15)
        mid = 2 * b - (a + c) / 2
        p = (1 - t)[:, None] ** 2 * a + 2 * (t * (1 - t))[:, None] * mid + t[:, None] ** 2 * c + n * (.75 * (-1) ** np.arange(15))[:, None]
        for u, v in zip(p[:-1], p[1:]):
            mark = np.maximum(mark, line([u, v], 1.6))
    for (cx_, cy_), r, squash, spin in design["coils"]:
        x, y = xx - cx_ * k - left, yy - cy_ * k - top
        c, s = np.cos(spin), np.sin(spin)
        x, y = (x * c + y * s) / squash / (r * k), (-x * s + y * c) / (r * k)
        q, a = np.hypot(x, y), np.arctan2(y, x) / (2 * np.pi)
        wave = np.abs((q / .36 - a + .5) % 1 - .5) * .36
        mark = np.maximum(mark, ramp(wave, .085, .045) * (q < .95) * (q > .07))
        mark = np.maximum(mark, ramp(np.abs(q - 1.12), .055, .03))
    for stroke in design["strokes"]:
        mark = np.maximum(mark, line(stroke, 1.9 if not profile else 1.5))
    on = blur(ramp(blur(skin, 3), .25, .6), 1) * solid
    mark *= on
    shade = np.clip(.62 + lum * 1.1, 0, 1.15)[..., None]
    paint = paint * (1 - mark[..., None] * .92) + np.clip(LIGHT * shade, 0, 1) * mark[..., None] * .92
    halo = blur(mark, 5 * k) * on
    glow += halo[..., None] * LIGHT * .55

if look == "professor":  # The topknot goes; the hat covers the rest.
    knot = blur(polygon(KNOT[name]["knot"]), 1)
    hood = (blur(polygon(KNOT[name]["hood"]), 1) if KNOT[name].get("hood") else np.zeros((H, W)))
    source = blue * (1 - knot) * (blur(polygon(KNOT[name]["hood"]), 1) > .5 if KNOT[name].get("hood") else 0)
    if source.sum() > 50:
        fill, weight = np.zeros((H, W, 3)), np.zeros((H, W))
        for s in (6, 16, 40):
            w = blur(source, s) + 1e-9
            f = np.dstack([blur(paint[..., i] * source, s) for i in range(3)]) / w[..., None]
            take = (weight < .5) & (w > .02)
            fill[take], weight[take] = f[take], 1
        m = (knot * hood * (1 - blue / np.maximum(blue.max(), 1e-3)))[..., None]
        paint = paint * (1 - m) + fill * (.92 + .10 * noise(14, 3)[..., None]) * m
    C[..., 3] = solid * (1 - knot * (1 - hood))

if wand and "attack" in name:  # The old claws become this wand's own setting.
    ring = blur(polygon(KNOT[name]["claws"]), 1.5) * ramp(far, R - 8, R + 3) * ramp(far, R + 56, R + 26) * (1 - skin * ramp(far, R + 20, R + 45))
    spikes = ramp(lum, .40, .30) * (far < R + 8) * blur(polygon(KNOT[name]["spikes"]), 1.5)
    dark = np.maximum(ring * ramp(hi, .98, .80), spikes)
    a, b, c = (np.array(t) for t in LOOKS["metal"])
    v = np.clip(blur(lum, .6) * 2.3, 0, 1)[..., None]
    tone = np.where(v < .5, a + (b - a) * v * 2, b + (c - b) * (v - .5) * 2)
    m = dark[..., None] * .88
    paint = paint * (1 - m) + np.clip(tone + np.array((.20, .02, .0)) * ramp(far, R + 60, R)[..., None], 0, 1) * m

base = np.dstack([paint, C[..., 3]])
if wand and "defend" in name:  # Clear the old mace head and paint a fresh core.
    cut = blur(polygon(KNOT[name]["head"]), 1)
    base[..., 3] *= 1 - cut
    q = far / R
    u, v = (xx - cx) / R, (yy - cy) / R
    swirl = noise(26, 4) * .5 + np.sin(6 * np.arctan2(v, u) + 7 * q + noise(40, 6))
    fire = ramp(q, .45, .95) * ramp(swirl, .2, 1.4)
    orb = np.array((.93, .13, .06)) * (1.05 - .35 * ramp(v, -.2, 1))[..., None] + fire[..., None] * np.array((.25, .62, .20))
    orb = orb + (ramp(np.hypot(u + .32, v + .38), .20, .06)[..., None] * .75) + ramp(q, .80, 1.0)[..., None] * np.array((.1, .28, .05))
    orb = np.dstack([np.clip(orb, 0, 1), ramp(q, 1.02, .98)])
    aura = np.dstack([np.ones((H, W)), np.full((H, W), .22), np.full((H, W), .08), .55 * ramp(q, 2.3, .9) ** 2])
    base = over(over(base, aura), orb)


def layer(kind, red=0.0, outline=0):
    path = Path(lay) / f"{look}.{name}.{kind}.png"
    if not path.exists():
        return None
    a = read(path)
    a[..., :3] = np.clip((a[..., :3] - .5) * 1.10 + .5, 0, 1)
    if outline:
        o = np.clip(blur(a[..., 3], outline) * 5, 0, 1)
        a = over(np.dstack([np.full((H, W, 3), .03), o]), a)
    if wand and red:
        f = ramp(far, R * 2.1, R * .8)[..., None] * red
        a[..., :3] = np.clip(a[..., :3] * (1 + f * np.array((.9, .10, -.2))) + f * np.array((.20, .02, .0)), 0, 1)
    return a


canvas = np.zeros((H, W, 4))
for kind, outline in (("halo", 0), ("book", 1.2)):
    a = layer(kind, outline=outline)
    if a is not None:
        light = a[..., 3] * ramp(a[..., 2] - a[..., 0], .25, .5)
        g = blur(light, 9) * 1.3
        canvas = over(canvas, np.dstack([np.broadcast_to(LIGHT, (H, W, 3)), np.clip(g, 0, .75)]))
        canvas = over(canvas, a)
canvas = over(canvas, base)
for kind, red in (("shards", 0), ("circlet", 0), ("hat", 0), ("glasses", 0), ("wand", .8)):
    a = layer(kind, red)
    if a is None:
        continue
    if kind == "hat":  # Felt needs a lit side, or the crown is a black hole.
        dark = ramp(a[..., :3].max(-1), .24, .12)[..., None]
        s = 9 * k
        rim = np.clip(1 - np.roll(blur(a[..., 3] * dark[..., 0], 5 * k), (s // 2, s), (0, 1)), 0, 1)
        weave = .5 + .10 * noise(20 * k, 8) + .05 * noise(4 * k, 12)
        a[..., :3] += dark * np.array((.150, .135, .185)) * (weave * .55 + rim * 1.25)[..., None]
    if name == "defend.shield" and kind in ("glasses", "hat", "circlet"):  # The shield stands in front of him.
        a[..., 3] *= 1 - blur(polygon(KNOT[name]["shield"]), .8)
    if kind in ("hat", "glasses", "circlet"):  # Soft contact shadow.
        s = np.roll(blur(a[..., 3], 4 * k), (5 * k, 2 * k), (0, 1)) * canvas[..., 3]
        canvas[..., :3] *= 1 - .42 * s[..., None]
    if kind == "shards":
        g = np.clip(blur(a[..., 3], 12) * .55, 0, .5) * 1.0
        canvas = over(canvas, np.dstack([np.broadcast_to(np.array((.55, .32, 1.0)), (H, W, 3)), g * (.35 + .65 * canvas[..., 3])]))
    canvas = over(canvas, a)
if wand and "attack" in name:  # The core's heat spills over its new setting.
    heat = ramp(far, R * 1.75, R * .9) ** 1.5 * .30
    canvas[..., :3] = 1 - (1 - canvas[..., :3]) * (1 - heat[..., None] * np.array((1, .20, .06)))
canvas[..., :3] = 1 - (1 - np.clip(canvas[..., :3], 0, 1)) * (1 - np.clip(glow, 0, 1))
buf = oi.ImageBuf(oi.ImageSpec(W, H, 4, oi.UINT8))
buf.set_pixels(oi.ROI(0, W, 0, H), np.ascontiguousarray(np.clip(canvas, 0, 1).astype(np.float32)))
Path(out).mkdir(parents=True, exist_ok=True)
buf.write(str(Path(out) / f"{look}.{name}.png"))
