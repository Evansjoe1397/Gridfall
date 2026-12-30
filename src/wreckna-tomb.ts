import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shareModelGeometry } from './model-resources.ts';

/** Ground breaks, the coffin climbs out, its lid swings open and slams shut. */
export const TOMB_EMERGENCE_MS = 2100;
const RISE_START_MS = 200;
const RISE_END_MS = 1200;
const LID_OPEN_MS = 1500;
const LID_SLAM_MS = 1760;
/** Anything lower than this is still underground, just below the visible tile. */
const BURIED_Y = -.04;
const HEIGHT = 2.72;
const HINGE_X = -.5;
const LID_ANGLE = -1.05;
/** Tombs in the open keep to the grid, but not perfectly. */
const LOOSE_ANGLE = THREE.MathUtils.degToRad(15);
const WITCHFIRE = 0x60ddff;
const CHIPS = 12;
const PUFFS = 8;
const WISPS = 3;

type Paint = 'wood' | 'panel' | 'gold' | 'bone' | 'stone' | 'glow';
type Parts = Partial<Record<Paint, THREE.BufferGeometry>>;
type Point = [number, number];

// Hexagonal coffin, counter-clockwise from the foot.
const OUTLINE: Point[] = [[-.27, .24], [.27, .24], [.5, 1.68], [.3, 2.3], [-.3, 2.3], [-.5, 1.68]];

/** Move every edge of the convex outline inward by the same distance. */
function inset(amount: number): Point[] {
  const edges = OUTLINE.map((from, i) => {
    const to = OUTLINE[(i + 1) % OUTLINE.length];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const dx = (to[0] - from[0]) / length, dy = (to[1] - from[1]) / length;
    return { x: from[0] - dy * amount, y: from[1] + dx * amount, dx, dy };
  });
  return edges.map((edge, i) => {
    const before = edges[(i + edges.length - 1) % edges.length];
    const t = ((edge.x - before.x) * edge.dy - (edge.y - before.y) * edge.dx) / (before.dx * edge.dy - before.dy * edge.dx);
    return [before.x + before.dx * t, before.y + before.dy * t];
  });
}

const vectors = (points: Point[]) => points.map(([x, y]) => new THREE.Vector2(x, y));

/** Extrude an outline from back to front, optionally hollowed into a frame. */
function slab(outer: number, back: number, front: number, hole?: number, bevel = .015) {
  const shape = new THREE.Shape(vectors(inset(outer + bevel)));
  if (hole !== undefined) shape.holes.push(new THREE.Path(vectors(inset(hole - bevel)).reverse()));
  return new THREE.ExtrudeGeometry(shape, { depth: front - back - bevel * 2, bevelEnabled: bevel > 0,
    bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 }).translate(0, 0, back + bevel);
}

function box(width: number, height: number, depth: number, x: number, y: number, z: number, roll = 0) {
  return new THREE.BoxGeometry(width, height, depth).rotateZ(roll).translate(x, y, z);
}

function merge(parts: THREE.BufferGeometry[]) {
  const flat = parts.map(part => {
    const geometry = part.index ? part.toNonIndexed() : part;
    geometry.deleteAttribute('uv');
    return geometry;
  });
  const merged = mergeGeometries(flat);
  if (!merged) throw new Error('Could not merge the Tomb geometry.');
  for (const part of new Set([...parts, ...flat])) part.dispose();
  shareModelGeometry(merged);
  return merged;
}

const diamond = (size: number, x: number, y: number, z: number) =>
  new THREE.OctahedronGeometry(size).scale(.62, 1, .35).translate(x, y, z);

