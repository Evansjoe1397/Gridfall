import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { glowMaterial } from './kazkaSpells.ts';

/** The ground splits, the coffin bursts out of it, crashes down and lets its dead breathe. */
export const TOMB_EMERGENCE_MS = 2300;
const BURST_MS = 420;
const PEAK_MS = 880;
const DROP_MS = 1010;
const SLAM_MS = 1190;
const LID_OPEN_MS = 1330;
const LID_WIDE_MS = 1580;
const LID_SLAM_MS = 1830;
const DEPTH = 2.8;
const PEAK_HEIGHT = .66;
const LID_ANGLE = -1.05;
/** Wide enough for Wreckna himself. */
const GATE_ANGLE = -1.95;
/** Matches HINGE in scripts/wreckna/tomb.py. */
const HINGE = new THREE.Vector3(-.5, 0, .15);
/** Tombs in the open keep to the grid, but not perfectly. */
const LOOSE_ANGLE = THREE.MathUtils.degToRad(15);
const WITCHFIRE = 0x4cbcff;
/** How each damaged coffin leans. Rubble stays level on the ground. Matches VARIANTS in scripts/wreckna/ruin.py. */
const LEANS = [[0, 0], [-.02, -.055], [0, .055], [.02, -.145]];
export const TOMB_DAMAGE_VARIANTS = LEANS.length - 1;
const HIT_MS = 720;
const CHIPS = 30;
const DUST = 12;
const CLODS = 88;
const PUFFS = 28;
const SOULS = 6;

type Emergence = {
  startedAt: number;
  effects: THREE.Group;
  cracks: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  clods: THREE.InstancedMesh; puffs: THREE.InstancedMesh; souls: THREE.InstancedMesh;
  fade: THREE.InstancedBufferAttribute;
};
type Model = { gltf: GLTF; lid: THREE.Group; earth: THREE.Object3D; soulfire: THREE.MeshStandardMaterial[]; paints: Map<THREE.Material, THREE.MeshStandardMaterial> };
type Hit = { startedAt: number; effects: THREE.Group; chips: THREE.InstancedMesh; dust: THREE.InstancedMesh; fade: THREE.InstancedBufferAttribute };
type TombState = { facing: number; coffin: THREE.Group; lean: THREE.Group; damage: number; model?: Model; floor: { value: number }; emergence?: Emergence; hit?: Hit;
  gate?: { open: number; jolt: number; flare: number } };
const tombs = new WeakMap<THREE.Object3D, TombState>();
/** Set once loaded, so later Tombs are complete from their first frame. */
const loaded = new WeakMap<Promise<GLTF>, GLTF>();
export async function primeTombModel(asset: Promise<GLTF>) { loaded.set(asset, await asset); }
export function loadedTombModel(asset: Promise<GLTF>) { return loaded.get(asset); }

let soul: THREE.BufferGeometry | undefined;
/** A private copy of the skull that travels between coffins, facing +Z. */
export function tombSoulGeometry() { return soul?.clone() ?? new THREE.SphereGeometry(.2, 18, 14); }

function captureSoul(mesh: THREE.Object3D) {
  if (soul || !(mesh instanceof THREE.Mesh)) return;
  // The packed model stores quantized integers under a node transform; effects want plain metres.
  const source = mesh.geometry as THREE.BufferGeometry, position = source.getAttribute('position'), normal = source.getAttribute('normal');
  const points = new Float32Array(position.count * 3), normals = new Float32Array(position.count * 3), turn = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  const vector = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    vector.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).toArray(points, i * 3);
    vector.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize().toArray(normals, i * 3);
  }
  soul = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(points, 3)).setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  if (source.index) soul.setIndex(source.index.clone());
}

/** Yaw of the lid: back against a neighboring wall, otherwise in a random
 * direction. The id seeds the choice, so both players and a reconnect agree. */
