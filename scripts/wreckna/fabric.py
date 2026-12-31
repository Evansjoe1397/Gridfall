"""Wreckna's painted surfaces: grave velvet, ritual brocade, bone, metal and pages.

Row zero of every image is the lower edge (the hem, or the foot of a page).
"""
import numpy as np
from cloth import noise, normal_map  # noqa: F401  (shared with Kazka)

AUBERGINE, VIOLET = np.array((.205, .105, .300)), np.array((.43, .30, .62))
GILT, TARNISH = np.array((.93, .70, .33)), np.array((.55, .43, .30))
BROCADE, MULBERRY = np.array((.85, .555, .165)), np.array((.34, .13, .24))
# Angular grave script on a 2 x 4 grid.
RUNES = [
    [[(0, 0), (0, 4), (2, 3), (0, 2)]], [[(0, 0), (1, 4), (2, 0)], [(.5, 2), (2, 3)]], [[(0, 4), (2, 2), (0, 0)], [(2, 4), (2, 0)]],
    [[(1, 0), (1, 4)], [(0, 3), (1, 2), (2, 3)], [(0, 1), (1, 0), (2, 1)]], [[(0, 0), (0, 4), (2, 2), (2, 0)]], [[(0, 0), (2, 4)], [(0, 4), (2, 0)], [(0, 2), (2, 2)]],
    [[(0, 4), (0, 1), (1, 0), (2, 1), (2, 4)], [(1, 4), (1, 2)]], [[(1, 0), (1, 4), (2, 3)], [(1, 2), (0, 1)]], [[(0, 0), (1, 2), (0, 4)], [(2, 0), (1, 2), (2, 4)]],
]


class Ink:
    """Anti-aliased line art that wraps horizontally."""

    def __init__(self, h, w):
        self.h, self.w = h, w
        self.layers = {}

    def _splat(self, box, distance, thread):
        layer = self.layers.setdefault(thread, np.zeros((self.h, self.w), np.float32))
        x0, x1, y0, y1 = box
        y0, y1 = max(0, int(y0)), min(self.h, int(y1) + 1)
        if y0 >= y1:
            return
        xs = np.arange(int(x0), int(x1) + 1)
        yy, xx = np.meshgrid(np.arange(y0, y1), xs, indexing="ij")
        a = np.clip(.5 - distance(xx, yy), 0, 1)
        np.maximum.at(layer, (yy, xx % self.w), a)

    def line(self, points, width, thread="gilt"):
        for (ax, ay), (bx, by) in zip(points, points[1:]):
            r = width / 2 + 2
            dx, dy = bx - ax, by - ay
            size = dx * dx + dy * dy or 1

            def d(x, y):
                t = np.clip(((x - ax) * dx + (y - ay) * dy) / size, 0, 1)
                return np.hypot(x - ax - t * dx, y - ay - t * dy) - width / 2
            self._splat((min(ax, bx) - r, max(ax, bx) + r, min(ay, by) - r, max(ay, by) + r), d, thread)

    def ring(self, x, y, r, width, thread="gilt"):
        s = r + width + 2
        self._splat((x - s, x + s, y - s, y + s), lambda u, v: np.abs(np.hypot(u - x, v - y) - r) - width / 2, thread)

    def dot(self, x, y, rx, ry=None, thread="gilt"):
        ry = ry or rx
        self._splat((x - rx - 2, x + rx + 2, y - ry - 2, y + ry + 2), lambda u, v: (np.hypot((u - x) / rx, (v - y) / ry) - 1) * min(rx, ry), thread)

    def diamond(self, x, y, rx, ry, thread="gilt", hollow=0):
        def d(u, v):
            e = (np.abs(u - x) / rx + np.abs(v - y) / ry - 1) * min(rx, ry) * .8
            return np.abs(e) - hollow / 2 if hollow else e
        self._splat((x - rx - 3, x + rx + 3, y - ry - 3, y + ry + 3), d, thread)

    def rune(self, i, x, y, size, width, thread="gilt"):
        for stroke in RUNES[i % len(RUNES)]:
            self.line([(x + (a - 1) * size / 4, y + (b - 2) * size / 4) for a, b in stroke], width, thread)

    def crescent(self, x, y, r, thread="gilt"):
        self._splat((x - r - 2, x + r + 2, y - r - 2, y + r + 2),
                    lambda u, v: np.maximum(np.hypot(u - x, v - y) - r, r * .86 - np.hypot(u - x, v - y - r * .42)), thread)

    def skull(self, x, y, s, thread="gilt"):
        def d(u, v):
            u, v = (u - x) / s, (v - y) / s
            head = np.minimum(np.hypot(u, (v - .18) * 1.08) - .72, np.maximum(np.abs(u) - .42, np.abs(v + .62) - .36))
            holes = np.minimum(np.hypot((np.abs(u) - .30) / 1.05, v - .08) - .21, np.maximum(np.abs(u) * 1.5 + v + .22, -v - .48))
            teeth = np.maximum(np.abs(np.abs(u) - .15) - .045, v + .62)
            return np.maximum(head, -np.minimum(holes, teeth)) * s
        self._splat((x - s, x + s, y - s * 1.2, y + s * 1.2), d, thread)

    def paint(self, base, threads):
        """Layer threads over a cloth; returns colour and thread height."""
        colour, height = base.copy(), np.zeros((self.h, self.w))
        y, x = np.mgrid[0:self.h, 0:self.w]
        twill = .80 + .20 * np.sin((x + y) * 1.55)
        for name, tint in threads.items():
            if name not in self.layers:
                continue
            m = self.layers[name][..., None]
            colour = colour * (1 - m) + np.asarray(tint) * twill[..., None] * m
            height = np.maximum(height, self.layers[name] * (.55 + .45 * twill))
        return np.clip(colour, 0, 1), height


