"""Painted textiles: counted cross-stitch, velvet, hair and their relief."""
import numpy as np

IVORY, RED, WINE = np.array((.965, .940, .895)), np.array((.70, .045, .085)), np.array((.29, .02, .06))
GOLD, GARNET = np.array((.89, .62, .25)), np.array((.33, .030, .065))
rng = np.random.default_rng(7)


def noise(h, w, cells, seed=0):
    """Tileable value noise in 0..1."""
    r = np.random.default_rng(seed)
    cy, cx = max(2, int(cells * h / w)), cells
    g = r.random((cy, cx))
    y, x = np.arange(h) * cy / h, np.arange(w) * cx / w
    y0, x0 = y.astype(int), x.astype(int)
    fy, fx = y - y0, x - x0
    fy, fx = (fy * fy * (3 - 2 * fy))[:, None], (fx * fx * (3 - 2 * fx))[None]
    a, b = g[y0 % cy][:, x0 % cx], g[y0 % cy][:, (x0 + 1) % cx]
    c, d = g[(y0 + 1) % cy][:, x0 % cx], g[(y0 + 1) % cy][:, (x0 + 1) % cx]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


class Chart:
    """An embroidery chart. Cells hold thread numbers; row zero is the lower edge."""

    def __init__(self, width, height):
        self.c = np.zeros((height, width), np.uint8)

    def put(self, motif, x, y, thread):
        h, w = motif.shape
        x0, y0 = int(x - w // 2), int(y - h // 2)
        H, W = self.c.shape
        for j in range(h):
            if 0 <= y0 + j < H:
                hit = np.nonzero(motif[j])[0]
                self.c[y0 + j, (x0 + hit) % W] = thread

    def row(self, y, thread, pattern=lambda x: True):
        x = np.arange(self.c.shape[1])
        keep = np.broadcast_to(pattern(x), x.shape)
        self.c[y, keep] = thread

    def column(self, x, thread, pattern=lambda y: True):
        y = np.arange(self.c.shape[0])
        self.c[np.broadcast_to(pattern(y), y.shape), x] = thread

    def zigzag(self, y, amp, period, thread, thick=1):
        x = np.arange(self.c.shape[1])
        t = np.abs((x % period) - period / 2) / (period / 2)
        for k in range(thick):
            self.c[(y + np.round(t * amp).astype(int) + k), x] = thread


def star(k, inner=True):
    y, x = np.mgrid[-2 * k:2 * k + 1, -2 * k:2 * k + 1]
    a, b = np.abs(x), np.abs(y)
    hi, lo = np.maximum(a, b), np.minimum(a, b)
    m = (lo <= k) & (hi - lo <= k) & (hi != lo) & (lo > 0)
    if inner:
        m &= ~((np.abs(lo - k / 2) < .6) & (np.abs(hi - lo - k / 2) < k * .22))
    return m


def rhombus(n, hooks=True):
    y, x = np.mgrid[-n:n + 1, -n:n + 1]
    d = np.abs(x) + np.abs(y)
    m = (d == n) | (d == n - 1) | ((d <= n - 4) & (d % 3 == 0)) | (d == 0)
    if hooks:
        m |= (np.abs(np.abs(x) - np.abs(y)) == 0) & (d > n) & (d < n * 1.45)
    return m


def drawing(text):
    return np.array([[c != "." for c in line] for line in text.split()][::-1])


BIRD = drawing("""
......#..............
.....###.............
....##.##............
..######.............
.....####...........#
.....#####.........##
......#####......###.
......##.####..####..
......###.########.#.
......####.#####..##.
.......####.###.###..
........########.....
.........#####.......
..........#.#........
..........#.#........
.........##.##.......""")
SPRIG = drawing("""
.....#.....
....###....
.....#.....
.##..#..##.
.###.#.###.
...#####...
.....#.....
.#...#...#.
..##.#.##..
....###....
.....#.....""")
ROSE = star(5) | (np.add(*np.abs(np.mgrid[-10:11, -10:11])) < 3)


def tree(height=46):
    m = np.zeros((height, 31), bool)
    m[:, 15] = True
    m[:3, 11:20] = True
    for i, y in enumerate(range(7, height - 9, 8)):
        reach = 13 - i * 2
        for k in range(1, reach):
            up = y + k // 2 + (2 if k > reach - 4 else 0)
            for s in (-1, 1):
                m[min(height - 1, up), 15 + s * k] = True
                if k % 4 == 3:
                    m[min(height - 1, up + 1):min(height, up + 3), 15 + s * k] = True
        for s in (-1, 1):
            cy, cx = min(height - 2, y + reach // 2 + 3), 15 + s * (reach - 1)
            for dy, dx in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)):
                if 0 <= cx + dx < 31:
                    m[cy + dy, cx + dx] = True
    r = rhombus(4, False)
    m[height - 9:height, 11:20] |= r
    return m


