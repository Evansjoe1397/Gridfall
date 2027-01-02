"""John Christ's performances. The scepter stays in his right hand and the left one works the miracles, as in his combat images.

In Spirit Form he has no scepter: the same clips are then played with an open claw instead of a grip.
"""
import numpy as np

import stage as T
from animate import blinks, breathe, glances, layers, speech
from look import SPIRIT
from stage import A, E, both, clip, on, rod, steps, strain, stride
import ribbons  # noqa: E402,F401  The mitre's ribbons lie on his collar.

A.HANDS.update(grip=(44, 58, 64, 66, 66) if not SPIRIT else (18, 34, 36, 38, 42), oath=(34, -2, 0, 76, 82), bless=(-4, -2, 0, 4, 8))
REST = E.REST
STAFF = rod((-.400, -.260, 1.250), (-.10, -.10, 1), (.06, -.98, .0))
for book in (A.STANCE, REST):
    book.update(hips=(-.008, .004, -.010), turn=(0, -1, -3), spine=(1, 1, 0), chest=(-3, 0, 2), neck=(3, 0, 0), head=(1, 0, 2), brow=-.35,
                lh=(.375, -.110, 1.215), lf=(-.04, -.50, -.86), lp=(-1, -.12, .08), le=(.65, .80, -.1),
                lt=(.145, -.070, .108), rt=(-.135, .060, .108), **STAFF)
WAIT = dict(REST)
FACE = on(blink=.02, brow=-1)
# Left side to the enemy and the scepter held back, as in his attack image.
LUNGE = on(hips=(.0, -.050, -.140), turn=(3, 0, -28), spine=(3, 0, -7), chest=(1, 0, -10), head=(-3, 0, 42), lt=(.120, -.380, .108), rt=(-.165, .320, .108), la=(0, 4), ra=(22, -38), **FACE)
SQUARE = on(hips=(0, -.02, -.110), turn=(3, 0, 0), spine=(3, 0, 0), chest=(1, 0, 0), head=(-4, 0, 0), lt=(.220, -.150, .108), rt=(-.215, .130, .108), la=(0, 12), ra=(6, -20), **FACE)
BACK = rod((-.480, -.080, 1.400), (-.34, .10, 1), (-.30, -.90, .16), (-.7, .9, -.2))
HIGH = rod((-.350, -.240, 1.800), (-.16, -.06, 1), (.10, -.90, .30), (-.9, .5, -.5))
HEART = on(lh=(.120, -.265, 1.640), lf=(-.86, -.20, .30), lp=(-.10, 1, .10), le=(.9, .1, -.7), lg="bless", ls=0)  # Open hand on his breast.
PUSH = on(lh=(.150, -.680, 1.740), lf=(.03, -.34, .94), lp=(.0, -.95, -.34), le=(1, .15, -.5), lg="fan", ls=14)
PRAY = both((-.090, -.400, 1.360), (.0, -.04, 1), (.42, -.90, .05), (-.42, -.90, .05), .10, (-.9, .5, -.5), (.9, .5, -.5))