function buildCoffin(): Parts {
  const gold: THREE.BufferGeometry[] = [slab(-.02, .1, .155, .05), slab(-.02, -.29, -.235, .05)];
  const stone = [box(1.14, .13, .8, 0, .065, 0), box(.92, .13, .66, 0, .185, 0)];
  const bone: THREE.BufferGeometry[] = [], glow: THREE.BufferGeometry[] = [];
  // Side handles at the widest part.
  for (const side of [-1, 1]) {
    gold.push(new THREE.TorusGeometry(.1, .02, 6, 12).rotateY(Math.PI / 2).translate(side * .46, 1.24, -.07));
    // Burnt-down bone candles beside the foot of the coffin.
    const height = side < 0 ? .22 : .15;
    bone.push(new THREE.CylinderGeometry(.045, .055, height, 8).translate(side * .45, .13 + height / 2, .3));
    glow.push(new THREE.OctahedronGeometry(.035).scale(1, 1.9, 1).translate(side * .45, .2 + height, .3));
  }
  // The back is also visible when the camera is turned around.
  gold.push(box(.07, 1.2, .04, 0, 1.3, -.3), box(.46, .07, .04, 0, 1.62, -.3));
  glow.push(diamond(.09, 0, 1.62, -.335));
  return {
    wood: merge([slab(0, -.27, .14, .07), slab(.02, -.28, -.2)]),
    gold: merge(gold), stone: merge(stone), bone: merge(bone), glow: merge(glow),
  };
}

function buildLid(): Parts {
  const gold: THREE.BufferGeometry[] = [slab(.045, .19, .25, .085)];
  const wood: THREE.BufferGeometry[] = [slab(-.01, .15, .215)];
  const bone: THREE.BufferGeometry[] = [], glow: THREE.BufferGeometry[] = [];
  for (const [x, y] of inset(.065)) gold.push(new THREE.OctahedronGeometry(.045).translate(x, y, .25));
  // Crowned lich skull.
  const skullY = 1.72, skullZ = .29;
  bone.push(new THREE.SphereGeometry(.17, 14, 10).scale(.92, 1, .62).translate(0, skullY, skullZ));
  bone.push(box(.17, .12, .12, 0, skullY - .17, skullZ + .01));
  for (const side of [-1, 1]) {
    bone.push(box(.07, .05, .06, side * .1, skullY - .06, skullZ + .06, side * .35));
    // Dark slanted sockets with a small witchfire pupil.
    wood.push(new THREE.SphereGeometry(.052, 10, 7).scale(1.1, .85, .6).rotateZ(side * .4).translate(side * .067, skullY - .005, skullZ + .083));
    glow.push(new THREE.SphereGeometry(.02, 7, 5).translate(side * .063, skullY - .008, skullZ + .108));
    // Crossed bones with knuckles.
    bone.push(new THREE.CylinderGeometry(.027, .027, .5, 7).rotateZ(side * 1.02).translate(0, 1.36, .255));
    for (const end of [-1, 1]) {
      bone.push(new THREE.SphereGeometry(.045, 7, 5).translate(-Math.sin(side * 1.02) * .25 * end, 1.36 + Math.cos(1.02) * .25 * end, .255));
    }
  }
  wood.push(new THREE.ConeGeometry(.022, .05, 3).translate(0, skullY - .075, skullZ + .092));
  for (const x of [-.045, 0, .045]) wood.push(box(.01, .06, .02, x, skullY - .2, skullZ + .065));
  gold.push(new THREE.CylinderGeometry(.155, .15, .06, 12, 1).scale(1, 1, .68).translate(0, skullY + .13, skullZ));
  for (let i = -2; i <= 2; i++) {
    gold.push(new THREE.ConeGeometry(.035, .17 - Math.abs(i) * .025, 4)
      .translate(Math.sin(i * .62) * .145, skullY + .225 - Math.abs(i) * .012, skullZ + Math.cos(i * .62) * .08));
  }
  // Gilt spine with a falling line of witchfire runes.
  gold.push(box(.035, .72, .03, 0, .78, .25), box(.3, .03, .03, 0, 1.13, .25), box(.2, .03, .03, 0, .44, .25));
  [.98, .8, .62].forEach((y, i) => glow.push(diamond(.085 - i * .012, 0, y, .275)));
  return {
    wood: merge(wood), panel: merge([slab(.1, .2, .24)]),
    gold: merge(gold), bone: merge(bone), glow: merge(glow),
  };
}

