import * as THREE from 'three';
import type { JohnAnimationName } from './johnChristLocomotion.ts';
import { lendJohnClip, type JohnClipSlot } from './popeAnimation.ts';

/** John Christ's Spirit Form, whatever his look: a ghostly Pope who never lowers his arms, built by scripts/troupe/spirit. */
export const SPIRIT_MODEL = 'models/john-christ-justice.glb';
/** False brings back the earlier Spirit Form, models/john-christ-spirit.glb, which also stands in if this one cannot be loaded. */
export const SPIRIT_OF_JUSTICE: boolean = true;
/** The file is already in board units: 3.19 tall, 28% taller than John, and floating. This matches The Pope's rounding. */
export const SPIRIT_SCALE = 2.5 / 2.491;
const SPIRIT_TOP = 3.19;

type Actions = Record<JohnClipSlot, THREE.AnimationAction>;
type Slots = { actions: Actions; current: JohnClipSlot };

/** `release` is when the blow lands: the cues of scripts/troupe/spirit/act.py, in seconds. */
export type SpiritAttack = { clip: string; release: number };
export const SPIRIT_ATTACKS = {
  scythe: { clip: 'Scythe', release: .56 },
  backhand: { clip: 'Backhand', release: .52 },
  hammer: { clip: 'Hammer', release: .66 },
  strokes: { clip: 'Two_Strokes', release: .76 },
  judgement: { clip: 'Judgement', release: .82 },
} satisfies Record<string, SpiritAttack>;
const CARD_ATTACK: Record<string, SpiritAttack> = {
  enforce: SPIRIT_ATTACKS.scythe, cleanse: SPIRIT_ATTACKS.backhand, repent: SPIRIT_ATTACKS.hammer, judgement: SPIRIT_ATTACKS.judgement,
};
const OTHERS = [SPIRIT_ATTACKS.strokes, SPIRIT_ATTACKS.scythe, SPIRIT_ATTACKS.hammer, SPIRIT_ATTACKS.backhand];
/** His own cards have a swing each. Any other card always gets the same one of the rest, on every player's screen. */
export function spiritAttack(cardId = ''): SpiritAttack {
  return CARD_ATTACK[cardId] ?? OTHERS[[...cardId].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % OTHERS.length];
}

/** He glides: one square at walking pace, and headlong over a longer way. */
export const spiritGlideDuration = (squares: number) => squares >= 2 ? 620 + squares * 520 : 1050;
export const spiritGait = (squares: number): 'Walk' | 'Run' => squares >= 2 ? 'Run' : 'Walk';

const SLOTS: Record<JohnClipSlot, string> = {
  Idle: 'Idle', Walk: 'Glide', Run: 'Rush', Attack: 'Scythe', Gesture: 'Zeal', Ambient: 'Hit',
  // John's spells and Blessings are not available in Spirit Form.
  Cleanse: 'Backhand', MindBlast: 'Judgement', BlessedBeam: 'Two_Strokes', Blessing: 'Hammer',
} satisfies Record<JohnAnimationName | 'Gesture' | 'Ambient', string>;
const LOOPS = new Set(['Idle', 'Glide', 'Rush']);
export const SPIRIT_CLIPS = [...new Set([...Object.values(SLOTS), 'Dead'])];

/** Seconds into the Zeal clip: his eyes catch light, blaze, and go out again. */
const LIT = .52, FULL = .68, FADING = 1.9, OUT = 3.2;
/** What is left of him when he has sunk into the ground. */
const FALLEN = .5, SINKING = [1.1, 2.7] as const;
/** How solid he is where one looks straight at him; his outline is always brighter and denser. */
export const SPIRIT_BODY = .935;
const ramp = (value: number, from: number, to: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

const here = new THREE.Vector3(), there = new THREE.Vector3();
let softGlow: THREE.DataTexture | undefined;
function glowTexture() {
  if (softGlow) return softGlow;
  const size = 64, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const d = Math.min(1, Math.hypot(x - 31.5, y - 31.5) / 31.5);
    data.set([255, 255, 255, Math.round(255 * (1 - d) ** 2.2)], (y * size + x) * 4);
  }
  softGlow = new THREE.DataTexture(data, size, size);
  softGlow.magFilter = softGlow.minFilter = THREE.LinearFilter;
  softGlow.needsUpdate = true;
  return softGlow;
}
const light = (color: number) => ({ map: glowTexture(), color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });

