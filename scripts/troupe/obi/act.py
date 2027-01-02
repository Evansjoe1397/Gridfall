"""Obi Wan's performances: open hands, kicks from the hip, and the Force; the saber comes out for three of his cards.

`saber` in a clip's cues lists [time, place]: where the hilt is from then on ("belt" or "hand"). The model shows it by
scaling the two hilt bones; `blade` lists [lit, out] in seconds, and effects draw the blade from the Saber bone.
"""
import bpy
import numpy as np

import stage as T
from animate import blinks, breathe, glances, layers, speech
from dance import dance
from stage import A, CUES, E, both, clip as _clip, on, rod, steps, strain, stride

A.HANDS.update(grip=(44, 62, 68, 70, 70), blade=(10, 2, 3, 5, 8), two=(36, -2, 0, 76, 82), push=(-10, -4, -2, 0, 4))
REST = E.REST
CALM = dict(hips=(.0, .004, -.022), turn=(0, 0, -8), spine=(1, 0, -2), chest=(-1, 0, -2), neck=(2, 0, 0), head=(5, 0, 10), brow=-.3,
            lh=(.300, -.170, 1.235), lf=(-.18, -.72, -.66), lp=(-.95, .05, .10), le=(.75, .75, -.1), lg="soft", ls=2,
            rh=(-.300, -.150, 1.230), rf=(.18, -.72, -.66), rp=(.95, .05, .10), re=(-.75, .75, -.1), rg="soft", rs=2,
            lt=(.150, -.120, .108), rt=(-.140, .080, .108), la=(0, 8), ra=(0, -22), lk=(.14, 0, 0), rk=(-.12, 0, 0))
for book in (A.STANCE, REST):
    book.update(CALM)
WAIT = dict(REST)
FACE = on(blink=.02, brow=-1)
# His defence image: low and wide, one open hand far out, the other guarding the heart.
GUARD = on(hips=(0, .030, -.235), turn=(2, 0, -30), spine=(2, 0, -6), chest=(0, 0, -10), head=(3, 0, 44), lt=(.140, -.380, .108), rt=(-.190, .320, .108), la=(0, 2), ra=(6, -50), lk=(.10, 0, 0), rk=(-.25, 0, 0),
           lh=(.200, -.600, 1.720), lf=(.02, -.35, .93), lp=(.0, -.94, -.34), le=(1, .1, -.5), lg="open", ls=4, rh=(-.060, -.300, 1.560), rf=(.55, -.60, .55), rp=(.25, -.75, -.60), re=(-.9, .5, -.6), rg="open", rs=3, **FACE)
FISTS = on(lh=(.170, -.400, 1.640), lf=(-.10, -.72, .68), lp=(-.90, .05, -.20), le=(.8, .6, -.6), lg="fist", ls=0, rh=(-.170, -.290, 1.580), rf=(.15, -.72, .68), rp=(.90, .05, -.20), re=(-.8, .6, -.6), rg="fist", rs=0)
READY = on(FISTS, hips=(0, .010, -.120), turn=(3, 0, -26), spine=(3, 0, -6), chest=(3, 0, -8), head=(2, 0, 38), lt=(.120, -.270, .108), rt=(-.150, .250, .108), la=(4, 4), ra=(20, -40), **FACE)
# Soresu: blade over the head, two fingers at the enemy.
SORESU = on(hips=(0, .050, -.200), turn=(1, 0, -34), spine=(1, 0, -6), chest=(-3, 0, -12), head=(4, 0, 50), lt=(.130, -.360, .108), rt=(-.180, .300, .108), la=(0, 2), ra=(8, -50), rk=(-.25, 0, 0),
            lh=(.200, -.600, 1.650), lf=(.02, -.97, .20), lp=(-.10, -.20, -.97), le=(1, .1, -.5), lg="two", ls=3, **FACE, **rod((-.210, -.050, 2.030), (.16, -1, -.14), (.72, .20, .66), (-1, .3, .0)))

# On the way to and from it the wrist turns in two halves, or it would tumble.
OVER = rod((-.330, -.280, 1.900), (.25, -.75, .60), (.80, -.10, .50), (-1, .3, .0))


def clip(arm, name, keys, *args, saber=((0, "belt"),), **options):
    """Bake, then key which of the two hilts can be seen."""
    _clip(arm, name, keys, *args, saber=[list(s) for s in saber], **options)
    track = arm.animation_data and arm.animation_data.nla_tracks.get(name)
    if not track:
        return
    strip = track.strips[0]
    data = arm.animation_data
    data.action, data.action_slot = strip.action, strip.action_slot
    for bone, place in (("Saber", "hand"), ("SaberBelt", "belt")):
        b = arm.pose.bones[bone]
        for i, (t, where) in enumerate(saber):
            f = round(t * A.FPS)
            if i:  # It changes between two frames.
                b.scale = (1, 1, 1) if saber[i - 1][1] == place else (.001,) * 3
                b.keyframe_insert("scale", frame=f - 1, group=bone)
            b.scale = (1, 1, 1) if where == place else (.001,) * 3
            b.keyframe_insert("scale", frame=f, group=bone)
        b.scale = (1, 1, 1)
    data.action = None