export function tombFacing(id: string, isWall: (dx: number, dy: number) => boolean) {
  let seed = 2166136261;
  for (let i = 0; i < id.length; i++) seed = Math.imul(seed ^ id.charCodeAt(i), 16777619);
  const random = () => {
    seed = seed + 0x6d2b79f5 | 0;
    let value = Math.imul(seed ^ seed >>> 15, 1 | seed);
    value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value;
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
  const sides = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const walls = sides.filter(([dx, dy]) => isWall(dx, dy));
  const choices = walls.length ? walls : sides;
  const [dx, dy] = choices[Math.floor(random() * choices.length)];
  return Math.atan2(-dx, -dy) + (walls.length ? 0 : (random() * 2 - 1) * LOOSE_ANGLE);
}

/** Everything below the tile is discarded. Unlike lowering the whole model alone, this never
 * shows it under the edge of a raised tile, and every Tomb always uses the same programs. */
function grounded(source: THREE.MeshStandardMaterial, floor: { value: number }) {
  const material = source.clone();
  material.onBeforeCompile = shader => {
    shader.uniforms.tombFloor = floor;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vTombHeight;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvTombHeight = (modelMatrix * vec4(transformed, 1.0)).y;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float tombFloor; varying float vTombHeight;')
      .replace('#include <clipping_planes_fragment>', 'if (vTombHeight < tombFloor) discard;\n#include <clipping_planes_fragment>')
      // The coffin's inner light deepens toward its walls.
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)\n  totalEmissiveRadiance *= vColor.rgb * 1.35;\n#endif');
  };
  material.customProgramCacheKey = () => 'wreckna-tomb-v1';
  return material;
}

function tombPart(gltf: GLTF, name: string) {
  const found = gltf.scene.getObjectByName(name);
  if (!found) throw new Error(`The Tomb is missing ${name}`);
  return found;
}

/** A copy of one part in this Tomb's own materials. */
function painted(state: TombState, source: string, name: string) {
  const { gltf, paints, soulfire } = state.model!, copy = tombPart(gltf, source).clone(true);
  copy.name = name;
  copy.traverse(part => {
    if (!(part instanceof THREE.Mesh)) return;
    const original = part.material as THREE.MeshStandardMaterial;
    let paint = paints.get(original);
    if (!paint) {
      paint = grounded(original, state.floor);
      paints.set(original, paint);
      if (original.name === 'Tomb soulfire') soulfire.push(paint);
    }
    part.material = paint;
    part.castShadow = part.receiveShadow = original.name !== 'Tomb soulfire';
  });
  return copy;
}

/** Swap timber for the healthy coffin or one of the damaged ones. Geometry is shared and materials are kept. */
function showTombStage(state: TombState) {
  const { lid, earth } = state.model!, stage = state.damage || '';
  for (const parent of [state.lean, lid, earth]) for (const child of [...parent.children]) if (/^Tomb(Body|LidPanel|Rubble)$/.test(child.name)) child.removeFromParent();
  const top = painted(state, `TombLid${stage}`, 'TombLidPanel');
  top.position.sub(HINGE);
  lid.add(top);
  state.lean.add(painted(state, `TombCoffin${stage}`, 'TombBody'));
  if (stage) earth.add(painted(state, `TombRubble${stage}`, 'TombRubble'));
  const [x, z] = LEANS[state.damage];
  state.lean.rotation.set(x, 0, z);
}

/** The id picks the variant, so every player sees the same damage. */
export function tombDamageVariant(id: string) {
  let seed = 2166136261;
  for (let i = 0; i < id.length; i++) seed = Math.imul(seed ^ id.charCodeAt(i), 16777619);
  // Consecutive Tombs take turns, so neighbors rarely break in the same way.
  const number = Number(/(\d+)$/.exec(id)?.[1] ?? NaN);
  return (Number.isFinite(number) ? number : seed >>> 0) % TOMB_DAMAGE_VARIANTS + 1;
}

/** Pass `hitAt` when the damage lands now: the coffin jolts and sheds splinters. Undo restores the healthy coffin. */
export function setTombDamage(root: THREE.Object3D, damaged: boolean, id: string, hitAt?: number) {
  const state = tombs.get(root), damage = damaged ? tombDamageVariant(id) : 0;
  if (!state || state.damage === damage) return;
  state.damage = damage;
  if (state.model) showTombStage(state);
  if (root.userData.objectId) root.traverse(child => { child.userData.objectId = root.userData.objectId; });
  finishHit(state);
  if (damaged && hitAt !== undefined) startHit(root, state, hitAt);
}
export function tombDamage(root: THREE.Object3D) { return tombs.get(root)?.damage ?? 0; }
/** World pose of the coffin, including its lean and any jolt. */
export function tombPose(root: THREE.Object3D, out: THREE.Matrix4) {
  const lean = tombs.get(root)?.lean;
  if (!lean) return out.copy(root.matrixWorld);
  lean.updateWorldMatrix(true, false);
  return out.copy(lean.matrixWorld);
}
/** Whether the coffin still has to land. */
export function tombRising(root: THREE.Object3D, time: number) {
  const emergence = tombs.get(root)?.emergence;
  return Boolean(emergence && time - emergence.startedAt < SLAM_MS);
}

