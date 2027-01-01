import * as THREE from 'three';
import type { HotseatCharacterId, SlideSection } from '../shared/game.ts';

type RouteSegment = { from: number; to: number; start: number; end: number; slide?: SlideSection };

export function slideTimeline(sections: readonly SlideSection[], squares: number, locomotionMs: number, approachClipMs?: number, fixedDurationMs?: number) {
  const segments: RouteSegment[] = [];
  let cursor = 0;
  let time = 0;
  const add = (to: number, duration: number, slide?: SlideSection) => {
    segments.push({ from: cursor, to, start: time, end: time + duration, slide });
    cursor = to;
    time += duration;
  };
  const msPerSquare = locomotionMs / squares;
  for (const slide of sections) {
    const { entryIndex, exitIndex } = slide;
    if (entryIndex <= cursor || exitIndex < entryIndex || exitIndex > squares) continue;
    const direct = entryIndex === 1 && approachClipMs === undefined;
    const start = direct ? 0 : exitIndex === entryIndex ? entryIndex - 0.35 : entryIndex;
    if (start > cursor) add(start, approachClipMs ?? Math.max(100, (start - cursor) * msPerSquare - 100));
    const steps = exitIndex - entryIndex;
    add(exitIndex, direct ? 320 + Math.max(0, steps - 1) * 210 : Math.max(210, steps * 210), slide);
    approachClipMs = undefined;
  }
  if (!segments.length) return undefined;
  if (cursor < squares) add(squares, (squares - cursor) * msPerSquare);
  if (fixedDurationMs !== undefined) {
    for (const segment of segments) {
      segment.start *= fixedDurationMs / time;
      segment.end *= fixedDurationMs / time;
    }
    time = fixedDurationMs;
  }
  return { segments, duration: time };
}

export type SlideTimeline = NonNullable<ReturnType<typeof slideTimeline>>;

export function slideRouteSample(timeline: SlideTimeline, elapsed: number) {
  const segment = timeline.segments.find((step) => elapsed < step.end) ?? timeline.segments[timeline.segments.length - 1];
  const progress = THREE.MathUtils.clamp((elapsed - segment.start) / (segment.end - segment.start), 0, 1);
  return { segment, progress };
}

type Profile = {
  stance: number;
  lean: number;
  reach: number;
  asymmetry: number;
  kneeBend: number;
  wobble: number;
};

type SlidingCharacter = HotseatCharacterId | 'dummy';

const profiles: Record<SlidingCharacter, Profile> = {
  shinobi:       { stance:  0.96, lean: 0.17, reach:  0.04, asymmetry: 0.22, kneeBend: 0.50, wobble: 0.08 },
  orkk:          { stance: -1.00, lean: 0.28, reach: -0.24, asymmetry: 0.24, kneeBend: 0.45, wobble: 0.22 },
  magician:      { stance: -0.87, lean: 0.17, reach: -0.15, asymmetry: 0.35, kneeBend: 0.30, wobble: 0.17 },
  'john-christ': { stance:  0.76, lean: 0.17, reach: -0.22, asymmetry: 0.43, kneeBend: 0.36, wobble: 0.16 },
  spectre:       { stance:  1.06, lean: 0.11, reach: -0.14, asymmetry: 0.25, kneeBend: 0.33, wobble: 0.05 },
  wreckna:       { stance: -0.69, lean: 0.15, reach:  0.03, asymmetry: 0.31, kneeBend: 0.00, wobble: 0.10 },
  merylin:       { stance: -1.11, lean: 0.27, reach: -0.03, asymmetry: 0.16, kneeBend: 0.54, wobble: 0.11 },
  fyrebanks:     { stance:  0.63, lean: 0.11, reach: -0.16, asymmetry: 0.11, kneeBend: 0.24, wobble: 0.035 },
  vesper:        { stance:  0.84, lean: 0.26, reach:  0.14, asymmetry: 0.18, kneeBend: 0.21, wobble: 0.06 },
  tsuru:         { stance:  0.90, lean: 0.22, reach:  0.18, asymmetry: 0.30, kneeBend: 0.24, wobble: 0.07 },
  kazka:         { stance:  0.71, lean: 0.14, reach:  0.07, asymmetry: 0.24, kneeBend: 0.00, wobble: 0.10 },
  dummy:         { stance:  0.83, lean: 0.20, reach: -0.05, asymmetry: 0.21, kneeBend: 0.00, wobble: 0.16 },
};

type Limb = { joint: THREE.Object3D; next: THREE.Object3D; end?: THREE.Object3D };
type Rig = { arms: Limb[]; legs: Limb[]; head?: THREE.Object3D };
const importedRigs = new WeakMap<THREE.Object3D, Rig>();

function importedRig(model: THREE.Object3D): Rig {
  const cached = importedRigs.get(model);
  if (cached) return cached;
  const bones = new Map<string, THREE.Bone>();
  model.traverse((object) => {
    if (object instanceof THREE.Bone) bones.set(object.name.replace(/^mixamorig[:_]?/i, ''), object);
  });
  const limbs = (start: string, middle: string, end: string) => ['Left', 'Right'].flatMap((side) => {
    const joint = bones.get(side + start);
    const next = bones.get(side + middle);
    return joint && next ? [{ joint, next, end: bones.get(side + end) }] : [];
  });
  const rig = { arms: limbs('Arm', 'ForeArm', 'Hand'), legs: limbs('UpLeg', 'Leg', 'Foot'), head: bones.get('Head') };
  importedRigs.set(model, rig);
  return rig;
}