def base_clips(arm):
    quiet = lambda p, t: breathe(p, t, 5.0)
    clip(arm, "Idle", [
        (0, {}),
        (2.2, on(hips=(.014, .006, -.030), turn=(0, 1, -2), chest=(-2, 0, 0), head=(4, 0, -6))),
        # Arms into the sleeves: he can wait.
        (3.6, on(lh=(-.050, -.300, 1.480), lf=(-.97, -.10, .05), lp=(-.05, .30, -.95), le=(.8, -.1, -.6), lg="soft", rh=(.060, -.265, 1.455), rf=(.97, -.10, .05), rp=(.05, .30, .95), re=(-.8, -.1, -.6), rg="soft", head=(7, 0, 2), chest=(-1, 0, 2))),
        (6.0, on(hips=(-.010, .006, -.026), head=(4, 0, 14), chest=(-3, 0, -2))),
        (7.2, on(head=(6, 0, 11))),
        (8.6, {})], True, overlay=layers(quiet, blinks(1.0, 2.9, 5.2, 7.0), glances((1.6, -7, 0), (3.0, 0, 0), (5.4, 7, 0), (7.4, 0, 0))))
    clip(arm, "Idle_Hood", [  # He settles his hood.
        (0, {}),
        (.70, on(lh=(.165, -.300, 2.020), lf=(-.42, .30, .86), lp=(-.80, .30, -.40), le=(1, .1, -.5), lg="pinch", rh=(-.165, -.300, 2.020), rf=(.42, .30, .86), rp=(.80, .30, -.40), re=(-1, .1, -.5), rg="pinch", head=(2, 0, 2), chest=(-3, 0, 0))),
        (1.15, on(lh=(.155, -.345, 1.985), rh=(-.155, -.345, 1.985), head=(13, 0, 0), hat=(9, 0, 0), blink=.6)),
        (1.70, on(hat=(6, 0, 0), head=(11, 0, 0))),
        (2.40, on({k: WAIT[k] for k in ("lh", "lf", "lp", "le", "lg", "rh", "rf", "rp", "re", "rg")}, head=(4, 0, 8), hat=(0, 0, 0), blink=.02, chest=(-1, 0, -2))),
        (3.00, {})], overlay=layers(quiet, blinks(2.2)))
    clip(arm, "Idle_Kata", [  # Three slow movements of an old form.
        (0, {}),
        (.90, on(GUARD, brow=-.4)),
        (1.60, on(hips=(.030, -.020, -.250), turn=(2, 0, 6), chest=(0, 0, 14), head=(3, 0, -12), lh=(.040, -.340, 1.540), lf=(-.60, -.55, .55), lp=(-.20, -.75, -.60), rh=(-.300, -.580, 1.690), rf=(-.05, -.40, .91), rp=(-.05, -.91, -.40), rk=(-.12, 0, 0))),
        (2.40, on(hips=(0, .020, -.160), turn=(0, 0, -6), chest=(-4, 0, 0), head=(2, 0, 6), lh=(.420, -.330, 1.560), lf=(.55, -.60, .55), lp=(-.20, -.75, -.55), rh=(-.420, -.330, 1.560), rf=(-.55, -.60, .55), rp=(.20, -.75, -.55))),
        (3.20, on(CALM, lh=(.030, -.330, 1.500), lf=(-.30, -.45, .84), lp=(-.90, .05, -.20), lg="open", rh=(-.050, -.310, 1.440), rf=(.30, -.45, .84), rp=(.90, .05, -.20), rg="fist", head=(14, 0, 2), blink=.8)),
        (4.10, {})], overlay=layers(quiet, blinks(.5, 2.0), steps((.20, .70, "l", .04), (.35, .85, "r", .03), (2.70, 3.05, "l", .04), (2.75, 3.15, "r", .03))))

    down = on(CALM, turn=(3, 0, 0), spine=(2, 0, 0), chest=(0, 0, 0), head=(0, 0, 0), lh=(.310, -.070, 1.215), lf=(-.06, -.42, -.90), lp=(-1, -.10, .05), rh=(-.310, -.070, 1.215), rf=(.06, -.42, -.90), rp=(1, -.10, .05), lk=(.05, 0, 0), rk=(-.05, 0, 0), hips=(0, 0, 0))
    pace = on(period=.94, reach=.315, height=.064, bob=.013, crouch=.040, sway=.9, stance=.60, rise=.9, arms=(.130, .130), heel=27, width=.085)
    clip(arm, "Walk", [(0, down), (.94, {})], True, (0, .22, 0), stride(**pace), speed=round(2 * .315 / .60 / .94, 4))
    dash = on(down, turn=(14, 0, 0), spine=(9, 0, 0), chest=(5, 0, 0), neck=(-7, 0, 0), head=(-14, 0, 0), lh=(.290, -.150, 1.450), lf=(-.24, -.86, .30), lp=(-.90, .1, -.3), le=(.6, 1, -.2), lg="blade", rh=(-.290, -.150, 1.450), rf=(.24, -.86, .30), rp=(.90, .1, -.3), re=(-.6, 1, -.2), rg="blade", brow=-1)
    pace = on(period=.54, reach=.46, height=.215, bob=.030, crouch=.066, sway=1.0, stance=.30, rise=1.26, arms=(.230, .230), heel=40, width=.070)
    clip(arm, "Running", [(0, dash), (.54, {})], True, (0, .62, .05), stride(**pace), speed=round(2 * .46 / .30 / .54, 4))
    # The same three with the lit saber: while it burns, he does not hang it back on his belt.
    lit = ((0, "hand"),)
    ward = on(hips=(0, .010, -.090), turn=(1, 0, -16), spine=(1, 0, -3), chest=(-1, 0, -5), head=(4, 0, 24), lt=(.140, -.210, .108), rt=(-.150, .190, .108), la=(0, 4), ra=(6, -34),
              lh=(.290, -.210, 1.260), lg="soft", **rod((-.200, -.400, 1.370), (-.06, -.48, 1), (.32, -.90, -.30), (-.9, .5, -.3)))
    clip(arm, "Idle_Saber", [
        (0, ward),
        (1.7, on(hips=(.010, .012, -.098), chest=(-2, 0, -3), head=(3, 0, 14), **rod((-.190, -.405, 1.382), (.02, -.44, 1), (.34, -.90, -.28), (-.9, .5, -.3)))),
        (3.5, on(hips=(-.008, .008, -.086), head=(5, 0, 29), **rod((-.212, -.396, 1.362), (-.12, -.52, 1), (.30, -.90, -.32), (-.9, .5, -.3)))),
        (5.2, {})], True, overlay=layers(quiet, blinks(1.2, 3.0, 4.6), glances((1.4, -6, 0), (2.9, 0, 0))), saber=lit)
    low = on(down, **rod((-.350, -.120, 1.215), (-.26, -.88, -.34), (.05, -.36, -.90), (-.8, .8, -.1)))
    pace = on(period=.94, reach=.315, height=.064, bob=.013, crouch=.040, sway=.9, stance=.60, rise=.9, arms=(.130, .030), heel=27, width=.085)
    clip(arm, "Walk_Saber", [(0, low), (.94, {})], True, (0, .22, 0), stride(**pace), speed=round(2 * .315 / .60 / .94, 4), saber=lit)
    high = on(dash, **rod((-.345, -.190, 1.430), (-.30, .30, 1), (.14, -.95, .20), (-.8, .7, -.4)))
    pace = on(period=.54, reach=.46, height=.215, bob=.030, crouch=.066, sway=1.0, stance=.30, rise=1.26, arms=(.230, .045), heel=40, width=.070)
    clip(arm, "Running_Saber", [(0, high), (.54, {})], True, (0, .62, .05), stride(**pace), speed=round(2 * .46 / .30 / .54, 4), saber=lit)
    clip(arm, "Aim", [(0, GUARD), (.9, on(lh=(.220, -.595, 1.745), lf=(.06, -.32, .94), head=(3, 0, 42))), (1.8, on(lh=(.190, -.602, 1.730), rh=(-.060, -.300, 1.575), head=(4, 0, 45))), (2.6, {})], True, overlay=layers(lambda p, t: breathe(p, t, 2.6), blinks(2.0)))
    clip(arm, "Hit", [
        (0, {}),
        (.10, on(hips=(.010, .090, -.070), turn=(-7, 2, 8), spine=(-3, 0, 6), chest=(-10, 3, 12), neck=(-4, 0, 0), head=(-10, 5, -10), blink=1, brow=-1, jaw=.6, hat=(-6, 0, 0), lh=(.400, -.280, 1.480), lf=(.45, -.75, .1), lp=(-.2, -.3, -.9), lg="fan", rh=(-.380, -.220, 1.480), rf=(-.40, -.80, .1), rp=(.2, -.3, -.9), rg="fan", rt=(-.150, .220, .108), ra=(18, -22))),
        (.28, on(READY, hips=(.004, .060, -.150), chest=(8, 0, -2), head=(8, 3, 26), blink=.4, hat=(3, 0, 0), jaw=.1)),
        (.55, on(head=(4, 0, 32), blink=.02, hat=(0, 0, 0))),
        (.95, on(WAIT))], overlay=steps((.02, .12, "r", .03), (.60, .88, "l", .04), (.64, .92, "r", .04)))
    death(arm)


