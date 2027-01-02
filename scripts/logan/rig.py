"""Long Hat Logan's own skeleton and the weights that tie cloth, hair and flesh to it.

World space matches the board: z up, he faces -Y, his left is +X, feet on z = 0. He stands 2.25 units tall
without the hat, which is 7.6 of his heads.

Beside the body the rig carries jaw, brows, lids and eyes, three joints in every finger, collarbones, forearm
twist, toes, ten skirt columns, a five-column cape, three chains of back hair, two front locks, the hat's
crooked tip, the belt charms, and sockets where spells leave his hands.
"""
import math

import numpy as np

import figure as F
from kit import lerp, pi, ramp, tau, unit, vec

HEAD, HS = vec(0, -.012, 2.085), .90
SHOULDER, ELBOW, WRIST = vec(.212, .018, 1.790), vec(.464, .034, 1.530), vec(.684, -.006, 1.314)
HIP, KNEE, ANKLE, BALL, TOE = vec(.098, .012, 1.165), vec(.104, -.006, .640), vec(.106, .034, .108), vec(.124, -.140, .028), vec(.132, -.232, .022)
EYE = vec(.0418, -.0825, .0030)
SKIRT_N, CAPE_N = 10, 5
HEM = .225
CAPE_ANGLES = pi + np.array([-1.22, -.62, 0, .62, 1.22])
HAIR_ANGLES = np.array([1.02, 2.12, pi, tau - 2.12, tau - 1.02])  # Left front, left back, nape, right back, right front.
HAIR = ("LeftLock", "HairL", "HairM", "HairR", "RightLock")
HAIR_Z = (1.985, 1.800, 1.590, 1.350)
HAT, HAT_PITCH = vec(0, .010, 2.122), -.050
# Centre line and radius of the crooked cone. It leans to his right and its tip hangs.
CONE = np.array([(0, 0, 0), (.002, .004, .080), (-.004, .012, .160), (-.022, .020, .238), (-.056, .026, .306), (-.108, .030, .356), (-.172, .030, .376), (-.232, .026, .350), (-.266, .022, .286), (-.278, .020, .212)])
CONE_R = [.1420, .1260, .1090, .0920, .0750, .0590, .0440, .0300, .0180, .0080]
F.SHOULDER, F.ELBOW, F.WRIST, F.HEAD, F.HEAD_SCALE = SHOULDER, ELBOW, WRIST, HEAD, HS

# A man's hand in clay space: palm towards -x, thumb forward (-y), fingers down. Knuckle, splay, segments, radius.
HAND_SCALE = 1.25
FINGERS = (("Index", -.0285, -.13, (.0395, .0240, .0195), .0086), ("Middle", -.0095, -.035, (.0430, .0270, .0205), .0089),
           ("Ring", .0095, .050, (.0400, .0250, .0200), .0085), ("Little", .0270, .160, (.0310, .0190, .0175), .0075))
CURL = (.14, .20, .26, .34)
THUMB = np.array([(-.006, -.022, -.030), (-.016, -.047, -.056), (-.022, -.058, -.086), (-.026, -.058, -.113)])


def knuckle(base):
    return vec(.003 - 2.2 * base * base, base, -.090 + abs(base + .006) * .20)


def finger(row, bend):
    """Joint positions of a finger in clay space."""
    _, base, splay, lengths, _ = row
    p, points, angle = knuckle(base), [knuckle(base)], 0.0
    for i, length in enumerate(lengths):
        angle += bend * (.55 if i == 0 else 1)
        p = p + length * vec(-math.sin(angle), math.sin(splay) * math.cos(angle), -math.cos(angle) * math.cos(splay))
        points.append(p)
    return np.array(points)


def place(p, side=1):
    return F.place_hand(np.atleast_2d(np.asarray(p, float)), side, HAND_SCALE)


def skirt_profile(z):
    """The robe: close over the hips, then wide enough for a deep lunge."""
    t = np.clip((1.42 - np.asarray(z, float)) / 1.20, 0, 1)
    hip, flare = np.sin(np.clip(t / .22, 0, 1) * pi / 2), np.clip((t - .08) / .92, 0, 1) ** 1.12
    return .166 + .040 * hip + .214 * flare, .130 + .044 * hip + .192 * flare, .012 + .040 * t ** 2


def skirt_at(z, a, out=0.0):
    rx, ry, shift = skirt_profile(z)
    return np.stack(np.broadcast_arrays((rx + out) * np.sin(a), shift - (ry + out) * np.cos(a), np.asarray(z, float)), -1)


def cape_profile(z):
    t = np.clip((1.80 - np.asarray(z, float)) / 1.32, 0, 1)
    return .232 + .250 * t ** .9, .128 + .235 * t ** .95, .030 + .075 * t ** 1.4