def base_clips(arm):
    quiet = lambda p, t: breathe(p, t, 4.4)
    clip(arm, "Idle", [
        (0, {}),
        (2.0, on(hips=(.016, .006, -.012), turn=(0, 1.5, 3), chest=(-4, -1, -2), head=(0, 0, -10))),
        # He lays a hand on the cross he wears, and for a moment he is not here.
        (3.2, on(HEART, head=(9, 0, -2), chest=(-1, 0, 0), blink=.5)),
        (4.1, on(HEART, lh=(.118, -.262, 1.652), head=(13, 0, 0), blink=1, brow=.1)),
        (5.0, on(HEART, head=(8, 0, 2), blink=.3)),
        (6.1, on({k: WAIT[k] for k in ("lh", "lf", "lp", "le", "lg")}, head=(-2, 0, 12), chest=(-4, 0, 3), turn=(0, -1.5, -4), hips=(-.014, .004, -.010), blink=.02, brow=-.4)),
        (7.2, on(head=(-1, 0, 9))),
        (8.4, {})], True, overlay=layers(quiet, blinks(.8, 2.4, 6.0, 7.6), glances((1.4, -7, 0), (2.8, 0, 0), (5.4, 0, 0), (5.9, 8, -1), (7.8, 0, 0))))
    clip(arm, "Idle_Blessing", [  # He signs the board before him.
        (0, {}),
        (.80, on(lh=(.170, -.480, 1.960), lf=(-.06, -.42, .90), lp=(-.20, -.90, -.35), le=(1, .2, -.5), lg="oath", head=(-3, 0, -3), chest=(-4, 0, -4), turn=(0, 0, -4))),
        (1.30, on(lh=(.170, -.520, 1.500), lf=(-.06, -.66, .75), head=(3, 0, -3))),
        (1.75, on(lh=(.020, -.520, 1.760), lf=(-.24, -.52, .82), head=(1, 0, 4))),
        (2.25, on(lh=(.330, -.500, 1.760), lf=(.10, -.52, .85), head=(0, 0, -8))),
        (2.80, on(lh=(.260, -.500, 1.700), lf=(.10, -.60, .80), lp=(-.05, -.85, -.55), lg="bless", head=(4, 0, -5), chest=(-2, 0, -3))),
        (4.20, {})], overlay=layers(quiet, blinks(.5, 2.9)), release=2.25)
    clip(arm, "Idle_Scepter", [  # Is there a scratch on the wheel?
        (0, {}),
        (.90, on(rod((-.220, -.420, 1.320), (.10, -.10, 1), (.30, -.94, .05)), lh=(.060, -.480, 1.830), lf=(-.72, -.50, .35), lp=(-.35, .0, -.90), le=(1, .2, -.5), lg="soft", head=(-2, 2, -8), chest=(0, 0, -5), brow=.3)),
        (1.60, on(lh=(.030, -.480, 1.930), head=(-4, 3, -9), brow=-.2)),
        (2.20, on(lh=(.070, -.470, 1.840), head=(-1, 2, -8))),
        (2.90, on(rod((-.440, -.300, 1.330), (-.16, -.14, 1), (.0, -1, .05)), lh=(.330, -.220, 1.300), lf=(-.05, -.75, -.60), lp=(-.95, -.10, .10), head=(-3, 0, 6), chest=(-5, 0, 3), brow=-.3)),
        (3.80, {})], overlay=layers(quiet, blinks(1.2, 2.7), glances((.9, -3, -5), (2.6, 0, 0))))

    down = on(turn=(2, 0, 0), spine=(2, 0, 0), chest=(-2, 0, 0), head=(-1, 0, 0), lh=(.365, -.060, 1.215), lf=(-.02, -.42, -.90), lp=(-1, -.10, .05), lk=(.05, 0, 0), rk=(-.05, 0, 0), hips=(0, 0, 0),
              **rod((-.400, -.250, 1.270), (-.10, -.14, 1), (.04, -1, 0)))
    pace = on(period=1.06, reach=.285, height=.052, bob=.011, crouch=.030, sway=1.2, stance=.61, rise=.9, arms=(.120, .030), heel=24, width=.105)
    clip(arm, "Walk", [(0, down), (1.06, {})], True, (0, .20, 0), stride(**pace), speed=round(2 * .285 / .61 / 1.06, 4))
    dash = on(down, turn=(9, 0, 0), spine=(7, 0, 0), chest=(4, 0, 0), neck=(-5, 0, 0), head=(-10, 0, 0), lh=(.330, -.160, 1.430), lf=(-.24, -.86, .25), lp=(-.90, .1, -.3), le=(.6, 1, -.2), lg="fist", brow=-1,
              **rod((-.370, -.260, 1.330), (-.18, -.75, 1), (.10, -.80, -.30)))
    pace = on(period=.64, reach=.38, height=.160, bob=.024, crouch=.066, sway=1.2, stance=.33, rise=1.26, arms=(.200, .070), heel=40, width=.095)
    clip(arm, "Running", [(0, dash), (.64, {})], True, (0, .50, .05), stride(**pace), speed=round(2 * .38 / .33 / .64, 4))
    aim = on(BACK, lh=(.215, -.590, 1.660), lf=(.06, -.80, .52), lp=(-.05, -.55, -.83), le=(1, .2, -.5), lg="bless", ls=8, turn=(1, 0, -12), chest=(-2, 0, -6), head=(-1, 0, 18), hips=(0, -.010, -.040), lt=(.150, -.190, .108), rt=(-.140, .130, .108), ra=(0, -24), **FACE)
    clip(arm, "Aim", [(0, aim), (.9, on(lh=(.235, -.585, 1.690), lf=(.10, -.76, .60), head=(-1, 0, 16))), (1.8, on(lh=(.200, -.592, 1.672), head=(0, 0, 19))), (2.6, {})], True, overlay=layers(lambda p, t: breathe(p, t, 2.6), blinks(2.0)))
    clip(arm, "Hit", [
        (0, {}),
        (.10, on(hips=(.010, .080, -.050), turn=(-6, 2, 9), spine=(-3, 0, 6), chest=(-9, 3, 12), neck=(-4, 0, 0), head=(-11, 5, -12), blink=1, brow=-1, jaw=.8, lh=(.420, -.260, 1.460), lf=(.45, -.75, .1), lp=(-.2, -.3, -.9), lg="fan", rt=(-.150, .200, .108), ra=(16, -18),
                 **rod((-.460, -.200, 1.420), (-.42, .10, 1), (-.25, -.95, .1)))),
        (.28, on(HEART, hips=(.004, .066, -.095), spine=(7, 0, 4), chest=(9, 0, 8), head=(10, 3, -6), blink=.6, jaw=.3, lg="claw")),
        (.50, on(head=(5, 2, -4), blink=.1)),
        (.95, on(WAIT))], overlay=steps((.02, .12, "r", .03), (.55, .85, "r", .04)))
    death(arm)


KNEES = on(lt=(.120, .330, .125), rt=(-.120, .360, .125), la=(62, 6), ra=(62, -6), lk=(.10, 0, -.8), rk=(-.10, 0, -.8))


