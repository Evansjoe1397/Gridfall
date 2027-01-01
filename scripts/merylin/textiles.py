"""Merylin's textiles: star-embroidered velvet, a night-sky lining, ribbon, leather, steel and copper hair."""
import numpy as np

from cloth import noise

PLUM, INDIGO = np.array((.255, .070, .365)), np.array((.085, .060, .260))
GOLD, PALE, ROSE = np.array((.93, .68, .29)), np.array((.93, .86, .70)), np.array((.74, .36, .52))


class Canvas:
    """Paints twisted-thread shapes over cloth; wraps horizontally (and vertically when tiling)."""

    def __init__(self, colour, height, tile=False):
        self.c, self.h, self.tile = colour, height, tile
        self.H, self.W = height.shape

    def stamp(self, cx, cy, reach, distance, thread, sheen=1.0):
        """`distance(dx, dy)` is a signed field in pixels, negative inside."""
        reach = int(reach) + 3
        x, y = np.arange(int(cx) - reach, int(cx) + reach + 1), np.arange(int(cy) - reach, int(cy) + reach + 1)
        if not self.tile:
            y = y[(y >= 0) & (y < self.H)]
        if not len(y):
            return
        dx, dy = np.meshgrid(x - cx, y - cy)
        d = distance(dx, dy)
        m = np.clip(.6 - d / 1.3, 0, 1)
        twist = .5 + .5 * np.sin((dx * .8 + dy) * 1.15)
        dome = np.clip(-d / 5, 0, 1)
        g = np.ix_(y % self.H, x % self.W)
        shade = ((.62 + .24 * twist + .22 * dome) * sheen)[..., None]
        self.c[g] = self.c[g] * (1 - m[..., None]) + np.array(thread) * shade * m[..., None]
        self.h[g] = np.maximum(self.h[g], m * (.55 + .25 * twist + .35 * dome))

    def star(self, cx, cy, R, thread=GOLD, points=8, spin=0.0, minor=.62, waist=.30):
        def d(x, y):
            r, a = np.hypot(x, y), np.arctan2(y, x) + spin
            k = a / (2 * np.pi) * points
            f = np.abs((k + .5) % 1 - .5) * 2  # Zero on a ray, one between rays.
            ray = np.where(np.round(k).astype(int) % 2 == 0, 1.0, minor)
            edge = R * (waist * f + ray * (1 - f) ** 1.9 * (1 - waist) + waist * (1 - f) * .2)
            return (r - edge) * .62
        self.stamp(cx, cy, R, d, thread)

    def ring(self, cx, cy, R, w, thread=GOLD):
        self.stamp(cx, cy, R + w, lambda x, y: np.abs(np.hypot(x, y) - R) - w, thread)

    def dot(self, cx, cy, R, thread=GOLD):
        self.stamp(cx, cy, R, lambda x, y: np.hypot(x, y) - R, thread)

    def moon(self, cx, cy, R, phase, thread=PALE):
        """Phase -1..1: crescent, half, full, half, crescent."""
        if abs(phase) < .05:
            return self.dot(cx, cy, R, thread)
        s = np.sign(phase) * R * (2.1 - 1.75 * abs(phase))
        self.stamp(cx, cy, R, lambda x, y: np.maximum(np.hypot(x, y) - R, R * 1.02 - np.hypot(x + s, y)), thread)

    def line(self, x0, y0, x1, y1, w, thread=GOLD):
        ax, ay = x1 - x0, y1 - y0
        L = ax * ax + ay * ay
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2

        def d(x, y):
            px, py = x + cx - x0, y + cy - y0
            t = np.clip((px * ax + py * ay) / L, 0, 1)
            return np.hypot(px - t * ax, py - t * ay) - w
        self.stamp(cx, cy, np.sqrt(L) / 2 + w, d, thread)

    def band(self, y, w, thread=GOLD):
        rows = np.arange(max(0, int(y - w)), min(self.H, int(y + w) + 1))
        x = np.arange(self.W)
        twist = .5 + .5 * np.sin((x[None] + rows[:, None]) * .75)
        self.c[rows] = np.array(thread) * (.64 + .30 * twist)[..., None]
        self.h[rows] = .55 + .35 * twist


