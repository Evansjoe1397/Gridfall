import * as THREE from 'three';
import { v3, type Cast, type V3 } from './kit.ts';

/** Where every bone is at every moment of a clip, in the caster's own space. Sampled once, then only looked up. */
export class Track {
  static readonly FPS = 30;
  private readonly bones = new Map<string, number>();
  private readonly place: Float32Array;
  private readonly frames: number;
  constructor(model: THREE.Object3D, clip: THREE.AnimationClip) {
    // Only the skeleton is copied: no meshes, no textures.
    const copy = new THREE.Group(), list: THREE.Object3D[] = [];
    const walk = (from: THREE.Object3D, to: THREE.Object3D): void => {
      for (const child of from.children) {
        if ((child as THREE.Mesh).isMesh) continue;
        const twin = new THREE.Object3D(); twin.name = child.name; twin.position.copy(child.position); twin.quaternion.copy(child.quaternion); twin.scale.copy(child.scale);
        to.add(twin); list.push(twin); this.bones.set(child.name, list.length - 1); walk(child, twin);
      }
    };
    walk(model, copy);
    const mixer = new THREE.AnimationMixer(copy), action = mixer.clipAction(clip); action.setLoop(THREE.LoopOnce, 1); action.clampWhenFinished = true; action.play();
    this.frames = Math.ceil(clip.duration * Track.FPS) + 1; this.place = new Float32Array(this.frames * list.length * 7);
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    for (let f = 0; f < this.frames; f++) {
      mixer.setTime(Math.min(clip.duration - 1e-4, f / Track.FPS)); copy.updateMatrixWorld(true);
      list.forEach((bone, i) => { bone.matrixWorld.decompose(p, q, s); p.toArray(this.place, (f * list.length + i) * 7); q.toArray(this.place, (f * list.length + i) * 7 + 3); });
    }
  }
  private spot(bone: string, time: number): [number, number, number] {
    const i = this.bones.get(bone); if (i === undefined) throw new Error(`No bone called ${bone}`);
    const at = Math.max(0, Math.min(this.frames - 1, time * Track.FPS)), f = Math.min(this.frames - 2, Math.floor(at)), n = this.bones.size;
    return [(f * n + i) * 7, ((f + 1) * n + i) * 7, at - f];
  }
  has(bone: string): boolean { return this.bones.has(bone); }
  at(bone: string, time: number): V3 { const [a, b, k] = this.spot(bone, time), d = this.place; return v3(d[a]! + (d[b]! - d[a]!) * k, d[a + 1]! + (d[b + 1]! - d[a + 1]!) * k, d[a + 2]! + (d[b + 2]! - d[a + 2]!) * k); }
  turn(bone: string, time: number): THREE.Quaternion { const [a, b, k] = this.spot(bone, time); return new THREE.Quaternion().fromArray(this.place, a + 3).slerp(new THREE.Quaternion().fromArray(this.place, b + 3), k); }
}

export function makeCast(track: Track, seconds: number, cue: Readonly<Record<string, number>>, distance: number, spirit = false, tint = 0x4aa8ff): Cast {
  return {
    target: v3(0, 0, distance), chest: v3(0, 1.22, distance), cue, seconds, tint, spirit,
    at: (bone, t) => track.at(bone, t), turn: (bone, t) => track.turn(bone, t),
    palm(side, t) {
      const hand = track.at(`${side}Hand`, t), middle = track.at(`${side}Middle1`, t), index = track.at(`${side}Index1`, t), little = track.at(`${side}Little1`, t);
      const out = middle.clone().sub(hand).cross(index.sub(little)).normalize().multiplyScalar(side === 'Left' ? 1 : -1);
      return hand.lerp(middle, .72).addScaledVector(out, .075);
    },
  };
}
