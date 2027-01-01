"""Tsuru's painted surfaces: feathers, wave-dyed indigo, linen, porcelain and steel.

Every texture is an (h, w, 3) float array in sRGB; row zero is v = 0.
"""
import numpy as np

from cloth import noise

WHITE = np.array((.945, .930, .900))
INDIGO = np.array((.085, .095, .185))
CRIMSON = np.array((.690, .045, .065))
GOLD = np.array((.930, .690, .300))
INK = np.array((.045, .040, .060))


def grid(h, w):
    v, u = np.mgrid[0:h, 0:w]
    return u / (w - 1), v / (h - 1)


def mix(a, b, t):
    t = np.clip(t, 0, 1)[..., None]
    return a * (1 - t) + b * t


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def feather():
    """One vane seen flat: u runs across, v from the quill (0) to the tip (1).

    The left half of the sheet is a white feather, the right half one dipped in ink.
    """
    out = []
    for dipped in (False, True):
        u, v = grid(512, 256)
        x = u * 2 - 1
        base = np.broadcast_to(WHITE, (512, 256, 3)).copy()
        base = mix(base, np.array((.70, .73, .80)), smooth(-v, -.30, 0))
        if dipped:
            base = mix(base, INK + (.02, .03, .07), smooth(v + .07 * np.abs(x) + .035 * (noise(512, 256, 20, 3) - .5), .52, .66))
        # Barbs sweep from the shaft toward the tip.
        barb = v * 70 - np.abs(x) * 18 + 2.4 * noise(512, 256, 9, 4)
        groove = np.abs(np.sin(barb * np.pi)) ** .3
        colour = base * (.80 + .20 * groove)[..., None]
        colour *= (.90 + .10 * noise(512, 256, 60, 5))[..., None]
        colour *= (1 - .22 * smooth(np.abs(x), .45, 1.0))[..., None]
        shaft = np.exp(-(x / (.022 + .05 * (1 - v))) ** 2) * smooth(-v, -.96, -.80)
        colour = mix(colour, np.array((.80, .76, .70)) if not dipped else np.array((.46, .44, .52)), shaft)
        out.append(colour)
    return np.concatenate(out, 1)


def waves(u, v, columns, rows):
    """Seigaiha: overlapping concentric arcs. Returns line strength and the ring index."""
    x, y = u * columns, v * rows
    line, ring = np.zeros_like(x), np.zeros_like(x)
    taken = np.zeros(x.shape, bool)
    # Lower rows lie on top of higher ones.
    for j in range(int(np.floor(y.min())) - 2, int(np.ceil(y.max())) + 2):
        shift = .5 * (j % 2)
        cx = np.round(x - shift) + shift
        d = np.hypot((x - cx) * 2, (y - j * .5) * 2.0)
        here = (d < 1.06) & (y >= j * .5) & ~taken
        phase = d * 3.6
        line[here] = np.exp(-((np.abs(phase - np.round(phase))[here]) / .11) ** 2)
        ring[here] = np.round(phase)[here]
        taken |= here
    return line, ring


def indigo():
    """Hakama: deep indigo twill, gold waves rising from the hem (v = 0)."""
    u, v = grid(1024, 1024)
    twill = .5 + .5 * np.sin((u * 340 + v * 340) * np.pi)
    colour = np.broadcast_to(INDIGO, (1024, 1024, 3)).copy()
    colour *= (.86 + .10 * twill + .16 * noise(1024, 1024, 40, 11))[..., None]
    crest = .25 + .030 * np.sin(u * np.pi * 10) + .016 * np.sin(u * np.pi * 26 + 1)
    inside = smooth(crest - v, 0, .012)
    line, ring = waves(u, v, 13, 30)
    colour = mix(colour, np.array((.045, .14, .30)), inside * (ring % 2 == 0))
    colour = mix(colour, GOLD * .92, inside * line * (.55 + .45 * smooth(crest - v, .0, .16)))
    colour = mix(colour, WHITE * .93, np.exp(-((v - crest - .012) / .006) ** 2))
    colour = mix(colour, CRIMSON * .8, smooth(-v, -.030, -.022))
    return colour, twill * .4 + inside * line


