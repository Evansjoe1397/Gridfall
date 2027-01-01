"""Blender -b --factory-startup -P scripts/vesper/forge.py -- output/vesper/raw.glb
Then node scripts/kazka/compress.mjs output/vesper/raw.glb public/models/vesper.glb
"""
import sys
from pathlib import Path
import bpy
import numpy as np
from math import sin, cos, tau

assert bpy.app.background
sys.dont_write_bytecode = True
sys.path[:0] = [str(Path(__file__).parent), str(Path(__file__).parent.parent / "kazka")]
import build as B
import figure as F
import animate as A

# Cold porcelain over oil-black steel, with chased brass edges.
INK, BLUE, SEA, BONE, GOLD, EDGE, FIRE, LIGHT = "192138 185068 24a197 fff1cb e29841 ffd880 f95822 92fff2".split()
parts = {n: F.Mesh() for n in ("enamel", "metal", "light")}


def paint(c):
    return dict(tint=np.array(list(bytes.fromhex(c))) / 255)


def mat(c):
    return parts["metal" if c in (GOLD, EDGE) else "light" if c == LIGHT else "enamel"]


def orb(b, c, p, r, n=14):
    mat(c).ball(p, r, b, n, max(5, n//2), **paint(c))


def rod(b, c, path, radii, flat=1, wide=None, n=12):
    mat(c).tube(path, radii, b, n, flat=flat, wide=wide, **paint(c))


def ring(b, c, p, radius, gauge, normal=(0,-1,0)):
    x = np.cross(normal, (1.,0,0))
    x /= np.linalg.norm(x)
    y = np.cross(normal, x)
    rod(b, c, [p + radius*(cos(t)*x+sin(t)*y) for t in np.linspace(0,tau,33)], gauge, n=7)


def blade(b, c, a, end, w, bow=.02, vein=True):
    # Convex overlapping vanes with a gold quill and a contrasting dipped point.
    a, d = np.array(a), np.subtract(end,a)
    u = np.cross(d,(0.,1.,0.))
    u /= np.linalg.norm(u)
    def pt(t):
        return a + d*t + np.array((0,-4*bow*t*(1-t),0))
    ts = [0,.16,.37,.60,.81,.94,1]
    rod(b,c,[pt(t) for t in ts],w*np.array([.32,.82,1,.91,.55,.21,.012]),.32,u)
    if vein:
        rod(b,GOLD,[pt(t)-(0,w*r,0) for t,r in zip(ts,[.11,.27,.325,.30,.18,.07,0])],
            [.004,.007,.006,.005,.003,.001,.0002],n=6)
        rod(b,EDGE,[pt(t) for t in (.81,.845,.94,1)],w*np.array([.57,.51,.23,.015]),.38,u)


def dial(b,p,r):
    p=np.array(p)
    orb(b,INK,p,(r,.34*r,r),24)
    ring(b,GOLD,p,r,.12*r)
    ring(b,EDGE,p-(0,.26*r,0),.78*r,.038*r)
    for t in np.arange(12)*tau/12:
        v=np.array((cos(t),0,sin(t)))*r
        rod(b,EDGE,[p+v*k-(0,.31*r,0) for k in (.58,.73)],.036*r,n=6)
    orb(b,SEA,p-(0,.31*r,0),(r*.54,r*.22,r*.54))
    orb(b,LIGHT,p-(0,.43*r,0),(r*.38,r*.16,r*.38))


def mask():
    b="Head"
    orb(b,BLUE,(0,.018,2.13),(.268,.216,.26),32)
    # Crown flows into a second fan down the nape.
    for i in range(-4,5):
        a=i*.318
        x,y=sin(a),cos(a)
        rod(b,SEA if i%2 else BLUE,
            [(x*r,y*r+.018,h) for r,h in [(.02,2.38),(.14,2.34),(.21,2.23),(.22,2.105),(.205,1.968)]],
            [.017,.053,.065,.064,.002],.46,(y,-x,0))
        rod(b,GOLD,[(x*r,y*r+.018,h) for r,h in [(.034,2.39),(.156,2.35),(.24,2.23),(.25,2.105)]],
            [.002,.006,.005,.001],n=6)
    for s in (-1,1):
        for i in range(5):
            blade(b,[SEA,BLUE,SEA,BLUE,BONE][i],(.09*s,.05-i*.029,2.24),
                  (s*(.33-.022*i),.145,2.23-.073*i),.079,.07)
        orb(b,BONE,(s*.103,-.113,2.13),(.16,.104,.184),26)
        dial(b,(s*.109,-.207,2.144),.096)
        orb(b,INK,(s*.105,-.264,2.144),(.017,.009,.033))
        orb(b,LIGHT,(s*.105-.009,-.274,2.16),.006)
        for i in range(3):
            blade(b,[GOLD,BONE,SEA][i],(.025*s,-.211+i*.024,2.166+i*.034),
                  (s*(.335-.041*i),-.065+i*.065,2.36+.069*i),.047,.063, i!=0)
        for i in range(3):
            blade(b,BONE,(s*(.082+.052*i),-.15,2.088),
                  (s*(.067+.064*i),-.126,1.899+.032*i),.048,.039,False)
        ring(b,EDGE,np.array((s*.25,0.,2.14)),.074,.013,(.85*s,-.527,0.))
    rod(b,GOLD,[(0,-.209,2.176),(0,-.26,2.104),(0,-.276,2.054),(0,-.245,1.977)],
        [.013,.058,.044,.002],.86,(1,0,0))
    blade(b,EDGE,(0,-.15,2.34),(0,-.239,2.156),.046,.01,False)
    blade(b,SEA,(0,-.18,2.323),(0,-.25,2.203),.024,.013,False)


def chassis():
    for b,a,z,r in [("Hips",1.097,1.391,.158),("Spine",1.30,1.595,.14),("Chest",1.435,1.865,.243),("Neck",1.76,2.02,.11)]:
        rod(b,INK,[(0,0,h) for h in np.linspace(a,z,5)],np.array([.57,.94,1,.87,.61])*r,.82,(1,0,0),24)
    for b,h,w in [("Hips",1.23,.174),("Spine",1.37,.154),("Spine",1.46,.17),("Chest",1.55,.208),("Chest",1.64,.238)]:
        for c,off in [(GOLD,-.014),(BLUE,0)]:
            rod(b,c,[(0,0,h+off+k) for k in (-.067,-.03,.026,.046)],
                np.array([.77,.93,1,.88])*w,.86,(1,0,0),24)
    for s in (-1,1):
        for i in range(3):
            blade("Chest",[SEA,BONE,BLUE][i],(.055*s,-.18,1.55+.053*i),(.30*s,-.065,1.69+.06*i),.059)
        for i in range(4):
            blade("Hips",[BLUE,SEA,BLUE,BONE][i],(.128*s,-.09+.063*i,1.27),
                  ((.22+.031*i)*s,.015+.091*i,.88-.072*i),.088)
    dial("Chest",(0,-.222,1.66),.106)
    blade("Hips",BLUE,(0,-.132,1.26),(0,-.162,.964),.094)
    dial("Hips",(0,-.169,1.23),.06)
    for i in range(4):
        rod("Neck",FIRE,[(0,0,1.774+i*.032),(0,-.01,1.822+i*.032)],[.18+i*.008,.191+i*.008],.9,(1,0,0),24)
    for i in range(3):
        blade("Hair"+str(i+1),FIRE,(0,.16+i*.01,2.02-i*.235),(.03,.20+i*.01,1.63-i*.235),.098)


def limbs(side,s):
    for name,r in [("UpLeg",.094),("Leg",.082),("Arm",.081),("ForeArm",.086)]:
        b=side+name
        a,e,_=F.JOINTS[b]
        a,d=np.array(a),np.subtract(e,a)
        orb(b,INK,a,r*.87)
        rod(b,INK,[a,a+d],r*.54)
        for c,t,k in [(GOLD,.16,1.05),(BLUE,.20,1.08),(SEA,.27,1),(GOLD,.72,.74),(BONE,.75,.73)]:
            rod(b,c,[a+d*u for u in (t-.04,t,t+.06,min(.91,t+.43))],r*k*np.array([.9,1,1,.72]),n=16)
        if name=="Leg":
            dial(b,a-(0,.066,0),.061)
            blade(b,BONE,a-(0,.074,-.07),a+d*.83-(0,.054,0),.063,.017)
        if name=="Arm":
            orb(b,BLUE,a,(.142,.155,.132))
            for i in range(3):
                blade(b,[BONE,SEA,BLUE][i],a+np.array((0,-.088,.1-i*.05)),a+np.array((s*.232,-.086,.072-i*.108)),.073,.04)
    b=side+"Foot"
    orb(b,INK,(s*.085,-.006,.094),(.093,.14,.093))
    for j in (-1,0,1):
        x=s*.085+j*.048
        rod(b,GOLD,[(x,-.078,.084),(x+j*.014,-.163,.086),(x+j*.024,-.219,.053),(x+j*.031,-.251,.006)],
            [.036,.035,.023,.002])
    wrist=F.WRIST*(s,1,1)
    orb(side+"Hand",INK,wrist,(.048,.048,.045))
    for j in (-1,1):
        blade(side+"ForeArm",BONE,wrist+(-s*.089,j*.043,.073),wrist+(s*.18,j*.051,-.038),.031,.003)
    for key,a,m,t in F.finger_joints(s):
        rod(side+"Hand",BLUE,[wrist,a],[.037,.018])
        rod(side+key+"1",GOLD,[a,m],[.016,.013])
        rod(side+key+"2",EDGE,[m,t,t+(0,0,-.027)],[.013,.009,.001])


def wings(side,s):
    for i in range(9):
        b=side+"Vane"+str(i)
        a=np.array(F.JOINTS[b][0])
        tip=a+(s*.07,.23,-1.13+.068*i)
        blade(b,BLUE if i%2 else SEA,a,tip,.099,.034)
        blade(b,BONE,a-(0,.036,0),F.lerp(a,tip,.68)-(0,.044,0),.091,.033)
        blade(b,BLUE,a-(0,.064,0),F.lerp(a,tip,.43)-(0,.07,0),.078,.03)
        blade(b,SEA,a+(0,.038,0),F.lerp(a,tip,.55)+(0,.038,0),.089,.008)
        blade(b,BLUE,a+(0,.051,0),F.lerp(a,tip,.32)+(0,.061,0),.083,.004)
        # Reverse face inlay, visible from the board camera.
        blade(b,GOLD,a+(0,.032,0),F.lerp(a,tip,.85)+(0,.021,0),.013,.026,False)


F.build_joints()
for n in list(F.JOINTS):
    if n.startswith(("Skirt","Sash")) or "Braid" in n or "Sleeve" in n:
        del F.JOINTS[n]
for side,s in (("Left",1),("Right",-1)):
    for i in range(9):
        a=(s*(.13+.015*i),.194+.018*i,1.732+.012*i)
        F.joint(side+"Vane"+str(i),a,np.add(a,(0,0,-.32)),"Chest")
F.BONES.extend(F.JOINTS)
mask()
chassis()
for side,s in (("Left",1),("Right",-1)):
    limbs(side,s)
    wings(side,s)
mats={n:B.material("Vesper "+n,rough=.32 if n=="metal" else .45,metal=.63 if n=="metal" else .12) for n in parts}
bsdf=mats["light"].node_tree.nodes["Principled BSDF"]
bsdf.inputs["Emission Color"].default_value=(.06,1,.83,1)
bsdf.inputs["Emission Strength"].default_value=2.2
arm,body=B.assemble(parts,mats,"Vesper")
import flight
flight.clips(arm)
dest=Path(sys.argv[sys.argv.index("--")+1]).resolve()
bpy.ops.export_scene.gltf(filepath=str(dest),export_format="GLB",export_animation_mode="NLA_TRACKS",
    export_force_sampling=False, export_frame_range=False,export_vertex_color="ACTIVE")
if "--preview" in sys.argv:
    import studio
    studio.render(arm,dest.parent)

