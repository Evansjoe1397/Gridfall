"""Generate public/models/tsuru.glb.

blender -b --factory-startup -P scripts/tsuru/make.py -- DESTINATION.glb [--draft] [--no-clips]
Run in a separate background process; it never touches an open Blender session.
Then pack the result: node scripts/kazka/compress.mjs DESTINATION.glb public/models/tsuru.glb
"""
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "kazka"))
sys.path.insert(0, str(HERE))

if not bpy.app.background:
    raise SystemExit("Run this generator in a separate Blender background process.")

import build as KB  # noqa: E402  (Kazka's material, texture and contact-shading helpers)
import body as B  # noqa: E402
import cloth as C  # noqa: E402
import figure as K  # noqa: E402
import paint as P  # noqa: E402

scene = KB.scene


def materials():
    indigo, linen, tail, grip, hair = P.indigo(), P.linen(), P.tail(), P.grip(), P.hair()
    relief = lambda h, k=1.0: KB.halve(C.normal_map(h, k))
    m = KB.material
    return {
        "skin": m("Tsuru skin", rough=.55),
        "mask": m("Tsuru mask", P.porcelain(), rough=.17, two_sided=True),
        "eyes": m("Tsuru eyes", rough=.3, two_sided=True),
        "hair": m("Tsuru hair", hair[0], relief(hair[1], 2.0), .34),
        "linen": m("Tsuru linen", linen[0], relief(linen[1]), .78, two_sided=True),
        "indigo": m("Tsuru indigo", indigo[0], relief(indigo[1]), .70, two_sided=True),
        "tail": m("Tsuru tail silk", tail[0], relief(tail[1]), .55, two_sided=True),
        "silk": m("Tsuru crimson silk", P.silk(), rough=.40, two_sided=True),
        "lacquer": m("Tsuru lacquer", rough=.20, two_sided=True),
        "leather": m("Tsuru leather", rough=.62),
        "gold": m("Tsuru gold", rough=.27, metal=.88),
        "feather": m("Tsuru feather", P.feather(), rough=.52, two_sided=True),
        "blade": m("Tsuru blade", P.steel(), rough=.22, metal=.55),
        "grip": m("Tsuru grip", grip[0], relief(grip[1], 3.0), .58),
    }


def assemble(full=True):
    """Join every material into one skinned mesh."""
    parts = B.build()
    mats = materials()
    names = list(parts)
    points = np.concatenate([np.concatenate(m.p) for m in parts.values()])
    uvs = np.concatenate([np.concatenate(m.uv) for m in parts.values()])
    tints = np.concatenate([np.concatenate(m.tint) for m in parts.values()])
    weights = np.concatenate([np.concatenate(m.w) for m in parts.values()])
    kind = np.concatenate([np.full(m.n, i) for i, m in enumerate(parts.values())])
    faces, slots, start = [], [], 0
    for i, m in enumerate(parts.values()):
        faces += [tuple(k + start for k in f) for f in m.f]
        slots += [i] * len(m.f)
        start += m.n
    mesh = bpy.data.meshes.new("Tsuru")
    mesh.from_pydata(points.tolist(), [], faces)
    for name in names:
        mesh.materials.append(mats[name])
    mesh.polygons.foreach_set("material_index", slots)
    mesh.polygons.foreach_set("use_smooth", [True] * len(faces))
    mesh.update()
    loops = np.empty(len(mesh.loops), int)
    mesh.loops.foreach_get("vertex_index", loops)
    layer = mesh.uv_layers.new(name="UV")
    layer.data.foreach_set("uv", uvs[loops].astype(np.float32).ravel())
    normals = np.empty(len(points) * 3)
    mesh.vertices.foreach_get("normal", normals)
    normals = normals.reshape(-1, 3)
    shade = KB.occlusion(points, normals, BVHTree.FromPolygons(points.tolist(), faces), rays=20, reach=.20) if full else np.ones(len(points))
    amount = {"skin": .55, "mask": .35, "eyes": 0, "hair": .7, "feather": .62, "gold": .5, "blade": .15, "grip": .4, "lacquer": .6, "silk": .65}
    amount = np.array([amount.get(n, .75) for n in names])[kind]
    dark = (1 - shade)[:, None] * amount[:, None] * np.array((.92, 1.0, .88))
    colour = np.ones((len(points), 4), np.float32)
    colour[:, :3] = np.clip(KB.linear(tints) * (1 - np.clip(dark, 0, .90)), 0, 1)
    attribute = mesh.color_attributes.new("Tint", "BYTE_COLOR", "POINT")
    attribute.data.foreach_set("color", colour.ravel())
    mesh.color_attributes.active_color = attribute
    obj = bpy.data.objects.new("Tsuru body", mesh)
    scene.collection.objects.link(obj)

    order = np.argsort(-weights, 1)[:, :4]
    top = np.take_along_axis(weights, order, 1)
    top /= top.sum(1, keepdims=True)
    for b, name in enumerate(K.BONES):
        group = obj.vertex_groups.new(name=name)
        rows, cols = np.nonzero((order == b) & (top > .004))
        for v, w in zip(rows.tolist(), top[rows, cols].tolist()):
            group.add([v], w, "REPLACE")

    rig = bpy.data.armatures.new("Tsuru skeleton")
    arm = bpy.data.objects.new("Tsuru", rig)
    scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for name, (a, b, parent) in B.JOINTS.items():
        bone = rig.edit_bones.new(name)
        bone.head, bone.tail = a, b
        if parent:
            bone.parent = rig.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    obj.parent = arm
    obj.modifiers.new("Skin", "ARMATURE").object = arm
    triangles = sum(len(f) - 2 for f in faces)
    print("TSURU", {n: sum(len(f) - 2 for f in m.f) for n, m in parts.items()}, "triangles", triangles, "vertices", len(points), "bones", len(K.BONES))
    return arm, obj


if __name__ == "__main__":
    destination = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
    figure, _ = assemble("--draft" not in sys.argv)
    if "--no-clips" not in sys.argv:
        import perform
        perform.all_clips(figure)
        for bone in figure.pose.bones:
            bone.rotation_quaternion.identity()
            bone.location = (0, 0, 0)
    scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=str(destination.with_suffix(".blend")))
    bpy.ops.export_scene.gltf(filepath=str(destination), export_format="GLB", export_animation_mode="NLA_TRACKS",
                              export_force_sampling=False, export_frame_range=False, export_yup=True, export_image_format="AUTO",
                              export_vertex_color="ACTIVE", export_normals=True, export_tangents=False,
                              export_cameras=False, export_lights=False, export_extras=False)
    print("EXPORTED", destination, destination.stat().st_size)