def velvet_base(h, w, colour, seed=9):
    """Crushed velvet: broad sheen patches over a short nap."""
    nap = noise(h, w, 300, seed) * .35 + noise(h, w, 60, seed + 1) * .25 + noise(h, w, 14, seed + 2) * .40
    crush = np.clip((noise(h, w, 24, seed + 3) - .50) * 2.6, 0, 1) * (.4 + .6 * noise(h, w, 170, seed + 4))
    c = colour * (.68 + .56 * nap)[..., None] + crush[..., None] * np.array((.105, .045, .140))
    return np.clip(c, 0, 1), nap * .16


# Big Dipper, Cassiopeia, Cygnus, Orion and Leo as (points, links).
CONSTELLATIONS = (
    (((.95, -.35), (.62, -.02), (.28, .10), (-.05, .06), (-.18, -.36), (-.80, -.30), (-.90, .20)), ((0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 6), (6, 3))),
    (((-.95, .30), (-.50, -.30), (.02, .12), (.48, -.34), (.95, .34)), ((0, 1), (1, 2), (2, 3), (3, 4))),
    (((0, .95), (0, .35), (0, -.20), (0, -.90), (-.75, .10), (.75, .52)), ((0, 1), (1, 2), (2, 3), (1, 4), (1, 5))),
    (((-.45, .85), (.45, .75), (-.18, .02), (0, .06), (.18, .10), (-.42, -.80), (.48, -.85)), ((0, 2), (1, 4), (2, 3), (3, 4), (2, 5), (4, 6), (0, 1), (5, 6))),
    (((.60, -.20), (.55, .25), (.72, .58), (.45, .85), (.18, .70), (-.80, .10), (-.62, -.35)), ((0, 1), (1, 2), (2, 3), (3, 4), (1, 5), (5, 6), (6, 0))),
)


