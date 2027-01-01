"""Da Orkk as a wizard. Run through scripts/orkk/build.mjs, which unpacks and repacks the game model.

    blender -b --factory-startup -P scripts/orkk/build.py -- WORKDIR DRAFT
"""
import json
import sys
from pathlib import Path

import bpy
import numpy as np

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "kazka")]
import drafts  # noqa: E402
import surface as S  # noqa: E402
from figure import simplify  # noqa: E402

work, draft = Path(sys.argv[-2]), sys.argv[-1]


def read(name, k):
    return np.fromfile(work / f"{name}.{'u32' if name == 'index' else 'f32'}", np.uint32 if name == "index" else np.float32).reshape(-1, k)


def load(path):
    image = bpy.data.images.load(str(path))
    image.colorspace_settings.name = "Non-Color"
    w, h = image.size
    return np.array(image.pixels[:], float).reshape(h, w, 4)[::-1, :, :3]


def save(name, a):
    h, w = a.shape[:2]
    a = np.dstack([a, np.ones((h, w))]) if a.shape[-1] == 3 else a
    image = bpy.data.images.new(name, w, h, alpha=True)
    image.colorspace_settings.name = "Non-Color"
    image.pixels = np.clip(a[::-1], 0, 1).astype(np.float32).ravel()
    image.filepath_raw, image.file_format = str(work / f"{name}.png"), "PNG"
    image.save()


def write(name, **arrays):
    for key, a in arrays.items():
        a = np.ascontiguousarray(a)
        a.astype(np.uint32 if a.dtype.kind in "iu" else np.float32).tofile(work / f"{name}.{key}.bin")


body = S.Body(read)
body.names = json.loads((work / "joints.json").read_text())
style, items, headgear = drafts.tailor(draft, body, simplify)
if headgear:  # The topknot folds away under a hat.
    c = body.p[body.f].mean(1)
    crown = (c[:, 1] > 1.574) | ((c[:, 1] > 1.552) & (c[:, 2] < -.095) & (np.abs(c[:, 0]) < .10))
    body.f = body.f[~crown]
length = lambda a, b: np.linalg.norm(b - a, axis=1)
body.refine(lambda a, b: length(a, b) > .012)
near = lambda p: (p[:, 1] > 1.34) & (np.abs(p[:, 0]) < .17)
body.refine(lambda a, b: (length(a, b) > .034) | (near(a) & near(b) & (length(a, b) > .011)))
body.finish()
joints, weights = body.skin()
write("body", p=body.p, n=body.n, uv=body.uv, j=joints, w=weights, f=body.f)
colour, rough, relief, glow, notes = S.paint(body, S.enlarge(load(work / "body.png"), 2), style)
save("body-colour", colour)
save("body-rough", np.dstack([np.ones_like(rough), rough, np.zeros_like(rough)]))
save("body-relief", relief)
save("body-glow", glow)

counts = {"body": len(body.f)}
for name, bone, mesh, bend in items:
    parts = mesh.finish()
    for material, (p, n, t, f) in parts.items():
        write(f"{name}.{material}", p=p, n=n, c=S.linear(t), f=f)
        if bend is not None:
            w = bend(p)
            order = np.argsort(-w, 1)[:, :4]
            top = np.take_along_axis(w, order, 1)
            write(f"{name}.{material}", j=np.where(top > 0, order, 0), w=top / top.sum(1, keepdims=True))
        counts[f"{name}.{material}"] = len(f)
(work / "parts.json").write_text(json.dumps(dict(parts=list(counts), props=[(name, bone, bend is not None) for name, bone, _, bend in items])))
print("ORKK", counts, "vertices", len(body.p), notes)