/** Flat ritual circle: two rings, a hexagram and six rune marks. */
function buildSigil() {
  const parts: THREE.BufferGeometry[] = [new THREE.RingGeometry(.84, .88, 48), new THREE.RingGeometry(.68, .7, 48)];
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3, middle = angle + Math.PI / 3;
    parts.push(new THREE.PlaneGeometry(1.18, .018).rotateZ(middle + Math.PI / 2).translate(Math.cos(middle) * .34, Math.sin(middle) * .34, 0));
    parts.push(new THREE.CircleGeometry(.05, 4).translate(Math.cos(angle) * .77, Math.sin(angle) * .77, 0));
  }
  return merge(parts.map(part => part.rotateX(-Math.PI / 2)));
}

function createTemplates() {
  const share = <T extends THREE.BufferGeometry>(geometry: T) => { shareModelGeometry(geometry); return geometry; };
  return {
    coffin: buildCoffin(), lid: buildLid(), sigil: buildSigil(),
    // Nested layers brighten toward the middle of the open coffin.
    interior: [.07, .13, .19, .24].map((edge, i) =>
      share(new THREE.ShapeGeometry(new THREE.Shape(vectors(inset(edge)))).translate(0, 0, -.18 + i * .012))),
    dust: share(new THREE.RingGeometry(.8, 1, 40).rotateX(-Math.PI / 2)),
    chip: share(new THREE.TetrahedronGeometry(.085)),
    puff: share(new THREE.IcosahedronGeometry(.17, 1)),
    wisp: share(new THREE.OctahedronGeometry(.07, 1).scale(.7, 1.8, .7)),
  };
}
let templates: ReturnType<typeof createTemplates> | undefined;

type Emergence = {
  startedAt: number;
  effects: THREE.Group;
  sigil: THREE.Mesh; dust: THREE.Mesh; chips: THREE.Mesh[]; puffs: THREE.Mesh[]; wisps: THREE.Mesh[];
  sigilPaint: THREE.MeshBasicMaterial; dustPaint: THREE.MeshBasicMaterial; puffPaint: THREE.MeshBasicMaterial; wispPaint: THREE.MeshBasicMaterial;
  buried: { mesh: THREE.Mesh; whole: THREE.BufferGeometry }[];
  surfaced: boolean;
};
type TombState = { facing: number; coffin: THREE.Group; lid: THREE.Group; interior: THREE.Group; glow: THREE.MeshBasicMaterial; emergence?: Emergence };
const tombs = new WeakMap<THREE.Object3D, TombState>();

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

/** Purely visual coffin. The caller owns the root, its position and disposal. */
export function addTombCoffin(root: THREE.Group, facing = 0) {
  templates ??= createTemplates();
  const glow = new THREE.MeshBasicMaterial({ color: WITCHFIRE });
  const paints: Record<Paint, THREE.Material> = {
    wood: new THREE.MeshStandardMaterial({ color: 0x2b2546, roughness: .55 }),
    panel: new THREE.MeshStandardMaterial({ color: 0x41376a, roughness: .5 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xc79a4b, roughness: .36, metalness: .35 }),
    bone: new THREE.MeshStandardMaterial({ color: 0xd9d4bd, roughness: .8 }),
    stone: new THREE.MeshStandardMaterial({ color: 0x59636b, roughness: .94 }),
    glow,
  };
  const coffin = new THREE.Group(), lid = new THREE.Group();
  coffin.name = 'TombCoffin'; lid.name = 'TombLid';
  coffin.rotation.y = facing;
  lid.position.set(HINGE_X, 0, .15);
  const attach = (parts: Parts, parent: THREE.Group, x = 0, z = 0) => {
    for (const [paint, geometry] of Object.entries(parts) as [Paint, THREE.BufferGeometry][]) {
      const mesh = new THREE.Mesh(geometry, paints[paint]);
      mesh.position.set(x, 0, z);
      mesh.castShadow = mesh.receiveShadow = paint !== 'glow';
      parent.add(mesh);
    }
  };
  attach(templates.coffin, coffin);
  attach(templates.lid, lid, -HINGE_X, -.15);
  const interior = new THREE.Group();
  const depths = [0x0b1c3d, 0x124a78, 0x2592c4];
  templates.interior.forEach((geometry, i) => interior.add(new THREE.Mesh(geometry,
    i < depths.length ? new THREE.MeshBasicMaterial({ color: depths[i] }) : glow)));
  interior.name = 'TombInterior';
  interior.visible = false;
  coffin.add(interior, lid);
  root.add(coffin);
  tombs.set(root, { facing, coffin, lid, interior, glow });
}

