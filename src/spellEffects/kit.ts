import * as THREE from 'three';
import { CELL, GRID, cloudTexture, random, shapeTexture } from './atlas.ts';
import { HAND_BEND, handGeometry, handUniforms } from './hand.ts';

/**
 * The spell workshop: a few kinds of parts (sprites, ribbons, circles, orbs, shells, columns, solids, shards)
 * that every effect is put together from. Everything is a pure function of time, so an effect can be paused,
 * slowed down or scrubbed, and the same seed always looks the same.
 *
 * Space: the caster's feet are at the origin, +z is toward the target, +x is the caster's left, y is up.
 * Nothing here adds a light to the scene; `lamps` only says where one permanent light should stand.
 */

export { CELL };
export type V3 = THREE.Vector3;
export type Tone = number | THREE.Color;
export const v3 = (x = 0, y = 0, z = 0): V3 => new THREE.Vector3(x, y, z);

export const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
/** 0 before a, 1 after b, smooth between. */
export const ramp = (t: number, a: number, b: number): number => { const x = clamp01((t - a) / (b - a)); return x * x * (3 - 2 * x); };
/** Up between a and b, down between c and d. */
export const swell = (t: number, a: number, b: number, c: number, d: number): number => ramp(t, a, b) * (1 - ramp(t, c, d));
export const easeOut = (x: number, p = 3): number => 1 - Math.pow(1 - clamp01(x), p);
export const easeIn = (x: number, p = 2): number => Math.pow(clamp01(x), p);
export const spring = (x: number): number => { const k = clamp01(x); return 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2); };
export const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
export const shade = (tone: Tone, power = 1): THREE.Color => {
  // Display values, not linear light: the shaders write straight to the screen, like the existing effects.
  const c = typeof tone === 'number' ? new THREE.Color().setRGB((tone >> 16 & 255) / 255, (tone >> 8 & 255) / 255, (tone & 255) / 255) : tone.clone();
  return c.multiplyScalar(power);
};
const noiseLine = (x: number, seed: number): number => Math.sin(x * 1.7 + seed * 12.9) * .5 + Math.sin(x * 3.9 + seed * 4.1) * .3 + Math.sin(x * 9.1 + seed * 7.7) * .2;

/** What an effect knows about the two fighters. Times are seconds of the caster's clip. */
export interface Cast {
  /** The target's feet and chest. */
  readonly target: V3;
  readonly chest: V3;
  readonly cue: Readonly<Record<string, number>>;
  readonly seconds: number;
  /** A bone of the caster at a time; outside the clip it holds the first or last pose. */
  at(bone: string, time: number): V3;
  turn(bone: string, time: number): THREE.Quaternion;
  /** Middle of the palm. */
  palm(side: 'Left' | 'Right', time: number): V3;
  /** True while John is in his Spirit Form: his light turns red. */
  readonly spirit?: boolean;
  /** Player colour, for weapons that carry it. */
  readonly tint: number;

  /** On the board: his body and the target are moved by the game, and his saber has a blade of its own. */
  readonly board?: boolean;
  /** Where the target stands right now. */
  foe?(): V3;
  /** Where he comes out again after Blink or Resurrection. */
  readonly away?: V3;
  /** The way of a dart round whatever stands between, and how many there are. */
  readonly route?: readonly V3[];
  readonly count?: number;
  /** Mana Barrage with its bonus bolts, Cleanse with fire. */
  readonly bonus?: boolean;
  readonly burns?: boolean;
  /** The bodies he runs through: when, and where. */
  readonly passes?: readonly (readonly [number, V3])[];
}

export interface Lamp { at: V3 | ((t: number) => V3); tone: Tone; power: (t: number) => number; reach?: number }
export interface ActorState { hidden?: boolean; shift?: V3; form?: string; fade?: number }

/** `clock` keeps running while a held clip stands still, so that light and water never freeze. */
interface Part { readonly object: THREE.Object3D; update(time: number, clock: number): void; dispose(): void }

// ------------------------------------------------------------------------------------------------ shaders

const COMMON = /* glsl */`
  precision highp float;
  uniform float uTime, uGlow, uCover, uReveal, uFade, uSeed;
  uniform int uKind;
  uniform vec3 uA, uB;
  uniform sampler2D uClouds, uShapes;
  varying vec2 vUv;
  vec4 cloud(vec2 p) { return texture2D(uClouds, p + uSeed * vec2(.37, .71)); }
  float shape(float cell, vec2 p) {
    p = clamp(p, .01, .99);
    return texture2D(uShapes, (vec2(mod(cell, ${GRID}.), floor(cell / ${GRID}.)) + p) / ${GRID}.).r;
  }
  float stripe(float d, float w) { float a = fwidth(d) + 1e-5; return 1. - smoothstep(w, w + a * 1.4, abs(d)); }
  float halo(float d, float w, float k) { return stripe(d, w) + exp(-abs(d) * k) * .34; }
  // Colour that burns out to white where it is strongest.
  vec3 heat(vec3 c, float i) { return c * i + vec3(1.) * max(0., i - 1.3) * .38; }
`;

const ADDITIVE_OVER: THREE.ShaderMaterialParameters = {
  // One blend for glow and smoke: colour is added, and the alpha says how much of the scene it hides.
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, toneMapped: false, side: THREE.DoubleSide,
};

interface Common { uTime: THREE.IUniform<number>; uGlow: THREE.IUniform<number>; uCover: THREE.IUniform<number>; uReveal: THREE.IUniform<number>; uFade: THREE.IUniform<number>; uSeed: THREE.IUniform<number>; uKind: THREE.IUniform<number>; uA: THREE.IUniform<THREE.Color>; uB: THREE.IUniform<THREE.Color>; uClouds: THREE.IUniform; uShapes: THREE.IUniform; [name: string]: THREE.IUniform }
const common = (a: Tone = 0xffffff, b: Tone = a, kind = 0): Common => ({
  uTime: { value: 0 }, uGlow: { value: 1 }, uCover: { value: .25 }, uReveal: { value: 1 }, uFade: { value: 1 }, uSeed: { value: 0 },
  uKind: { value: kind }, uA: { value: shade(a) }, uB: { value: shade(b) }, uClouds: { value: cloudTexture() }, uShapes: { value: shapeTexture() },
});

// ------------------------------------------------------------------------------------------------ sprites

/** One grain: a soft picture that always faces the camera. */
export interface Grain {
  born: number; life: number; pos: V3; vel: V3;
  /** Size at birth and at death. */
  size: number; grow: number;
  cell: number; tone: THREE.Color; fade: THREE.Color;
  /** 0 pure light … 1 solid. */
  cover: number;
  /** Lengthens the picture along its flight. */
  stretch: number;
  /** Share of its life spent appearing, and how it goes (1 even, higher sooner). */
  rise: number; die: number;
  angle: number; spin: number;
  /** Turn around a vertical axis through mid (radians per second). */
  swirl: number; mid: V3;
  gravity: number; drag: number;
  /** With no drag: 1 steady, 2 starts slowly, .5 starts fast. */
  ease: number;
  wander: number; twinkle: boolean;
}

const SPRITE_VERTEX = /* glsl */`
  attribute vec3 iPos, iVel;
  attribute vec4 iTime, iSize, iTurn, iMid, iA, iB;
  uniform float uTime;
  varying vec2 vUv; varying vec4 vTone; varying float vCell;
  vec3 place(float age) {
    float life = iTime.y, far = iTime.w > 0. ? (1. - exp(-iTime.w * age)) / iTime.w : life * pow(max(age, 0.) / life, iTime.z);
    vec3 p = iPos + iVel * far;
    p.y -= iTurn.w * age * age * .5;
    if (iTurn.w > 0.) p.y = max(p.y, .015);
    float a = iTurn.z * age, c = cos(a), s = sin(a);
    vec2 q = p.xz - iMid.xy; p.xz = iMid.xy + vec2(q.x * c - q.y * s, q.x * s + q.y * c);
    float k = fract(iPos.x * 7.13 + iPos.y * 3.71 + iTime.x * 11.9) * 6.28;
    p += iMid.z * (sin(vec3(1.9, 2.3, 1.6) * age + k + vec3(0., 2., 4.)) - sin(k + vec3(0., 2., 4.)));
    return p;
  }
  void main() {
    float age = uTime - iTime.x, k = age / iTime.y;
    if (k < 0. || k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
    float shown = smoothstep(0., max(iSize.w, .001), k) * pow(1. - k, iB.w), cover = iA.w;
    if (cover >= 2.) { cover -= 2.; shown *= .55 + .45 * sin(age * 31. + iPos.x * 40. + iPos.y * 23.); }
    float size = mix(iSize.x, iSize.y, 1. - (1. - k) * (1. - k)) * length(modelMatrix[0].xyz);
    vec3 here = place(age);
    vec4 mv = viewMatrix * modelMatrix * vec4(here, 1.);
    vec2 corner = position.xy * size;
    float a = iTurn.x + iTurn.y * age;
    if (iSize.z > 0.) {
      vec2 d = (viewMatrix * modelMatrix * vec4(here - place(age - .012), 0.)).xy / .012;
      float speed = length(d); d = speed > 1e-4 ? d / speed : vec2(0., 1.);
      corner.y *= 1. + iSize.z * speed;
      corner = vec2(d.y, -d.x) * corner.x + d * corner.y;
    } else corner = vec2(corner.x * cos(a) - corner.y * sin(a), corner.x * sin(a) + corner.y * cos(a));
    mv.xy += corner;
    gl_Position = projectionMatrix * mv;
    vUv = position.xy + .5; vCell = iMid.w;
    vTone = vec4(mix(iA.rgb, iB.rgb, k) * shown, cover * shown);
  }`;
const SPRITE_FRAGMENT = /* glsl */`
  precision highp float;
  uniform sampler2D uShapes; uniform float uGlow;
  varying vec2 vUv; varying vec4 vTone; varying float vCell;
  void main() {
    float cell = floor(vCell + .5), m = texture2D(uShapes, (vec2(mod(cell, ${GRID}.), floor(cell / ${GRID}.)) + clamp(vUv, .01, .99)) / ${GRID}.).r;
    if (m < .004) discard;
    vec3 c = vTone.rgb * m * uGlow;
    gl_FragColor = vec4(c + max(vec3(0.), c - 1.).gbr * .35 + max(vec3(0.), c - 1.).brg * .35, m * vTone.a);
  }`;

