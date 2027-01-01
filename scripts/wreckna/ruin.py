"""Three ways a Tomb looks after its first collision. Used by tomb.py.

The intact timber is really cut: triangles are refined along a jagged line, clipped and given a pale splintered rim,
and the piece that came off lies on the ground beside the coffin.
"""
import math

import numpy as np

import figure as K
import lich as L
import make as M
import skull as S

pi, tau = math.pi, 2 * math.pi
SPLINTER = np.array((.66, .46, .30)) / M.FLAT["shroud"]  # Fresh wood, painted through the untextured material.
PITCH = np.array((.05, .04, .06)) / M.FLAT["shroud"]
RIM = {"wood": .050, "metal": 0, "bone": 0, "soul": 0, "shroud": 0}


def saw(v, seed):
    """Uneven teeth between -1 and 1."""
    k = np.floor(v)
    r = lambda i: np.abs(np.sin(i * 127.1 + seed * 311.7) * 43758.5453) % 1
    t = v - k
    return (r(k) * (1 - t) + r(k + 1) * t) * 2 - 1


def rip(x, seed, size=1.0):
    return size * (.075 * saw(x * 13, seed) + .035 * saw(x * 31, seed + 5))


def arrays(mesh):
    p, uv, tint = (np.concatenate(getattr(mesh, k)) for k in ("p", "uv", "tint"))
    tri = np.array([(f[0], f[i], f[i + 1]) for f in mesh.f for i in range(1, len(f) - 1)], int)
    return np.concatenate([p, uv, tint], 1), tri


def refine(v, tri, field, size):
    """Split triangles near the cut until its teeth can follow it."""
    for _ in range(7):
        q = v[tri]
        edge = np.linalg.norm(q[:, [1, 2, 0], :3] - q[:, :, :3], axis=2).max(1)
        f = field(v[:, :3])[tri]
        inner = [field(np.tensordot(q[:, :, :3], np.array(w), (1, 0))) for w in ((.5, .5, 0), (0, .5, .5), (.5, 0, .5), (.34, .33, .33))]
        every = np.concatenate([f, np.stack(inner, 1)], 1)
        near = ((every.min(1) < 0) & (every.max(1) > 0) | (np.abs(every).min(1) < edge * .22)) & (edge > size)
        if not near.any():
            break
        hit = tri[near]
        mid = (v[hit] + v[hit[:, [1, 2, 0]]]) / 2
        n = len(v)
        v = np.concatenate([v, mid.reshape(-1, 8)])
        m = np.arange(n, n + 3 * len(hit)).reshape(-1, 3)
        a, b, c = hit.T
        ab, bc, ca = m.T
        tri = np.concatenate([tri[~near], *(np.stack(t, 1) for t in ((a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca)))])
        _, first, back = np.unique(np.round(v * 1e5).astype(np.int64), axis=0, return_index=True, return_inverse=True)
        v, tri = v[first], back.reshape(-1)[tri]
    return v, tri


def clip(v, tri, value):
    """Keep value < 0. Returns the mesh and the cut edges."""
    keep = value < 0
    inside = keep[tri].sum(1)
    out, cuts, extra, made = [tri[inside == 3]], [], [], {}

    def cross(i, j):
        key = (min(i, j), max(i, j))
        if key not in made:
            a, b = key
            t = value[a] / (value[a] - value[b])
            made[key] = len(v) + len(extra)
            extra.append(v[a] * (1 - t) + v[b] * t)
        return made[key]
    for t in tri[(inside > 0) & (inside < 3)]:
        while not (keep[t[0]] and not keep[t[2]]):
            t = np.roll(t, 1)
        a, b, c = map(int, t)
        if keep[b]:
            x, y = cross(b, c), cross(c, a)
            out.append(np.array([(a, b, x), (a, x, y)]))
        else:
            x, y = cross(a, b), cross(c, a)
            out.append(np.array([(a, x, y)]))
        cuts.append((x, y))
    tri = np.concatenate(out)
    v = np.concatenate([v, np.array(extra).reshape(-1, 8)])
    used, back = np.unique(tri, return_inverse=True)
    index = np.full(len(v), -1)
    index[used] = np.arange(len(used))
    return v[used], back.reshape(-1, 3), np.array([(index[a], index[b]) for a, b in cuts], int).reshape(-1, 2)


