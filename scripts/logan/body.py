"""Logan's torso, hands, legs, bare feet and laced sandals."""
import math

import numpy as np
from mathutils import Vector

import figure as F
import rig as R
from kit import Caster, lerp, pi, ramp, solid_star, tau, torus, unit, vec
from rig import ANKLE, BALL, ELBOW, HIP, KNEE, SHOULDER
from sdf import Field
from store import kept

GOLD, OLDGOLD, SILVER, BRONZE = (.90, .62, .27), (.58, .38, .17), (.74, .75, .78), (.56, .37, .19)
MIRROR = vec(-1, 1, 1)


def trunk(f, at=lambda p: tuple(p), size=1.0, arms=False, puff=0.0, k=.03, neck=True):
    """Broad shoulders over a narrow waist, added to a field whose space is given by `at` and `size`."""
    ball = lambda c, r, blend=0.0: f.add(f.ellipsoid(at(c), tuple(np.array(r) * size)), blend * size)
    limb = lambda a, b, ra, rb, blend: f.add(f.cone(at(a), at(b), ra * size, rb * size), blend * size)
    ball((0, .014, 1.185), (.182, .128, .150))
    ball((0, .012, 1.400), (.158, .106, .190), .08)
    ball((0, .018, 1.640), (.182, .122, .170), .07)
    for s in (-1, 1):
        ball((s * .080, -.062, 1.700), (.095, .044, .070), .07)  # Chest.
        ball((s * .095, .085, 1.680), (.085, .050, .100), .06)  # Shoulder blades.
        limb((s * .03, .026, 1.795), (s * .190, .018, 1.785), .050, .056, .05)
        ball((s * .215, .018, 1.772), (.066, .068, .072), .04)
        if arms:
            limb((s * .214, .018, 1.770), tuple(ELBOW * (s, 1, 1)), .057 + puff, .043 + puff, k)
        limb((s * .012, .045, 1.920), (s * .150, .030, 1.812), .034, .030, .06)
        limb((s * .016, -.050, 1.800), (s * .150, -.024, 1.828), .0085, .0095, .045)
    if neck:
        limb((0, .024, 1.76), (0, .020, 1.95), .056, .050, .035)
    return f


def torso_field(arms=True, puff=0.0, k=.03):
    f = trunk(Field((-.44, -.26, 1.02), (.44, .26, 1.96), .0065), arms=arms, puff=puff, k=k)
    if puff:
        f.d -= puff * .5
    return f


def hand_field():
    f = Field((-.085, -.100, -.215), (.050, .070, .065), .0021)
    f.add(f.path([(0, .002, .062), (0, .002, .012), (.001, .000, -.014)], [.0235, .0205, .0225], .01))
    f.add(f.ellipsoid((.002, -.002, -.050), (.0150, .0385, .0480)), .020)
    f.add(f.ellipsoid((-.0100, -.0230, -.0420), (.0120, .0140, .0270), pitch=.35), .014)  # Ball of the thumb.
    f.add(f.ellipsoid((-.0085, .0220, -.0480), (.0105, .0115, .0300)), .014)
    f.add(f.ellipsoid((.0100, .0210, .0140), (.0065, .0070, .0080)), .012)  # Wrist bone.
    for row, bend in zip(R.FINGERS, R.CURL):
        q, r = R.finger(row, bend), row[4]
        # A finger swells at its joints and narrows between them.
        f.add(f.path([q[0] + (0, 0, .022), q[0]], [r * 1.02, r * 1.05], .002), .009)
        for i in range(3):
            a, b = q[i], q[i + 1]
            thin = r * (.90, .82, .76)[i]
            f.add(f.path([a, lerp(a, b, .45), b - unit(b - a) * (r * .62 if i == 2 else 0)], [r * (1.03, .93, .84)[i], thin, r * (.93, .84, .70)[i]], .002), .0035)
        f.add(f.ellipsoid(tuple(q[0] + (r * .62, 0, .001)), (.0058, .0066, .0074)), .008)  # Knuckle.
        f.add(f.cone(tuple(q[0] + (r * .66, 0, .004)), (.0125, row[1] * .45, -.022), .0020, .0026), .0070)  # Tendon.
        for i in (1, 2):  # Skin gathers over each joint, and folds beneath it.
            back = vec(math.cos(bend * (i - .2)), 0, -math.sin(bend * (i - .2)))
            for o in (-.0022, .0012):
                c = q[i] + back * r * .93 + (0, 0, o)
                f.cut(f.cone(c - (0, .0040, 0), c + (0, .0040, 0), .0003, .0003), .0022)
            c = q[i] - back * r * .90
            f.cut(f.cone(c - (0, .0050, 0), c + (0, .0050, 0), .0004, .0004), .0026)
        tip, d = q[3], unit(q[3] - q[2])
        back = unit(vec(1, 0, 0) - d * d[0])
        c = tip - d * r * .95 + back * r * .80
        f.cut(f.cone(c - d * .0058, c + d * .0040, .0004, .0004), .0020)
    t = R.THUMB
    f.add(f.path([t[0], lerp(t[0], t[1], .6), t[1], lerp(t[1], t[2], .5), t[2], lerp(t[2], t[3], .45), t[3] - unit(t[3] - t[2]) * .006], [.0150, .0120, .0112, .0096, .0102, .0094, .0076], .004), .012)
    for a, b in (((-.0165, -.030, -.030), (-.0165, .010, -.072)), ((-.0165, -.034, -.064), (-.0150, .022, -.060)), ((-.0165, -.030, -.076), (-.0140, .026, -.074))):
        f.cut(f.cone(a, b, .0004, .0004), .0030)  # Lines of the palm.
    return f