/** Purely visual coffin. The caller owns the root, its position and disposal. */
export function addTombCoffin(root: THREE.Group, facing: number, asset: Promise<GLTF>, track: (pending: Promise<void>) => void = () => {}) {
  const coffin = new THREE.Group(), lean = new THREE.Group();
  coffin.name = 'TombCoffin';
  coffin.rotation.y = facing;
  lean.name = 'TombLean';
  coffin.add(lean);
  root.add(coffin);
  const state: TombState = { facing, coffin, lean, damage: 0, floor: { value: -1e6 } };
  tombs.set(root, state);
  const attach = (gltf: GLTF) => {
    if (coffin.parent !== root) return; // The Tomb was removed while its model was loading.
    gltf.scene.updateMatrixWorld(true);
    captureSoul(tombPart(gltf, 'TombSoul'));
    const lid = new THREE.Group(), ground = new THREE.Group();
    lid.name = 'TombLid'; ground.name = 'TombEarth';
    lid.position.copy(HINGE);
    ground.rotation.y = facing;
    root.add(ground);
    state.model = { gltf, lid, earth: ground, soulfire: [], paints: new Map() };
    lean.add(lid);
    ground.add(painted(state, 'TombEarth', 'TombSoil'));
    showTombStage(state);
    if (state.emergence) ground.scale.setScalar(.001);
  };
  const ready = loaded.get(asset);
  if (ready) attach(ready);
  else track(asset.then(gltf => { loaded.set(asset, gltf); attach(gltf); }));
}

