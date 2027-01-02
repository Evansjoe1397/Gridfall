"""Vestments: white damask and gold brocade, crimson velvet, brown leather. In Spirit Form: black wool and parchment."""
import numpy as np

from cloth import noise
from look import SPIRIT
from textiles import Canvas

WHITE = np.array((.900, .865, .790)) if not SPIRIT else np.array((.088, .078, .082))
DAMASK = np.array((.965, .945, .895)) if not SPIRIT else np.array((.135, .118, .120))
GROUND = np.array((.690, .510, .270)) if not SPIRIT else np.array((.620, .520, .370))
THREAD = np.array((.960, .800, .470)) if not SPIRIT else np.array((.900, .815, .640))
DEEP = np.array((.440, .290, .130)) if not SPIRIT else np.array((.400, .310, .200))
CRIMSON = np.array((.420, .022, .040))


def linen(h, w, colour=None, seed=9):
    y, x = np.mgrid[0:h, 0:w]
    twill = .5 + .5 * np.sin((x - y) * np.pi / 2.2)
    slub = noise(h, w, 200, seed) * .5 + noise(h, w, 50, seed + 1) * .5
    worn = noise(h, w, 7, seed + 2)
    c = (WHITE if colour is None else colour) * (.90 + .06 * twill + .08 * slub + .10 * (worn - .5))[..., None]
    return np.clip(c, 0, 1), .07 * twill + .10 * slub


def leaf(k, x, y, R, turn, thread, slim=.34):
    c, s = np.cos(turn), np.sin(turn)
    k.stamp(x, y, R, lambda u, v: np.hypot((u * c + v * s), (v * c - u * s) / slim) * (1 + .25 * np.sign(u * c + v * s) * np.abs(u * c + v * s) / R) - R, thread)


def bloom(k, x, y, R, thread, heart):
    """A rosette of eight petals round a seed head."""
    for i in range(8):
        a = i * np.pi / 4
        leaf(k, x + np.cos(a) * R * .56, y + np.sin(a) * R * .56, R * .42, a, thread, .52)
    k.dot(x, y, R * .24, heart)
    k.ring(x, y, R * .30, R * .05, thread)


def damask(c, h, step, strength=1.0, keep=None):
    """Tone on tone: ogee lattice with a flower in every cell. Seen only where light strikes across it."""
    H, W = h.shape
    c2, h2 = c.copy(), np.zeros_like(h)
    k = Canvas(c2, h2, True)
    nx, ny = round(W / step), round(H / step)
    for i in range(nx):
        for j in range(ny):
            x, y = (i + .5 * (j % 2)) * W / nx, j * H / ny
            bloom(k, x, y, step * .24, DAMASK, DAMASK)
            for s in (-1, 1):
                leaf(k, x + s * step * .25, y + step * .30, step * .15, s * .9, DAMASK)
                leaf(k, x + s * step * .25, y - step * .30, step * .15, -s * .9, DAMASK)
                leaf(k, x + s * step * .46, y, step * .10, np.pi / 2, DAMASK)
    m = (h2 > .2) * .62 * strength * (1 if keep is None else keep)
    c[:] = c * (1 - m[..., None]) + np.clip(c2, 0, 1) * m[..., None]
    h += h2 * .30 * strength


def brocade(k, c, h, y0, y1, count, seed=3):
    """Gold cloth between corded rails: a vine with blossoms, and leaves curling from it."""
    H, W = h.shape
    rows = slice(int(y0), int(y1))
    grain = noise(H, W, 260, seed)[rows]
    c[rows] = GROUND * (.82 + .30 * grain)[..., None]
    h[rows] = .25 + .12 * grain
    span, mid = y1 - y0, (y0 + y1) / 2
    x = np.arange(0, W, 3.0)
    vine = mid + span * .17 * np.sin(x / W * 2 * np.pi * count)
    for p, q in zip(x, vine):
        k.dot(p, q, max(1.3, span * .016), DEEP)
    for i in range(count * 2):
        px, s = (i + .5) * W / count / 2, 1 if i % 2 == 0 else -1
        bloom(k, px, mid - s * span * .06, span * .215, THREAD, DEEP)
        for o in (-1, 1):
            leaf(k, px + o * W / count * .17, mid + s * span * .20, span * .13, o * .5 * s, THREAD)
            leaf(k, px + o * W / count * .22, mid - s * span * .22, span * .10, -o * .7 * s, THREAD)
            k.dot(px + o * W / count * .25, mid + s * span * .02, span * .035, THREAD)
    for f, t, colour in ((.02, .030, THREAD), (.090, .012, DEEP), (.910, .012, DEEP), (.98, .030, THREAD)):
        k.band(y0 + f * span, max(1.3, t * span), colour)


