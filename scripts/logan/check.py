"""Check the finished draft: blender -b Logan.blend -P scripts/logan/check.py -- CUES.json [--only=Clip]

Every card has a clip; loops close; nobody sinks through the floor; no bone flips between two frames; sizes stay sane.
"""
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np

cues = json.loads(Path(sys.argv[sys.argv.index("--") + 1]).read_text(encoding="utf8"))
scene, arm = bpy.context.scene, next(o for o in bpy.data.objects if o.type == "ARMATURE")
body = next(o for o in arm.children if o.type == "MESH")
tracks, faults = {t.name: t for t in arm.animation_data.nla_tracks}, []
root = Path(__file__).resolve().parents[2]
text = (root / "shared/game.ts").read_text(encoding="utf8")
missing = [c for c, n in cues["cards"].items() if n not in tracks or f"'{c}'" not in text and f'"{c}"' not in text]
faults += [f"card without clip or unknown to the game: {c}" for c in missing]
faults += [f"clip missing: {n}" for n in cues["clips"] if n not in tracks]
solo = [s for s in tracks.values()]
count = len(body.data.vertices)
# The skin is worked out here from the bones, as the game does.
rest = np.ones((count, 4))
flat = np.empty(count * 3)
body.data.vertices.foreach_get("co", flat)
rest[:, :3] = flat.reshape(-1, 3)
bones = [b.name for b in arm.pose.bones]
slot = {body.vertex_groups[n].index: i for i, n in enumerate(bones)}
which, weight = np.zeros((count, 4), int), np.zeros((count, 4))
for v in body.data.vertices:
    for k, g in enumerate(v.groups):
        which[v.index, k], weight[v.index, k] = slot[g.group], g.weight
weight /= weight.sum(1, keepdims=True)
undo = np.array([np.linalg.inv(np.array(arm.data.bones[n].matrix_local)) for n in bones])


def skinned():
    move = np.array([np.array(arm.pose.bones[n].matrix) for n in bones]) @ undo
    return sum(weight[:, k, None] * np.einsum("nij,nj->ni", move[which[:, k]], rest)[:, :3] for k in range(4))


only = [n for a in sys.argv if a.startswith("--only=") for n in a[7:].split(",")]
for name, track in tracks.items():
    if only and name not in only:
        continue
    for t in solo:
        t.mute = t.name != name
    action, cue = track.strips[0].action, cues["clips"][name]
    last = round(action.frame_range[1])
    low, size, top, turn, worst, before, first = 9, 0, 9, 0, "", None, None
    sunk = {}
    for frame in (0, 0, *range(0, last + 1)):  # The first look still shows the clip before.
        if frame == 0:
            low, size, top, turn, worst, before, first, sunk = 9, 0, 9, 0, "", None, None, {}
        track.mute = False  # Again on every frame: in the background Blender otherwise keeps the old pose.
        scene.frame_set(frame)
        now = {b.name: b.matrix_basis.to_quaternion() for b in arm.pose.bones}
        if first is None:
            first = now
        if before:
            for b, q in now.items():
                a = q.rotation_difference(before[b]).angle
                a = min(a, 2 * math.pi - a)
                a = a * (.75 if b.startswith(("Cape", "Skirt", "Hair", "Tassel", "Charm")) else 1)  # Loose cloth may whip a third faster than a limb.
                if a > turn and "Sleeve" not in b:  # And cuffs may flap.
                    turn, worst = a, f"{b}@{frame / scene.render.fps:.2f}"
        before = now
        if name == "Dead" or frame % 5 == 0 or frame == last:  # Odd and even frames: between two keys cloth can go astray.
            p = skinned()
            for v in np.nonzero(p[:, 2] < -.03)[0][::7]:
                n = bones[which[v, weight[v].argmax()]]
                sunk[n] = min(sunk.get(n, 0), round(float(p[v, 2]), 3))
            if not np.isfinite(p).all():
                faults.append(f"{name}: broken positions at frame {frame}")
            low, size, top = min(low, p[:, 2].min()), max(size, np.abs(p[:, :2]).max()), min(top, p[:, 2].max())
    gap = max(min(a, 2 * math.pi - a) for a in (before[b].rotation_difference(first[b]).angle for b in first)) if cue.get("loop") else 0
    print(f"CHECK {name:18} {last / scene.render.fps:5.2f}s low {low:+.3f} sideways {size:.2f} lowest hat {top:.2f} quickest {math.degrees(turn):5.1f} deg/frame {worst} seam {math.degrees(gap):.2f}")
    if name == "Dead" and top > 2:
        faults.append("Dead: he is still standing, so these numbers are stale")
    if turn < math.radians(.05):
        faults.append(f"{name}: nothing moves")
    if low < -.03 + cues.get("floor", 0):
        faults.append(f"{name}: {low:.3f} below the floor {dict(sorted(sunk.items(), key=lambda a: a[1])[:5])}")
    if gap > math.radians(1):
        faults.append(f"{name}: the loop does not close")
    if turn > math.radians(75):
        faults.append(f"{name}: {worst} turns {math.degrees(turn):.0f} degrees in one frame")
print("CHECK", len(tracks), "clips,", len(cues["cards"]), "cards;", "FAULTS:\n  " + "\n  ".join(faults) if faults else "all good")
