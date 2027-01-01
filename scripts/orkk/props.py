"""What makes Da Orkk a scholar: spectacles, a war-wand and his spellbook. Vertex-painted, glTF axes."""
import numpy as np

from sdf import Field
from surface import ramp, unit

TAU = 2 * np.pi
GOLD, BONE, WOOD, LEATHER = np.array((.86, .60, .22)), np.array((.86, .80, .66)), np.array((.33, .19, .11)), np.array((.13, .20, .40))
vec = lambda *v: np.array(v, float)


class Mesh:
    """Triangles grouped by material, with painted vertices."""

    def __init__(self):
        self.parts = {}

    def add(self, material, p, faces, colour):
        p = np.asarray(p, float)
        tri = [(f[0], f[i], f[i + 1]) for f in faces for i in range(1, len(f) - 1)]
        part = self.parts.setdefault(material, [[], [], [], 0])
        part[0].append(p)
        part[1].append(np.array(tri, int) + part[3])
        part[2].append(np.broadcast_to(np.asarray(colour, float), (len(p), 3)).copy())
        part[3] += len(p)

    def grid(self, material, rows, colour, closed=False, caps=False, flip=False):
        rows = np.asarray(rows, float)
        m, n = rows.shape[:2]
        k = n if closed else n - 1
        faces = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(m - 1) for j in range(k)]
        p = list(rows.reshape(-1, 3))
        tint = np.broadcast_to(np.asarray(colour, float), (m, n, 3)).reshape(-1, 3)
        if caps:
            for row, base, back in ((rows[0], 0, True), (rows[-1], (m - 1) * n, False)):
                p.append(row.mean(0))
                faces += [((len(p) - 1), base + (j + 1) % n, base + j)[:: 1 if back else -1] for j in range(n)]
                tint = np.concatenate([tint, tint[base:base + 1]])
        self.add(material, p, [f[::-1] for f in faces] if flip else faces, tint)

    def tube(self, material, path, radius, colour, sides=8, closed=False, squash=1.0, up=(0, 1, 0)):
        path = np.asarray(path, float)
        radius = np.broadcast_to(np.asarray(radius, float), (len(path),))
        t = unit(np.roll(path, -1, 0) - np.roll(path, 1, 0)) if closed else unit(np.gradient(path, axis=0))
        side = unit(np.cross(t[0], up if abs(t[0] @ unit(np.array(up, float))) < .95 else (1, .2, 0)))
        rows, a = [], np.arange(sides) / sides * TAU
        for q, d, r in zip(path, t, radius):
            side = unit(side - d * (side @ d))  # Carried along, so the tube never twists.
            other = np.cross(d, side)
            rows.append(q + r * (np.cos(a)[:, None] * side + np.sin(a)[:, None] * other * squash))
        if closed:
            rows.append(rows[0])
        tint = np.asarray(colour, float)
        if tint.ndim == 2:
            tint = np.repeat(tint[:, None] if not closed else np.concatenate([tint, tint[:1]])[:, None], sides, 1)
        self.grid(material, rows, tint, closed=True, caps=not closed)

    def ring(self, material, c, axis, R, r, colour, n=28, sides=8, tall=1.0):
        axis = unit(np.array(axis, float))
        u = unit(np.cross(axis, (1, 0, 0) if abs(axis[0]) < .9 else (0, 1, 0)))
        v, a, b = np.cross(axis, u), np.arange(n) / n * TAU, np.arange(sides) / sides * TAU
        rows = [[c + (R + r * np.cos(q)) * (np.cos(s) * u + np.sin(s) * v) + r * tall * np.sin(q) * axis for s in a] for q in np.append(b, b[0])]
        self.grid(material, rows, colour, closed=True)

    def ball(self, material, c, r, colour, n=20, m=12):
        r = np.broadcast_to(np.asarray(r, float), (3,))
        rows = [[c + r * (np.sin(t) * np.sin(s), np.cos(t), np.sin(t) * np.cos(s)) for s in np.arange(n) / n * TAU] for t in np.linspace(.02, np.pi - .02, m)]
        self.grid(material, rows, colour, closed=True, flip=True)

    def star(self, material, c, up, out, R, h, colour, points=5, inner=.42, edge=0.0, tips=None):
        """A faceted star with a raised spine: flat-shaded, so every facet has its own corners."""
        up, out = unit(np.array(up, float)), unit(np.array(out, float))
        side = np.cross(up, out)
        a = np.arange(points * 2) / (points * 2) * TAU
        length = np.where(np.arange(points * 2) % 2, inner, 1.0) * R
        if tips is not None:
            length[::2] = np.array(tips) * R
        rim = [c + l * (np.sin(t) * side + np.cos(t) * up) for t, l in zip(a, length)]
        for s in (1, -1):
            for j in range(len(rim)):
                q, w = rim[j], rim[(j + 1) % len(rim)]
                shade = .80 if (j % 2 == 0) == (s > 0) else 1.06
                self.add(material, [c + s * h * out, q + s * edge * out, w + s * edge * out], [(0, 1, 2) if s < 0 else (0, 2, 1)], np.asarray(colour) * shade)
        if edge:
            for j in range(len(rim)):
                q, w = rim[j], rim[(j + 1) % len(rim)]
                self.add(material, [q + edge * out, q - edge * out, w - edge * out, w + edge * out], [(0, 1, 2, 3)], np.asarray(colour) * .7)

    def box(self, material, c, size, colour, frame=np.eye(3), bevel=.0):
        c, h = np.asarray(c, float), np.asarray(size, float) / 2
        for axis in range(3):
            for s in (-1, 1):
                n = np.zeros(3); n[axis] = s
                u, v = np.zeros(3), np.zeros(3); u[(axis + 1) % 3] = 1; v[(axis + 2) % 3] = s
                q = [(n + a * u * (1 - bevel) + b * v * (1 - bevel)) * h for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                self.add(material, [c + p @ frame for p in q], [(0, 1, 2, 3)], colour)

    def finish(self, crease=.45):
        """Per material: points, smooth normals, colours, faces."""
        out = {}
        for name, (p, f, t, _) in self.parts.items():
            p, f, t = np.concatenate(p), np.concatenate(f), np.concatenate(t)
            area = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
            good = np.linalg.norm(area, axis=1) > 1e-12
            f, area = f[good], area[good]
            n = np.zeros_like(p)
            for i in range(3):
                np.add.at(n, f[:, i], area)
            out[name] = (p, unit(n), np.clip(t, 0, 1), f)
        return out


def spectacles(frame="gold", tone=GOLD, thick=1.0, R=.0315, half=False, lens="glass"):
    """Frames that rest on his nose under the brow, with arms hooked behind the ears. Half-moons sit lower."""
    m = Mesh()
    eyes = {1: vec(.0305, 1.4790, .1350), -1: vec(-.0455, 1.4790, .1350)}
    middle = (eyes[1] + eyes[-1]) / 2
    if half:
        eyes = {s: c + (0, -.0085, .0050) for s, c in eyes.items()}
        middle = (eyes[1] + eyes[-1]) / 2
    r = .0042 * thick
    for s, c in eyes.items():
        out = unit(vec(s * .20, -.10, 1))  # Each lens follows the curve of the face.
        side = unit(np.cross((0, 1, 0), out))
        up = np.cross(out, side)
        a = np.arange(36) / 36 * TAU
        trim = lambda q: np.minimum(q, .22) if half else q
        loop = lambda r, d=0: c + r * (np.cos(a)[:, None] * side + trim(np.sin(a))[:, None] * up) + d * out
        m.tube(frame, loop(R), r, tone, 8, closed=True)
        rows = [loop(R * k, .0042 * (1 - k * k)) for k in (.02, .35, .68, .985)]
        m.grid(lens, rows, (.80, .92, 1.0), closed=True, flip=True)
        # A window's reflection slides across each lens.
        for lo, hi in (() if half else ((.58, .74), (.80, .86))):
            strip = []
            for t in np.linspace(-1, 1, 9):
                row = []
                for q in (lo, hi):
                    reach = np.sqrt(max(.80 - q * q, 0)) * .8
                    x, y = q * .7071 + t * reach * -.7071, q * .7071 + t * reach * .7071
                    row.append(c + R * (x * -side + y * up) + (.0050 * (1 - x * x - y * y) + .0008) * out)
                strip.append(row)
            m.grid("glare", strip, (1, 1, 1))
        # Hinge and arm.
        hinge = c + R * s * side * 1.02 + .004 * up
        temple = vec(middle[0] + s * .0900, 1.4900, .050)
        ear = vec(middle[0] + s * .0960, 1.4930, -.004)
        arm = [hinge, hinge + (s * .010, .0005, -.006), lerp(hinge, temple, .5) + (s * .010, 0, 0), temple, ear, ear + (s * -.003, -.016, -.016)]
        m.tube(frame, curve(arm, 18), .0030 * thick, tone * .95, 6)
        m.ball("gold", hinge + (s * .003, 0, 0), .0052, GOLD, 10, 7)
    a, b = eyes[1] + (-R * .93, .008, .001), eyes[-1] + (R * .93, .008, .001)
    m.tube("gold", curve([a, lerp(a, b, .25) + (0, .007, .006), lerp(a, b, .5) + (0, .009, .008), lerp(a, b, .75) + (0, .007, .006), b], 14), r, tone, 8)
    return m


def lerp(a, b, t):
    return np.asarray(a, float) + (np.asarray(b, float) - a) * t


def curve(points, n):
    """Catmull-Rom through the points."""
    p = np.asarray(points, float)
    p = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
    out = []
    for x in np.linspace(0, len(p) - 3 - 1e-6, n):
        i, t = int(x), x % 1
        a, b, c, d = p[i:i + 4]
        out.append(b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))))
    return np.array(out)