def stitched(chart, threads, base, px):
    """Render counted stitches; returns sRGB colour, height and thread coverage."""
    H, W = chart.c.shape
    v, u = np.mgrid[0:px, 0:px]
    u, v = (u + .5) / px, (v + .5) / px
    cross = np.maximum(np.clip(1.45 - np.abs(u - v) * 3.2, 0, 1), np.clip(1.45 - np.abs(u + v - 1) * 3.2, 0, 1))
    shade = .74 + .26 * cross
    cells = np.kron(chart.c, np.ones((px, px), np.uint8))
    tile, light = np.tile(cross, (H, W)), np.tile(shade, (H, W))
    jitter = np.kron(rng.normal(1, .045, (H, W)), np.ones((px, px)))
    colour, height = base.copy(), np.zeros(cells.shape)
    for i, thread in enumerate(threads, 1):
        on = cells == i
        m = (on * np.clip(.35 + tile, 0, 1))[..., None]
        colour = colour * (1 - m) + np.array(thread) * (light * jitter)[..., None] * m
        height += on * tile
    return np.clip(colour, 0, 1), height, cells > 0


def linen(h, w, seed=1):
    y, x = np.mgrid[0:h, 0:w]
    weave = .5 + .25 * np.sin(x * np.pi) * np.cos(y * np.pi * .5) + .25 * np.sin(y * np.pi)
    slub = noise(h, w, 220, seed) * .6 + noise(h, w, 24, seed + 1) * .4
    c = IVORY * (.955 + .030 * weave + .040 * (slub - .5))[..., None]
    return c, weave * .16


def overskirt():
    """u spans the open skirt from one front edge to the other; v rises from the hem."""
    base, relief = linen(1024, 2048)
    k = Chart(512, 256)
    c = k.c
    k.row(1, 1); k.row(2, 1); k.row(4, 2, lambda x: x % 4 < 2)
    k.zigzag(7, 5, 16, 1, 2)
    k.row(15, 1); k.row(16, 3); k.row(17, 1)
    for i in range(8):
        x = 64 * i + 32
        k.put(star(9), x, 39, 1)
        k.put(rhombus(4, False), x, 39, 2)
        k.put(rhombus(12), x + 32, 39, 1)
        k.put(star(2, False), x + 32, 39, 3)
        for s in (-1, 1):
            k.put(rhombus(2, False), x + s * 16, 56, 2)
            k.put(rhombus(2, False), x + s * 16, 22, 2)
    k.row(60, 1); k.row(61, 3); k.row(62, 1)
    k.zigzag(65, 4, 8, 1)
    for i in range(8):
        x = 64 * i + 32
        k.put(tree(44), x, 95, 1)
        k.put(rhombus(3, False), x, 118, 3)
        k.put(BIRD, x + 21, 84, 1)
        k.put(BIRD[:, ::-1], x + 43, 84, 1)
        k.put(rhombus(3, False), x + 32, 99, 2)
    for j, y in enumerate((138, 164, 190)):
        for i in range(16):
            k.put(SPRIG, 32 * i + 16 * (j % 2) + 16, y, 1 if (i + j) % 2 else 2)
    # Front edges carry a dense vertical band.
    for x0, d in ((0, 1), (511, -1)):
        for w in range(25):
            c[:, x0 + d * w] = 0
        for w, t in ((1, 1), (2, 1), (4, 3), (21, 1), (22, 1)):
            k.column(x0 + d * w, t)
        for y in range(12, 256, 24):
            k.put(star(3, False), x0 + d * 12, y, 1)
            k.put(rhombus(3, False), x0 + d * 12, y + 12, 2)
        k.column(x0 + d * 24, 1, lambda y: y % 4 < 2)
    colour, height, _ = stitched(k, (RED, WINE, GOLD), base, 4)
    return colour, relief + height * .75


