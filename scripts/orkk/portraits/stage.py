"""Draws the wizard props from each painting's angle, one transparent layer per prop.

    blender -b --factory-startup -P stage.py -- MODELS_DIR OUT_DIR LOOK[,LOOK]
MODELS_DIR holds the uncompressed look models as LOOKd.glb.
"""
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from fit import HEAD, PAINTED, fit  # noqa: E402
from layout import BOOKS, CANVAS, HALOS, HATS, PAD, SHARDS, WANDS, PROFILE_CANVAS  # noqa: E402

models, out, looks = sys.argv[sys.argv.index("--") + 1:][:3]
out = Path(out)
out.mkdir(parents=True, exist_ok=True)
scene = bpy.context.scene
scene.render.engine = "BLENDER_EEVEE"
scene.eevee.taa_render_samples = 24
scene.render.film_transparent = True
scene.view_settings.view_transform = "Standard"
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.render.image_settings.color_depth = "8"

AXES = np.array([(1, 0, 0), (0, 0, -1), (0, 1, 0)], float)  # glTF to Blender


def clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)


def lamp(direction, energy, colour):
    data = bpy.data.lights.new("s", "SUN")
    data.energy, data.color, data.angle = energy, colour, .05
    o = bpy.data.objects.new("s", data)
    scene.collection.objects.link(o)
    v = np.array(direction, float)
    o.rotation_euler = Matrix(np.eye(3)).to_euler()
    from mathutils import Vector
    o.rotation_euler = Vector(v).to_track_quat("Z", "Y").to_euler()


def world(strength):
    w = bpy.data.worlds.new("w")
    scene.world = w
    w.use_nodes = True
    n = w.node_tree
    grad, sep, mapping, bands = n.nodes.new("ShaderNodeTexCoord"), n.nodes.new("ShaderNodeSeparateXYZ"), n.nodes.new("ShaderNodeMapRange"), n.nodes.new("ShaderNodeValToRGB")
    mapping.inputs[1].default_value = -1
    n.links.new(grad.outputs["Generated"], sep.inputs[0])
    n.links.new(sep.outputs["Y"], mapping.inputs[0])
    # Bright bands give metal and crystal the crisp painted highlights of the original art.
    n.links.new(mapping.outputs[0], bands.inputs[0])
    ramp = bands.color_ramp
    ramp.elements[0].position, ramp.elements[0].color = 0, (.05, .035, .04, 1)
    ramp.elements[1].position, ramp.elements[1].color = 1, (.55, .52, .50, 1)
    for at, v in ((.42, .12), (.52, .30), (.58, 1.0), (.66, .95), (.73, .28)):
        ramp.elements.new(at).color = (v, v * .95, v * .88, 1)
    n.links.new(bands.outputs[0], n.nodes["Background"].inputs[0])
    n.nodes["Background"].inputs[1].default_value = strength


ink = bpy.data.materials.new("ink")
ink.use_nodes = True
ink.node_tree.nodes.clear()
e, o_ = ink.node_tree.nodes.new("ShaderNodeEmission"), ink.node_tree.nodes.new("ShaderNodeOutputMaterial")
e.inputs[0].default_value = (.012, .008, .010, 1)
ink.node_tree.links.new(e.outputs[0], o_.inputs[0])
ink.use_backface_culling = True


def load(look):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f"{models}/{look}d.glb")
    meshes = {}
    for o in [o for o in bpy.data.objects if o not in before]:
        if o.type == "MESH":
            mesh = meshes[o.name.split(".")[0]] = o.data
            if max(max(map(abs, v.co)) for v in mesh.vertices) > 10 and mesh.name != "Bloodcore_Scepter":
                mesh.transform(Matrix.Scale(.01, 4))  # Skinned parts arrive in the rig's centimetres.
            print("PART", look, o.name, [round(q, 3) for v in (np.min([v.co[:] for v in mesh.vertices], 0), np.max([v.co[:] for v in mesh.vertices], 0)) for q in v])
    clear()
    return meshes


def crop(mesh, keep):
    """A copy with only the faces whose glTF-space centre passes the test."""
    copy = mesh.copy()
    b = bmesh.new()
    b.from_mesh(copy)
    bmesh.ops.delete(b, geom=[f for f in b.faces if not keep(*(lambda c: (c.x, c.z, -c.y))(f.calc_center_median()))], context="FACES")
    b.to_mesh(copy)
    b.free()
    return copy