def cape_at(z, a, out=0.0):
    rx, ry, shift = cape_profile(z)
    return np.stack(np.broadcast_arrays((rx + out) * np.sin(a), shift - (ry + out) * np.cos(a), np.asarray(z, float)), -1)


def hair_at(z, a):
    """Where the hair hangs: round the skull, then over the shoulders."""
    k = ramp(z, 1.99, 1.80)
    rx, ry = lerp(.118, .175, k), lerp(.130, .158, k)
    return np.stack(np.broadcast_arrays(rx * np.sin(a), .010 - ry * np.cos(a), np.asarray(z, float)), -1)


def tilt(p):
    c, s = math.cos(HAT_PITCH), math.sin(HAT_PITCH)
    return HAT + np.asarray(p, float) @ np.array([[1, 0, 0], [0, c, -s], [0, s, c]]).T


CHARMS = {"Charm": (.20, 1.385, .900, .480), "Tassel": (-.72, 1.375, 1.130, .880)}  # Angle, then the height of each joint.


def build_joints():
    F.JOINTS.clear()
    J = F.joint
    J("Hips", (0, .012, 1.175), (0, .012, 1.330))
    J("Spine", (0, .012, 1.330), (0, .014, 1.500), "Hips")
    J("Chest", (0, .014, 1.500), (0, .024, 1.825), "Spine")
    J("Neck", (0, .024, 1.825), (0, .014, 1.985), "Chest")
    J("Head", (0, .014, 1.985), (0, .014, 2.290), "Neck")
    J("Jaw", HEAD + HS * vec(0, .005, -.045), HEAD + HS * vec(0, -.095, -.135), "Head")
    J("Hat", HEAD + (0, -.105, .010), HEAD + (0, -.105, .160), "Head")  # Hinged at the bridge of his nose, so that it can slip over his eyes.
    for i, (a, b) in enumerate(((4, 6), (6, 8), (8, 9)), 1):
        J(f"HatTip{i}", tilt(CONE[a]), tilt(CONE[b]) if i < 3 else tilt(CONE[9]) - (0, 0, .16), f"HatTip{i - 1}" if i > 1 else "Hat")
    for side, s in (("Left", 1), ("Right", -1)):
        m = vec(s, 1, 1)
        eye = HEAD + EYE * m * HS
        J(f"{side}Lid", eye, eye + (0, -.04, 0), "Head")
        J(f"{side}Eye", eye, eye + (0, -.03, 0), "Head")
        J(f"{side}Brow", HEAD + HS * vec(s * .052, -.060, .024), HEAD + HS * vec(s * .018, -.118, .018), "Head")
        J(f"{side}Shoulder", vec(s * .030, .006, 1.800), SHOULDER * m, "Chest")
        J(f"{side}Arm", SHOULDER * m, ELBOW * m, f"{side}Shoulder")
        J(f"{side}ForeArm", ELBOW * m, WRIST * m, f"{side}Arm")
        J(f"{side}Twist", lerp(ELBOW, WRIST, .55) * m, WRIST * m, f"{side}ForeArm")
        d = unit(WRIST - ELBOW)
        J(f"{side}Hand", WRIST * m, (WRIST + d * .11) * m, f"{side}ForeArm")
        for row, bend in zip(FINGERS, CURL):
            q = [place(p, s)[0] for p in finger(row, bend)]
            for i in range(3):
                J(f"{side}{row[0]}{i + 1}", q[i], q[i + 1], f"{side}{row[0]}{i}" if i else f"{side}Hand")
        q = [place(p, s)[0] for p in THUMB]
        for i in range(3):
            J(f"{side}Thumb{i + 1}", q[i], q[i + 1], f"{side}Thumb{i}" if i else f"{side}Hand")
        # Spells start here: a hand's breadth in front of the palm.
        J(f"{side}Palm", place((-.060, -.002, -.070), s)[0], place((-.110, -.002, -.070), s)[0], f"{side}Hand")
        cuff = lerp(SHOULDER, ELBOW, .74) * m
        J(f"{side}Sleeve", cuff, cuff + (s * .020, .010, -.160), f"{side}Arm")
        J(f"{side}UpLeg", HIP * m, KNEE * m, "Hips")
        J(f"{side}Leg", KNEE * m, ANKLE * m, f"{side}UpLeg")
        J(f"{side}Foot", ANKLE * m, BALL * m, f"{side}Leg")
        J(f"{side}Toes", BALL * m, TOE * m, f"{side}Foot")
    for i, a in enumerate(tau * np.arange(SKIRT_N) / SKIRT_N):
        q = [skirt_at(z, a) for z in (1.200, .720, HEM)]
        J(f"Skirt{i}A", q[0], q[1], "Hips")
        J(f"Skirt{i}B", q[1], q[2], f"Skirt{i}A")
    for name, (a, *z) in CHARMS.items():
        q = [skirt_at(h, a, .040) for h in z]
        J(f"{name}1", q[0], q[1], "Hips")
        J(f"{name}2", q[1], q[2], f"{name}1")
    for i, a in enumerate(CAPE_ANGLES):
        q = [cape_at(z, a) for z in (1.740, 1.340, .920, .500)]
        for k in range(3):
            J(f"Cape{i}{'ABC'[k]}", q[k], q[k + 1], f"Cape{i}{'ABC'[k - 1]}" if k else "Chest")
    for name, a in zip(HAIR, HAIR_ANGLES):
        q = [hair_at(z, a) for z in HAIR_Z]
        for k in range(3):
            J(f"{name}{k + 1}", q[k], q[k + 1], f"{name}{k}" if k else "Head")
    F.BONES[:] = F.JOINTS


