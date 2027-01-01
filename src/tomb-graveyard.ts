import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { glowMaterial } from './kazkaSpells.ts';

/** Tombs standing side by side share one fence and collect graveyard decorations. */
export type TombPlace = { id: string; x: number; y: number };
export const MAX_DECORATIONS = 7;
export const DECORATIONS = ['bones', 'rats', 'bats', 'web', 'arms', 'raven', 'candles', 'claw', 'tree', 'mushrooms'] as const;
export type DecorationKind = typeof DECORATIONS[number];
type PanelKind = 'YardPanel' | 'YardPanelBroken' | 'YardGate' | 'YardPost' | 'YardPostSkull';
/** `x` and `z` are world offsets from the Square of `tomb`. Panels are `length` wide, posts have none. */
export type FencePiece = { key: string; kind: PanelKind; tomb: TombPlace; x: number; z: number; yaw: number; length?: number };
export type Decoration = { key: string; kind: DecorationKind; tomb: TombPlace; x: number; z: number; yaw: number; seed: number };

export const SQUARE = 1.92;
/** The fence keeps just inside the outer edge of the Square. */
const FENCE = .90;
const SIDES = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;

const cellKey = (x: number, y: number) => `${x},${y}`;
export function hash(text: string) {
  let value = 2166136261;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619);
  value = Math.imul(value ^ value >>> 15, 0x2c1b3c6d);
  return (value ^ value >>> 13) >>> 0;
}
const roll = (seed: number, salt: number) => { const x = Math.sin((seed % 9973) * 12.9898 + salt * 78.233) * 43758.5453; return x - Math.floor(x); };
const age = (id: string) => Number(/(\d+)$/.exec(id)?.[1] ?? 0);

/** Orthogonally connected groups of at least two Tombs, oldest Tomb first. */
export function tombGroups(tombs: readonly TombPlace[]): TombPlace[][] {
  const left = new Map([...tombs].sort((a, b) => age(a.id) - age(b.id) || (a.id < b.id ? -1 : 1)).map(tomb => [cellKey(tomb.x, tomb.y), tomb]));
  const order = [...left.values()], groups: TombPlace[][] = [];
  for (const first of order) {
    if (!left.delete(cellKey(first.x, first.y))) continue;
    const found = new Set([first]);
    for (const tomb of found) for (const [dx, dy] of SIDES) {
      const key = cellKey(tomb.x + dx, tomb.y + dy), next = left.get(key);
      if (next) { left.delete(key); found.add(next); }
    }
    if (found.size > 1) groups.push(order.filter(tomb => found.has(tomb)));
  }
  return groups;
}

/** Panels on every outer edge, posts where they meet and one gate. `open` tells whether a Square can be walked on. */
export function fenceLayout(group: readonly TombPlace[], open: (x: number, y: number) => boolean = () => true): FencePiece[] {
  const inside = new Set(group.map(tomb => cellKey(tomb.x, tomb.y)));
  const has = (x: number, y: number) => inside.has(cellKey(x, y));
  const panels: (FencePiece & { front: number })[] = [], posts = new Map<string, FencePiece>();
  for (const tomb of group) for (const [dx, dy] of SIDES) {
    if (has(tomb.x + dx, tomb.y + dy)) continue;
    const rx = dy, ry = -dx; // Right-hand end of a panel whose outside faces (dx, dy).
    const reach = (s: number) => !has(tomb.x + rx * s, tomb.y + ry * s) ? FENCE
      : has(tomb.x + rx * s + dx, tomb.y + ry * s + dy) ? SQUARE - FENCE : SQUARE / 2;
    const right = reach(1), left = reach(-1), middle = (right - left) / 2;
    panels.push({ key: `edge:${tomb.x},${tomb.y}:${dx},${dy}:${right},${left}`, kind: 'YardPanel', tomb, x: dx * FENCE + rx * middle, z: dy * FENCE + ry * middle,
      yaw: Math.atan2(dx, dy), length: right + left, front: (open(tomb.x + dx, tomb.y + dy) ? 100 : 0) + (tomb.y + dy * .6) + (tomb.x + dx * .6) * .9 });
    for (const [s, r] of [[1, right], [-1, left]]) {
      const x = dx * FENCE + rx * r * s, z = dy * FENCE + ry * r * s;
      const at = `${Math.round((tomb.x * SQUARE + x) * 50)},${Math.round((tomb.y * SQUARE + z) * 50)}`;
      if (!posts.has(at)) posts.set(at, { key: `post:${at}`, kind: r === SQUARE / 2 ? 'YardPost' : hash(at) % 5 < 3 ? 'YardPostSkull' : 'YardPost', tomb, x, z, yaw: Math.atan2(dx, dy) });
    }
  }
  const gate = panels.reduce((best, panel) => panel.front > best.front + 1e-6 ? panel : best);
  return [...panels.map(({ front: _, ...panel }) => {
    const kind: PanelKind = panel.key === gate.key ? 'YardGate' : hash(panel.key) % 7 < 2 ? 'YardPanelBroken' : 'YardPanel';
    return { ...panel, kind, key: `${kind}:${panel.key}` };
  }), ...posts.values()];
}

