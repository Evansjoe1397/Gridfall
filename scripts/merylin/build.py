"""Generate the raw Starweaver Merylin model; scripts/kazka/compress.mjs packs it for the game.

blender -b --factory-startup -P scripts/merylin/build.py -- DESTINATION.glb [--draft] [--still]
Run in a separate background process; it never touches an open Blender session.
--draft skips contact shading, --still skips the animation clips.
"""
import importlib.util
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
KAZKA = HERE.parent / "kazka"
sys.path[:0] = [str(HERE), str(KAZKA)]
spec = importlib.util.spec_from_file_location("atelier", KAZKA / "build.py")  # Shared materials and baking; also clears the scene.
A = importlib.util.module_from_spec(spec)
spec.loader.exec_module(A)

import figure as F  # noqa: E402
import head as H  # noqa: E402
import sculpt as S  # noqa: E402
import textiles as X  # noqa: E402
import wear as W  # noqa: E402
from form import CHEST  # noqa: E402
from cloth import normal_map  # noqa: E402

scene = bpy.context.scene


def materials():
    n = 1024
    zz, xx = np.mgrid[0:n, 0:n] / (n - 1)
    face = S.paint_face((xx - .5) * .30, (zz - .5) * .30 - .01)
    face[:70] = S.SKIN
    chest = S.paint_chest((xx - .5) * CHEST[0], zz * CHEST[0] + CHEST[1])

    def cloth(name, art, strength, rough, metal=0, two_sided=False, small=True):
        relief = normal_map(art[1], strength)
        return A.material(f"Merylin {name}", art[0], A.halve(relief) if small else relief, rough, metal, two_sided)

    copper = X.hair()
    mats = {
        "skin": A.material("Merylin skin", np.concatenate([face, chest], 1), rough=.50),
        "eyewhite": A.material("Merylin eye whites", rough=.20),
        "iris": A.material("Merylin irises", S.paint_iris(), rough=.10),
        "lash": A.material("Merylin lashes", rough=.7, two_sided=True),
        "hair": cloth("hair", copper, 3.0, .50),
        "silver": cloth("silver hair", (A.halve(X.silver(copper[1])), A.halve(copper[1])), 3.0, .46, small=False),
        "coat": cloth("coat", X.coat(), 1.3, .70),
        "velvet": cloth("velvet", X.starcloth(), 1.3, .72, two_sided=True),
        "sky": A.material("Merylin sky", X.sky()[0], rough=.62),
        "ribbon": cloth("ribbon", X.ribbon(), 1.6, .52, small=False),
        "leather": cloth("leather", X.leather(), 1.6, .52, two_sided=True),
        "steel": cloth("steel", X.steel(), 1.2, .30, .88, True),
        "brass": A.material("Merylin gold", rough=.27, metal=.85, two_sided=True),
        "gem": A.material("Merylin amethyst", rough=.08),
    }
    # The lining and gems hold a faint light of their own.
    tree = mats["sky"].node_tree
    bsdf = tree.nodes["Principled BSDF"]
    tree.links.new(next(k for k in tree.nodes if k.type == "TEX_IMAGE").outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = .55
    bsdf = mats["gem"].node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Emission Color"].default_value, bsdf.inputs["Emission Strength"].default_value = (.30, .03, .85, 1), .7
    return mats


def settle(parts):
    """Lower the whole head, hat and hair crown onto a shorter neck."""
    drop = lambda z: NECK * F.ramp(z, 1.86, 1.985)
    for part in parts.values():
        for p in part.p:
            p[:, 2] -= drop(p[:, 2])
    for name, (a, b, parent) in F.JOINTS.items():
        a, b = (np.array(q, float) - (0, 0, float(drop(np.float64(q[2])))) for q in (a, b))
        F.JOINTS[name] = (a, b, parent)


NECK = .036
SHADE = {"skin": .55, "eyewhite": .10, "iris": 0, "lash": 0, "hair": .80, "silver": .62, "brass": .5, "gem": .1, "sky": .5, "steel": .6}


def assemble():
    """Join every material into one skinned mesh."""
    parts, mats = W.build(), materials()
    settle(parts)
    for uv in parts["skin"].uv:
        uv[:, 0] /= 2  # The face fills the left half of the skin texture, the neckline the right.
    points, uvs, tints, weights = (np.concatenate([np.concatenate(getattr(m, k)) for m in parts.values()]) for k in ("p", "uv", "tint", "w"))
    assert np.isfinite(points).all(), [k for k, m in parts.items() if not np.isfinite(np.concatenate(m.p)).all()]
    names = list(parts)
    kind = np.concatenate([np.full(m.n, i) for i, m in enumerate(parts.values())])
    faces, slots, start = [], [], 0
    for i, m in enumerate(parts.values()):
        whole = [f for f in {frozenset(f): f for f in m.f}.values() if len(set(f)) == len(f)]
        faces += [tuple(k + start for k in f) for f in whole]
        slots += [i] * len(whole)
        start += m.n
    mesh = bpy.data.meshes.new("Merylin")
    mesh.from_pydata(points.tolist(), [], faces)
    for name in names:
        mesh.materials.append(mats[name])
    mesh.polygons.foreach_set("material_index", slots)
    mesh.polygons.foreach_set("use_smooth", [True] * len(faces))
    mesh.update()
    assert not mesh.validate(verbose=True), "the sculpt produced broken faces"
    loops = np.empty(len(mesh.loops), int)
    mesh.loops.foreach_get("vertex_index", loops)
    mesh.uv_layers.new(name="UV").data.foreach_set("uv", uvs[loops].astype(np.float32).ravel())
    normals = np.empty(len(points) * 3)
    mesh.vertices.foreach_get("normal", normals)
    shade = A.occlusion(points, normals.reshape(-1, 3), BVHTree.FromPolygons(points.tolist(), faces)) if A.FULL else np.ones(len(points))
    amount = np.array([SHADE.get(k, .75) for k in names])[kind]
    dark = (1 - shade)[:, None] * amount[:, None] * np.array((.92, 1.0, .92))
    # Open lids are folded into the sockets; their hidden shade must not show in a blink.
    dark[weights[:, [F.BONES.index(k) for k in ("LeftLid", "RightLid")]].sum(1) > .5] = .06
    colour = np.ones((len(points), 4), np.float32)
    colour[:, :3] = np.clip(A.linear(tints) * (1 - np.clip(dark, 0, .90)), 0, 1)
    attribute = mesh.color_attributes.new("Tint", "BYTE_COLOR", "POINT")
    attribute.data.foreach_set("color", colour.ravel())
    mesh.color_attributes.active_color = attribute
    body = bpy.data.objects.new("Merylin body", mesh)
    scene.collection.objects.link(body)

    order = np.argsort(-weights, 1)[:, :4]
    top = np.take_along_axis(weights, order, 1)
    top /= top.sum(1, keepdims=True)
    for b, name in enumerate(F.BONES):
        group = body.vertex_groups.new(name=name)
        rows, cols = np.nonzero((order == b) & (top > .004))
        for v, w in zip(rows.tolist(), top[rows, cols].tolist()):
            group.add([v], w, "REPLACE")

    rig = bpy.data.armatures.new("Merylin skeleton")
    arm = bpy.data.objects.new("Merylin", rig)
    scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for name, (a, b, parent) in F.JOINTS.items():
        bone = rig.edit_bones.new(name)
        bone.head, bone.tail = a, b
        if parent:
            bone.parent = rig.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    body.parent = arm
    body.modifiers.new("Skin", "ARMATURE").object = arm
    print("MERYLIN", {n: sum(len(f) - 2 for f in m.f) for n, m in parts.items()}, "triangles", sum(len(f) - 2 for f in faces),
          "vertices", len(points), "bones", len(F.BONES), "height", points[:, 2].max().round(3))
    return arm, body


if __name__ == "__main__":
    destination = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
    figure, _ = assemble()
    if "--still" not in sys.argv:
        import perform  # noqa: E402
        perform.all_clips(figure)
    for bone in figure.pose.bones:
        bone.rotation_quaternion.identity()
        bone.location = (0, 0, 0)
    scene.frame_set(0)
    bpy.ops.wm.save_as_mainfile(filepath=str(destination.with_suffix(".blend")))
    bpy.ops.export_scene.gltf(filepath=str(destination), export_format="GLB", export_animation_mode="NLA_TRACKS",
                              export_force_sampling=False, export_frame_range=False, export_yup=True, export_image_format="AUTO",
                              export_vertex_color="ACTIVE", export_normals=True, export_tangents=False,
                              export_cameras=False, export_lights=False, export_extras=False)
    print("EXPORTED", destination, destination.stat().st_size)