function balanceRig(body: THREE.Object3D): Rig {
  for (const model of body.children) {
    if (!model.visible || !(model instanceof THREE.Group)) continue;
    const rig = importedRig(model);
    if (rig.arms.length === 2) return rig;
  }
  const arms = ['Left', 'Right'].flatMap((side) => {
    const joint = body.getObjectByName(`Slide${side}Arm`);
    const elbow = joint?.getObjectByName(`Slide${side}Elbow`);
    const hand = joint?.getObjectByName(`Slide${side}Hand`);
    return joint && hand ? [{ joint, next: elbow ?? hand, end: elbow ? hand : undefined }] : [];
  });
  return { arms, legs: [] };
}

const axisY = new THREE.Vector3(0, 1, 0);

/** Apply after the character's mixer. The returned function restores the underlying pose. */
export function applySlidePose(root: THREE.Group, character: SlidingCharacter, dx: number, dz: number, progress: number, collided: boolean) {
  const body = root.children[0];
  const profile = profiles[character];
  if (!body || !profile || Math.hypot(dx, dz) < .001) return;
  const weight = THREE.MathUtils.smoothstep(progress, 0, .19) * (1 - THREE.MathUtils.smoothstep(progress, .78, 1));
  if (weight <= 0) return;
  const rig = balanceRig(body);
  const rotation = body.quaternion.clone();
  const height = body.position.y;
  const joints = new Map<THREE.Object3D, THREE.Quaternion>();
  const footing = () => Math.min(...rig.legs.flatMap(({ end }) => end ? [end.getWorldPosition(new THREE.Vector3()).y] : []));
  const startFooting = footing();

  const facing = root.userData.facingSide === 'negative-z' ? -1 : 1;
  const heading = Math.atan2(dx, dz) + (facing < 0 ? Math.PI : 0);
  const relativeYaw = heading + profile.stance - root.rotation.y;
  const yaw = Math.atan2(Math.sin(relativeYaw), Math.cos(relativeYaw));
  const catching = collided ? Math.sin(Math.PI * THREE.MathUtils.smoothstep(progress, .48, .97)) : 0;
  const sway = Math.sin(progress * Math.PI * 3) * profile.wobble;
  body.quaternion.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(
    facing * (profile.lean * .55 - catching * .19) * weight,
    yaw * weight,
    (Math.sign(profile.stance) * profile.lean + sway + catching * .19) * weight,
    'YXZ',
  )));

  const bodyWorld = body.getWorldQuaternion(new THREE.Quaternion());
  const localDirection = new THREE.Vector3();
  const parentWorld = new THREE.Quaternion();
  const turn = new THREE.Quaternion();
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const aim = (joint: THREE.Object3D, next: THREE.Object3D, x: number, y: number, z: number) => {
    joints.set(joint, joint.quaternion.clone());
    next.getWorldPosition(to).sub(joint.getWorldPosition(from)).normalize();
    localDirection.set(x, y, z * facing).normalize().applyQuaternion(bodyWorld);
    joint.parent!.getWorldQuaternion(parentWorld).invert();
    turn.setFromUnitVectors(to.applyQuaternion(parentWorld), localDirection.applyQuaternion(parentWorld));
    joint.quaternion.premultiply(turn.slerp(new THREE.Quaternion(), 1 - weight));
  };
  const sideOf = (joint: THREE.Object3D) => Math.sign(body.worldToLocal(joint.getWorldPosition(from)).x) || 1;
  for (const { joint, next, end } of rig.arms) {
    const side = sideOf(joint);
    const lead = side * Math.sign(profile.stance);
    const lift = profile.reach + lead * profile.asymmetry + side * sway + catching * .34;
    aim(joint, next, side, lift - .14, lead * .38 + .16);
    if (end) aim(next, end, side * .78, lift + .28, lead * .23 + .44);
  }
  for (const { joint, next, end } of rig.legs) {
    const side = sideOf(joint);
    const bend = profile.kneeBend + catching * .18 + side * .07;
    aim(joint, next, side * .25, -1, bend);
    if (end) aim(next, end, side * .07, -1, -bend + side * .16);
  }
  if (rig.head?.parent) {
    const head = rig.head;
    joints.set(head, head.quaternion.clone());
    head.parent!.getWorldQuaternion(parentWorld).invert();
    localDirection.copy(axisY).applyQuaternion(parentWorld);
    head.quaternion.premultiply(turn.setFromAxisAngle(localDirection, -profile.stance * weight * .70));
  }

  const footAdjustment = startFooting - footing();
  if (Number.isFinite(footAdjustment)) body.position.y += THREE.MathUtils.clamp(footAdjustment, -.24, .14);
  return () => {
    for (const [joint, original] of joints) joint.quaternion.copy(original);
    body.quaternion.copy(rotation);
    body.position.y = height;
  };
}