class Sprites implements Part {
  readonly object: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;
  constructor(grains: readonly Grain[]) {
    const geometry = new THREE.InstancedBufferGeometry(), plane = new THREE.PlaneGeometry(1, 1);
    geometry.index = plane.index; geometry.setAttribute('position', plane.getAttribute('position'));
    const n = grains.length, make = (size: number): Float32Array => new Float32Array(n * size);
    const pos = make(3), vel = make(3), time = make(4), size = make(4), turn = make(4), mid = make(4), a = make(4), b = make(4);
    // Smoke first, light on top of it.
    [...grains].sort((x, y) => y.cover - x.cover).forEach((g, i) => {
      g.pos.toArray(pos, i * 3); g.vel.toArray(vel, i * 3);
      time.set([g.born, g.life, g.ease, g.drag], i * 4); size.set([g.size, g.grow, g.stretch, g.rise], i * 4);
      turn.set([g.angle, g.spin, g.swirl, g.gravity], i * 4); mid.set([g.mid.x, g.mid.z, g.wander, g.cell], i * 4);
      a.set([g.tone.r, g.tone.g, g.tone.b, g.cover + (g.twinkle ? 2 : 0)], i * 4); b.set([g.fade.r, g.fade.g, g.fade.b, g.die], i * 4);
    });
    const give = (name: string, data: Float32Array, width: number): void => { geometry.setAttribute(name, new THREE.InstancedBufferAttribute(data, width)); };
    give('iPos', pos, 3); give('iVel', vel, 3); give('iTime', time, 4); give('iSize', size, 4); give('iTurn', turn, 4); give('iMid', mid, 4); give('iA', a, 4); give('iB', b, 4);
    geometry.instanceCount = n;
    this.material = new THREE.ShaderMaterial({ ...ADDITIVE_OVER, uniforms: { uTime: { value: 0 }, uGlow: { value: 1 }, uShapes: { value: shapeTexture() } }, vertexShader: SPRITE_VERTEX, fragmentShader: SPRITE_FRAGMENT });
    this.object = new THREE.Mesh(geometry, this.material); this.object.frustumCulled = false; this.object.renderOrder = 12;
  }
  update(time: number): void { this.material.uniforms.uTime!.value = time; }
  dispose(): void { this.object.geometry.dispose(); this.material.dispose(); }
}

// ------------------------------------------------------------------------------------------------ ribbons

export type RibbonLook = 'trail' | 'plasma' | 'blade' | 'smoke' | 'bolt' | 'silk';
const RIBBON: Record<RibbonLook, number> = { trail: 0, plasma: 1, blade: 2, smoke: 3, bolt: 4, silk: 5 };
export interface RibbonSpec {
  look?: RibbonLook; n?: number; a: Tone; b?: Tone; cover?: number;
  /** u runs 0 (head) … 1 (tail). */
  path: (u: number, t: number) => V3; width: (u: number, t: number) => number; glow: (t: number) => number;
  /** How fast the pattern runs along it, and how many times it repeats. */
  flow?: number; repeat?: number;
}

const RIBBON_VERTEX = /* glsl */`
  attribute vec3 tangent3; attribute vec2 span; attribute float wide;
  varying vec2 vUv;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.);
    vec3 along = mat3(modelMatrix) * tangent3, side = cross(along, normalize(cameraPosition - world.xyz)); float turned = length(side);
    // Seen end-on a ribbon would fan out; it narrows instead.
    side *= smoothstep(0., .55, turned) / max(turned, 1e-5);
    world.xyz += side * span.y * wide * .5 * length(modelMatrix[0].xyz);
    vUv = span; gl_Position = projectionMatrix * viewMatrix * world;
  }`;
const RIBBON_FRAGMENT = COMMON + /* glsl */`
  uniform float uFlow, uRepeat;
  void main() {
    float u = vUv.x, y = vUv.y, e = abs(y), i, cover = uCover;
    vec4 n = cloud(vec2(u * uRepeat - uTime * uFlow, y * .16 + .3)), m = cloud(vec2(u * uRepeat * 2.3 - uTime * uFlow * 1.7, y * .3 + .8));
    float tail = pow(1. - u, 1.2) * smoothstep(0., .03, u + .012);
    if (uKind == 0) { i = (exp(-e * e * 26.) * 1.5 + exp(-e * e * 5.) * .55 * (.4 + n.r)) * tail; }
    else if (uKind == 1) { float w = e + (n.r - .5) * .8 * (.3 + u) + (m.g - .5) * .3; i = (smoothstep(.62, .05, w) * (.55 + n.b * 1.5) + exp(-w * w * 40.) * 1.1) * tail; }
    else if (uKind == 2) { float w = e; i = smoothstep(.34, .26, w) * 1.9 + exp(-w * 3.6) * .62; i *= smoothstep(1., .985, u) * smoothstep(1., .75, e); }
    else if (uKind == 3) { float w = e + (n.r - .5) * 1.1; i = smoothstep(.8, .1, w) * (.35 + .8 * n.g) * tail * smoothstep(0., .12, u); }
    else if (uKind == 4) { i = exp(-e * e * 90.) * 2.1 + exp(-e * e * 7.) * .42 * (.6 + .6 * n.r); i *= smoothstep(1., .8, e); }
    else { i = (pow(n.b, .8) * .9 + pow(m.g, 2.) * .7 + .1) * smoothstep(1., .25, e) * tail * smoothstep(0., .1, u); }
    i *= uGlow * smoothstep(1., .9, e);
    vec3 c = mix(uB, uA, clamp(i * 1.1 - .35, 0., 1.));
    gl_FragColor = vec4(heat(c, i), clamp(i, 0., 1.) * cover);
  }`;

class Ribbon implements Part {
  readonly object: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;
  private readonly n: number;
  private readonly data: { centre: THREE.BufferAttribute; along: THREE.BufferAttribute; wide: THREE.BufferAttribute };
  constructor(private readonly spec: RibbonSpec, seed: number) {
    const n = this.n = spec.n ?? 40, geometry = new THREE.BufferGeometry(), index: number[] = [], span = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { span.set([i / (n - 1), -1, i / (n - 1), 1], i * 4); if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); }
    const make = (width: number): THREE.BufferAttribute => new THREE.BufferAttribute(new Float32Array(n * 2 * width), width).setUsage(THREE.DynamicDrawUsage);
    this.data = { centre: make(3), along: make(3), wide: make(1) };
    geometry.setIndex(index); geometry.setAttribute('position', this.data.centre); geometry.setAttribute('tangent3', this.data.along); geometry.setAttribute('wide', this.data.wide); geometry.setAttribute('span', new THREE.BufferAttribute(span, 2));
    const uniforms = { ...common(spec.a, spec.b ?? spec.a, RIBBON[spec.look ?? 'trail']), uFlow: { value: spec.flow ?? 1.2 }, uRepeat: { value: spec.repeat ?? .8 } };
    uniforms.uSeed.value = seed; uniforms.uCover.value = spec.cover ?? .25;
    this.material = new THREE.ShaderMaterial({ ...ADDITIVE_OVER, uniforms, vertexShader: RIBBON_VERTEX, fragmentShader: RIBBON_FRAGMENT });
    this.object = new THREE.Mesh(geometry, this.material); this.object.frustumCulled = false; this.object.renderOrder = 11;
  }
  update(time: number, clock: number): void {
    const { spec, n, data } = this, glow = spec.glow(time);
    this.object.visible = glow > .002; if (!this.object.visible) return;
    this.material.uniforms.uTime!.value = clock; this.material.uniforms.uGlow!.value = glow;
    const points = Array.from({ length: n }, (_, i) => spec.path(i / (n - 1), time)), along = v3();
    points.forEach((p, i) => {
      along.subVectors(points[Math.min(n - 1, i + 1)]!, points[Math.max(0, i - 1)]!); if (along.lengthSq() > 1e-12) along.normalize(); else along.set(0, 1, 0);
      const wide = spec.width(i / (n - 1), time);
      for (const k of [i * 2, i * 2 + 1]) { data.centre.setXYZ(k, p.x, p.y, p.z); data.along.setXYZ(k, along.x, along.y, along.z); data.wide.setX(k, wide); }
    });
    data.centre.needsUpdate = data.along.needsUpdate = data.wide.needsUpdate = true;
  }
  dispose(): void { this.object.geometry.dispose(); this.material.dispose(); }
}

/** The sheet a blade leaves in the air between its two ends. */
export interface SweepSpec { root: (t: number) => V3; tip: (t: number) => V3; from: number; to: number; length: number; a: Tone; b: Tone; glow?: number; fade?: number; cover?: number }
class Sweep implements Part {
  readonly object: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;
  private readonly at: THREE.BufferAttribute;
  private static readonly N = 40;
  constructor(private readonly spec: SweepSpec, seed: number) {
    const n = Sweep.N, geometry = new THREE.BufferGeometry(), index: number[] = [], span = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { span.set([i / (n - 1), 0, i / (n - 1), 1], i * 4); if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); }
    this.at = new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage);
    geometry.setIndex(index); geometry.setAttribute('position', this.at); geometry.setAttribute('uv', new THREE.BufferAttribute(span, 2));
    const uniforms = common(spec.a, spec.b); uniforms.uSeed.value = seed; uniforms.uCover.value = spec.cover ?? .25;
    this.material = new THREE.ShaderMaterial({ ...ADDITIVE_OVER, uniforms, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: COMMON + /* glsl */`
      void main() { float u = vUv.x, y = vUv.y; vec4 n = cloud(vec2(u * .5 - uTime * .6, y * .9)); float i = (pow(y, 2.) * (.35 + n.b * 1.1) + exp(-pow((y - .95) * 16., 2.)) * 1.3) * pow(1. - u, 1.6) * smoothstep(0., .03, u + .02) * smoothstep(1., .97, y) * uGlow;
        gl_FragColor = vec4(heat(mix(uB, uA, clamp(i, 0., 1.)), i), clamp(i, 0., 1.) * uCover); }` });
    this.object = new THREE.Mesh(geometry, this.material); this.object.frustumCulled = false; this.object.renderOrder = 11;
  }
  update(time: number, clock: number): void {
    const { spec } = this, glow = time < spec.from ? 0 : (spec.glow ?? 1) * (1 - ramp(time, spec.to, spec.to + (spec.fade ?? .2)));
    this.object.visible = glow > .002; if (!this.object.visible) return;
    this.material.uniforms.uTime!.value = clock; this.material.uniforms.uGlow!.value = glow;
    for (let i = 0; i < Sweep.N; i++) { const t = Math.max(spec.from, Math.min(time, spec.to) - i / (Sweep.N - 1) * spec.length), a = spec.root(t), b = spec.tip(t); this.at.setXYZ(i * 2, a.x, a.y, a.z); this.at.setXYZ(i * 2 + 1, b.x, b.y, b.z); }
    this.at.needsUpdate = true;
  }
  dispose(): void { this.object.geometry.dispose(); this.material.dispose(); }
}