def death(arm):
    """He knows it is over. One knee, both knees, hands open on his thighs; the head sinks, and he tips over like a man asleep."""
    thighs = on(lh=(.190, -.380, 1.420), lf=(-.35, -.85, -.35), lp=(.10, .35, -.93), le=(.9, .6, .0), lg="soft", ls=0, rh=(-.190, -.380, 1.420), rf=(.35, -.85, -.35), rp=(-.10, .35, -.93), re=(-.9, .6, .0), rg="soft", rs=0)
    sit = on(lt=(.110, .400, .100), rt=(-.110, .400, .100), la=(84, 8), ra=(84, -8), lk=(.22, 0, -.9), rk=(-.22, 0, -.9))
    clip(arm, "Dead", [
        (0, {}),
        (.14, on(hips=(0, .080, -.070), turn=(-8, 0, 8), chest=(-12, 0, 10), head=(-12, 0, -8), jaw=.7, blink=.7, hat=(-8, 0, 0), lh=(.420, -.300, 1.500), lf=(.45, -.75, .2), lp=(-.2, -.4, -.9), lg="fan", rh=(-.060, -.280, 1.560), rf=(.80, -.30, .20), rp=(.10, 1, .10), re=(-.9, .2, -.6), rg="claw", rt=(-.160, .260, .108), ra=(22, -22))),
        (.60, on(hips=(0, .050, -.300), turn=(8, 0, -4), spine=(8, 0, 0), chest=(9, 0, 0), head=(12, 0, 4), blink=.6, jaw=.2, hat=(4, 0, 0), lt=(.140, -.160, .108), rt=(-.130, .400, .110), ra=(64, -8), rk=(-.10, 0, -.6), lh=(.230, -.340, 1.400), lf=(-.10, -.85, -.45), lp=(-.20, .40, -.90), lg="soft")),
        # He lets himself down. Nobody pushed him.
        (1.20, on(sit, hips=(0, .060, -.650), turn=(6, 0, 0), spine=(6, 0, 0), chest=(4, 0, 0), head=(8, 0, 0), jaw=0, brow=0, blink=.3, hat=(0, 0, 0), rh=(-.120, -.300, 1.540))),
        (1.75, on(thighs, hips=(0, .110, -.775), turn=(0, 0, 0), spine=(-1, 0, 0), chest=(-5, 0, 0), neck=(0, 0, 0), head=(-5, 0, 0), blink=.15)),
        (2.35, on(head=(-3, 0, 0), chest=(-7, 0, 0), blink=.5)),
        (2.95, on(head=(20, 0, 0), chest=(6, 0, 0), spine=(4, 0, 0), blink=1, hat=(8, 0, 0))),
        (3.25, on(head=(23, 3, 0), chest=(8, 3, 0), hips=(.010, .110, -.780), turn=(1, 4, 0))),
        (3.62, on(le=(.6, .0, .8), hips=(.120, .110, -.850), turn=(4, 48, 2), spine=(5, 10, 0), chest=(8, 10, 0), head=(20, 12, 0), lt=(-.330, .400, .115), rt=(-.360, .300, .150), lk=(0, 0, .1), rk=(0, 0, .1), lie=.5, lh=(.330, -.330, 1.560), lf=(.10, -.95, -.10), lp=(-.10, -.10, -.98), rh=(-.030, -.440, 1.430))),
        (3.86, on(hips=(.190, .110, -.888), turn=(6, 84, 4), spine=(5, 4, 0), chest=(8, 2, 0), head=(18, 4, 0), lt=(-.660, .330, .112), rt=(-.690, .160, .115), la=(88, 20), ra=(88, 8), lie=1, hat=(12, 0, 0), lh=(.300, -.520, 1.660), lf=(.20, -.95, .0), lp=(-.15, .05, -.98), rh=(.080, -.460, 1.420), rf=(.40, -.86, -.10), rp=(.10, .10, -.98))),
        (4.00, on(hips=(.190, .110, -.894), head=(17, 7, 0))),
        (4.60, on(hips=(.190, .110, -.888), head=(21, 3, 0)))], step=1, kneel=1.20, peace=2.95, down=3.86, rest=4.20)


