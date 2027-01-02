"""Leather boots, sculpted for the left foot and mirrored: soft shaft, creased ankle, welted sole, and bands wound round the shin."""
import math

import numpy as np
from mathutils import Vector

import body as B
import figure as F
from body import ASIDE, FORWARD, foot_at, ring_spline, sides
from kit import Caster, lerp, pi, ramp, tau, unit, vec
from rig import ANKLE, KNEE
from sdf import Field
from store import kept

OUTLINE = np.array([(-.090, 0), (-.082, .028), (-.050, .0420), (.010, .0420), (.070, .0480), (.130, .0600), (.185, .0640), (.225, .0560), (.255, .0340),
                    (.270, .0020), (.262, -.0300), (.235, -.0500), (.190, -.0560), (.130, -.0500), (.070, -.0400), (.010, -.0390), (-.050, -.0390), (-.082, -.0260)])


def field(top=.525):
    f = Field((ANKLE[0] - .125, -.290, .004), (ANKLE[0] + .145, .150, top + .05), .0038)
    at = lambda *q: tuple(foot_at(*q))
    shin = lambda k: lerp(KNEE, ANKLE, k)
    f.add(f.path([shin((KNEE[2] - z) / (KNEE[2] - ANKLE[2])) + (0, dy, 0) for z, dy in ((top, .004), (.42, .012), (.32, .010), (.21, .004), (.125, .002))], [.0660, .0670, .0600, .0490, .0470], .03))
    f.add(f.ellipsoid(at(-.036, .000, .052), (.046, .048, .052)), .03)
    f.add(f.path([at(.010, .002, .078), at(.080, .004, .056), at(.160, .006, .040), at(.205, .004, .034)], [.0480, .0420, .0380, .0320], .03), .034)
    f.add(f.ellipsoid(at(.170, .006, .026), (.0480, .0780, .0300)), .03)
    for z, lean, deep in ((.150, .020, .0042), (.178, -.014, .0036), (.212, .016, .0030), (.262, -.010, .0024), (.455, .008, .0022)):  # Leather folds where the foot bends.
        ring = [tuple(shin((KNEE[2] - z) / (KNEE[2] - ANKLE[2])) * (1, 1, 0) + vec(.070 * math.sin(a), -.070 * math.cos(a), z + lean * math.cos(a))) for a in np.linspace(-2.2, 2.2, 13)]
        f.cut(f.path(ring, [.0130] * 13), deep * 3)
    for u in (.108, .132):
        f.cut(f.path([at(u - .012, -.060, .030), at(u, 0, .100 - u * .22), at(u - .012, .070, .030)], [.0030] * 3), .010)
    f.d = np.maximum(f.d, .020 - f.z)
    f.d = np.maximum(f.d, f.z - top)
    return f


def build(cloth, bands, tint=(1, 1, 1), band_tint=(.80, .74, .70), metal=(.62, .44, .22), buckle=.012):
    """`bands`: (height, lean, width) turns, and (from, to) pairs that cross in front."""
    p, f = kept("boot", ("boots.py", "body.py"), lambda: F.simplify(*field().mesh(), 6000))
    cast = Caster(p, f)
    uv = np.stack([np.arctan2(p[:, 0] - ANKLE[0], ANKLE[1] - p[:, 1]) * .5 + (p[:, 1]) * 2, p[:, 2] * 3.2], -1)
    wear = lerp(np.ones(3), (1.28, 1.20, 1.12), (.8 * ramp(p[:, 2], .085, .030) * ramp(-p[:, 1], .05, .2))[:, None])
    sides(cloth, "leather", lambda out, side: out.add(p, f, B.leg_weights(p, side), uv, np.array(tint) * wear))
    ring = ring_spline(OUTLINE, 54)
    middle = vec(.090, .002)

    def sole(out, side):
        def slab(levels, cut=None):
            rows = [[foot_at(*(middle + (q - middle) * k), 0) * (1, 1, 0) + (0, 0, z + .008 * ramp(q[0], .190, .270) * (z > .001)) for q in (ring if cut is None else cut)] for k, z, _ in levels]
            n = len(rows[0])
            flat = np.array(rows).reshape(-1, 3)
            out.grid(rows, B.leg_weights(flat * (1, 1, .2), side), tint=np.array([[t] * n for *_, t in levels]), closed=True)
        dark, edge = (.34, .31, .30), (.70, .62, .55)
        slab([(.02, .012, dark), (.97, .012, dark), (1.0, .014, edge), (1.0, .0235, edge), (.975, .0260, dark), (.90, .0270, dark)])
        heel = ring.copy()
        heel[:, 0] = np.minimum(heel[:, 0], .012)
        slab([(.02, .0, dark), (.97, .0, dark), (.985, .0025, edge), (.985, .0140, edge)], heel)
    sides(cloth, "leather", sole)

    def shin(theta, z, lift=.0022):
        c = lerp(KNEE, ANKLE, np.clip((KNEE[2] - z) / (KNEE[2] - ANKLE[2]), 0, 1)) * (1, 1, 0) + (0, 0, z)
        d = vec(math.sin(theta), -math.cos(theta), 0)
        hit = cast.tree.ray_cast(Vector(c + d * .25), Vector(-d), .25)
        q = np.array(hit[0]) if hit[0] is not None else c + d * .045
        return q + d * lift, d
    turn = np.linspace(-pi, pi, 45)
    paths = []
    for band in bands:
        if len(band) == 3:
            z, lean, width = band
            paths.append(([shin(a, z + lean * a / pi) for a in turn], width))
        else:
            for s in (-1, 1):
                paths.append(([shin(s * a, lerp(band[0], band[1], (a + 2.3) / 4.6), .0034) for a in np.linspace(-2.3, 2.3, 27)], .0110))

    def leather(out, side):
        for path, width in paths:
            P, N = np.array([q for q, _ in path]), np.array([d for _, d in path])
            out.tube(P, width, B.leg_weights(P, side), 8, band_tint, .24, unit(np.cross(np.gradient(P, axis=0), N)), 5)
    sides(cloth, "leather", leather)

    def buckles(out, side):
        for band in bands:
            if len(band) == 3 and band[2] > buckle:
                q, d = shin(.9, band[0] + band[1] * .9 / pi, .0062)
                W = np.repeat(B.leg_weights(q[None], side), 400, 0)
                x = unit(np.cross((0, 0, 1), d))
                ring_ = [q + x * a * band[2] * .9 + vec(0, 0, b * band[2] * .95) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))]
                out.tube(ring_, .0026, W[:5], 5, metal)
    sides(cloth, "metal", buckles)
