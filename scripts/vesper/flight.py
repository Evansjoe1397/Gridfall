"""Hand targets and folding flight feathers, sampled at 30 Hz."""
import animate as A
import figure as F

A.STANCE.update(lt=(.162,-.115,.115),rt=(-.17,.155,.115),hips=(0,0,-.071),
                lh=(.32,-.34,1.56),rh=(-.36,-.17,1.39),lf=(.08,-1,-.38),rf=(-.2,-.55,-.84),
                lp=(-1,0,0),rp=(1,0,0),lg="cup",rg="cup",wings=(0,0),fold=0)


class Raptor(A.Puppet):
    def pose(self,p,dt,wind,extra):
        rot,pos=super().pose(p,dt,wind,extra)
        # The owl has long rigid talons. Keep the sole flat on the board,
        # pitching the toes only as the ankle clears the floor.
        for side in ("Left", "Right"):
            foot = side + "Foot"
            lift = min(1., max(0., (pos[foot].z - .115) / .16))
            rot[foot] = A.quat((0,0,0)).slerp(rot[foot], lift)
        for side,s,spread in zip(("Left","Right"),(1,-1),p["wings"]):
            for i in range(9):
                f=i/8
                n=side+"Vane"+str(i)
                pitch=5+f*26+spread*(25+61*f)
                fold=p["fold"]
                pitch += fold*(48+77*f-pitch)
                rot[n]=rot["Chest"] @ A.quat(((7+spread*8)*(1-fold),-s*pitch,-s*fold*(80+9*f)))
        return rot,pos


def clips(arm):
    def bake(name,keys,*args,**kwargs):
        A.bake(arm,name,keys,*args,puppet_type=Raptor,**kwargs)
    home=dict(A.STANCE)
    bake("Idle",[(0,{}),(1.2,dict(head=(-5,5,0),wings=(.095,.075),hips=(0,0,-.052))),
        (1.42,dict(head=(3,-9,34))),(2.3,dict(head=(8,-15,37),wings=(.02,0))),
        (2.54,dict(head=(1,2,-11),lh=(.36,-.39,1.67),lg="fan")),
        (3.4,dict(head=(-4,1,-7),wings=(.16,.19))),(4.8,home)],True,step=2)
    for name,length,reach in [("Walk",1,.21),("Run",.63333,.31)]:
        bake(name,[(0,dict(spine=(9,0,0),head=(-9,0,0),wings=(reach,reach),lh=(.36,-.12,1.38))),
                   (length,{})],True,(0,.38,0),A.stride(length,reach,reach*.41,.022,.018,1))
    wide=dict(A.WIDE,wings=(1.03,1.03),hips=(0,0,-.046),head=(-9,0,0))
    crouch=dict(hips=(0,0,-.24),spine=(16,0,0),head=(-9,0,0))
    bake("Rake",[(0,{}),(.24,dict(chest=(2,0,-38),head=(0,0,34),rh=(-.59,-.12,1.96),rg="fan",wings=(.49,1.2))),
        (.38,dict(rh=(-.26,-.59,1.83),rf=(.52,-1,-.1),chest=(10,0,0),head=(-9,0,0))),
        (.48,dict(rh=(.25,-.53,1.37),chest=(12,0,43),head=(-9,0,-31),hips=(0,-.16,-.18),wings=(.84,.12),lh=(.51,.1,1.68))),
        (.62,dict(rg="fist",wings=(.63,0))), (1.07,home)])
    bake("Dive",[(0,{}),(.25,crouch),(.44,dict(wide,hips=(0,.04,.16),spine=(-8,0,0),lt=(.2,-.08,.38),rt=(-.16,.24,.46))),
        (.63,dict(hips=(0,-.24,-.11),lt=(.19,-.4,.115),rt=(-.16,.16,.18),spine=(27,0,0),head=(-25,0,0),
            lh=(.14,-.65,1.64),rh=(-.14,-.65,1.64),lf=(0,-1,0),rf=(0,-1,0),wings=(.08,.08))),
        (.75,dict(hips=(0,-.27,-.28),wings=(.23,.23),lg="fist",rg="fist")),
        (1.01,dict(wings=(.78,.78),spine=(4,0,0),head=(-3,0,0),hips=(0,-.12,-.12),lt=(.17,-.22,.21))),
        (1.35,home)])
    guard=dict(crouch,wings=(.61,.61),fold=1,lh=(-.06,-.4,1.64),rh=(.06,-.46,1.83),lg="fist",rg="fist")
    bake("Mantle",[(0,{}),(.15,wide),(.31,guard),(.56,dict(hips=(0,.11,-.26))),(.81,guard),(1.04,dict(fold=0,wings=(.84,.84))),(1.33,home)])
    bake("Parry",[(0,{}),(.19,dict(lh=(.12,-.47,1.95),lf=(-.9,0,.4),chest=(6,0,-24),wings=(.8,.26))),
        (.41,dict(lh=(.57,-.29,1.78),lf=(1,-.23,.1),chest=(0,0,22),head=(0,0,-22),wings=(1.19,.06),hips=(-.08,.09,-.13))),
        (.68,dict(lh=(.53,-.23,1.5))),(.99,home)])
    bake("Zenith",[(0,{}),(.32,guard),(.6,dict(wide,fold=0,wings=(1.31,1.31),lh=(.33,-.18,2.24),rh=(-.33,-.18,2.24),spine=(-10,0,0))),
        (.94,dict(wide,spine=(0,0,0))), (1.54,home)])
    bake("Fall",[(0,{}),(.24,dict(wide,spine=(-16,0,0))),(.6,crouch),
        (.92,dict(hips=(0,0,-.86),turn=(69,0,0),spine=(9,0,0),head=(-8,0,0),wings=(.8,.8),lh=(.54,.22,1.42),rh=(-.56,.15,1.42))),
        (1.33,dict(turn=(83,0,0),hips=(0,0,-.93),spine=(5,0,0),wings=(.45,.52)))])