def death(arm):
    """His heart. He catches himself on the scepter, goes down on his knees along it, prays once more, and sinks over on his side."""
    plant = lambda x, y, z, lean=(.0, .10, 1): rod((x, y, z), lean, (.10, -.96, .20), (-.8, .6, -.1))
    knees = KNEES
    clip(arm, "Dead", [
        (0, {}),
        (.16, on(HEART, lg="claw", hips=(0, .050, -.040), turn=(-5, 0, 6), spine=(-2, 0, 4), chest=(-12, 0, 8), head=(-16, 0, -6), neck=(-4, 0, 0), jaw=.9, brow=.8, blink=.05)),
        (.52, on(hips=(.010, .030, -.110), turn=(8, 2, 4), spine=(10, 0, 2), chest=(14, 0, 4), head=(12, 4, 0), neck=(6, 0, 0), jaw=.4, blink=.6, lh=(.110, -.275, 1.620), rt=(-.150, .200, .108), ra=(18, -18), **rod((-.380, -.360, 1.180), (-.16, .06, 1), (.10, -.90, -.20)))),
        # One step, and the scepter finds the ground.
        (.94, on(hips=(0, -.090, -.190), turn=(12, -2, -4), spine=(12, 0, 0), chest=(10, 0, -4), head=(-4, -4, 6), lt=(.150, -.260, .108), la=(0, 6), rt=(-.140, .220, .108), ra=(34, -10), jaw=.2, blink=.3, **plant(-.230, -.520, .950))),
        (1.22, on(hips=(0, -.060, -.180), head=(4, -2, 2), blink=.5)),
        # His knees give way.
        (1.62, on(knees, hips=(0, .000, -.545), turn=(10, 0, 0), spine=(10, 0, 0), chest=(10, 0, 0), head=(14, 0, 0), jaw=.5, brow=.6, blink=.8, lh=(.110, -.290, 1.600), **plant(-.170, -.560, 1.240, (.0, .05, 1)))),
        (1.76, on(hips=(0, .020, -.585), head=(18, 0, 0), chest=(14, 0, 0))),
        # He looks up to his god.
        (2.34, on(hips=(0, .060, -.600), turn=(2, 0, 0), spine=(3, 0, 0), chest=(-4, 0, 0), neck=(-4, 0, 0), head=(-18, 0, 4), blink=.05, brow=.9, jaw=.35, lh=(.200, -.430, 1.560), lf=(-.05, -.40, .90), lp=(-.60, .30, .75), lg="soft", **plant(-.180, -.520, 1.230, (-.02, .03, 1)))),
        (2.80, on(head=(-20, 0, 2), lh=(.210, -.440, 1.620), jaw=.1, blink=.25)),
        # And over on his left side, as if he lay down to sleep.
        (3.20, on(hips=(.060, .060, -.640), turn=(8, 16, 4), spine=(6, 8, 0), chest=(8, 6, 0), neck=(6, 0, 0), head=(14, 10, 0), blink=1, jaw=.15, brow=0, lh=(.420, -.330, 1.360), lf=(.35, -.80, -.30), lp=(-.30, -.10, -.95), lie=.15, **rod((-.190, -.480, 1.190), (.20, .0, 1), (.10, -.96, .0)))),
        (3.56, on(hips=(.200, .060, -.830), turn=(10, 62, 8), spine=(4, 10, 0), chest=(4, 6, 0), head=(8, 10, 0), lt=(-.400, .270, .135), rt=(-.420, .130, .200), la=(60, 10), ra=(50, -4), lh=(.430, -.420, 1.620), lf=(.20, -.80, .50), lp=(-.80, -.30, -.20), lie=.65, **rod((-.060, -.520, 1.330), (.75, -.20, .55), (.15, -.95, -.10)))),
        (3.76, on(hips=(.230, .060, -.868), turn=(8, 84, 8), spine=(4, 4, 0), chest=(6, 2, 0), head=(6, 4, 0), lt=(-.700, .200, .115), rt=(-.700, .030, .120), la=(88, 10), ra=(88, -4), lk=(0, 0, .1), rk=(0, 0, .1), lh=(.330, -.470, 1.790), lf=(.0, -.90, .40), lp=(-.95, .0, .10), lg="soft", lie=1, **rod((.060, -.480, 1.385), (.93, -.28, .20), (.24, -.95, -.06)))),
        (3.92, on(hips=(.230, .060, -.880), head=(6, 7, 0))),
        (4.50, on(hips=(.230, .060, -.868), head=(10, 3, 0), chest=(8, 2, 0), rg="soft", jaw=.05))], step=1, overlay=steps((.60, .92, "l", .05)), heart=.16, knees=1.62, down=3.76, rest=4.10)