def attacks(arm):
    light = ((0, "belt"), (.30, "hand"), (2.10, "belt"))
    clip(arm, "Light_The_Saber", [
        (0, {}),
        # Across to the hip; the hilt is in his hand, and then the light.
        (.28, on(hips=(.010, .020, -.110), turn=(3, 0, 8), chest=(6, 0, 18), spine=(3, 0, 5), head=(4, 0, -14), lh=(.360, -.160, 1.380), lf=(-.10, -.80, -.40), lp=(-.70, .30, -.50), lg="open", **rod((.120, -.230, 1.325), (.25, .55, .80), (.90, -.35, .10), (-.8, -.1, -.5)), **FACE)),
        (.46, on(READY, hips=(0, .020, -.120), lh=(.300, -.300, 1.420), lf=(.05, -.90, .0), lp=(-.60, .0, -.80), lg="open", chest=(0, 0, 4), head=(2, 0, 28), **rod((-.180, -.440, 1.560), (-.10, -.25, 1), (.30, -.92, -.10), (-.9, .4, -.5)))),
        (.66, on(lh=(.330, -.280, 1.440), **rod((-.420, -.220, 1.780), (-.45, .55, .70), (-.25, -.60, .60), (-.9, .5, -.4)), chest=(-3, 0, -20), head=(1, 0, 48), hips=(0, .050, -.110))),
        # One cut from the shoulder through the whole square.
        (.84, on(hips=(0, -.130, -.220), turn=(8, 0, -2), spine=(6, 0, 6), chest=(8, 0, 22), head=(-6, 0, -20), lt=(.130, -.420, .108), rt=(-.150, .330, .108), ra=(34, -24), jaw=.5, **rod((.160, -.560, 1.440), (.80, -.60, -.10), (.55, -.35, -.75), (-.9, .2, .1)))),
        (.98, on(hips=(0, -.120, -.225), chest=(9, 0, 34), head=(-5, 0, -32), jaw=.1, **rod((.290, -.400, 1.330), (.85, .30, -.42), (.50, -.40, -.75), (-.9, .2, .1)))),
        (1.18, on(hips=(0, -.030, -.205), chest=(2, 0, 10), head=(0, 0, 10), **rod((-.160, -.440, 1.700), (.50, -.85, .30), (.75, .0, .60), (-1, .3, .0)))),
        (1.40, on(SORESU)),
        (1.60, on(hips=(0, .046, -.196))),
        (1.74, on(OVER, hips=(0, .040, -.170), head=(4, 0, 34))),
        (1.90, on(CALM, hips=(0, .030, -.130), chest=(2, 0, 4), head=(5, 0, 12), lg="soft", lh=(.340, -.160, 1.360), **rod((-.080, -.430, 1.620), (.30, -.10, 1), (.75, -.62, .10), (-.9, .3, -.5)))),
        (2.12, on(CALM, hips=(.005, .015, -.080), chest=(4, 0, 14), head=(6, 0, -6), lg="soft", lh=(.340, -.160, 1.360), **rod((.110, -.235, 1.330), (.25, .55, .80), (.90, -.35, .10), (-.8, -.1, -.5)))),
        (2.60, on(WAIT))], saber=light, overlay=layers(steps((.30, .46, "l", .05), (.66, .84, "l", .05), (1.02, 1.28, "l", .05), (1.10, 1.36, "r", .05), (1.62, 1.82, "l", .04), (1.66, 1.90, "r", .04)), blinks(1.6, 2.2)), blade=[.44, 1.84], lit=.44, release=.84)
    # Low past the men, his fist on his hip: the attack and the steps after it.
    dance(arm, clip)
    # An open hand, a turn of the wrist, and it comes flying.
    clip(arm, "Force_Disarm", [
        (0, {}),
        (.30, on(GUARD, lh=(.210, -.660, 1.720), lf=(.03, -.72, .69), lp=(.0, -.69, -.72), lg="fan", ls=12, hips=(0, -.010, -.190))),
        (.54, on(lh=(.215, -.640, 1.700), lf=(.10, -.92, .36), lp=(-.90, -.20, -.20), lg="claw", ls=4, chest=(0, 0, -12))),
        (.72, on(hips=(0, .120, -.200), chest=(-4, 0, -34), spine=(0, 0, -10), head=(4, 0, 66), lh=(.350, -.240, 1.560), lf=(.10, -.95, .20), lp=(-.97, -.05, .05), lg="fist", rh=(-.120, -.460, 1.620), rf=(.10, -.60, .79), rp=(.05, -.79, -.60), rg="open")),
        (.92, on(hips=(0, .100, -.190), lh=(.340, -.260, 1.580))),
        # He looks at what he took, and lets it fall.
        (1.20, on(hips=(0, .040, -.120), chest=(0, 0, -10), spine=(0, 0, -2), head=(10, 0, 20), lh=(.250, -.420, 1.620), lf=(-.10, -.85, .50), lp=(-.30, .50, .80), lg="soft", rh=(-.240, -.260, 1.380), rf=(.20, -.85, -.10), rp=(.90, .05, -.2), rg="soft")),
        (1.40, on(lg="fan", lp=(-.60, -.30, -.60), lf=(-.05, -.85, -.10), lh=(.270, -.420, 1.560))),
        (1.95, on(WAIT))], overlay=layers(strain(.36, .68, .006, "l"), steps((.05, .28, "l", .05), (1.44, 1.74, "l", .05), (1.50, 1.80, "r", .05)), blinks(1.55)), grip=.54, release=.72)
    # Down, and the leg comes round like a scythe.
    low = on(hips=(0, .020, -.590), turn=(20, 0, 0), spine=(14, 0, 0), chest=(8, 0, 0), head=(-26, 0, 0), lt=(.120, -.040, .108), la=(40, 6), lk=(.3, 0, .2))
    clip(arm, "Cut_Them_Legs", [
        (0, {}),
        (.24, on(READY, low, hips=(0, .030, -.480), head=(-18, 0, 20), yaw=50, rt=(-.240, .260, .108), ra=(20, -30), lh=(.300, -.420, 1.180), lf=(.10, -.60, -.75), lp=(-.20, .70, -.70), lg="fan", rh=(-.300, -.300, 1.400), rf=(-.30, -.80, .2), rp=(.3, -.2, -.9), rg="fan")),
        (.40, on(low, yaw=-40, rt=(-.560, -.440, .185), ra=(-20, -10), rk=(0, 0, .2), lh=(.420, -.160, 1.060), lf=(.55, -.45, -.70), lp=(-.10, .60, -.75), rh=(-.380, -.340, 1.480), rf=(-.50, -.80, .2), rp=(.1, -.3, -.9))),
        (.56, on(yaw=-190, rt=(-.620, -.380, .185))),
        (.70, on(yaw=-320, rt=(-.520, -.120, .170))),
        (.90, on(READY, yaw=-372, hips=(0, .020, -.260), head=(0, 0, 34))),
        (1.10, on(READY, yaw=-360)),
        (1.65, on(WAIT, yaw=-360))], step=1, overlay=layers(steps((1.15, 1.42, "l", .05), (1.20, 1.50, "r", .05)), blinks(1.3)), sweep=.34, release=.48)
    # A bow, a greeting, and the saber from below. "Hello there."
    clip(arm, "Hello_There", [
        (0, {}),
        (.34, on(CALM, hips=(0, .010, -.040), lh=(.400, -.290, 1.500), lf=(.55, -.75, .25), lp=(.05, -.25, .96), lg="open", rh=(-.370, -.250, 1.450), rf=(-.50, -.80, .15), rp=(-.05, -.15, .98), rg="open", head=(12, 0, 6), chest=(4, 0, 0), jaw=.5, brow=.4)),
        (.74, on(head=(4, 0, 8), chest=(-2, 0, 0), jaw=.2)),
        (.94, on(hips=(.010, .030, -.190), turn=(4, 0, 12), chest=(8, 0, 22), spine=(4, 0, 6), head=(0, 0, -20), lh=(.400, -.100, 1.420), lf=(.20, -.85, -.10), lp=(-.70, .0, -.70), jaw=0, **rod((.110, -.230, 1.325), (.25, .55, .80), (.90, -.35, .10), (-.8, -.1, -.5)), **FACE)),
        # Lit in the same movement that cuts.
        (1.14, on(READY, hips=(0, -.140, -.190), turn=(3, 0, -16), chest=(-4, 0, -14), spine=(2, 0, -6), head=(0, 0, 30), lt=(.130, -.430, .108), rt=(-.150, .330, .108), ra=(34, -30), lh=(.420, -.060, 1.380), lf=(.40, -.70, -.40), lp=(-.60, .0, -.70), lg="blade", jaw=.3, **rod((-.300, -.580, 1.800), (-.55, -.50, .75), (-.10, -.72, .60), (-1, .2, -.3)))),
        (1.28, on(hips=(0, -.120, -.185), chest=(-5, 0, -24), head=(0, 0, 40), **rod((-.440, -.380, 1.900), (-.80, .10, .70), (-.45, -.60, .60), (-1, .3, -.3)))),
        (1.56, on(hips=(0, -.110, -.180), jaw=0)),
        (1.84, on(CALM, hips=(.005, .015, -.080), chest=(4, 0, 14), head=(6, 0, -6), lh=(.340, -.160, 1.360), **rod((.110, -.235, 1.330), (.25, .55, .80), (.90, -.35, .10), (-.8, -.1, -.5)))),
        (2.35, on(WAIT))], saber=((0, "belt"), (.96, "hand"), (1.83, "belt")), overlay=layers(speech((.30, .78)), steps((.96, 1.12, "l", .06), (1.60, 1.84, "l", .05), (1.66, 1.88, "r", .04)), blinks(.55, 2.1)), blade=[1.02, 1.72], greet=.34, release=1.14)


