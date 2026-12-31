import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { canAdvanceClip } from './animation-playback.ts';

type Phylactery = 'might' | 'wisdom' | 'ritual';

/** The moment each gesture lets go, authored in scripts/wreckna/perform.py. */
export const WRECKNA_RELEASE_SECONDS = {
  Attack: .44, Hex: 1.06, ShadowBarter: 1.04, Enfeeble: 1.02, FingerOfDeath: 1.10, BoneChill: 1.02,
  Ward: .22, TombBlock: .24, BrainFreeze: .46, Sacrifice: .50, Immortality: .36, Graveyard: .22,
  Sap: .62, Dakkoth: .96, Lichdom: 1.02, Necronomicon: .44, Curse: 1.06,
} as const;
export type WrecknaCast = keyof typeof WRECKNA_RELEASE_SECONDS;
type WrecknaPassage = 'Entomb' | 'Emerge';
type WrecknaClip = 'Hover' | 'Glide' | 'Fall' | WrecknaPassage | WrecknaCast;
export type WrecknaAnchor = 'right' | 'left' | 'finger' | 'mouth' | 'heart' | 'book';

const casts = Object.keys(WRECKNA_RELEASE_SECONDS) as WrecknaCast[];
const clips: readonly WrecknaClip[] = ['Hover', 'Glide', 'Fall', 'Entomb', 'Emerge', ...casts];
const loops = new Set<WrecknaClip>(['Hover', 'Glide']);
const SOULFIRE = 0x4cbcff;
/** Each card burns its own colour in his sockets and behind his ribs. */
export const WRECKNA_TINTS: Record<WrecknaCast, number> = {
  Attack: SOULFIRE, Hex: 0xa05cff, ShadowBarter: 0x8a4dff, Enfeeble: 0x86e05a, FingerOfDeath: 0xc08aff, BoneChill: 0x9fe6ff,
  Ward: SOULFIRE, TombBlock: 0x7f9cff, BrainFreeze: 0x9fe6ff, Sacrifice: 0xff4257, Immortality: 0xffc65c, Graveyard: 0x6fe0b0,
  Sap: 0x86e05a, Dakkoth: 0xa05cff, Lichdom: 0xffc65c, Necronomicon: 0x4cbcff, Curse: 0xd04dff,
};

const attacks: Record<string, WrecknaCast> = {
  hex: 'Hex', 'shadow-barter': 'ShadowBarter', enfeeble: 'Enfeeble', 'finger-of-death': 'FingerOfDeath', 'bone-chill': 'BoneChill',
};
const defences: Record<string, WrecknaCast> = {
  'tomb-block': 'TombBlock', 'brain-freeze': 'BrainFreeze', sacrifice: 'Sacrifice', immortality: 'Immortality', graveyard: 'Graveyard',
};
const perks: Record<string, WrecknaCast> = {
  sap: 'Sap', dakkoth: 'Dakkoth', lichdom: 'Lichdom', necronomicon: 'Necronomicon', decay: 'Curse',
};
export const wrecknaAttack = (cardId: string): WrecknaCast => attacks[cardId] ?? 'Attack';
export const wrecknaDefence = (cardId: string): WrecknaCast => defences[cardId] ?? 'Ward';
export const wrecknaPerk = (cardId: string): WrecknaCast | undefined => perks[cardId];

/** Regalia materials share a prefix; the bare shoulder is their opposite. */
const regalia: Record<Phylactery, { prefix: string; color: number }> = {
  might: { prefix: 'Might ', color: 0xff3a2c },
  wisdom: { prefix: 'Wisdom ', color: 0x3fa9ff },
  ritual: { prefix: 'Ritual ', color: 0xffb53c },
};
const MATERIALIZE_SECONDS = .95;

type Dissolve = { reveal: { value: number }; edge: { value: THREE.Color } };

