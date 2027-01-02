"""Render pictures of the draft.

blender -b Logan.blend -P scripts/logan/shoot.py -- FOLDER SHOT [SHOT ...]
A shot is NAME:VIEW:SIZE[:CLIP@SECONDS]; views are listed in VIEWS. Pictures are drawn by the graphics card.
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

folder, *shots = sys.argv[sys.argv.index("--") + 1:]
Path(folder).mkdir(parents=True, exist_ok=True)
scene, arm = bpy.context.scene, next(o for o in bpy.data.objects if o.type == "ARMATURE")
# Turn about him in degrees (0 = front, positive = his left side), camera height, aim height, frame height, sideways aim.
VIEWS = {"front": (0, 1.45, 1.26, 2.75, 0), "left": (90, 1.45, 1.26, 2.75, 0), "right": (-90, 1.45, 1.26, 2.75, 0), "back": (180, 1.55, 1.26, 2.75, 0), "three": (-32, 1.6, 1.26, 2.75, 0), "other": (32, 1.6, 1.26, 2.75, 0),
         "game": (-28, 4.2, 1.15, 2.9, 0), "bust": (-14, 2.02, 1.98, .95, 0), "face": (0, 2.06, 2.07, .44, 0), "facel": (38, 2.06, 2.07, .44, 0), "facer": (-38, 2.06, 2.07, .44, 0), "side": (-90, 2.06, 2.07, .46, 0),
         "belt": (-10, 1.3, 1.22, .95, 0), "feet": (-30, .7, .22, .75, 0), "hand": (-20, 1.25, 1.24, .42, -.74), "handback": (160, 1.5, 1.24, .42, -.74), "wide": (0, 1.45, 1.26, 3.1, 0),
         "fall": (72, 1.9, .95, 3.5, 0), "above": (-35, 5.0, .55, 3.7, 0)}


def light(kind, where, power, size, colour=(1, 1, 1)):
    data = bpy.data.lights.new("light", kind)
    data.energy, data.color = power, colour
    if kind == "AREA":
        data.size = size
    thing = bpy.data.objects.new("light", data)
    thing.location = where
    thing.rotation_euler = (Vector((0, 0, 1.3)) - Vector(where)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(thing)
    return thing


scene.render.engine = "BLENDER_EEVEE"
scene.eevee.taa_render_samples = 48
world = bpy.data.worlds.new("studio")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (.55, .60, .66, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = .55
lights = [light("AREA", (-2.6, -3.4, 4.0), 260, 2.0, (1, .95, .88)), light("AREA", (3.4, -2.2, 2.4), 90, 2.5, (.86, .90, 1)), light("AREA", (1.2, 3.6, 3.6), 220, 1.6, (.80, .80, 1))]
rig = bpy.data.objects.new("stand", None)
scene.collection.objects.link(rig)
for lamp in lights:
    lamp.parent = rig
bpy.ops.mesh.primitive_plane_add(size=14)
ground = bpy.context.object
mat = bpy.data.materials.new("ground")
mat.use_nodes = True
mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value, mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = (.30, .33, .35, 1), .9
ground.data.materials.append(mat)
camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
scene.collection.objects.link(camera)
scene.camera = camera
scene.view_settings.view_transform = "Standard"
camera.data.lens_unit, camera.data.sensor_fit = "FOV", "VERTICAL"


def pose(clip, seconds):
    data = arm.animation_data
    for track in data.nla_tracks if data else ():
        track.mute = track.name != clip
    if clip and (not data or clip not in data.nla_tracks):
        raise SystemExit(f"No clip {clip}")
    frame = seconds * scene.render.fps
    scene.frame_set(int(frame), subframe=frame % 1)


for shot in shots:
    name, view, size, *when = shot.split(":")
    clip, seconds = when[0].split("@") if when else ("", 0)
    pose(clip, float(seconds))
    turn, high, aim, span, aside = VIEWS[view]
    w, h = map(int, size.split("x"))
    scene.render.resolution_x, scene.render.resolution_y = w, h
    a = math.radians(turn)
    target = Vector((aside, 0, aim))
    distance = 6.5 if span > .8 else 2.6
    spot = target + Vector((math.sin(a), -math.cos(a), 0)) * distance
    spot.z = high if span <= .8 or view != "game" else high
    camera.location = spot
    camera.rotation_euler = (target - spot).to_track_quat("-Z", "Y").to_euler()
    camera.data.angle = 2 * math.atan(span / 2 / (target - spot).length)
    rig.rotation_euler = (0, 0, a)
    scene.render.filepath = str(Path(folder) / f"{name}.png")
    bpy.ops.render.render(write_still=True)
    print("SHOT", name)