def sleeve():
    """u runs around the sleeve; v runs from shoulder (0) to cuff (1)."""
    base, relief = linen(1024, 1024, 5)
    k = Chart(256, 256)
    for y0 in (28,):
        for y, t in ((0, 1), (1, 1), (3, 2), (41, 2), (43, 1), (44, 1)):
            k.row(y0 + y, t)
        for i in range(4):
            k.put(star(8), 64 * i + 32, y0 + 22, 1)
            k.put(rhombus(3, False), 64 * i + 32, y0 + 22, 3)
            k.put(rhombus(10), 64 * i, y0 + 22, 2)
        k.zigzag(y0 + 47, 5, 16, 1)
    for j, y in enumerate((96, 120, 144)):
        for i in range(8):
            k.put(SPRIG[::-1], 32 * i + 16 * (j % 2), y, 1)
    # Cuff: a deep border that stays visible on the hanging bell.
    for y, t in ((254, 1), (253, 1), (252, 1), (250, 3), (249, 3), (247, 1), (208, 1), (207, 1), (205, 3), (180, 1), (179, 1)):
        k.row(y, t)
    for i in range(4):
        k.put(star(8), 64 * i + 32, 228, 1)
        k.put(rhombus(3, False), 64 * i + 32, 228, 2)
        k.put(rhombus(13), 64 * i, 228, 1)
        k.put(star(2, False), 64 * i, 228, 3)
        k.put(BIRD[::-1], 64 * i + 16, 193, 1)
        k.put(BIRD[::-1, ::-1], 64 * i + 48, 193, 1)
        k.put(rhombus(4, False), 64 * i + 32, 193, 2)
    k.zigzag(170, 5, 16, 1, 2)
    colour, height, _ = stitched(k, (RED, WINE, GOLD), base, 4)
    return colour, relief + height * .75


def velvet():
    """Garnet velvet. The lower half serves the underskirt, the upper half the corset."""
    n = 1024
    nap = noise(n, n, 300, 9) * .5 + noise(n, n, 18, 10) * .5
    base = GARNET * (.80 + .42 * nap)[..., None]
    k = Chart(256, 256)
    for y in (1, 2, 5, 44, 47, 48):
        k.row(y, 1)
    for i in range(8):
        x = 32 * i + 16
        k.put(star(6), x, 24, 1)
        k.put(rhombus(8), x + 16, 24, 2)
        k.put(rhombus(2, False), x + 16, 24, 1)
        k.put(tree(40), x, 72, 1)
        k.put(rhombus(4, False), x + 16, 62, 2)
        k.put(SPRIG, x + 16, 82, 1)
        k.put(SPRIG, x, 106, 2)
    # Corset brocade.
    for j, y in enumerate(range(138, 256, 14)):
        for i in range(16):
            k.put(rhombus(4, False) if (i + j) % 2 else SPRIG, 16 * i + 8, y, 1 if (i + j) % 2 else 2)
    colour, height, _ = stitched(k, (GOLD, np.array((.62, .10, .13))), base, 4)
    return colour, nap * .10 + height * .7


def hair():
    """Raven strands with a plum sheen, running along v."""
    h, w = 512, 512
    y, x = np.mgrid[0:h, 0:w]
    wander = 5 * np.sin(y / h * 2 * np.pi) + 3 * np.sin(y / h * 4 * np.pi + 1)
    row = np.zeros(w)
    for cells, gain in ((24, .30), (70, .36), (190, .34)):
        row += gain * noise(8, w, cells, cells)[0]
    strands = row[((x + wander).astype(int)) % w]
    sheen = .5 + .5 * np.sin(y / h * 2 * np.pi * 2 + 6 * noise(h, w, 9, 4))
    value = np.clip((strands - .25) * 1.7, 0, 1)
    c = np.array((.050, .026, .048)) + value[..., None] * np.array((.150, .075, .115)) \
        + (value ** 3 * sheen)[..., None] * np.array((.26, .12, .17))
    return np.clip(c, 0, 1), strands * .9


def normal_map(height, strength):
    """Tangent-space normals from a tiling height field."""
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    n = np.stack([-dx, -dy, np.ones_like(dx)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5