/** All of Wreckna's surfaces share these programs, so regalia never compiles mid-match. */
function dissolving(source: THREE.MeshStandardMaterial, dissolve: Dissolve) {
  const material = source.clone();
  material.onBeforeCompile = shader => {
    shader.uniforms.lichReveal = dissolve.reveal;
    shader.uniforms.lichEdge = dissolve.edge;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLich;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvLich = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      uniform float lichReveal; uniform vec3 lichEdge; varying vec3 vLich;
      float lichHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float lichNoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(lichHash(i), lichHash(i + vec3(1, 0, 0)), f.x), mix(lichHash(i + vec3(0, 1, 0)), lichHash(i + vec3(1, 1, 0)), f.x), f.y),
          mix(mix(lichHash(i + vec3(0, 0, 1)), lichHash(i + vec3(1, 0, 1)), f.x), mix(lichHash(i + vec3(0, 1, 1)), lichHash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
        totalEmissiveRadiance *= vColor.rgb * 1.35;
      #endif
      if (lichReveal < 1.0) {
        float lichMask = lichNoise(vLich * 9.0) * 0.65 + lichNoise(vLich * 24.0) * 0.35;
        float lichFront = lichReveal * 1.24 - 0.12 - lichMask;
        if (lichFront < 0.0) discard;
        totalEmissiveRadiance += lichEdge * (3.4 * (1.0 - smoothstep(0.0, 0.11, lichFront)) + 0.9 * (1.0 - lichReveal));
      }`);
  };
  material.customProgramCacheKey = () => 'wreckna-dissolve-v1';
  return material;
}

const noise = `float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;
/** One angular grave-rune per numbered cell; q spans -0.5..0.5. */
export const runeGlsl = `float rune(vec2 q, float id) {
    float h1 = hash(vec2(id, 2.0)), h2 = hash(vec2(id, 5.0)), h3 = hash(vec2(id, 9.0));
    float stem = abs(q.x - (h1 < 0.4 ? -0.16 : h1 < 0.7 ? 0.0 : 0.16));
    float arm = abs(q.y - 0.22 + 0.16 * h2 - (h3 - 0.5) * 2.6 * q.x);
    float foot = h2 < 0.35 ? 1.0 : abs(q.y + 0.10 + 0.16 * h1 + (h2 - 0.6) * 2.8 * abs(q.x));
    float twin = h3 < 0.62 ? 1.0 : abs(q.x + (h1 < 0.4 ? -0.16 : 0.16));
    return (1.0 - smoothstep(0.035, 0.085, min(min(stem, arm), min(foot, twin)))) * step(abs(q.x), 0.24) * step(abs(q.y), 0.40);
  }`;

/** Grave mist on the tile, ringed with runes in the player's colour. */
function mistMaterial(color: number) {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, alpha: { value: 1 }, seat: { value: new THREE.Color(color) } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec2 p; void main() { p = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float time, alpha; uniform vec3 seat; varying vec2 p; ${noise} ${runeGlsl}
      void main() { float r = length(p), a = atan(p.y, p.x);
        float ring = 1.0 - smoothstep(0.012, 0.030, abs(r - 0.80));
        float inner = 1.0 - smoothstep(0.008, 0.020, abs(r - 0.62));
        // Twelve angular marks between the rings.
        float cell = (a / 6.2831853 + time * 0.012) * 12.0, id = floor(cell);
        float mark = rune(vec2(fract(cell) - 0.5, (r - 0.71) * 6.4), mod(id, 12.0));
        float swirl = noise(vec2(a * 1.6 + r * 4.0 - time * 0.35, r * 6.0 - time * 0.5)) * 0.6 + noise(p * 5.0 + time * 0.25) * 0.4;
        float fog = (1.0 - smoothstep(0.15, 0.95, r)) * smoothstep(0.25, 0.80, swirl);
        float line = max(max(ring, inner * 0.6), mark) * (0.85 + 0.15 * sin(time * 2.1));
        vec3 c = mix(vec3(0.16, 0.34, 0.62), seat * 1.15, clamp(line + 0.15, 0.0, 1.0));
        float shade = (1.0 - smoothstep(0.10, 0.60, r)) * 0.42;
        float cover = max(line, fog * 0.55);
        gl_FragColor = vec4(c * cover / max(cover + shade, 0.001), clamp(cover + shade, 0.0, 1.0) * alpha * (1.0 - smoothstep(0.86, 1.0, r)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Cold fire streaming back from the eye sockets, and vapour below the hem. */
function flameMaterial(tint: number, strength: number) {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, alpha: { value: strength }, tint: { value: new THREE.Color(tint) } },
    transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float time, alpha; uniform vec3 tint; varying vec2 vUv; ${noise}
      void main() { float lick = noise(vec2(vUv.x * 5.0, vUv.y * 3.2 - time * 2.6)) * 0.65 + noise(vec2(vUv.x * 11.0, vUv.y * 7.0 - time * 4.1)) * 0.35;
        float body = smoothstep(0.16, 0.62, lick + 0.42 - vUv.y * 0.85) * (1.0 - smoothstep(0.35, 1.0, vUv.y));
        gl_FragColor = vec4(tint * (0.7 + 0.9 * body) + vec3(0.25) * body * body, body * alpha); }`,
  });
}

/** Tapering ribbon through model-space points; uv.y runs root to tip. */
function ribbon(points: [number, number, number][], widths: number[]) {
  const position: number[] = [], uv: number[] = [], index: number[] = [];
  points.forEach(([x, y, z], i) => {
    for (const side of [-1, 1]) { position.push(x, y + side * widths[i], z); uv.push((side + 1) / 2, i / (points.length - 1)); }
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  });
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    .setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)).setIndex(index);
}

const figures = new WeakMap<THREE.Object3D, WrecknaFigure>();
export function wrecknaFigure(root: THREE.Object3D) { return figures.get(root); }

export function createWrecknaFigure(color: number, asset: Promise<GLTF>, track: (pending: Promise<void>) => void) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.name = 'WrecknaBody';
  root.add(body);
  root.userData.player = true;
  root.userData.facingSide = 'positive-z';
  root.userData.characterModelLoadSettled = false;
  // Nothing touches the ground, so the seat colour lies on it instead.
  const base = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9).rotateX(-Math.PI / 2), mistMaterial(color));
  base.name = 'WrecknaBase';
  base.position.y = .04;
  base.raycast = () => {};
  const ring = new THREE.Mesh(new THREE.RingGeometry(.80, .94, 48),
    new THREE.MeshBasicMaterial({ color: 0x72dcff, side: THREE.DoubleSide, transparent: true, opacity: .9 }));
  ring.name = 'TargetRing';
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = .035;
  ring.visible = false;
  root.add(base, ring);

  const figure = new WrecknaFigure(body, base.material);
  figures.set(root, figure);
  track(asset.then(template => {
    if (figures.get(root) !== figure) return;
    figure.attach(template, root.userData.playerId);
    root.userData.deathAnimationAvailable = true;
  }).finally(() => { root.userData.characterModelLoadSettled = true; }));
  return root;
}

export function disposeWrecknaFigure(root: THREE.Object3D) {
  const figure = figures.get(root);
  if (!figure) return;
  figures.delete(root);
  figure.dispose();
  for (const child of root.children) {
    if (child instanceof THREE.Mesh && (child.name === 'WrecknaBase' || child.name === 'TargetRing')) {
      child.geometry.dispose(); child.material.dispose();
    }
  }
}

export class WrecknaFigure {
  private mixer?: THREE.AnimationMixer;
  private readonly actions = new Map<WrecknaClip, THREE.AnimationAction>();
  private current: WrecknaClip = 'Hover';
  private deathEnd?: number;
  private readonly flags: Record<Phylactery, boolean> = { might: false, wisdom: false, ritual: false };
  /** Regalia restored with a saved match is simply there; only later changes are performed. */
  private primed = false;
  private presence = 1;
  private readonly solid: Dissolve = { reveal: { value: 1 }, edge: { value: new THREE.Color(SOULFIRE) } };
  private readonly reveal: Record<Phylactery, number> = { might: 0, wisdom: 0, ritual: 0 };
  private readonly gear: Record<Phylactery, { dissolve: Dissolve; meshes: THREE.Mesh[]; fires: THREE.MeshStandardMaterial[] }>;
  private readonly bareShoulder: THREE.Mesh[] = [];
  private readonly materials = new Set<THREE.Material>();
  private readonly geometries = new Set<THREE.BufferGeometry>();
  private readonly skeletons = new Set<THREE.Skeleton>();
  private readonly souls: THREE.MeshStandardMaterial[] = [];
  private readonly flames: THREE.ShaderMaterial[] = [];
  private readonly anchors = new Map<WrecknaAnchor, THREE.Object3D>();
  /** Always lit in the scene graph: changing the light count would recompile shaders. */
  private readonly light = new THREE.PointLight(SOULFIRE, .5, 2.2);
  private readonly mood = new THREE.Color(SOULFIRE);
  private readonly wanted = new THREE.Color(SOULFIRE);
  private heat = 0;
  private life = 1;

  constructor(private readonly body: THREE.Group, private readonly mist: THREE.ShaderMaterial) {
    const kit = (key: Phylactery) => ({ dissolve: { reveal: { value: 0 }, edge: { value: new THREE.Color(regalia[key].color) } }, meshes: [], fires: [] });
    this.gear = { might: kit('might'), wisdom: kit('wisdom'), ritual: kit('ritual') };
    this.light.name = 'WrecknaSoulLight';
    this.light.position.set(0, 1.85, .55);
    body.add(this.light);
  }

  attach(asset: GLTF, playerId?: string) {
    const model = cloneSkeleton(asset.scene);
    const mixer = new THREE.AnimationMixer(model);
    for (const name of clips) {
      const clip = THREE.AnimationClip.findByName(asset.animations, name);
      if (!clip) throw new Error(`Wreckna is missing the ${name} animation`);
      const action = mixer.clipAction(clip);
      if (!loops.has(name)) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      this.actions.set(name, action);
    }
    const clones = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    model.traverse(child => {
      if (!(child instanceof THREE.Mesh)) return;
      const source = child.material as THREE.MeshStandardMaterial;
      const key = (Object.keys(regalia) as Phylactery[]).find(entry => source.name.startsWith(regalia[entry].prefix));
      let material = clones.get(source);
      if (!material) {
        material = dissolving(source, key ? this.gear[key].dissolve : this.solid);
        clones.set(source, material);
        this.materials.add(material);
        if (source.name === 'Wreckna soulfire') this.souls.push(material);
        if (key && source.name.endsWith(' fire')) this.gear[key].fires.push(material);
      }
      child.material = material;
      child.castShadow = true;
      child.receiveShadow = true;
      // Raised arms, the book and flying cloth leave the bind-pose bounds.
      child.frustumCulled = false;
      if (child instanceof THREE.SkinnedMesh) this.skeletons.add(child.skeleton);
      if (key) this.gear[key].meshes.push(child);
      if (source.name === 'Wreckna bare shoulder') this.bareShoulder.push(child);
    });
    // Attach helpers in the bind pose; from then on the bones carry them.
    model.updateMatrixWorld(true);
    const mount = (joint: string, object: THREE.Object3D) => {
      model.add(object);
      object.updateMatrixWorld(true);
      model.getObjectByName(joint)!.attach(object);
    };
    for (const side of [-1, 1]) {
      const material = flameMaterial(SOULFIRE, .85);
      this.flames.push(material);
      this.materials.add(material);
      const geometry = ribbon([[side * .058, 2.120, .150], [side * .100, 2.140, .142], [side * .142, 2.172, .090], [side * .164, 2.215, .010], [side * .168, 2.270, -.085]],
        [.014, .026, .034, .030, .012]);
      this.geometries.add(geometry);
      const flame = new THREE.Mesh(geometry, material);
      flame.name = 'WrecknaEyeFlame';
      flame.raycast = () => {};
      flame.userData.characterEffect = true;
      mount('Head', flame);
    }
    const vapour = flameMaterial(0x2f78c8, .34);
    this.flames.push(vapour);
    this.materials.add(vapour);
    const skirt = new THREE.CylinderGeometry(.30, .10, .62, 24, 6, true);
    skirt.rotateX(Math.PI).translate(0, .36, -.03);
    this.geometries.add(skirt);
    const trail = new THREE.Mesh(skirt, vapour);
    trail.name = 'WrecknaVapour';
    trail.raycast = () => {};
    trail.userData.characterEffect = true;
    mount('Hips', trail);
    for (const [name, joint, x, y, z] of [
      ['right', 'RightHand', -.793, 1.384, .019], ['left', 'LeftHand', .793, 1.384, .019], ['finger', 'RightIndex2', -.905, 1.290, .090],
      ['mouth', 'Head', 0, 1.965, .200], ['heart', 'Chest', 0, 1.640, .080], ['book', 'Book', .660, 1.520, .420],
    ] as const) {
      const anchor = new THREE.Object3D();
      anchor.position.set(x, y, z);
      mount(joint, anchor);
      this.anchors.set(name, anchor);
    }
    if (playerId) model.traverse(child => { child.userData.playerId = playerId; });
    this.body.add(model);
    this.mixer = mixer;
    this.actions.get(this.current)!.play();
    mixer.update(0);
    this.dress();
  }

  setPhylacteries(might: boolean, wisdom: boolean, ritual: boolean) {
    Object.assign(this.flags, { might, wisdom, ritual });
    if (!this.primed) {
      this.primed = true;
      for (const key of Object.keys(this.reveal) as Phylactery[]) this.reveal[key] = this.flags[key] ? 1 : 0;
      this.dress();
    }
  }

  private dress() {
    for (const key of Object.keys(this.gear) as Phylactery[]) {
      const { dissolve, meshes } = this.gear[key], shown = Math.min(this.reveal[key], this.presence);
      dissolve.reveal.value = shown;
      for (const mesh of meshes) {
        mesh.visible = shown > 0;
        mesh.castShadow = shown > .5;
      }
    }
    for (const mesh of this.bareShoulder) mesh.visible = this.reveal.might < .5;
  }

  /** 1 is solid; below that he burns away into soulfire, regalia included. */
  setPresence(value: number) {
    if (value === this.presence) return;
    this.presence = value;
    this.solid.reveal.value = value;
    this.dress();
  }

  private play(name: WrecknaClip, fade = .18) {
    const previous = this.actions.get(this.current);
    const next = this.actions.get(name);
    this.current = name;
    if (!next) return;
    next.reset().setEffectiveWeight(1).play();
    if (previous && previous !== next) previous.crossFadeTo(next, fade, false);
  }

  perform(name: WrecknaCast | WrecknaPassage) {
    if (this.mixer && this.deathEnd === undefined) this.play(name, .10);
  }

  die(time: number) {
    if (this.deathEnd !== undefined) return this.deathEnd;
    const action = this.actions.get('Fall');
    if (!action) return null;
    this.play('Fall');
    this.deathEnd = time + action.getClip().duration * 1000;
    return this.deathEnd;
  }

  get inCombat() { return Boolean(this.mixer) && !loops.has(this.current) && this.current !== 'Fall'; }
  get animationMixer() { return this.mixer; }
  get activeAction() { return this.actions.get(this.current); }

  /** Seconds into the named cast, or undefined once another clip owns the rig. */
  castTime(name: WrecknaCast) {
    return this.mixer && this.current === name ? this.actions.get(name)!.time : undefined;
  }

  /** World position of a palm, the pointing fingertip, the mouth, the caged soul or the book. */
  anchor(name: WrecknaAnchor, target: THREE.Vector3) {
    const anchor = this.anchors.get(name);
    return anchor ? anchor.getWorldPosition(target) : this.body.localToWorld(target.set(0, 1.6, .45));
  }

  update(delta: number, time: number, moving = false, holdIdle = false, defeated = false) {
    this.mist.uniforms.time.value = time / 1000 % 1000;
    this.life = THREE.MathUtils.damp(this.life, defeated ? 0 : 1, defeated ? 1.6 : 6, delta);
    this.mist.uniforms.alpha.value = (.25 + .75 * this.life) * this.presence;
    if (!this.mixer) return;
    if (!defeated && this.deathEnd !== undefined) {
      this.deathEnd = undefined;
      this.play('Hover');
    }
    if (this.deathEnd === undefined) {
      const action = this.actions.get(this.current)!;
      if (!this.inCombat || action.time >= action.getClip().duration || !canAdvanceClip(action)) {
        const next = moving ? 'Glide' : 'Hover';
        if (next !== this.current) this.play(next, this.inCombat ? .24 : .20);
      }
    }
    this.actions.get('Hover')!.paused = holdIdle && this.current === 'Hover';
    this.mixer.update(delta);

    let changed = false;
    for (const key of Object.keys(this.reveal) as Phylactery[]) {
      const goal = this.flags[key] ? 1 : 0, shown = this.reveal[key];
      if (shown !== goal) {
        this.reveal[key] = goal ? Math.min(1, shown + delta / MATERIALIZE_SECONDS) : Math.max(0, shown - delta / MATERIALIZE_SECONDS);
        changed = true;
      }
    }
    if (changed) this.dress();
    const casting = this.inCombat ? WRECKNA_TINTS[this.current as WrecknaCast] : undefined;
    this.heat = THREE.MathUtils.damp(this.heat, casting === undefined ? 0 : 1, 6, delta);
    this.wanted.setHex(casting ?? SOULFIRE);
    this.mood.lerp(this.wanted, 1 - Math.exp(-7 * delta));
    const pulse = (.88 + .12 * Math.sin(time * .0043) + .55 * this.heat) * this.life;
    for (const soul of this.souls) {
      soul.emissive.copy(this.mood);
      soul.emissiveIntensity = 1.9 * pulse;
    }
    this.flames.forEach((flame, i) => {
      flame.uniforms.time.value = time / 1000 % 1000 + i * 7.3;
      if (i < 2) flame.uniforms.tint.value.copy(this.mood);
      flame.uniforms.alpha.value = (i < 2 ? .75 + .6 * this.heat : .34) * this.life * this.presence;
    });
    this.light.color.copy(this.mood);
    this.light.intensity = (.45 + 1.0 * this.heat) * this.life * this.presence;
    for (const key of Object.keys(this.gear) as Phylactery[]) {
      const breath = (1 + .22 * Math.sin(time * .0031 + (key === 'might' ? 0 : key === 'wisdom' ? 2 : 4))) * this.life;
      for (const fire of this.gear[key].fires) fire.emissiveIntensity = 1.7 * breath;
    }
  }

  dispose() {
    this.mixer?.stopAllAction();
    if (this.mixer) this.mixer.uncacheRoot(this.mixer.getRoot());
    for (const material of this.materials) material.dispose();
    for (const geometry of this.geometries) geometry.dispose();
    for (const skeleton of this.skeletons) skeleton.dispose();
    this.light.dispose();
  }
}
