"""Logan's nine rings. No two share a shape, a stone, a metal or a size.

His first model only had smears of paint on lumpy knuckles, so the fingers are slimmed there and real rings are put on.
"""
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from workshop import TAU, Mesh, ramp, unit, vec

GOLD, ROSE, SILVER, BRONZE, IRON, COPPER = (.93, .66, .26), (.90, .56, .42), (.80, .83, .87), (.56, .38, .19), (.20, .20, .24), (.80, .42, .24)
MATERIALS = dict(metal=dict(metal=.75, rough=.27), gem=dict(rough=.07))

# As (z, y): finger tip and a point further up; the range of x it lies in; where to measure it, and where the ring goes.
FINGERS = dict(thumb=((.2645, .832), (.2490, .868), (.380, .425), (.42, .82), .62), index=((.265, .805), (.2485, .8475), (.44, .51), (.22, .62), 1.0), middle=((.239, .797), (.2235, .8445), (.44, .51), (.22, .62), 1.0),
               ring=((.206, .797), (.1975, .8430), (.44, .51), (.22, .62), 1.0), pinky=((.175, .807), (.1765, .8390), (.44, .51), (.22, .62), 1.0))


class Finger:
    """Centre line and thickness of one finger, felt out from the inside of the body's own surface."""

    def __init__(self, body, tree, side, name):
        (tz, ty), (bz, by), (x0, x1), spots, place = FINGERS[name]
        mirror = vec(side, 1, 1)
        q = body.p * mirror
        tip, base = np.array((tz, ty)), np.array((bz, by))

        def centre(at, axis):
            """Middle and radius of the finger where the plane through `at` cuts it."""
            u = unit(np.cross(axis, (0, 0, 1)))
            v = np.cross(axis, u)
            for _ in range(8):
                hits = []
                for t in np.arange(24) / 24 * TAU:
                    way = np.cos(t) * u + np.sin(t) * v
                    hit = tree.ray_cast(Vector(at * mirror), Vector(way * mirror), .018 if name == "thumb" else .013)
                    hits.append(at + way * (hit[3] if hit[0] is not None else np.nan))
                hits = np.array(hits)
                good = ~np.isnan(hits[:, 0])
                at = at * .3 + .7 * (at + (np.nan_to_num(hits - at) * good[:, None]).sum(0) / max(good.sum(), 1) * 1.6)
            return at, float(np.median(np.linalg.norm(hits[good] - at, axis=1)))

        def start(k):
            z, y = tip + (base - tip) * k
            near = (np.hypot(q[:, 2] - z, q[:, 1] - y) < .010) & (q[:, 0] > x0) & (q[:, 0] < x1)
            return vec((q[near, 0].min() + q[near, 0].max()) / 2, y, z)

        ends = [start(k) for k in spots]
        for _ in range(3):  # Measured on the slim part, then carried on to the ring.
            axis = unit(ends[1] - ends[0])
            (a, r), (b, r2) = centre(ends[0], axis), centre(ends[1], axis)
            ends = [a, b]
        axis = unit(b - a)
        self.R = max(r, r2) * 1.02
        self.c, self.a = (a + (b - a) * (place - spots[0]) / (spots[1] - spots[0])) * mirror, unit(axis * mirror)
        out = (vec(.35, .25, 1) if name == "thumb" else vec(1, .25, .15)) * mirror  # The back of the hand.
        self.o = unit(out - self.a * (out @ self.a))
        self.s = np.cross(self.a, self.o)


def slim(body, finger):
    """Press the old painted ring's lump back to the thickness of the finger."""
    d = body.p - finger.c
    t = d @ finger.a
    flat = d - t[:, None] * finger.a
    r = np.linalg.norm(flat, axis=1)
    near = ramp(np.abs(t), .016, .006) * (r < finger.R * 1.75)
    goal = np.minimum(r, finger.R * (1 + .30 * ramp(t, .004, .016)))
    body.p = body.p + flat / np.maximum(r, 1e-6)[:, None] * ((goal - r) * near)[:, None]
    return near > .05


