"""Render a yard exactly as src/tomb-graveyard.ts lays it out.

npx tsx scripts/check-tomb-graveyard.ts LAYOUT.json "1,1,1;2,2,1,x" 5000    (Tomb number, column, row, x = damaged; time in ms)
blender -b RAW.blend -P scripts/wreckna/preview-graveyard.py -- LAYOUT.json OUT.png WIDTH HEIGHT SPAN ELEVATION AZIMUTH
RAW.blend is saved next to the RAW.glb of scripts/wreckna/tomb.py.
"""
import sys, json, math, bpy
from mathutils import Matrix, Vector
a = sys.argv[sys.argv.index("--") + 1:]
src, out, W, H, span, elev, az = a[0], a[1], int(a[2]), int(a[3]), float(a[4]), float(a[5]), float(a[6])
sc = bpy.context.scene
for o in list(sc.objects): o.hide_render = True
C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
ghost = bpy.data.materials.new("ghost"); ghost.use_nodes = True; t = ghost.node_tree; t.nodes.clear()
o_ = t.nodes.new("ShaderNodeOutputMaterial"); mix = t.nodes.new("ShaderNodeMixShader"); em = t.nodes.new("ShaderNodeEmission"); tr = t.nodes.new("ShaderNodeBsdfTransparent"); lw = t.nodes.new("ShaderNodeLayerWeight")
em.inputs[0].default_value = (.12, .5, 1, 1); em.inputs[1].default_value = 1.6; lw.inputs[0].default_value = .45
t.links.new(lw.outputs["Facing"], mix.inputs[0]); t.links.new(tr.outputs[0], mix.inputs[1]); t.links.new(em.outputs[0], mix.inputs[2]); t.links.new(mix.outputs[0], o_.inputs[0]); ghost.surface_render_method = "BLENDED"
pts = []
for item in json.load(open(src)):
    base = bpy.data.objects[item["name"]]; o = base.copy(); sc.collection.objects.link(o); o.hide_render = False
    m = item["matrix"]; M = Matrix([[m[c * 4 + r] for c in range(4)] for r in range(4)])
    o.matrix_world = C @ M @ C.inverted() @ Matrix.Translation(base.location)
    if item["name"].startswith("TombEarth"): pts.append(o.matrix_world.translation.copy())
    if item.get("ghost"): o.data = o.data.copy(); o.data.materials.clear(); o.data.materials.append(ghost); [setattr(p, "material_index", 0) for p in o.data.polygons]; o.visible_shadow = False
mid = sum(pts, Vector()) / len(pts)
k = 1.92
def tile(x, y, tint):
    g = bpy.data.meshes.new("t"); h = k / 2 - .02
    g.from_pydata([(x - h, y - h, 0), (x + h, y - h, 0), (x + h, y + h, 0), (x - h, y + h, 0)], [], [(0, 1, 2, 3)]); g.materials.append(tint); sc.collection.objects.link(bpy.data.objects.new("t", g))
def flat(c):
    m = bpy.data.materials.new("m"); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (*c, 1); b.inputs["Roughness"].default_value = .95; return m
A, B = flat((.155, .175, .165)), flat((.120, .140, .135))
for i in range(-3, 10):
    for j in range(-3, 10): tile(i * k, -j * k, A if (i + j) % 2 else B)
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.45, .55, .60, 1); w.node_tree.nodes["Background"].inputs[1].default_value = .5
for e, en in (((45, 0, 40), 3.4), ((55, 0, -140), .7)):
    l = bpy.data.lights.new("s", "SUN"); l.energy = en; l.angle = .05; o = bpy.data.objects.new("s", l); o.rotation_euler = [math.radians(v) for v in e]; sc.collection.objects.link(o)
c = bpy.data.cameras.new("c"); c.type = "ORTHO"; c.ortho_scale = span; co = bpy.data.objects.new("c", c); sc.collection.objects.link(co)
e, z = math.radians(elev), math.radians(az); d = Vector((math.cos(e) * math.sin(z), -math.cos(e) * math.cos(z), math.sin(e)))
co.location = mid + Vector((0, 0, .9)) + d * 30; co.rotation_euler = d.to_track_quat("Z", "Y").to_euler(); sc.camera = co
sc.render.engine = "BLENDER_EEVEE"; sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.resolution_percentage = 100; sc.eevee.taa_render_samples = 24
sc.view_settings.view_transform = "AgX"; sc.render.filepath = out; bpy.ops.render.render(write_still=True)