/** A jagged line between two points that changes `rate` times a second. */
export function zigzag(a: (t: number) => V3, b: (t: number) => V3, seed: number, size: number, rate = 22): (u: number, t: number) => V3 {
  let key = NaN, table: number[][] = [];
  const build = (step: number): void => {
    const next = random(seed * 977 + step * 31 + 5); table = [];
    for (let axis = 0; axis < 2; axis++) {
      const row = new Array<number>(33).fill(0);
      for (let gap = 16, amp = 1; gap >= 1; gap /= 2, amp *= .56) for (let i = gap; i < 32; i += gap * 2) row[i] = (row[i - gap]! + row[i + gap]!) / 2 + (next() - .5) * amp;
      table.push(row);
    }
  };
  return (u, t) => {
    const step = Math.floor(t * rate); if (step !== key) { key = step; build(step); }
    const p = a(t), q = b(t), along = q.clone().sub(p), length = along.length(); along.normalize();
    const side = Math.abs(along.y) > .9 ? v3(1, 0, 0) : v3(0, 1, 0), x = side.clone().cross(along).normalize(), y = along.clone().cross(x);
    const at = u * 32, i = Math.min(31, Math.floor(at)), k = at - i, get = (row: number[]): number => mix(row[i]!, row[i + 1]!, k);
    return p.lerp(q, u).addScaledVector(x, get(table[0]!) * size * length).addScaledVector(y, get(table[1]!) * size * length);
  };
}

// ------------------------------------------------------------------------------------------------ circles and other flat pictures

export type DiscLook = 'arcane' | 'holy' | 'ripple' | 'shock' | 'glow' | 'cracks' | 'frost' | 'rays' | 'rift' | 'vortex' | 'seal';
const DISC: Record<DiscLook, number> = { arcane: 0, holy: 1, ripple: 2, shock: 3, glow: 4, cracks: 5, frost: 6, rays: 7, rift: 8, vortex: 9, seal: 10 };
export interface FlatSpec {
  look: DiscLook; a: Tone; b?: Tone; cover?: number;
  at: V3 | ((t: number) => V3); size: number | ((t: number) => number);
  /** 'ground' lies flat, 'camera' always faces the viewer, a vector is the way it looks. */
  face?: 'ground' | 'camera' | V3 | ((t: number) => V3);
  reveal?: (t: number) => number; glow: (t: number) => number; spin?: number; tall?: number; order?: number;
}

const FLAT_VERTEX = /* glsl */`
  uniform float uFaceCamera; varying vec2 vUv;
  void main() {
    vUv = position.xy * 2.;
    vec4 mv = modelViewMatrix * vec4(position, 1.);
    if (uFaceCamera > .5) { mv = modelViewMatrix * vec4(0., 0., 0., 1.); mv.xy += position.xy * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz)); }
    gl_Position = projectionMatrix * mv;
  }`;
const FLAT_FRAGMENT = COMMON + /* glsl */`
  uniform float uSpin;
  const float PI = 3.14159265;
  float band(float r, float a, float inner, float outer, float count, float first, float kinds, float turn) {
    float w = (outer - inner), f = (a + turn) / (2. * PI) * count, id = floor(f);
    float s = 2. * PI * (inner + outer) * .5 / count;
    vec2 q = vec2((fract(f) - .5) * s / w, (r - inner) / w - .5) * 1.12 + .5;
    if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1.) return 0.;
    return shape(first + mod(floor(fract(sin(mod(id, count) * 12.7 + uSeed) * 437.5) * 97.), kinds), vec2(1. - q.x, q.y));
  }
  float poly(vec2 p, float n, float r, float turn) { float a = atan(p.y, p.x) + turn, s = 2. * PI / n; return cos(floor(.5 + a / s) * s - a) * length(p) - r; }
  void main() {
    vec2 p = vUv; float r = length(p), a = atan(p.y, p.x), i = 0., cover = uCover;
    if (r > 1.) discard;
    float round = fract(a / (2. * PI) + .25), wipe = smoothstep(round, round + .04, uReveal * 1.06), open = uReveal;
    vec4 n = cloud(p * .35 + uTime * .03), m = cloud(p * .9 - uTime * .05);
    vec3 tone = uA;
    if (uKind == 0) {
      float s = uTime * uSpin;
      i += (halo(r - .965, .006, 40.) + halo(r - .9, .003, 60.)) * wipe;
      i += band(r, a, .71, .88, 22., 16., 16., s) * 1.25 * smoothstep(0., .25, open * 1.5 - round);
      i += (halo(r - .69, .004, 60.) + stripe(r - .665, .0015)) * wipe;
      float star = min(abs(poly(p, 3., .333, s * -.7)), abs(poly(p, 3., .333, s * -.7 + PI)));
      float inner = smoothstep(.35, .8, open);
      i += (stripe(star, .005) + exp(-star * 46.) * .34) * step(r, .67) * inner;
      i += (halo(r - .33, .003, 60.) + band(r, a, .2, .32, 9., 16., 16., s * 1.6)) * inner;
      float tick = abs(fract(a / (2. * PI) * 72.) - .5) * 2.; i += step(.86, tick) * step(.905, r) * step(r, .94) * wipe * .8;
      i += (.1 + .24 * n.r * n.g) * smoothstep(1., .5, r) * open;
      tone = mix(uB, uA, clamp(i, 0., 1.));
    } else if (uKind == 1) {
      float s = uTime * uSpin, k = smoothstep(.2, .75, open);
      i += (halo(r - .7, .006, 40.) + halo(r - .52, .003, 60.)) * wipe;
      float f = fract((a + s) / (2. * PI) * 24.) - .5, tallRay = mod(floor((a + s) / (2. * PI) * 24.), 2.);
      float ray = (1. - smoothstep(0., .012 + fwidth(f) * r, abs(f) * r * .26 - (mix(.86, .99, tallRay) - r) * .09)) * step(.725, r);
      i += ray * (.55 + .5 * m.r) * smoothstep(0., .3, open * 1.4 - round);
      i += band(r, a, .535, .685, 16., 32., 8., -s) * 1.2 * wipe;
      float foil = 9.; for (int q = 0; q < 8; q++) { float t = float(q) * PI * .25; foil = min(foil, abs(length(p - .25 * vec2(cos(t), sin(t))) - .25)); }
      i += (stripe(foil, .0035) + exp(-foil * 60.) * .22) * k * step(r, .515);
      float cr = min(max(abs(p.x) - .012 - .05 * pow(abs(p.y) * 2.2, 3.), abs(p.y) - .34), max(abs(p.y) - .012 - .05 * pow(abs(p.x) * 2.2, 3.), abs(p.x) - .34));
      i += (1. - smoothstep(0., fwidth(cr) * 1.5, cr)) * k * .9;
      i += (.12 + .25 * n.r) * smoothstep(1., .2, r) * open;
      tone = mix(uB, uA, clamp(i, 0., 1.));
    } else if (uKind == 2) {
      for (int q = 0; q < 4; q++) { float t = open - float(q) * .17, d = r - t * (1. - .04 * n.r); if (t > 0.) i += (exp(-d * d * 2600.) * .8 + exp(-d * d * 190.) * smoothstep(.03, -.1, d) * .34) * (1. - t) * (1. - float(q) * .17); }
      i *= .7 + n.r * .7; tone = mix(uB, uA, clamp(i * 1.4, 0., 1.));
    } else if (uKind == 3) {
      float d = r - open * .94 + (n.r - .5) * .1, in2 = smoothstep(.02, -.42, d) * step(d, .02);
      float torn = smoothstep(.3, .68, cloud(vec2(a * .32, uReveal * .25)).g); i = exp(-d * d * 1400.) * 1.15 * (.18 + torn) + smoothstep(-.4, 0., d) * step(d, 0.) * (.1 + m.b * 1.1 * torn) * .7;
      i *= smoothstep(1., .9, r); tone = mix(uB, uA, clamp(i, 0., 1.)); cover *= 1. - in2;
    } else if (uKind == 4) {
      i = exp(-r * r * 5.) * (.72 + .5 * n.r) * smoothstep(1., .7, r); tone = mix(uB, uA, i);
    } else if (uKind == 5) {
      float edge = 1. - cloud(p * .42 + (n.rg - .5) * .12).a, reach = smoothstep(open, open - .45, r + (n.r - .5) * .5);
      float keep = smoothstep(.3, .62, cloud(p * .55 + .2).r + .35 * (1. - r)), line = (smoothstep(.84, 1., edge) + .25 * smoothstep(.4, 1., edge)) * reach * keep, dark = smoothstep(.3, .9, edge * .7 + n.g * .4) * reach * .7;
      i = line * (1.5 - r) + reach * exp(-r * r * 9.) * .5; tone = mix(uB, uA, clamp(line, 0., 1.));
      gl_FragColor = vec4(heat(tone, i) * uGlow, clamp((dark + line) * uCover, 0., 1.) * min(1., uFade)); return;
    } else if (uKind == 6) {
      float reach = smoothstep(open, open - .3, r + (n.r - .5) * .55), ice = pow(cloud(p * .7).b, .8) * .75 + pow(1. - cloud(p * .5 + n.rg * .12).a, 9.) * .55 + pow(cloud(p * 2.2).g, 4.) * .5;
      i = reach * (ice * .8 + .16 * n.g + .06) * smoothstep(1., .55, r); tone = mix(uB, uA, clamp(ice, 0., 1.));
    } else if (uKind == 7) {
      float b = a + uTime * uSpin, f = texture2D(uClouds, vec2(b / (2. * PI) * 2., uSeed + uTime * .03)).g * texture2D(uClouds, vec2(-b / (2. * PI) * 3. + .4, uSeed * 2. - uTime * .05)).r;
      i = smoothstep(.16, .62, f) * pow(1. - r, 1.6) * 1.5 + exp(-r * r * 30.) * 1.3; tone = mix(uB, uA, clamp(i, 0., 1.));
    } else if (uKind == 8) {
      float w = max(.001, open) * (1. - p.y * p.y) * (.55 + .2 * sin(p.y * 9. + uTime * 7.)), d = abs(p.x + (cloud(vec2(p.y * .5, uTime * .4)).r - .5) * .22) - w * .5;
      float in2 = smoothstep(.01, -.03, d), stars = pow(cloud(p * vec2(.8, .5) + vec2(0., uTime * .18)).g, 5.) * 2.;
      i = exp(-max(d, 0.) * 17.) * .7 + exp(-d * d * 1500.) * 1.7; i *= smoothstep(1., .6, abs(p.y)) * step(.001, open);
      tone = uA; vec3 deep = uB * (.16 + stars + .5 * n.b);
      gl_FragColor = vec4((heat(tone, i) * (1. - in2 * .8) + deep * in2) * uGlow, (in2 * .92 + i * .2) * min(1., uGlow)); return;
    } else if (uKind == 9) {
      float b = a + 5. * log(r + .06) * -1. + uTime * uSpin, arms = cloud(vec2(b / (2. * PI) * 2., log(r + .05) * .25 + uTime * .2)).r, fine = cloud(vec2(b / (2. * PI) * 4., log(r + .05) * .6)).b;
      i = (smoothstep(.35, .8, arms) * .9 + fine * .6) * smoothstep(1., .55, r) * smoothstep(0., .16, r) + exp(-r * r * 60.); i *= open; tone = mix(uB, uA, clamp(i, 0., 1.));
    } else {
      // A seal: one big mark in a ring, used for stamps and halos.
      float mark = shape(32. + uSeed, p * .62 + .5);
      i = (halo(r - .92, .012, 26.) + halo(r - .8, .004, 50.)) * wipe + mark * 1.2 * smoothstep(.3, .8, open) + .12 * smoothstep(.95, .2, r) * open;
      tone = mix(uB, uA, clamp(i, 0., 1.));
    }
    i *= uGlow;
    gl_FragColor = vec4(heat(tone, i), clamp(i, 0., 1.) * cover);
  }`;

