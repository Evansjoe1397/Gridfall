import bpy
from mathutils import Vector


def render(arm,folder):
    sc=bpy.context.scene
    sc.render.engine="CYCLES"
    sc.cycles.samples=6
    sc.cycles.use_denoising=True
    sc.render.resolution_percentage=100
    sc.render.resolution_x=sc.render.resolution_y=480
    sc.world.use_nodes=True
    sc.world.node_tree.nodes["Background"].inputs[0].default_value=(.042,.061,.099,1)
    bpy.ops.object.camera_add()
    cam=sc.camera=bpy.context.object
    cam.data.type="ORTHO"
    for xyz,power,col in [((-3,-4,5),550,(1,.85,.66)),((3,-2,3),270,(.6,.8,1)),((0,3,4),720,(.38,1,1))]:
        bpy.ops.object.light_add(type="AREA",location=xyz)
        l=bpy.context.object
        l.data.energy=power
        l.data.color=col
        l.data.shape="DISK"
        l.data.size=3
        l.rotation_euler=(Vector((0,0,1.4))-l.location).to_track_quat("-Z","Y").to_euler()
    for name,i,x,y,z,h,k in [("Idle",1,2,-6,2.7,1.23,2.94),("Rake",12,-3,-5,4,1.23,3.2),
                              ("Dive",15,1,-5,3,1.48,3.2),("Mantle",13,3,-4,3,1.2,2.8),
                              ("Parry",14,1,-4,5,1.24,3),("Zenith",21,0,-6,2,1.25,3.1),
                              ("Fall",40,3,-3,6,.5,3),("Portrait",1,-2,-6,2.75,1.93,1.32)]:
        for track in arm.animation_data.nla_tracks:
            track.mute=track.name!=("Idle" if name=="Portrait" else name)
        sc.frame_set(i)
        cam.location=(x,y,z)
        cam.rotation_euler=(Vector((0,0,h))-cam.location).to_track_quat("-Z","Y").to_euler()
        cam.data.ortho_scale=k
        sc.render.filepath=str(folder/(name+".png"))
        bpy.ops.render.render(write_still=True)


    import sys
    if "--reel" not in sys.argv:
        return
    sc.cycles.samples=2
    cam.location=(2,-6,3.2)
    cam.rotation_euler=(Vector((0,0,1.24))-cam.location).to_track_quat("-Z","Y").to_euler()
    cam.data.ortho_scale=3.12
    i=0
    for name in ("Idle","Rake","Parry","Dive","Mantle","Zenith"):
        for track in arm.animation_data.nla_tracks:
            track.mute=track.name!=name
        for frame in range(1,32 if name=="Idle" else int(arm.animation_data.nla_tracks[name].strips[0].frame_end)+1,2):
            sc.frame_set(frame)
            sc.render.filepath=str(folder/"reel"/f"{i:03}.png")
            bpy.ops.render.render(write_still=True)
            i+=1