def wand(simplify):
    """The old scepter's place and core, regrown as a wand heavy enough to be a mace.

    Its own space: y runs up the shaft, his fist closes at y -.42 and the Rage core sits at y .663.
    """
    m = Mesh()
    core = vec(0, .663, 0)
    f = Field((-.40, -.95, -.40), (.40, 1.02, .40), .0085)
    # Three roots twisted into one shaft, thickening toward the head.
    for k in range(3):
        y = np.linspace(-.86, .40, 34)
        a = TAU * k / 3 + (y + .86) * 6.4
        r = .026 + .016 * ramp(y, -.1, .40)
        f.add(f.path(np.stack([np.cos(a) * r, y, np.sin(a) * r], -1), .040 + .016 * ramp(y, -.2, .40), .008), .010)
    # Two of them part and close over the core, front and back; thorns grow where they bend.
    turn = np.array([(.7071, 0, -.7071), (0, 1, 0), (.7071, 0, .7071)])  # Between the points of the star.
    for s in (-1, 1):
        claw = curve(np.array([(0, .34, .04), (.05, .42, .15), (.02, .56, .235), (-.03, .72, .238), (-.05, .86, .175), (-.02, .95, .085)]) * (s, 1, s) @ turn, 16)
        f.add(f.path(claw, np.linspace(.044, .010, 16), .008), .030)
        f.add(f.cone(claw[7], claw[7] * (1.34, 1, 1.34) + (0, .045, 0), .026, .004), .025)
        f.add(f.cone(claw[11], claw[11] * (1.3, 1, 1.3) + (0, .06, 0), .018, .003), .020)
    for y, a in ((-.06, .4), (.10, 2.6), (.21, 4.7)):
        d = vec(np.cos(a), .55, np.sin(a))
        f.add(f.cone(d * (.05, 0, .05) + (0, y, 0), d * (.115, .13, .115) + (0, y, 0), .022, .004), .022)
    p, q = simplify(*f.mesh(), 6200)
    grain = .5 + .5 * np.sin(np.arctan2(p[:, 2], p[:, 0]) * 9 + p[:, 1] * 46 + 2 * np.sin(p[:, 1] * 17))
    tone = WOOD * (.62 + .62 * grain)[:, None]
    # Heat from the core reddens the wood that holds it.
    heat = ramp(np.linalg.norm(p - core, axis=1), .285, .200)[:, None]
    tone = tone * (1 - .75 * heat) + vec(.85, .20, .06) * .75 * heat
    m.add("matte", p, q, tone)

    m.ball("gem", core, .190, (1, 1, 1), 30, 18)
    # The star of every storybook wand, crossed with a second one: from any side it is a star, in a fight it is a flanged mace.
    for out in ((0, 0, 1), (1, 0, 0)):
        m.star("gold", core, (0, 1, 0), out, .50, .085, GOLD, 5, .43, .020, (1.02, .92, .84, .84, .92))

    # Bands: ivory and gold above the grip, gold below.
    for y, R, r, c, tall in ((.335, .104, .022, GOLD, 1.5), (.280, .100, .015, BONE, 1.8), (.235, .098, .012, GOLD, 1.0), (-.165, .076, .015, GOLD, 1.4), (-.665, .074, .015, GOLD, 1.4)):
        m.ring("gold" if c is GOLD else "matte", vec(0, y, 0), (0, 1, 0), R, r, c, 24, 8, tall)
    # Blue leather wound round the grip.
    y = np.linspace(-.655, -.175, 150)
    a = y * TAU / .046
    m.grid("matte", [[(np.cos(s) * .066, h, np.sin(s) * .066) for s in np.arange(16) / 16 * TAU] for h in (-.665, -.165)], LEATHER * .55, closed=True, flip=True)
    m.tube("matte", np.stack([np.cos(a) * .062, y, np.sin(a) * .062], -1), .0185, LEATHER, 6)
    # Gold wire follows the twist of the open shaft.
    y = np.linspace(-.13, .22, 40)
    a = 1.0 + (y + .86) * 6.4
    m.tube("gold", np.stack([np.cos(a) * .062, y, np.sin(a) * .062], -1), .0085, GOLD, 6)

    # A crescent moon balances the star.
    c, t = vec(0, -.93, 0), np.linspace(-2.25, 2.25, 25)
    m.tube("matte", np.stack([np.sin(t) * .105, c[1] - np.cos(t) * .105, 0 * t], -1), .006 + .034 * np.cos(t / 2.25 * np.pi / 2) ** .8, BONE, 10, squash=.8, up=(0, 0, 1))
    m.ring("gold", vec(0, -.875, 0), (0, 1, 0), .052, .018, GOLD, 20, 8, 1.3)
    m.ball("gem", vec(0, -.935, 0), .036, (1, 1, 1), 14, 9)
    return m


