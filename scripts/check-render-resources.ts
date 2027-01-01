import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import ts from 'typescript';
import { installHeadlessTextures } from './headless-gltf-textures.ts';
import { intersectBoardTargets } from '../src/board-picking.ts';
import { applyCharacterHologram, disposeCharacterHologram } from '../src/characterHologram.ts';
import { CRATE_SIZE, fractureCrate, prepareCrateFractures } from '../src/crate-fracture.ts';
import { syncCrateDamage } from '../src/crate-damage.ts';
import { disposeModelResources, fitArenaProp, registerModelTemplate } from '../src/model-resources.ts';
import { createLens, disposeLens } from '../src/lens-model.ts';
import { addSpiritGuardianVisuals, disposeSpiritGuardianVisuals, updateSpiritGuardianVisuals } from '../src/spiritGuardianVisuals.ts';
import { createSpiritGuardian } from '../src/spiritGuardianModel.ts';
import { createWrecknaFigure, disposeWrecknaFigure, wrecknaFigure } from '../src/wrecknaModel.ts';
import { disposeKazkaFigure, kazkaFigure } from '../src/kazkaModel.ts';
import { disposeTsuruFigure, tsuruFigure } from '../src/tsuruModel.ts';
import { addTombCoffin, primeTombModel } from '../src/wreckna-tomb.ts';
import { disposePyroChargeVisuals } from '../src/pyro-charge-visuals.ts';
import { disposePyrodashVisuals } from '../src/pyrodash-visuals.ts';
import { disposeFlameWardVisuals } from '../src/flame-ward-visuals.ts';

const ast = ts.createSourceFile('main.ts', readFileSync('src/main.ts', 'utf8'), ts.ScriptTarget.Latest, true);
const functions = new Set(['ensureCharacterHitArea', 'improveImportedTextureQuality', 'installArenaProp',
  'installImportedShield', 'createProceduralOrkkShieldObject', 'disposeTemporaryCharacterBody', 'removeArenaObjectVisual',
  'disposeWeaverHologram', 'createWrecknaTomb', 'removeCharacterVisual']);
const body = ast.statements.filter(s => ts.isFunctionDeclaration(s) && functions.has(s.name?.text ?? ''))
  .map(s => s.getText(ast)).join('\n');
const scene = new THREE.Scene(), wrecknaLichTexture = new THREE.Texture();
const weaverHolograms = new Map();
const code: Record<string, any> = { THREE, scene, addTombCoffin, weaverHolograms, wrecknaLichTexture, disposeCharacterHologram,
  disposeWrecknaFigure, wrecknaFigure, disposeKazkaFigure, kazkaFigure, disposeTsuruFigure, tsuruFigure, disposePyroChargeVisuals, disposePyrodashVisuals, disposeFlameWardVisuals,
  disposeSpiritGuardianVisuals, disposeLens, holyFireAnimations: [], shizzleVisuals: new Map(),
  disposeModelResources, fitArenaProp, renderer: { capabilities: { getMaxAnisotropy: () => 16 } },
  targetHighlightsDirty: false, settleOrkkShieldAtRest() {} };
runInNewContext(ts.transpile(body, { target: ts.ScriptTarget.ES2022 }), code);

function track(resource: THREE.Material | THREE.Texture | THREE.BufferGeometry | THREE.InstancedMesh) {
  let count = 0;
  resource.addEventListener('dispose', () => count++);
  return () => count;
}

// The provisional Da Orkk body can already have an imported shield installed.
const shieldTemplate = new THREE.Group();
const source = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
source.name = 'Ironbound_Obelisk';
const socket = new THREE.Object3D();
socket.name = 'Shield_Release_Socket';
shieldTemplate.add(source, socket);
registerModelTemplate(shieldTemplate);
const sharedShield = track(source.geometry);
const provisionalBody = new THREE.Group();
const shield = code.createProceduralOrkkShieldObject();
provisionalBody.add(shield);
const fallback = shield.children.map((mesh: THREE.Mesh) => track(mesh.geometry));
code.installImportedShield(shield, { scene: shieldTemplate });
const shieldPaint = track(shield.children[0].material);
code.disposeTemporaryCharacterBody(provisionalBody);
console.log({ fallbackDisposed: fallback.map((count: () => number) => count()), sharedShieldDisposed: sharedShield() });
assert.equal(sharedShield(), 0, 'Replacing a fallback must not dispose the GLTF shield in other instances');
assert.deepEqual([...fallback].map(count => count()), [1, 1, 1, 1, 1]);
assert.equal(shieldPaint(), 1);