def nails(p, tips):
    """How much of a nail covers every point: plates on the backs of the finger tips."""
    out = np.zeros(len(p))
    for tip, d, back, r in tips:
        q = p - (tip - d * r * .75 + back * r * .62)
        side = np.cross(d, back)
        k = np.maximum(np.abs(q @ d) / (r * .82), np.abs(q @ side) / (r * .66))
        out = np.maximum(out, ramp(k, 1.12, .88) * ramp(q @ back, -r * .25, r * .05))
    return out


def arm_field():
    """The bare left arm from under the sleeve to the wrist: elbow bone, and muscle that narrows to the cuff."""
    f = Field(*getattr(R, "ARM_BOX", ((.300, -.090, 1.285), (.720, .130, 1.730))), .0042)
    d, e = unit(R.WRIST - ELBOW), unit(ELBOW - SHOULDER)
    front = unit(vec(0, -1, 0) - d * d[1] * -1)  # Towards the thumb.
    under = unit(np.cross(d, front))
    under = under * (-1 if under[2] > 0 else 1)
    on = lambda t, a=0, b=0: tuple(lerp(ELBOW, R.WRIST, t) + front * a + under * b)
    f.add(f.path([tuple(lerp(SHOULDER, ELBOW, t)) for t in (.45, .72, .93)], [.053, .049, .041], .01))
    f.add(f.cone(tuple(lerp(SHOULDER, ELBOW, .55) + front * .018), tuple(lerp(SHOULDER, ELBOW, .82) + front * .014), .036, .028), .03)  # Biceps.
    f.add(f.path([tuple(ELBOW), on(.30), on(.62), on(.97)], [.0405, .0400, .0335, .0270], .012), .03)
    f.add(f.cone(on(-.06, .020, -.012), on(.42, .016, -.008), .026, .019), .030)  # The long muscle on the thumb's side.
    f.add(f.cone(on(.06, -.006, .018), on(.46, -.002, .010), .027, .018), .030)
    f.add(f.ellipsoid(tuple(ELBOW + (-d + e) * .004 + vec(0, .034, -.006)), (.0150, .0120, .0150)), .022)  # The point of the elbow.
    for a in (-.008, .006):  # Tendons before the cuff.
        f.add(f.cone(on(.45, a, .026), on(.90, a * .6, .021), .0030, .0024), .014)
    return f