def index(name):
    return F.BONES.index(name)


def columns(p, angle, around, rows, names, root):
    """Share every vertex between its two nearest columns and the joints above and below it."""
    w = np.zeros((len(p), len(F.BONES)))
    n, at = len(around), np.arange(len(p))
    a = np.mod(angle, tau)
    ring = np.append(around, around[0] + tau)
    a = np.where(a < ring[0], a + tau, a)
    i0 = np.clip(np.searchsorted(ring, a, "right") - 1, 0, n - 1)
    t = ramp(a, ring[i0], ring[i0 + 1])
    c = F.chain(p[:, 2], rows)
    w[:, index(root)] = c[rows[0][0]]
    for i, share in ((i0, 1 - t), ((i0 + 1) % n, t)):
        for part, _ in rows[1:]:
            ids = np.array([index(names(k, part)) for k in range(n)])
            w[at, ids[i]] += share * c[part]
    return w


def skirt_weights(p):
    a = np.arctan2(p[:, 0], skirt_profile(p[:, 2])[2] - p[:, 1])
    return columns(p, a, tau * np.arange(SKIRT_N) / SKIRT_N, [("Hips", 1.290), ("A", 1.020), ("B", .440)], lambda i, k: f"Skirt{i}{k}", "Hips")


def cape_weights(p):
    a = np.clip(np.mod(np.arctan2(p[:, 0], cape_profile(p[:, 2])[2] - p[:, 1]), tau), CAPE_ANGLES[0], CAPE_ANGLES[-1] - 1e-6)
    return columns(p, a, CAPE_ANGLES, [("Chest", 1.700), ("A", 1.500), ("B", 1.120), ("C", .700)], lambda i, k: f"Cape{i}{k}", "Chest")


def hair_weights(p):
    a = np.arctan2(p[:, 0], .010 - p[:, 1])
    return columns(p, a, HAIR_ANGLES, [("Head", 2.020), ("1", 1.880), ("2", 1.690), ("3", 1.470)], lambda i, k: HAIR[i] + k, "Head")


def torso_weights(p):
    z, x = p[:, 2], np.abs(p[:, 0])
    c = F.chain(z, [("Neck", 1.950), ("Chest", 1.690), ("Spine", 1.430), ("Hips", 1.260)])
    arm = ramp(x + (1.79 - z) * .25, .150, .262) * ramp(z, 1.50, 1.64)
    cap = ramp(x, .060, .170) * ramp(z, 1.68, 1.80) * (1 - arm) * .8
    c = {k: v * (1 - arm) * (1 - cap) for k, v in c.items()}
    left = p[:, 0] > 0
    return F.blend(len(p), **c, LeftArm=arm * left, RightArm=arm * ~left, LeftShoulder=cap * left, RightShoulder=cap * ~left)


def arm_weights(p, side):
    """From the collarbone to the wrist, by distance along the limb."""
    m = vec(1 if side == "Left" else -1, 1, 1)
    a, b, c = SHOULDER * m, ELBOW * m, WRIST * m
    up = (p - a) @ (b - a) / ((b - a) @ (b - a))
    low = (p - b) @ (c - b) / ((c - b) @ (c - b))
    d = unit(unit(c - b) + unit(b - a))
    fore = ramp((p - b) @ d, -.050, .050)
    top, twist = ramp(up, .16, -.10) * (1 - fore), ramp(low, .30, .85) * fore
    return F.blend(len(p), **{f"{side}Shoulder": top * .55, f"{side}Arm": (1 - fore) - top * .55, f"{side}ForeArm": fore - twist, f"{side}Twist": twist})