const texture = new THREE.Texture();
const qualityModel = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map: texture, normalMap: texture }));
for (let i = 0; i < 20; i++) code.improveImportedTextureQuality(qualityModel.clone());
assert.equal(texture.anisotropy, 16);
assert.equal(texture.version, 1, 'Reused prop textures are only marked for upload when settings change');

const hitRoot = new THREE.Group();
code.ensureCharacterHitArea(hitRoot);
const proxy = hitRoot.getObjectByName('CharacterHitArea') as THREE.Mesh;
assert.equal(proxy.material.visible, false, 'Invisible hit areas need no draw');
const ray = new THREE.Raycaster(new THREE.Vector3(0, 5, 0), new THREE.Vector3(0, -1, 0));
assert.equal(intersectBoardTargets(ray, [hitRoot])[0].object, proxy);

const loader = new GLTFLoader();
installHeadlessTextures(loader);
const load = (name: string) => loader.parseAsync(Uint8Array.from(readFileSync('public/models/' + name + '.glb')).buffer, '');
const crate = await load('arena-crate-square');
registerModelTemplate(crate.scene);
const before = performance.now();
await prepareCrateFractures(crate.scene);
console.log({ nodeCratePreparationMs: +(performance.now() - before).toFixed(3) });

for (const damaged of [false, true]) {
  const times: number[] = [];
  let panels: THREE.BufferGeometry[] | undefined;
  for (let i = 0; i <= 100; i++) {
    const root = new THREE.Group(), fallback = new THREE.Group();
    root.userData.objectKind = 'wooden-box';
    root.add(fallback);
    scene.add(root);
    code.installArenaProp(root, fallback, crate, 'ArenaCrateImportedModel', CRATE_SIZE);
    syncCrateDamage(root, damaged);
    const model = root.getObjectByName('ArenaCrateImportedModel')!;
    const boards = root.getObjectByName('DamagedCrateBoards');
    const shell = model.children[0] as THREE.Mesh;
    root.position.set(i * .2, 0, -i * .3);
    root.rotation.y = (i % 4) * Math.PI / 2;
    // Catch a first-play or rotation-dependent cache miss, even on a fast CPU.
    const convert = shell.geometry.toNonIndexed;
    shell.geometry.toNonIndexed = () => assert.fail('Imported shells must be clipped during loading');
    const start = performance.now();
    const fragments = fractureCrate(root, model);
    if (boards) fragments.push(...fractureCrate(root, boards));
    times.push(performance.now() - start);
    shell.geometry.toNonIndexed = convert;
    assert.equal(fragments.length, damaged ? 30 : 6);
    assert.equal(fragments.reduce((n, mesh) => n + mesh.geometry.attributes.position.count, 0), damaged ? 69004 : 64520);
    panels ??= fragments.slice(0, 6).map(mesh => mesh.geometry);
    panels.forEach((panel, j) => assert.equal(fragments[j].geometry, panel));
    const other = fractureCrate(root, model);
    fragments[0].material.opacity = .1;
    assert.equal(other[0].material.opacity, 1, 'Fading shards only mutate the intended crate');
    root.add(...fragments, ...other);
    const shellPaint = track(shell.material), shardPaint = track(fragments[0].material);
    const panel = track(fragments[0].geometry), sharedShell = track(shell.geometry);
    const plank = boards && track(fragments[6].geometry);
    code.removeArenaObjectVisual(root);
    assert.equal(root.parent, null);
    assert.equal(shellPaint(), 1);
    assert.equal(shardPaint(), 1);
    assert.equal(panel(), 0);
    assert.equal(sharedShell(), 0);
    if (plank) assert.equal(plank(), 1);
  }
  const first = times.shift()!;
  times.sort((a, b) => a - b);
  console.log({ damaged, nodeFractureMs: { first, p50: times[49], p95: times[94], p99: times[98], max: times[99] } });
}

const tombAsset = load('wreckna-tomb');
registerModelTemplate((await tombAsset).scene);
await primeTombModel(tombAsset);
code.loadTombModel = () => tombAsset;
code.trackGameAssetPreparation = (pending: Promise<void>) => pending;
const tombTexture = track(wrecknaLichTexture);
for (let i = 0; i < 10; i++) {
  const tomb = code.createWrecknaTomb();
  const icon = track(tomb.getObjectByName('WrecknaTombLichIcon').material);
  const coffin = tomb.getObjectByName('TombBody').getObjectByProperty('isMesh', true);
  const wood = track(coffin.material);
  const boards = track(coffin.geometry); // Shared by every Tomb.
  const guardian = new THREE.Group();
  guardian.userData.objectKind = 'spirit-guardian';
  addSpiritGuardianVisuals(guardian);
  const mantle = track((guardian.getObjectByName('GuardianMantle') as THREE.Mesh).geometry);
  const lens = createLens(0xff0000);
  lens.userData.objectKind = 'lens';
  const stripe = track((lens.getObjectByName('LensOwnerStripe') as THREE.Mesh).material);
  const frame = track((lens.getObjectByName('LensGoldRim') as THREE.Mesh).geometry);
  scene.add(guardian, tomb, lens);
  for (const root of [guardian, tomb, lens]) code.removeArenaObjectVisual(root);
  assert.deepEqual([icon(), wood(), boards(), mantle(), stripe(), frame(), tombTexture()], [1, 1, 0, 1, 1, 0, 0]);
}