export function startTombEmergence(root: THREE.Group, startedAt: number) {
  const state = tombs.get(root);
  if (!state || !templates) return;
  finishTombEmergence(root);
  const effects = new THREE.Group();
  effects.name = 'TombEmergence';
  const light = () => new THREE.MeshBasicMaterial({ color: WITCHFIRE, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const haze = () => new THREE.MeshBasicMaterial({ color: 0x8c8799, transparent: true, opacity: 0, depthWrite: false });
  const sigilPaint = light(), wispPaint = light(), dustPaint = haze(), puffPaint = haze();
  const chipPaint = new THREE.MeshBasicMaterial({ color: 0x3f3d4a });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.raycast = () => {};
    effects.add(mesh);
    return mesh;
  };
  const several = (count: number, geometry: THREE.BufferGeometry, material: THREE.Material) =>
    Array.from({ length: count }, () => add(geometry, material));
  const sigil = add(templates.sigil, sigilPaint), dust = add(templates.dust, dustPaint);
  sigil.position.y = .03; dust.position.y = .045;
  const buried: Emergence['buried'] = [];
  state.coffin.traverse(part => {
    if (!(part instanceof THREE.Mesh)) return;
    buried.push({ mesh: part, whole: part.geometry });
    part.geometry = part.geometry.clone();
    part.frustumCulled = false; // Vertices move without refreshing the bounds.
  });
  root.add(effects);
  state.emergence = { startedAt, effects, sigil, dust, sigilPaint, dustPaint, puffPaint, wispPaint, buried, surfaced: false,
    chips: several(CHIPS, templates.chip, chipPaint), puffs: several(PUFFS, templates.puff, puffPaint),
    wisps: several(WISPS, templates.wisp, wispPaint) };
  updateTombCoffin(root, startedAt);
}

/** Hold underground vertices just below the floor. Unlike lowering the whole
 * model, this never shows it under the edge of a raised or border tile, and
 * unlike clipping planes it needs no additional shader program. */
function buryCoffin(emergence: Emergence, offset: number) {
  for (const { mesh, whole } of emergence.buried) {
    const source = whole.getAttribute('position').array;
    const position = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const lowest = BURIED_Y - offset;
    for (let i = 1; i < source.length; i += 3) position.array[i] = Math.max(source[i], lowest);
    position.needsUpdate = true;
  }
}

function surfaceCoffin(emergence: Emergence) {
  if (emergence.surfaced) return;
  emergence.surfaced = true;
  for (const { mesh, whole } of emergence.buried) {
    mesh.geometry.dispose();
    mesh.geometry = whole;
    mesh.frustumCulled = true;
  }
}

/** Show the finished coffin at once, for example when it is pushed or broken. */
export function finishTombEmergence(root: THREE.Object3D) {
  const state = tombs.get(root), emergence = state?.emergence;
  if (!state || !emergence) return;
  surfaceCoffin(emergence);
  emergence.effects.removeFromParent();
  const materials = new Set(emergence.effects.children.map(child => (child as THREE.Mesh).material as THREE.Material));
  materials.forEach(material => material.dispose());
  state.coffin.position.set(0, 0, 0);
  state.coffin.rotation.set(0, state.facing, 0);
  state.lid.rotation.y = 0;
  state.interior.visible = false;
  state.emergence = undefined;
}

const { smoothstep, lerp } = THREE.MathUtils;

export function updateTombCoffin(root: THREE.Object3D, time: number) {
  const state = tombs.get(root);
  if (!state) return;
  const emergence = state.emergence;
  const age = emergence ? Math.max(0, time - emergence.startedAt) : Infinity;
  if (emergence && age >= TOMB_EMERGENCE_MS) finishTombEmergence(root);
  // Eyes and runes flare while the ritual runs, then breathe slowly.
  const flare = age < TOMB_EMERGENCE_MS ? 1.15 : .86 + Math.sin(time * .0022) * .14;
  state.glow.color.setHex(WITCHFIRE).multiplyScalar(flare);
  if (!emergence || !state.emergence) return;

  const rise = THREE.MathUtils.clamp((age - RISE_START_MS) / (RISE_END_MS - RISE_START_MS), 0, 1);
  // Three heaves, each one slower at its end.
  const climb = rise - Math.sin(rise * Math.PI * 6) / (Math.PI * 6) * .85;
  const strain = Math.sin(rise * Math.PI);
  const offset = -HEIGHT * (1 - climb);
  state.coffin.position.y = offset;
  if (rise < 1) buryCoffin(emergence, offset);
  else surfaceCoffin(emergence);
  const slam = age < LID_SLAM_MS ? 0 : Math.exp(-(age - LID_SLAM_MS) / 80);
  state.coffin.rotation.z = Math.sin(age * .055) * .022 * strain + Math.sin((age - LID_SLAM_MS) * .05) * .025 * slam;
  state.coffin.rotation.x = Math.cos(age * .043) * .014 * strain;

  const opened = smoothstep(age, RISE_END_MS, LID_OPEN_MS);
  const closing = THREE.MathUtils.clamp((age - LID_OPEN_MS) / (LID_SLAM_MS - LID_OPEN_MS), 0, 1);
  state.lid.rotation.y = LID_ANGLE * opened * (1 - closing ** 3);
  state.interior.visible = age > RISE_END_MS && age < LID_SLAM_MS;

  const vanish = 1 - smoothstep(age, LID_SLAM_MS, TOMB_EMERGENCE_MS);
  emergence.sigilPaint.opacity = smoothstep(age, 0, RISE_START_MS) * vanish * (.8 + Math.sin(age * .02) * .15);
  emergence.sigil.scale.setScalar(lerp(.25, 1, 1 - (1 - Math.min(1, age / 320)) ** 3));
  emergence.sigil.rotation.y = age * .0011;

  // One wave as the ground breaks, another as the lid slams.
  const slammed = age >= LID_SLAM_MS;
  const wave = THREE.MathUtils.clamp((age - (slammed ? LID_SLAM_MS : RISE_START_MS)) / (slammed ? 340 : 600), 0, 1);
  emergence.dust.scale.setScalar(lerp(.45, .95, 1 - (1 - wave) ** 2));
  emergence.dustPaint.opacity = age < RISE_START_MS ? 0 : .5 * (1 - wave);

  emergence.puffPaint.opacity = .34 * smoothstep(age, RISE_START_MS, 450) * (1 - smoothstep(age, 950, 1600));
  emergence.puffs.forEach((puff, i) => {
    const angle = i / PUFFS * Math.PI * 2 + .3, drift = Math.min(1, age / 1600);
    const reach = .5 + drift * .32;
    puff.position.set(Math.cos(angle) * reach, .08 + drift * (.12 + i % 3 * .07), Math.sin(angle) * reach);
    puff.scale.setScalar(.45 + drift * (.7 + i % 2 * .3));
  });
  emergence.chips.forEach((chip, i) => {
    const flight = (age - RISE_START_MS - i % 4 * 170) / 560;
    chip.visible = flight > 0 && flight < 1;
    if (!chip.visible) return;
    const angle = i * 2.4, reach = .42 + flight * (.3 + i % 3 * .07);
    chip.position.set(Math.cos(angle) * reach, .05 + 4 * flight * (1 - flight) * (.4 + i % 5 * .1), Math.sin(angle) * reach);
    chip.rotation.set(age * .009 + i, age * .006, i);
    chip.scale.setScalar((.7 + i % 3 * .3) * (1 - flight ** 4));
  });
  // Freed souls spiral upward while the lid is open.
  const soul = THREE.MathUtils.clamp((age - RISE_END_MS - 60) / 800, 0, 1);
  emergence.wispPaint.opacity = Math.sin(soul * Math.PI) * .9;
  emergence.wisps.forEach((wisp, i) => {
    const angle = state.facing + i * Math.PI * 2 / WISPS + soul * 5;
    const reach = .3 + Math.sin(soul * Math.PI) * .38;
    wisp.position.set(Math.sin(angle) * reach, 1 + soul * (1.5 + i * .22), Math.cos(angle) * reach);
    wisp.scale.setScalar(1.25 - soul * .6);
  });
}
