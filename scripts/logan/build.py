"""Generate the raw draft of Long Hat Logan: own rig, own body, own clips.

blender -b --factory-startup -P scripts/logan/build.py -- DESTINATION.glb [--draft] [--still] [--clips=Idle,Blink]
Run in a separate background process; it never touches an open Blender session.
--draft skips contact shading, --still skips the animation clips.
scripts/logan/pack.mjs then compresses the result.
"""
import importlib.util
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
DESTINATION = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
sys.path[:0] = [str(HERE)] + [str(HERE.parent / k) for k in ("kazka", "merylin", "looks", "orkk")]
spec = importlib.util.spec_from_file_location("atelier", HERE.parent / "kazka" / "build.py")  # Shared materials and baking; also clears the scene.
A = importlib.util.module_from_spec(spec)
spec.loader.exec_module(A)

import figure as F  # noqa: E402
import rig as R  # noqa: E402
import attire as C  # noqa: E402
import body as B  # noqa: E402
import mane as M  # noqa: E402
import visage as V  # noqa: E402
import weave as X  # noqa: E402
from cloth import normal_map  # noqa: E402
from kit import Caster, Cloth  # noqa: E402
from store import kept  # noqa: E402

scene = bpy.context.scene
# These textures are painted brighter than the real thing, so that tints can also lighten.
GAIN = {"flesh": 1.35, "leather": 2.05}
SHADE = {"skin": .50, "flesh": .62, "eye": 0, "hair": .55, "metal": .55, "silver": .60, "gem": .1}
PARTS = ("skin", "flesh", "eye", "hair", "robe", "cloth", "ribbon", "leather", "silver", "metal", "gem")


def hair_material():
    colour, relief = kept("hair", ("mane.py",), M.strands)
    mat = A.material("Logan hair", colour[..., :3], relief[..., :3], .46, two_sided=True)
    tree = mat.node_tree
    node = next(n for n in tree.nodes if n.type == "TEX_IMAGE" and not n.image.name.endswith("relief"))
    h, w = colour.shape[:2]
    img = bpy.data.images.new("Logan hair", w, h, alpha=True)
    img.alpha_mode = "CHANNEL_PACKED"
    img.pixels.foreach_set(colour.astype(np.float32).ravel())
    img.pack()
    node.image = img
    cut = tree.nodes.new("ShaderNodeMath")  # Crisp strands: pack.mjs writes the same cut-off.
    cut.operation, cut.inputs[1].default_value = "GREATER_THAN", .42
    tree.links.new(node.outputs["Alpha"], cut.inputs[0])
    tree.links.new(cut.outputs[0], tree.nodes["Principled BSDF"].inputs["Alpha"])
    return mat


def materials(face):
    skin, pores = face.art

    def textured(name, art, strength, rough, metal=0, two_sided=False, small=True):
        relief = normal_map(art[1], strength)
        return A.material(f"Logan {name}", art[0], A.halve(relief) if small else relief, rough, metal, two_sided)
    mats = {
        "skin": A.material("Logan skin", skin, A.halve(pores), rough=.52),
        "flesh": textured("hands and feet", X.flesh(np.clip(V.SKIN * GAIN["flesh"], 0, 1)), 1.6, .54, small=False),
        "eye": A.material("Logan eyes", rough=.3),
        "hair": hair_material(),
        "robe": textured("robe", X.robe(), 1.5, .80, two_sided=True),
        "cloth": textured("cloth", X.cloth(), 1.5, .80, two_sided=True),
        "ribbon": textured("borders", X.ribbon(), 1.8, .58, two_sided=True, small=False),
        "leather": textured("leather", X.leather(), 1.6, .58, two_sided=True, small=False),
        "silver": textured("engraved silver", X.silver(), 2.6, .34, .80, True, small=False),
        "metal": A.material("Logan metal", rough=.30, metal=.85, two_sided=True),
        "gem": A.material("Logan gems", rough=.08),
    }
    for name, colour, power in (("eye", (.42, .45, .72, 1), .42), ("gem", (.30, .05, .70, 1), .35)):
        bsdf = mats[name].node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Emission Color"].default_value, bsdf.inputs["Emission Strength"].default_value = colour, power
    return mats


def figure():
    R.build_joints()
    cloth = {k: Cloth() for k in PARTS}
    face = V.Face()
    face.build(cloth)
    B.hands(cloth)
    B.legs(cloth)
    C.skirt(cloth)
    chest = C.bodice(cloth)
    C.belt(cloth)
    back = C.cape(cloth)
    wrap = C.shawl(cloth)
    for side in ("Left", "Right"):
        C.sleeve(cloth, side)
        C.cuff(cloth, side)
    C.hat(cloth)
    C.jewels(cloth, Caster(*B.torso_field(arms=False).mesh()))
    C.rings(cloth)
    M.build(cloth, [(q.P, M.grid_faces(*q.P.shape[:2])) for q in (chest, wrap, back)])
    return cloth, face