def linen(seed=2):
    u, v = grid(512, 512)
    warp = np.sin(u * 512 * np.pi / 3) * .5 + np.sin(v * 512 * np.pi / 3) * .5
    slub = noise(512, 512, 90, seed)
    colour = WHITE * (.93 + .035 * warp + .06 * (slub - .5))[..., None]
    return colour, warp * .5 + slub


def tail():
    """Coat tails: white silk fading to ink, a crimson binding and a red-crowned crane disc."""
    u, v = grid(1024, 512)
    colour, height = (np.tile(a, (2, 1) + (1,) * (a.ndim - 2)) for a in linen(5))
    edge = np.minimum(u, 1 - u)
    ink = smooth(.40 - v + .10 * (noise(1024, 512, 7, 8) - .5) + .05 * (noise(1024, 512, 30, 9) - .5), 0, .16)
    colour = mix(colour, INDIGO * 1.15, ink)
    line, _ = waves(u, v * 2, 5, 12)
    colour = mix(colour, GOLD * .85, line * smooth(.22 - v, 0, .05) * .9)
    # Falling feathers scattered above the ink.
    r = np.random.default_rng(23)
    for _ in range(16):
        cu, cv, a = r.random(), .36 + .42 * r.random(), r.random() * 2 - 1
        dx, dy = (u - cu) * .5, v - cv
        p, q = dx * np.cos(a) + dy * np.sin(a), dy * np.cos(a) - dx * np.sin(a)
        shape = (p / (.009 * (1 - .4 * np.clip(q / .04, -1, 1)))) ** 2 + (q / .040) ** 2
        colour = mix(colour, INK + (.03, .04, .10), smooth(-shape, -1.0, -.7) * .9)
    colour = mix(colour, CRIMSON, smooth(-edge, -.055, -.045))
    colour = mix(colour, GOLD, np.exp(-((edge - .066) / .006) ** 2))
    colour = mix(colour, CRIMSON, smooth(-v, -.030, -.022))
    return colour, height


def silk():
    u, v = grid(512, 256)
    weave = np.sin((u * 128 - v * 256) * np.pi)
    colour = CRIMSON * (.88 + .06 * weave + .22 * (noise(512, 256, 5, 31) - .35))[..., None]
    return colour


def porcelain():
    """The mask, projected from the front: u spans x -.13..13, v spans z -.17..17 about the head."""
    n = 1024
    u, v = grid(n, n)
    x, z = (u - .5) * .26, (v - .5) * .34
    ax = np.abs(x)
    colour = np.broadcast_to(np.array((.955, .945, .925)), (n, n, 3)).copy()
    colour *= (.955 + .05 * noise(n, n, 14, 41) + .025 * noise(n, n, 90, 42) - .025)[..., None]
    colour = mix(colour, np.array((.80, .70, .66)), smooth(ax, .055, .125) * .45)

    def stroke(points, widths):
        """A brush stroke through (x, z) points with tapering width."""
        cover = np.zeros_like(x)
        pts = np.array(points, float)
        for i in range(len(pts) - 1):
            a, b = pts[i], pts[i + 1]
            ab = b - a
            t = np.clip(((ax - a[0]) * ab[0] + (z - a[1]) * ab[1]) / ab.dot(ab), 0, 1)
            d = np.hypot(ax - a[0] - t * ab[0], z - a[1] - t * ab[1])
            w = widths[i] + (widths[i + 1] - widths[i]) * t
            cover = np.maximum(cover, smooth(w - d, -.0007, .0007))
        return cover

    # Red crown of the red-crowned crane, with a gold rim.
    crown = (x / .030) ** 2 + ((z - .093) / (.040 - .012 * np.clip(x / .03, -1, 1) ** 2)) ** 2
    colour = mix(colour, GOLD, smooth(-crown, -1.34, -1.22))
    colour = mix(colour, CRIMSON * (1.0 - .18 * noise(n, n, 60, 43))[..., None], smooth(-crown, -1.06, -.96))
    # Lacquer sweeping from the eyes out to the temples.
    colour = mix(colour, CRIMSON, stroke([(.017, -.004), (.040, -.006), (.066, .006), (.092, .030), (.108, .056)], [.0012, .0050, .0070, .0048, .0002]))
    colour = mix(colour, CRIMSON, stroke([(.044, -.019), (.070, -.016), (.096, .002)], [.0004, .0030, .0002]))
    colour = mix(colour, INK, stroke([(.014, .018), (.038, .029), (.068, .034), (.098, .052)], [.0010, .0032, .0026, .0003]))
    colour = mix(colour, INK, stroke([(.013, .004), (.030, .012), (.052, .012), (.068, .002)], [.0006, .0024, .0022, .0004]))
    # Beak line, lips and the chin tear.
    colour = mix(colour, INK, stroke([(.0, .040), (.0, -.028)], [.0005, .0020]))
    colour = mix(colour, CRIMSON, stroke([(.0, -.070), (.014, -.068), (.022, -.064)], [.0062, .0040, .0002]))
    colour = mix(colour, CRIMSON, stroke([(.0, -.092), (.0, -.125)], [.0036, .0004]))
    # Kintsugi repairs on one cheek only.
    crack = np.zeros_like(x)
    for path in (((-.122, -.026), (-.084, -.034), (-.068, -.058), (-.040, -.066), (-.031, -.096), (-.012, -.118)),
                 ((-.068, -.058), (-.072, -.086), (-.058, -.108)), ((-.040, -.066), (-.046, -.040), (-.036, -.027))):
        for a, b in zip(path, path[1:]):
            a, b = np.array(a), np.array(b)
            ab = b - a
            t = np.clip(((x - a[0]) * ab[0] + (z - a[1]) * ab[1]) / ab.dot(ab), 0, 1)
            d = np.hypot(x - a[0] - t * ab[0], z - a[1] - t * ab[1]) + .0022 * (noise(n, n, 120, 44) - .5)
            crack = np.maximum(crack, smooth(-d, -.0019, -.0008))
    colour = mix(colour, GOLD * 1.04, crack)
    return colour


