"""Homespun: one undyed wool that every garment tints for itself, leather, and steel that has been in use."""
import numpy as np

from cloth import noise
from textiles import Canvas


def wool(n=1024):
    """Coarse basket weave with slubs; grey enough to be tinted either way."""
    y, x = np.mgrid[0:n, 0:n]
    warp, weft = np.sin(x * np.pi * 2 * 128 / n), np.sin(y * np.pi * 2 * 128 / n)
    weave = np.where((x // 8 + y // 8) % 2 == 0, np.abs(warp) ** .5, np.abs(weft) ** .5)
    slub = noise(n, n, 260, 3) * .45 + noise(n, n, 90, 4) * .35 + noise(n, n, 30, 5) * .20
    long = noise(n, n, 14, 6) * .5 + noise(n, n, 6, 7) * .5
    v = .60 + .13 * weave + .26 * (slub - .5) + .22 * (long - .5)
    c = np.stack([v * 1.00, v * .985, v * .965], -1)
    fleck = np.clip(noise(n, n, 320, 8) - .80, 0, 1)[..., None]
    return np.clip(c + fleck * .9, 0, 1), .22 * weave + .25 * slub


def leather(n=512):
    g = noise(n, n, 150, 31) * .4 + noise(n, n, 60, 32) * .25 + noise(n, n, 8, 33) * .35
    scuff = np.clip(noise(n, n, 24, 34) - .56, 0, 1) * 2
    c = np.array((.290, .212, .158)) * (.70 + .54 * g)[..., None] + scuff[..., None] * np.array((.17, .135, .10))
    return np.clip(c, 0, 1), g * .55


def steel(n=512):
    """Brushed plate with dents, dark where the polish does not reach, and a few bright scratches."""
    y, x = np.mgrid[0:n, 0:n]
    brush = noise(n, n, 250, 41) * .5 + noise(n, n, 40, 42) * .5
    grime = noise(n, n, 9, 43) * .6 + noise(n, n, 30, 44) * .4
    v = .62 + .16 * (brush - .5) - .34 * np.clip(grime - .5, 0, 1) * 1.6
    c, h = np.stack([v * .96, v * .99, v * 1.03], -1), .25 * brush + .25 * grime
    k, r = Canvas(c, h, True), np.random.default_rng(4)
    for _ in range(70):
        px, py, a, L = r.uniform(0, n), r.uniform(0, n), r.normal(.5, .5), r.uniform(8, 60)
        m = np.zeros(1)
        k.line(px, py, px + np.cos(a) * L, py + np.sin(a) * L, .45, (.95, .97, 1.0))
    return np.clip(c, 0, 1), h


def flesh(tone, n=512):
    a = noise(n, n, 6, 81) * .5 + noise(n, n, 17, 82) * .3 + noise(n, n, 60, 83) * .2
    pores, lines = noise(n, n, 170, 84), noise(n, n, 110, 85)
    c = np.clip(np.array(tone) * (.90 + .20 * a)[..., None] * (1 + (a - .5)[..., None] * np.array((.02, -.12, -.16))), 0, 1)
    return np.clip(c * (.95 + .08 * pores)[..., None], 0, 1), .12 * pores + .16 * np.abs(lines - .5)