class Flat implements Part {
  readonly object: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;
  private static readonly plane = new THREE.PlaneGeometry(1, 1);
  constructor(private readonly spec: FlatSpec, seed: number) {
    const uniforms = { ...common(spec.a, spec.b ?? spec.a, DISC[spec.look]), uSpin: { value: spec.spin ?? .6 }, uFaceCamera: { value: spec.face === 'camera' ? 1 : 0 } };
    uniforms.uSeed.value = seed; uniforms.uCover.value = spec.cover ?? .3;
    this.material = new THREE.ShaderMaterial({ ...ADDITIVE_OVER, uniforms, vertexShader: FLAT_VERTEX, fragmentShader: FLAT_FRAGMENT });
    this.object = new THREE.Mesh(Flat.plane, this.material); this.object.frustumCulled = false; this.object.renderOrder = spec.order ?? (spec.face === undefined || spec.face === 'ground' ? 8 : 10);
    if (spec.face === undefined || spec.face === 'ground') { this.object.rotation.x = -Math.PI / 2; this.material.polygonOffset = true; this.material.polygonOffsetFactor = -2; }
  }
  update(time: number, clock: number): void {
    const { spec, object } = this, u = this.material.uniforms, glow = spec.glow(time), size = typeof spec.size === 'number' ? spec.size : spec.size(time);
    object.visible = glow > .002 && size > .001; if (!object.visible) return;
    u.uTime!.value = clock; u.uGlow!.value = glow; u.uFade!.value = glow; u.uReveal!.value = spec.reveal ? spec.reveal(time) : 1;
    object.position.copy(typeof spec.at === 'function' ? spec.at(time) : spec.at); object.scale.set(size * 2, size * 2 * (spec.tall ?? 1), 1);
    const face = spec.face;
    if (face && typeof face !== 'string') { const look = typeof face === 'function' ? face(time) : face; object.quaternion.setFromUnitVectors(FORWARD, look.clone().normalize()); }
  }
  dispose(): void { this.material.dispose(); }
}
const FORWARD = v3(0, 0, 1);

// ------------------------------------------------------------------------------------------------ orbs, shells, columns