def attacks(arm):
    # His attack image: the light is gathered at the breast and thrown.
    clip(arm, "Blessed_Light", [
        (0, {}),
        (.30, on(LUNGE, BACK, hips=(0, .060, -.100), chest=(-3, 0, -22), head=(0, 0, 52), lh=(.040, -.290, 1.640), lf=(-.55, -.45, .68), lp=(-.60, .65, .30), le=(.9, .1, -.5), lg="cup")),
        (.46, on(LUNGE, BACK, PUSH, chest=(3, 0, -2), spine=(5, 0, -3), head=(-5, 0, 32), jaw=.6)),
        (.62, on(lh=(.155, -.655, 1.765), hips=(0, -.040, -.135), jaw=.2)),
        (1.05, on(lh=(.165, -.650, 1.750), ls=18, jaw=0)),
        (1.75, on(WAIT))], overlay=layers(strain(.46, .80, .006, "l"), steps((.28, .45, "l", .06), (1.15, 1.45, "l", .05), (1.25, 1.55, "r", .05)), blinks(1.35)), release=.46)
    # Water and fire: the scepter draws one great circle, and where it points evil burns away.
    clip(arm, "Cleanse", [
        (0, {}),
        (.34, on(LUNGE, hips=(0, .050, -.080), chest=(-5, 0, -26), head=(-3, 0, 56), lh=(.300, -.500, 1.640), lf=(.10, -.70, .68), lp=(-.05, -.75, -.65), le=(1, .2, -.5), lg="bless", **rod((-.480, .020, 1.860), (-.55, .35, .75), (-.25, -.50, .80), (-.8, .6, -.5)))),
        (.54, on(rod((-.420, -.330, 2.060), (-.10, -.20, 1), (.05, -.80, .50), (-1, .3, -.2)), chest=(-3, 0, -6), head=(-2, 0, 36))),
        (.74, on(SQUARE, hips=(.020, -.100, -.150), turn=(6, 0, 10), chest=(6, 0, 16), spine=(5, 0, 6), head=(-8, 0, -26), jaw=.6, lh=(.420, -.080, 1.480), lf=(.45, -.60, .30), lp=(-.20, -.40, -.90), lg="fan", **rod((-.090, -.560, 1.660), (.12, -1, .32), (.45, -.25, -.80), (-1, .2, -.1)))),
        (.94, on(rod((.060, -.540, 1.640), (.45, -1, .26), (.62, -.10, -.72), (-1, .2, -.1)), chest=(6, 0, 24), head=(-7, 0, -34), jaw=.2)),
        (1.24, on(rod((.050, -.530, 1.650), (.40, -1, .30), (.60, -.12, -.72), (-1, .2, -.1)), jaw=0)),
        (1.95, on(WAIT))], overlay=layers(steps((.10, .32, "l", .05), (.55, .74, "r", .05), (1.35, 1.65, "r", .05), (1.42, 1.72, "l", .05)), blinks(1.5)), circle=.40, release=.74, burn=1.00)
    # Mea culpa: he strikes his own breast, and the guilt goes out in a ring.
    clip(arm, "Repent", [
        (0, {}),
        (.24, on(SQUARE, lh=(.290, -.430, 1.690), lf=(-.55, -.55, .55), lp=(-.60, .70, -.10), le=(1, .1, -.5), lg="fist", chest=(-6, 0, 0), head=(-6, 0, 0), **rod((-.420, -.250, 1.330), (-.18, -.05, 1), (.0, -1, .05)))),
        (.38, on(lh=(.100, -.245, 1.640), lf=(-.86, -.20, .30), lp=(-.10, 1, .10), chest=(8, 0, 0), spine=(8, 0, 0), head=(14, 0, 0), hips=(0, .030, -.150), blink=.9, jaw=.4)),
        (.56, on(lh=(.200, -.400, 1.660), lf=(-.70, -.45, .45), chest=(3, 0, 0), head=(8, 0, 0))),
        (.68, on(lh=(.100, -.245, 1.635), lf=(-.86, -.20, .30), chest=(11, 0, 0), spine=(10, 0, 0), head=(18, 0, 0), hips=(0, .030, -.190), blink=1)),
        (.80, on(hips=(0, .030, -.205), head=(20, 0, 0))),
        # Arms open, head up: repent!
        (.96, on(lh=(.620, -.220, 1.780), lf=(.80, -.35, .45), lp=(-.10, -.75, .60), le=(.8, .6, -.4), lg="fan", ls=16, chest=(-12, 0, 0), spine=(-3, 0, 0), head=(-10, 0, 0), hips=(0, -.030, -.060), jaw=1, blink=.02, **rod((-.560, -.180, 1.700), (-.45, -.05, 1), (-.55, -.75, .25), (-.8, .6, -.4)))),
        (1.34, on(lh=(.630, -.210, 1.760), jaw=.3)),
        (2.05, on(WAIT))], overlay=layers(strain(.96, 1.20, .006), steps((1.42, 1.72, "l", .05), (1.50, 1.80, "r", .05)), blinks(1.6)), strike=.38, second=.68, release=.96)
    # The law is read out: the scepter levels at the sinner, and the voice does the rest.
    clip(arm, "Enforce", [
        (0, {}),
        (.34, on(SQUARE, HIGH, hips=(0, .040, -.050), chest=(-7, 0, 10), turn=(0, 0, 6), head=(-4, 0, -14), lh=(.260, -.480, 1.760), lf=(.0, -.30, .94), lp=(-.10, -.95, -.25), le=(1, .2, -.5), lg="oath")),
        (.52, on(SQUARE, hips=(0, -.130, -.170), turn=(7, 0, 16), spine=(6, 0, 6), chest=(4, 0, 14), head=(-12, 0, -32), rt=(-.130, -.330, .108), ra=(0, -2), lt=(.190, .260, .108), la=(20, 34), jaw=1, lh=(.460, -.060, 1.560), lf=(.35, -.50, .60), lp=(-.20, -.80, -.40), lg="fan",
                  **rod((-.120, -.640, 1.660), (.0, -1, .16), (.20, -.20, -.95), (-1, .2, .1)))),
        (.70, on(hips=(0, -.110, -.160), jaw=.8, **rod((-.120, -.600, 1.690), (.0, -1, .26), (.20, -.28, -.93), (-1, .2, .1)))),
        (.92, on(jaw=1, head=(-10, 0, -30), **rod((-.120, -.630, 1.665), (.0, -1, .18), (.20, -.20, -.95), (-1, .2, .1)))),
        (1.24, on(jaw=.3)),
        (1.95, on(WAIT))], overlay=layers(strain(.52, 1.10, .006, "r"), speech((.52, 1.20)), steps((.34, .52, "r", .07), (1.34, 1.62, "r", .05), (1.42, 1.72, "l", .05)), blinks(1.5)), release=.52, crown=.92)
    # Both hands, over the head, straight down.
    clip(arm, "Blessed_Might", [
        (0, {}),
        (.40, on(SQUARE, hips=(0, .050, -.010), turn=(-5, 0, 0), spine=(-5, 0, 0), chest=(-13, 0, 0), head=(-6, 0, 0), la=(10, 12), ra=(16, -20), lg="grip", **{k: v for k, v in both((-.070, -.160, 2.200), (.0, .80, .60), (.35, -.35, .87), (-.35, -.35, .87), -.16, (-1, .1, -.2), (1, .1, -.2)).items() if k != "lg"})),
        (.56, on(hips=(0, .060, .0), chest=(-15, 0, 0))),
        (.70, on(SQUARE, hips=(0, -.140, -.250), turn=(18, 0, 0), spine=(14, 0, 0), chest=(13, 0, 0), head=(-26, 0, 0), la=(0, 12), ra=(26, -16), rt=(-.215, .190, .108), lt=(.210, -.290, .108), jaw=.9, **both((-.070, -.610, 1.480), (.0, -1, .05), (.40, -.40, -.82), (-.40, -.40, -.82), -.16, (-1, .1, .2), (1, .1, .2)))),
        (.82, on(hips=(0, -.125, -.235), jaw=.4, **both((-.070, -.600, 1.520), (.0, -1, .14), (.40, -.45, -.80), (-.40, -.45, -.80), -.16, (-1, .1, .2), (1, .1, .2)))),
        (1.14, on(hips=(0, -.120, -.240), jaw=0)),
        (1.95, on(WAIT))], overlay=layers(strain(.70, .92, .008), steps((.05, .34, "l", .04), (.56, .70, "l", .07), (1.28, 1.58, "l", .05), (1.36, 1.66, "r", .05)), blinks(1.5)), raised=.48, release=.70)


