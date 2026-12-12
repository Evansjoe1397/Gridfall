"""Build Wreckna's original board miniature and animation library.
Run with Blender in background mode, passing the destination GLB after --.
Dimensions are in board-model units; the face points toward Blender -Y.
"""
import math
import sys
from collections import defaultdict
from pathlib import Path

import bpy
from mathutils import Euler, Vector

sin, cos, pi = math.sin, math.cos, math.pi
tau = 2 * pi
if not bpy.app.background:
    raise SystemExit("Run this generator in a separate Blender background process.")
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
scene = bpy.context.scene
scene.render.fps = 24

# One surface with material sections, one armature and no texture dependencies.
vertices, faces, face_styles, weights = [], [], [], []
palette = {}


def pigment(name, rgb, metal=0, rough=.55, emission=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    def linear(hex_value):
        rgb = bytes.fromhex(hex_value)
        return tuple(((v / 255 + .055) / 1.055) ** 2.4 if v > 10 else v / 3294.6 for v in rgb) + (1,)
    shader.inputs["Base Color"].default_value = linear(rgb)
    shader.inputs["Metallic"].default_value = metal
    shader.inputs["Roughness"].default_value = rough
    mat.diffuse_color = linear(rgb)
    if emission:
        shader.inputs["Emission Color"].default_value = linear(emission)
        shader.inputs["Emission Strength"].default_value = .62
    palette[name] = mat
    return name


bone = pigment("Weathered ivory", "D7C29D", .04, .65)
ivory = pigment("Polished bone edges", "F2DFBA", .08, .47)
shadow = pigment("Socket and joint recesses", "201D29", .13)
iron = pigment("Midnight blued steel", "32435A", .69, .34)
silver = pigment("Worn pewter", "A4B1B2", .76, .30)
brass = pigment("Antique gold", "AE7335", .72, .36)
trim = pigment("Gilt thread", "F4C568", .57, .36)
velvet = pigment("Aubergine velvet", "33223D", .04, .85)
lining = pigment("Mulberry silk lining", "582E46", .14, .63)
gold = pigment("Ritual brocade", "D6A542", .32, .49)
embroidery = pigment("Ritual gilt embroidery", "F5C36F", .52, .39)
red = pigment("Might oxblood enamel", "B32635", .50, .31)
inlay = pigment("Might ruby channels", "F45440", .28, .27)
soul = pigment("Wisdom witchfire", "A3F7EE", .18, .22, "41CFC7")
crown = pigment("Wisdom crown silver", "677D92", .74, .30)
reliquary = pigment("Reliquary turquoise", "59C8BB", .37, .24, "17695F")
amethyst = pigment("Garnet cabochons", "81223F", .47, .21)


def point(p, joint):
    index = len(vertices)
    vertices.append(tuple(p))
    weights.append({joint: 1} if isinstance(joint, str) else joint)
    return index


def face(indices, mat, smooth=True):
    faces.append(tuple(indices))
    face_styles.append((mat, smooth))


def rings(rows, mat, joint, closed=True, smooth=True, reverse=False, caps=False):
    """Stitch a stack of rings or open cloth strips. Callable weights deform cloth continuously."""
    ids = [[point(p, joint(i, j) if callable(joint) else joint) for j, p in enumerate(row)]
           for i, row in enumerate(rows)]
    for a, b in zip(ids, ids[1:]):
        for j in range(len(a) if closed else len(a) - 1):
            k = (j + 1) % len(a)
            quad = (a[j], a[k], b[k], b[j])
            face(quad[::-1] if reverse else quad, mat, smooth)
    if caps:
        face(ids[0] if reverse else ids[0][::-1], mat, False)
        face(ids[-1][::-1] if reverse else ids[-1], mat, False)


def loft(levels, mat, joint, n=32, smooth=True, pleats=0):
    # Rows are (height, x radius, depth radius, x centre, depth centre).
    rows = []
    for z, rx, ry, x, y in levels:
        row = []
        for j in range(n):
            a = tau*j/n
            fold = 1 + pleats*cos(10*a)
            row.append((x + rx*cos(a)*fold, y + ry*sin(a)*fold, z))
        rows.append(row)
    rings(rows, mat, joint, smooth=smooth, caps=True)


def oval(p, radii, mat, joint, lean=0, n=18, steps=10):
    rx, ry, rz = radii
    rows = []
    for i in range(steps+1):
        lat = -.4999*pi + .9998*pi*i/steps
        row = []
        for j in range(n):
            a = tau*j/n
            x, y, z = rx*cos(lat)*cos(a), ry*cos(lat)*sin(a), rz*sin(lat)
            row.append((p[0]+x*cos(lean)-z*sin(lean), p[1]+y, p[2]+x*sin(lean)+z*cos(lean)))
        rows.append(row)
    rings(rows, mat, joint, caps=True)


def tube(path, radii, mat, joint, n=9, smooth=True):
    pts = list(map(Vector, path))
    if isinstance(radii, (int, float)):
        radii = [radii]*len(pts)
    tangent = (pts[1]-pts[0]).normalized()
    u = tangent.orthogonal().normalized()
    rows = []
    for i, (p, r) in enumerate(zip(pts, radii)):
        t = (pts[min(len(pts)-1, i+1)] - pts[max(0, i-1)]).normalized()
        u = (u - t*t.dot(u)).normalized()
        v = t.cross(u)
        rows.append([p + r*(cos(tau*j/n)*u + sin(tau*j/n)*v) for j in range(n)])
    rings(rows, mat, joint, smooth=smooth, caps=True)


def jewel(p, width, height, depth, mat, joint):
    x, y, z = p
    v = [point((x+dx, y+dy, z+dz), joint) for dx, dy, dz in
         [(0,0,height),(width,0,0),(0,0,-height),(-width,0,0),(0,-depth,0),(0,depth,0)]]
    for i in range(4):
        k = (i+1)%4
        face((v[k], v[i], v[4]), mat, False)
        face((v[i], v[k], v[5]), mat, False)


joints = {}
def joint(name, pos, tail, parent=None):
    joints[name] = (pos, tail, parent)


joint("Hips",(0,0,.96),(0,0,1.2))
joint("Spine",(0,0,1.13),(0,0,1.54),"Hips")
joint("Head",(0,-.025,1.66),(0,-.025,2.05),"Spine")
joint("Jaw",(0,-.035,1.83),(0,-.19,1.72),"Head")
joint("Cape",(0,.12,1.50),(0,.23,.96),"Spine")
joint("Hem",(0,.23,.96),(0,.34,.29),"Cape")
for side, s in [("Right",-1), ("Left",1)]:
    shoulder=(s*.34,0,1.49)
    elbow=(s*.46,-.014,1.18)
    wrist=(s*.49,-.18,1.00)
    joint(side+"Arm",shoulder,elbow,"Spine")
    joint(side+"ForeArm",elbow,wrist,side+"Arm")
    joint(side+"Hand",wrist,(s*.50,-.20,.86),side+"ForeArm")

# A pleated cassock with a scalloped skirt and a dark front orphrey.
loft([(.23,.35,.215,0,.07),(.265,.38,.225,0,.065),(.51,.31,.205,0,.045),
      (.85,.24,.17,0,.015),(1.05,.225,.155,0,0),(1.20,.19,.15,0,0)],
     velvet,"Hips",80,pleats=.075)
loft([(1.02,.19,.13,0,.01),(1.18,.21,.15,0,.01),(1.42,.30,.17,0,.015),
      (1.52,.26,.14,0,.025),(1.56,.14,.1,0,0)], shadow,"Spine")
for z,rx,ry in [(1.02,.228,.171),(1.07,.224,.168)]:
    loft([(z,rx,ry,0,0),(z+.023,rx,ry,0,0)],brass,"Hips")
rows = []
for i in range(17):
    t=i/16
    w=.112+.026*sin(pi*t)-.028*t
    rows.append([((j/8-1)*w,-.168-.047*t-.012*cos((j/8-1)*pi),1.045-.75*t-.067*t**6*(1-abs(j/8-1))) for j in range(17)])
rings(rows, lining,"Hips",closed=False,reverse=True)
for j in [1,15]:
    tube([row[j] for row in rows],.009,trim,"Hips",6)
for i in range(4):
    z=.88-i*.15
    jewel((0,-.196-i*.009,z),.041,.057,.013,brass,"Hips")
    jewel((0,-.21-i*.009,z),.020,.033,.010,amethyst,"Hips")

# The cloak wraps the back and shoulders and opens to show ribs and hands.
def cloak_point(t, a, offset=0):
    radius=.385+.14*t+.047*sin(4*pi*t)*math.exp(-7*t)
    wave=.027*cos(12*a+1.8*t)*(.28+.72*t) + .014*cos(6*a-t)
    edge=abs(a)/2.13
    return ((radius+wave+offset)*sin(a),.018+.13*t+(.255+.125*t+wave+offset)*cos(a),
            1.575-1.32*t-.083*edge**2 + t**5*(.06*cos(7*a)+.09*edge**2))
def cape_weight(t):
    # Stitch weight is exactly the cloth weight beneath it.
    if t<.44:
        f=min(1,t/.44)
        return {"Spine":1-f,"Cape":f}
    f=min(1,(t-.44)/.50)
    return {"Cape":1-f,"Hem":f}

def cloak_strip(ts, angles, mat, offset=0, reverse=False):
    rings([[cloak_point(t,a,offset) for a in angles] for t in ts],mat,
          lambda i,j:cape_weight(ts[i]),closed=False,reverse=reverse)
angles=[-2.13+4.26*j/88 for j in range(89)]
cloak_strip([i/28 for i in range(29)],angles,gold)
cloak_strip([i/28 for i in range(29)],angles,lining,-.012,True)
for t in [.865,.954,.982]:
    cloak_strip([t,t+.011],angles,embroidery,.006)
for s in [-1,1]:
    cloak_strip([i/28 for i in range(29)],[s*2.08,s*2.115] if s==1 else [s*2.115,s*2.08],embroidery,.007)
# Raised diamond embroidery, following the pleats on the reverse of the model.
for k in range(-6,7):
    mid=k*.30
    for t0 in [.28,.64]:
        for s in [-1,1]:
            ts=[t0+.14*i/8 for i in range(9)]
            motif=[[cloak_point(t,mid+s*.077*sin(pi*i/8)+d,.009) for d in [-.012,.012]] for i,t in enumerate(ts)]
            rings(motif,embroidery,lambda i,j:cape_weight(ts[i]),closed=False)

# Ossified thorax, vertebrae and individual arched ribs over a dark cavity.
for i in range(7):
    z=1.08+i*.09
    oval((0,-.035,z),(.072,.105,.054),bone,"Spine",n=14,steps=7)
for s in [-1,1]:
    for i in range(5):
        z=1.17+i*.073
        w=.135+.025*i
        tube([(0,-.142,z-.032),(s*w*.47,-.176,z-.018),(s*w*.92,-.135,z+.016),
              (s*w,-.054,z+.042),(s*w*.84,.059,z+.042)],
             [.014,.025,.024,.022,.014],bone,"Spine")
    tube([(0,-.146,1.49),(s*.12,-.158,1.535),(s*.26,-.08,1.555),(s*.32,-.012,1.50)],
         [.025,.033,.040,.028],ivory,"Spine")
    oval((s*.277,-.109,1.55),(.082,.065,.072),brass,"Spine")
    jewel((s*.277,-.17,1.55),.044,.052,.02,amethyst,"Spine")
    tube([(s*.27,-.153,1.54),(s*.18,-.188,1.47),(s*.08,-.191,1.445),(0,-.198,1.44)],
         .009,trim,"Spine",7)
jewel((0,-.191,1.405),.060,.10,.025,brass,"Spine")
jewel((0,-.215,1.409),.035,.066,.02,reliquary,"Spine")

# Cervical vertebrae and discs join the head to the collar even at full cast extension.
for i in range(4):
    z=1.656+i*.047
    joint_name="Spine" if i==0 else "Head"
    oval((0,-.014,z),(.045,.052,.030),shadow,joint_name,n=13,steps=6)
    oval((0,-.025,z+.018),(.059,.057,.025),bone,joint_name,n=15,steps=7)
    tube([(0,.014,z+.022),(0,.064,z+.012),(0,.079,z+.004)],
         [.020,.016,.005],ivory,joint_name,8)
# Vault, temples and maxilla are separate masses. The orbital openings are
# framed by brows and mobile cheek arches, with dark vaulted interiors.
loft([(1.845,.124,.103,0,-.028),(1.90,.185,.139,0,-.011),(2.015,.217,.166,0,-.006),
      (2.097,.207,.164,0,0),(2.153,.153,.130,0,.003),(2.17,.07,.08,0,.002)],bone,"Head")
oval((0,-.114,1.821),(.128,.075,.056),bone,"Head")
for s in [-1,1]:
    oval((s*.096,-.158,1.951),(.084,.031,.066),shadow,"Head",s*.23)
    oval((s*.097,-.187,1.949),(.030,.012,.020),soul,"Head",s*.22)
    tube([(s*.014,-.173,1.961),(s*.057,-.197,1.981),(s*.128,-.185,2.008),(s*.19,-.13,2.002)],
         [.021,.030,.031,.013],ivory,"Head")
    tube([(s*.05,-.175,1.907),(s*.12,-.167,1.899),(s*.185,-.123,1.933),(s*.192,-.067,1.954)],
         [.013,.018,.028,.017],bone,"Head")
    tube([(s*.166,-.09,1.921),(s*.143,-.126,1.87),(s*.1,-.145,1.829)],
         [.027,.019,.019],bone,"Head")
    tube([(s*.019,-.17,1.967),(s*.028,-.21,1.912),(s*.044,-.194,1.865)],
         [.015,.013,.011],ivory,"Head")
    tube([(s*.154,-.041,1.85),(s*.146,-.081,1.765),(s*.081,-.166,1.735),(0,-.187,1.735)],
         [.021,.032,.030,.026],bone,"Jaw")
    for i in range(4):
        x=s*(.015+i*.026)
        y=-.196+.018*(i/3)**2
        oval((x,y,1.803+.006*i),(.013,.015,.021 if i!=3 else .029),ivory,"Head",s*.05,n=10,steps=6)
        oval((x,y+.009,1.755+.002*i),(.012,.012,.016),ivory,"Jaw",n=10,steps=6)
jewel((0,-.187,1.898),.029,.043,.005,shadow,"Head")

# A flared funerary coronet: silver lancets, gilded bevels, garnets and arches.
loft([(2.035,.212,.172,0,0),(2.068,.239,.204,0,0),(2.135,.255,.212,0,0),
      (2.166,.252,.210,0,0)],crown,"Head",48)
for z,rx,ry in [(2.062,.241,.207),(2.143,.258,.218)]:
    loft([(z,rx,ry,0,0),(z+.014,rx+.003,ry+.003,0,0)],trim,"Head",48)
for i in range(8):
    a=tau*i/8
    def pr(w, r, z):
        return (sin(a)*r+cos(a)*w,-cos(a)*r*.85+sin(a)*w,z)
    tall=.445 if i in (0,4) else .37 if i%2==0 else .266
    base=2.125
    profile=[(-.105,0),(-.079,.24),(-.044,.52),(0,1),(.044,.52),(.079,.24),(.105,0),(0,-.075)]
    edge=[pr(w,.248+.092*h,base+tall*h) for w,h in profile]
    ridge=point(pr(0,.296,base+tall*.32),"Head")
    back=point(pr(0,.238,base+tall*.32),"Head")
    ids=[point(v,"Head") for v in edge]
    for j in range(len(ids)):
        k=(j+1)%len(ids)
        face((ids[k],ids[j],ridge),crown,False)
        face((ids[j],ids[k],back),iron,False)
    for s in [-1,1]:
        tube([pr(s*.093,.254,base+.006),pr(s*.049,.301,base+tall*.49),pr(0,.341,base+tall)],
             [.012,.010,.003],trim,"Head",6)
    tube([pr(0,.29,base+.02),pr(0,.304,base+tall*.32),pr(0,.337,base+tall*.88)],
         [.012,.011,.003],silver,"Head",6)
    # Circular rivets around the band contrast with the long knife-shaped points.
    oval(pr(0,.260,2.107),(.024,.023,.032),amethyst,"Head",n=12,steps=7)
    b=a+pi/8
    tube([pr(.04,.306,base+tall*.58),(.272*sin(b),-.237*cos(b),2.19),
          (.285*sin(a+pi/4)-.038*cos(a+pi/4),-.25*cos(a+pi/4)-.038*sin(a+pi/4),2.27)],
         [.012,.016,.010],brass,"Head",7)


# Wreckna carries an open grimoire on the left palm. In this local frame u
# crosses the gutter, v runs along the spine, and h measures the stacked leaves.
parchment = pigment("Book of Spells parchment", "E5CDA0", 0, .83)
leather = pigment("Book of Spells binding", "35344F", .11, .61)
ink = pigment("Book of Spells ink", "254455", 0, .80)
def folio(u, v, h=0):
    camber = .065 * (1 - math.exp(-abs(u) / .068)) - .12 * abs(u)
    return (.526 + u, -.355 - v, .963 - .31*v + camber + h)

def book_board(side, width, half_length, bottom, top, mat):
    # Closed solids have curved top and bottom faces and a visible fore edge.
    steps = 8
    perimeter = [(width*i/steps, -half_length) for i in range(steps + 1)]
    perimeter += [(width*i/steps, half_length) for i in range(steps, -1, -1)]
    layers = [[point(folio(side*u, v, h), "LeftHand") for u,v in perimeter] for h in (bottom, top)]
    lower, upper = layers
    def panel(indices, flip=False):
        face(indices[::-1] if (side == 1) != flip else indices, mat, False)
    for i in range(steps):
        j = len(perimeter)-1-i
        panel((upper[i],upper[i+1],upper[j-1],upper[j]))
        panel((lower[i],lower[i+1],lower[j-1],lower[j]), True)
    for i in range(len(perimeter)):
        j = (i+1) % len(perimeter)
        panel((lower[i],lower[j],upper[j],upper[i]))

def stroke(path, h, radius, mat):
    tube([folio(u,v,h) for u,v in path],radius,mat,"LeftHand",6)

for side in (-1, 1):
    book_board(side,.232,.169,-.018,-.004,leather)
    # Offsetting the signatures leaves a little relief along the cut page edges.
    for layer, width in enumerate((.219,.224,.220,.222)):
        book_board(side,width,.158-layer*.0007,-.004+layer*.009,.005+layer*.009,parchment)
    for end in (-1,1):
        stroke([(side*.231,end*.125),(side*.231,end*.166),(side*.190,end*.166)],-.008,.006,brass)
    stroke([(side*.027,-.128),(side*.027,.128)],.034,.0027,brass)
    stroke([(side*.198,-.128),(side*.198,.128)],.034,.0027,brass)
    for v in (-.125,.125):
        stroke([(side*x,v) for x in (.027,.060,.100,.14,.198)],.034,.0027,brass)

# An eclipsed sun on the illuminated verso, and three rows of sigils on the recto.
for radius, mat in ((.057,ink),(.044,brass)):
    stroke([(-.111+radius*cos(tau*i/28),.029+radius*sin(tau*i/28)) for i in range(29)],.035,.0032,mat)
for i in range(8):
    a = tau*i/8
    stroke([(-.111+r*cos(a),.029+r*sin(a)) for r in (.064,.075)],.035,.0028,ink)
stroke([(-.138,.030),(-.111,.046),(-.085,.030),(-.111,.014),(-.138,.030)],.035,.0031,ink)
for v in (-.080,-.096):
    stroke([(-.163,v),(-.134,v+.002),(-.101,v),(-.059,v+.002)],.035,.0026,ink)
glyphs = [
    [(0,0),(.5,1),(1,0)], [(0,1),(.8,.65),(0,.35),(.7,0)],
    [(0,0),(0,1),(1,.62),(0,.5)], [(0,.8),(.65,1),(.35,0),(1,.32)],
]
for row, v in enumerate((.050,-.010,-.070)):
    for column in range(4):
        u = .042 + column*.037
        stroke([(u+x*.021,v+y*.025) for x,y in glyphs[(column+row)%4]],.035,.0028,ink)
stroke([(.052,.096),(.090,.096),(.111,.105),(.131,.096),(.17,.096)],.035,.0038,brass)
# The ribbon emerges between pages at the foot of the spine.
ribbon = [(-.013,-.136,.034),(.006,-.136,.034),(.004,-.182,.022),(-.004,-.209,-.014),
          (-.012,-.201,-.010),(-.021,-.211,-.017),(-.017,-.181,.022)]
face([point(folio(u,v,h),"LeftHand") for u,v,h in ribbon],lining,False)


# Left side is bare bone. The right is a lacquered, pinned mechanical limb.
for label,s in [("Right",-1),("Left",1)]:
    upper,lower,hand=(label+n for n in ("Arm","ForeArm","Hand"))
    mech=label=="Right"
    def p(x,y,z): return (s*x,y,z)
    oval(p(.345,0,1.50),(.116,.119,.121),iron if mech else bone,upper)
    if mech:
        oval(p(.365,-.013,1.515),(.143,.140,.125),red,upper)
        for i in range(3):
            tube([p(.274,-.077,1.53-i*.028),p(.365,-.147,1.54-i*.025),p(.458,-.103,1.51-i*.028)],
                 [.009,.012,.006],trim if i==0 else inlay,upper,7)
        tube([p(.37,0,1.43),p(.409,0,1.36),p(.45,-.009,1.22)],
             [.066,.081,.050],red,upper,14)
        tube([p(.395,-.062,1.41),p(.423,-.07,1.34),p(.457,-.047,1.24)],
             [.018,.017,.011],inlay,upper)
    else:
        tube([p(.35,0,1.46),p(.383,.014,1.40),p(.417,.009,1.29),p(.46,-.014,1.19)],
             [.057,.051,.027,.055],bone,upper,12)
    oval(p(.46,-.014,1.18),(.065,.065,.055),brass if mech else bone,lower)
    if mech:
        for k in [-1,1]:
            tube([p(.46+k*.035,-.015,1.17),p(.47+k*.035,-.084,1.095),p(.486+k*.028,-.167,1.015)],
                 [.020,.023,.018],silver,lower,9)
        tube([p(.478,-.048,1.156),p(.493,-.083,1.132),p(.507,-.158,1.055),p(.494,-.168,1.018)],
             [.071,.089,.065,.047],red,lower,12)
        tube([p(.477,-.102,1.17),p(.493,-.155,1.12),p(.507,-.204,1.05)],
             [.014,.019,.009],inlay,lower)
        oval(p(.522,-.025,1.18),(.017,.038,.038),inlay,lower)
    else:
        for k in [-1,1]:
            tube([p(.46+k*.024,-.014,1.18),p(.47+k*.028,-.088,1.089),p(.49+k*.022,-.17,1.005)],
                 [.028,.018,.023],bone,lower)
    if not mech:
        # Supinated palm under the binding, with the thumb hooked over the near
        # edge and fingertips following the underside of the two covers.
        oval(p(.492,-.223,.975),(.062,.069,.029),bone,hand)
        for i, reach in enumerate((.080,.103,.098,.075)):
            x=.450+i*.027
            tip_x=x+(i-1.5)*.009
            tip_y=-.267-reach
            tip_z=folio(tip_x-.526,-.355-tip_y,-.025)[2]
            tube([p(x,-.251,.973),p(x,-.285,.967),p(tip_x,tip_y+.018,tip_z-.013),p(tip_x,tip_y,tip_z)],
                 [.014,.013,.010,.006],ivory,hand,8)
        tube([p(.447,-.203,.981),p(.424,-.183,1.018),p(.415,-.191,1.070),p(.425,-.215,1.076)],
             [.019,.017,.013,.007],ivory,hand,9)
        continue

    oval(p(.493,-.185,.968),(.061,.040,.064),red if mech else bone,hand)
    for i in range(4):
        x=.449+i*.027
        length=[.087,.113,.108,.078][i]
        tube([p(x,-.196,.939),p(x+(i-1.5)*.005,-.207,.939-length*.48),
              p(x+(i-1.5)*.010,-.236,.939-length),p(x+(i-1.5)*.010,-.258,.943-length)],
             [.014,.014,.010,.003],red if mech else ivory,hand,8)
        if mech: oval(p(x,-.209,.94),(.014,.011,.015),trim,hand,n=10,steps=6)
    tube([p(.446,-.185,.995),p(.417,-.201,.960),p(.408,-.235,.938)],
         [.019,.017,.006],red if mech else ivory,hand)


# A short brocade shoulder yoke makes the gold visible from the front and overhead.
def yoke_point(t,a):
    s=sin(a)
    front=max(0,-cos(a))
    return ((.144+.273*t)*s,(.102+.114*t)*cos(a),
            1.628-.096*t-.122*front*t**2+.031*abs(s)*sin(pi*t))
ys=[i/9 for i in range(10)]
angs=[-pi+.19+(tau-.38)*j/84 for j in range(85)]
rings([[yoke_point(t,a) for a in angs] for t in ys],gold,"Spine",closed=False)
for t in [.13,.80,.98]:
    tube([yoke_point(t,a) for a in angs],.008 if t!=.98 else .011,embroidery,"Spine",6)
for i in range(29):
    a=-2.91+5.82*i/28
    tube([yoke_point(.74,a-.045),yoke_point(.42,a),yoke_point(.74,a+.045)],.0048,brass,"Spine",5)
for s in [-1,1]:
    # Hip guards: three nested, individually bevelled leaves.
    for i in range(3):
        x=s*(.159+.025*i)
        z=.986-i*.039
        jewel((x,-.115+i*.017,z),.045,.103,.026,iron,"Hips")
        tube([(x,-.146+i*.017,z+.08),(x,-.15+i*.017,z),(x,-.140+i*.017,z-.088)],
             [.007,.007,.002],brass,"Hips",6)
jewel((0,-.182,1.067),.091,.061,.019,trim,"Hips")
jewel((0,-.201,1.067),.063,.038,.013,iron,"Hips")
jewel((0,-.217,1.067),.028,.024,.01,amethyst,"Hips")

# Exposed elbow gear, strapped enamel plates and a long central vambrace ridge.
for k in range(12):
    a=tau*k/12
    oval((-.514,-.014+.053*cos(a),1.18+.053*sin(a)),(.014,.012,.012),brass,"RightForeArm",n=8,steps=5)
oval((-.528,-.014,1.18),(.016,.034,.034),iron,"RightForeArm",n=16,steps=8)
oval((-.544,-.014,1.18),(.012,.017,.017),inlay,"RightForeArm",n=12,steps=6)
for i in range(3):
    t=i/2
    x=-.394-.045*t
    z=1.392-.11*t
    tube([(x+.049,-.034,z),(x+.025,-.073,z-.005),(x-.017,-.074,z-.016),(x-.050,-.046,z-.021)],
         [.009,.012,.012,.009],brass,"RightArm",8)
for s in [-1,1]:
    tube([(-.474+s*.034,-.102,1.164),(-.493+s*.045,-.147,1.112),(-.505+s*.032,-.199,1.053)],
         [.007,.012,.007],brass,"RightForeArm",7)
# Embossed death mask on the pauldron. The hinge and trim remain dark between glowing plates.
oval((-.362,-.143,1.518),(.044,.015,.041),brass,"RightArm",n=16,steps=8)
for s in [-1,1]:
    oval((-.362+s*.018,-.156,1.52),(.013,.006,.010),iron,"RightArm",n=10,steps=5)
for i in range(3):
    tube([(-.375+.013*i,-.152,1.500),(-.375+.013*i,-.151,1.481)],.0055,trim,"RightArm",6)
# Split channels in each lancet catch the light inside the already gilded outlines.
for i in range(8):
    a=tau*i/8
    h=.445 if i in (0,4) else .37 if i%2==0 else .266
    def lancet(w,r,z): return (sin(a)*r+cos(a)*w,-cos(a)*r*.85+sin(a)*w,z)
    for s in [-1,1]:
        tube([lancet(0,.300,2.17),lancet(s*.030,.310,2.125+h*.36),lancet(0,.326,2.125+h*.62)],
             [.006,.007,.003],brass,"Head",6)


# The outer aspect of the prosthesis has a recessed core set in a bolted bezel.
# These plates read from high board angles as well as in the archive.
oval((-.450,-.059,1.548),(.047,.058,.054),iron,"RightArm",n=16)
oval((-.480,-.081,1.558),(.023,.044,.038),brass,"RightArm",n=16)
oval((-.497,-.088,1.559),(.017,.031,.025),inlay,"RightArm",n=14)
for j in range(6):
    a=tau*j/6
    oval((-.482,-.081+.044*cos(a),1.558+.039*sin(a)),(.008,.008,.008),silver,"RightArm",n=8,steps=5)
for d in [-.014,.014]:
    tube([(-.451,-.044+d,1.396),(-.48,-.055+d,1.32),(-.490,-.046+d,1.255)],
         [.010,.012,.007],inlay,"RightArm",7)
tube([(-.538,-.061,1.15),(-.562,-.104,1.104),(-.552,-.16,1.051)],
     [.021,.027,.010],iron,"RightForeArm",9)
tube([(-.548,-.069,1.15),(-.576,-.108,1.104),(-.56,-.165,1.051)],
     [.011,.014,.006],inlay,"RightForeArm",8)

mesh = bpy.data.meshes.new("Wreckna miniature")
mesh.from_pydata(vertices, [], faces)
mesh.update()
body = bpy.data.objects.new("Wreckna vestments and ossuary",mesh)
scene.collection.objects.link(body)
for mat in palette.values(): mesh.materials.append(mat)
slots={name:i for i,name in enumerate(palette)}
for poly,(name,smooth) in zip(mesh.polygons,face_styles):
    poly.material_index=slots[name]
    poly.use_smooth=smooth

# Bake patina into vertex colours so the miniature needs no atlas downloads.
# Creases are darker than raised brocade, and the face warms toward the jaw.
base_colors={name:tuple(mat.diffuse_color) for name,mat in palette.items()}
patina=mesh.color_attributes.new(name="Patina",type="BYTE_COLOR",domain="CORNER")
for poly,(name,_) in zip(mesh.polygons,face_styles):
    for li in poly.loop_indices:
        x,y,z=vertices[mesh.loops[li].vertex_index]
        grain=.5+.5*sin(54*x+13*z)*sin(29*y-24*z)
        if name in (gold,velvet,lining):
            fold=.5+.5*cos(12*math.atan2(x/.49,(y-.10)/.34)+1.8*(1.57-z)/1.32)
            value=.66+.25*fold+.09*grain
        elif name in (bone,ivory):
            value=.77+.16*grain+.07*min(1,max(0,(z-1.84)*4))
        elif name in (crown,brass,trim):
            value=.73+.27*grain
        else:
            value=.85+.15*grain
        r,g,b,_=base_colors[name]
        patina.data[li].color=(r*value,g*value*(.98+.02*grain),b*value*(.94+.06*grain),1)
for name,mat in palette.items():
    tree=mat.node_tree
    shader=tree.nodes.get("Principled BSDF")
    color=tree.nodes.new("ShaderNodeVertexColor")
    color.layer_name="Patina"

    tree.links.new(color.outputs["Color"],shader.inputs["Base Color"])

for name in joints:
    group=body.vertex_groups.new(name=name)
    batches=defaultdict(list)
    for index, influences in enumerate(weights):
        if influences.get(name,0)>0: batches[influences[name]].append(index)
    for w,ids in batches.items(): group.add(ids,w,'REPLACE')

rig=bpy.data.armatures.new("Wreckna skeleton")
arm=bpy.data.objects.new("Wreckna",rig)
scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active=arm
arm.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for name,(start,end,parent) in joints.items():
    b=rig.edit_bones.new(name)
    b.head,b.tail=start,end
    if parent: b.parent=rig.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
body.parent=arm
body.modifiers.new("Skin","ARMATURE").object=arm
animation=arm.animation_data_create()

# Poses use model-space axes, then convert into each joint's local rest basis.
# Attack reaches the generic combat impact at 10/24 seconds.
def key_pose(frame, turns, lift=0):
    for b in arm.pose.bones:
        basis=b.bone.matrix_local.to_quaternion()
        rotation=Euler(tuple(math.radians(v) for v in turns.get(b.name,(0,0,0)))).to_quaternion()
        b.rotation_mode="QUATERNION"
        b.rotation_quaternion=basis.inverted() @ rotation @ basis
        b.keyframe_insert("rotation_quaternion",frame=frame,group=b.name)
        if b.name=="Hips":
            b.location=basis.inverted() @ Vector((0,0,lift))
            b.keyframe_insert("location",frame=frame,group=b.name)

rest={"LeftForeArm":(-32,0,0),"RightForeArm":(-17,-5,2),"LeftHand":(31,5,1),"RightArm":(0,-5,0)}
def clip(name,keys):
    action=bpy.data.actions.new(name)
    animation.action=action
    for frame,turns,lift in keys: key_pose(frame,{**rest,**turns},lift)
    slot=animation.action_slot
    animation.action=None
    track=animation.nla_tracks.new()
    track.name=name
    strip=track.strips.new(name,1,action)
    strip.action_slot=slot
    track.mute=True

clip("Hover",[
    (1,{},0),(25,{"Spine":(-2,0,2),"Head":(2,3,-4),"Jaw":(3,0,0),"LeftForeArm":(-36,0,-3),
                    "Cape":(4,1,0),"Hem":(-7,2,1)},.038),
    (49,{"Spine":(2,0,-2),"Head":(-2,-3,5),"RightHand":(-8,-3,4),"Hem":(5,-2,-1)},-.012),(73,{},0)])
clip("Glide",[
    (1,{"Spine":(9,0,0),"Head":(-8,0,0),"Cape":(12,0,0),"Hem":(15,0,0),"RightArm":(8,-7,0)},.018),
    (13,{"Spine":(12,0,3),"Head":(-9,0,-2),"Cape":(18,0,1),"Hem":(20,1,0),"RightArm":(14,-9,0)},.055),
    (25,{"Spine":(9,0,0),"Head":(-8,0,0),"Cape":(12,0,0),"Hem":(15,0,0),"RightArm":(8,-7,0)},.018)])
clip("Cast",[(1,{},0),(6,{"Spine":(-8,1,-18),"Head":(1,0,12),"RightArm":(-38,22,-8),
                            "RightForeArm":(-62,0,3),"LeftArm":(8,-16,0),"Cape":(-8,0,3)},.045),
             (11,{"Spine":(12,0,23),"Head":(-9,0,-17),"Jaw":(13,0,0),"RightArm":(-87,3,10),
                  "RightForeArm":(8,0,0),"RightHand":(-17,0,0),"LeftArm":(12,-18,0),"Hem":(-16,0,-4)},.014),
             (16,{"Spine":(8,0,14),"RightArm":(-70,3,7),"RightForeArm":(5,0,0),"Hem":(-13,0,-3)},.002),
             (25,{},0)])
clip("Ward",[(1,{},0),(6,{"Spine":(-6,0,-10),"RightArm":(-40,8,0),"RightForeArm":(-60,-24,0),
                            "LeftArm":(-24,-17,0),"LeftForeArm":(-43,25,0),"Head":(7,0,6)},.015),
             (15,{"Spine":(-9,0,-8),"RightArm":(-44,8,0),"RightForeArm":(-54,-24,0),
                  "LeftArm":(-27,-13,0),"LeftForeArm":(-46,27,0),"Cape":(-11,0,2)},-.018),(24,{},0)])
clip("Fall",[(1,{},0),(9,{"Head":(-12,0,6),"Spine":(-12,0,0),"RightArm":(8,23,0),"Jaw":(15,0,0)},.06),
             (19,{"Hips":(-45,-24,-9),"Head":(16,0,6),"Spine":(-8,-12,1),"Cape":(18,0,0)},-.30),
             (30,{"Hips":(-80,-15,-9),"Head":(21,0,14),"Spine":(6,2,8),"RightArm":(5,32,12),
                  "LeftForeArm":(-25,-7,0),"Cape":(23,0,0),"Hem":(14,0,0)},-.65)])
for b in arm.pose.bones:
    b.rotation_quaternion.identity()
    b.location=(0,0,0)
scene.frame_set(1)
destination=Path(sys.argv[sys.argv.index("--")+1])
bpy.ops.export_scene.gltf(filepath=str(destination),export_format="GLB",export_animation_mode="NLA_TRACKS",
                          export_force_sampling=True,export_frame_range=False,export_yup=True,
                          export_texcoords=False,export_cameras=False,export_lights=False)