const noise = `float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;

/** Fissures race outward, leak witchfire and go dark once the ground has given way. */
function crackMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { spread: { value: 0 }, heat: { value: 0 }, alpha: { value: 0 }, tint: { value: new THREE.Color(WITCHFIRE) } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec2 p; void main() { p = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float spread, heat, alpha; uniform vec3 tint; varying vec2 p; ${noise}
      void main() { float r = length(p), a = atan(p.y, p.x);
        float wander = (noise(p * 5.0 + 3.0) - 0.5) * 0.9 + (noise(p * 13.0) - 0.5) * 0.35;
        float cell = (a / 6.2831853) * 9.0 + wander, id = mod(floor(cell + 0.5), 9.0);
        float reach = spread * (0.62 + 0.38 * hash(vec2(id, 4.0)));
        float width = 0.055 * (1.0 - smoothstep(0.0, max(reach, 0.01), r));
        float gap = abs(fract(cell + 0.5) - 0.5) * r * 0.70;
        float ringGap = abs(r - 0.44 - 0.10 * (noise(p * 4.0 + 9.0) - 0.5));
        float crack = max(1.0 - smoothstep(width * 0.5, width + 0.012, gap), (1.0 - smoothstep(0.008, 0.026, ringGap)) * smoothstep(0.45, 0.60, spread));
        crack *= step(r, reach);
        float glow = exp(-gap * 16.0) * (1.0 - smoothstep(reach * 0.6, max(reach, 0.01), r)) * heat;
        gl_FragColor = vec4(mix(vec3(0.025, 0.018, 0.016), tint * 1.5 + 0.25, crack * heat) * max(crack, 0.001) + tint * glow * (1.0 - crack), max(crack, glow * 0.75) * alpha * (1.0 - smoothstep(0.90, 1.0, r)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

function dustMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } }, transparent: true, depthWrite: false,
    vertexShader: `attribute float fade; varying float vFade; varying vec3 vN, vV, vP;
      void main() { vFade = fade; vP = position; vec4 v = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        vN = normalMatrix * mat3(instanceMatrix) * normal; vV = -v.xyz; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform float time; varying float vFade; varying vec3 vN, vV, vP; ${noise}
      void main() { float facing = abs(dot(normalize(vN), normalize(vV)));
        float cloud = noise(vP.xy * 2.6 + vP.z * 2.0 + time) * 0.6 + noise(vP.zx * 6.0 - time * 1.4) * 0.4;
        gl_FragColor = vec4(mix(vec3(0.17, 0.13, 0.10), vec3(0.42, 0.36, 0.30), cloud), pow(facing, 3.2) * smoothstep(0.22, 0.80, cloud) * vFade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Repeatable scatter: no state to keep, so a stalled frame can never misplace a clod. */
const scatter = (i: number, salt: number) => { const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453; return x - Math.floor(x); };

function lump() {
  const geometry = new THREE.IcosahedronGeometry(1, 1), position = geometry.getAttribute('position');
  const point = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    const swell = 1 + .26 * Math.sin(point.x * 3.1 + point.y * 2.3) * Math.cos(point.z * 2.7 - point.x);
    position.setXYZ(i, point.x * swell, point.y * swell * .82, point.z * swell);
  }
  geometry.computeVertexNormals();
  return geometry;
}

const TIMBER = [0x3b2a3c, 0x2c2030, 0xb98a5c, 0x8f6a45];
function startHit(root: THREE.Object3D, state: TombState, startedAt: number) {
  const effects = new THREE.Group();
  effects.name = 'TombHit';
  const chips = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .16, .34), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, flatShading: true }), CHIPS);
  for (let i = 0; i < CHIPS; i++) chips.setColorAt(i, new THREE.Color(TIMBER[i % TIMBER.length]));
  chips.castShadow = true;
  const cloud = new THREE.IcosahedronGeometry(1, 2), fade = new THREE.InstancedBufferAttribute(new Float32Array(DUST), 1);
  cloud.setAttribute('fade', fade);
  const dust = new THREE.InstancedMesh(cloud, dustMaterial(), DUST);
  for (const mesh of [chips, dust]) {
    mesh.raycast = () => {};
    mesh.frustumCulled = false;
    effects.add(mesh);
  }
  root.add(effects);
  state.hit = { startedAt, effects, chips, dust, fade };
  updateHit(state, startedAt);
}

function finishHit(state: TombState) {
  const hit = state.hit;
  if (!hit) return;
  hit.effects.removeFromParent();
  for (const mesh of [hit.chips, hit.dust]) { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); mesh.dispose(); }
  state.hit = undefined;
  if (!state.emergence && !state.gate) state.coffin.rotation.set(0, state.facing, 0);
}

function updateHit(state: TombState, time: number) {
  const hit = state.hit!, age = Math.max(0, time - hit.startedAt), t = age / 1000;
  if (age >= HIT_MS) { finishHit(state); return; }
  if (!state.emergence && !state.gate) {
    const jolt = Math.exp(-age / 150);
    state.coffin.rotation.set(Math.cos(age * .045) * .05 * jolt, state.facing, Math.sin(age * .040) * .10 * jolt);
  }
  // Most splinters leave the side that gave way.
  const breach = state.facing + [0, .6, 0, Math.PI / 2][state.damage], height = [1.2, 2.0, .8, 1.15][state.damage];
  for (let i = 0; i < CHIPS; i++) {
    const angle = breach + (scatter(i, 21) - .5) * 3.4, out = .7 + 1.5 * scatter(i, 22), up = .4 + 2.6 * scatter(i, 23);
    const y = height + (scatter(i, 24) - .5) * .8 + up * t - 5.4 * t * t, size = .05 + .11 * scatter(i, 25) ** 2;
    node.position.set(Math.sin(angle) * (.30 + out * t), Math.max(.05, y), Math.cos(angle) * (.30 + out * t));
    node.rotation.set(i + t * 9 * scatter(i, 26), i * 2 + t * 7, t * 11 * (scatter(i, 27) - .5));
    node.scale.setScalar(size * (1 - THREE.MathUtils.smoothstep(age, HIT_MS * .6, HIT_MS)));
    node.updateMatrix();
    hit.chips.setMatrixAt(i, node.matrix);
  }
  hit.chips.instanceMatrix.needsUpdate = true;
  (hit.dust.material as THREE.ShaderMaterial).uniforms.time.value = t;
  for (let i = 0; i < DUST; i++) {
    const u = THREE.MathUtils.clamp((age - 50 * scatter(i, 28)) / 620, 0, 1), eased = 1 - (1 - u) ** 3, angle = breach + (scatter(i, 29) - .5) * 3;
    node.position.set(Math.sin(angle) * (.25 + eased * .45), height - .3 + .6 * scatter(i, 30) + eased * .25, Math.cos(angle) * (.25 + eased * .45));
    node.rotation.set(0, angle, u);
    node.scale.setScalar(u > 0 && u < 1 ? .12 + eased * .26 : 0);
    node.updateMatrix();
    hit.dust.setMatrixAt(i, node.matrix);
    hit.fade.setX(i, .6 * Math.min(1, u * 9) * (1 - u) ** 1.4);
  }
  hit.dust.instanceMatrix.needsUpdate = hit.fade.needsUpdate = true;
}

