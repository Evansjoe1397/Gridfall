"""Prepare the draft for looking at in Blender: every clip a button in the sidebar (N > Animation > Character Animations).

blender -b Logan.blend -P scripts/logan/panel.py
Allow the file to run its scripts when Blender asks, or run the text "character_animations.py" once by hand.
"""
from pathlib import Path

import bpy

source = Path(__file__).resolve().parents[1] / "blender_character_animations.py"
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
for text in [t for t in bpy.data.texts if t.name == "character_animations.py"]:
    bpy.data.texts.remove(text)
text = bpy.data.texts.new("character_animations.py")
text.write(source.read_text(encoding="utf8"))
text.use_module = True  # Registers the buttons whenever the file is opened.
bpy.context.scene["gridfall_character_armature"] = arm.name
for track in arm.animation_data.nla_tracks:
    for strip in track.strips:
        strip.action.use_fake_user = True
arm.show_in_front = False
arm.data.display_type = "STICK"
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.shading.type, space.overlay.show_bones, space.show_region_ui = "MATERIAL", False, True
            space.region_3d.view_location, space.region_3d.view_distance = (0, 0, 1.25), 4.6
bpy.ops.wm.save_mainfile(compress=True)
print("PREPARED", len(arm.animation_data.nla_tracks), "clips")
