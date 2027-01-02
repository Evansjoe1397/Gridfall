"""Logan's long silver hair: layered strand cards that fall from under the hat over chest and back."""
import math

import numpy as np

import hair as groom  # scripts/looks/hair.py: curved strips of hair.
import rig as R
from kit import Caster, lerp, pi, ramp, tau, unit, vec
from surface import blur

TONE = (.660, .605, .565)
ROOT, CY = 2.185, .016


def strands(width=480, height=1024, seed=5):
    """Four locks side by side, root at the top: many fine hairs in loose clumps, fraying at the tip. Colour with alpha, and relief."""
    rng, v = np.random.default_rng(seed), (np.arange(height) + .5) / height
    colour, alpha, relief = [], [], []
    for variant in range(groom.LOCKS):
        depth, bright, cover = np.full((height, width), -9.0), np.zeros((height, width)), np.zeros((height, width))
        clumps = np.sort(rng.uniform(-.88, .88, 12))
        sway = .030 * np.sin(v * rng.uniform(5, 8) + rng.uniform(0, 6)) * v
        for _ in range(330):
            s = rng.uniform(-1, 1)
            home = clumps[np.argmin(np.abs(clumps - s))]
            at = s + (home - s) * .62 * ramp(v, .25, 1.0)
            at = .5 + at * (.460 - .15 * ramp(v, .45, 1.0)) + sway + .007 * np.sin(v * rng.uniform(9, 26) + rng.uniform(0, 6))
            end = rng.uniform(.60, 1.0) - .12 * abs(s)
            r = rng.uniform(.0030, .0068) * ramp(v, end, end - .35)
            level = rng.uniform(0, 1)
            shade = rng.uniform(.80, 1.10) * (.72 + .28 * level) * (.62 if rng.random() < .10 else 1)
            middle = np.round(at * width).astype(int)
            for o in range(-5, 6):
                x = middle + o
                on = (x >= 0) & (x < width)
                d = np.abs((x + .5) / width - at) / np.maximum(r, 1e-6)
                full = np.clip((1.2 - d) * r * width, 0, 1) * (v < end)
                i, j = np.nonzero(on)[0], x[on]
                cover[i, j] = np.maximum(cover[i, j], full[on])
                top = level + .30 * np.sqrt(np.clip(1 - d * d, 0, 1))
                better = (full[on] > .30) & (top[on] > depth[i, j])
                depth[i[better], j[better]] = top[on][better]
                bright[i[better], j[better]] = (shade * (.84 + .16 * np.sqrt(np.clip(1 - d * d, 0, 1))))[on][better]
        on = depth > -5
        fill = lambda a: np.where(on, a, blur(a * on, 6) / np.maximum(blur(on.astype(float), 6), 1e-3))
        bright = fill(bright) * (1 + .05 * np.sin(v * 19 + variant)[:, None])
        bright = np.where(bright > .05, bright, .8)
        h = blur(fill(np.where(on, depth, 0)), 1)
        dx = np.gradient(h, axis=1)
        relief.append(unit(np.dstack([np.clip(-dx * 1.3, -.8, .8), 0 * h, np.ones_like(h)])) * .5 + .5)
        colour.append(bright)
        alpha.append(np.maximum(cover, .02))  # Never quite clear: image packers blacken what is.
    bright = np.hstack(colour)[..., None]
    pixels = np.dstack([np.clip(np.array(TONE) * 1.18 * bright ** .8, 0, 1), np.hstack(alpha)])
    return pixels[::-1], np.hstack(relief)[::-1]


def surface(sheets):
    """Outline of body and shawl as a table over angle and height, for the hair to lie on."""
    points, faces, start = [], [], 0
    for p, f in sheets:
        points.append(np.asarray(p, float).reshape(-1, 3))
        faces += [tuple(k + start for k in q) for q in f]
        start += len(points[-1])
    cast = Caster(np.concatenate(points), faces)
    a, z = np.linspace(-pi, pi, 97), np.linspace(1.12, 1.92, 54)
    r = cast.radial(*np.meshgrid(a, z), CY)
    r = np.minimum(np.where(np.isfinite(r), r, .07), .270)
    for _ in range(2):
        r[1:-1] = np.maximum(r[1:-1], (r[:-2] + r[2:]) / 2)

    def reach(angle, height):
        x, y = np.mod(angle + pi, tau) / tau * 96, np.clip((height - 1.12) / .80, 0, 1) * 53
        i, j = min(int(x), 95), min(int(y), 52)
        s, t = x - i, y - j
        return (r[j, i] * (1 - s) + r[j, i + 1] * s) * (1 - t) + (r[j + 1, i] * (1 - s) + r[j + 1, i + 1] * s) * t
    return reach


def grid_faces(m, n):
    return [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(m - 1) for j in range(n - 1)]