def cut(parts, field, size=.042):
    """Two sets of parts: where field < 0, and where it is not."""
    sides = ({k: K.Mesh() for k in parts}, {k: K.Mesh() for k in parts})
    for key, mesh in parts.items():
        if not mesh.n:
            continue
        v, tri = refine(*arrays(mesh), field, size)
        value = field(v[:, :3])
        value = np.where(np.abs(value) < 1e-7, 1e-7, value)
        for side, s in zip(sides, (1, -1)):
            if not (value * s < 0).any():
                continue
            w, faces, edges = clip(v, tri, value * s)
            side[key].add(w[:, :3], faces, "Still", w[:, 3:5], w[:, 5:8])
            if RIM[key] and len(edges):
                n = np.zeros((len(w), 3))
                q = w[faces][:, :, :3]
                face = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])
                for i in range(3):
                    np.add.at(n, faces[:, i], face)
                n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
                a, b = edges.T
                deep = lambda i: w[i, :3] - n[i] * RIM[key]
                quad = np.stack([w[a, :3], w[b, :3], deep(b), deep(a)], 1)
                tone = SPLINTER * (.80 + .35 * np.abs(np.sin(w[a, 0] * 90 + w[a, 2] * 50)))[:, None]
                k = np.arange(len(quad) * 4).reshape(-1, 4)
                side["shroud"].add(quad.reshape(-1, 3), [tuple(f) for f in k], "Still", tint=np.repeat(tone, 4, 0))
    return sides


def turn(x=0, y=0, z=0):
    cx, sx, cy, sy, cz, sz = (f(math.radians(a)) for a in (x, y, z) for f in (math.cos, math.sin))
    return (np.array(((cz, -sz, 0), (sz, cz, 0), (0, 0, 1))) @ np.array(((cy, 0, sy), (0, 1, 0), (-sy, 0, cy)))
            @ np.array(((1, 0, 0), (0, cx, -sx), (0, sx, cx))))


def lay(parts, rotation, place, lift=.0):
    """Put a loose piece on the ground: `place` is its centre, resting at height `lift`."""
    every = np.concatenate([np.concatenate(m.p) for m in parts.values() if m.n])
    centre = (every.min(0) + every.max(0)) / 2
    q = (every - centre) @ rotation.T
    shift = np.array((*place, lift - q[:, 2].min()))
    for m in parts.values():
        m.p = [(p - centre) @ rotation.T + shift for p in m.p]
    return parts


def merge(into, parts):
    for key, m in parts.items():
        if not m.n:
            continue
        target = into.setdefault(key, K.Mesh())
        start = target.n
        for name in ("p", "uv", "tint", "w"):
            getattr(target, name).extend(getattr(m, name))
        target.f += [tuple(i + start for i in f) for f in m.f]
        target.n += m.n
    return into


def breach(parts, x, z, rx, rz, seed):
    """Knock a jagged hole through the back boards; the light inside shows through it."""
    def field(p):
        r = np.hypot((p[:, 0] - x) / rx, (p[:, 2] - z) / rz)
        return np.where(p[:, 1] > .21, (1 - r) * min(rx, rz) + rip(p[:, 0] * .9 + p[:, 2] * .35, seed, .75), -1.0)
    return cut(parts, field)[0]