/** One decoration per Tomb, seven at most. The oldest Tomb decides the order, so a growing yard keeps what it has. */
export function decorationLayout(group: readonly TombPlace[]): Decoration[] {
  const seed = hash(group[0].id), inside = new Set(group.map(tomb => cellKey(tomb.x, tomb.y)));
  const kinds = [...DECORATIONS].sort((a, b) => hash(`${a}:${seed}`) - hash(`${b}:${seed}`));
  const outerCorner = (tomb: TombPlace, pick: number) => {
    for (let i = 0; i < 4; i++) {
      const sx = (pick + i) & 1 ? 1 : -1, sz = (pick + i) & 2 ? 1 : -1;
      if (!inside.has(cellKey(tomb.x + sx, tomb.y)) && !inside.has(cellKey(tomb.x, tomb.y + sz))) return [sx, sz] as const;
    }
  };
  return group.slice(0, MAX_DECORATIONS).map((home, i) => {
    const kind = kinds[i], own = hash(`${home.id}:${kind}`), pick = own % 4;
    if (kind === 'web') { // Spun across a corner of the fence. Every yard has one.
      const tomb = outerCorner(home, pick) ? home : group.find(entry => outerCorner(entry, pick))!, [sx, sz] = outerCorner(tomb, pick)!;
      return { key: `${kind}:${tomb.id}:${sx},${sz}`, kind, tomb, x: sx * .625, z: sz * .625, yaw: Math.atan2(sx, sz), seed: own };
    }
    // The corner toward -x, -z is behind the coffin from the usual camera.
    const corner = 1 + own % 3, sx = corner & 1 ? 1 : -1, sz = corner & 2 ? 1 : -1;
    const centred = kind === 'rats' || kind === 'bats' || kind === 'arms', out = kind === 'tree' ? .57 : .60;
    return { key: `${kind}:${home.id}`, kind, tomb: home, x: centred ? 0 : sx * out, z: centred ? 0 : sz * out,
      yaw: centred ? 0 : Math.atan2(sx, sz) + (roll(own, 1) - .5) * .9, seed: own };
  });
}

type Part = { geometry: THREE.BufferGeometry; material: THREE.Material; matrix: THREE.Matrix4 };
const parts = new WeakMap<GLTF, Map<string, Part[]>>();
/** The meshes of a named object with the transform the packed file gives them. */
function yardParts(gltf: GLTF, name: string) {
  let known = parts.get(gltf);
  if (!known) parts.set(gltf, known = new Map());
  let found = known.get(name);
  if (!found) {
    const source = gltf.scene.getObjectByName(name);
    if (!source) throw new Error(`The Tomb is missing ${name}`);
    gltf.scene.updateMatrixWorld(true);
    found = [];
    source.traverse(part => { if (part instanceof THREE.Mesh) found!.push({ geometry: part.geometry, material: part.material as THREE.Material, matrix: part.matrixWorld.clone() }); });
    known.set(name, found);
  }
  return found;
}
const glows = (material: THREE.Material) => material.name === 'Tomb soulfire';