def defends(arm):
    # His defence image: the open hand, and the wheel of light before it.
    clip(arm, "Blessed_Block", [
        (0, {}),
        (.18, on(LUNGE, BACK, hips=(0, .050, -.100), lh=(.060, -.330, 1.520), lf=(-.60, -.50, .60), lp=(-.45, .30, -.80), le=(1, .0, -.4), lg="bless", head=(0, 0, 46))),
        (.34, on(LUNGE, BACK, hips=(0, .050, -.150), lh=(.240, -.620, 1.820), lf=(.06, -.20, .98), lp=(.03, -1, -.18), le=(1, .2, -.6), lg="fan", ls=14, jaw=.3)),
        (.56, on(lh=(.235, -.590, 1.835), hips=(0, .070, -.160), jaw=0)),
        (1.20, on(lh=(.245, -.606, 1.815), hips=(0, .060, -.152))),
        (1.85, on(WAIT))], overlay=layers(strain(.38, .74, .005, "l"), steps((.10, .32, "l", .05), (1.28, 1.55, "l", .05), (1.36, 1.66, "r", .05)), blinks(1.5)), release=.34, hold=1.20)
    # He takes the blow in his open hand and drinks it.
    clip(arm, "Feed_The_Spirit", [
        (0, {}),
        (.26, on(LUNGE, BACK, lh=(.200, -.660, 1.690), lf=(.05, -.60, .80), lp=(.0, -.80, -.60), le=(1, .2, -.5), lg="fan", ls=14, hips=(0, -.010, -.110))),
        (.44, on(lh=(.190, -.540, 1.690), lg="claw", hips=(0, .060, -.150), chest=(0, 0, -14), blink=.4)),
        (.86, on(SQUARE, HEART, lh=(.085, -.260, 1.640), lg="claw", hips=(0, .030, -.150), spine=(8, 0, 0), chest=(8, 0, 0), head=(16, 0, 0), blink=1, **rod((-.400, -.230, 1.300), (-.14, -.02, 1), (.0, -1, 0)))),
        (1.16, on(lg="bless", hips=(0, .0, -.040), spine=(-2, 0, 0), chest=(-12, 0, 0), head=(-14, 0, 0), blink=.9, brow=.6, jaw=.4)),
        (1.50, on(hips=(0, .0, -.020), chest=(-13, 0, 0), head=(-12, 0, 0), jaw=.1)),
        (2.15, on(WAIT))], overlay=layers(strain(.40, .84, .006, "l"), steps((.05, .24, "l", .05), (.60, .84, "l", .04), (1.60, 1.90, "r", .04))), catch=.40, release=.86, heal=1.16)
    # The scepter is set on its foot before him, and everything about him grows thorns.
    clip(arm, "Thorns", [
        (0, {}),
        (.22, on(SQUARE, hips=(0, .030, -.040), chest=(-4, 0, 0), head=(0, 0, 0), **both((-.090, -.430, 1.620), (.0, -.02, 1), (.42, -.88, .10), (-.42, -.88, .10), .13, (-.9, .4, -.5), (.9, .4, -.5)))),
        (.40, on(SQUARE, hips=(0, .050, -.250), spine=(9, 0, 0), chest=(9, 0, 0), head=(4, 0, 0), brow=-1, blink=.25, **both((-.090, -.500, 1.290), (.0, .05, 1), (.42, -.88, .0), (-.42, -.88, .0), .13, (-.9, .4, -.3), (.9, .4, -.3)))),
        (.54, on(hips=(0, .030, -.215), chest=(1, 0, 0), head=(-8, 0, 0), blink=.02, jaw=.6)),
        (1.05, on(hips=(0, .034, -.220), jaw=0, head=(-7, 0, 0))),
        (1.75, on(WAIT))], overlay=layers(strain(.40, .70, .005), steps((.05, .24, "l", .05), (1.15, 1.42, "l", .05), (1.24, 1.54, "r", .05)), blinks(1.4)), release=.40, full=.54)
    # Out of the way in one turn of the robe; the other man's feet stay where they are.
    clip(arm, "Blessed_Swiftness", [
        (0, {}),
        (.18, on(hips=(0, .010, -.110), chest=(4, 0, 12), turn=(3, 0, 14), head=(0, 0, -10), lh=(.060, -.360, 1.480), lf=(-.80, -.50, .20), lp=(-.20, .30, -.90), lg="open", **FACE)),
        (.40, on(yaw=-150, hips=(0, 0, -.060), lt=(.085, .0, .108), rt=(-.085, .0, .108), la=(24, 0), ra=(24, 0), lh=(.480, -.160, 1.560), lf=(.85, -.45, .15), lp=(.0, -.25, -.95), lg="open", chest=(0, 0, 0), turn=(0, 0, 0), **rod((-.480, -.220, 1.440), (-.35, -.10, 1), (-.35, -.90, .1)))),
        (.60, on(SQUARE, yaw=-336, hips=(.010, .020, -.190), chest=(4, 0, -6))),
        (.72, on(LUNGE, yaw=-360, hips=(0, -.080, -.230), spine=(8, 0, -4), chest=(8, 0, -2), head=(-10, 0, 36), lh=(.200, -.640, 1.420), lf=(.08, -.90, -.36), lp=(-.05, .35, -.94), le=(1, .1, -.2), lg="fan", ls=14, jaw=.4, **BACK)),
        (1.08, on(lh=(.200, -.630, 1.380), jaw=0)),
        (1.75, on(WAIT, yaw=-360))], overlay=layers(steps((.18, .38, "l", .05), (.36, .58, "r", .06), (1.16, 1.44, "l", .05), (1.24, 1.54, "r", .05)), blinks(1.35)), turn=.18, release=.72)
    # Struck down; not accepted. He rises with the light and is gone.
    clip(arm, "Resurrection", [
        (0, {}),
        (.14, on(hips=(0, .070, -.060), chest=(-12, 0, 8), head=(-16, 0, -6), jaw=.8, blink=.5, lh=(.420, -.260, 1.500), lf=(.45, -.75, .1), lp=(-.2, -.3, -.9), lg="fan")),
        (.46, on(KNEES, hips=(0, .020, -.555), turn=(10, 0, 0), spine=(12, 0, 0), chest=(14, 0, 0), head=(22, 0, 0), blink=1, jaw=0, lh=(.130, -.330, 1.360), lf=(-.40, -.75, -.50), lp=(-.60, .50, -.50), lg="soft", **rod((-.340, -.420, 1.330), (-.06, .0, 1), (.05, -1, 0)))),
        (.80, on(head=(24, 0, 0), hips=(0, .020, -.570))),
        (1.22, on(hips=(0, .0, .060), turn=(-3, 0, 0), spine=(-3, 0, 0), chest=(-10, 0, 0), head=(-14, 0, 0), blink=.7, brow=.5, lt=(.110, .010, .170), rt=(-.110, .060, .190), la=(40, 4), ra=(46, -4), lk=(.05, 0, 0), rk=(-.05, 0, 0), lh=(.600, -.200, 1.760), lf=(.82, -.35, .40), lp=(-.10, -.70, .65), le=(.8, .6, -.4), lg="bless", ls=8, gust=(0, 0, .45),
                   **rod((-.560, -.180, 1.720), (-.40, -.04, 1), (-.55, -.78, .20), (-.8, .6, -.4)))),
        (1.52, on(hips=(0, .0, .200), lt=(.100, .050, .330), rt=(-.100, .090, .340), la=(50, 4), ra=(54, -4), head=(-16, 0, 0), blink=.3)),
        (1.78, on(hips=(0, .0, .215), lt=(.100, .050, .345), rt=(-.100, .090, .355))),
        (2.02, on(SQUARE, hips=(0, 0, -.130), chest=(4, 0, 0), head=(4, 0, 0), la=(0, 10), ra=(8, -14), gust=(0, 0, 0), lt=(.170, -.090, .108), rt=(-.165, .090, .108), lh=(.460, -.200, 1.420), lf=(.45, -.70, -.30), lp=(-.20, -.30, -.90), **BACK)),
        (2.70, on(WAIT))], overlay=layers(strain(.95, 1.45, .004), steps((2.15, 2.45, "l", .03), (2.25, 2.55, "r", .03)), blinks(2.3)), struck=.14, light=.80, rise=1.22, vanish=1.56, appear=1.82)


