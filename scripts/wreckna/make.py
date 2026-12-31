"""Generate the raw GLB for public/models/wreckna.glb.

blender -b --factory-startup -P scripts/wreckna/make.py -- RAW.glb [--draft] [--still] [--only=Hover,Hex]
node scripts/kazka/compress.mjs RAW.glb public/models/wreckna.glb
Run in a separate background process; it never touches an open Blender session.
"""
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
HERE = Path(__file__).parent
sys.path[:0] = [str(HERE), str(HERE.parent / "kazka")]
import build as B  # noqa: E402  (Kazka's material and baking helpers; clears the scene)
import fabric as P  # noqa: E402
import figure as K  # noqa: E402
import lich as L  # noqa: E402

GEAR = {"wisdom": "Wisdom", "ritual": "Ritual", "might": "Might"}


def glow(mat, colour, strength):
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Emission Color"].default_value = (*B.linear(np.array(colour)), 1)
    bsdf.inputs["Emission Strength"].default_value = strength
    return mat


def materials():
    relief = lambda h, k: B.halve(P.normal_map(h, k))
    velvet, brocade, tabard, bone, metal, pages = P.velvet(), P.brocade(), P.tabard(), P.bone(), P.metal(), P.pages()
    plate = relief(metal[1], 2.2)
    alloy = lambda name, rough=.40, metallic=.72: B.material(name, metal[0], plate, rough, metallic, True, .7)
    return {
        "bone": B.material("Wreckna bone", bone[0], relief(bone[1], 1.6), .62),
        "soul": glow(B.material("Wreckna soulfire", rough=.3), (.30, .74, 1.0), 2.4),
        "velvet": B.material("Wreckna velvet", velvet[0], relief(velvet[1], 1.1), .80, two_sided=True),
        "shroud": B.material("Wreckna shroud", rough=.88, two_sided=True),
        "tabard": B.material("Wreckna tabard", tabard[0], relief(tabard[1], 1.1), .62, two_sided=True),
        "metal": alloy("Wreckna bronze", .46, .62),
        "bare": alloy("Wreckna bare shoulder", .46, .62),
        "reliquary": glow(B.material("Wreckna reliquary", rough=.12, metal=.1), (.10, .48, .95), 1.0),
        "page": B.material("Wreckna pages", pages[0], rough=.82, two_sided=True),
        "wisdom": alloy("Wisdom steel", .32, .74),
        "wisdomgold": alloy("Wisdom gold", .30, .80),
        "wisdomfire": glow(B.material("Wisdom fire", rough=.12), (.16, .62, 1.0), 1.8),
        "ritual": B.material("Ritual brocade", brocade[0], relief(brocade[1], 1.2), .48, .22, True),
        "rituallining": B.material("Ritual lining", rough=.55, two_sided=True),
        "ritualgold": alloy("Ritual gold", .30, .80),
        "ritualfire": glow(B.material("Ritual fire", rough=.12), (1.0, .66, .16), 1.8),
        "might": alloy("Might enamel", .28, .45),
        "mightgold": alloy("Might gold", .30, .80),
        "mightfire": glow(B.material("Might fire", rough=.12), (1.0, .10, .06), 2.0),
    }


# Glowing and untextured parts carry their colour per vertex.
FLAT = {"soul": (.55, .86, 1.0), "reliquary": (.10, .42, .80), "wisdomfire": (.30, .72, 1.0), "ritualfire": (1.0, .70, .22), "mightfire": (1.0, .16, .10), "shroud": (.115, .082, .150)}
SHADE = {"soul": 0, "wisdomfire": 0, "ritualfire": 0, "mightfire": 0, "reliquary": .2, "bone": .95, "page": .4, "shroud": .5}