def steel():
    """Blade: u runs from spine (0) to edge (1), v from the collar to the point."""
    u, v = grid(1024, 256)
    colour = np.broadcast_to(np.array((.46, .50, .58)), (1024, 256, 3)).copy()
    grain = noise(1024, 256, 40, 51) * .6 + noise(1024, 256, 120, 52) * .4
    colour *= (.88 + .22 * grain)[..., None]
    wave = .70 + .045 * np.sin(v * 70) + .020 * np.sin(v * 173 + 1.3) + .05 * (noise(1024, 256, 14, 53) - .5)
    colour = mix(colour, np.array((.93, .95, .99)), smooth(u - wave, -.012, .018))
    colour = mix(colour, np.array((.98, .99, 1.0)), np.exp(-((u - wave) / .020) ** 2) * .8)
    colour = mix(colour, np.array((.14, .15, .20)), np.exp(-((u - .30) / .05) ** 2))
    colour = mix(colour, CRIMSON, np.exp(-((u - .30) / .014) ** 2) * smooth(v, .05, .09) * smooth(-v, -.70, -.62))
    return colour


def grip():
    """Crimson cord cross-wrapped over pale ray skin."""
    u, v = grid(512, 128)
    a, b = np.mod(u * 2 + v * 11, 1), np.mod(u * 2 - v * 11, 1)
    cord = np.maximum(smooth(-np.abs(a - .5), -.33, -.27), smooth(-np.abs(b - .5), -.33, -.27))
    skin = np.array((.80, .74, .60)) * (.8 + .3 * noise(512, 128, 40, 61))[..., None]
    red = CRIMSON * (.70 + .35 * np.sin(np.where(a < b, a, b) * 24))[..., None] ** 1
    return mix(skin, red, cord), cord


def hair():
    u, v = grid(1024, 256)
    strands = noise(1024, 256, 130, 71)[0:1] * np.ones((1024, 1)) * .55 + noise(1024, 256, 60, 72) * .45
    flow = np.array([np.interp(u[0] + .012 * np.sin(q * 9), u[0], strands[i]) for i, q in enumerate(v[:, 0])])
    sheen = np.exp(-((v - .62) / .11) ** 2) * .5 + np.exp(-((v - .22) / .14) ** 2) * .2
    colour = np.array((.035, .032, .055)) + (flow ** 2)[..., None] * np.array((.07, .07, .12))
    colour += (sheen * flow)[..., None] * np.array((.16, .18, .30))
    return colour, flow