def coat():
    """The coat skirt. u runs from one front edge to the other; v rises from the hem to the waist."""
    h, w = 1024, 2048
    v = (np.arange(h) / (h - 1))[:, None, None]
    fade = np.clip(v / .62, 0, 1)
    fade = fade * fade * (3 - 2 * fade)
    colour, height = velvet_base(h, w, 1.0 * (INDIGO * (1 - fade) + PLUM * fade))
    k = Canvas(colour, height)
    # Hem: the phases of the moon between gold rails, with a scalloped arcade above.
    for y, t, thread in ((9, 5, GOLD), (22, 2, ROSE), (128, 2, ROSE), (140, 4, GOLD)):
        k.band(y, t, thread)
    phases = (-1, -.75, -.5, -.25, 0, .25, .5, .75, 1)
    step = w / 36
    for i in range(36):
        x = (i + .5) * step
        if i % 2:
            k.star(x, 75, 33, GOLD, 8, np.pi / 2)
            for s in (-1, 1):
                k.dot(x, 75 + s * 41, 3.4, ROSE)
        else:
            k.moon(x, 75, 23, phases[(i // 2) % 9])
            k.ring(x, 75, 32, 1.5, ROSE)
    arches = 18
    for i in range(arches):
        x = (i + .5) * w / arches
        k.stamp(x, 141, 60, lambda a, b: np.maximum(np.abs(np.hypot(a, b * .95) - 54) - 2.2, -b), GOLD)
        k.stamp(x, 141, 60, lambda a, b: np.maximum(np.abs(np.hypot(a, b * .95) - 45) - 1.1, -b), ROSE)
        k.star(x, 164, 17, GOLD, 8, np.pi / 2)
        k.dot(x + w / arches / 2, 170, 4, PALE)
        k.star(x, 213, 13, GOLD, 4, 0)
    # Constellations drift upward and thin out toward the waist.
    r = np.random.default_rng(21)
    placed = []

    def free(x, y, d):
        return all((x - a) ** 2 + (y - b) ** 2 > (d + e) ** 2 for a, b, e in placed)

    for i, (x, y) in enumerate(((300, 420), (610, 640), (900, 390), (1190, 650), (1480, 410), (1750, 640), (300, 800), (1100, 860), (1500, 850))):
        x, y = x + r.uniform(-25, 25), y + r.uniform(-25, 25)
        placed.append((x, y, 112))
        points, links = CONSTELLATIONS[i % len(CONSTELLATIONS)]
        a = r.uniform(-.35, .35)
        pts = [(x + 98 * (p * np.cos(a) - q * np.sin(a)), y + 98 * (p * np.sin(a) + q * np.cos(a))) for p, q in points]
        for p, q in links:
            k.line(*pts[p], *pts[q], 1.35, PALE)
        for j, p in enumerate(pts):
            k.star(*p, 22 if j == 0 else 14, GOLD, 8, r.uniform(0, 1))
    for R, count in ((40, 9), (27, 24), (17, 60), (8, 130)):
        for _ in range(count):
            for _ in range(30):
                x, y = r.uniform(130, w - 130), 255 + 730 * r.random() ** 1.15
                if free(x, y, R * 1.35):
                    placed.append((x, y, R * 1.1))
                    k.star(x, y, R, GOLD if r.random() < .8 else PALE, 8, r.uniform(0, 1))
                    break
    # Front edges.
    for s in (0, 1):
        at = lambda d: d if s == 0 else w - 1 - d
        x = np.arange(w)
        y = np.arange(h)
        for d, half, thread in ((6, 4, GOLD), (17, 1.6, ROSE), (78, 1.6, ROSE), (88, 3, GOLD)):
            cols = np.nonzero(np.abs(x - at(d)) <= half)[0]
            twist = .5 + .5 * np.sin((y[:, None] + cols[None]) * .75)
            colour[:, cols] = np.array(thread) * (.64 + .30 * twist)[..., None]
            height[:, cols] = .55 + .35 * twist
        for i, yy in enumerate(range(188, h, 62)):
            if i % 2:
                k.star(at(47), yy, 25, GOLD, 8, np.pi / 2)
            else:
                k.star(at(47), yy, 15, PALE, 4)
                k.dot(at(47), yy - 24, 3, ROSE)
                k.dot(at(47), yy + 24, 3, ROSE)
    return np.clip(colour, 0, 1), height


def starcloth(n=1024):
    """Tiling plum velvet scattered with gold stars, for the hat, bodice, mantle and sleeve."""
    colour, height = velvet_base(n, n, PLUM, 31)
    k = Canvas(colour, height, True)
    r = np.random.default_rng(8)
    placed = []
    for R, count in ((74, 6), (46, 13), (27, 30), (11, 70)):
        for _ in range(count):
            for _ in range(80):
                x, y = r.uniform(0, n, 2)
                gap = lambda a, b: min(abs(a - b), n - abs(a - b))
                if all(np.hypot(gap(x, a), gap(y, b)) > (R + e) * 1.22 for a, b, e in placed):
                    placed.append((x, y, R))
                    k.star(x, y, R, GOLD, 8, r.uniform(0, 1))
                    break
    return np.clip(colour, 0, 1), height


def sky(n=1024):
    """The lining: a night sky she carries on the inside of her coat."""
    y, x = np.mgrid[0:n, 0:n] / n
    cloud = noise(n, n, 5, 61) * .5 + noise(n, n, 11, 62) * .3 + noise(n, n, 27, 63) * .2
    veil = noise(n, n, 4, 64) * .5 + noise(n, n, 9, 65) * .3 + noise(n, n, 40, 66) * .2
    c = np.array((.030, .035, .125)) * (.8 + .5 * cloud)[..., None]
    river = np.exp(-((np.sin(2 * np.pi * (x + y * 1.0 + .10 * np.sin(2 * np.pi * y))) + (cloud - .5) * 2.2) / .55) ** 2)
    c = c + (river * np.clip((veil - .30) * 2.0, 0, 1))[..., None] * np.array((.32, .16, .56))
    c = c + (river * np.clip((cloud - .46) * 3.0, 0, 1))[..., None] * np.array((.08, .30, .48))
    c = c + (river ** 3 * np.clip((veil - .52) * 4, 0, 1))[..., None] * np.array((.50, .28, .40))
    r = np.random.default_rng(3)
    glow = np.zeros((n, n))
    for size, count in ((.55, 900), (.95, 260), (1.6, 60)):
        for _ in range(count):
            a, b = r.integers(0, n, 2)
            p = r.uniform(.45, 1)
            reach = 9
            i, j = (np.arange(-reach, reach + 1) + a) % n, (np.arange(-reach, reach + 1) + b) % n
            dx, dy = np.meshgrid(np.arange(-reach, reach + 1), np.arange(-reach, reach + 1))
            d = np.hypot(dx, dy)
            flare = np.exp(-(d / size) ** 2) + (.35 * np.exp(-np.minimum(np.abs(dx), np.abs(dy)) * 2.2 - d / 2.6) if size > 1 else 0)
            glow[np.ix_(j, i)] = np.maximum(glow[np.ix_(j, i)], p * flare)
    c = c + glow[..., None] * np.array((1.0, .93, .80))
    return np.clip(c, 0, 1), noise(n, n, 200, 4) * .08


def ribbon(h=256, w=1024):
    """Embroidered ribbon: u repeats along the border, v runs across it."""
    colour, height = velvet_base(h, w, INDIGO * 1.0, 71)
    k = Canvas(colour, height)
    for y, t, thread in ((9, 8, GOLD), (32, 3, ROSE), (h - 33, 3, ROSE), (h - 10, 8, GOLD)):
        k.band(y, t, thread)
    for i in range(8):
        x = (i + .5) * w / 8
        if i % 2:
            k.moon(x, h / 2, 30, 1 if i % 4 == 1 else -1, PALE)
        else:
            k.star(x, h / 2, 74, GOLD, 8, np.pi / 2)
        for s in (-1, 1):
            k.dot(x + w / 16, h / 2 + s * 44, 8, GOLD)
        k.dot(x + w / 16, h / 2, 5, ROSE)
    return np.clip(colour, 0, 1), height


def leather(n=512):
    g = noise(n, n, 150, 31) * .4 + noise(n, n, 60, 32) * .25 + noise(n, n, 8, 33) * .35
    scuff = np.clip(noise(n, n, 24, 34) - .58, 0, 1) * 2
    c = np.array((.255, .135, .105)) * (.74 + .48 * g)[..., None] + scuff[..., None] * np.array((.12, .075, .050))
    return np.clip(c, 0, 1), g * .5


def steel(n=512):
    g = noise(n, n, 6, 41) * .5 + noise(n, n, 26, 42) * .3 + noise(n, n, 160, 43) * .2
    r = np.random.default_rng(4)
    scratch = np.zeros((n, n))
    for _ in range(80):
        x, y, a, l = r.integers(n), r.integers(n), r.uniform(0, np.pi), r.integers(20, 90)
        t = np.arange(l)
        scratch[(y + t * np.sin(a)).astype(int) % n, (x + t * np.cos(a)).astype(int) % n] = r.uniform(.3, 1)
    c = np.array((.72, .74, .80)) * (.66 + .52 * g)[..., None] + scratch[..., None] * .10
    return np.clip(c, 0, 1), g * .35 - scratch * .15


def hair(n=512):
    """Copper strands along v, from auburn shadows to strawberry highlights."""
    y, x = np.mgrid[0:n, 0:n]
    wander = 5 * np.sin(y / n * 2 * np.pi) + 3 * np.sin(y / n * 4 * np.pi + 1)
    row = np.zeros(n)
    for cells, gain in ((18, .34), (60, .36), (170, .30)):
        row += gain * noise(8, n, cells, cells)[0]
    strands = row[((x + wander).astype(int)) % n]
    sheen = .5 + .5 * np.sin(y / n * 2 * np.pi * 2 + 6 * noise(n, n, 9, 4))
    value = np.clip((strands - .24) * 1.75, 0, 1)
    c = np.array((.330, .070, .022)) + value[..., None] * np.array((.500, .190, .045)) + (value ** 3 * sheen)[..., None] * np.array((.17, .27, .13))
    return np.clip(c, 0, 1), strands * .9


def silver(strands):
    """The same strands gone grey: cool shadows under a soft white."""
    value = np.clip((strands / .9 - .24) * 1.75, 0, 1)
    return np.array((.56, .56, .58)) + value[..., None] * np.array((.40, .39, .36))
