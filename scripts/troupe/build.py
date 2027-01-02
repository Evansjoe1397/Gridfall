"""Generate the raw draft of a figure: own rig, own body, own clips.

blender -b --factory-startup -P scripts/troupe/build.py -- WHO DESTINATION.glb [--draft] [--still] [--clips=Idle,Dead] [--spirit]
WHO is a folder beside this file (john, obi, spirit). --draft skips contact shading, --still skips the clips.
Run it in a separate background process. scripts/logan/pack.mjs then compresses the result.
"""
import importlib.util
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
WHO, DESTINATION = sys.argv[sys.argv.index("--") + 1], Path(sys.argv[sys.argv.index("--") + 2]).resolve()
sys.path[:0] = [str(HERE / WHO), str(HERE)] + [str(HERE.parent / k) for k in ("logan", "kazka", "merylin", "looks", "orkk")]
spec = importlib.util.spec_from_file_location("atelier", HERE.parent / "kazka" / "build.py")  # Shared materials and baking; also clears the scene.
A = importlib.util.module_from_spec(spec)
spec.loader.exec_module(A)

import store  # noqa: E402
store.WHO = WHO + ("-spirit" if "--spirit" in sys.argv else "")
import figure as F  # noqa: E402
import rig as R  # noqa: E402
import dress as D  # noqa: E402
from cloth import normal_map  # noqa: E402
from kit import Cloth  # noqa: E402

scene = bpy.context.scene
NAME = D.NAME


def textured(name, art, strength, rough, metal=0, two_sided=False, small=True):
    relief = normal_map(art[1], strength)
    return A.material(f"{NAME} {name}", art[0], A.halve(relief) if small else relief, rough, metal, two_sided)


def hair_material(strands, rough=.46):
    """Strand cards, cut out rather than blended: pack.mjs writes the same cut-off."""
    colour, relief = strands
    mat = A.material(f"{NAME} hair", colour[..., :3], relief[..., :3], rough, two_sided=True)
    tree = mat.node_tree
    node = next(n for n in tree.nodes if n.type == "TEX_IMAGE" and not n.image.name.endswith("relief"))
    h, w = colour.shape[:2]
    img = bpy.data.images.new(f"{NAME} hair", w, h, alpha=True)
    img.alpha_mode = "CHANNEL_PACKED"
    img.pixels.foreach_set(colour.astype(np.float32).ravel())
    img.pack()
    node.image = img
    cut = tree.nodes.new("ShaderNodeMath")
    cut.operation, cut.inputs[1].default_value = "GREATER_THAN", .42
    tree.links.new(node.outputs["Alpha"], cut.inputs[0])
    tree.links.new(cut.outputs[0], tree.nodes["Principled BSDF"].inputs["Alpha"])
    return mat


def glow(mat, colour, power):
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Emission Color"].default_value, bsdf.inputs["Emission Strength"].default_value = (*colour, 1), power
    return mat


def assemble():
    """Join every material into one skinned mesh."""
    R.build_joints()
    parts = {k: Cloth() for k in D.PARTS}
    face = D.build(parts)
    parts = {k: m for k, m in parts.items() if m.n}
    mats = D.materials(face, sys.modules[__name__])
    points, uvs, tints, weights = (np.concatenate([np.concatenate(getattr(m, k)) for m in parts.values()]) for k in ("p", "uv", "tint", "w"))
    bad = [k for k, m in parts.items() if not np.isfinite(np.concatenate(m.p)).all()]
    assert not bad, bad
    names = list(parts)
    kind = np.concatenate([np.full(m.n, i) for i, m in enumerate(parts.values())])
    for name, gain in D.GAIN.items():
        if name in names:
            tints[kind == names.index(name)] /= gain
    faces, slots, start = [], [], 0
    for i, m in enumerate(parts.values()):
        whole = [f for f in {frozenset(f): f for f in m.f}.values() if len(set(f)) == len(f)]
        faces += [tuple(k + start for k in f) for f in whole]
        slots += [i] * len(whole)
        start += m.n
    mesh = bpy.data.meshes.new(NAME)
    mesh.from_pydata(points.tolist(), [], faces)
    for name in names:
        mesh.materials.append(mats[name])
    mesh.polygons.foreach_set("material_index", slots)
    mesh.polygons.foreach_set("use_smooth", [True] * len(faces))
    mesh.update()
    if mesh.validate(verbose=False):
        raise SystemExit("the sculpt produced broken faces")
    loops = np.empty(len(mesh.loops), int)
    mesh.loops.foreach_get("vertex_index", loops)
    mesh.uv_layers.new(name="UV").data.foreach_set("uv", uvs[loops].astype(np.float32).ravel())
    normals = np.empty(len(points) * 3)
    mesh.vertices.foreach_get("normal", normals)
    solid = [f for f, k in zip(faces, slots) if names[k] != "hair"]  # Strand cards are mostly air: they cast no shade.
    shade = A.occlusion(points, normals.reshape(-1, 3), BVHTree.FromPolygons(points.tolist(), solid), 14) if A.FULL else np.ones(len(points))
    amount = np.array([D.SHADE.get(k, .75) for k in names])[kind]
    dark = (1 - shade)[:, None] * amount[:, None] * np.array(getattr(D, "SHADOW", (.94, 1.0, .94)))
    if hasattr(D, "shelter"):  # Cloth that lies in another's shade only while he stands still.
        dark *= 1 - D.shelter(points)[:, None]
    dark[weights[:, [R.index(k) for k in ("LeftLid", "RightLid")]].sum(1) > .5] = .06  # Folded into the sockets; that shade must not show in a blink.
    colour = np.ones((len(points), 4), np.float32)
    colour[:, :3] = np.clip(A.linear(tints) * (1 - np.clip(dark, 0, .90)), 0, 1)
    if hasattr(D, "veil"):  # How solid each part is, for a figure one can see through.
        colour[:, 3] = D.veil(points)
    attribute = mesh.color_attributes.new("Tint", "BYTE_COLOR", "POINT")
    attribute.data.foreach_set("color", colour.ravel())
    mesh.color_attributes.active_color = attribute
    thing = bpy.data.objects.new(f"{NAME} body", mesh)
    scene.collection.objects.link(thing)

    order = np.argsort(-weights, 1)[:, :4]
    top = np.take_along_axis(weights, order, 1)
    top /= top.sum(1, keepdims=True)
    for b, name in enumerate(F.BONES):
        group = thing.vertex_groups.new(name=name)
        rows, cols = np.nonzero((order == b) & (top > .004))
        for v, w in zip(rows.tolist(), top[rows, cols].tolist()):
            group.add([v], w, "REPLACE")

    rig = bpy.data.armatures.new(f"{NAME} skeleton")
    arm = bpy.data.objects.new(NAME, rig)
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
    print("FIGURE", NAME, {n: sum(len(f) - 2 for f in m.f) for n, m in parts.items()}, "triangles", sum(len(f) - 2 for f in faces),
          "vertices", len(points), "bones", len(F.BONES), "height", points[:, 2].max().round(3))
    return arm


if __name__ == "__main__":
    arm = assemble()
    if "--still" not in sys.argv:
        import act  # noqa: E402
        act.all_clips(arm, DESTINATION.with_suffix(".json"))
    if hasattr(D, "stand"):
        D.stand(arm)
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