def spellbook():
    """A travelling tome strapped to the back of his belt."""
    m = Mesh()
    c, lean = vec(-.005, .945, -.236), .16
    fr = np.array([(1, 0, 0), (0, np.cos(lean), np.sin(lean)), (0, -np.sin(lean), np.cos(lean))])  # Rows: across, up, toward his back.
    at = lambda x, y, z: c + vec(x, y, z) @ fr
    W, H, D = .200, .245, .060
    cover = vec(.36, .10, .13)
    for s in (-1, 1):
        m.box("matte", at(0, 0, s * D / 2), (W, H, .010), cover * (1 if s < 0 else .8), fr, .03)
    m.box("matte", at(-W / 2 + .004, 0, 0), (.010, H, D + .006), cover * .85, fr, .03)
    # Pages in uneven gatherings.
    for i in range(7):
        z = (i - 3) * .0076
        m.box("matte", at(.004, 0, z), (W - .020 - .003 * (i % 2), H - .020 - .004 * ((i + 1) % 2), .0070), vec(.87, .80, .63) * (.92 + .08 * (i % 2)), fr, .02)
    back = -fr[2]
    face = -D / 2 - .006
    for y in (-.085, 0, .085):
        m.tube("matte", [at(-W / 2 - .002, y, z) for z in np.linspace(-D / 2, D / 2, 5)], .0065, cover * 1.15, 6)
    for x, y in ((-1, -1), (-1, 1), (1, -1), (1, 1)):
        q = [at(x * W / 2, y * H / 2, face), at(x * (W / 2 - .045), y * H / 2, face), at(x * W / 2, y * (H / 2 - .045), face)]
        m.add("gold", [*q, *[p + back * .004 for p in q]], [(3, 4, 5) if x * y > 0 else (3, 5, 4), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)], GOLD)
        m.ball("gold", at(x * (W / 2 - .014), y * (H / 2 - .014), face - .004), .0055, GOLD * 1.05, 8, 5)
    m.star("gold", at(0, 0, face), fr[1], back, .062, .012, GOLD, 8, .40, 0, (1, .62) * 4)
    m.ring("gold", at(0, 0, face), back, .070, .0038, GOLD, 32, 6)
    m.ball("gem", at(0, 0, face - .010), .0135, (1, 1, 1), 14, 9)
    # Clasp on the open side, straps up over the belt.
    m.box("gold", at(W / 2 - .004, 0, 0), (.012, .030, D + .018), GOLD, fr, .1)
    for x in (-.058, .058):
        strap = [at(x, -H / 2 - .004, D / 2), at(x, -H / 2 - .006, -D / 2 - .004), at(x, 0, face - .003), at(x, H / 2 + .004, -D / 2 - .002), at(x, H / 2 + .020, .010), vec(c[0] + x, 1.085, -.165)]
        rows = [[p + (d, 0, 0) for d in (-.011, .011)] for p in strap]
        m.grid("matte", rows, vec(.24, .14, .08))
        m.grid("matte", [[p + (0, 0, .002) for p in r] for r in rows], vec(.20, .11, .07), flip=True)
        m.box("gold", at(x, H / 2 - .030, face - .005), (.030, .022, .005), GOLD, fr, .1)
    return m