def robe():
    """u runs round him, v rises from the hem."""
    h, w = 1024, 2048
    c, t = linen(h, w)
    damask(c, t, 128, 1.0, np.clip((np.arange(h) - 190) / 40, 0, 1)[:, None] * np.ones(w))
    k = Canvas(c, t)
    brocade(k, c, t, 14, 158, 12)
    k.band(184, 4, THREAD)
    for i in range(96):
        k.dot((i + .5) * w / 96, 200, 4, THREAD)
    return np.clip(c, 0, 1), t


def cloth(n=1024):
    c, t = linen(n, n, seed=31)
    damask(c, t, 128)
    return np.clip(c, 0, 1), t


def ribbon(w=1024, h=512):
    """Lower half: broad brocade. Upper half: a narrow braid of plaited gold."""
    c, t = linen(h, w, GROUND, 71)
    k = Canvas(c, t)
    brocade(k, c, t, 0, h // 2, 4, 5)
    y, x = np.mgrid[h // 2:h, 0:w]
    v = (y - h * .75) / (h * .25)
    waves = np.stack([np.cos(x / w * 2 * np.pi * 16 + i * 2 * np.pi / 3) * .55 - v for i in range(3)])
    near = np.clip(1 - np.abs(waves) / .26, 0, 1)
    top = near.max(0) ** .6
    fibre = .5 + .5 * np.sin((x * .9 + y * 1.4))
    c[h // 2:] = GROUND * .55 * (1 - top[..., None]) + THREAD * (top * (.72 + .28 * fibre))[..., None]
    t[h // 2:] = top * .8
    for f in (.525, .975):
        k.band(h * f, 7, THREAD)
    return np.clip(c, 0, 1), t


def velvet(n=1024):
    """Crimson velvet, the pile crushed in a pattern of its own."""
    nap = noise(n, n, 300, 5) * .35 + noise(n, n, 60, 6) * .25 + noise(n, n, 12, 7) * .40
    crush = np.clip((noise(n, n, 22, 8) - .50) * 2.6, 0, 1) * (.4 + .6 * noise(n, n, 170, 9))
    c = CRIMSON * (.66 + .62 * nap)[..., None] + crush[..., None] * np.array((.120, .012, .020))
    h2, c2 = np.zeros((n, n)), c.copy()
    k = Canvas(c2, h2, True)
    for i in range(6):
        for j in range(6):
            x, y = (i + .5 * (j % 2)) * n / 6, j * n / 6
            bloom(k, x, y, 40, CRIMSON * 1.6, CRIMSON)
            for s in (-1, 1):
                leaf(k, x + s * 52, y + 42, 24, s * .9, CRIMSON * 1.5)
    m = (h2 > .2) * .55
    return np.clip(c * (1 - m[..., None]) + c2 * m[..., None], 0, 1), nap * .16 - h2 * .10


def leather(n=512):
    g = noise(n, n, 150, 31) * .4 + noise(n, n, 60, 32) * .25 + noise(n, n, 8, 33) * .35
    scuff = np.clip(noise(n, n, 24, 34) - .58, 0, 1) * 2
    c = np.array((.400, .240, .150)) * (.72 + .50 * g)[..., None] + scuff[..., None] * np.array((.14, .10, .07))
    return np.clip(c, 0, 1), g * .5


def flesh(tone, n=512):
    a = noise(n, n, 6, 81) * .5 + noise(n, n, 17, 82) * .3 + noise(n, n, 60, 83) * .2
    pores, lines = noise(n, n, 170, 84), noise(n, n, 110, 85)
    c = np.clip(np.array(tone) * (.90 + .20 * a)[..., None] * (1 + (a - .5)[..., None] * np.array((.02, -.12, -.16))), 0, 1)
    return np.clip(c * (.95 + .08 * pores)[..., None], 0, 1), .12 * pores + .16 * np.abs(lines - .5)