def defends(arm):
    clip(arm, "Block", [
        (0, {}),
        (.16, on(READY, hips=(0, .030, -.160), lh=(.060, -.300, 1.460), lf=(-.60, -.60, .40), lp=(-.30, .40, -.80), lg="open")),
        (.30, on(GUARD, lh=(.180, -.560, 1.800), lf=(-.14, -.20, .97), lp=(.30, -.93, -.15), lg="blade", ls=0, rh=(-.040, -.400, 1.560), rf=(.35, -.35, .87), rp=(.10, -.92, -.35), rg="blade", rs=0)),
        (.44, on(hips=(0, .080, -.250), lh=(.185, -.500, 1.790), rh=(-.030, -.360, 1.550))),
        (1.00, on(GUARD, hips=(0, .050, -.235))),
        (1.55, on(WAIT))], overlay=layers(strain(.30, .50, .008), steps((.05, .26, "l", .05), (1.05, 1.32, "l", .05), (1.12, 1.42, "r", .05)), blinks(1.2)), release=.30)
    # Parry, parry, strike, strike; faster than it can be told.
    jab = lambda s, h: on(chest=(4, 0, 24 * s), spine=(4, 0, 8 * s), head=(2, 0, 20 - 26 * s), **(dict(rh=(.030, -.680, h), rf=(.02, -.97, .05), rp=(.97, .05, -.10), rg="fist", lh=(.160, -.260, 1.600), lf=(-.20, -.72, .64), lg="fist") if s > 0 else dict(lh=(-.010, -.690, h), lf=(-.02, -.97, .05), lp=(-.97, .05, -.10), lg="fist", rh=(-.150, -.240, 1.580), rf=(.25, -.72, .62), rg="fist")))
    clip(arm, "Flurry", [
        (0, {}),
        (.14, on(READY, hips=(0, .060, -.180))),
        (.26, on(chest=(0, 0, -26), head=(2, 0, 50), lh=(.360, -.460, 1.720), lf=(.30, -.40, .86), lp=(.30, -.86, -.35), lg="blade", rh=(-.110, -.290, 1.600))),
        (.40, on(chest=(0, 0, 16), head=(2, 0, 16), rh=(-.330, -.480, 1.680), rf=(-.30, -.40, .86), rp=(-.30, -.86, -.35), rg="blade", lh=(.150, -.290, 1.560), lf=(-.20, -.72, .64), lp=(-.90, .05, -.20), lg="fist")),
        (.54, on(READY, jab(-1, 1.740), hips=(0, -.060, -.170))),
        (.68, on(READY, jab(1, 1.690), hips=(0, -.080, -.180))),
        (.82, on(READY, jab(-1, 1.560), hips=(0, -.090, -.200))),
        (.98, on(READY, jab(1, 1.760), hips=(0, -.130, -.170), jaw=.7, lt=(.120, -.360, .108), ra=(36, -30))),
        (1.16, on(jaw=.1, rh=(.020, -.640, 1.750))),
        (1.50, on(READY)),
        (1.95, on(WAIT))], step=1, overlay=layers(steps((.86, .98, "l", .04), (1.20, 1.45, "l", .04), (1.55, 1.82, "l", .04), (1.60, 1.88, "r", .04)), blinks(1.55)), parry=.26, release=.54, last=.98)
    # He sits down in the middle of it. Nothing touches him.
    lotus = on(hips=(0, .060, -.775), turn=(2, 0, 0), spine=(1, 0, 0), chest=(-3, 0, 0), head=(6, 0, 0), lt=(-.070, -.270, .135), rt=(.070, -.330, .135), la=(20, 60), ra=(20, -60), lk=(1.6, .5, -.7), rk=(-1.6, .5, -.7), blink=1, brow=.1,
               lh=(.300, -.330, 1.330), lf=(.15, -.90, .10), lp=(.05, .10, 1), le=(.9, .6, -.2), lg="seal", rh=(-.300, -.330, 1.330), rf=(-.15, -.90, .10), rp=(-.05, .10, 1), re=(-.9, .6, -.2), rg="seal")
    clip(arm, "Calmness", [
        (0, {}),
        (.24, on(hips=(0, .020, -.260), turn=(8, 0, 0), spine=(5, 0, 0), chest=(2, 0, 0), head=(6, 0, 0), blink=.5, lh=(.120, -.360, 1.500), lf=(-.30, -.45, .84), lp=(-.90, .05, -.20), lg="open", rh=(-.120, -.360, 1.500), rf=(.30, -.45, .84), rp=(.90, .05, -.20), rg="open", lt=(.060, -.160, .108), rt=(-.060, .060, .108), la=(20, 30), ra=(30, -30))),
        (.56, on(lotus)),
        (1.30, on(head=(4, 0, 0), chest=(-5, 0, 0), hips=(0, .060, -.771))),
        (1.62, on(hips=(0, .030, -.300), turn=(8, 0, 0), spine=(5, 0, 0), chest=(2, 0, 0), head=(4, 0, 0), blink=.1, lt=(.090, -.140, .108), rt=(-.080, .060, .108), la=(16, 20), ra=(26, -26), lk=(.3, 0, 0), rk=(-.3, 0, 0), lh=(.280, -.260, 1.340), rh=(-.280, -.260, 1.340), lg="soft", rg="soft")),
        (2.10, on(WAIT))], overlay=layers(steps((.06, .30, "l", .05), (.14, .40, "r", .05), (1.36, 1.60, "l", .04)), blinks(1.9)), release=.50, hold=1.30)
    # A small wave of two fingers at the level of the eyes.
    clip(arm, "Not_A_Shinobi", [
        (0, {}),
        (.34, on(hips=(0, .010, -.040), turn=(0, 0, -14), chest=(-1, 0, -8), head=(7, 0, 24), brow=-.2, lh=(.050, -.480, 1.800), lf=(-.35, -.55, .76), lp=(-.10, -.80, -.58), le=(1, .2, -.5), lg="two", ls=4, rh=(-.160, -.240, 1.420), rf=(.80, -.40, .10), rp=(.10, .60, .75), rg="soft")),
        (.66, on(lh=(.300, -.500, 1.815), lf=(.18, -.55, .80), lp=(.05, -.82, -.56), head=(6, 2, 20), jaw=.3)),
        (.96, on(lh=(.090, -.500, 1.790), lf=(-.28, -.56, .78), head=(7, -2, 25))),
        (1.24, on(lh=(.330, -.470, 1.760), lf=(.25, -.60, .75), lg="open", head=(4, 0, 18), jaw=.1)),
        (1.80, on(WAIT))], overlay=layers(speech((.50, 1.20)), blinks(.20, 1.5), steps((.05, .30, "l", .03))), release=.66, clean=1.24)
    # Up, over, and a second time off nothing at all.
    tuck = on(lt=(.110, -.260, .980), rt=(-.110, -.180, .930), la=(20, 0), ra=(30, 0), lk=(.10, 0, .5), rk=(-.10, 0, .5))
    clip(arm, "Double_Jump", [
        (0, {}),
        (.20, on(READY, hips=(0, .020, -.380), turn=(18, 0, 0), spine=(12, 0, 0), chest=(8, 0, 0), head=(-20, 0, 0), lt=(.150, -.140, .125), rt=(-.150, .100, .125), la=(14, 8), ra=(24, -8), lh=(.330, .160, 1.300), lf=(.10, .40, -.90), lp=(-.8, .1, .1), lg="open", rh=(-.330, .160, 1.300), rf=(-.10, .40, -.90), rp=(.8, .1, .1), rg="open")),
        (.29, on(hips=(0, -.030, .045), turn=(10, 0, 0), lt=(.150, -.140, .165), rt=(-.150, .100, .170), la=(36, 4), ra=(40, -4), lh=(.360, -.420, 1.600), lf=(.10, -.95, .10), lp=(-.90, .0, -.20), rh=(-.360, -.420, 1.600), rf=(-.10, -.95, .10), rp=(.90, .0, -.20))),
        (.38, on(hips=(0, -.020, .420), turn=(4, 0, 0), spine=(-2, 0, 0), chest=(-8, 0, 0), head=(-8, 0, 0), lt=(.110, .060, .560), rt=(-.110, .120, .520), la=(56, 0), ra=(60, 0), lh=(.340, -.260, 2.020), lf=(.20, -.20, .95), lp=(-.3, -.9, .1), rh=(-.340, -.260, 2.020), rf=(-.20, -.20, .95), rp=(.3, -.9, .1))),
        (.46, on(hips=(0, -.010, .530), turn=(44, 0, 0), spine=(12, 0, 0), chest=(6, 0, 0), head=(8, 0, 0), lt=(.110, .340, 1.190), rt=(-.110, .380, 1.140), la=(92, 0), ra=(96, 0), lk=(.10, 0, .3), rk=(-.10, 0, .3), lh=(.280, -.360, 1.300), lf=(-.1, -.78, -.43), lp=(-.7, .41, -.29), le=(.75, .43, .61), lg="soft", rh=(-.280, -.360, 1.300), rf=(.1, -.78, -.43), rp=(.7, .41, -.29), re=(-.75, .43, .61), rg="soft")),
        (.54, on(tuck, hips=(0, 0, .600), turn=(110, 0, 0), spine=(24, 0, 0), chest=(16, 0, 0), head=(20, 0, 0), lt=(.110, .520, 1.670), rt=(-.110, .540, 1.625), lh=(.190, .326, 1.190), lf=(-.2, .86, -.33), lp=(-.8, .18, .38), le=(.75, -.16, .74), lg="fist", rh=(-.190, .326, 1.190), rf=(.2, .86, -.33), rp=(.8, .18, .38), re=(-.75, -.16, .74), rg="fist", la=(135, 0), ra=(135, 0))),
        (.63, on(hips=(0, -.005, .655), turn=(172, 0, 0), lt=(.110, .330, 2.245), rt=(-.110, .370, 2.210), la=(185, 0), ra=(185, 0))),
        # The second jump: a push on empty air.
        (.72, on(hips=(0, -.010, .700), turn=(235, 0, 0), lt=(.110, -.250, 2.375), rt=(-.110, -.290, 2.335), la=(235, 0), ra=(235, 0), lh=(.190, .040, 1.860), lf=(-.2, -.23, .89), lp=(-.8, -.42, -.08), le=(.75, -.51, -.56), rh=(-.190, .040, 1.860), rf=(.2, -.23, .89), rp=(.8, -.42, -.08), re=(-.75, -.51, -.56))),
        (.81, on(hips=(0, -.015, .670), turn=(296, 0, 0), lt=(.115, -.590, 1.785), rt=(-.115, -.530, 1.735), la=(305, 0), ra=(305, 0))),
        (.90, on(hips=(0, -.020, .600), turn=(352, 0, 0), spine=(8, 0, 0), chest=(2, 0, 0), head=(2, 0, 0), lt=(.130, -.160, 1.020), rt=(-.130, .060, .960), la=(370, 0), ra=(380, 0), lk=(.14, 0, 0), rk=(-.12, 0, 0), le=(.75, .75, -.1), re=(-.75, .75, -.1), lh=(.460, -.180, 1.800), lf=(.80, -.30, .45), lp=(.1, -.4, -.9), lg="fan", rh=(-.460, -.180, 1.800), rf=(-.80, -.30, .45), rp=(-.1, -.4, -.9), rg="fan")),
        (1.14, on(hips=(0, .030, -.420), turn=(378, 0, 0), spine=(12, 0, 0), chest=(8, 0, 0), head=(-22, 0, 0), lt=(.180, -.200, .125), rt=(-.180, .160, .125), la=(360, 10), ra=(360, -14), lh=(.420, -.260, 1.260), lf=(.40, -.60, -.60), lp=(-.1, .6, -.8), rh=(-.420, -.200, 1.460), rf=(-.50, -.75, .1), rp=(.0, -.2, -.97))),
        (1.34, on(hips=(0, .030, -.360), turn=(372, 0, 0))),
        (1.90, on(WAIT, turn=(360, 0, -8), la=(360, 8), ra=(360, -22)))], step=1, overlay=layers(steps((1.42, 1.68, "l", .04), (1.48, 1.76, "r", .04)), blinks(1.5)), release=.24, second=.66, land=1.12)