def assemble():
    """Join every material into one skinned mesh."""
    parts, face = figure()
    mats = materials(face)
    points, uvs, tints, weights = (np.concatenate([np.concatenate(getattr(m, k)) for m in parts.values()]) for k in ("p", "uv", "tint", "w"))
    bad = [k for k, m in parts.items() if not np.isfinite(np.concatenate(m.p)).all()]
    assert not bad, bad
    names = list(parts)
    kind = np.concatenate([np.full(m.n, i) for i, m in enumerate(parts.values())])
    for name, gain in GAIN.items():
        tints[kind == names.index(name)] /= gain
    faces, slots, start = [], [], 0
    for i, m in enumerate(parts.values()):
        whole = [f for f in {frozenset(f): f for f in m.f}.values() if len(set(f)) == len(f)]
        faces += [tuple(k + start for k in f) for f in whole]
        slots += [i] * len(whole)
        start += m.n
    mesh = bpy.data.meshes.new("Logan")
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
    solid = [f for f, k in zip(faces, slots) if names[k] != "hair"]  # Strand cards are mostly air: they cast no shade.
    shade = A.occlusion(points, normals.reshape(-1, 3), BVHTree.FromPolygons(points.tolist(), solid), 14) if A.FULL else np.ones(len(points))
    amount = np.array([SHADE.get(k, .75) for k in names])[kind]
    dark = (1 - shade)[:, None] * amount[:, None] * np.array((.94, 1.0, .94))
    dark[weights[:, [R.index(k) for k in ("LeftLid", "RightLid")]].sum(1) > .5] = .06  # Folded into the sockets; that shade must not show in a blink.
    colour = np.ones((len(points), 4), np.float32)
    colour[:, :3] = np.clip(A.linear(tints) * (1 - np.clip(dark, 0, .90)), 0, 1)
    attribute = mesh.color_attributes.new("Tint", "BYTE_COLOR", "POINT")
    attribute.data.foreach_set("color", colour.ravel())
    mesh.color_attributes.active_color = attribute
    thing = bpy.data.objects.new("Logan body", mesh)
    scene.collection.objects.link(thing)

    order = np.argsort(-weights, 1)[:, :4]
    top = np.take_along_axis(weights, order, 1)
    top /= top.sum(1, keepdims=True)
    for b, name in enumerate(F.BONES):
        group = thing.vertex_groups.new(name=name)
        rows, cols = np.nonzero((order == b) & (top > .004))
        for v, w in zip(rows.tolist(), top[rows, cols].tolist()):
            group.add([v], w, "REPLACE")

    rig = bpy.data.armatures.new("Logan skeleton")
    arm = bpy.data.objects.new("Logan", rig)
    scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for name, (a, b, parent) in F.JOINTS.items():
        bone = rig.edit_bones.new(name)
        bone.head, bone.tail = a, b
        if parent:
            bone.parent = rig.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    thing.parent = arm
    thing.modifiers.new("Skin", "ARMATURE").object = arm
    print("LOGAN", {n: sum(len(f) - 2 for f in m.f) for n, m in parts.items()}, "triangles", sum(len(f) - 2 for f in faces),
          "vertices", len(points), "bones", len(F.BONES), "height", points[:, 2].max().round(3))
    return arm


if __name__ == "__main__":
    arm = assemble()
    if "--still" not in sys.argv:
        import act  # noqa: E402
        act.all_clips(arm, DESTINATION.with_suffix(".json"))
    for bone in arm.pose.bones:
        bone.rotation_quaternion.identity()
        bone.location = (0, 0, 0)
    scene.frame_set(0)
    bpy.ops.wm.save_as_mainfile(filepath=str(DESTINATION.with_suffix(".blend")))
    if "--still" in sys.argv:
        raise SystemExit
    bpy.ops.export_scene.gltf(filepath=str(DESTINATION), export_format="GLB", export_animation_mode="NLA_TRACKS",
                              export_force_sampling=False, export_frame_range=False, export_yup=True, export_image_format="AUTO",
                              export_vertex_color="ACTIVE", export_normals=True, export_tangents=False,
                              export_cameras=False, export_lights=False, export_extras=False)
    print("EXPORTED", DESTINATION, DESTINATION.stat().st_size)