def assemble():
    parts = {k: m for k, m in L.build().items() if m.n}
    mats = materials()
    stack = lambda key: np.concatenate([np.concatenate(getattr(m, key)) for m in parts.values()])
    points, uvs, tints, weights = stack("p"), stack("uv"), stack("tint"), stack("w")
    names = list(parts)
    kind = np.concatenate([np.full(m.n, i) for i, m in enumerate(parts.values())])
    for name, dye in FLAT.items():
        tints[kind == names.index(name)] *= dye
    faces, slots, start = [], [], 0
    for i, m in enumerate(parts.values()):
        faces += [tuple(k + start for k in f) for f in m.f]
        slots += [i] * len(m.f)
        start += m.n
    mesh = bpy.data.meshes.new("Wreckna")
    mesh.from_pydata(points.tolist(), [], faces)
    for name in names:
        mesh.materials.append(mats[name])
    mesh.polygons.foreach_set("material_index", slots)
    mesh.polygons.foreach_set("use_smooth", [names[i] not in ("reliquary", "wisdom") for i in slots])
    mesh.update()
    loops = np.empty(len(mesh.loops), int)
    mesh.loops.foreach_get("vertex_index", loops)
    mesh.uv_layers.new(name="UV").data.foreach_set("uv", uvs[loops].astype(np.float32).ravel())
    normals = np.empty(len(points) * 3)
    mesh.vertices.foreach_get("normal", normals)
    normals = normals.reshape(-1, 3)
    shade = np.ones(len(points))
    if B.FULL:
        # Regalia comes and goes, so it never darkens what is underneath it.
        base = [f for f, s in zip(faces, slots) if not names[s].startswith(tuple(GEAR)) and names[s] != "bare"]
        solid = BVHTree.FromPolygons(points.tolist(), base)
        everything = BVHTree.FromPolygons(points.tolist(), faces)
        gear = np.array([n.startswith(tuple(GEAR)) or n == "bare" for n in names])[kind]
        for mask, tree in ((~gear, solid), (gear, everything)):
            shade[mask] = B.occlusion(points[mask], normals[mask], tree)
    amount = np.array([SHADE.get(n, .85) for n in names])[kind]
    dark = (1 - shade)[:, None] * amount[:, None] * np.array((1.0, 1.0, .90))
    colour = np.ones((len(points), 4), np.float32)
    colour[:, :3] = np.clip(B.linear(tints) * (1 - np.clip(dark, 0, .94)), 0, 1)
    attribute = mesh.color_attributes.new("Tint", "BYTE_COLOR", "POINT")
    attribute.data.foreach_set("color", colour.ravel())
    mesh.color_attributes.active_color = attribute
    body = bpy.data.objects.new("Wreckna body", mesh)
    B.scene.collection.objects.link(body)

    order = np.argsort(-weights, 1)[:, :4]
    top = np.take_along_axis(weights, order, 1)
    top /= top.sum(1, keepdims=True)
    for b, name in enumerate(L.BONES):
        group = body.vertex_groups.new(name=name)
        rows, cols = np.nonzero((order == b) & (top > .004))
        for v, w in zip(rows.tolist(), top[rows, cols].tolist()):
            group.add([v], w, "REPLACE")
    rig = bpy.data.armatures.new("Wreckna skeleton")
    arm = bpy.data.objects.new("Wreckna", rig)
    B.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for name, (a, b, parent) in L.JOINTS.items():
        bone = rig.edit_bones.new(name)
        bone.head, bone.tail = a, b
        if parent:
            bone.parent = rig.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    body.parent = arm
    body.modifiers.new("Skin", "ARMATURE").object = arm
    print("WRECKNA", {n: sum(len(f) - 2 for f in m.f) for n, m in parts.items()}, "triangles", sum(len(f) - 2 for f in faces), "vertices", len(points), "bones", len(L.BONES))
    return arm


if __name__ == "__main__":
    destination = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
    figure = assemble()
    if "--still" not in sys.argv:
        import perform  # noqa: E402
        perform.ONLY = next((a[7:].split(",") for a in sys.argv if a.startswith("--only=")), None)
        perform.all_clips(figure)
    for bone in figure.pose.bones:
        bone.rotation_quaternion.identity()
        bone.location = (0, 0, 0)
    B.scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=str(destination.with_suffix(".blend")))
    if B.FULL and "--still" not in sys.argv:  # Drafts stop at the .blend file.
        bpy.ops.export_scene.gltf(filepath=str(destination), export_format="GLB", export_animation_mode="NLA_TRACKS",
                                  export_force_sampling=False, export_frame_range=False, export_yup=True, export_image_format="AUTO",
                                  export_vertex_color="ACTIVE", export_normals=True, export_tangents=False,
                                  export_cameras=False, export_lights=False, export_extras=False)
        print("EXPORTED", destination, destination.stat().st_size)
