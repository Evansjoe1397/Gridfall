"""The part of the skeleton every man shares: body, face, fifteen finger joints a hand, and the robe's columns."""
import numpy as np

from kit import lerp, tau, unit, vec


def body(R):
    F, J, HEAD, HS = R.F, R.F.joint, R.HEAD, R.HS
    F.JOINTS.clear()
    J("Hips", (0, .012, 1.175), (0, .012, 1.330))
    J("Spine", (0, .012, 1.330), (0, .014, 1.500), "Hips")
    J("Chest", (0, .014, 1.500), (0, .024, 1.825), "Spine")
    J("Neck", (0, .024, 1.825), (0, .014, 1.985), "Chest")
    J("Head", (0, .014, 1.985), (0, .014, 2.290), "Neck")
    J("Jaw", HEAD + HS * vec(0, .005, -.045), HEAD + HS * vec(0, -.095, -.135), "Head")
    J("Hat", HEAD + R.HAT_HINGE, HEAD + R.HAT_HINGE + vec(0, 0, .150), "Head")
    for side, s in (("Left", 1), ("Right", -1)):
        m = vec(s, 1, 1)
        eye = HEAD + R.EYE * m * HS
        J(f"{side}Lid", eye, eye + (0, -.04, 0), "Head")
        J(f"{side}Eye", eye, eye + (0, -.03, 0), "Head")
        J(f"{side}Brow", HEAD + HS * vec(s * .052, -.060, .024), HEAD + HS * vec(s * .018, -.118, .018), "Head")
        J(f"{side}Shoulder", vec(s * .030, .006, 1.800), R.SHOULDER * m, "Chest")
        J(f"{side}Arm", R.SHOULDER * m, R.ELBOW * m, f"{side}Shoulder")
        J(f"{side}ForeArm", R.ELBOW * m, R.WRIST * m, f"{side}Arm")
        J(f"{side}Twist", lerp(R.ELBOW, R.WRIST, .55) * m, R.WRIST * m, f"{side}ForeArm")
        d = unit(R.WRIST - R.ELBOW)
        J(f"{side}Hand", R.WRIST * m, (R.WRIST + d * .11) * m, f"{side}ForeArm")
        for row, bend in zip(R.FINGERS, R.CURL):
            q = [R.place(p, s)[0] for p in R.finger(row, bend)]
            for i in range(3):
                J(f"{side}{row[0]}{i + 1}", q[i], q[i + 1], f"{side}{row[0]}{i}" if i else f"{side}Hand")
        q = [R.place(p, s)[0] for p in R.THUMB]
        for i in range(3):
            J(f"{side}Thumb{i + 1}", q[i], q[i + 1], f"{side}Thumb{i}" if i else f"{side}Hand")
        J(f"{side}Palm", R.place((-.060, -.002, -.070), s)[0], R.place((-.110, -.002, -.070), s)[0], f"{side}Hand")
        cuff = lerp(R.ELBOW, R.WRIST, R.CUFF_AT) * m
        J(f"{side}Sleeve", cuff, cuff + vec(s * .010, .012, -R.CUFF_DROP * .5), f"{side}ForeArm")
        J(f"{side}SleeveTip", cuff + vec(s * .010, .012, -R.CUFF_DROP * .5), cuff + vec(s * .012, .020, -R.CUFF_DROP), f"{side}Sleeve")
        J(f"{side}UpLeg", R.HIP * m, R.KNEE * m, "Hips")
        J(f"{side}Leg", R.KNEE * m, R.ANKLE * m, f"{side}UpLeg")
        J(f"{side}Foot", R.ANKLE * m, R.BALL * m, f"{side}Leg")
        J(f"{side}Toes", R.BALL * m, R.TOE * m, f"{side}Foot")
    for i, a in enumerate(tau * np.arange(R.SKIRT_N) / R.SKIRT_N):
        q = [R.skirt_at(z, a) for z in (1.200, R.SKIRT_MID, R.HEM)]
        J(f"Skirt{i}A", q[0], q[1], "Hips")
        J(f"Skirt{i}B", q[1], q[2], f"Skirt{i}A")
    for name, (a, *z) in R.CHARMS.items():
        q = [R.skirt_at(h, a, R.CHARM_OUT) for h in z]
        J(f"{name}1", q[0], q[1], "Hips")
        J(f"{name}2", q[1], q[2], f"{name}1")


def staff(R, name, hand, low, high, grip=(-.0285, 0, -.080)):
    """A bone for what he holds, lying across the palm: its tail points past the thumb."""
    s = 1 if hand == "Left" else -1
    at = R.place(grip, s)[0]
    way = unit(R.place(np.array(grip) - (0, .05, 0), s)[0] - at)
    R.F.joint(name, at, at + way * .20, f"{hand}Hand")
    return at, way