def perks(arm):
    clip(arm, "Blessed_Prayer", [
        (0, {}),
        (.50, on(PRAY, hips=(0, .010, -.290), turn=(6, 0, 0), spine=(5, 0, 0), chest=(5, 0, 0), head=(10, 0, 0), lt=(.140, -.110, .108), rt=(-.120, .350, .125), ra=(62, -6), rk=(-.10, 0, -.8), blink=.5)),
        (.86, on(PRAY, KNEES, hips=(0, .010, -.560), turn=(5, 0, 0), spine=(8, 0, 0), chest=(8, 0, 0), head=(22, 0, 0), blink=1, brow=.2)),
        (1.50, on(head=(23, 0, 0), hips=(0, .010, -.565))),
        (1.86, on(chest=(-4, 0, 0), head=(-12, 0, 0), blink=.6, brow=.6, hips=(0, .0, -.545))),
        (2.10, on(chest=(-5, 0, 0), head=(-13, 0, 0))),
        (2.46, on(hips=(0, .010, -.270), chest=(2, 0, 0), head=(2, 0, 0), blink=.1, brow=-.3, lt=(.140, -.110, .108), la=(0, 6), lk=(0, 0, 0))),
        (2.95, on(WAIT))], overlay=layers(speech((.95, 1.50)), steps((.55, .84, "l", .03), (2.15, 2.44, "l", .07), (2.50, 2.85, "r", .06))), kneel=.86, release=1.50)
    # Something looks out of him.
    clip(arm, "Fear_The_Justice", [
        (0, {}),
        (.36, on(SQUARE, hips=(0, .030, -.180), spine=(12, 0, 0), chest=(14, 0, 0), head=(20, 0, 0), blink=1, lh=(.140, -.330, 1.560), lf=(-.60, -.30, .70), lp=(-.50, .80, .10), le=(.9, .2, -.5), lg="claw", **rod((-.250, -.380, 1.380), (-.05, -.10, 1), (.30, -.92, .10)))),
        (.78, on(hips=(0, .040, -.215), chest=(17, 0, 0), head=(24, 0, 0), lh=(.120, -.300, 1.600))),
        (.98, on(hips=(0, -.010, .010), turn=(-4, 0, 0), spine=(-6, 0, 0), chest=(-17, 0, 0), head=(-20, 0, 0), blink=.02, jaw=1, lh=(.640, -.200, 1.700), lf=(.80, -.30, .50), lp=(-.20, -.60, .75), le=(.8, .6, -.3), lg="claw", ls=16, la=(12, 12), ra=(16, -20), gust=(0, .0, .50), **rod((-.620, -.160, 1.640), (-.60, -.05, .80), (-.60, -.72, .30), (-.8, .6, -.3)))),
        (1.30, on(chest=(-18, 0, 0), head=(-18, 0, 4), jaw=.8)),
        (1.58, on(SQUARE, hips=(0, -.110, -.190), turn=(10, 0, 0), spine=(9, 0, 0), chest=(6, 0, 0), head=(-18, 0, 0), jaw=.9, lh=(.400, -.500, 1.560), lf=(.15, -.80, .50), lp=(-.30, -.50, -.75), lg="claw", ls=16, gust=(0, .20, .10), **rod((-.420, -.430, 1.480), (-.30, -.20, 1), (-.10, -.95, .2), (-.8, .6, -.3)))),
        (1.95, on(jaw=.2, hips=(0, -.100, -.180))),
        (2.55, on(WAIT, gust=(0, 0, 0)))], overlay=layers(strain(.20, .92, .006), strain(.98, 1.40, .007), strain(1.58, 1.85, .006), steps((2.02, 2.28, "l", .04), (2.10, 2.40, "r", .04)), blinks(2.3)), release=.98, fear=1.58)
    # And is sent back where it came from.
    clip(arm, "Inner_Peace", [
        (0, {}),
        (.34, on(SQUARE, hips=(0, .020, -.130), lh=(.480, -.320, 1.640), lf=(.55, -.60, .50), lp=(-.20, -.60, .70), le=(.8, .6, -.4), lg="claw", ls=12, chest=(-6, 0, 0), head=(-6, 0, 0), **rod((-.480, -.300, 1.540), (-.36, -.06, 1), (-.25, -.95, .1)))),
        (.90, on(PRAY, hips=(0, .010, -.070), turn=(2, 0, 0), spine=(4, 0, 0), chest=(5, 0, 0), head=(14, 0, 0), blink=1, brow=0, lt=(.140, -.060, .108), rt=(-.135, .050, .108), la=(0, 8), ra=(0, -10))),
        (1.24, on(head=(15, 0, 0), hips=(0, .010, -.080))),
        (1.60, on(hips=(0, .0, .004), spine=(-1, 0, 0), chest=(-8, 0, 0), head=(-6, 0, 0), blink=.7, brow=.7, jaw=.3, lh=(.430, -.330, 1.440), lf=(.40, -.80, .30), lp=(.05, -.30, .95), le=(.8, .7, -.3), lg="bless", ls=6, **rod((-.400, -.270, 1.280), (-.10, -.08, 1), (.04, -1, .0)))),
        (1.95, on(head=(-3, 0, 0), jaw=0, blink=.2)),
        (2.60, on(WAIT))], overlay=layers(strain(.10, .60, .006), steps((.60, .86, "l", .04), (.50, .78, "r", .04)), blinks(2.3)), gather=.50, release=1.24, calm=1.60)
    # Two fingers at the temple, and the thought goes out through the brow.
    clip(arm, "Mind_Blast", [
        (0, {}),
        (.34, on(LUNGE, BACK, hips=(0, .040, -.100), chest=(-3, 0, -16), head=(8, 0, 44), lh=(.262, -.250, 1.900), lf=(-.66, .42, .60), lp=(-.20, .70, -.66), le=(1, -.1, -.7), lg="oath", blink=.9)),
        (.56, on(hips=(0, .050, -.115), head=(11, 0, 46), blink=1)),
        (.68, on(hips=(0, -.070, -.150), chest=(6, 0, -10), spine=(6, 0, -5), neck=(-4, 0, 0), head=(-9, 0, 34), blink=.02, lh=(.258, -.300, 1.895))),
        (1.10, on(head=(-7, 0, 34), hips=(0, -.060, -.145))),
        (1.22, on(lh=(.300, -.560, 1.800), lf=(.10, -.70, .68), lp=(-.05, -.75, -.60), le=(1, .2, -.5), lg="fan", ls=10)),
        (1.85, on(WAIT))], overlay=layers(strain(.30, .66, .003, "l"), steps((.10, .32, "l", .05), (.56, .68, "l", .03), (1.28, 1.56, "l", .05), (1.36, 1.64, "r", .05)), blinks(1.5)), gather=.34, release=.68)
    # He calls it up out of the ground with an open hand.
    clip(arm, "Spirit_Guardian", [
        (0, {}),
        (.40, on(SQUARE, HIGH, hips=(0, .0, -.130), spine=(8, 0, 0), chest=(6, 0, -6), head=(8, 0, 0), lh=(.290, -.480, 1.120), lf=(.05, -.90, -.35), lp=(-.05, .35, -.93), le=(.9, .6, .0), lg="fan", ls=10)),
        (.70, on(lh=(.290, -.500, 1.090), lf=(.05, -.95, .0), lp=(-.05, .05, 1), lg="claw", hips=(0, -.010, -.160))),
        (1.50, on(HIGH, hips=(0, .0, -.010), spine=(-3, 0, 0), chest=(-10, 0, 0), head=(-10, 0, -4), lh=(.380, -.480, 1.960), lf=(.10, -.70, .68), lp=(-.10, .68, .72), lg="cup", brow=-.4, jaw=.5)),
        (1.84, on(lh=(.390, -.480, 1.990), jaw=.2)),
        (2.55, on(WAIT))], overlay=layers(strain(.70, 1.45, .005, "l", 8), steps((.05, .30, "l", .05), (1.95, 2.22, "l", .05), (2.04, 2.34, "r", .05)), blinks(2.1)), call=.40, release=.70, risen=1.50)


CARDS = {
    "blessed-light": "Blessed_Light", "cleanse": "Cleanse", "repent": "Repent", "enforce": "Enforce", "blessed-might": "Blessed_Might",
    "blessed-block": "Blessed_Block", "feed-the-spirit": "Feed_The_Spirit", "thorns": "Thorns", "blessed-swiftness": "Blessed_Swiftness", "resurrection": "Resurrection",
    "blessed-prayer": "Blessed_Prayer", "fear-the-justice": "Fear_The_Justice", "inner-peace": "Inner_Peace", "mind-blast": "Mind_Blast", "spirit-guardian": "Spirit_Guardian",
}


def all_clips(arm, notes=None):
    T.finish(CARDS, notes, (base_clips, attacks, defends, perks), arm)