export type BodyLook = 'plasma' | 'shell' | 'hex' | 'tiles' | 'tracery' | 'runes' | 'sun' | 'ice' | 'water';
const BODY: Record<BodyLook, number> = { plasma: 0, shell: 1, hex: 2, tiles: 3, tracery: 4, runes: 5, sun: 6, ice: 7, water: 8 };
export interface BodySpec {
  look: BodyLook; a: Tone; b?: Tone; cover?: number; shape?: 'ball' | 'dome' | 'wall' | THREE.BufferGeometry;
  place: (t: number, o: THREE.Object3D) => void; glow: (t: number) => number; reveal?: (t: number) => number;
  /** 0 whole … 1 burnt away. */
  burn?: (t: number) => number;
  /** Where (on the surface, 0…1) and when it was struck. */
  hits?: readonly (readonly [number, number, number])[];
  tiles?: readonly [number, number]; order?: number;
}
const BODY_VERTEX = /* glsl */`
  varying vec2 vUv; varying vec3 vNormal2, vView, vLocal;
  void main() { vec4 mv = modelViewMatrix * vec4(position, 1.); vUv = uv; vLocal = normal; vNormal2 = normalize(normalMatrix * normal); vView = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
const BODY_FRAGMENT = COMMON + /* glsl */`
  uniform float uBurn; uniform vec2 uTiles; uniform vec3 uHits[4];
  varying vec3 vNormal2, vView, vLocal;
  vec4 wrap(float s, float flow) { vec3 w = pow(abs(vLocal), vec3(3.)); w /= w.x + w.y + w.z; return cloud(vLocal.yz * s + flow) * w.x + cloud(vLocal.zx * s + flow * 1.3) * w.y + cloud(vLocal.xy * s - flow) * w.z; }
  float hexes(vec2 p, out vec2 id) {
    vec2 s = vec2(1., 1.7320508), h = s * .5, a = mod(p, s) - h, b = mod(p - h, s) - h, g = dot(a, a) < dot(b, b) ? a : b; id = p - g; g = abs(g);
    return .5 - max(dot(g, normalize(s)), g.x);
  }
  void main() {
    float facing = abs(dot(normalize(vNormal2), normalize(vView))), rim = pow(1. - facing, 2.4), i = 0., cover = uCover;
    vec4 n = wrap(.32, uTime * .09), m = wrap(.8, -uTime * .16); vec3 tone = uA;
    vec2 c = vUv - .5; float far = length(c * vec2(uTiles.x / uTiles.y, 1.)) * 1.4, ripple = 0., push = 0.;
    for (int q = 0; q < 4; q++) { float t = uTime - uHits[q].z; if (t > 0. && t < .9) { float d = length((vUv - uHits[q].xy) * vec2(uTiles.x / uTiles.y, 1.)); ripple += exp(-pow((d - t * 1.3) * 11., 2.)) * (1. - t / .9) * 1.5; push += exp(-d * 9.) * exp(-t * 7.) * 2.2; } }
    float shown = smoothstep(far - .03, far + .05, uReveal * 1.25), front = exp(-pow((uReveal * 1.25 - far - .03) * 15., 2.)) * (1. - smoothstep(.85, 1., uReveal)) * step(.001, uReveal);
    if (uKind == 0) { float v = smoothstep(.3, .85, n.r * .7 + m.g * .5); i = pow(facing, 1.6) * (.3 + v * 1.1) + n.b * .7 * facing + rim * .55; shown = uReveal; front = 0.; tone = mix(uB, uA, clamp(i * 1.1 - .45, 0., 1.)); }
    else if (uKind == 1) { i = rim * .85 + n.b * .2 + .03 + pow(m.g, 4.) * .35; tone = mix(uB, uA, clamp(rim * .8, 0., 1.)); }
    else if (uKind == 2) { vec2 id; float h = hexes(vUv * uTiles, id), cell = fract(sin(dot(floor(id * 4.), vec2(12.9, 78.2))) * 437.), beat = .5 + .5 * sin(uTime * 3. + cell * 20.);
      i = (1. - smoothstep(.022, .022 + fwidth(h) * 1.5, h)) * .6 + exp(-h * 13.) * .22 + (.03 + .14 * beat * cell) + rim * .35; tone = mix(uB, uA, clamp(i, 0., 1.)); shown *= step(cell * .24, uReveal * 1.25 - far + .1); }
    else if (uKind == 3) { vec2 q = vUv * uTiles; q.x += mod(floor(q.y), 2.) * .5; vec2 id = floor(q), f = fract(q); float cell = fract(sin(dot(id, vec2(12.9, 78.2))) * 437.), d = min(min(f.x, 1. - f.x) * 1.5, min(f.y, 1. - f.y));
      float bevel = smoothstep(.03, .15, d), gap = smoothstep(.02, .05, d); i = gap * (.1 + .24 * cell + .22 * n.g) + (1. - bevel) * gap * .6 + rim * .2; tone = mix(uB, uA, clamp(i * 1.1 - .1, 0., 1.)); i += pow(shape(16. + floor(cell * 15.99), f * vec2(1.15, 1.) - vec2(.075, 0.)), 1.) * .5 * step(.55, cell); shown *= step(cell * .22, uReveal * 1.25 - far + .08); cover *= gap; }
    else if (uKind == 4) { vec2 q = vUv * uTiles, f = fract(q) - .5; vec2 id = floor(q); float foil = 9.; for (int k = 0; k < 4; k++) { float t = float(k) * 1.5708; foil = min(foil, abs(length(f - .22 * vec2(cos(t), sin(t))) - .23)); } float frame = min(.5 - abs(f.x), .5 - abs(f.y));
      i = (1. - smoothstep(.012, .03, foil)) * .9 + exp(-foil * 20.) * .2 + (1. - smoothstep(.015, .035, frame)) * .8 + rim * .6 + .09 + .2 * n.r + shape(32. + mod(id.x + id.y * 3., 8.), f * .9 + .5) * 0.; }
    else if (uKind == 5) { vec2 q = vUv * uTiles; q.y += uTime * (mod(floor(q.x), 2.) < .5 ? .22 : -.16); vec2 id = floor(q); float cell = fract(sin(dot(id, vec2(12.9, 78.2))) * 437.); float edge = min(min(vUv.x, 1. - vUv.x) * uTiles.x / uTiles.y, min(vUv.y, 1. - vUv.y));
      i = shape(16. + floor(cell * 15.99), fract(q)) * (.55 + .3 * sin(uTime * 4. + cell * 30.)) + n.b * .2 + .05 + halo(edge - .03, .006, 30.) + halo(edge - .055, .002, 60.); }
    else if (uKind == 6) { i = pow(facing, .7) * (1. + n.r * .9) + m.b * .5; shown = uReveal; front = 0.; tone = mix(uB, uA, clamp(pow(facing, 1.5) * 1.1, 0., 1.)); }
    else if (uKind == 7) { float crack = pow(1. - wrap(.5, 0.).a, 5.); i = .5 + .42 * n.r + crack * .5 + rim * .7 - (1. - facing) * .2; tone = mix(uB, uA, clamp(.3 + n.r * .7 + crack + rim, 0., 1.)); shown = uReveal; front = 0.; }
    else { i = rim * 1.1 + pow(n.b, 1.4) * .5 + .04; tone = mix(uB, uA, rim); }
    i = i * shown + front * 1.3 + min(1.1, ripple + push) * shown * (.3 + .7 * n.r) * (uKind == 8 ? .4 : 1.);
    float burn = n.g * .55 + m.r * .45, left = smoothstep(uBurn * 1.1 - .05, uBurn * 1.1, burn + .001);
    i = i * left + exp(-pow((burn - uBurn * 1.1) * 26., 2.)) * step(.001, uBurn) * 1.3 * shown * step(uBurn, .99);
    i *= uGlow;
    gl_FragColor = vec4(heat(tone, i), clamp(i + .12 * shown * left, 0., 1.) * cover * min(1., uGlow));
  }`;
const ball = new THREE.SphereGeometry(1, 48, 32), dome = new THREE.SphereGeometry(1, 64, 28, 0, Math.PI * 2, 0, Math.PI / 2);
// A shield bent around the caster: uv 0…1 across its face, looking toward +z.
const wall = (() => { const g = new THREE.PlaneGeometry(1, 1, 40, 24), p = g.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const a = p.getX(i) * 1.9, e = p.getY(i) * 1.1; p.setXYZ(i, Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); } g.computeVertexNormals(); return g; })();

class Body implements Part {
  readonly object: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;
  constructor(private readonly spec: BodySpec, seed: number) {
    const hits = Array.from({ length: 4 }, (_, i) => { const h = spec.hits?.[i]; return h ? v3(...h) : v3(0, 0, 1e6); });
    const uniforms = { ...common(spec.a, spec.b ?? spec.a, BODY[spec.look]), uBurn: { value: 0 }, uTiles: { value: new THREE.Vector2(...(spec.tiles ?? [1, 1])) }, uHits: { value: hits } };
    uniforms.uSeed.value = seed; uniforms.uCover.value = spec.cover ?? .3;
    this.material = new THREE.ShaderMaterial({ ...ADDITIVE_OVER, uniforms, vertexShader: BODY_VERTEX, fragmentShader: BODY_FRAGMENT });
    if (['plasma', 'sun', 'ice'].includes(spec.look)) this.material.side = THREE.FrontSide;
    const shape = spec.shape ?? 'ball';
    this.object = new THREE.Mesh(shape === 'ball' ? ball : shape === 'dome' ? dome : shape === 'wall' ? wall : shape, this.material); this.object.frustumCulled = false; this.object.renderOrder = spec.order ?? 9;
  }
  update(time: number, clock: number): void {
    const { spec } = this, u = this.material.uniforms, glow = spec.glow(time);
    this.object.visible = glow > .002; if (!this.object.visible) return;
    u.uTime!.value = clock; u.uGlow!.value = glow; u.uReveal!.value = spec.reveal ? spec.reveal(time) : 1; u.uBurn!.value = spec.burn ? spec.burn(time) : 0;
    spec.place(time, this.object);
  }
  dispose(): void { this.material.dispose(); if (typeof this.spec.shape === 'object') this.spec.shape.dispose(); }
}

export type ColumnLook = 'rays' | 'flame' | 'swirl' | 'smoke';
const COLUMN: Record<ColumnLook, number> = { rays: 0, flame: 1, swirl: 2, smoke: 3 };
export interface ColumnSpec {
  look: ColumnLook; a: Tone; b?: Tone; cover?: number; place: (t: number, o: THREE.Object3D) => void; glow: (t: number) => number; reveal?: (t: number) => number;
  /** Radius at the bottom and the top, for a height of 1. */
  foot?: number; head?: number; flow?: number;
}
const COLUMN_FRAGMENT = COMMON + /* glsl */`
  uniform float uFlow; varying vec3 vNormal2, vView, vLocal;
  void main() {
    float facing = abs(dot(normalize(vNormal2), normalize(vView))), x = vUv.x, y = vUv.y, i, t = uTime * uFlow;
    float soft = smoothstep(.02, .55, facing), ends = smoothstep(0., .06, y);
    float up = smoothstep(y - .12, y + .02, uReveal * 1.14);
    if (uKind == 0) { float a = texture2D(uClouds, vec2(x * 3. + uSeed, t * .05)).g, b = texture2D(uClouds, vec2(-x * 5. + uSeed, t * .08 + .5)).r, c = cloud(vec2(x * 4., y * .35 - t * .35)).r; i = (smoothstep(.3, .9, a) * .8 + smoothstep(.45, .9, b) * .7 + .14) * (.55 + .6 * c) * pow(1. - y, 1.1) * 1.25; }
    else if (uKind == 1) { float n = cloud(vec2(x * 3., y * .7 - t * .8)).r, m = cloud(vec2(x * 6., y * 1.3 - t * 1.3)).g, v = n * .65 + m * .45 - y * .95 + .12; i = smoothstep(.12, .5, v) * 1.25 + smoothstep(.4, .75, v) * .8; }
    else if (uKind == 2) { float n = cloud(vec2(x * 2. + y * .9 - t * .22, y * .5 - t * .16)).b, m = cloud(vec2(x * 3. + y * 1.6 - t * .4, y * .9)).r; i = (n * 1.3 + smoothstep(.55, .9, m) * .75 + .04) * pow(1. - y, .7); }
    else { float n = cloud(vec2(x * 2. - t * .05, y * .6 - t * .3)).r; i = smoothstep(.3, .8, n) * (1. - y) * .8; }
    i *= soft * ends * up * smoothstep(1., .86, y) * uGlow;
    gl_FragColor = vec4(heat(mix(uB, uA, clamp(i, 0., 1.)), i), clamp(i, 0., 1.) * uCover);
  }`;
class Column implements Part {
  readonly object: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;
  constructor(private readonly spec: ColumnSpec, seed: number) {
    const uniforms = { ...common(spec.a, spec.b ?? spec.a, COLUMN[spec.look]), uFlow: { value: spec.flow ?? 1 } };
    uniforms.uSeed.value = seed; uniforms.uCover.value = spec.cover ?? .2;
    this.material = new THREE.ShaderMaterial({ ...ADDITIVE_OVER, uniforms, vertexShader: BODY_VERTEX, fragmentShader: COLUMN_FRAGMENT });
    this.object = new THREE.Mesh(new THREE.CylinderGeometry(spec.head ?? 1, spec.foot ?? 1, 1, 48, 1, true).translate(0, .5, 0), this.material); this.object.frustumCulled = false; this.object.renderOrder = 9;
  }
  update(time: number, clock: number): void {
    const { spec } = this, u = this.material.uniforms, glow = spec.glow(time);
    this.object.visible = glow > .002; if (!this.object.visible) return;
    u.uTime!.value = clock; u.uGlow!.value = glow; u.uReveal!.value = spec.reveal ? spec.reveal(time) : 1; spec.place(time, this.object);
  }
  dispose(): void { this.object.geometry.dispose(); this.material.dispose(); }
}

// ------------------------------------------------------------------------------------------------ solid things and flying pieces

const LIT = /* glsl */`
  vec3 light(vec3 base, vec3 normal, vec3 view, float gloss) {
    vec3 key = normalize((viewMatrix * vec4(.45, .8, .4, 0.)).xyz); float d = dot(normal, key) * .5 + .5;
    vec3 half2 = normalize(key + view); float s = pow(max(dot(normal, half2), 0.), 48.) * gloss;
    return base * mix(vec3(.3, .33, .42), vec3(1.15, 1.08, .98), d * d) + s;
  }`;
export interface SolidSpec {
  geometry: THREE.BufferGeometry; tone?: Tone; glowTone?: Tone; place: (t: number, o: THREE.Object3D) => void;
  /** How much it shows, how much it shines by itself, and how far it has burnt away. */
  show?: (t: number) => number; shine?: (t: number) => number; burn?: (t: number) => number;
  /** 0 solid … 1 made of light: only edges and veins. */
  ghost?: number; gloss?: number;
  /** 0 plain … 1 rough stone. */
  stone?: number;
}
const SOLID_VERTEX = /* glsl */`
  attribute vec3 color; uniform float uPaint; varying vec3 vTone; varying vec2 vUv; varying vec3 vNormal2, vView, vLocal;
  void main() { vec4 mv = modelViewMatrix * vec4(position, 1.); vUv = uv; vLocal = position; vTone = mix(vec3(1.), color, uPaint); vNormal2 = normalize(normalMatrix * normal); vView = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
const SOLID_FRAGMENT = COMMON + LIT + /* glsl */`
  uniform float uShine, uBurn, uGhost, uGloss, uStone; varying vec3 vTone, vNormal2, vView, vLocal;
  void main() {
    vec3 view = normalize(vView), normal = normalize(vNormal2); if (dot(normal, view) < 0.) normal = -normal;
    float rim = pow(1. - max(dot(normal, view), 0.), 2.2), n = cloud(vLocal.xy * .9 + vLocal.z * .6).g;
    if (uBurn > 0. && n < uBurn * 1.1 - .04) discard;
    float edge = uBurn > 0. ? exp(-pow((n - uBurn * 1.1) * 18., 2.)) : 0.;
    vec3 base = uA * vTone;
    if (uStone > 0.) { vec3 w = abs(vLocal); vec2 q = normal.y * 0. + (abs(vLocal.y) < .012 ? vLocal.xz : vec2(atan(vLocal.z, vLocal.x) * .9, vLocal.y * 1.4)); vec4 s = cloud(q * .55), g = cloud(q * 2.1); base *= mix(1., (.5 + .65 * s.r) * (.72 + .5 * g.g) * (1. - .55 * smoothstep(.72, 1., 1. - s.a)) * (abs(vLocal.y) < .012 ? 1. : .62 + .25 * step(.5, fract(vLocal.y * 5.3 + s.g * .35))), uStone); }
    vec3 solid = light(base, normal, view, uGloss) + uB * (rim * .8 + .25) * uShine + uB * edge * 2.;
    float veins = cloud(vLocal.xy * .8 + vec2(vLocal.z * .5, -uTime * .2)).b, i = (rim * 1.5 + veins * .6 + .16) * (.6 + uShine) + edge * 1.5;
    vec3 ghost = heat(mix(uA * vTone, uB, clamp(rim + veins * .4, 0., 1.)), i);
    gl_FragColor = vec4(mix(solid, ghost, uGhost) * uGlow, mix(1., clamp(i * .6 + .18, 0., 1.), uGhost) * uGlow);
  }`;
class Solid implements Part {
  readonly object: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;
  constructor(private readonly spec: SolidSpec, seed: number) {
    const ghost = spec.ghost ?? 0, painted = !!spec.geometry.getAttribute('color');
    const uniforms = { ...common(spec.tone ?? 0xffffff, spec.glowTone ?? 0xffffff), uShine: { value: 0 }, uBurn: { value: 0 }, uGhost: { value: ghost }, uGloss: { value: spec.gloss ?? .5 }, uStone: { value: spec.stone ?? 0 }, uPaint: { value: painted ? 1 : 0 } };
    uniforms.uSeed.value = seed;
    this.material = new THREE.ShaderMaterial({ ...ADDITIVE_OVER, depthWrite: ghost < 1, uniforms, vertexShader: SOLID_VERTEX, fragmentShader: SOLID_FRAGMENT });
    this.object = new THREE.Mesh(spec.geometry, this.material); this.object.frustumCulled = false; this.object.renderOrder = ghost >= 1 ? 9 : 5;
  }
  update(time: number, clock: number): void {
    const { spec } = this, u = this.material.uniforms, show = spec.show ? spec.show(time) : 1;
    this.object.visible = show > .002; if (!this.object.visible) return;
    u.uTime!.value = clock; u.uGlow!.value = show; u.uShine!.value = spec.shine ? spec.shine(time) : 0; u.uBurn!.value = spec.burn ? spec.burn(time) : 0; spec.place(time, this.object);
  }
  dispose(): void { this.spec.geometry.dispose(); this.material.dispose(); }
}

export interface HandSpec {
  tone: Tone; glowTone: Tone; place: (t: number, o: THREE.Object3D) => void; show: (t: number) => number; shine: (t: number) => number; burn: (t: number) => number;
  /** Radians at knuckle, middle and last joint; finger 0 is the index, 4 the thumb. */
  curl: (t: number, finger: number, out: V3) => void;
}
const HAND_VERTEX = /* glsl */`${HAND_BEND}
  varying vec3 vNormal2, vView, vLocal; varying float vLine;
  void main() { vec3 p = position, n = normal; vLocal = position; vLine = line; bendHand(p, n); vec4 mv = modelViewMatrix * vec4(p, 1.); vNormal2 = normalize(normalMatrix * n); vView = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
const HAND_FRAGMENT = COMMON + LIT + /* glsl */`
  uniform float uShine, uBurn; varying vec3 vNormal2, vView, vLocal; varying float vLine;
  void main() {
    float n = cloud(vLocal.xy * .9 + vLocal.z * .6).g; if (uBurn > 0. && n < uBurn * 1.1 - .04) discard;
    vec3 view = normalize(vView), normal = normalize(vNormal2); float face = max(dot(normal, view), 0.), rim = pow(1. - face, 2.4), edge = uBurn > 0. ? exp(-pow((n - uBurn * 1.1) * 18., 2.)) : 0.;
    // Rounded by light like a real hand, and lit from inside along the veins.
    vec3 body = light(vec3(1.), normal, view, .5); float form = dot(body, vec3(.33)), veins = pow(cloud(vLocal.xy * 1.1 + vec2(vLocal.z * .6, -uTime * .12)).b, 2.), root = smoothstep(-.72, -.3, vLocal.y);
    float i = (.1 + form * .62 + rim * .95 + veins * .35) * (.62 + uShine * .55) * (1. - vLine * .62) + edge * 1.4;
    vec3 tone = heat(mix(uA * (.55 + .5 * form), uB, clamp(rim * .9 + veins * .3 + max(0., form - .85) * .6, 0., 1.)), i);
    gl_FragColor = vec4(tone * uGlow * root, clamp(.42 + rim * .35 + form * .12, 0., .9) * uGlow * root);
  }`;
/** The modelled hand. What lies behind its nearest skin stays hidden, so the fingers never show through each other. */
class Hand implements Part {
  readonly object = new THREE.Group();
  private readonly material: THREE.ShaderMaterial;
  private readonly veil: THREE.ShaderMaterial;
  private readonly bends = handUniforms();
  constructor(private readonly spec: HandSpec, seed: number) {
    const uniforms = { ...common(spec.tone, spec.glowTone), uShine: { value: 0 }, uBurn: { value: 0 }, ...this.bends }; uniforms.uSeed.value = seed;
    this.material = new THREE.ShaderMaterial({ ...ADDITIVE_OVER, side: THREE.FrontSide, uniforms, vertexShader: HAND_VERTEX, fragmentShader: HAND_FRAGMENT });
    this.veil = new THREE.ShaderMaterial({ side: THREE.FrontSide, transparent: true, colorWrite: false, uniforms, vertexShader: HAND_VERTEX, fragmentShader: 'uniform float uBurn; void main() { if (uBurn > .5) discard; gl_FragColor = vec4(0.); }' });
    for (const [material, order] of [[this.veil, 8.5], [this.material, 8.6]] as const) { const mesh = new THREE.Mesh(handGeometry(), material); mesh.frustumCulled = false; mesh.renderOrder = order; this.object.add(mesh); }
  }
  update(time: number, clock: number): void {
    const { spec } = this, u = this.material.uniforms, show = spec.show(time); this.object.visible = show > .002; if (!this.object.visible) return;
    u.uTime!.value = clock; u.uGlow!.value = show; u.uShine!.value = spec.shine(time); u.uBurn!.value = spec.burn(time); spec.place(time, this.object); this.bends.uCurl.value.forEach((out, f) => spec.curl(time, f, out));
  }
  dispose(): void { this.material.dispose(); this.veil.dispose(); }
}

/** One flying piece: splinters of ice, stone, metal or light. */
export interface Piece { born: number; life: number; pos: V3; vel: V3; size: V3; axis: V3; spin: number; gravity: number; drag: number; swirl: number; mid: V3; start: THREE.Quaternion }
export interface PiecesSpec { geometry?: THREE.BufferGeometry; tone: Tone; glowTone?: Tone; shine?: (t: number) => number; ghost?: number; gloss?: number }
const PIECE_VERTEX = /* glsl */`
  attribute vec3 iPos, iVel, iSize; attribute vec4 iTime, iAxis, iRest, iSwirl; uniform float uTime;
  varying vec3 vView, vLocal; varying vec2 vUv; varying float vShown;
  vec3 spin(vec3 v, vec4 q) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
  void main() {
    float age = uTime - iTime.x, k = age / iTime.y; if (k < 0. || k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
    vec3 p = iPos + iVel * (iTime.w > 0. ? (1. - exp(-iTime.w * age)) / iTime.w : age); p.y -= iTime.z * age * age * .5;
    float floor2 = iSize.y * .25, rest = 1.; if (iTime.z > 0. && p.y < floor2) { rest = .35; p.y = floor2; }
    float a = iSwirl.x * age, c = cos(a), s = sin(a); vec2 w = p.xz - iSwirl.yz; p.xz = iSwirl.yz + vec2(w.x * c - w.y * s, w.x * s + w.y * c);
    float h = iAxis.w * age * rest * .5; vec3 local = spin(spin(position * iSize, iRest), vec4(normalize(iAxis.xyz) * sin(h), cos(h)));
    vShown = smoothstep(1., .72, k) * smoothstep(0., .04, k); vLocal = position; vUv = uv;
    vec4 mv = modelViewMatrix * vec4(p + local * (.35 + .65 * vShown), 1.); vView = -mv.xyz; gl_Position = projectionMatrix * mv;
  }`;
const PIECE_FRAGMENT = COMMON + LIT + /* glsl */`
  uniform float uShine, uGhost, uGloss; varying vec3 vView, vLocal; varying float vShown;
  void main() {
    vec3 view = normalize(vView), normal = normalize(cross(dFdx(vView), dFdy(vView))); if (dot(normal, view) < 0.) normal = -normal;
    float rim = pow(1. - max(dot(normal, view), 0.), 1.8);
    vec3 solid = light(uA, normal, view, uGloss) + uB * (rim + .25) * uShine; float i = (rim * 1.2 + .35) * (.6 + uShine);
    gl_FragColor = vec4(mix(solid, heat(mix(uA, uB, rim), i), uGhost) * vShown, mix(1., clamp(i * .5 + .2, 0., 1.), uGhost) * vShown);
  }`;
const splinter = (() => { const g = new THREE.OctahedronGeometry(.5, 0), p = g.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) if (p.getY(i) < -.4) p.setX(i, .12); return g; })();
class Pieces implements Part {
  readonly object: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;
  constructor(list: readonly Piece[], private readonly spec: PiecesSpec, seed: number) {
    const geometry = new THREE.InstancedBufferGeometry(), base = spec.geometry ?? splinter, n = list.length;
    geometry.index = base.index; geometry.setAttribute('position', base.getAttribute('position')); geometry.setAttribute('uv', base.getAttribute('uv'));
    const give = (name: string, width: number, of: (p: Piece) => number[]): void => { geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(of)), width)); };
    give('iPos', 3, (p) => p.pos.toArray()); give('iVel', 3, (p) => p.vel.toArray()); give('iSize', 3, (p) => p.size.toArray());
    give('iTime', 4, (p) => [p.born, p.life, p.gravity, p.drag]); give('iAxis', 4, (p) => [...p.axis.toArray(), p.spin]); give('iRest', 4, (p) => p.start.toArray()); give('iSwirl', 4, (p) => [p.swirl, p.mid.x, p.mid.z, 0]);
    geometry.instanceCount = n;
    const uniforms = { ...common(spec.tone, spec.glowTone ?? spec.tone), uShine: { value: 0 }, uGhost: { value: spec.ghost ?? 0 }, uGloss: { value: spec.gloss ?? .8 } }; uniforms.uSeed.value = seed;
    this.material = new THREE.ShaderMaterial({ ...ADDITIVE_OVER, depthWrite: !spec.ghost, uniforms, vertexShader: PIECE_VERTEX, fragmentShader: PIECE_FRAGMENT });
    this.object = new THREE.Mesh(geometry, this.material); this.object.frustumCulled = false; this.object.renderOrder = spec.ghost ? 9 : 5;
  }
  update(time: number): void { this.material.uniforms.uTime!.value = time; this.material.uniforms.uShine!.value = this.spec.shine ? this.spec.shine(time) : 0; }
  dispose(): void { this.object.geometry.dispose(); this.material.dispose(); }
}

// ------------------------------------------------------------------------------------------------ an effect

/** Colours an effect's blows are drawn with. */
export interface Palette { core: number; main: number; deep: number; smoke: number; spark?: number; cells?: readonly number[] }

export class Effect {
  readonly group = new THREE.Group();
  /** When the target is struck (the viewer plays its flinch there). */
  readonly hits: number[] = [];
  /** When the game shows the damage, if not at the first hit. */
  beats?: number[];
  readonly lamps: Lamp[] = [];
  /** What happens to the caster's or the target's body (vanishing, being thrown, changing form). */
  actor?: (t: number) => ActorState; victim?: (t: number) => ActorState;
  /** When the last light is out. */
  end: number;
  readonly r: () => number;
  private readonly parts: Part[] = [];
  private grains: Grain[] = [];
  private sealed = false;
  constructor(readonly cast: Cast, private seed = 1) { this.r = random(seed * 7919 + 13); this.end = cast.seconds; }

  private next(): number { return (this.seed = (this.seed * 16807 + 11) % 2147483647) % 97 / 7; }
  private add(part: Part): void { this.parts.push(part); this.group.add(part.object); }
  lasts(t: number): void { this.end = Math.max(this.end, t); }
  between(a: number, b: number): number { return a + (b - a) * this.r(); }
  /** A random direction; `flat` squeezes it toward the ground plane. */
  way(flat = 1): V3 { const a = this.r() * Math.PI * 2, y = this.r() * 2 - 1, s = Math.sqrt(1 - y * y); return v3(Math.cos(a) * s, y * flat, Math.sin(a) * s).normalize(); }

  grain(g: Partial<Omit<Grain, 'tone' | 'fade'>> & { born: number; life: number; pos: V3; size: number; tone: Tone; fade?: Tone; power?: number }): void {
    const tone = shade(g.tone, g.power ?? 1);
    this.grains.push({ vel: v3(), grow: g.size * .4, cell: CELL.glow, cover: .12, stretch: 0, rise: .12, die: 1, angle: this.r() * 6.283, spin: 0, swirl: 0, mid: v3(), gravity: 0, drag: 0, ease: 1, wander: 0, twinkle: false, ...g, tone, fade: g.fade === undefined ? tone.clone() : shade(g.fade, g.power ?? 1) });
    this.lasts(g.born + g.life);
  }
  ribbon(spec: RibbonSpec): void { this.add(new Ribbon(spec, this.next())); }
  sweep(spec: SweepSpec): void { this.add(new Sweep(spec, this.next())); this.lasts(spec.to + (spec.fade ?? .2)); }
  /** Something already built (a summoned figure): shown and moved by `place`. */
  prop(object: THREE.Object3D, place: (t: number, o: THREE.Object3D) => void, dispose: () => void): void { this.add({ object, update: (t) => place(t, object), dispose }); }
  flat(spec: FlatSpec & { seed?: number }): void { this.add(new Flat(spec, spec.seed ?? this.next())); }
  body(spec: BodySpec): void { this.add(new Body(spec, this.next())); }
  column(spec: ColumnSpec): void { this.add(new Column(spec, this.next())); }
  hand(spec: HandSpec): void { this.add(new Hand(spec, this.next())); }
  solid(spec: SolidSpec): void { this.add(new Solid(spec, this.next())); }
  pieces(n: number, make: (i: number) => Partial<Piece> & { born: number; life: number; pos: V3 }, spec: PiecesSpec): void {
    this.add(new Pieces(Array.from({ length: n }, (_, i) => { const p = make(i); this.lasts(p.born + p.life); return { vel: v3(), size: v3(.05, .12, .05), axis: this.way(), spin: this.between(3, 14), gravity: 9, drag: 0, swirl: 0, mid: v3(), start: new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), this.way()), ...p }; }), spec, this.next()));
  }
  lamp(at: Lamp['at'], tone: Tone, power: (t: number) => number, reach = 5): void { this.lamps.push({ at, tone, power, reach }); }

  // ---- things many spells share

  /** Quick hot flash: a glow, a bright heart and a flare. */
  flash(born: number, pos: V3, size: number, p: Palette, life = .28, flare: number = CELL.star): void {
    this.grain({ born, life: life * 1.4, pos, size: size * 1.6, grow: size * 2.2, tone: p.main, fade: p.deep, power: .9, rise: .08, die: 2 });
    this.grain({ born, life, pos, size: size * .8, grow: size * .5, tone: p.core, fade: p.main, power: 1.6, rise: .05, die: 1.5 });
    this.grain({ born, life: life * .9, pos, size: size * 1.1, grow: size * 2.8, tone: p.core, fade: p.main, power: 1.1, cell: flare, rise: .1, die: 1.6, angle: this.between(-.25, .25) });
  }
  sparks(born: number, pos: V3, few: number, speed: number, p: Palette, o: { along?: V3; spread?: number; gravity?: number; size?: number; life?: number; over?: number; drag?: number; cover?: number } = {}): void {
    const n = Math.round(few * 1.5);
    for (let i = 0; i < n; i++) {
      const way = this.way(); if (o.along) way.multiplyScalar(o.spread ?? .8).add(o.along); else if (way.y < 0) way.y *= -.4;
      const life = (o.life ?? .6) * this.between(.4, 1.2), size = (o.size ?? .045) * 2 * this.between(.6, 1.5);
      this.grain({ born: born + this.r() * (o.over ?? .03), life, pos: pos.clone().addScaledVector(way, this.r() * .06), vel: way.normalize().multiplyScalar(speed * this.between(.35, 1.1)), size, grow: size * .3, tone: p.spark ?? p.core, fade: p.main, power: 1.6, cell: CELL.streak, stretch: .32, rise: .02, die: 1.1, gravity: o.gravity ?? 5, drag: o.drag ?? 2.6, cover: o.cover ?? .25 });
    }
  }
  motes(born: number, n: number, from: () => V3, p: Palette, o: { vel?: () => V3; size?: number; life?: number; over?: number; cells?: readonly number[]; wander?: number; power?: number; swirl?: number; mid?: V3; cover?: number; drag?: number; gravity?: number; twinkle?: boolean } = {}): void {
    const cells = o.cells ?? p.cells ?? [CELL.spark, CELL.spark, CELL.glow];
    for (let i = 0; i < n; i++) {
      const size = (o.size ?? .07) * 1.9 * this.between(.45, 1.5);
      this.grain({ born: born + this.r() * (o.over ?? .1), life: (o.life ?? 1) * this.between(.6, 1.3), pos: from(), vel: o.vel ? o.vel() : v3(this.between(-.1, .1), this.between(.15, .6), this.between(-.1, .1)), size, grow: size * .5, tone: p.core, fade: p.main, power: o.power ?? 1.3, cell: cells[Math.floor(this.r() * cells.length)]!, rise: .15, die: 1.2, wander: o.wander ?? .07, swirl: o.swirl ?? 0, mid: o.mid ?? v3(), drag: o.drag ?? .9, gravity: o.gravity ?? 0, angle: this.between(-.5, .5), spin: this.between(-1.2, 1.2), cover: o.cover ?? .2, twinkle: o.twinkle ?? true });
    }
  }
  /** Light streaming in to a point that may be moving. */
  gather(from: number, to: number, n: number, where: (t: number) => V3, radius: number, p: Palette, o: { size?: number; cells?: readonly number[]; swirl?: number; flat?: number; streak?: boolean } = {}): void {
    for (let i = 0; i < n; i++) {
      const born = mix(from, to - .16, Math.pow(this.r(), .8)), life = Math.min(to - born, this.between(.26, .6)), goal = where(born + life), way = this.way(o.flat ?? 1), size = (o.size ?? .05) * 2 * this.between(.6, 1.5), pos = goal.clone().addScaledVector(way, radius * this.between(.5, 1.15)); pos.y = Math.max(.03, pos.y);
      const cells = o.cells ?? [CELL.spark];
      this.grain({ born, life, pos, vel: goal.clone().sub(pos).divideScalar(life), ease: 2.2, size, grow: size * .35, tone: p.main, fade: p.core, power: 1.5, cell: o.streak === false ? cells[i % cells.length]! : i % 3 ? CELL.streak : cells[i % cells.length]!, stretch: o.streak !== false && i % 3 ? .2 : 0, rise: .3, die: .25, swirl: 0 });
    }
  }
  smoke(born: number, n: number, from: () => V3, tone: Tone, o: { size?: number; grow?: number; vel?: () => V3; life?: number; cover?: number; over?: number; drag?: number; fade?: Tone } = {}): void {
    for (let i = 0; i < n; i++) { const size = (o.size ?? .3) * this.between(.7, 1.3); this.grain({ born: born + this.r() * (o.over ?? .08), life: (o.life ?? .9) * this.between(.7, 1.3), pos: from(), vel: o.vel ? o.vel() : this.way().multiplyScalar(.5), size, grow: size * (o.grow ?? 2.6), tone, fade: o.fade ?? tone, power: this.between(.75, 1.15), cell: this.r() > .5 ? CELL.smoke : CELL.puff, cover: o.cover ?? .6, rise: .14, die: 1.6, spin: this.between(-.7, .7), drag: o.drag ?? 2.2 }); }
  }
  /** Crumbs of light left along a path: `where` gets 0 … 1 and answers with a time and a place. */
  scatter(n: number, where: (k: number) => [number, V3], p?: Palette, o: { size?: number; cell?: number; life?: number; cover?: number; drop?: number } = {}): void {
    const tone = p ?? { core: 0xffffff, main: 0x9fb4ff, deep: 0, smoke: 0 };
    for (let i = 0; i < n; i++) { const [born, pos] = where((i + this.r()) / n), size = (o.size ?? .07) * 1.9 * this.between(.5, 1.4); this.grain({ born, life: (o.life ?? .6) * this.between(.6, 1.4), pos, vel: this.way().multiplyScalar(.28), drag: 1.5, gravity: o.drop ?? .5, size, grow: size * .3, tone: tone.core, fade: tone.main, power: 1.4, cell: o.cell ?? (i % 4 ? CELL.spark : tone.cells?.[i % tone.cells.length] ?? CELL.spark), rise: .05, die: 1.3, twinkle: true, cover: o.cover ?? .2, spin: this.between(-2, 2) }); }
  }
  /** How high the floor is at a place: the target may stand higher or lower. */
  level(at: V3): number { const { target } = this.cast; return Math.hypot(at.x - target.x, at.z - target.z) < 1 ? target.y : 0; }
  /** A whole blow: flash, sparks, motes, smoke, a ring of air and the light it throws on the floor. */
  blow(t: number, pos: V3, size: number, p: Palette, o: { along?: V3; ground?: boolean; cracks?: boolean; sparks?: number; smoke?: number; lamp?: number } = {}): void {
    this.flash(t, pos, size, p);
    this.sparks(t, pos, Math.round((o.sparks ?? 46) * Math.min(1.6, size)), 4.6 * size, p, o.along ? { along: o.along, spread: 1 } : {});
    this.motes(t, Math.round(20 * size), () => pos.clone().addScaledVector(this.way(), size * .3), p, { vel: () => this.way().multiplyScalar(1.3 * size).add(v3(0, .4, 0)), drag: 2.4 });
    this.smoke(t, Math.round((o.smoke ?? 9) * size), () => pos.clone().addScaledVector(this.way(), size * .16), p.smoke, { size: size * .32, vel: () => this.way().multiplyScalar(1.1 * size) });
    this.flat({ look: 'shock', a: p.core, b: p.main, at: pos, size: size * 1.15, face: 'camera', reveal: (x) => easeOut((x - t) / .42), glow: (x) => x < t ? 0 : 1.05 * (1 - ramp(x, t + .08, t + .46)) });
    if (o.ground !== false) {
      const floor = v3(pos.x, this.level(pos) + .02, pos.z);
      this.flat({ look: 'glow', a: p.main, b: p.deep, at: floor, size: size * 1.9, glow: (x) => x < t ? 0 : 1.15 * (1 - ramp(x, t, t + .75)) });
      this.flat({ look: 'shock', a: p.core, b: p.main, at: floor, size: size * 1.9, reveal: (x) => easeOut((x - t) / .6), glow: (x) => x < t ? 0 : .8 * (1 - ramp(x, t + .1, t + .62)) });
    }
    if (o.cracks) { this.flat({ look: 'cracks', a: p.core, b: p.main, cover: .85, at: v3(pos.x, this.level(pos) + .012, pos.z), size: size * 1.25, reveal: (x) => easeOut((x - t) / .2) * 1.15, glow: (x) => x < t ? 0 : 1.2 * (1 - ramp(x, t + .4, t + 1.5)) }); this.lasts(t + 1.5); }
    this.lamp(pos, p.main, (x) => x < t ? 0 : (o.lamp ?? 1) * Math.exp(-(x - t) * 6.5)); this.lasts(t + .8);
  }
  /** Lightning with side branches. */
  bolt(a: (t: number) => V3, b: (t: number) => V3, from: number, to: number, width: number, p: Palette, o: { size?: number; branches?: number; rate?: number } = {}): void {
    const seed = this.next() + 1, rate = o.rate ?? 24, size = o.size ?? .34;
    const glow = (t: number): number => t < from || t > to ? 0 : (.72 + .5 * Math.abs(noiseLine(t * 21, seed))) * (1 - ramp(t, to - (to - from) * .45, to)) * 1.15;
    const main = zigzag(a, b, seed, size, rate);
    this.ribbon({ look: 'bolt', n: 65, a: p.core, b: p.main, path: main, width: () => width, glow, cover: .5 });
    this.ribbon({ look: 'bolt', n: 49, a: p.main, b: p.deep, path: zigzag(a, b, seed + 3, size * 1.5, rate * .8), width: () => width * .5, glow: (t) => glow(t) * .7 });
    for (let k = 0; k < (o.branches ?? 4); k++) {
      const root = this.between(.12, .8), reach = this.between(.16, .36), off = this.way();
      const start = (t: number): V3 => main(root, t), tip = (t: number): V3 => { const p0 = main(root, t), way = b(t).sub(a(t)); return p0.addScaledVector(way, reach).addScaledVector(off, way.length() * reach * .75); };
      this.ribbon({ look: 'bolt', n: 25, a: p.core, b: p.main, path: zigzag(start, tip, seed + 11 + k, size * 1.1, rate), width: (u) => width * .5 * (1 - u * .8), glow: (t) => glow(t) * .75 });
    }
    this.lamp((t) => a(t).lerp(b(t), .6), p.main, (t) => glow(t) * .9); this.lasts(to);
  }
  /** A trail that follows something. `length` is in seconds. */
  trail(where: (t: number) => V3, from: number, to: number, width: number, a: Tone, b: Tone, o: { length?: number; look?: RibbonLook; glow?: number; fade?: number; cover?: number; n?: number; offset?: (u: number, t: number) => V3 } = {}): void {
    const length = o.length ?? .3, fade = o.fade ?? .3;
    this.ribbon({
      look: o.look ?? 'trail', n: o.n ?? 36, a, b, cover: o.cover ?? .22, repeat: 1,
      path: (u, t) => { const p = where(Math.max(from, Math.min(to, t) - u * length)); return o.offset ? p.add(o.offset(u, t)) : p; },
      width: (u) => width * (1 - u * .75), glow: (t) => t < from ? 0 : (o.glow ?? 1) * ramp(t, from, from + .06) * (1 - ramp(t, to, to + fade)),
    });
    this.lasts(to + fade);
  }

  /** A trail behind a body that the game moves: nobody knows yet when it will stop. */
  follow(where: (t: number) => V3, until: () => number, width: number, a: Tone, b: Tone, o: { look?: RibbonLook; length?: number; glow?: number } = {}): void {
    const length = o.length ?? .3;
    this.ribbon({ look: o.look ?? 'trail', n: 36, a, b, cover: .22, repeat: 1, path: (u, t) => where(Math.min(t, until()) - u * length), width: (u) => width * (1 - u * .75), glow: (t) => (o.glow ?? 1) * ramp(t, 0, .1) * (1 - ramp(t, until(), until() + .3)) });
  }

  /** Everything is drawn as it is at `time`. */
  update(time: number, clock = time): boolean {
    if (!this.sealed) { this.sealed = true; if (this.grains.length) this.add(new Sprites(this.grains)); this.grains = []; }
    for (const part of this.parts) part.update(time, clock);
    return time < this.end;
  }
  dispose(): void { this.group.removeFromParent(); for (const part of this.parts) part.dispose(); this.parts.length = 0; }
}

/** Straight flight with an arc and a side curve: 0 at the hand, 1 at the goal. */
export const flight = (a: V3, b: V3, lift = 0, bend = 0) => (k: number): V3 => {
  const side = b.clone().sub(a).cross(v3(0, 1, 0)).normalize(), bow = Math.sin(clamp01(k) * Math.PI);
  return a.clone().lerp(b, k).addScaledVector(side, bow * bend).add(v3(0, bow * lift, 0));
};
/** Joins boxes, tubes … into one geometry, each in its own colour. */
export function join(list: readonly (readonly [THREE.BufferGeometry, number])[]): THREE.BufferGeometry {
  const pos: number[] = [], normal: number[] = [], uv: number[] = [], color: number[] = [];
  for (const [source, tone] of list) {
    const g = source.index ? source.toNonIndexed() : source, c = shade(tone), n = g.getAttribute('position').count;
    for (let i = 0; i < n; i++) { const p = g.getAttribute('position'), q = g.getAttribute('normal'), w = g.getAttribute('uv'); pos.push(p.getX(i), p.getY(i), p.getZ(i)); normal.push(q.getX(i), q.getY(i), q.getZ(i)); uv.push(w ? w.getX(i) : 0, w ? w.getY(i) : 0); color.push(c.r, c.g, c.b); }
    g.dispose(); source.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); out.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return out;
}