/** His clips in the slots in which the board drives John Christ, the cloth one can see through, and the light in his eyes. */
export class SpiritRig {
  readonly clips: Record<string, THREE.AnimationAction> = {};
  readonly actions: Actions;
  readonly healthAnchor = new THREE.Object3D();
  attack: SpiritAttack = SPIRIT_ATTACKS.scythe;
  /** 0 to 1: how brightly his eyes burn. */
  zeal = 0;
  private readonly uniforms = { ghostPresence: { value: 0 }, ghostZeal: { value: 0 } };
  private readonly eyes: THREE.MeshStandardMaterial[] = [];
  private readonly flares: THREE.Sprite[] = [];
  private readonly halo = new THREE.Sprite(new THREE.SpriteMaterial(light(0xffd98a)));
  /** The golden light he stands in. */
  private readonly aura = new THREE.Sprite(new THREE.SpriteMaterial(light(0xffb83a)));
  private readonly pool = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), new THREE.MeshBasicMaterial(light(0xffc454)));
  private since = Infinity;
  private clock = 0;
  private presence = 0;

  constructor(readonly model: THREE.Object3D, mixer: THREE.AnimationMixer, clips: THREE.AnimationClip[]) {
    const bone = (name: string) => {
      const found = model.getObjectByName(name);
      if (!found) throw new Error(`The Spirit is missing its ${name} bone.`);
      return found;
    };
    for (const name of SPIRIT_CLIPS) {
      const clip = clips.find(candidate => candidate.name === name);
      if (!clip) throw new Error(`The Spirit is missing ${name}.`);
      const action = this.clips[name] = mixer.clipAction(clip);
      if (LOOPS.has(name)) continue;
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    }
    this.actions = Object.fromEntries(Object.entries(SLOTS).map(([slot, clip]) => [slot, this.clips[clip]])) as Actions;
    this.healthAnchor.name = 'JohnHealthAnchor';
    model.updateWorldMatrix(true, true);
    const size = model.getWorldScale(new THREE.Vector3()).y, origin = model.getWorldPosition(new THREE.Vector3());
    const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(model.getWorldQuaternion(new THREE.Quaternion()));
    const head = bone('Head').getWorldPosition(new THREE.Vector3());
    bone('Hat').worldToLocal(this.healthAnchor.position.set(head.x, origin.y + SPIRIT_TOP * size, head.z));
    bone('Hat').add(this.healthAnchor);
    for (const side of ['Left', 'Right']) {
      const flare = new THREE.Sprite(new THREE.SpriteMaterial(light(0xffe2a0)));
      const eye = bone(`${side}Eye`);
      eye.worldToLocal(flare.position.copy(eye.getWorldPosition(new THREE.Vector3()).addScaledVector(ahead, .055 * size)));
      eye.add(flare);
      // Seen from far above the board the light is larger than his eyes, as any bright light is.
      flare.onBeforeRender = (_renderer, _scene, camera) => {
        const far = Math.min(3.4, Math.max(1, here.setFromMatrixPosition(flare.matrixWorld).distanceTo(there.setFromMatrixPosition(camera.matrixWorld)) / 4.2));
        flare.matrixWorld.scale(here.set(far, far, 1));
      };
      this.flares.push(flare);
    }
    bone('Head').worldToLocal(this.halo.position.copy(head).setY(head.y + .10 * size).addScaledVector(ahead, -.16 * size));
    bone('Head').add(this.halo);
    bone('Chest').worldToLocal(this.aura.position.set(head.x, origin.y + 1.75 * size, head.z));
    bone('Chest').add(this.aura);
    for (const glow of [...this.flares, this.halo, this.aura, this.pool]) {
      glow.raycast = () => {};
      glow.visible = false;
    }
    for (const flare of this.flares) flare.renderOrder = 1;
    // Drawn before him, so that he stands in front of his light from every side instead of being cut by it.
    this.halo.renderOrder = this.aura.renderOrder = -1;
    this.pool.rotation.x = -Math.PI / 2;
    this.pool.position.y = .03;
    model.add(this.pool);
  }

  /** Call once the figure has materials of its own. Every surface is drawn twice: first only its depth, so that no
   * lining, seam or second sleeve shows through the first; then its colour, over the board behind him. */
  dress() {
    const surfaces: THREE.Mesh[] = [];
    this.model.traverse(part => { if (part instanceof THREE.Mesh && part !== this.pool) surfaces.push(part); });
    // three.js draws distant surfaces first, by these spheres. One for all of them leaves the order in which they were made.
    const around = new THREE.Sphere(new THREE.Vector3(0, 1.5, 0), 3);
    for (const surface of surfaces) {
      if (surface instanceof THREE.SkinnedMesh) surface.boundingSphere = around;
      const material = surface.material as THREE.MeshStandardMaterial;
      // A copy is newer and therefore drawn after all the depths, though it stands in the same place.
      const colour = surface.clone() as THREE.Mesh;
      colour.name = `${surface.name}-light`;
      colour.castShadow = colour.receiveShadow = false;
      colour.material = this.haunt(material);
      surface.material = new THREE.MeshBasicMaterial({
        map: material.alphaTest ? material.map : null, alphaTest: material.alphaTest || .06, vertexColors: true, side: material.side,
        transparent: true, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
      });
      surface.material.forceSinglePass = true;
      surface.material.userData.ghost = true;
      surface.castShadow = false;
      surface.raycast = () => {};
      surface.parent!.add(colour);
    }
    this.show(0);
  }

  private haunt(material: THREE.MeshStandardMaterial) {
    const eye = /eyes/i.test(material.name), skin = /skin|hands/i.test(material.name), hair = /hair/i.test(material.name);
    material.userData.ghost = true;
    material.transparent = true;
    material.forceSinglePass = true;
    material.depthWrite = false;
    if (eye) { material.emissive.set(0xffd27a); this.eyes.push(material); }
    const body = { value: eye ? 1 : SPIRIT_BODY };
    // His face has to be read from across the board: pale with light instead of grey.
    if (skin) material.color.set(0xffdca6).multiplyScalar(1.5);
    // His vestments are bluish white in the model. A slight tint makes them golden.
    else if (!eye) material.color.multiply(new THREE.Color(/gold|velvet|leather/i.test(material.name) ? 0xffe2a4 : hair ? 0xfff0d2 : 0xffd78a));
    const shine = { value: skin ? .34 : hair ? .16 : .17 };
    // While his eyes burn his face falls into shadow, or nobody would see them.
    const surge = { value: /skin/i.test(material.name) ? 0 : 1 };
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, this.uniforms, { ghostBody: body, ghostShine: shine, ghostSurge: surge });
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float ghostPresence;\nuniform float ghostZeal;\nuniform float ghostBody;\nuniform float ghostShine;\nuniform float ghostSurge;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float ghostEdge = pow(1.0 - min(1.0, abs(dot(normalize(normal), normalize(vViewPosition)))), 2.0);
          float ghostBlaze = ghostZeal * ghostSurge;
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.86, 0.56) * (ghostShine + 0.16 * ghostBlaze);
          totalEmissiveRadiance += vec3(1.0, 0.70, 0.24) * ghostEdge * (0.14 + 0.30 * ghostBlaze);
          diffuseColor.rgb *= 1.0 - 0.62 * (ghostZeal - ghostBlaze);
          totalEmissiveRadiance *= 1.0 - 0.62 * (ghostZeal - ghostBlaze);
          // The model fades from the knee down and along the sleeves. Only the last tatters of the hem are to vanish.
          diffuseColor.a *= smoothstep(0.0, 0.38, vColor.a) / max(vColor.a, 0.001);
          diffuseColor.a *= mix(ghostBody, 1.0, max(ghostEdge, 0.35 * ghostZeal)) * ghostPresence;`);
    };
    material.customProgramCacheKey = () => 'spirit-of-justice';
    material.needsUpdate = true;
    return material;
  }

  /** 0 when John stands there as himself, 1 in full Spirit Form. */
  show(presence: number) {
    this.presence = presence;
    this.uniforms.ghostPresence.value = presence;
  }

  /** Something good has reached him. Returns true if the clip may be played; the eyes burn in any case. */
  bless(state: Slots, free: boolean) {
    const playing = state.current === 'Gesture' && state.actions.Gesture === this.clips.Zeal && this.since < FADING;
    if (playing) return false;
    this.since = free ? 0 : LIT;
    if (free) lendJohnClip(state, 'Gesture', this.clips.Zeal);
    return free;
  }
  prepareAttack(state: Slots, cardId?: string) {
    this.attack = spiritAttack(cardId);
    lendJohnClip(state, 'Attack', this.clips[this.attack.clip]);
    return this.attack;
  }
  prepareHit(state: Slots) { lendJohnClip(state, 'Gesture', this.clips.Hit); }

  /** `dying` is how long ago he was struck down, in seconds. */
  update(seconds: number, dying?: number) {
    this.clock += seconds;
    this.since += seconds;
    this.zeal = ramp(this.since, LIT, FULL) * (1 - ramp(this.since, FADING, OUT)) * (dying === undefined ? 1 : 0);
    const left = this.presence * (dying === undefined ? 1 : 1 - (1 - FALLEN) * ramp(dying, ...SINKING));
    const flicker = 1 + .10 * Math.sin(this.clock * 23) * Math.sin(this.clock * 9.1);
    this.uniforms.ghostPresence.value = left;
    this.uniforms.ghostZeal.value = this.zeal;
    for (const eye of this.eyes) eye.emissiveIntensity = .22 + 7 * this.zeal * flicker;
    for (const flare of this.flares) {
      flare.material.opacity = left * .9 * this.zeal;
      flare.scale.set((.08 + .09 * this.zeal) * flicker, (.05 + .05 * this.zeal) * flicker, 1);
      flare.visible = flare.material.opacity > .01;
    }
    // The light breathes slowly, and swells when his eyes burn.
    const breath = 1 + .10 * Math.sin(this.clock * 1.75);
    this.halo.material.opacity = left * (.04 * breath + .16 * this.zeal);
    this.halo.scale.setScalar(1.5 + .5 * this.zeal);
    this.aura.material.opacity = left * (.09 * breath + .10 * this.zeal) * (dying === undefined ? 1 : 1 - ramp(dying, .3, 1.5));
    this.aura.scale.set(2.9 + .4 * this.zeal, 4.1 + .4 * this.zeal, 1);
    this.aura.visible = this.aura.material.opacity > .01;
    this.halo.visible = this.halo.material.opacity > .01;
    this.pool.material.opacity = left * (.06 + .01 * Math.sin(this.clock * 1.75) + .08 * this.zeal) * (dying === undefined ? 1 : 1 - ramp(dying, ...SINKING));
    this.pool.visible = this.pool.material.opacity > .01;
  }
}