def hands(cloth):
    arm_p, arm_f = kept("arm", ("body.py", "rig.py"), lambda: F.simplify(*arm_field().mesh(), 5000))
    tip = ramp(np.linalg.norm(arm_p - ELBOW - (0, .046, -.006), axis=1), .034, .008)
    arm_tint = lerp(np.ones(3), (.90, .82, .80), .8 * tip[:, None])
    p, f = kept("hand", ("body.py", "rig.py"), lambda: F.simplify(*hand_field().mesh(), 6000))
    rows = [(row[0], R.finger(row, bend), row[4]) for row, bend in zip(R.FINGERS, R.CURL)] + [("Thumb", R.THUMB, .0100)]
    gap = np.array([[np.linalg.norm(p - (a + np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)[:, None] * (b - a)), axis=1) for a, b in zip(q, q[1:])] for _, q, _ in rows])
    best = gap.min(1).argmin(0)
    tips, joints = [], np.zeros(len(p))
    for name, q, r in rows:
        d = unit(q[3] - q[2])
        away = vec(1, 0, 0) if name != "Thumb" else unit(vec(.55, -.85, 0))
        tips.append((q[3], d, unit(away - d * (away @ d)), r))
        for i in (0, 1, 2):
            joints = np.maximum(joints, np.exp(-(np.linalg.norm(p - q[i] - tips[-1][2] * r * .8, axis=1) / (r * .95)) ** 2))
    nail = nails(p, tips)
    palm = ramp(p[:, 0], .004, -.010) * ramp(p[:, 2], .030, .0)
    tint = lerp(np.ones(3), (1.12, 1.06, 1.05), palm[:, None])
    tint = tint * lerp(np.ones(3), (.86, .76, .74), .8 * joints[:, None])
    tint = lerp(tint, (1.26, 1.34, 1.42), .80 * nail[:, None])
    fore = ramp(p[:, 2], .000, .034)
    for side, s in (("Left", 1), ("Right", -1)):
        w = np.zeros((len(p), len(F.BONES)))
        for k, (name, q, r) in enumerate(rows):
            on = best == k
            b = [ramp((p - q[i]) @ unit(unit(q[i + 1] - q[i]) + (unit(q[i] - q[i - 1]) if i else 0)), *((-.011, .012) if i == 0 else (-.0065, .0065))) for i in range(3)]
            b[1], b[2] = b[1] * b[0], b[2] * b[1] * b[0]
            for i, v in enumerate((b[0] - b[1], b[1] - b[2], b[2])):
                w[on, R.index(f"{side}{name}{i + 1}")] = v[on]
            w[on, R.index(f"{side}Hand")] = (1 - b[0])[on]
        w *= (1 - fore)[:, None]
        w[:, R.index(f"{side}Twist")] += fore
        cloth["flesh"].add(R.place(p, s), f if s > 0 else [q[::-1] for q in f], w, np.stack([p[:, 1] * 7 + p[:, 0] * 4, p[:, 2] * 7], -1), tint)
        # Forearm, up into the sleeve.
        m = vec(s, 1, 1)
        q = arm_p * m
        along = (arm_p - ELBOW) @ unit(R.WRIST - ELBOW)
        cloth["flesh"].add(q, arm_f if s > 0 else [t[::-1] for t in arm_f], R.arm_weights(q, side), np.stack([arm_p[:, 1] * 7 + along * 2, along * 7], -1), arm_tint)


# --- Feet, for the left side; the right one is its mirror image. ---
OUT = .135
FORWARD, ASIDE, LIFT = vec(math.sin(OUT), -math.cos(OUT), 0), vec(math.cos(OUT), math.sin(OUT), 0), .020
TOES = (((.190, -.034, .024), (.262, -.036, .018), .0200), ((.196, -.006, .023), (.266, -.007, .015), .0142), ((.190, .016, .021), (.254, .016, .014), .0134),
        ((.180, .036, .019), (.238, .038, .013), .0126), ((.166, .054, .017), (.217, .058, .012), .0118))


def foot_at(u, v, z):
    u, v, z = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float), np.asarray(z, float))
    return vec(ANKLE[0], ANKLE[1], LIFT) + u[..., None] * FORWARD + v[..., None] * ASIDE + z[..., None] * vec(0, 0, 1)