// The summon settles into its resting pose; Guardians own materials and share one sculpt.
for (const level of [1, 2, 3]) {
  const guardian = createSpiritGuardian(level), twin = createSpiritGuardian(level);
  const armour = (root: THREE.Object3D) => root.getObjectByName('GuardianArmour') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  assert.notEqual(armour(guardian).material, armour(twin).material);
  assert.equal(armour(guardian).geometry, armour(twin).geometry);
  for (let frame = 0; frame < 300; frame++) updateSpiritGuardianVisuals(guardian, 1 / 60);
  assert.equal(guardian.getObjectByName('GuardianBeam')!.visible, false);
  assert.ok(armour(guardian).material.userData.guardianReveal.guardianReveal.value > 10, 'The figure is fully revealed.');
  assert.equal(Boolean(guardian.getObjectByName('GuardianHaloRays')), level === 3);
  guardian.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(new THREE.Vector3(0, 1.2, 5), new THREE.Vector3(0, 0, -1));
  assert.equal(intersectBoardTargets(ray, [guardian])[0]?.object.name, 'CharacterHitArea');
  const painted = track(armour(guardian).material), other = track(armour(twin).material);
  disposeSpiritGuardianVisuals(guardian);
  assert.deepEqual([painted(), other()], [1, 0]);
  disposeSpiritGuardianVisuals(twin);
}

const asset = await load('wreckna');
registerModelTemplate(asset.scene);
const pending: Promise<void>[] = [];
const figure = createWrecknaFigure(0x333333, Promise.resolve(asset), p => pending.push(p));
await Promise.all(pending);
code.ensureCharacterHitArea(figure);
const area = track((figure.getObjectByName('CharacterHitArea') as THREE.Mesh).geometry);
const base = track((figure.getObjectByName('WrecknaBase') as THREE.Mesh).material);
scene.add(figure);
code.removeCharacterVisual(figure);
assert.deepEqual([base(), area()], [1, 1]);

// A hologram owns a copied skeleton and holographic surface. It borrows
// geometry and original materials from a live character, including props.
const template = new THREE.Group();
const skinned = new THREE.SkinnedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
const bone = new THREE.Bone();
skinned.add(bone); skinned.bind(new THREE.Skeleton([bone]));
template.add(skinned);
registerModelTemplate(template);
const sourceGeometry = track(skinned.geometry), sourceMaterial = track(skinned.material);
for (let i = 0; i < 10; i++) {
  const live = clone(template) as THREE.Group;
  const body = live.children[0] as THREE.SkinnedMesh;
  body.material = skinned.material.clone();
  const privateMaterial = track(body.material);
  body.skeleton.computeBoneTexture();
  const liveBoneTexture = track(body.skeleton.boneTexture!);
  const hologram = clone(live);
  const copy = hologram.children[0] as THREE.SkinnedMesh;
  copy.skeleton.computeBoneTexture();
  const copiedBoneTexture = track(copy.skeleton.boneTexture!);
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.Texture() }));
  const labelTexture = track(label.material.map!);
  applyCharacterHologram(hologram, true, () => new THREE.MeshBasicMaterial());
  const alternate = track(copy.material);
  hologram.add(label);
  scene.add(hologram, live);
  weaverHolograms.set('P1', { group: hologram, label });
  code.disposeWeaverHologram('P1');
  assert.deepEqual([copiedBoneTexture(), alternate(), labelTexture(), liveBoneTexture(), privateMaterial()], [1, 1, 1, 0, 0]);
  applyCharacterHologram(live, true, () => new THREE.MeshBasicMaterial());
  const temporary = track(body.material);
  if (i % 2) applyCharacterHologram(live, false, () => assert.fail());
  code.removeCharacterVisual(live);
  assert.deepEqual([liveBoneTexture(), privateMaterial(), temporary(), sourceGeometry(), sourceMaterial()], [1, 1, 1, 0, 0]);
}
assert.equal(scene.children.length, 0);
console.log('Resource checks passed for prepared GLB fragments, private materials, shared textures, picking and cloned skeletons.');