/** A pivot carrying one object of the model. Geometry and materials stay with the model. */
function copy(gltf: GLTF, name: string, paint?: THREE.Material) {
  const pivot = new THREE.Group();
  pivot.name = name;
  for (const part of yardParts(gltf, name)) {
    const mesh = new THREE.Mesh(part.geometry, paint ?? part.material);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(part.matrix);
    mesh.raycast = () => {};
    mesh.castShadow = mesh.receiveShadow = !paint && !glows(part.material);
    pivot.add(mesh);
  }
  return pivot;
}

const { smoothstep, clamp, lerp } = THREE.MathUtils;
/** Springs up a little too far, then settles. */
const spring = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
type Life = { born: number; dying?: number };
const GROW_MS = 430;
const FALL_MS = 280;
function height(life: Life, time: number) {
  const grown = life.born === -Infinity ? 1 : spring((time - life.born) / GROW_MS);
  return grown * (life.dying === undefined ? 1 : 1 - smoothstep(time, life.dying, life.dying + FALL_MS));
}

type Context = { time: number; pose: (id: string, out: THREE.Matrix4) => boolean };
type Prop = { root: THREE.Group; update: (context: Context) => void; owned: { dispose(): void }[] };
const WITCHFIRE = 0x4cbcff;
/** Wicks in CANDLES and the hook at LANTERN, scripts/wreckna/graveyard.py. */
const WICKS = [[0, .32, .02, 1.35], [-.115, .21, -.04, 1.1], [.105, .255, -.06, 1.15], [.045, .145, .145, 1], [-.10, .115, .12, .9], [.175, .11, .055, .8]];
const HOOK = new THREE.Vector3(.215, .76, .185);