def leg_field():
    f = Field((ANKLE[0] - .115, -.285, .010), (ANKLE[0] + .135, .135, .66), .0034)
    at = lambda *q: tuple(foot_at(*q))
    shin = lambda k: lerp(KNEE, ANKLE, k)
    f.add(f.path([shin(-.03), shin(.10), shin(.34), shin(.62), shin(.86), ANKLE + (0, .004, 0)], [.066, .058, .053, .044, .0345, .0350], .03))
    f.add(f.ellipsoid(tuple(shin(.28) + (.012, .030, 0)), (.046, .044, .120)), .04)  # Calf.
    f.add(f.ellipsoid(tuple(shin(.30) + (-.018, .026, .010)), (.036, .040, .105)), .04)
    f.add(f.cone(tuple(shin(.16) + (0, -.046, 0)), tuple(shin(.90) + (0, -.030, 0)), .0095, .0070), .024)  # Shin bone.
    f.add(f.ellipsoid(tuple(KNEE + (0, -.040, .004)), (.040, .026, .044)), .03)
    f.add(f.ellipsoid(at(-.030, .000, .040), (.036, .046, .042)), .03)
    f.add(f.cone(tuple(shin(.84) + (0, .032, 0)), at(-.044, 0, .046), .0120, .0165), .024)  # Achilles tendon.
    f.add(f.cone(at(.012, .000, .070), at(.172, -.012, .026), .0395, .0265), .034)
    f.add(f.cone(at(-.010, .016, .028), at(.160, .040, .016), .0270, .0200), .030)
    f.add(f.ellipsoid(at(.176, -.034, .022), (.0270, .0330, .0230)), .022)
    for v, z in ((-.036, .104), (.038, .092)):
        f.add(f.ellipsoid(at(-.006, v, z), (.0130, .0160, .0170)), .018)
    for i, (a, b, r) in enumerate(TOES):
        bend = vec(.5, .5, .5) * 0 + lerp(vec(*a), vec(*b), .48) + (0, 0, .0035)
        f.add(f.path([at(*(vec(*a) - (.030, 0, -.004))), at(*a), at(*bend), at(*b)], [r * .96, r * .98, r * .90, r * .94], .004), .006)
        f.cut(f.ellipsoid(at(b[0] + .003, b[1], b[2] + r * .96), (r * .62, r * .70, .0014)), .0030)
        f.add(f.cone(at(a[0] - .010, a[1], a[2] + r * .70), at(.050, a[1] * .30, .088), .0022, .0026), .0080)
    f.d = np.maximum(f.d, LIFT + .002 - f.z)
    return f


OUTLINE = np.array([(-.074, 0), (-.066, .024), (-.040, .0375), (.010, .0390), (.070, .0470), (.130, .0620), (.180, .0715), (.214, .0720), (.240, .0560), (.262, .0320),
                    (.280, .0080), (.288, -.0180), (.284, -.0420), (.262, -.0580), (.215, -.0630), (.160, -.0560), (.100, -.0400), (.050, -.0340), (.000, -.0380), (-.042, -.0370), (-.066, -.0240)])


def ring_spline(points, n):
    """A closed, smooth outline through a few points."""
    q = np.concatenate([points[-2:], points, points[:3]])
    t = np.linspace(0, len(points), n, endpoint=False)
    i = t.astype(int)
    u, (a, b, c, d) = (t - i)[:, None], (q[i + 1 + k] for k in range(4))
    return .5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u ** 2 + (3 * b - a - 3 * c + d) * u ** 3)


def sides(cloth, part, build):
    """Build for the left foot and mirror it for the right."""
    for side in ("Left", "Right"):
        build(Mirror(cloth[part], side), side)


class Mirror:
    """Passes geometry through to a mesh, turned over for the right-hand side."""

    def __init__(self, mesh, side):
        self.mesh, self.right = mesh, side == "Right"

    def grid(self, rows, weights, *args, **options):
        rows = np.asarray(rows, float)
        if self.right:
            rows, options["flip"] = rows * MIRROR, not options.get("flip", False)
        self.mesh.grid(rows, weights, *args, **options)

    def add(self, points, faces, *args, **options):
        points = np.asarray(points, float).reshape(-1, 3)
        if self.right:
            points, faces = points * MIRROR, [q[::-1] for q in faces]
        self.mesh.add(points, faces, *args, **options)

    tube, ball = F.Mesh.tube, F.Mesh.ball