export function startTombEmergence(root: THREE.Object3D, startedAt: number) {
  const state = tombs.get(root);
  if (!state) return;
  finishTombEmergence(root);
  const effects = new THREE.Group();
  effects.name = 'TombEmergence';
  const cracks = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.5).rotateX(-Math.PI / 2), crackMaterial());
  cracks.position.y = .035;
  const clods = new THREE.InstancedMesh(lump(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), CLODS);
  const tone = new THREE.Color();
  for (let i = 0; i < CLODS; i++) {
    // Mostly wet soil, with broken paving mixed in.
    if (i % 5 === 0) tone.setHex(0x6d6b73); else tone.setHex(0x4a3424);
    clods.setColorAt(i, tone.multiplyScalar(.7 + .7 * scatter(i, 1)));
  }
  clods.castShadow = true;
  const dust = new THREE.IcosahedronGeometry(1, 2), fade = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS), 1);
  dust.setAttribute('fade', fade);
  const puffs = new THREE.InstancedMesh(dust, dustMaterial(), PUFFS);
  const souls = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 8).scale(.6, 1.9, .6), glowMaterial(WITCHFIRE, 1, new THREE.Color(.7, .95, 1)), SOULS);
  for (const mesh of [cracks, clods, puffs, souls]) {
    mesh.raycast = () => {};
    mesh.frustumCulled = false;
    effects.add(mesh);
  }
  root.add(effects);
  state.emergence = { startedAt, effects, cracks, clods, puffs, souls, fade };
  updateTombCoffin(root, startedAt);
}

/** Direction the lid faces, in world space. */
export function tombFront(root: THREE.Object3D, out: THREE.Vector3) {
  const yaw = root.rotation.y + (tombs.get(root)?.facing ?? 0);
  return out.set(Math.sin(yaw), 0, Math.cos(yaw));
}

/** Hold the lid of a finished coffin open for a passage; all zeroes hand it back. */
export function setTombGate(root: THREE.Object3D, open: number, jolt: number, flare: number) {
  const state = tombs.get(root);
  if (!state) return;
  state.gate = open || jolt || flare ? { open, jolt, flare } : undefined;
  if (state.emergence) return;
  if (state.model) state.model.lid.rotation.y = GATE_ANGLE * open;
  state.coffin.rotation.set(0, state.facing, 0);
  state.coffin.position.y = 0;
}

/** Show the finished coffin at once, for example when it is pushed or broken. */
export function finishTombEmergence(root: THREE.Object3D) {
  const state = tombs.get(root), emergence = state?.emergence;
  if (!state || !emergence) return;
  emergence.effects.removeFromParent();
  for (const mesh of [emergence.cracks, emergence.clods, emergence.puffs, emergence.souls]) {
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
    if (mesh instanceof THREE.InstancedMesh) mesh.dispose();
  }
  state.coffin.position.set(0, 0, 0);
  state.coffin.rotation.set(0, state.facing, 0);
  state.coffin.scale.setScalar(1);
  state.floor.value = -1e6;
  if (state.model) {
    state.model.lid.rotation.y = 0;
    state.model.earth.scale.setScalar(1);
  }
  state.emergence = undefined;
}

const { smoothstep, clamp } = THREE.MathUtils;
const node = new THREE.Object3D(), world = new THREE.Vector3();