def perks(arm):
    # He has it: the highest square in the house.
    clip(arm, "Higround_Advantage", [
        (0, {}),
        (.34, on(hips=(0, .010, -.130), turn=(4, 0, 0), chest=(4, 0, 10), head=(6, 0, -8), **rod((.110, -.235, 1.330), (.25, .55, .80), (.90, -.35, .10), (-.8, -.1, -.5)), lh=(.360, -.160, 1.380), lf=(-.05, -.85, -.35), lp=(-.90, .1, -.2), lg="open", **FACE)),
        (.60, on(hips=(0, .010, .004), chest=(-8, 0, -4), head=(-4, 0, 4), lt=(.170, -.120, .108), rt=(-.160, .080, .108), **rod((-.200, -.300, 2.020), (.02, -.05, 1), (.25, -.65, .60), (-1, .2, -.3)))),
        (.76, on(OVER, hips=(0, .030, -.090), head=(0, 0, 28))),
        (.94, on(SORESU)),
        (1.50, on(hips=(0, .044, -.194), head=(5, 0, 49))),
        (1.62, on(OVER, hips=(0, .040, -.170), head=(4, 0, 34))),
        (1.78, on(CALM, hips=(0, .030, -.130), chest=(2, 0, 4), head=(5, 0, 12), lg="soft", lh=(.340, -.160, 1.360), **rod((-.080, -.430, 1.620), (.30, -.10, 1), (.75, -.62, .10), (-.9, .3, -.5)))),
        (2.00, on(CALM, hips=(.005, .015, -.080), chest=(4, 0, 14), head=(6, 0, -6), lg="soft", lh=(.340, -.160, 1.360), **rod((.110, -.235, 1.330), (.25, .55, .80), (.90, -.35, .10), (-.8, -.1, -.5)))),
        (2.50, on(WAIT))], saber=((0, "belt"), (.36, "hand"), (1.98, "belt")), overlay=layers(steps((.62, .86, "l", .05), (.68, .92, "r", .05), (1.52, 1.72, "l", .04), (1.56, 1.80, "r", .04)), blinks(1.3, 2.1)), blade=[.44, 1.74], release=.60)
    clip(arm, "Force_Throw", [
        (0, {}),
        (.32, on(GUARD, hips=(0, .090, -.200), chest=(0, 0, -24), head=(3, 0, 56), lh=(.110, -.300, 1.540), lf=(-.35, -.65, .66), lp=(-.20, -.70, -.68), lg="claw", rh=(-.240, -.130, 1.480), rf=(.15, -.75, .60), rp=(.20, -.62, -.75), rg="claw")),
        (.48, on(hips=(0, .100, -.215))),
        (.62, on(GUARD, hips=(0, -.150, -.235), turn=(6, 0, -6), spine=(6, 0, 0), chest=(5, 0, 2), head=(-8, 0, 6), lh=(.120, -.680, 1.700), lf=(.05, -.28, .96), lp=(.0, -.96, -.28), rh=(-.100, -.670, 1.680), rf=(-.05, -.28, .96), rp=(.0, -.96, -.28), re=(-1, .1, -.5), lg="push", rg="push", ls=14, rs=14, jaw=.6, ra=(34, -34))),
        (.78, on(hips=(0, -.120, -.225), lh=(.130, -.650, 1.710), rh=(-.110, -.640, 1.690), jaw=.2)),
        (1.10, on(lh=(.135, -.645, 1.700), rh=(-.115, -.635, 1.680), jaw=0)),
        (1.70, on(WAIT))], overlay=layers(strain(.20, .52, .005), strain(.62, .88, .008), steps((.05, .30, "l", .05), (.50, .62, "l", .04), (1.15, 1.42, "l", .05), (1.24, 1.52, "r", .05)), blinks(1.3)), gather=.32, release=.62)
    clip(arm, "Force_Pull", [
        (0, {}),
        (.34, on(GUARD, hips=(0, -.060, -.210), lh=(.160, -.700, 1.700), lf=(.03, -.80, .60), lp=(.0, -.60, -.80), lg="fan", ls=16, rh=(-.100, -.620, 1.620), rf=(.0, -.80, .60), rp=(.05, -.60, -.80), re=(-1, .1, -.4), rg="fan", rs=16)),
        (.56, on(lg="claw", rg="claw", ls=4, rs=4, lh=(.165, -.680, 1.690), rh=(-.105, -.600, 1.610))),
        (.90, on(hips=(0, .160, -.250), turn=(-4, 0, -26), spine=(-2, 0, -6), chest=(-5, 0, -18), head=(6, 0, 52), lh=(.240, -.290, 1.520), lf=(.05, -.88, .46), lp=(-.60, .20, .75), lg="fist", rh=(-.240, -.180, 1.460), rf=(.20, -.88, .42), rp=(.60, .20, .75), rg="fist", jaw=.4)),
        (1.14, on(hips=(0, .150, -.240), jaw=0)),
        (1.70, on(WAIT))], overlay=layers(strain(.50, .92, .007), steps((.05, .30, "l", .05), (.62, .84, "r", .04), (1.18, 1.46, "l", .05), (1.24, 1.54, "r", .05)), blinks(1.35)), grip=.50, release=.74)
    clip(arm, "Swiftform", [
        (0, {}),
        (.40, on(hips=(0, .010, -.060), turn=(2, 0, 0), chest=(3, 0, 0), head=(13, 0, 0), blink=1, lh=(.060, -.330, 1.520), lf=(-.20, -.25, .95), lp=(-.95, .05, -.15), lg="two", rh=(-.060, -.330, 1.520), rf=(.20, -.25, .95), rp=(.95, .05, -.15), rg="two", lt=(.080, -.030, .108), rt=(-.080, .020, .108), la=(0, 6), ra=(0, -6))),
        (.74, on(hips=(0, .010, -.075), head=(14, 0, 0))),
        (.85, on(hips=(0, -.020, -.170), rh=(-.330, -.120, 1.330), rf=(-.15, -.62, -.77), rp=(.97, -.10, -.10), rg="open")),
        (.96, on(hips=(0, -.060, -.300), turn=(20, 0, -14), spine=(12, 0, -4), chest=(8, 0, -6), head=(-22, 0, 24), blink=.02, brow=-1, lt=(.120, -.330, .108), rt=(-.140, .320, .108), la=(0, 4), ra=(44, -20), lh=(.240, -.380, 1.300), lf=(.10, -.80, -.50), lp=(-.60, .50, -.60), lg="blade", rh=(-.330, .200, 1.440), rf=(-.10, .80, -.30), rp=(.90, .10, .1), rg="blade", gust=(0, .9, .25), jaw=.3)),
        (1.30, on(hips=(0, -.060, -.290), jaw=0, gust=(0, .8, .2))),
        (1.85, on(WAIT, gust=(0, 0, 0)))], overlay=layers(strain(.44, .84, .003), steps((.10, .36, "l", .04), (.76, .94, "l", .05), (1.34, 1.62, "l", .05), (1.40, 1.70, "r", .05)), blinks(1.5)), gather=.40, release=.92)
    clip(arm, "Mind_Tricks", [
        (0, {}),
        (.36, on(hips=(0, .010, -.050), turn=(0, 0, -10), chest=(-1, 0, -4), head=(9, 0, 14), blink=.2, lh=(.230, -.300, 1.930), lf=(-.62, .30, .72), lp=(-.30, .55, -.78), le=(1, .0, -.6), lg="two", rh=(-.150, -.230, 1.420), rf=(.80, -.40, .10), rp=(.10, .60, .75), rg="soft", **{"brow": -.8})),
        (.66, on(head=(11, 0, 15), blink=.9)),
        (.84, on(hips=(0, -.050, -.090), chest=(3, 0, 2), head=(-2, 0, 6), blink=.02, lh=(.060, -.560, 1.820), lf=(-.28, -.66, .70), lp=(-.10, -.74, -.66), lg="open", ls=6)),
        (1.14, on(lh=(.330, -.540, 1.800), lf=(.18, -.66, .73), lp=(.05, -.75, -.66), head=(0, 0, 2), jaw=.2)),
        (1.36, on(lh=(.340, -.530, 1.790), lg="soft")),
        (1.95, on(WAIT))], overlay=layers(speech((.84, 1.30)), steps((.68, .84, "l", .04), (1.45, 1.72, "l", .04)), blinks(1.6)), gather=.36, release=.84, sweep=1.14)
    # Kept from the old figure: the long kick from his attack image. It serves as his plain strike.
    clip(arm, "Kick", [
        (0, {}),
        (.18, on(READY, hips=(0, .030, -.170))),
        (.34, on(READY, hips=(0, -.010, -.050), turn=(-6, 0, -50), spine=(-2, 0, -4), chest=(0, 0, 8), head=(6, 0, 52), lt=(.060, -.300, .760), la=(-30, 20), lk=(.3, 0, .6), rt=(-.040, .090, .108), ra=(10, -70))),
        (.46, on(hips=(0, -.070, -.040), turn=(-16, 0, -62), chest=(4, 0, 6), head=(12, 0, 64), lt=(.030, -1.000, 1.420), la=(-78, 10), lk=(.1, 0, .2), jaw=.6, lh=(.380, -.280, 1.500), lf=(.20, -.80, .50), lp=(-.90, .1, -.1), rh=(-.240, .020, 1.640), rf=(.1, -.60, .75), rp=(.85, .0, -.3))),
        (.58, on(hips=(0, -.060, -.045), jaw=.1)),
        (.74, on(READY, hips=(0, -.010, -.060), turn=(-4, 0, -46), lt=(.060, -.320, .700), la=(-20, 16), lk=(.3, 0, .6), rt=(-.040, .090, .108), ra=(10, -70))),
        (.96, on(READY)),
        (1.45, on(WAIT))], step=1, overlay=layers(steps((1.02, 1.28, "l", .04), (1.08, 1.34, "r", .04)), blinks(1.2)), release=.46)


CARDS = {
    "light-the-saber": "Light_The_Saber", "dance-through": "Dance_Through", "force-disarm": "Force_Disarm", "cut-them-legs": "Cut_Them_Legs", "hello-there": "Hello_There",
    "block": "Block", "flurry-defensive-strikes": "Flurry", "calmness": "Calmness", "not-a-shinobi": "Not_A_Shinobi", "double-jump": "Double_Jump",
    "higround-advantage": "Higround_Advantage", "force-throw": "Force_Throw", "force-pull": "Force_Pull", "swiftform": "Swiftform", "mind-tricks": "Mind_Tricks",
}


def all_clips(arm, notes=None):
    T.finish(CARDS, notes, (base_clips, attacks, defends, perks), arm)