/** A pool of light on the ground; no real light, so no shader variants. */
function pool(decoration: Decoration, strength: number) {
  const material = new THREE.ShaderMaterial({
    uniforms: { alpha: { value: strength }, tint: { value: new THREE.Color(WITCHFIRE) } }, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec2 p; void main() { p = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float alpha; uniform vec3 tint; varying vec2 p; void main() { float r = 1.0 - min(length(p), 1.0); gl_FragColor = vec4(tint, r * r * alpha); }',
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(.49, 28).rotateX(-Math.PI / 2), material);
  // A little toward the coffin, so it never spills over the edge of a raised Square.
  mesh.position.set(-Math.sign(decoration.x) * .16, .05, -Math.sign(decoration.z) * .16).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -decoration.yaw);
  mesh.raycast = () => {};
  mesh.renderOrder = 1;
  return { mesh, glow: material.uniforms.alpha, owned: [mesh.geometry, material] };
}
/** Pale grave mist. Phylacteries own red, blue and gold, so nothing wrapped around a Tomb may glow in those colours.
 * `floor` is the height of the Square: whatever rises from the soil thins out towards it. */
function spectreMaterial(seed: number) {
  return new THREE.ShaderMaterial({
    transparent: true, toneMapped: false, uniforms: { time: { value: 0 }, floor: { value: 0 }, seed: { value: seed % 97 } },
    vertexShader: `uniform float time, seed; varying vec3 vN, vV, vP; void main() { vec4 p = modelMatrix * vec4(position, 1.0);
      p.xz += 0.007 * vec2(sin(p.y * 9.0 + time * 1.7 + seed), cos(p.y * 8.0 - time * 1.3 + seed));
      vP = p.xyz; vec4 v = viewMatrix * p; vN = normalMatrix * normal; vV = -v.xyz; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform float time, floor; varying vec3 vN, vV, vP;
      void main() { vec3 n = normalize(vN); float rim = pow(1.0 - abs(dot(n, normalize(vV))), 2.2);
        float light = smoothstep(-0.45, 1.0, dot(n, normalize((viewMatrix * vec4(0.45, 0.85, 0.35, 0.0)).xyz)));
        float mist = 0.5 + 0.25 * sin(vP.x * 11.0 + vP.y * 7.0 - time * 1.1) + 0.25 * sin(vP.z * 13.0 - vP.y * 9.0 - time * 0.8);
        vec3 c = mix(vec3(0.020, 0.060, 0.045), vec3(0.37, 0.57, 0.43), light) + vec3(0.34, 0.50, 0.38) * rim;
        gl_FragColor = vec4(c, (0.70 + 0.14 * mist + 0.16 * rim) * smoothstep(0.02, 0.38, vP.y - floor));
        #include <colorspace_fragment>
      }`,
  });
}
const gutter = (time: number, seed: number) => .82 + .12 * Math.sin(time * .011 + seed) + .10 * Math.sin(time * .023 + seed * 2.3) * Math.sin(time * .0071 + seed);

const pose = new THREE.Matrix4(), toYard = new THREE.Matrix4();

/** `span` is the size of the whole yard around its middle, in world units, for whatever roams it. */
function createProp(gltf: GLTF, decoration: Decoration, middle: THREE.Vector3, span: THREE.Vector2): Prop {
  const { kind, seed, tomb } = decoration, root = new THREE.Group(), owned: { dispose(): void }[] = [];
  const add = <T extends THREE.Object3D>(child: T, parent: THREE.Object3D = root) => { parent.add(child); return child; };
  let update: Prop['update'] = () => {};
  root.name = `Yard:${kind}`;

  if (kind === 'bones') add(copy(gltf, 'YardBones')).scale.setScalar(.92);
  else if (kind === 'web') {
    add(copy(gltf, 'YardWeb'));
    const spider = add(copy(gltf, 'YardSpider'));
    update = ({ time }) => {
      // Lets itself down, waits and climbs back.
      const drop = .5 + .5 * Math.sin(time * .0009 + seed);
      spider.position.set(.22, .80 - .14 * drop, .035);
      spider.rotation.set(Math.sin(time * .0017 + seed) * .10, Math.sin(time * .0006 + seed) * 1.2, Math.sin(time * .0021) * .12);
      spider.scale.setScalar(1.15);
    };
  } else if (kind === 'raven') {
    add(copy(gltf, 'YardGravestone')).scale.setScalar(1.08);
    const bird = add(new THREE.Group());
    bird.position.set(.052, .525, -.036);
    bird.scale.setScalar(1.35);
    add(copy(gltf, 'YardRaven'), bird);
    const head = add(copy(gltf, 'YardRavenHead'), bird);
    head.position.set(0, .213, .068);
    update = ({ time }) => {
      // Birds look around in sudden steps and hold still in between.
      const beat = time / 1300 + seed % 100, step = Math.floor(beat), turn = smoothstep(beat - step, 0, .13);
      const look = (n: number) => (roll(seed + n, 3) - .5) * 2.1, nod = (n: number) => (roll(seed + n, 4) - .4) * .5;
      head.rotation.set(lerp(nod(step - 1), nod(step), turn), lerp(look(step - 1), look(step), turn), lerp(look(step - 1), look(step), turn) * .18);
      const hop = roll(seed + step, 5) > .82 ? Math.sin(clamp((beat - step) / .22, 0, 1) * Math.PI) : 0;
      bird.position.y = .525 + hop * .07;
      bird.rotation.set(-hop * .15, seed % 7 * .12 - .36, 0);
    };
  } else if (kind === 'candles') {
    add(copy(gltf, 'YardCandles'));
    const light = pool(decoration, .6);
    owned.push(...light.owned);
    add(light.mesh);
    const flames = WICKS.map(([x, y, z]) => { const flame = add(copy(gltf, 'YardFlame')); flame.position.set(x, y, z); return flame; });
    update = ({ time }) => {
      flames.forEach((flame, i) => {
        const size = WICKS[i][3] * 1.15, life = gutter(time, seed + i * 5);
        flame.scale.set(size, size * life * 1.15, size);
        flame.rotation.set(Math.sin(time * .006 + i) * .12, 0, Math.sin(time * .0075 + i * 2) * .14);
      });
      light.glow.value = .62 * gutter(time, seed);
    };
  } else if (kind === 'claw') {
    add(copy(gltf, 'YardClawMound'));
    const arm = add(new THREE.Group());
    arm.scale.setScalar(1.2);
    add(copy(gltf, 'YardClaw'), arm);
    const hand = add(copy(gltf, 'YardClawHand'), arm);
    hand.position.set(.002, .40, -.006);
    update = ({ time }) => {
      // Gropes about, then lunges for something that is not there.
      const beat = (time / 3600 + roll(seed, 6)) % 1, lunge = smoothstep(beat, .62, .70) * (1 - smoothstep(beat, .78, .96));
      arm.rotation.set(.12 + Math.sin(time * .0013) * .13 + lunge * .20, Math.sin(time * .0008 + seed) * .5, Math.sin(time * .0011 + 1) * .16);
      arm.position.y = -.05 + .04 * Math.sin(time * .0016) + lunge * .07;
      hand.rotation.set(-.15 + Math.sin(time * .0029) * .22 + lunge * .55, Math.sin(time * .0021) * .45, Math.sin(time * .0037) * .16);
    };
  } else if (kind === 'tree') {
    add(copy(gltf, 'YardTree')).scale.setScalar(1);
    const lantern = add(copy(gltf, 'YardLantern')), light = pool(decoration, .6);
    owned.push(...light.owned);
    lantern.position.copy(HOOK);
    lantern.scale.setScalar(1.3);
    add(light.mesh);
    update = ({ time }) => {
      lantern.rotation.set(Math.sin(time * .0016 + seed) * .16, 0, Math.sin(time * .0021 + seed) * .22);
      light.glow.value = .62 * gutter(time * .6, seed);
    };
  } else if (kind === 'mushrooms') {
    add(copy(gltf, 'YardMushrooms')).scale.setScalar(1.12);
    const light = pool(decoration, .5), paint = glowMaterial(WITCHFIRE, .85, new THREE.Color(.7, .95, 1)), ball = new THREE.SphereGeometry(1, 10, 8);
    owned.push(...light.owned, paint, ball);
    add(light.mesh);
    // Wisps rise from the caps and wander off.
    const wisps = Array.from({ length: 5 }, () => { const wisp = add(new THREE.Mesh(ball, paint)); wisp.raycast = () => {}; return wisp; });
    update = ({ time }) => {
      wisps.forEach((wisp, i) => {
        const t = (time / 5200 + i / 5 + roll(seed, i)) % 1, angle = i * 2.4 + t * 5;
        wisp.position.set(Math.cos(angle) * (.10 + t * .22), .25 + t * 1.05, Math.sin(angle) * (.10 + t * .22));
        wisp.scale.setScalar(.034 * Math.sin(t * Math.PI) * (.8 + .2 * Math.sin(time * .009 + i)));
      });
      light.glow.value = .46 + .12 * Math.sin(time * .0018 + seed);
    };
  } else if (kind === 'rats') {
    const rats = Array.from({ length: 3 }, (_, i) => {
      const rat = add(new THREE.Group());
      rat.scale.setScalar(1.32 - i * .14);
      add(copy(gltf, 'YardRat'), rat);
      const tail = add(copy(gltf, 'YardRatTail'), rat);
      tail.position.set(0, .058, -.135);
      return { rat, tail };
    });
    // A lap around the coffin, between the grave and the fence.
    const lap = (angle: number, wide: number) => { const c = Math.cos(angle), s = Math.sin(angle), r = wide / (c ** 4 + s ** 4) ** .25; return [c * r, s * r]; };
    update = ({ time }) => {
      rats.forEach(({ rat, tail }, i) => {
        // Speed falls to nothing once per beat: run, sniff, run.
        const way = i === 1 ? -1 : 1, w = .0021 + i * .0004, phase = w * time + seed % 50 + i * 2.1, speed = 1 - Math.cos(phase);
        const angle = way * (.00062 * (time - Math.sin(phase) / w)) + i * 2.2 + seed % 6, wide = .72 - i * .025;
        const [x, z] = lap(angle, wide), [ax, az] = lap(angle + way * .03, wide), sniff = smoothstep(.35 - speed, 0, .35);
        rat.position.set(x, .045 + .055 * sniff + Math.abs(Math.sin(time * .021 + i)) * .022 * Math.min(1, speed), z);
        rat.rotation.set(-.34 * sniff, Math.atan2(ax - x, az - z) + Math.sin(time * .019 + i) * .13 * Math.min(1, speed) + Math.sin(time * .006 + i) * .25 * sniff, 0);
        tail.rotation.set(0, Math.sin(time * .012 + i) * .45, 0);
      });
    };
  } else if (kind === 'bats') {
    const bats = Array.from({ length: 3 }, (_, i) => {
      const bat = add(new THREE.Group());
      bat.scale.setScalar(1.35 - i * .14);
      return { bat, body: add(copy(gltf, 'YardBat'), bat), left: add(copy(gltf, 'YardBatWingL'), bat), right: add(copy(gltf, 'YardBatWingR'), bat) };
    });
    const centre = middle.clone();
    const track = (time: number, i: number, out: THREE.Vector3) => {
      const way = i === 2 ? -1 : 1, t = way * time * (.00095 + i * .00013) + seed % 20 + i * 2.1;
      return out.set(centre.x + Math.cos(t) * (.55 + span.x * .5 + .2 * Math.sin(t * 2.7 + i)), centre.y + 2.95 + i * .22 + .24 * Math.sin(t * 2.3 + i) + .08 * Math.sin(time * .006 + i * 2),
        centre.z + Math.sin(t) * (.55 + span.y * .5 + .2 * Math.cos(t * 3.1 + i)));
    };
    const ahead = new THREE.Vector3();
    update = ({ time }) => {
      bats.forEach(({ bat, left, right }, i) => {
        track(time + 40, i, ahead);
        track(time, i, bat.position);
        bat.rotation.set(0, Math.atan2(ahead.x - bat.position.x, ahead.z - bat.position.z), (i === 2 ? 1 : -1) * .24);
        // Bursts of flapping with a short glide.
        const glide = smoothstep(Math.sin(time * .0013 + i * 2), .55, .9), beat = lerp(.12 + Math.sin(time * .026 + i * 1.7) * .85, .16, glide);
        left.rotation.z = -beat;
        right.rotation.z = beat;
      });
    };
  } else if (kind === 'arms') {
    const paint = spectreMaterial(seed), depth = paint.clone();
    // Depth first, so that fingers never show through the palm behind them.
    depth.uniforms = paint.uniforms;
    depth.colorWrite = false;
    owned.push(paint, depth);
    const arms = add(new THREE.Group()), limbs = (name: string) => {
      const pivot = add(copy(gltf, name, paint), arms);
      for (const mesh of [...pivot.children] as THREE.Mesh[]) {
        const first = mesh.clone();
        first.raycast = mesh.raycast;
        first.material = depth;
        first.renderOrder = 2;
        mesh.renderOrder = 3;
        pivot.add(first);
      }
      return pivot;
    };
    const hug = limbs('YardArms'), grasp = limbs('YardArmsLow');
    arms.matrixAutoUpdate = false;
    update = context => {
      // They hold on to the coffin itself, however it leans or shakes.
      root.updateWorldMatrix(true, false);
      if (context.pose(tomb.id, pose)) {
        arms.matrix.copy(toYard.copy(root.matrixWorld).invert().multiply(pose));
        arms.matrixWorldNeedsUpdate = true;
      }
      const { time } = context, squeeze = Math.sin(time * .0014 + seed), reach = Math.sin(time * .0011 + seed * 2);
      hug.scale.set(1 + .025 * squeeze, 1, 1 + .030 * squeeze);
      hug.position.y = .03 * Math.sin(time * .0011 + seed);
      hug.rotation.y = .035 * Math.sin(time * .0009 + seed);
      // The pair below slips and grabs hold again, out of step with the embrace above.
      grasp.scale.set(1 - .02 * reach, 1 + .05 * reach, 1);
      grasp.rotation.y = .03 * Math.sin(time * .0008 + seed);
      paint.uniforms.time.value = time / 1000 % 1000;
      paint.uniforms.floor.value = root.matrixWorld.elements[13];
    };
  }
  return { root, update, owned };
}

class Fence {
  private readonly pieces = new Map<string, Life & { piece: FencePiece; at: THREE.Vector3 }>();
  private readonly meshes = new Map<string, { mesh: THREE.InstancedMesh; part: Part }[]>();
  private changing = false;

  constructor(private readonly root: THREE.Group, private readonly gltf: GLTF) {}

  sync(wanted: Map<string, { piece: FencePiece; at: THREE.Vector3 }>, time: number, instant: boolean) {
    for (const [key, live] of this.pieces) {
      if (wanted.has(key)) { if (live.dying !== undefined) { live.dying = undefined; live.born = time; } }
      else live.dying ??= instant ? -Infinity : time;
    }
    for (const [key, { piece, at }] of wanted) if (!this.pieces.has(key)) {
      this.pieces.set(key, { piece, at, born: instant ? -Infinity : time + (piece.length ? 170 : 0) + hash(key) % 230 });
    }
    this.changing = true;
  }

  private slots(kind: string, count: number) {
    let slots = this.meshes.get(kind);
    if (slots && slots[0].mesh.instanceMatrix.count >= count) return slots;
    for (const { mesh } of slots ?? []) { mesh.removeFromParent(); mesh.dispose(); }
    const room = Math.max(12, count * 2);
    slots = yardParts(this.gltf, kind).map(part => {
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, room);
      mesh.name = kind;
      mesh.frustumCulled = false;
      mesh.raycast = () => {};
      mesh.castShadow = mesh.receiveShadow = !glows(part.material);
      this.root.add(mesh);
      return { mesh, part };
    });
    this.meshes.set(kind, slots);
    return slots;
  }

  update(time: number) {
    if (!this.changing) return;
    this.changing = false;
    const kinds = new Map<string, THREE.Matrix4[]>([...this.meshes.keys()].map(kind => [kind, []]));
    for (const [key, live] of this.pieces) {
      if (live.dying !== undefined && time >= live.dying + FALL_MS) { this.pieces.delete(key); continue; }
      if (live.dying !== undefined || time < live.born + GROW_MS) this.changing = true;
      const { piece, at } = live, rise = Math.max(.001, height(live, time));
      const matrix = new THREE.Matrix4().makeRotationY(piece.yaw).setPosition(at)
        .multiply(new THREE.Matrix4().makeScale(piece.length ? piece.length / SQUARE : 1, rise, 1));
      const list = kinds.get(piece.kind);
      if (list) list.push(matrix); else kinds.set(piece.kind, [matrix]);
    }
    const placed = new THREE.Matrix4();
    for (const [kind, matrices] of kinds) for (const { mesh, part } of this.slots(kind, matrices.length)) {
      matrices.forEach((matrix, i) => mesh.setMatrixAt(i, placed.multiplyMatrices(matrix, part.matrix)));
      mesh.count = matrices.length;
      mesh.visible = matrices.length > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() { for (const slots of this.meshes.values()) for (const { mesh } of slots) { mesh.removeFromParent(); mesh.dispose(); } this.meshes.clear(); this.pieces.clear(); }
}

type YardOptions = {
  /** The Tomb model, once it has loaded. */
  model: () => GLTF | undefined;
  /** Centre of a Square, on its surface. */
  position: (cell: { x: number; y: number }) => THREE.Vector3;
  open?: (x: number, y: number) => boolean;
  /** Writes the world pose of a coffin. */
  pose: (id: string, out: THREE.Matrix4) => boolean;
};

/** Follows the Tombs that currently stand on the board. */
export class TombGraveyards {
  readonly root = new THREE.Group();
  private fence?: Fence;
  private readonly props = new Map<string, Life & { prop: Prop }>();
  private shown?: string;

  constructor(private readonly options: YardOptions) { this.root.name = 'TombGraveyards'; }

  /** Call every frame with the settled Tombs. Nothing is rebuilt while they stay the same. */
  update(tombs: readonly TombPlace[], time: number, instant = false) {
    // Matches without Tombs never ask for the model.
    if (!tombs.length && !this.fence && !this.props.size) return;
    const signature = tombs.map(tomb => `${tomb.id}@${tomb.x},${tomb.y}`).sort().join('|');
    if (signature !== this.shown) {
      const gltf = this.options.model();
      if (!gltf) return;
      this.shown = signature;
      this.rebuild(gltf, tombs, time, instant);
    }
    this.fence?.update(time);
    const context = { time, pose: this.options.pose };
    for (const [key, live] of this.props) {
      if (live.dying !== undefined && time >= live.dying + FALL_MS) { this.retire(live.prop); this.props.delete(key); continue; }
      live.prop.root.visible = time >= live.born;
      if (!live.prop.root.visible) continue;
      live.prop.root.scale.setScalar(Math.max(.001, height(live, time)));
      live.prop.update(context);
    }
  }

  private rebuild(gltf: GLTF, tombs: readonly TombPlace[], time: number, instant: boolean) {
    const pieces = new Map<string, { piece: FencePiece; at: THREE.Vector3 }>(), props = new Map<string, () => Prop>();
    for (const group of tombGroups(tombs)) {
      for (const piece of fenceLayout(group, this.options.open)) {
        const at = this.options.position(piece.tomb).add(new THREE.Vector3(piece.x, 0, piece.z));
        pieces.set(`${piece.key}:${at.y.toFixed(2)}`, { piece, at });
      }
      const centres = group.map(tomb => this.options.position(tomb)), box = new THREE.Box3().setFromPoints(centres);
      const middle = box.getCenter(new THREE.Vector3()).setY(box.max.y), size = box.getSize(new THREE.Vector3());
      for (const decoration of decorationLayout(group)) {
        const home = this.options.position(decoration.tomb);
        // Bats circle the whole yard, so they also follow its size.
        const key = decoration.kind === 'bats' ? `${decoration.key}:${middle.toArray().map(v => v.toFixed(2))}:${size.x.toFixed(1)},${size.z.toFixed(1)}` : decoration.key;
        props.set(`${key}@${decoration.tomb.x},${decoration.tomb.y}`, () => {
          const prop = createProp(gltf, decoration, middle.clone().sub(home), new THREE.Vector2(size.x, size.z));
          prop.root.position.copy(home).add(new THREE.Vector3(decoration.x, decoration.kind === 'web' ? 0 : .02, decoration.z));
          prop.root.rotation.y = decoration.yaw;
          return prop;
        });
      }
    }
    if (pieces.size || this.fence) (this.fence ??= new Fence(this.root, gltf)).sync(pieces, time, instant);
    for (const [key, live] of this.props) {
      if (!props.has(key)) live.dying ??= instant ? -Infinity : time;
      else if (live.dying !== undefined) { live.dying = undefined; live.born = time; }
    }
    let order = 0;
    for (const [key, make] of props) if (!this.props.has(key)) {
      const prop = make();
      this.root.add(prop.root);
      this.props.set(key, { prop, born: instant ? -Infinity : time + 420 + 130 * order++ });
    }
  }

  private retire(prop: Prop) {
    prop.root.removeFromParent();
    for (const resource of prop.owned) resource.dispose();
  }

  clear() {
    this.fence?.dispose();
    this.fence = undefined;
    for (const { prop } of this.props.values()) this.retire(prop);
    this.props.clear();
    this.shown = undefined;
  }
}

/** One of everything, so no fence or decoration compiles a program during play. */
export function graveyardWarmupRoots(gltf: GLTF): THREE.Object3D[] {
  const root = new THREE.Group();
  DECORATIONS.forEach((kind, i) => {
    const prop = createProp(gltf, { key: kind, kind, tomb: { id: 'warmup', x: 0, y: 0 }, x: 0, z: 0, yaw: 0, seed: i }, new THREE.Vector3(), new THREE.Vector2(1, 1));
    prop.update({ time: 0, pose: () => false });
    root.add(prop.root);
  });
  for (const kind of ['YardPanel', 'YardPanelBroken', 'YardGate', 'YardPost', 'YardPostSkull']) for (const { geometry, material, matrix } of yardParts(gltf, kind)) {
    const mesh = new THREE.InstancedMesh(geometry, material, 1);
    mesh.setMatrixAt(0, matrix);
    mesh.castShadow = mesh.receiveShadow = !glows(material);
    root.add(mesh);
  }
  return [root];
}