def ribbon(mesh, points, width, y, tint):
    """A flat jagged strip on the face of the lid."""
    q = np.asarray(points, float)
    d = np.gradient(q, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    side = np.stack([-d[:, 1], d[:, 0]], -1)
    w = width * np.concatenate([[.35], np.ones(len(q) - 2), [.05]])[:, None]
    row = lambda s: np.stack([(q + side * w * s)[:, 0], np.full(len(q), y), (q + side * w * s)[:, 1]], -1)
    mesh.grid(np.array([row(-1), row(1)]), "Still", tint=tint)


def crack(c, points, width=.020, y=-.196, out=-1):
    """Light escapes through a split with charred lips. `out` is 1 on the back."""
    fine = []
    for i, (a, b) in enumerate(zip(points, points[1:])):
        a, b = np.array(a), np.array(b)
        n = max(2, int(np.linalg.norm(b - a) / .07))
        for t in np.arange(n) / n:
            k = len(fine)
            fine.append(a + (b - a) * t + .022 * math.sin(k * 2.7 + i) * np.array((1, .4)))
    fine.append(np.array(points[-1]))
    ribbon(c["shroud"], fine, width * 1.9, y - .0015 * out, PITCH)
    ribbon(c["soul"], fine, width, y + .0015 * out, (1, 1, 1))


def back_crack(c, points, width=.018):
    crack(c, points, width, .2735, 1)


def plank(c, a, b, width, across, seed, thick=.024):
    """A torn board: the far end is a row of pale teeth."""
    a, b, across = (np.asarray(v, float) for v in (a, b, across))
    d = (b - a) / np.linalg.norm(b - a)
    across = across - d * across.dot(d)
    across /= np.linalg.norm(across)
    up = np.cross(d, across)
    n = 7
    u = np.linspace(-.5, .5, n)
    ends = np.array([b + across * width * k - d * (.05 + .055 * saw(i * 1.0, seed) + (.04 if i % 2 else -.03)) for i, k in enumerate(u)])
    starts = np.array([a + across * width * k for k in u])
    for s in (1, -1):
        rows = np.array([starts + up * thick / 2 * s, ends + up * thick / 2 * s])
        uv = np.array([np.stack([u * width * 1.1 + seed * .37, np.full(n, v)], -1) for v in (.1, .1 + .42 * np.linalg.norm(b - a))])
        c["wood"].grid(rows, "Still", uv, (1, .95, 1), flip=s < 0)
    c["shroud"].grid(np.array([ends + up * thick / 2, ends - up * thick / 2]), "Still", tint=SPLINTER)
    c["shroud"].grid(np.array([starts + up * thick / 2, starts - up * thick / 2]), "Still", tint=SPLINTER * .8)
    for i in (0, n - 1):
        c["wood"].grid(np.array([[starts[i] + up * thick / 2, ends[i] + up * thick / 2], [starts[i] - up * thick / 2, ends[i] - up * thick / 2]]), "Still", tint=(.6, .6, .6))


def splinters(c, spots, seed, size=.05):
    r = np.random.default_rng(seed)
    for x, y in spots:
        a, l = r.uniform(0, tau), size * r.uniform(.7, 1.7)
        d = np.array((math.cos(a), math.sin(a), r.uniform(.05, .35)))
        p = np.array((x, y, .10 * max(0, 1 - (math.hypot(x, y) - .42) / .40) + .025))
        c["shroud"].tube([p - d * l, p + d * l * .3, p + d * l], [.012, .010, .001], "Still", 4, SPLINTER * r.uniform(.6, 1.05), .5)


def hand(c, wrist, reach, palm, scale, side=1):
    """Skeletal hand: fingers along `reach`, palm toward `palm`."""
    p, f = K.simplify(*S.hand(), 1200)
    d, out = (np.asarray(v, float) / np.linalg.norm(v) for v in (reach, palm))
    out = out - d * out.dot(d)
    out /= np.linalg.norm(out)
    across = np.cross(d, out)
    q = np.asarray(wrist) + scale * (-p[:, :1] * out + p[:, 1:2] * across * side - p[:, 2:3] * d)
    c["bone"].add(q, f if side > 0 else [g[::-1] for g in f], "Still", L.bone_uv(p, 2.4), (.95, .90, .80))


def blank():
    return {k: K.Mesh() for k in ("wood", "metal", "bone", "shroud", "soul", "stone")}


def curl(c, points, r=.034):
    """A snapped iron strap, bent away from the timber."""
    c["metal"].tube(points, r, "Still", 6, np.array(L.IRON) * 1.3, .30, (0, 0, 1.0))


def beheaded(coffin, lid):
    """The crown is smashed off one shoulder and a crack runs down across the chest."""
    n = np.array((.814, .581))
    line = lambda offset, seed: (lambda p: (p[:, 0] - .02) * n[0] + (p[:, 2] - 2.30) * n[1] + offset + rip(p[:, 0] * .8 - p[:, 2] * .5, seed) * (np.abs(p[:, 1]) < 9))
    body, top = cut(coffin, line(0, 3))
    back_crack(body, [(.12, 2.06), (.05, 1.90), (.13, 1.72), (.10, 1.50), (.22, 1.32), (.14, 1.08), (.20, .84)], .020)
    back_crack(body, [(.12, 1.52), (-.06, 1.42), (-.12, 1.24), (-.27, 1.16)], .015)
    back_crack(body, [(.16, 1.10), (.05, .96), (.07, .74), (-.05, .52)], .014)
    front, corner = cut(lid, line(.075, 8))
    crack(front, [(.205, 1.93), (.235, 1.72), (.19, 1.55), (.30, 1.36), (.26, 1.16), (.36, .98)], .017)
    crack(front, [(.235, 1.70), (.36, 1.62), (.43, 1.50)], .012)
    crack(front, [(.27, 1.20), (.16, 1.02), (.19, .80), (.08, .62), (.10, .42)], .012)
    curl(body, [(.21, .285, 1.98), (.30, .31, 1.97), (.37, .37, 1.93), (.40, .44, 1.86)])
    curl(front, [(-.02, -.225, 2.10), (.10, -.245, 2.09), (.19, -.31, 2.07), (.22, -.38, 2.02)], .020)
    ground = blank()
    merge(ground, lay(merge(blank(), top), turn(68, 0, 24), (.46, .26), .06))
    merge(ground, lay(merge(blank(), corner), turn(-82, 14, -38), (.48, -.36), .05))
    splinters(ground, [(.30, -.66), (.72, -.22), (.66, -.70), (.76, .16), (.16, -.72), (.34, .72)], 21)
    return body, front, ground


def unlidded(coffin, lid):
    """The lid has snapped below the hands. Something inside is holding on."""
    # From behind: the cross is broken through and half of the thorns are gone.
    coffin = breach(coffin, .06, 1.30, .23, .36, 51)
    coffin, _ = cut(coffin, lambda p: np.where(p[:, 0] < .05, p[:, 2] - 2.305 - .25 * np.maximum(p[:, 0] + .13, -.05), -1.0))
    back_crack(coffin, [(.02, 1.72), (-.07, 1.86), (.02, 1.98), (-.05, 2.16)], .017)
    back_crack(coffin, [(-.12, 1.42), (-.25, 1.52), (-.36, 1.50)], .014)
    back_crack(coffin, [(.04, .90), (.12, .74), (.03, .58), (.09, .36)], .017)
    top, low = cut(lid, lambda p: 1.02 + .13 * p[:, 0] - p[:, 2] + rip(p[:, 0], 14, 1.25))
    crack(top, [(-.34, 1.02), (-.27, 1.22), (-.33, 1.40), (-.22, 1.58), (-.25, 1.78), (-.16, 1.98)], .015)
    crack(top, [(-.31, 1.38), (-.42, 1.50)], .010)
    # The remaining half has dropped on its hinge.
    pivot, tilt = np.array((-.50, -.17, 1.50)), turn(y=4.5)
    for m in top.values():
        m.p = [(p - pivot) @ tilt.T + pivot + (.0, -.012, -.01) for p in m.p]
    p, f = K.simplify(*S.cranium(), 1700)
    face = turn(-10, 16, 0)
    head = np.array((.05, -.005, .60))
    coffin["bone"].add(head + p @ face.T, f, "Still", L.bone_uv(p, 3), (.86, .80, .68))
    p, f = K.simplify(*S.jaw(), 700)
    coffin["bone"].add(head + (p - (0, 0, .018)) @ face.T, f, "Still", L.bone_uv(p, 3), (.80, .74, .62))
    for s in (-1, 1):
        coffin["soul"].ball(head + face @ (S.EYE * (s, 1, 1) + (0, .002, 0)), (.022, .016, .018), "Still", 9, 5)
    for i in range(4):  # Ribs below the watching skull.
        z = .415 - i * .045
        for s in (-1, 1):
            a = np.linspace(.3, pi - .2, 7)
            coffin["bone"].tube(np.stack([.05 + s * (.115 - .012 * i) * np.sin(a), .06 - .085 * (1 - np.cos(a)) * .7, z + .015 * np.sin(a)], -1), .0095, "Still", 5, (.80, .74, .62))
    # Fingers hooked over the edge of the box.
    edge = lambda z: np.interp(z, (.16, 1.64), (.27, .50))
    for s, z in ((-1, .80), (1, .58)):
        x = s * edge(z)
        L.shaft(coffin, (s * .10, .06, z - .22), (x * .74, -.115, z - .02), .020, .013, .017, "Still", 8, (.88, .82, .70))
        hand(coffin, (x * .72, -.165, z - .01), (s * .95, -.18, .18), (0, 1, 0), .82, s)
    ground = blank()
    piece = lay(merge(blank(), low), turn(0, 0, 0), (0, 0))
    merge(ground, lay(piece, turn(0, 0, 96) @ turn(-14, 6, 0), (.560, .05), .045))
    splinters(ground, [(-.20, -.70), (.10, -.76), (.34, -.66), (-.52, -.56), (.78, -.40), (.0, -.62)], 22)
    plank(ground, (-.62, -.50, .10), (-.26, -.72, .085), .085, (.4, .8, .1), 3)
    return coffin, top, ground


def burst(coffin, lid):
    """One flank is stove in and the whole coffin has sunk to that side."""
    centre = np.array((.46, -.01, 1.12))

    def hole(grow, seed):
        def field(p):
            q = (p - centre) / (np.array((.34, .38, .60)) * grow)
            r = np.linalg.norm(q, axis=1)
            return (1 - r) * .30 + rip(p[:, 1] * 1.4 + p[:, 0] * .6 + np.sign(q[:, 2]) * .31, seed, .9)
        return field
    body, _ = cut(coffin, hole(1.0, 31))
    back_crack(body, [(.12, 1.34), (-.02, 1.42), (-.06, 1.60), (-.20, 1.70), (-.22, 1.92)], .020)
    back_crack(body, [(.12, .92), (-.02, .84), (-.10, .92), (-.26, .82)], .017)
    back_crack(body, [(.02, .84), (.05, .66), (-.06, .52), (-.03, .30)], .016)
    front, _ = cut(lid, hole(1.04, 35))
    crack(front, [(.17, 1.42), (.06, 1.50), (.12, 1.62), (-.02, 1.70), (-.20, 1.66)], .015)
    crack(front, [(.17, .84), (.02, .78), (.08, .62), (-.08, .50), (-.04, .32)], .018)
    crack(front, [(.03, .78), (-.12, .90), (-.27, .80)], .012)
    # Backlight, so the breach glows from every side.
    rows = np.array([[(-.30 + .02 * j, y, z) for y in np.linspace(-.10, .17, 5)] for j, z in enumerate(np.linspace(.62, 1.66, 9))])
    v, u = np.mgrid[-1:1:9j, -1:1:5j]
    heat = np.clip(1.15 - np.hypot(u * .8, v), 0, 1)[..., None]
    body["soul"].grid(rows, "Still", tint=np.array((.05, .10, .24)) * (1 - heat) + np.array((.62, .95, 1.15)) * heat)
    for i in range(6):  # The occupant's ribs stand black against the light.
        z, r = 1.44 - i * .075, (.120, .150, .160, .158, .145, .120)[i]
        a = np.linspace(-.3, pi + .3, 10)
        body["bone"].tube(np.stack([.10 + r * np.sin(a), .03 - .12 * np.cos(a), z - .03 * np.sin(a)], -1), .012, "Still", 6, (.85, .79, .67))
    body["bone"].tube([(.02, .13, 1.56), (.0, .145, 1.20), (.02, .13, .82)], .022, "Still", 7, (.80, .74, .62))
    # Boards torn outward, still nailed at one end.
    for i, (y, z0, z1, out) in enumerate(((-.09, .70, 1.02, .16), (.04, .63, .98, .23), (.17, .69, 1.04, .13), (-.03, 1.66, 1.36, .15), (.12, 1.62, 1.28, .10))):
        x = np.interp(z0, (.16, 1.64, 2.26), (.27, .50, .30))
        plank(body, (x, y, z0), (x + out, y - .02 + .015 * i, z1), .105, (0, 1, 0), i + 2)
    for s in (-1, 1):
        y = .285 if s > 0 else -.13
        x0 = .10 if s > 0 else .47
        curl(body, [(x0, y, 1.42), (x0 + .10, y + .03 * s, 1.41), (x0 + .16, y + .10 * s, 1.36), (x0 + .17, y + .16 * s, 1.27)])
    ground = blank()
    plank(ground, (.48, -.62, .09), (.74, -.36, .06), .11, (.6, -.7, .1), 11)
    plank(ground, (.54, .60, .07), (.72, .26, .10), .10, (.8, .4, 0), 12)
    plank(ground, (.54, -.12, .13), (.76, .12, .05), .095, (.6, -.6, .1), 14)
    splinters(ground, [(.40, -.74), (.74, -.08), (.40, .70), (.66, -.56), (.10, -.72), (.66, .44)], 23)
    L.mini_skull(ground, (.36, -.72, .10), .078, "Still", (.86, .79, .66))
    return body, front, ground


VARIANTS = (beheaded, unlidded, burst)