def leg_weights(p, side):
    """`p` on the left leg, whichever side it will be on."""
    knee = ramp(p[:, 2], KNEE[2] - .075, KNEE[2] + .075)
    d = p - foot_at(0, 0, 0)
    u = d @ FORWARD
    foot = ramp(p[:, 2] + np.minimum(u, .05) * .35 - np.maximum(u - .08, 0), .160, .085)  # Nothing in front of the instep follows the shin.
    toes = ramp(u, .160, .200) * foot
    return F.blend(len(p), **{f"{side}UpLeg": knee, f"{side}Leg": (1 - knee) * (1 - foot), f"{side}Foot": foot - toes, f"{side}Toes": toes})


def legs(cloth):
    p, f = kept("leg", ("body.py", "rig.py"), lambda: F.simplify(*leg_field().mesh(), 7000))
    cast = Caster(p, f)
    d = p - foot_at(0, 0, 0)
    local = np.stack([d @ FORWARD, d @ ASIDE, d[:, 2]], -1)
    nail = np.zeros(len(p))
    for a, b, r in TOES:
        q = np.abs(local - (b[0] + .003, b[1], b[2] + r * .8)) / (r * .68, r * .68, r * .55)
        nail = np.maximum(nail, ramp(q.max(1), 1.1, .85))
    flush = np.max([np.exp(-(np.linalg.norm(local - lerp(vec(*a), vec(*b), .5) - (0, 0, r), axis=1) / (r * 1.1)) ** 2) for a, b, r in TOES], 0)
    tint = lerp(np.ones(3), (.84, .74, .72), .7 * flush[:, None])
    tint = lerp(tint, (1.24, 1.30, 1.36), .75 * nail[:, None])
    uv = np.stack([np.arctan2(p[:, 0] - ANKLE[0], ANKLE[1] - p[:, 1]) * .4 + local[:, 0] * 3, p[:, 2] * 3.5], -1)

    def skin(out, side):
        out.add(p, f, leg_weights(p, side), uv, tint)
    sides(cloth, "flesh", skin)

    def breeches(out, side):
        """Plain under-robe trousers to below the knee."""
        P = np.array([HIP + (0, 0, .06), lerp(HIP, KNEE, .2), lerp(HIP, KNEE, .5), lerp(HIP, KNEE, .8), KNEE + (0, 0, .045), KNEE + (0, 0, .015), KNEE - (0, 0, .015), KNEE - (0, 0, .045), KNEE - (0, 0, .085), KNEE - (0, 0, .090)])
        out.tube(P, [.086, .090, .080, .074, .078, .080, .079, .074, .069, .060], leg_weights(P, side), 16, (.60, .55, .62), uv_scale=1.1)
    sides(cloth, "cloth", breeches)

    ring = ring_spline(OUTLINE, 54)
    middle = vec(.105, .004)

    def sole(out, side):
        def slab(levels, tint):
            rows = [[foot_at(*(middle + (q - middle) * k), 0) * (1, 1, 0) + (0, 0, z + .010 * ramp(q[0], .190, .285) * (z > .001)) for q in ring] for k, z in levels]
            flat = np.array(rows).reshape(-1, 3)
            out.grid(rows, leg_weights(flat * (1, 1, .2), side), np.stack([np.append(ring, ring[:1], 0) * 4 + (0, .1 * i) for i in range(len(rows))]), np.array([[t] * len(ring) for t in tint]), closed=True)
        dark, edge, top = (.46, .42, .40), (.86, .80, .76), (1.15, 1.05, .98)
        slab([(.02, .0), (.96, .0), (.985, .002), (.985, .010), (.97, .0115), (1.0, .0125), (1.0, .0205), (.985, .0225), (.93, .0230), (.02, .0230)], (dark, dark, dark, edge, dark, edge, edge, top, top, top))
    sides(cloth, "leather", sole)
    straps(cloth, cast)