class Smith:
    def __init__(self, seed=4):
        self.m, self.rng = Mesh(), np.random.default_rng(seed)

    def put(self, f):
        self.f, self.R = f, f.R + .0002

    def at(self, turn, up=0.0, along=0.0):
        """A point over the finger: `turn` radians away from the top, `up` above the skin."""
        f = self.f
        return f.c + (self.R + up) * (np.cos(turn) * f.o + np.sin(turn) * f.s) + along * f.a

    def band(self, colour, thick, tall, along=0.0, wave=None, n=32):
        """A hoop with a rounded outside; `wave` changes its height round the finger."""
        rows, b = [], np.linspace(0, TAU, 7)
        th = np.arange(n) / n * TAU
        h = tall * (np.ones(n) if wave is None else wave(th))
        for q in b:
            rows.append([self.at(t, thick * (.5 + .5 * np.cos(q)), along + k / 2 * np.sin(q)) for t, k in zip(th, h)])
        self.m.grid("metal", rows, colour, closed=True)

    def stone(self, c, size, loops, colour, n, turn=0.0, lie=None, material="gem"):
        """A cut gem: `loops` are (width, height), base to top. Every facet keeps its own flat tone."""
        up, x = lie or (self.f.o, self.f.s)
        y = np.cross(up, x)
        a = np.arange(n) / n * TAU + turn
        rows = [c + size[0] * w * np.cos(a)[:, None] * x + size[1] * w * np.sin(a)[:, None] * y + h * size[2] * up for w, h in loops]
        for i in range(len(rows) - 1):
            for j in range(n):
                q = [rows[i][j], rows[i][(j + 1) % n], rows[i + 1][(j + 1) % n], rows[i + 1][j]]
                self.m.add(material, q, [(0, 1, 2, 3)], np.clip(np.array(colour) * self.rng.uniform(.55, 1.35), 0, 1))
        self.m.add(material, rows[-1], [tuple(range(n))], np.clip(np.array(colour) * 1.25, 0, 1))

    def dome(self, c, size, colour, material="gem", n=20, lie=None):
        up, x = lie or (self.f.o, self.f.s)
        y = np.cross(up, x)
        a, b = np.arange(n) / n * TAU, np.linspace(0, np.pi / 2 * .97, 6)
        rows = [[c + size[0] * np.cos(t) * np.cos(s) * x + size[1] * np.cos(t) * np.sin(s) * y + size[2] * np.sin(t) * up for s in a] for t in b]
        glow = (.70 + .55 * np.array([[np.clip(.5 - .5 * np.sin(s) * np.cos(t), 0, 1) for s in a] for t in b]))[..., None]
        self.m.grid(material, rows, np.clip(np.array(colour) * glow, 0, 1), closed=True)

    def rim(self, c, size, r, colour, n=28):
        a = np.arange(n) / n * TAU
        path = c + size[0] * np.cos(a)[:, None] * self.f.s + size[1] * np.sin(a)[:, None] * np.cross(self.f.o, self.f.s)
        self.m.tube("metal", path, r, colour, 6, closed=True)

    def claws(self, c, size, turns, height, colour, r=.0006):
        y = np.cross(self.f.o, self.f.s)
        for t in turns:
            out = size[0] * np.cos(t) * self.f.s + size[1] * np.sin(t) * y
            self.m.tube("metal", [c + out * .75 - self.f.o * .0012, c + out * 1.06 + self.f.o * height * .5, c + out * .90 + self.f.o * height], [r, r, r * .8], colour, 6)


def signet(s):
    """Thumb: a broad gold seal with a comet star on midnight enamel."""
    s.band(GOLD, .0016, .0040, wave=lambda t: 1 + .9 * ramp(np.cos(t), .1, .95))
    c = s.at(0, .0009)
    s.stone(c, (.0068, .0056, .0020), [(1, 0), (1.04, .45), (.96, 1)], GOLD, 24, material="metal")
    s.dome(c + s.f.o * .0019, (.0056, .0045, .0005), (.06, .08, .28))
    s.m.star("metal", c + s.f.o * .0024, s.f.a, s.f.o, .0040, .0008, GOLD, points=8, inner=.36)


def amethyst(s):
    """Index: a large oval cabochon in beaded silver."""
    s.band(SILVER, .0011, .0022)
    c = s.at(0, .0008)
    s.rim(c, (.0054, .0070), .0010, SILVER)
    s.dome(c, (.0052, .0068, .0046), (.52, .16, .86))
    for t in np.arange(16) / 16 * TAU:
        s.m.ball("metal", c + .0066 * np.cos(t) * s.f.s + .0082 * np.sin(t) * np.cross(s.f.o, s.f.s), .00075, SILVER, 6, 5)


def emerald(s):
    """Middle finger: a tall step-cut emerald held by four gold claws."""
    s.band(GOLD, .0010, .0018)
    c = s.at(0, .0012)
    s.stone(c, (.0044, .0062, .0040), [(.60, -.35), (1, .25), (.84, .70), (.62, 1)], (.04, .58, .28), 8, TAU / 16)
    s.claws(c, (.0044, .0062), (TAU / 8, 3 * TAU / 8, 5 * TAU / 8, 7 * TAU / 8), .0034, GOLD)