def place(mesh, M, hold=False, line=1.7):
    """M is 3x4: model point to (pixel right, pixel up, towards viewer)."""
    full = np.eye(4)
    full[:3, :3] = AXES_VIEW @ M[:, :3] @ AXES.T
    full[:3, 3] = AXES_VIEW @ M[:, 3]
    o = bpy.data.objects.new("p", mesh)
    scene.collection.objects.link(o)
    o.matrix_world = Matrix(full)
    if hold:
        o.is_holdout = True
        return
    if not line:
        return
    hull = mesh.copy()
    b = bmesh.new()
    b.from_mesh(hull)
    clear_kinds = [i for i, m in enumerate(mesh.materials) if any(k in m.name for k in ("glass", "lens", "glare", "light"))]
    bmesh.ops.delete(b, geom=[f for f in b.faces if f.material_index in clear_kinds], context="FACES")
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5)
    b.normal_update()
    k = line * UNIT / np.linalg.norm(M[:, 0])
    moves = [v.co + v.normal * k for v in b.verts]
    for v, p in zip(b.verts, moves):
        v.co = p
    bmesh.ops.reverse_faces(b, faces=b.faces)
    b.to_mesh(hull)
    b.free()
    hull.materials.clear()
    hull.materials.append(ink)
    h = bpy.data.objects.new("ink", hull)
    scene.collection.objects.link(h)
    h.matrix_world = Matrix(full)


UNIT = .01  # One pixel, in Blender units.
AXES_VIEW = np.eye(3)  # The camera looks down -Z with +Y up, which is already right, up, towards viewer.


def shoot(name, size, camera_scale=1):
    W, H = size
    data = bpy.data.cameras.new("c")
    data.type, data.ortho_scale, data.clip_end = "ORTHO", max(W, H) * UNIT, 100
    c = bpy.data.objects.new("c", data)
    scene.collection.objects.link(c)
    c.location = (W / 2 * UNIT, -H / 2 * UNIT, 40)
    scene.camera = c
    lamp((-.45, .75, .70), 3.6, (1, .95, .86))
    lamp((.9, .15, .25), 1.1, (.55, .80, 1.0))
    scene.render.resolution_x, scene.render.resolution_y = W * camera_scale, H * camera_scale
    scene.render.filepath = str(out / f"{name}.png")
    bpy.ops.render.render(write_still=True)
    clear()


def head_matrix(name):
    _, R, s, t, _, _ = fit(name)
    left, top = PAD if name != "profile" else PROFILE_CANVAS[1]
    k = 1 if name != "profile" else 2
    M = np.zeros((3, 4))
    M[:, :3] = R * s * k * UNIT
    M[:, 3] = ((t[0] * k + left) * UNIT, -(t[1] * k + top) * UNIT, 0)
    return M


def about(M, change, point):
    """Resizes a prop about a model point and nudges it: (size, right, down) in pixels."""
    if not change:
        return M
    size, dx, dy = change
    out = M.copy()
    out[:, :3] *= size
    out[:, 3] = M[:, 3] + (M[:, :3] - out[:, :3]) @ np.array(point, float) + np.array((dx, -dy, 0)) * UNIT
    return out


def split(mesh, word):
    """Faces painted with a material, and the rest."""
    parts = []
    for want in (True, False):
        copy = mesh.copy()
        b = bmesh.new()
        b.from_mesh(copy)
        bmesh.ops.delete(b, geom=[f for f in b.faces if (word in mesh.materials[f.material_index].name) != want], context="FACES")
        b.to_mesh(copy)
        b.free()
        parts.append(copy)
    return parts