export function updateTombCoffin(root: THREE.Object3D, time: number) {
  const state = tombs.get(root);
  if (!state) return;
  const emergence = state.emergence;
  const age = emergence ? Math.max(0, time - emergence.startedAt) : Infinity;
  if (emergence && age >= TOMB_EMERGENCE_MS) finishTombEmergence(root);
  // Eyes, gem and runes flare while the ritual runs, then breathe slowly.
  const gate = state.gate;
  // Light escaping from a damaged coffin gutters like a flame.
  const breath = state.damage ? 1.45 + Math.sin(time * .0031) * .25 + Math.sin(time * .017) * Math.sin(time * .0067) * .45 : 1.05 + Math.sin(time * .0022) * .30;
  const flare = age < TOMB_EMERGENCE_MS ? 2.2 : breath + 1.4 * (gate?.flare ?? 0) + (state.hit ? 1.6 * Math.exp(-Math.max(0, time - state.hit.startedAt) / 220) : 0);
  for (const paint of state.model?.soulfire ?? []) paint.emissiveIntensity = flare;
  if (state.hit) updateHit(state, time);
  if (gate && !state.emergence) {
    state.coffin.rotation.set(Math.cos(time * .047) * .030 * gate.jolt, state.facing, Math.sin(time * .055) * (.045 * gate.jolt + .006 * gate.open));
    state.coffin.position.y = Math.abs(Math.sin(time * .03)) * .05 * gate.jolt;
  }
  if (!emergence || !state.emergence) return;

  state.floor.value = root.getWorldPosition(world).y + .02;
  // Up like a cork, a moment's hang, then the full weight comes down.
  const rise = clamp((age - BURST_MS) / (PEAK_MS - BURST_MS), 0, 1), fall = clamp((age - DROP_MS) / (SLAM_MS - DROP_MS), 0, 1);
  const lift = 1 - (1 - rise) ** 3;
  const slam = age < SLAM_MS ? 0 : Math.exp(-(age - SLAM_MS) / 90), shut = age < LID_SLAM_MS ? 0 : Math.exp(-(age - LID_SLAM_MS) / 80);
  state.coffin.position.y = -DEPTH + (DEPTH + PEAK_HEIGHT) * lift - PEAK_HEIGHT * fall * fall + Math.abs(Math.sin((age - SLAM_MS) * .028)) * .07 * slam;
  state.coffin.rotation.set(
    .13 * Math.sin(lift * Math.PI) - .05 * (1 - fall) * rise + Math.cos(age * .05) * .02 * slam,
    state.facing - 2.4 * (1 - smoothstep(age, BURST_MS, DROP_MS)),
    .11 * Math.sin(rise * Math.PI * 1.5) * (1 - fall) + Math.sin((age - SLAM_MS) * .045) * .05 * slam + Math.sin((age - LID_SLAM_MS) * .05) * .025 * shut);
  const squash = Math.cos((age - SLAM_MS) * .030) * .06 * slam;
  state.coffin.scale.set(1 + squash * .6, 1 - squash, 1 + squash * .6);
  if (state.model) {
    const opened = smoothstep(age, LID_OPEN_MS, LID_WIDE_MS), closing = clamp((age - LID_WIDE_MS) / (LID_SLAM_MS - LID_WIDE_MS), 0, 1);
    state.model.lid.rotation.y = LID_ANGLE * opened * (1 - closing ** 3);
    // Soil heaps up around the hole and is packed down by the landing.
    const heap = smoothstep(age, BURST_MS - 60, BURST_MS + 260);
    state.model.earth.scale.set(Math.max(.001, .45 + .55 * heap), Math.max(.001, heap * (1 + .35 * Math.sin(heap * Math.PI) - .22 * slam)), Math.max(.001, .45 + .55 * heap));
  }

  const cracks = emergence.cracks.material.uniforms;
  cracks.spread.value = .35 * smoothstep(age, 0, BURST_MS * .8) + .75 * smoothstep(age, BURST_MS * .8, BURST_MS + 120);
  cracks.heat.value = smoothstep(age, 40, BURST_MS) * (1 - smoothstep(age, BURST_MS + 80, 1000)) + .8 * slam;
  cracks.alpha.value = smoothstep(age, 0, 90) * (1 - smoothstep(age, 1750, TOMB_EMERGENCE_MS));

  for (let i = 0; i < CLODS; i++) {
    // A tremble first, the eruption, soil shed in flight, and a last kick from the landing.
    const wave = i < 12 ? 0 : i < 62 ? 1 : i < 72 ? 2 : 3;
    const born = [60 + i * 25, BURST_MS - 10 + 130 * scatter(i, 2), PEAK_MS - 120 + 160 * scatter(i, 2), SLAM_MS + 20 * scatter(i, 2)][wave];
    const angle = i * 2.39996 + scatter(i, 3), out = [.18, .75, .25, 1.0][wave] * (.45 + .75 * scatter(i, 4)), up = [1.1, 5.4, .4, 2.2][wave] * (.55 + .45 * scatter(i, 5));
    const start = [.15, .10, 1.3 + .8 * scatter(i, 6), .06][wave], reach = [.35, .30, .42, .46][wave];
    const t = (age - born) / 1000, size = [.028, .085, .045, .050][wave] * (.45 + .85 * scatter(i, 7) ** 1.6);
    const gravity = 10.5, landing = (up + Math.sqrt(up * up + 2 * gravity * start)) / gravity;
    if (t < 0) node.scale.setScalar(0);
    else {
      const air = Math.min(t, landing), after = t - landing, hop = .22;
      const slide = out * (air + .22 * (1 - Math.exp(-Math.max(0, after) * 6)));
      let y = start + up * air - gravity * air * air / 2;
      if (after > 0) y = after < hop ? 4 * .09 * (after / hop) * (1 - after / hop) : 0;
      node.position.set(Math.cos(angle) * (reach + slide), Math.max(y, 0) + size * .45 + .03, Math.sin(angle) * (reach + slide));
      const spin = Math.min(t, landing + hop) * (5 + 9 * scatter(i, 8));
      node.rotation.set(spin + i, spin * .7, i);
      node.scale.setScalar(size * (1 - smoothstep(age, TOMB_EMERGENCE_MS - 380, TOMB_EMERGENCE_MS - 20)));
    }
    node.updateMatrix();
    emergence.clods.setMatrixAt(i, node.matrix);
  }
  emergence.clods.instanceMatrix.needsUpdate = true;

  (emergence.puffs.material as THREE.ShaderMaterial).uniforms.time.value = age / 1000;
  for (let i = 0; i < PUFFS; i++) {
    const landing = i >= PUFFS / 2, t = clamp((age - (landing ? SLAM_MS : BURST_MS) - 60 * scatter(i, 11)) / (landing ? 850 : 1000), 0, 1), eased = 1 - (1 - t) ** 3;
    const angle = i * 2.39996, column = !landing && i % 3 === 0;
    const reach = column ? .18 : .34 + eased * (landing ? .62 : .42);
    node.position.set(Math.cos(angle) * reach, .10 + eased * (column ? 1.5 : .30 + .25 * scatter(i, 12)), Math.sin(angle) * reach);
    node.rotation.set(0, angle, t * .8);
    node.scale.setScalar(t > 0 && t < 1 ? .16 + eased * (.30 + .16 * scatter(i, 13)) : 0);
    node.updateMatrix();
    emergence.puffs.setMatrixAt(i, node.matrix);
    emergence.fade.setX(i, .62 * Math.min(1, t * 9) * (1 - t) ** 1.4);
  }
  emergence.puffs.instanceMatrix.needsUpdate = emergence.fade.needsUpdate = true;

  // Freed souls spiral upward while the lid is open.
  for (let i = 0; i < SOULS; i++) {
    const t = clamp((age - LID_OPEN_MS - i * 50) / 700, 0, 1), angle = state.facing + i * Math.PI * 2 / SOULS + t * 5;
    const reach = .22 + Math.sin(t * Math.PI) * .48;
    node.position.set(Math.sin(angle) * reach, .9 + t * (1.7 + i % 3 * .25), Math.cos(angle) * reach);
    node.rotation.set(.35 * Math.cos(angle), 0, .35 * Math.sin(angle));
    node.scale.setScalar(.075 * Math.sin(t * Math.PI));
    node.updateMatrix();
    emergence.souls.setMatrixAt(i, node.matrix);
  }
  emergence.souls.instanceMatrix.needsUpdate = true;
}