def serpent(s):
    """Ring finger: a bronze snake wound twice round, with ruby eyes."""
    turns = 60
    t, along = np.linspace(-.35, 2 * TAU + .55, turns), np.linspace(-.0034, .0036, turns)
    path = np.array([s.at(a, .0009 + .0009 * ramp(i, turns - 6, turns - 1), y) for i, (a, y) in enumerate(zip(t, along))])
    thick = .00115 * (.35 + .65 * ramp(np.arange(turns), 0, 17))
    scales = np.array(BRONZE) * (1 + .28 * np.sin(np.arange(turns) * 2.1))[:, None]
    s.m.tube("metal", path, thick, scales, 6)
    way = unit(path[-1] - path[-4])
    head = path[-1] + way * .0012
    s.m.ball("metal", head, .0018, BRONZE, 10, 8)
    s.m.ball("metal", head + way * .0014, .0012, BRONZE, 10, 8)
    for k in (-1, 1):
        s.m.ball("gem", head + s.f.o * .0010 + way * .0006 + np.cross(way, s.f.o) * k * .0012, .00055, (.95, .06, .05), 6, 5)


def runes(s):
    """Thumb: a wide band of dark iron, its runes alight with pale blue."""
    s.band(IRON, .0013, .0062)
    for side in (-1, 1):
        s.band((.34, .34, .40), .0017, .0009, side * .0029)
    for i in range(9):
        t = (i - 4) * TAU / 11
        marks = (((-1, -1), (-1, 1)), ((-1, 1), (1, 0)), ((1, -1), (1, .2))) if i % 3 == 0 else (((0, -1), (0, 1)), ((0, .2), (1, 1))) if i % 3 == 1 else (((-1, -1), (1, 1)), ((-1, 1), (1, -1)))
        for a, b in marks:
            s.m.tube("gem", [s.at(t + q[0] * .085, .0014, q[1] * .0015) for q in (a, b)], .00032, (.45, .92, 1.0), 4)


def star(s):
    """Index: an eight-pointed gold star round a moonstone."""
    s.band(GOLD, .0012, .0020, wave=lambda t: 1 + .5 * np.cos(t))
    c = s.at(0, .0016)
    s.m.star("metal", c, s.f.a, s.f.o, .0094, .0016, GOLD, points=8, inner=.50, edge=.0004, tips=[1, .70] * 4)
    s.dome(c + s.f.o * .0006, (.0032, .0032, .0028), (.80, .88, 1.0))


def ruby(s):
    """Middle finger: a round brilliant standing high in rose gold."""
    s.band(ROSE, .0012, .0026)
    c = s.at(0, .0020)
    s.stone(c, (.0052, .0052, .0044), [(.30, -.45), (1, .35), (.80, .80), (.52, 1)], (.84, .03, .09), 10)
    s.claws(c, (.0052, .0052), np.arange(6) / 6 * TAU, .0032, ROSE)


def crescent(s):
    """Ring finger: a slender silver moon holding a pearl."""
    s.band(SILVER, .0009, .0015)
    c, y = s.at(0, .0016), np.cross(s.f.o, s.f.s)
    t = np.linspace(-2.25, 2.25, 25)
    path = [c + .0052 * (np.sin(a) * s.f.s - np.cos(a) * y) for a in t]
    s.m.tube("metal", path, .0003 + .0014 * np.cos(t / 2.25 * np.pi / 2) ** .8, SILVER, 8)
    s.m.ball("gem", c + y * .0006 + s.f.o * .0004, .0023, (.95, .91, .84), 14, 10)


def trio(s):
    """Little finger: two thin copper hoops with three small sapphires between them."""
    for k in (-1, 1):
        s.band(COPPER, .0008, .0010, k * .0016)
    for k, size in ((-1, .0016), (0, .0021), (1, .0016)):
        s.stone(s.at(k * .55, .0007), (size, size, size), [(.7, -.3), (1, .3), (.6, 1)], (.06, .22, .88), 6, lie=(unit(s.at(k * .55) - s.f.c), s.f.a))


WORN = {("left", 1): dict(thumb=signet, index=amethyst, middle=emerald, ring=serpent),
        ("right", -1): dict(thumb=runes, index=star, middle=ruby, ring=crescent, pinky=trio)}


def forge(body):
    """Slims his fingers and returns one mesh of rings per hand, plus the vertices that were under the old paint."""
    hands, touched = {}, np.zeros(len(body.p), bool)
    tree = BVHTree.FromPolygons([Vector(p) for p in body.p], body.f.tolist())
    for (hand, side), rings in WORN.items():
        fingers = {name: Finger(body, tree, side, name) for name in rings}
        for finger in fingers.values():
            touched |= slim(body, finger)
        smith = Smith()
        for name, make in rings.items():
            smith.put(fingers[name])
            make(smith)
        hands[hand] = smith.m
    return hands, touched