def build(cloth, sheets):
    reach = surface(sheets)
    # Scalp under the hat, open at the face.
    rows = []
    for z in np.linspace(2.215, 1.965, 16):
        k, o = ramp(z, 2.03, 1.965), .80 + .62 * ramp(z, 2.160, 2.090)
        rows.append([vec((.099 - .030 * k) * math.sin(b), .012 - (.130 - .030 * k) * math.cos(b), z) for b in np.linspace(o, tau - o, 48)])
    cloth["leather"].grid(rows, "Head", tint=(.95, 1.25, 1.50))
    mop, rng = groom.Hair(R.F.BONES), np.random.default_rng(23)

    def lock(p0, p1, layer, width, end, seed, curl=1.0, steps=58, across=4, root=ROOT, short=False):
        r = np.random.default_rng(seed)
        s = 1 if p0 >= 0 else -1
        z, t = np.linspace(root, end, steps), np.linspace(0, 1, steps)
        P = []
        for zz in z:
            down = ramp(zz, 2.15, 2.05)
            a = abs(p0) + max(.98 - abs(p0), 0) * down  # Off the face.
            if short:  # Combed back over the temple and behind the ear.
                a = max(a, abs(p0) + max((1.82 if layer < .5 else 1.93) - abs(p0), 0) * ramp(zz, 2.150, 2.070))
            a = lerp(a, abs(p1), ramp(zz, 2.02, 1.76 if not short else 1.90))
            hx, hy = .1030 + .0075 * layer + .012 * down, .1310 + .0065 * layer + .004 * down
            tuck = 1 - .16 * ramp(zz, 2.120, 2.165)
            crown = vec(s * hx * tuck * math.sin(a), .010 - hy * tuck * math.cos(a), zz)
            rr = reach(s * a, zz) + .010 + .012 * layer + .020 * math.exp(-((zz - 1.87) / .10) ** 2) * (1 + .3 * layer)
            fall = vec(s * rr * math.sin(a), CY - rr * math.cos(a), zz)
            P.append(lerp(crown, fall, float(ramp(zz, 1.995, 1.84))))
        P = np.array(P)
        for _ in range(3):
            P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
        T = unit(np.gradient(P, axis=0))
        O = unit(P * (1, 1, 0) - (0, .012, 0))
        O = unit(O - T * (O * T).sum(-1, keepdims=True))
        side = np.cross(T, O)
        # Neighbours share a wave, so the mass ripples together; every lock still breaks out a little.
        phase = 2.2 * math.sin(p0 * 2.1 + s) + layer * .45 + r.normal(0, .28)
        length = r.uniform(.205, .265)
        amp = curl * (.002 + .0175 * ramp(t, .08, .62))
        q = phase + (root - z) / length * tau * (1 + .08 * np.sin(t * 6 + phase))
        P = P + side * (amp * np.sin(q))[:, None] + O * (amp * .55 * (1 + np.cos(q)))[:, None]
        w = width * np.minimum(1, .62 + t * 2.2) * (1 - .62 * ramp(t, .45, 1))
        root_shade = .44 + .56 * ramp(z, 2.14, 1.92 if not short else 2.02)
        tone = r.uniform(.74, 1.02) * root_shade * (.66 + .30 * min(1, max(0, layer + .2)))
        cool = r.uniform(-.03, .03)
        mop.lock(P, O, w, R.hair_weights(P), np.clip(np.stack([tone * (1 + cool), tone, tone * (1 - cool)], -1), 0, 1), int(r.integers(4)), across, .20, twist=.16 * np.sin(q * .5 + phase))

    seed = 100
    for layer, count, width, front, back in ((-.2, 12, .086, 1.440, 1.290), (.35, 15, .062, 1.385, 1.215), (.9, 15, .048, 1.400, 1.225), (1.4, 13, .032, 1.410, 1.240)):
        for i in range(count):
            for s in (-1, 1):
                seed += 1
                q = (i + .5 * (int(layer * 4) % 2) + rng.uniform(-.25, .25)) / (count - .5)
                p0 = .93 + (pi - .97) * np.clip(q, 0, 1)
                front_lock = p0 < 1.62
                p1 = lerp(.56, 1.00, (p0 - .93) / .69) if front_lock else lerp(2.18, pi + .04, (p0 - 1.62) / (pi - 1.62))
                end = (front + .05 * (p0 - .9) if front_lock else back) + .24 * rng.random() ** 1.5
                near = s > 0 and p0 < 2.45  # His left side is cut short, so that the ear and its silver show.
                if near:
                    p1 = lerp(1.94, 2.52, np.clip((p0 - .93) / 1.52, 0, 1))
                    end = lerp(1.905, 1.800, np.clip((p0 - .93) / 1.52, 0, 1) ** 1.5) + .05 * rng.random()
                lock(s * p0, s * p1, layer, width * rng.uniform(.85, 1.2) * (.80 if near else 1), end, seed, rng.uniform(.75, 1.25) * (.55 if near else 1), 40 if near else 58, short=near)
    for i in range(36):  # Loose strands break the outline.
        s = 1 if i % 2 else -1
        p0 = rng.uniform(.90 if s < 0 else 2.5, 3.05)
        p1 = lerp(.50, 1.05, (p0 - .90) / .75) if p0 < 1.65 else lerp(2.1, pi - .05, (p0 - 1.65) / (pi - 1.65))
        lock(s * p0, s * p1, rng.uniform(1.5, 2.2), .016, rng.uniform(1.34, 1.52) + (.12 if p0 < 1.65 else 0), 500 + i, rng.uniform(1.0, 1.5), 52, 2)
    for p, _, uv, tint, w, f in mop.made:
        f = f - f.min()
        cloth["hair"].add(p, f, w, np.stack([uv[:, 0] * groom.VARIANTS / groom.LOCKS, 1 - uv[:, 1]], -1), tint)