def grime(h, w, seed):
    return noise(h, w, 7, seed) * .5 + noise(h, w, 26, seed + 1) * .3 + noise(h, w, 90, seed + 2) * .2


def velvet():
    """Moth-eaten aubergine velvet with a tarnished hem border. u wraps once around the robe."""
    h, w = 1024, 2048
    nap = noise(h, w, 420, 3) * .55 + noise(h, w, 40, 4) * .45
    worn = grime(h, w, 21)
    base = AUBERGINE * (.62 + .52 * nap + .34 * worn)[..., None]
    ink = Ink(h, w)
    n = 16
    for y, t, k in ((196, 5, "gilt"), (208, 2.4, "gilt"), (330, 2.4, "gilt"), (342, 5, "gilt")):
        ink.line([(0, y), (w, y)], t, k)
    for i in range(n):
        x = (i + .5) * w / n
        if i % 2:
            ink.ring(x, 269, 42, 4.5)
            ink.ring(x, 269, 33, 2)
            ink.rune(i // 2, x, 269, 42, 5)
        else:
            ink.diamond(x, 269, 34, 50, hollow=4)
            ink.crescent(x, 266, 19)
            for s in (-1, 1):
                ink.dot(x + s * 45, 269, 4)
        # Thorned stems climb from the border and taper into the folds.
        top = 640 + 90 * (i % 2)
        ink.line([(x, 342), (x + 5, 440), (x - 4, 540), (x, top)], 4, "silver")
        for k in range(6 + i % 2 * 2):
            yy, s, r = 372 + k * 38, 1 if k % 2 else -1, 30 - k * 2.2
            ink.line([(x, yy), (x + s * r * .6, yy + r * .35), (x + s * r, yy + r * 1.25)], 3.4, "silver")
            ink.dot(x + s * r, yy + r * 1.3, 3.6, thread="gilt")
        ink.diamond(x, top + 13, 6, 16)
    for i in range(n):
        for j, y in enumerate((800, 880, 960)):
            ink.diamond((i + (j % 2) * .5) * w / n, y, 5, 9, "silver")
    colour, height = ink.paint(base, {"silver": VIOLET, "gilt": TARNISH * 1.35})
    # Threads are rubbed away in patches and the hem is stained with grave soil.
    v = np.linspace(0, 1, h)[:, None]
    bald = np.clip((worn - .50) * 3.2, 0, .85)[..., None]
    colour = colour * (1 - bald) + base * bald
    soil = np.clip((.24 - v) / .24, 0, 1) ** 1.2 * (.35 + .8 * worn)
    colour = colour * (1 - soil[..., None] * .8) + np.array((.115, .095, .095)) * soil[..., None] * .8
    return np.clip(colour, 0, 1), nap * .16 + height * .65 * (1 - bald[..., 0])


def brocade():
    """Ritual cloth of gold: skull-and-sun damask above a deep sigil border."""
    h, w = 1024, 2048
    nap = noise(h, w, 500, 13) * .5 + noise(h, w, 30, 14) * .5
    base = BROCADE * (.80 + .32 * nap)[..., None]
    ink = Ink(h, w)
    for y, t in ((18, 9), (36, 3), (238, 3), (254, 8)):
        ink.line([(0, y), (w, y)], t, "dark")
    n = 10
    for i in range(n):
        x = (i + .5) * w / n
        ink.ring(x, 138, 78, 6, "dark"); ink.ring(x, 138, 64, 2.5, "dark")
        ink.skull(x, 140, 42, "dark")
        for k in range(12):
            a = 2 * np.pi * k / 12
            ink.line([(x + 80 * np.cos(a), 138 + 80 * np.sin(a)), (x + 94 * np.cos(a), 138 + 94 * np.sin(a))], 5, "dark")
        for j, y in enumerate((80, 138, 196)):
            ink.rune(i * 3 + j, x + w / n / 2, y, 38, 4.5, "light")
    # Ogival lattice in raised thread.
    m, step = 20, 128
    for i in range(m):
        for j in range(7):
            x, y = (i + .5 * (j % 2)) * w / m, 300 + j * step * .82
            if y > h + 20:
                continue
            pts = [(x + s * w / m / 2 * np.sin(np.pi * t) ** 1.3, y - step * .82 + 2 * step * .82 * t) for s in (1,) for t in np.linspace(0, 1, 13)]
            ink.line(pts, 3.2, "light")
            ink.line([(2 * x - a, b) for a, b in pts], 3.2, "light")
            if (i + j) % 2:
                ink.diamond(x, y, 17, 34, "dark", 4); ink.diamond(x, y, 6, 13, "light")
            else:
                ink.ring(x, y, 14, 4, "dark"); ink.dot(x, y, 5, thread="dark")
                for k in range(8):
                    a = 2 * np.pi * (k + .5) / 8
                    ink.line([(x + 18 * np.cos(a), y + 18 * np.sin(a)), (x + 27 * np.cos(a), y + 27 * np.sin(a))], 3.4, "dark")
    colour, height = ink.paint(base, {"light": np.array((1, .83, .47)), "dark": np.array((.40, .20, .10))})
    worn = np.clip(grime(h, w, 51) * 1.3 - .35, 0, 1)[..., None]
    return np.clip(colour * (1.06 - .30 * worn), 0, 1), nap * .10 + height * .8


def tabard():
    """Mulberry silk with a column of garnet lozenges."""
    h, w = 1024, 256
    nap = noise(h, w, 60, 23) * .5 + noise(h, w, 8, 24) * .5
    base = MULBERRY * (.72 + .55 * nap)[..., None]
    ink = Ink(h, w)
    for x in (16, 240):
        ink.line([(x, 0), (x, h)], 9)
    for x in (32, 224):
        ink.line([(x, 0), (x, h)], 2.5)
    for j in range(6):
        y = 110 + j * 158
        ink.diamond(128, y, 50, 64, hollow=6); ink.diamond(128, y, 30, 40, "garnet")
        ink.diamond(128, y, 38, 50, hollow=2.5)
        ink.rune(j * 2 + 1, 128, y + 79, 34, 4.5)
        for s in (-1, 1):
            ink.line([(128 + s * 52, y), (128 + s * 78, y + 26), (128 + s * 78, y + 60)], 3)
            ink.line([(128 + s * 52, y), (128 + s * 78, y - 26), (128 + s * 78, y - 60)], 3)
    colour, height = ink.paint(base, {"gilt": TARNISH * 1.5, "garnet": (.60, .07, .16)})
    worn = np.clip(grime(h, w, 61) * 1.5 - .45, 0, 1)[..., None]
    return np.clip(colour * (1.05 - .5 * worn), 0, 1), nap * .10 + height * .7


def bone():
    """Old ivory: long grain, pores, brown staining and hairline cracks."""
    n = 1024
    y, x = np.mgrid[0:n, 0:n]
    grain = noise(n, n, 200, 31)[:, :] * .3 + np.repeat(noise(8, n, 150, 32)[:1], n, 0) * .25 + noise(n, n, 40, 33) * .45
    stain = noise(n, n, 6, 34) * .6 + noise(n, n, 15, 35) * .4
    pores = np.clip(noise(n, n, 330, 36) - .80, 0, 1) * 5
    c = np.array((.875, .800, .655)) * (.84 + .20 * grain)[..., None]
    m = np.clip((stain - .46) * 2.4, 0, 1)[..., None]
    c = c * (1 - .42 * m) + np.array((.47, .345, .235)) * .42 * m
    # Contour lines of smooth noise read as a craquelure.
    f = noise(n, n, 11, 37) + .30 * noise(n, n, 40, 38)
    gate = np.clip((noise(n, n, 5, 39) - .50) * 5, 0, 1)
    crack = np.clip(1 - np.abs(f - .64) / .0075, 0, 1) * gate
    c = c * (1 - .70 * crack - .30 * np.clip(pores, 0, 1))[..., None]
    return np.clip(c, 0, 1), grain * .35 - crack * .9 - pores * .25


def metal():
    """Neutral hammered plate with scratches; every alloy tints it per vertex."""
    n = 512
    beat = noise(n, n, 26, 41) * .6 + noise(n, n, 70, 42) * .4
    y, x = np.mgrid[0:n, 0:n]
    scratch = np.zeros((n, n))
    r = np.random.default_rng(5)
    for _ in range(90):
        px, py, a, l = r.integers(0, n), r.integers(0, n), r.normal() * .5 + .6, r.integers(20, 90)
        t = np.linspace(0, l, l * 2)
        scratch[(py + t * np.sin(a)).astype(int) % n, (px + t * np.cos(a)).astype(int) % n] = r.uniform(.3, 1)
    patina = np.clip((grime(n, n, 43) - .47) * 3, 0, 1)
    v = .80 + .20 * beat + .16 * scratch
    c = np.stack([v] * 3, -1) * (1 - .45 * patina[..., None] * np.array((.75, .92, 1.0)))
    return np.clip(c, 0, 1), beat * 1.2 - scratch * .35


def pages():
    """Two parchment pages: a diagram on the left half and script on the right."""
    h, w = 512, 1024
    spot = noise(h, w, 9, 71) * .6 + noise(h, w, 60, 72) * .4
    y, x = np.mgrid[0:h, 0:w]
    u = np.abs((x / w * 2) % 1 - .5) * 2
    edge = np.clip(np.maximum(u, np.abs(y / h * 2 - 1)) - .82, 0, 1) * 4
    base = np.array((.84, .745, .55)) * (.82 + .26 * spot - .30 * np.clip(edge, 0, 1))[..., None]
    ink = Ink(h, w)
    for r, t in ((172, 5), (156, 2), (92, 3)):
        ink.ring(256, 256, r, t, "ink")
    for k in range(3):
        a = np.pi / 2 + k * 2 * np.pi / 3
        b = a + 2 * np.pi / 3
        for s in (1, -1):
            ink.line([(256 + 156 * np.cos(a), 256 + s * 156 * np.sin(a)), (256 + 156 * np.cos(b), 256 + s * 156 * np.sin(b))], 3.5, "ink")
    ink.skull(256, 258, 58, "blood")
    for k in range(9):
        a = 2 * np.pi * k / 9
        ink.rune(k, 256 + 205 * np.cos(a), 256 + 205 * np.sin(a), 30, 3.5, "ink")
    ink.rune(3, 590, 432, 80, 8, "blood")
    for j in range(8):
        for i in range(8 if j > 1 else 6):
            ink.rune(i * 5 + j * 7, (590 if j > 1 else 680) + i * 48, 440 - j * 53, 30, 4, "ink")
    colour, height = ink.paint(base, {"ink": (.13, .085, .10), "blood": (.45, .05, .06)})
    return colour, spot * .2


def runes_glow():
    """Emission for the open pages: the ink itself burns when he casts."""
    c, _ = pages()
    return c
