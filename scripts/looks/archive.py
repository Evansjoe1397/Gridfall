"""What Obi Wan's standing and meditating figures share, so that he wears the same clothes in both."""
from workshop import *  # noqa: F401,F403
from workshop import Mesh, TAU, np, ramp, unit, vec

CLOTH = dict(cloak=(.345, .325, .315), tunic=(.56, .535, .52), tabard=(.47, .445, .43), under=(.235, .215, .205),
             belt=(.27, .165, .115), boots=(.27, .235, .215), trousers=(.155, .135, .125), pads=(.44, .42, .405))
TRIM, SILVER = (.63, .62, .61), np.array((.74, .74, .75))
THREAD = dict(metal=.4, rough=.4)
MATERIALS = dict(gold=dict(rough=.26, metal=.55), glow=dict(rough=.25, color=(.2625, .60, .75), emit=(.1155, .434, .62)))


def dress(canvas, **masks):
    for name, m in masks.items():
        canvas.dye(m, CLOTH[name], .42, 1.9, .9)
        canvas.finish(m, .55 if name in ("belt", "boots") else .80)



def hood_rim(canvas, hood):
    """A narrow border round the opening of the hood, seen from the front."""
    turn, reach = np.arctan2(canvas.x, canvas.y - 1.50), np.hypot(canvas.x, canvas.y - 1.50)
    slot = ((turn / TAU + .5) * 72).astype(int) % 72
    angle = ((np.arange(72) + .5) / 72 - .5) * TAU
    opening = np.array([np.percentile(reach[hood & (slot == q)], 1.5) if (hood & (slot == q)).sum() > 20 else np.nan for q in range(72)])
    good = ~np.isnan(opening) & (np.abs(angle) < 2.5)
    opening = np.interp(angle, angle[good], opening[good])
    opening = np.convolve(np.pad(opening, 3, "wrap"), np.ones(7) / 7, "valid")
    beyond = reach - np.interp(turn, angle, opening)
    return ramp(beyond, .0165, .0145) * ramp(beyond, -.014, -.008) * ramp(np.abs(turn), 2.45, 2.35)


def clasp(c):
    """A kyber crystal set into the belt buckle."""
    mesh = Mesh()
    mesh.ring("gold", c - (0, 0, .001), (0, 0, 1), .030, .0026, SILVER, 32, 8)
    middle, up, R, H = c + (0, -.005, .002), vec(0, 1, 0), .0115, .040
    side = unit(np.cross(up, (0, .2, 1)))
    a = np.arange(6) / 6 * TAU + .3
    ring = lambda h, r: [middle + h * up + r * (np.cos(q) * side + np.sin(q) * np.cross(up, side)) for q in a]
    low, high, top, tip = ring(-H * .1575, R * .92), ring(H * .28, R), middle + H * .62 * up, middle - H * .45 * up
    for i in range(6):  # Each facet has its own corners, so it stays sharp.
        j, tone = (i + 1) % 6, .72 + .5 * ((i * 5) % 6) / 6
        for q, k in (((low[i], low[j], high[j], high[i]), 1.0), ((high[i], high[j], top), 1.2), ((low[j], low[i], tip), .8)):
            mesh.add("glow", q, [tuple(range(len(q)))], np.full(3, min(1, tone * k)))
    return mesh
