"""Finds how each painted head is turned, so 3D props can be drawn from exactly the same angle.

Model points use the game model's bind pose: x to his left, y up, z forward. Painted points are pixels of the
1024 x 1536 originals (512 x 512 for the profile).
"""
import numpy as np

HEAD = dict(eyeR=(-.045, 1.483, .110), eyeL=(.030, 1.481, .108), earR=(-.156, 1.554, -.010), earL=(.139, 1.551, -.005),
            tuskR=(-.055, 1.454, .128), tuskL=(.039, 1.454, .128), band=(-.0075, 1.592, -.045))
WEIGHT = dict(eyeR=4, eyeL=4, earR=1, earL=1, tuskR=1.5, tuskL=1.5, band=1)
PAINTED = {
    "attack": dict(eyeR=(595, 239), eyeL=(659, 233), earR=(481, 157), earL=(709, 145), tuskR=(598, 275), tuskL=(672, 266), band=(583, 104)),
    "attack.shield": dict(eyeR=(572, 241), eyeL=(636, 238), earR=(462, 153), earL=(693, 151), tuskR=(575, 277), tuskL=(647, 268), band=(567, 102)),
    "defend": dict(eyeR=(480, 216), eyeL=(514, 215), earL=(652, 158), tuskR=(465, 246), tuskL=(511, 245), band=(607, 106)),
    "defend.shield": dict(eyeR=(390, 297), eyeL=(427, 293), earL=(546, 222), tuskR=(384, 322), tuskL=(423, 317), band=(477, 176)),
    "profile": dict(eyeR=(226, 171), eyeL=(289, 176), earR=(174, 112), earL=(390, 136), tuskR=(196, 200), tuskL=(263, 210), band=(297, 66)),
}


def turn(yaw, pitch, roll):
    cy, sy, cp, sp, cr, sr = np.cos(yaw), np.sin(yaw), np.cos(pitch), np.sin(pitch), np.cos(roll), np.sin(roll)
    return np.array([(cr, sr, 0), (-sr, cr, 0), (0, 0, 1)]) @ np.array([(1, 0, 0), (0, cp, -sp), (0, sp, cp)]) @ np.array([(cy, 0, sy), (0, 1, 0), (-sy, 0, cy)])


def fit(name):
    """Returns rotation (rows: image right, image up, towards viewer), scale and offset."""
    marks = PAINTED[name]
    P, Q, w = np.array([HEAD[k] for k in marks]), np.array([marks[k] for k in marks], float), np.array([WEIGHT[k] for k in marks], float)
    best = None
    for yaw in np.radians(np.arange(-80, 41, 2.5)):
        for pitch in np.radians(np.arange(-10, 41, 2.5)):
            for roll in np.radians(np.arange(-15, 16, 2.5)):
                R = turn(yaw, pitch, roll)
                a = (P @ R.T)[:, :2] * (1, -1)
                ma, mq = np.average(a, axis=0, weights=w), np.average(Q, axis=0, weights=w)
                s = (w[:, None] * (a - ma) * (Q - mq)).sum() / (w[:, None] * (a - ma) ** 2).sum()
                t = mq - s * ma
                e = (w[:, None] * (s * a + t - Q) ** 2).sum()
                if s > 0 and (best is None or e < best[0]):
                    best = e, R, s, t, np.degrees((yaw, pitch, roll)), np.linalg.norm(s * a + t - Q, axis=1)
    return best


if __name__ == "__main__":
    for name in PAINTED:
        e, R, s, t, angles, miss = fit(name)
        print(name, "yaw/pitch/roll", angles, "scale", round(s), "miss", dict(zip(PAINTED[name], miss.round(1))))
