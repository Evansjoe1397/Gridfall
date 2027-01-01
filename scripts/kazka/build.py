"""Generate public/models/kazka.glb.

blender -b --factory-startup -P scripts/kazka/build.py -- DESTINATION.glb
Run in a separate background process; it never touches an open Blender session.
"""
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
import cloth as C  # noqa: E402
import figure as F  # noqa: E402
import head as H  # noqa: E402

if not bpy.app.background:
    raise SystemExit("Run this generator in a separate Blender background process.")
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete()
scene = bpy.context.scene
scene.render.fps = 30
FULL = "--draft" not in sys.argv  # Drafts skip the slow contact-shading pass.


def image(name, pixels, data=False):
    h, w = pixels.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=False, is_data=data)
    rgba = np.ones((h, w, 4), np.float32)
    rgba[..., :3] = pixels
    img.pixels.foreach_set(rgba.ravel())
    img.pack()
    return img


def halve(a):
    return (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4


def material(name, texture=None, normal=None, rough=.6, metal=0, two_sided=False, strength=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    bsdf = tree.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value, bsdf.inputs["Metallic"].default_value = rough, metal
    colour = tree.nodes.new("ShaderNodeVertexColor")
    colour.layer_name = "Tint"
    out = colour.outputs["Color"]
    if texture is not None:
        node = tree.nodes.new("ShaderNodeTexImage")
        node.image = image(name, texture)
        mix = tree.nodes.new("ShaderNodeMix")
        mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
        mix.inputs["Factor"].default_value = 1
        tree.links.new(node.outputs["Color"], mix.inputs["A"])
        tree.links.new(out, mix.inputs["B"])
        out = mix.outputs["Result"]
    tree.links.new(out, bsdf.inputs["Base Color"])
    if normal is not None:
        node = tree.nodes.new("ShaderNodeTexImage")
        node.image = image(name + " relief", normal, True)
        bump = tree.nodes.new("ShaderNodeNormalMap")
        bump.inputs["Strength"].default_value = strength
        tree.links.new(node.outputs["Color"], bump.inputs["Color"])
        tree.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    mat.use_backface_culling = not two_sided
    return mat


def materials():
    n = 1024
    zz, xx = np.mgrid[0:n, 0:n] / (n - 1)
    face = H.paint_face((xx - .5) * .30, (zz - .5) * .30 - .01)
    face[:70] = H.SKIN
    skirt, sleeve, velvet, hair = C.overskirt(), C.sleeve(), C.velvet(), C.hair()
    return {
        "skin": material("Kazka skin", face, rough=.52),
        "eyewhite": material("Kazka eye whites", rough=.22),
        "iris": material("Kazka irises", H.paint_iris(), rough=.12),
        "lash": material("Kazka lashes", rough=.7, two_sided=True),
        "hair": material("Kazka hair", hair[0], halve(C.normal_map(hair[1], 3.0)), .38),
        "skirt": material("Kazka linen skirt", skirt[0], halve(C.normal_map(skirt[1], 1.0)), .74, two_sided=True),
        "sleeve": material("Kazka linen blouse", sleeve[0], halve(C.normal_map(sleeve[1], 1.0)), .74, two_sided=True),
        "velvet": material("Kazka garnet velvet", velvet[0], halve(C.normal_map(velvet[1], 1.0)), .66, two_sided=True),
        "red": material("Kazka crimson silk", rough=.42, two_sided=True),
        "gold": material("Kazka gold", rough=.28, metal=.85),
        "bead": material("Kazka coral", rough=.20),
        "flora": material("Kazka wreath", rough=.58, two_sided=True),
    }


def linear(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def occlusion(points, normals, tree, rays=18, reach=.24):
    """Soft contact shading baked per vertex from a cosine-weighted hemisphere."""
    k = np.arange(rays) + .5
    r, a = np.sqrt(k / rays), k * 2.39996
    local = np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], -1)
    out = np.ones(len(points))
    cast = tree.ray_cast
    spin = np.zeros(len(points))  # A fixed pattern avoids speckle between neighbours.
    for i, (p, n) in enumerate(zip(points, normals)):
        t = np.array((1.0, 0, 0)) if abs(n[0]) < .8 else np.array((0, 1.0, 0))
        u = np.cross(n, t)
        u /= np.linalg.norm(u) + 1e-9
        v = np.cross(n, u)
        cs, sn = np.cos(spin[i]), np.sin(spin[i])
        dirs = local @ np.stack([u * cs + v * sn, v * cs - u * sn, n])
        origin = Vector(p + n * .003)
        hit = 0.0
        for d in dirs:
            distance = cast(origin, d, reach)[3]
            if distance is not None:
                hit += 1 - distance / reach
        out[i] = 1 - hit / rays
    return out


def assemble(parts=None, mats=None, label="Kazka"):
    """Join every material into one skinned mesh."""
    if parts is None:
        parts = F.build()
        mats = materials()
    points = np.concatenate([np.concatenate(m.p) for m in parts.values()])
    uvs = np.concatenate([np.concatenate(m.uv) for m in parts.values()])
    tints = np.concatenate([np.concatenate(m.tint) for m in parts.values()])
    weights = np.concatenate([np.concatenate(m.w) for m in parts.values()])
    names = list(parts)
    kind = np.concatenate([np.full(m.n, i) for i, m in enumerate(parts.values())])
    if "red" in names:
        tints[kind == names.index("red")] *= (.70, .045, .085)  # Untextured silk takes its dye here.
    faces, slots, start = [], [], 0
    for i, m in enumerate(parts.values()):
        faces += [tuple(k + start for k in f) for f in m.f]
        slots += [i] * len(m.f)
        start += m.n
    mesh = bpy.data.meshes.new(label)
    mesh.from_pydata(points.tolist(), [], faces)
    for name in parts:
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
    shade = occlusion(points, normals, BVHTree.FromPolygons(points.tolist(), faces)) if FULL else np.ones(len(points))
    amount = np.array([{"skin": .55, "eyewhite": .14, "iris": 0, "lash": 0, "hair": .85, "gold": .5, "flora": .75}.get(n, .8) for n in names])[kind]
    warm = np.array((.86, 1.0, 1.0))
    dark = (1 - shade)[:, None] * amount[:, None] * warm
    colour = np.ones((len(points), 4), np.float32)
    colour[:, :3] = np.clip(linear(tints) * (1 - np.clip(dark, 0, .92)), 0, 1)
    # Byte colours keep the mesh small; the exporter writes linear values.
    attribute = mesh.color_attributes.new("Tint", "BYTE_COLOR", "POINT")
    attribute.data.foreach_set("color", colour.ravel())
    mesh.color_attributes.active_color = attribute
    body = bpy.data.objects.new(label + " body", mesh)
    scene.collection.objects.link(body)

    # Keep the four strongest influences.
    order = np.argsort(-weights, 1)[:, :4]
    top = np.take_along_axis(weights, order, 1)
    top /= top.sum(1, keepdims=True)
    for b, name in enumerate(F.BONES):
        group = body.vertex_groups.new(name=name)
        rows, cols = np.nonzero((order == b) & (top > .004))
        for v, w in zip(rows.tolist(), top[rows, cols].tolist()):
            group.add([v], w, "REPLACE")

    rig = bpy.data.armatures.new(label + " skeleton")
    arm = bpy.data.objects.new("Kazka", rig)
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
    triangles = sum(len(f) - 2 for f in faces)
    print(label, {n: sum(len(f) - 2 for f in m.f) for n, m in parts.items()}, "triangles", triangles, "vertices", len(points), "bones", len(F.BONES))
    return arm, body


if __name__ == "__main__":
    import animate  # noqa: E402

    destination = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
    figure, _ = assemble()
    animate.all_clips(figure)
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