def straps(cloth, cast):
    """Gladiator lacing: bands over the toes and instep, then crossed up the shin under a row of star coins."""
    axis = ANKLE - KNEE

    def shin(theta, z, lift=.0016):
        """A point on the leg: angle from the front towards the outside."""
        c = lerp(KNEE, ANKLE, np.clip((KNEE[2] - z) / (KNEE[2] - ANKLE[2]), 0, 1)) * (1, 1, 0) + (0, 0, z)
        d = vec(math.sin(theta), -math.cos(theta), 0)
        hit = cast.tree.ray_cast(Vector(c + d * .25), Vector(-d), .25)
        q = np.array(hit[0]) if hit[0] is not None else c + d * .045
        return q + d * lift, d

    def instep(phi, u, lift=.0016, mid=0.0):
        """A point over the foot: angle from straight up towards the outside."""
        c = foot_at(u, mid, .018)
        d = math.sin(phi) * ASIDE + math.cos(phi) * vec(0, 0, 1)
        hit = cast.tree.ray_cast(Vector(c + d * .25), Vector(-d), .25)
        q = np.array(hit[0]) if hit[0] is not None else c + d * .03
        return q + d * lift, d

    bands = []
    span = np.linspace(-1, 1, 23)
    for u, skew, width, mid in ((.176, -.020, .0150, .010), (.128, .010, .0115, .004), (.086, .0, .0105, .002)):
        bands.append(([instep(k * 1.75, u + skew * k, mid=mid) for k in span], width))
    for s in (-1, 1):  # Crossed over the instep.
        bands.append(([instep(s * k * 1.70, lerp(.045, .135, (k + 1) / 2), .0030) for k in span], .0080))
    turn = np.linspace(-pi, pi, 41)
    for z, lean, width in ((.118, .030, .0115), (.158, .012, .0105), (.255, -.006, .0100), (.350, .0, .0100), (.440, .0, .0130)):
        bands.append(([shin(a, z + lean * math.sin(a / 2) ** 2) for a in turn], width))
    for z0, z1 in ((.165, .255), (.260, .350), (.355, .435)):
        for s in (-1, 1):
            bands.append(([shin(s * a, lerp(z0, z1, (a + 1.9) / 3.8), .0030) for a in np.linspace(-1.9, 1.9, 21)], .0072))
    coins = [(*instep(0, .083, .0060), .0150)] + [(*shin(0, z, .0062), r) for z, r in ((.148, .0165), (.212, .0165), (.306, .0155), (.396, .0145))]

    def leather(out, side):
        for path, width in bands:
            P, N = np.array([q for q, _ in path]), np.array([d for _, d in path])
            wide = unit(np.cross(np.gradient(P, axis=0), N))
            out.tube(P, width, leg_weights(P, side), 6, (1.0, .92, .86), .30, wide, 4)
    sides(cloth, "leather", leather)

    def metal(out, side):
        for c, n, r in coins:
            fr = np.array([unit(np.cross((0, 0, 1) if abs(n[2]) < .8 else FORWARD, n)), np.zeros(3), n])
            fr[1] = np.cross(n, fr[0])
            W = leg_weights(c[None], side)
            flat = lambda p: np.repeat(W, len(p), 0)
            a = np.linspace(0, tau, 25)[:-1]
            rows = [c + np.stack([k * r * np.cos(a), k * r * np.sin(a), 0 * a + h], -1) @ fr for k, h in ((1, -.002), (1.02, .0008), (.90, .0022), (.84, .0012), (.02, .0014))]
            q = np.array(rows).reshape(-1, 3)
            out.grid(rows, flat(q), tint=OLDGOLD, closed=True)
            star = Solid()
            solid_star(star, c + fr[2] * .0014, fr, r * .80, "x", h=.0022, tint=GOLD)
            for q, f in star.made:
                out.add(q, f, flat(q), tint=GOLD)
    sides(cloth, "metal", metal)


class Solid:
    """Catches the geometry of a helper that knows nothing about weights."""

    def __init__(self):
        self.made = []

    def add(self, p, f, W, uv=None, tint=None):
        self.made.append((np.asarray(p, float), f))
