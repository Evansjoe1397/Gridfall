"""Logan's textiles and metals: star-woven purple wool, copper borders, leather, engraved silver and skin."""
import numpy as np

from cloth import noise
from textiles import Canvas

PURPLE, NIGHT = np.array((.262, .110, .318)), np.array((.170, .068, .220))
GOLD, COPPER, LATTICE = np.array((.84, .55, .22)), np.array((.66, .38, .20)), np.array((.40, .205, .300))


def wool(h, w, colour=PURPLE, seed=9):
    """Fine twill with slow changes of tone, as in heavy hand-dyed cloth."""
    y, x = np.mgrid[0:h, 0:w]
    twill = .5 + .5 * np.sin((x + y) * np.pi / 2.5)
    slub = noise(h, w, 220, seed) * .5 + noise(h, w, 60, seed + 1) * .5
    worn = noise(h, w, 9, seed + 2)
    c = colour * (.78 + .15 * twill + .22 * slub + .20 * (worn - .5))[..., None]
    return np.clip(c, 0, 1), .10 * twill + .14 * slub


def lattice(c, h, step, keep=None):
    """A thin copper net of diamonds with a knot at every crossing."""
    H, W = h.shape
    nx, ny = round(W / step), round(H / (step * 1.25))
    y, x = np.mgrid[0:H, 0:W]
    a, b = x / W * nx + y / H * ny, x / W * nx - y / H * ny
    da, db = np.abs(a - np.round(a)) * step * .78, np.abs(b - np.round(b)) * step * .78
    line = np.clip(1.5 - np.minimum(da, db), 0, 1) * (.45 + .55 * (np.sin((x + y) * .9) > -.3))
    knot = np.clip(3.4 - np.hypot(da, db), 0, 1)
    m = np.clip(.42 * line + .8 * knot, 0, 1) * (1 if keep is None else keep)
    c[:] = c * (1 - m[..., None]) + (LATTICE + .18 * knot[..., None]) * m[..., None]
    h += .16 * m


def scatter(k, r, sizes, low, high, margin=0, placed=None):
    """Eight-pointed stars of several sizes, none touching."""
    placed = [] if placed is None else placed
    wrap = lambda a, b: np.minimum(abs(a - b), k.W - abs(a - b))
    for R, count in sizes:
        for _ in range(count):
            for _ in range(60):
                x, y = r.uniform(margin, k.W - margin), r.uniform(low + R, high - R) if not k.tile else r.uniform(0, k.H)
                gap = lambda q: min(abs(y - q[1]), k.H - abs(y - q[1])) if k.tile else abs(y - q[1])
                if all(np.hypot(wrap(x, q[0]), gap(q)) > (R + q[2]) * 1.35 for q in placed):
                    placed.append((x, y, R))
                    k.star(x, y, R, GOLD if R > 16 else COPPER, 8, np.pi / 2 + r.uniform(-.12, .12), .58, .20)
                    break


def border(k, y0, y1, count, thread=GOLD):
    """Stars in a row between beaded rails."""
    span = y1 - y0
    for f, t in ((.03, .022), (.20, .014), (.80, .014), (.97, .022)):
        k.band(y0 + f * span, max(1.4, t * span), COPPER)
    for i in range(count):
        x = (i + .5) * k.W / count
        k.star(x, (y0 + y1) / 2, span * .255, thread, 8, np.pi / 2, .66, .24)
        k.star(x + k.W / count / 2, (y0 + y1) / 2, span * .085, COPPER, 4, 0, 1, .3)
    beads = count * 4
    for i in range(beads):
        for f in (.115, .885):
            k.dot((i + .5) * k.W / beads, y0 + f * span, span * .036, thread)


def robe():
    """Skirt and cape. u runs round him, v rises from the hem."""
    h, w = 1024, 2048
    c, t = wool(h, w)
    fade = np.clip((np.arange(h) - 150) / 20, 0, 1)[:, None] * np.ones(w)
    c[:150] *= .86
    lattice(c, t, 64, fade)
    k = Canvas(c, t)
    border(k, 8, 148, 26)
    scatter(k, np.random.default_rng(21), ((58, 9), (38, 20), (22, 44), (11, 90)), 175, 1010)
    return np.clip(c, 0, 1), t


