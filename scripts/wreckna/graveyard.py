"""Fence and decorations for grouped Tombs. Used by tomb.py; placed and animated by src/tomb-graveyard.ts.

One unit is a metre and a Square is 1.92 wide. Panels run along x with their outside toward -Y.
Moving parts are separate objects whose origin is the joint they turn around.
"""
import math

import numpy as np

import figure as K
import lich as L
import make as M
import skull as S

pi, tau = math.pi, 2 * math.pi
IRON, BRONZE = np.array(L.IRON) * 1.45, np.array(L.BRONZE)
ROCK = np.array((.66, .66, .74))
SQUARE = 1.92


def flat(*rgb):
    return np.array(rgb) / M.FLAT["shroud"]


def blank():
    return {k: K.Mesh() for k in ("wood", "metal", "bone", "shroud", "soul", "soil", "stone")}


def block(mesh, lo, hi, tint, taper=1.0, bevel=.012, uv=1.4, spin=0.0, at=(0, 0, 0)):
    """A bevelled stone or board, optionally narrower at the top."""
    lo, hi = np.asarray(lo, float), np.asarray(hi, float)
    c, h = (lo + hi) / 2, (hi - lo) / 2
    rows = []
    for z, inset, k in ((lo[2], bevel, 1), (lo[2] + bevel, 0, 1), (hi[2] - bevel, 0, taper), (hi[2], bevel, taper)):
        q = np.array([(sx * (h[0] * k - inset), sy * (h[1] * k - inset), 0) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        a = math.radians(spin)
        q = q @ np.array(((math.cos(a), math.sin(a), 0), (-math.sin(a), math.cos(a), 0), (0, 0, 1)))
        rows.append(q + (c[0] + at[0], c[1] + at[1], z + at[2]))
    rows = np.array(rows)
    run = np.array((0, h[0] * 2, h[0] * 2 + h[1] * 2, h[0] * 4 + h[1] * 2, h[0] * 4 + h[1] * 4))
    mesh.grid(rows, "Still", np.array([np.stack([run * uv, np.full(5, r[0][2] * uv)], -1) for r in rows]), tint, closed=True, cap=True)


def clod(mesh, c, r, seed, tint, key=(1, 1, 1), n=8, steps=5):
    rng = np.random.default_rng(seed)
    d = rng.normal(size=(5, 3))
    rows = []
    for l in np.linspace(-pi / 2 * .97, pi / 2 * .97, steps + 1):
        rows.append([np.asarray(c) + r * np.array(key) * (u := np.array((math.cos(l) * math.cos(tau * j / n), math.cos(l) * math.sin(tau * j / n), math.sin(l))))
                     * (1 + .10 * sum(math.sin(float(q @ u) * 2.4 + i) for i, q in enumerate(d))) for j in range(n)])
    mesh.grid(rows, "Still", tint=tint, closed=True, cap=True)


def spear(c, x, height, lean=0.0, y=0.0, foot=.05):
    """One wrought picket with a bronze lance head."""
    top = np.array((x + lean, y, height))
    c["metal"].tube([(x, y, foot), (x + lean * .3, y, height * .5), top], .0135, "Still", 6, IRON)
    c["metal"].ball(top, (.024, .024, .014), "Still", 6, 3, BRONZE * 1.2)
    d = np.array((lean * .8, 0, 1)) * .125
    c["metal"].tube([top + d * .02, top + d * .28, top + d * .62, top + d], [.012, .034, .020, .002], "Still", 4, BRONZE * 1.25, .55, (1.0, 0, 0))


def scroll(c, x, z, s, size=.055):
    a = np.linspace(-pi / 2, pi * 1.35, 13)
    r = size * np.linspace(1, .28, 13)
    c["metal"].tube(np.stack([x + s * r * np.cos(a), np.zeros(13), z + r * np.sin(a)], -1), .0085, "Still", 5, IRON * 1.1)


def rail(c, x0, x1, z, sag=0.0):
    x = np.linspace(x0, x1, 5)
    c["metal"].tube(np.stack([x, np.zeros(5), z - sag * np.sin((x - x0) / (x1 - x0) * pi)], -1), .021, "Still", 4, IRON, .55, (0, 0, 1.0))


def kerb(c, x0, x1, seed):
    """Uneven footing stones."""
    r = np.random.default_rng(seed)
    x = x0
    while x < x1 - .02:
        w = min(r.uniform(.20, .34), x1 - x)
        if x1 - x - w < .10:
            w = x1 - x
        block(c["stone"], (x + .004, -.052 + r.uniform(-.006, .006), -.05), (x + w - .004, .052, .062 + r.uniform(-.014, .016)), tuple(ROCK * r.uniform(.72, 1.05)), .94)
        x += w


def panel(broken):
    c = blank()
    half = SQUARE / 2
    kerb(c, -half + .06, half - .06, 5 + broken)
    rail(c, -half + .03, half - .03, .17)
    rail(c, -half + .03, half - .03, .55, .035 if broken else 0)
    for i in range(8):
        x = (i - 3.5) * .222
        tall = .74 if i % 2 else .66
        if broken and i == 5:  # A stump, with its other half on the ground.
            c["metal"].tube([(x, 0, .05), (x, 0, .22), (x + .04, -.02, .27)], .0135, "Still", 6, IRON)
            c["metal"].tube([(x - .10, .10, .04), (x + .26, .18, .03)], .0135, "Still", 6, IRON)
            c["metal"].tube([(x + .26, .18, .03), (x + .30, .19, .03), (x + .38, .21, .03)], [.012, .030, .002], "Still", 4, BRONZE * 1.2, .55, (0, 0, 1.0))
            continue
        spear(c, x, tall, {2: .07, 4: -.10, 6: .05}.get(i, 0) if broken else 0)
        if i < 7 and not (broken and i in (4, 5)):
            for s in (-1, 1):
                scroll(c, x + .111 + s * .052, .36, s)
    if broken:  # Ivy has climbed the gap.
        vine(c, [(-.80, -.03, .02), (-.70, -.04, .30), (-.78, .03, .52), (-.62, -.03, .60), (-.50, .02, .74)], 7)
    return c


def vine(c, points, seed, r=.010, leaves=11):
    path = np.array([[np.interp(t, np.arange(len(points)), [p[k] for p in points]) for k in range(3)] for t in np.linspace(0, len(points) - 1, 14)])
    c["shroud"].tube(path, np.linspace(r, r * .4, 14), "Still", 5, flat(.16, .17, .10))
    rng = np.random.default_rng(seed)
    for i in range(leaves):
        p = path[1 + i % 13]
        d = rng.normal(size=3) * (1, .7, .5)
        d /= np.linalg.norm(d)
        side = np.cross(d, (0, 0, 1.0))
        l = rng.uniform(.045, .075)
        q = np.array([[p, p + d * l * .5 + side * l * .42, p + d * l], [p, p + d * l * .5 - side * l * .42, p + d * l]])
        c["shroud"].grid(q, "Still", tint=flat(*(np.array((.24, .34, .17)) * rng.uniform(.6, 1.25))))


def post(crowned):
    c = blank()
    block(c["stone"], (-.086, -.086, -.25), (.086, .086, .12), tuple(ROCK * .85))
    block(c["stone"], (-.062, -.062, .11), (.062, .062, .70), tuple(ROCK), .94, .008)
    block(c["stone"], (-.082, -.082, .69), (.082, .082, .765), tuple(ROCK * 1.08), 1, .014)
    for s in (-1, 1):  # Lancet recesses.
        c["shroud"].tube([(0, s * .0595, .24), (0, s * .0595, .50), (0, s * .0595, .60)], [.026, .026, .003], "Still", 4, (.35, .35, .35), .12, (1.0, 0, 0))
        c["shroud"].tube([(s * .0595, 0, .24), (s * .0595, 0, .50), (s * .0595, 0, .60)], [.026, .026, .003], "Still", 4, (.35, .35, .35), .12, (0, 1.0, 0))
    if crowned:
        L.mini_skull(c, (0, -.006, .875), .098, "Still", (.92, .86, .74))
    else:
        rows = [[(sx * r, sy * r, z) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for r, z in ((.070, .762), (.046, .84), (.004, .955))]
        c["stone"].grid(np.array(rows), "Still", tint=tuple(ROCK * .95), closed=True, cap=True)
    return c


def gate():
    """An arch with a skull keystone. One leaf never closes."""
    c = blank()
    inner = .40
    for s in (-1, 1):
        block(c["stone"], (s * inner - .075, -.085, -.25), (s * inner + .075, .085, .14), tuple(ROCK * .85))
        block(c["stone"], (s * inner - .056, -.060, .13), (s * inner + .056, .060, .98), tuple(ROCK), .95, .008)
        block(c["stone"], (s * inner - .078, -.080, .97), (s * inner + .078, .080, 1.05), tuple(ROCK * 1.08), 1, .014)
        a, b = sorted((s * .47, s * (SQUARE / 2 - .03)))
        kerb(c, a + .02, b - .05, 9 + s)
        rail(c, a, b, .17)
        rail(c, a, b, .55)
        for i in range(3):
            spear(c, s * (.56 + i * .145), .66 + .08 * (i % 2))
        # Lancet arch in two bent bars with thorns.
        for lift, reach, r in ((0, 1.0, .026), (.085, 1.06, .015)):
            t = np.linspace(0, 1, 11)
            c["metal"].tube(np.stack([s * inner * reach * np.cos(t * pi / 2) ** .8, 0 * t, 1.04 + lift + .34 * np.sin(t * pi / 2) ** 1.1], -1), r, "Still", 6, IRON)
        for t in (.22, .48, .74):
            p = np.array((s * inner * math.cos(t * pi / 2) ** .8, 0, 1.12 + .34 * math.sin(t * pi / 2) ** 1.1))
            L.horn(c["metal"], p, (s * math.cos(t * 1.5), 0, math.sin(t * 1.5) + .3), (0, 0, 0), .10, .020, "Still", BRONZE * 1.1, 0)
        # Leaves: one shut on a slant, the other hanging open into the plot.
        swing = math.radians(14 if s < 0 else 62)
        hinge, d = np.array((s * (inner - .065), 0, 0)), np.array((-s * math.cos(swing), math.sin(swing), 0))
        drop = .03 if s > 0 else 0
        for z in (.18, .62):
            c["metal"].tube([hinge + (0, 0, z), hinge + d * .315 + (0, 0, z - drop)], .017, "Still", 4, IRON, .6, (0, 0, 1.0))
        for i in range(4):
            u = .02 + .098 * i
            p = hinge + d * u
            top = .80 + .16 * math.sin(u / .32 * pi / 2)
            c["metal"].tube([p + (0, 0, .09 - drop), p + (0, 0, top - drop)], .012, "Still", 6, IRON)
            c["metal"].tube([p + (0, 0, top - drop), p + (0, 0, top + .03 - drop), p + (0, 0, top + .10 - drop)], [.012, .026, .002], "Still", 4, BRONZE * 1.25, .6, d)
    L.mini_skull(c, (0, -.030, 1.440), .120, "Still", (.92, .86, .74))
    for s in (-1, 1):
        c["soul"].ball((s * .040, -.112, 1.452), (.018, .010, .017), "Still", 7, 4)
    return c


def bones():
    c = blank()
    clod(c["soil"], (0, 0, -.01), .30, 2, (.9, .9, .9), (1, 1, .22), 14, 5)
    p, f = K.simplify(*S.cranium(), 1500)
    j, g = K.simplify(*S.jaw(), 600)

    def skull(at, yaw, roll, k, tint, jaw=True):
        a, b = math.radians(yaw), math.radians(roll)
        spin = np.array(((math.cos(a), -math.sin(a), 0), (math.sin(a), math.cos(a), 0), (0, 0, 1))) @ np.array(((math.cos(b), 0, math.sin(b)), (0, 1, 0), (-math.sin(b), 0, math.cos(b))))
        for q, h in ((p, f), (j, g))[:2 if jaw else 1]:
            c["bone"].add(np.array(at) + k * q @ spin.T, h, "Still", L.bone_uv(q, 3), tint)
        for s in (-1, 1):
            c["shroud"].ball(np.array(at) + k * spin @ (S.EYE * (s, 1, 1) + (0, .014, 0)), .026 * k, "Still", 7, 4, (.10, .08, .10))
    skull((-.05, -.10, .185), 18, 8, .92, (.98, .93, .84))
    skull((.19, .10, .125), -70, 74, .80, (.86, .80, .68), False)
    for i in range(5):  # A rib cage sinking into the ground.
        x, r = -.10 + i * .055, (.10, .125, .135, .125, .10)[i]
        a = np.linspace(-.15, pi * .86, 9)
        c["bone"].tube(np.stack([x + .02 * np.sin(a), .20 - r * np.cos(a) * .9, r * np.sin(a) * 1.25 - .01], -1), np.linspace(.012, .008, 9), "Still", 5, (.90, .84, .73))
    for a, b, k in (((-.30, -.16, .05), (-.02, -.31, .05), 1.0), ((.02, -.30, .035), (.32, -.12, .06), 1.0), ((-.33, .16, .04), (-.18, -.05, .06), .8), ((.24, .30, .04), (.36, .06, .05), .8)):
        L.shaft(c, a, b, .026 * k, .013 * k, .024 * k, "Still", 8, (.90, .84, .72))
    r = np.random.default_rng(8)
    for i in range(9):
        a, d = r.uniform(0, tau), r.uniform(.20, .36)
        q = np.array((d * math.cos(a), d * math.sin(a), .02))
        e = q + (.05 * math.cos(a * 3), .05 * math.sin(a * 3), .01)
        c["bone"].tube([q, (q + e) / 2, e], [.012, .007, .011], "Still", 5, (.84, .77, .64))
    return c


FUR, PINK = flat(.30, .255, .245), flat(.62, .40, .38)


def rat():
    c = blank()
    # Facing -Y. Haunches higher than the shoulders.
    path = [(0, .125, .055), (0, .085, .082), (0, .02, .085), (0, -.05, .068), (0, -.095, .066), (0, -.135, .055), (0, -.168, .043)]
    c["shroud"].tube(path, [.018, .056, .060, .045, .037, .026, .007], "Still", 10, FUR, 1.05, (1.0, 0, 0))
    c["shroud"].ball((0, -.170, .043), .009, "Still", 6, 3, PINK)
    for s in (-1, 1):
        c["shroud"].ball((s * .032, -.088, .100), (.021, .007, .023), "Still", 8, 4, PINK)
        c["soul"].ball((s * .023, -.128, .070), .0075, "Still", 6, 3)
        for y, z, k in ((-.055, .045, .8), (.065, .050, 1.25)):
            c["shroud"].tube([(s * .030, y, z), (s * .046, y - .008, z * .5), (s * .046, y - .035 * k, .008)], [.022 * k, .013 * k, .007], "Still", 6, FUR * .85)
        for a in (-.25, .1):
            c["shroud"].tube([(s * .012, -.155, .046), (s * .065, -.165, .050 + a * .08)], .0018, "Still", 3, flat(.7, .66, .6))
    return c


def rat_tail():
    c = blank()
    c["shroud"].tube([(0, 0, 0), (.012, .05, -.018), (-.014, .11, -.030), (.018, .17, -.036), (.0, .22, -.034)], [.010, .008, .006, .0045, .002], "Still", 6, PINK * .9)
    return c


NIGHT = flat(.20, .13, .22)


def bat():
    c = blank()
    c["shroud"].tube([(0, .075, 0), (0, .045, .0), (0, 0, .004), (0, -.040, .012), (0, -.062, .016)], [.008, .030, .042, .034, .020], "Still", 9, NIGHT * 1.25)
    c["shroud"].ball((0, -.078, .024), (.036, .033, .033), "Still", 9, 6, NIGHT * 1.45)
    for s in (-1, 1):
        c["shroud"].tube([(s * .018, -.072, .045), (s * .031, -.070, .082), (s * .036, -.066, .112)], [.016, .013, .001], "Still", 5, NIGHT * 1.2, .5, (1.0, 0, 0))
        c["soul"].ball((s * .015, -.108, .029), .0075, "Still", 6, 3)
        c["shroud"].tube([(s * .012, .06, -.01), (s * .016, .10, -.02)], [.007, .002], "Still", 4, NIGHT)
    return c


def bat_wing(s):
    """Fingers fan out from the wrist; the membrane is scalloped between them."""
    c = blank()
    wrist = np.array((s * .135, -.062, .018))
    tips = [np.array(p) for p in ((s * .345, -.045, 0), (s * .300, .070, -.006), (s * .195, .108, -.008), (s * .085, .100, -.004))]
    c["shroud"].tube([(s * .020, -.020, .008), wrist * .55 + (0, .008, .006), wrist], [.012, .009, .009], "Still", 5, NIGHT * 1.3)
    for t in tips[:3]:
        c["shroud"].tube([wrist, (wrist + t) / 2 + (0, 0, .012), t], [.008, .005, .002], "Still", 4, NIGHT * 1.3)
    skin = flat(.36, .16, .30)
    fan = [*tips, np.array((s * .018, .060, 0))]
    for a, b in zip(fan, fan[1:]):
        sag = (a + b) / 2 * .80 + wrist * .20
        edge = [a * (1 - t) ** 2 + 2 * t * (1 - t) * sag + b * t ** 2 for t in np.linspace(0, 1, 6)]
        c["shroud"].grid(np.array([[wrist + (e - wrist) * k for e in edge] for k in (.02, .5, 1)]), "Still", tint=skin)
    c["shroud"].grid(np.array([[wrist, (wrist * .5 + np.array((s * .02, -.02, .008)) * .5), np.array((s * .018, -.020, .006))], [tips[3] * .5 + wrist * .5, np.array((s * .05, .04, .0)), np.array((s * .018, .060, 0))]]), "Still", tint=skin)
    return c


SILK = flat(.86, .90, .94)


def web():
    """An orb web strung in a vertical frame, torn on one side; hung across a corner."""
    c = blank()
    r = np.random.default_rng(6)
    n, centre = 11, np.array((.02, 0, .47))
    spokes = []
    for i in range(n):
        a = tau * (i + r.uniform(-.18, .18)) / n
        reach = min(.42 / max(abs(math.cos(a)), .01), (.29 if math.sin(a) > 0 else .42) / max(abs(math.sin(a)), .01), .50) * r.uniform(.92, 1)
        spokes.append(np.array((math.cos(a), 0, math.sin(a))) * reach)
        c["shroud"].tube([centre, centre + spokes[-1]], [.0055, .0075], "Still", 4, SILK)
    for k in (.20, .34, .48, .62, .76, .90):
        for i in range(n):
            if (i, k) in ((3, .90), (3, .76), (8, .90)):
                continue
            a, b = spokes[i] * k, spokes[(i + 1) % n] * k
            c["shroud"].tube([centre + a, centre + (a + b) * .5 * .90, centre + b], .0050, "Still", 3, SILK)
    # Something small and wrapped.
    c["shroud"].tube([centre + (-.13, 0, .10), centre + (-.16, -.01, .055), centre + (-.17, 0, .01)], [.010, .026, .009], "Still", 7, SILK * .8)
    return c


def spider():
    """Hangs from its thread; the origin is where the thread is tied."""
    c = blank()
    dark = flat(.13, .10, .14)
    c["shroud"].tube([(0, 0, 0), (0, 0, -.20)], .0045, "Still", 3, SILK)
    c["shroud"].ball((0, 0, -.235), (.038, .038, .046), "Still", 9, 6, dark)
    c["shroud"].ball((0, 0, -.288), (.023, .023, .022), "Still", 8, 4, dark * 1.3)
    c["soul"].ball((0, -.036, -.232), (.013, .006, .018), "Still", 6, 3)
    for s in (-1, 1):
        for i in range(4):
            a = (-.9, -.3, .35, .95)[i]
            q = np.array((s * math.cos(a), math.sin(a), 0))
            c["shroud"].tube([q * .018 + (0, 0, -.280), q * .072 + (0, 0, -.252), q * .100 + (0, 0, -.325)], [.0065, .0055, .002], "Still", 4, dark * 1.5)
    return c


def ghost_arm(mesh, shoulder, elbow, wrist, along, into, thumb, size, spread=1.0, triangles=1700):
    """One arm with its hand pressed flat. `along` is where the fingers point, `into` where the palm faces, `thumb` the thumb's side."""
    unit = lambda v: np.asarray(v, float) / np.linalg.norm(v)
    a, e, w = (np.asarray(v, float) for v in (shoulder, elbow, wrist))
    d, n = unit(along), np.asarray(into, float)
    n = unit(n - d * n.dot(d))
    t = np.cross(d, n)
    t = t if t.dot(thumb) > 0 else -t
    spot = lambda run, side, lift=0.0: w + size * (d * run + t * side - n * lift)
    # Knuckle chains first, so the block of clay can be cut to fit.
    fingers = []
    for side, angle, lengths, r in ((.039, .20, (.056, .040, .034), .0135), (.013, .05, (.062, .045, .037), .0140), (-.014, -.11, (.057, .042, .035), .0135), (-.038, -.30, (.045, .032, .028), .0118)):
        p = [spot(.045, side * .55), spot(.110 - abs(side) * .25, side, .006)]
        fan, curl = angle * spread, -.16
        for length in lengths:
            curl += .15
            q = d * math.cos(fan) + t * math.sin(fan)
            p.append(p[-1] + size * length * (q * math.cos(curl) + n * math.sin(curl)))
        fingers.append((p, [r * k * size for k in (1.05, 1.12, 1.0, .88, .55)]))
    fingers.append(([spot(.012, .018), spot(.045, .052, -.004), spot(.082, .083, -.006), spot(.112, .098, -.008)], [k * size for k in (.021, .0185, .0150, .0085)]))
    everything = np.concatenate([[a, e, w], *[p for p, _ in fingers]])
    f = K.Field(everything.min(0) - .11, everything.max(0) + .11, .0055)
    upper, fore = e - a, w - e
    bend = unit(unit(upper) - unit(fore))
    f.add(f.path([a, a + upper * .35 + bend * .006, a + upper * .80, e], [.074, .078, .056, .050], .03))
    f.add(f.path([e, e + fore * .26 + bend * .008, e + fore * .62, w - fore * .04, spot(.02, 0)], [.050, .061, .045, .031 * size, .030 * size], .03), .03)
    f.add(f.ellipsoid(e + bend * .030, (.032,) * 3), .035)  # Elbow.
    f.add(f.ellipsoid(w - t * .024 * size - n * .008 * size, (.015 * size,) * 3), .02)  # Wrist bone.
    f.add(f.path([spot(.030, .012), spot(.090, .026)], [.027 * size, .024 * size]), .03)
    f.add(f.path([spot(.030, -.012), spot(.086, -.026)], [.027 * size, .022 * size]), .03)
    for p, r in fingers:
        f.add(f.path(p, r, .004), .012)
        for q in p[1:-1]:
            f.add(f.ellipsoid(q - n * .003 * size, (r[1] * 1.06,) * 3), .010)
    points, faces = K.simplify(*f.mesh(), triangles)
    mesh.add(points, faces, "Still")


def arms():
    """Hugs the coffin from behind: round its shoulders and down onto the lid. Front is -Y, like the coffin.

    The arms stay bent and slanted: level loops would look like the shackles of a Phylactery (src/phylacteryVisuals.ts)."""
    c = blank()
    for s, drop in ((-1, 0), (1, .17)):
        ghost_arm(c["shroud"], (s * .30, .09, 1.40), (s * .725, .17, 1.58 - drop * .5), (s * .375, -.305, 1.20 - drop), (-s * .86, .10, -.42), (0, 1, 0), (0, 0, 1), 1.50)
    return c


def low_arms():
    """Reaches out of the soil behind and clutches the back. Two forearms only; whole arms in front would pass for legs."""
    c = blank()
    for s, drop in ((-1, .20), (1, 0)):
        ghost_arm(c["shroud"], (s * .57, .41, -.16), (s * .56, .43, .04), (s * .390, .365, .80 - drop), (-s * .50, -.06, .84), (0, -1, 0), (-s, 0, 0), 1.45)
    return c


def catmull(p, t):
    i = min(int(t), len(p) - 2)
    u = t - i
    a, b, c, d = p[max(i - 1, 0)], p[i], p[i + 1], p[min(i + 2, len(p) - 1)]
    return .5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3)


def gravestone():
    """A crooked headstone for the raven."""
    c = blank()
    clod(c["soil"], (0, -.02, -.01), .24, 5, (.95, .95, .95), (1, .8, .32), 12, 5)
    lean = np.array(((1, 0, .10), (0, 1, .07), (0, 0, 1)))
    t = np.concatenate([[(-1, 0), (-1, .55)], [(math.cos(a), .55 + .45 * math.sin(a)) for a in np.linspace(pi, 0, 9)[1:-1]], [(1, .55), (1, 0)]])
    outline = np.stack([t[:, 0] * .165, t[:, 1] * .50], -1)
    mid = np.array((0, .24))
    rows = [np.stack([(q := mid + (outline - mid) * k)[:, 0], np.full(len(q), y), q[:, 1]], -1) @ lean.T for y, k in ((-.052, .90), (-.040, 1), (.040, 1), (.052, .90))]
    c["stone"].grid(np.array(rows), "Still", np.array([np.stack([np.append(outline[:, 0], outline[0, 0]) * 1.5 + y * 3, np.append(outline[:, 1], outline[0, 1]) * 1.5], -1) for y in (0, .1, .2, .3)]), tuple(ROCK * .95), closed=True, cap=True)
    ink = lambda pts, r=.0085: c["shroud"].tube([np.array((x, -.0535, z)) @ lean.T for x, z in pts], r, "Still", 4, (.30, .30, .30), .3, (1.0, 0, 0))
    ink([(0, .36), (0, .43)], .011)
    ink([(-.035, .405), (.035, .405)], .011)
    for x, letter in ((-.085, "R"), (0, "I"), (.075, "P")):
        ink([(x - .018, .20), (x - .018, .30)])
        if letter != "I":
            ink([(x - .018, .30), (x + .022, .290), (x + .022, .262), (x - .018, .250)])
        if letter == "R":
            ink([(x - .004, .250), (x + .026, .20)])
    ink([(-.09, .15), (.10, .155)], .006)
    for i in range(4):
        clod(c["stone"], ((-.20, .19, .12, -.09)[i], (-.12, -.10, -.19, -.17)[i], .03), .035, 30 + i, tuple(ROCK * .8))
    return c


INK = flat(.115, .115, .165)


def raven():
    """Stands at its origin, facing -Y."""
    c = blank()
    c["shroud"].tube([(0, .135, .095), (0, .075, .115), (0, .01, .145), (0, -.045, .175), (0, -.065, .205)], [.020, .048, .062, .050, .034], "Still", 11, INK * 1.1, 1.05, (1.0, 0, 0))
    for s in (-1, 1):
        # Folded wings in three layers of feathers.
        for i in range(5):
            a = np.array((s * (.052 - i * .004), -.035 + i * .018, .185 - i * .016))
            c["shroud"].tube([a, a + (s * .012, .07, -.035), a + (-s * .016, .165 - i * .006, -.085 + i * .004)], [.020, .019, .003], "Still", 5, INK * (1.0 + .22 * i), .35, (0, .5, .86))
        c["shroud"].tube([(s * .022, .005, .09), (s * .024, -.002, .04), (s * .024, -.008, .004)], [.012, .006, .006], "Still", 5, flat(.24, .21, .19))
        for a in (-.5, 0, .5):
            c["shroud"].tube([(s * .024, -.008, .006), (s * .024 + math.sin(a) * .035, -.008 - math.cos(a) * .035, .003)], [.006, .002], "Still", 4, flat(.24, .21, .19))
    for x in (-.02, 0, .02):
        c["shroud"].tube([(x, .10, .100), (x * 1.5, .19, .070), (x * 1.7, .245, .052)], [.018, .019, .010], "Still", 5, INK * 1.15, .3, (1.0, 0, 0))
    return c


def raven_head():
    c = blank()
    c["shroud"].ball((0, -.012, .028), (.041, .047, .040), "Still", 10, 7, INK * 1.25)
    c["shroud"].tube([(0, .02, -.005), (0, 0, .015)], [.036, .036], "Still", 9, INK * 1.1)
    c["shroud"].tube([(0, -.045, .028), (0, -.078, .024), (0, -.108, .008)], [.020, .014, .002], "Still", 6, flat(.30, .28, .28), 1.2, (1.0, 0, 0))
    for s in (-1, 1):
        c["soul"].ball((s * .034, -.030, .038), .0085, "Still", 7, 4)
    for i in range(3):
        c["shroud"].tube([(0, .015 + i * .012, .062 - i * .008), (0, .055 + i * .012, .070 - i * .016)], [.012, .001], "Still", 4, INK * 1.4)
    return c


CANDLES = ((0, -.02, .30, .042), (-.115, .04, .19, .038), (.105, .06, .235, .036), (.045, -.145, .125, .036), (-.10, -.12, .095, .034), (.175, -.055, .09, .030))


def candles():
    c = blank()
    clod(c["stone"], (0, 0, 0), .25, 4, tuple(ROCK * .75), (1, .92, .16), 13, 5)
    wax = flat(.83, .77, .63)
    r = np.random.default_rng(3)
    for x, y, h, k in CANDLES:
        c["shroud"].tube([(x, y, .01), (x, y, .035), (x + .004, y, h * .6), (x, y, h), (x, y, h - .008)], [k * 1.55, k * 1.10, k, k * .96, k * .55], "Still", 10, wax * r.uniform(.88, 1.08))
        for i in range(4):  # Runs of wax.
            a, l = r.uniform(0, tau), r.uniform(.3, .85) * h
            q = np.array((math.cos(a), math.sin(a), 0))
            c["shroud"].tube([(x, y, h - .004) + q * k * .85, (x, y, h - l * .5) + q * k * 1.03, (x, y, h - l) + q * k * 1.06], [.008, .010, .013], "Still", 5, wax * 1.05)
        c["shroud"].tube([(x, y, h - .01), (x + .002, y, h + .022)], .0035, "Still", 4, (.3, .25, .3))
    L.mini_skull(c, (-.215, -.065, .115), .078, "Still", (.90, .83, .70))
    return c


def flame():
    """One tongue of witchfire standing on its wick."""
    c = blank()
    c["soul"].tube([(0, 0, 0), (0, 0, .022), (0, 0, .055), (.004, 0, .095), (0, 0, .125)], [.006, .020, .017, .008, .001], "Still", 8)
    return c


def claw_mound():
    c = blank()
    clod(c["soil"], (0, 0, 0), .24, 11, (1, 1, 1), (1, .95, .42), 14, 5)
    r = np.random.default_rng(13)
    for i in range(12):
        a, d = r.uniform(0, tau), r.uniform(.14, .33)
        clod(c["soil"], (d * math.cos(a), d * math.sin(a), .015), r.uniform(.02, .045), 40 + i, tuple(np.ones(3) * r.uniform(.8, 1.2)), n=7, steps=4)
    return c


def claw():
    """A dead arm in a torn sleeve claws its way out; it turns around the elbow below the soil."""
    c = blank()
    L.shaft(c, (.012, 0, -.02), (.016, .004, .40), .030, .017, .024, "Still", 9, (.86, .80, .67))
    L.shaft(c, (-.018, .012, -.02), (-.012, .010, .39), .024, .013, .019, "Still", 8, (.82, .76, .63))
    n, m = 22, 5
    a = np.linspace(0, tau, n + 1)[:-1]
    rows = [np.stack([(.062 - .004 * i + .010 * np.sin(a * 5 + i)) * np.cos(a), (.058 - .003 * i + .010 * np.sin(a * 5 + i)) * np.sin(a), .02 + (.050 + .022 * np.abs(np.sin(a * 3.5)) * (i == m - 1)) * i], -1) for i in range(m)]
    c["shroud"].grid(np.array(rows), "Still", tint=flat(.29, .19, .36), closed=True)
    c["metal"].tube([(.034 * math.cos(v), .030 * math.sin(v), .335) for v in np.linspace(0, tau, 15)], .009, "Still", 6, BRONZE * 1.4)
    return c


def claw_hand():
    c = blank()
    p, f = K.simplify(*S.hand(), 1900)
    q = 1.18 * np.stack([p[:, 1], -p[:, 0], -p[:, 2]], -1)
    # Fingers curl forward as if feeling for an ankle.
    z = np.maximum(q[:, 2] - .11, 0)
    q = np.stack([q[:, 0], q[:, 1] - z ** 2 * 2.6, q[:, 2] - z ** 2 * .9], -1)
    c["bone"].add(q, [g[::-1] for g in f], "Still", L.bone_uv(p, 2.4), (.90, .84, .72))
    return c


def tree():
    """A small hanged-man's oak. The lantern hook is at LANTERN."""
    c = blank()
    bark = flat(.215, .170, .155)
    r = np.random.default_rng(17)

    def limb(a, d, length, radius, depth):
        d = d / np.linalg.norm(d)
        bend = r.normal(size=3) * .30
        pts = [np.array(a)]
        for i in range(4):
            d = d + bend * .28 + r.normal(size=3) * .13 + (0, 0, .05)
            d /= np.linalg.norm(d)
            pts.append(pts[-1] + d * length / 4)
        c["shroud"].tube(pts, radius * np.linspace(1, .50 if depth else .10, 5), "Still", 8 if depth > 1 else 5, bark * r.uniform(.9, 1.15))
        if depth:
            for i in range(3 if depth == 2 else 2):
                b = r.normal(size=3) * (1, 1, .45)
                b -= d * b.dot(d)
                limb(pts[2 + i % 3], d * .55 + b / np.linalg.norm(b) * .85 + (0, 0, .15), length * r.uniform(.52, .68), radius * .50, depth - 1)
    limb((0, 0, .12), np.array((.10, .05, 1.0)), .62, .068, 2)
    c["shroud"].tube([(0, 0, -.03), (.0, 0, .05), (0, 0, .16)], [.125, .088, .066], "Still", 9, bark)
    for i in range(6):
        a = tau * i / 6 + .3
        q = np.array((math.cos(a), math.sin(a), 0))
        c["shroud"].tube([q * .05 + (0, 0, .09), q * .13 + (0, 0, .035), q * r.uniform(.20, .28) + (0, 0, -.01)], [.034, .024, .006], "Still", 6, bark)
    hook = np.array(LANTERN)
    c["shroud"].tube([(.02, .01, .62), (.10, -.07, .74), hook + (-.03, .03, .055), hook + (.03, -.02, .02)], [.036, .026, .018, .007], "Still", 6, bark)
    c["shroud"].ball((.052, -.052, .42), (.022, .016, .040), "Still", 8, 5, (.35, .3, .35))
    return c


LANTERN = (.215, -.185, .76)


def lantern():
    """Hangs from its origin."""
    c = blank()
    c["metal"].tube([(0, 0, 0), (0, 0, -.045)], .006, "Still", 5, IRON)
    c["metal"].tube([(.030 * math.cos(v), 0, -.066 + .024 * math.sin(v)) for v in np.linspace(0, tau, 13)], .0055, "Still", 5, IRON)
    c["metal"].tube([(0, 0, -.075), (0, 0, -.090), (0, 0, -.115)], [.010, .034, .058], "Still", 6, BRONZE * 1.2)
    c["metal"].tube([(0, 0, -.225), (0, 0, -.245)], [.056, .044], "Still", 6, BRONZE * 1.2)
    for i in range(6):
        a = tau * i / 6
        c["metal"].tube([(.050 * math.cos(a), .050 * math.sin(a), -.112), (.050 * math.cos(a), .050 * math.sin(a), -.228)], .0065, "Still", 4, BRONZE)
    c["soul"].tube([(0, 0, -.220), (0, 0, -.190), (0, 0, -.150), (0, 0, -.120)], [.020, .036, .026, .003], "Still", 8)
    return c


def mushrooms():
    c = blank()
    clod(c["soil"], (0, 0, -.01), .27, 19, (.75, .85, .75), (1, .95, .20), 13, 5)
    r = np.random.default_rng(23)
    for x, y, h, k in ((0, .02, .27, .105), (-.13, -.05, .175, .078), (.12, -.07, .20, .082), (-.03, -.165, .11, .055), (.18, .08, .115, .054), (-.19, .10, .10, .048), (.05, .17, .13, .056)):
        lean = r.normal(size=2) * .035
        top = np.array((x + lean[0], y + lean[1], h))
        c["shroud"].tube([(x, y, 0), (x + lean[0] * .3, y + lean[1] * .3, h * .5), top], [k * .26, k * .17, k * .20], "Still", 8, flat(.66, .66, .70))
        t = np.linspace(0, pi / 2, 5)
        c["shroud"].tube([top + (0, 0, k * .62 * math.sin(v)) for v in t], [k * math.cos(v) + .002 for v in t], "Still", 12, flat(.22, .30, .46))
        c["soul"].tube([top + (0, 0, .001), top - (0, 0, .006)], [k * .93, k * .40], "Still", 12, (.75, .85, .90))
        for i in range(5):
            a, l = r.uniform(0, tau), r.uniform(.25, 1.15)
            c["soul"].ball(top + (k * math.cos(l) * math.cos(a), k * math.cos(l) * math.sin(a), k * .62 * math.sin(l)), (k * .12, k * .12, k * .08), "Still", 6, 3)
    return c


OBJECTS = {
    "YardPanel": lambda: panel(0), "YardPanelBroken": lambda: panel(1), "YardPost": lambda: post(False), "YardPostSkull": lambda: post(True), "YardGate": gate,
    "YardBones": bones, "YardRat": rat, "YardRatTail": rat_tail, "YardBat": bat, "YardBatWingL": lambda: bat_wing(-1), "YardBatWingR": lambda: bat_wing(1),
    "YardWeb": web, "YardSpider": spider, "YardArms": arms, "YardArmsLow": low_arms, "YardGravestone": gravestone, "YardRaven": raven, "YardRavenHead": raven_head,
    "YardCandles": candles, "YardFlame": flame, "YardClawMound": claw_mound, "YardClaw": claw, "YardClawHand": claw_hand,
    "YardTree": tree, "YardLantern": lantern, "YardMushrooms": mushrooms,
}