def aim(core, direction, scale, spin=0):
    """Places a wand: its axis (local y) points along direction (image right, image down, towards viewer)."""
    d = np.array((direction[0], -direction[1], direction[2]), float)
    d /= np.linalg.norm(d)
    u = np.cross(d, (0, 1, 0) if abs(d[1]) < .9 else (1, 0, 0))
    u /= np.linalg.norm(u)
    v = np.cross(u, d)
    a = np.radians(spin)
    x, z = np.cos(a) * u + np.sin(a) * v, -np.sin(a) * u + np.cos(a) * v
    if np.dot(np.cross(x, d), z) < 0:
        z = -z
    M = np.zeros((3, 4))
    M[:, :3] = np.stack([x, d, z], 1) * scale * UNIT
    M[:, 3] = np.array((core[0] + PAD[0], -(core[1] + PAD[1]), 0)) * UNIT - M[:, :3] @ np.array((0, .663, 0))
    return M


world(1.5)
for look in looks.split(","):
    meshes = load(look)
    skull = crop(meshes["Da_Orkh"], lambda x, y, z: y > 1.40 and abs(x + .0075) < .165 and z > -.14)
    for name in PAINTED:
        M = head_matrix(name)
        size = CANVAS if name != "profile" else PROFILE_CANVAS[0]
        line = 1.7 if name != "profile" else 1.2
        place(skull, M, hold=True)
        # The painted eyes decide where the lenses sit.
        lens = M.copy()
        marks, k = PAINTED[name], 1 if name != "profile" else 2
        side, top = PAD if name != "profile" else PROFILE_CANVAS[1]
        for eye in ("eyeR", "eyeL"):
            at = M[:, :3] @ np.array(HEAD[eye]) + M[:, 3]
            lens[:2, 3] += (np.array(((marks[eye][0] * k + side) * UNIT, -(marks[eye][1] * k + top) * UNIT)) - at[:2]) / 2
        place(meshes["Orkk_Spectacles"], lens, line=line)
        shoot(f"{look}.{name}.glasses", size)
        if "Orkk_Mortarboard" in meshes:
            place(skull, M, hold=True)
            place(meshes["Orkk_Mortarboard"], about(M, HATS.get(name), (0, 1.53, 0)), line=line)
            shoot(f"{look}.{name}.hat", size)
        if "Orkk_Halo" in meshes:
            place(skull, M, hold=True)
            place(crop(meshes["Orkk_Halo"], lambda x, y, z: z > -.14), M, line=line)
            shoot(f"{look}.{name}.circlet", size)
            place(crop(meshes["Orkk_Halo"], lambda x, y, z: z <= -.14), about(M, HALOS.get(name), (-.0075, 1.535, -.205)), line=line)
            shoot(f"{look}.{name}.halo", size)
        if name in WANDS:
            wand = WANDS[name]
            m = aim(wand["core"], wand["axis"], wand["scale"], wand.get("spin", 0))
            low = wand.get("from", -9)
            gem, metal = split(crop(meshes["Bloodcore_Scepter"], lambda x, y, z: y > low), "Rage core")
            place(gem, m, hold=True)  # The painted core shows through.
            place(metal, m, line=line)
            shoot(f"{look}.{name}.wand", size)
        if look == "runebinder":
            x, y, scale, yaw, pitch, roll = BOOKS[name]
            from fit import turn
            centre = np.array((.44, 1.70, -.30))
            k = 1 if name != "profile" else 2
            left, top = PAD if name != "profile" else PROFILE_CANVAS[1]
            m = np.zeros((3, 4))
            m[:, :3] = turn(*np.radians((yaw, pitch, roll))) * scale * k * UNIT
            m[:, 3] = np.array((x * k + left, -(y * k + top), 0)) * UNIT - m[:, :3] @ centre
            place(meshes["Orkk_Grimoire"], m, line=0)
            shoot(f"{look}.{name}.book", size)
            for x, y, scale, yaw, pitch, roll, which in SHARDS[name]:
                mesh = meshes[f"Orkk_Shards-{which}-0"]
                p = np.zeros(len(mesh.vertices) * 3)
                mesh.vertices.foreach_get("co", p)
                p = p.reshape(-1, 3) @ AXES  # Back to glTF axes.
                low = p[p[:, 1] < np.percentile(p[:, 1], 25)].mean(0)
                m = np.zeros((3, 4))
                m[:, :3] = turn(*np.radians((yaw, pitch, roll))) * scale * k * UNIT
                m[:, 3] = np.array((x * k + left, -(y * k + top), 0)) * UNIT - m[:, :3] @ low
                place(mesh, m, line=line)
            shoot(f"{look}.{name}.shards", size)
print("staged", looks)