def cloth(n=1024):
    """The same cloth as a tile, for hat, sleeves, bodice and shawl."""
    c, t = wool(n, n, seed=31)
    lattice(c, t, 64)
    k = Canvas(c, t, True)
    scatter(k, np.random.default_rng(8), ((62, 5), (40, 11), (24, 20), (12, 40)), 0, n)
    return np.clip(c, 0, 1), t


def ribbon(w=1024, h=512):
    """Lower half: the star border. Upper half: interlaced rings for the hat."""
    c, t = wool(h, w, NIGHT * 1.15, 71)
    k = Canvas(c, t)
    border(k, 4, h // 2 - 6, 8)
    mid, step = h * .75, w / 14
    for f, r in ((.515, 5), (.985, 5), (.565, 2.2), (.935, 2.2)):
        k.band(h * f, r, COPPER)
    for i in range(14):
        k.ring((i + .5) * step, mid, step * .72, 4.2, GOLD)
    for i in range(14):
        k.star(i * step, mid, 26, GOLD, 4, 0, 1, .34)
        k.dot((i + .5) * step, mid, 8, COPPER)
    return np.clip(c, 0, 1), t


def leather(n=512):
    g = noise(n, n, 150, 31) * .4 + noise(n, n, 60, 32) * .25 + noise(n, n, 8, 33) * .35
    scuff = np.clip(noise(n, n, 24, 34) - .58, 0, 1) * 2
    c = np.array((.560, .330, .235)) * (.72 + .50 * g)[..., None] + scuff[..., None] * np.array((.16, .11, .08))
    return np.clip(c, 0, 1), g * .5


def silver(n=512):
    """Openwork scrolls between beaded edges; black tarnish fills the ground. Wraps along u."""
    y, x = np.mgrid[0:n, 0:n] / n
    h = np.zeros((n, n))

    def wire(d, w, high):
        nonlocal h
        h = np.maximum(h, high * np.sqrt(np.clip(1 - (d / w) ** 2, 0, 1)))

    near = lambda v, m: (v * m + .5) % 1 - .5
    u = near(x, 4) / 4
    for cy, flip in ((.5, 1), (.5, -1)):  # Two waves cross into eyes, each holding scrolls.
        wire(np.abs(y - cy - flip * .22 * np.cos(x * 2 * np.pi * 4)), .024, .95)
    for dx, dy in ((0, .5), (.125, .5)):
        px = near(x - dx, 4) / 4
        r, a = np.hypot(px, y - dy), np.arctan2(y - dy, px)
        for arm in range(2):
            turn = (r - .012 - .018 * ((a + arm * np.pi) / np.pi % 2))
            wire(np.where(r < .085, np.abs(near(turn, 1 / .036) * .036), 1), .010, .75)
    for s in (-1, 1):
        px = near(x - .0625, 8) / 8
        wire(np.abs(np.hypot(px, (y - .5 - s * .30) * .9) - .038), .010, .8)
        wire(np.abs(y - .5 - s * .385), .012, .9)
        wire(np.hypot(near(x, 40) / 40, y - .5 - s * .425), .012, 1)
        wire(np.abs(y - .5 - s * .475), .024, 1)
    wear = noise(n, n, 40, 5) * .5 + noise(n, n, 160, 6) * .5
    c = np.array((.25, .245, .265)) + (np.clip(h * 1.35, 0, 1) * (.74 + .30 * wear))[..., None] * np.array((.66, .67, .70))
    return np.clip(c, 0, 1), h * .8 + wear * .05


def flesh(tone, n=512):
    """Skin for everything below his face: the same bronze, mottled, with pores and fine creases."""
    a = noise(n, n, 6, 81) * .5 + noise(n, n, 17, 82) * .3 + noise(n, n, 60, 83) * .2
    pores, lines = noise(n, n, 170, 84), noise(n, n, 110, 85)
    c = np.clip(np.array(tone) * (.90 + .20 * a)[..., None] * (1 + (a - .5)[..., None] * np.array((.02, -.10, -.14))), 0, 1)
    return np.clip(c * (.96 + .07 * pores)[..., None], 0, 1), .10 * pores + .10 * np.abs(lines - .5)
