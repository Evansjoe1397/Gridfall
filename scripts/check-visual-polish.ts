import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as THREE from 'three';
import ts from 'typescript';
import { LORDAERON_ARENA, NAGRAND_ARENA, THE_PIPE_ARENA, THE_TRENCH_ARENA, type ArenaDefinition } from '../shared/arenas.ts';
import { cellLabel, type Cell } from '../shared/game.ts';
import { PIPE_BASIN_DEPTH } from '../src/pipe-surfaces.ts';
import { fillRampGeometry } from '../src/solid-ramp-geometry.ts';
import { trenchFoundationGeometry } from '../src/trench-foundation.ts';
import { ArenaPolishLighting, filmicToneMapping, polishedNagrandTiles, polishedTileGeometry, visualPolish } from '../src/visual-polish.ts';

// No browser/WebGL needed: verify reversible scene state and gameplay dimensions.
assert.equal(visualPolish.enabled, true);
assert.equal(polishedNagrandTiles('nagrand'), true, 'Nagrand must use polished tiles by default');
assert.equal(filmicToneMapping.enabled, false);
const renderer = { toneMapping: THREE.NoToneMapping, toneMappingExposure: 1 } as THREE.WebGLRenderer;
const key = new THREE.DirectionalLight(0xffffff, 2.8);
key.position.set(4, 18, 5);
Object.assign(key.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 0.5, far: 60 });
key.shadow.bias = -0.00025; key.shadow.normalBias = 0.035;
const fill = new THREE.DirectionalLight(0xffb56b, 0);
const ambient = new THREE.HemisphereLight(0xbde8dc, 0x07100e, 1.6);
const controller = new ArenaPolishLighting();
const context = { arena: 'nagrand', width: 8, height: 8, center: new THREE.Vector3(0, 0.12, 0) };
const snapshot = () => ({
  renderer: [renderer.toneMapping, renderer.toneMappingExposure],
  key: [key.color.toArray(), key.position.toArray(), key.intensity],
  fill: [fill.color.toArray(), fill.intensity], ambient: [ambient.color.toArray(), ambient.intensity],
  shadow: [key.shadow.camera.left, key.shadow.camera.right, key.shadow.camera.top, key.shadow.camera.bottom, key.shadow.bias, key.shadow.normalBias],
});
const original = snapshot();
visualPolish.enabled = false;
assert.equal(polishedNagrandTiles('nagrand'), false, 'Disabling polish restores the older tile options');
controller.apply(renderer, key, fill, ambient, context);
assert.deepEqual(snapshot(), original, 'Disabled polish must be a no-op');
visualPolish.enabled = true;
assert.equal(polishedNagrandTiles('nagrand'), true);
for (const arena of ['trench', 'lordaeron', 'pipe']) assert.equal(polishedNagrandTiles(arena), false);
for (let round = 0; round < 5; round++) {
  controller.apply(renderer, key, fill, ambient, context);
  assert.equal(renderer.toneMapping, THREE.NoToneMapping, 'Shift+V must not enable filmic tone mapping');
  const first = snapshot();
  controller.apply(renderer, key, fill, ambient, context);
  assert.deepEqual(snapshot(), first, 'Repeated application must not accumulate light changes');
  controller.restore();
  assert.deepEqual(snapshot(), original, 'Disabling must restore the exact baseline');
}
for (const lighting of [false, true]) for (const color of [false, true]) {
  visualPolish.lighting = lighting; filmicToneMapping.enabled = color;
  controller.apply(renderer, key, fill, ambient, context);
  assert.equal(renderer.toneMapping, color ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping);
  if (!lighting) assert.deepEqual(snapshot().key, original.key);
  controller.restore(); assert.deepEqual(snapshot(), original);
}
visualPolish.lighting = true;
filmicToneMapping.enabled = false;

// Shift+B changes only renderer color processing with Shift+V either on or off.
for (const arena of ['nagrand', 'trench', 'lordaeron', 'pipe']) {
  for (const polish of [false, true]) {
    visualPolish.enabled = polish;
    controller.apply(renderer, key, fill, ambient, { ...context, arena });
    const beforeToneMapping = snapshot();
    filmicToneMapping.enabled = true;
    controller.apply(renderer, key, fill, ambient, { ...context, arena });
    const afterToneMapping = snapshot();
    assert.deepEqual(afterToneMapping.renderer, [THREE.ACESFilmicToneMapping, 1.12]);
    const { renderer: beforeRenderer, ...beforeLighting } = beforeToneMapping;
    const { renderer: afterRenderer, ...afterLighting } = afterToneMapping;
    assert.deepEqual(afterLighting, beforeLighting, 'Shift+B must not alter lights or shadows');
    visualPolish.enabled = !polish;
    controller.apply(renderer, key, fill, ambient, { ...context, arena });
    assert.equal(renderer.toneMapping, THREE.ACESFilmicToneMapping, 'Shift+V must preserve Shift+B state');
    visualPolish.enabled = polish;
    filmicToneMapping.enabled = false;
    controller.apply(renderer, key, fill, ambient, { ...context, arena });
    assert.deepEqual(snapshot(), beforeToneMapping, 'Shift+B off must restore exactly');
    controller.restore();
    assert.deepEqual(snapshot(), original);
  }
}
visualPolish.enabled = true;
// Simulate switching to dawn while active: restore, update baseline, reapply.
controller.apply(renderer, key, fill, ambient, context); controller.restore();
key.position.set(-7, 11, -4); key.color.setHex(0xfff0d2); key.intensity = 3.35;
fill.intensity = 0.75; ambient.intensity = 1.45;
const dawn = snapshot();
controller.apply(renderer, key, fill, ambient, { ...context, arena: 'lordaeron', height: 11 });
controller.restore(); assert.deepEqual(snapshot(), dawn);
controller.apply(renderer, key, fill, ambient, context);
controller.apply(renderer, key, fill, ambient, { ...context, arena: 'pipe' });
assert.deepEqual(snapshot(), dawn, 'Switching to unfinished Pipe must restore the baseline');

for (const height of [0.16, 0.92]) {
  const geometry = polishedTileGeometry(height, 3, 2);
  geometry.computeBoundingBox();
  const size = geometry.boundingBox!.getSize(new THREE.Vector3());
  assert.ok(Math.abs(size.x - 1.72) < 0.00001 && Math.abs(size.z - 1.72) < 0.00001);
  assert.ok(Math.abs(size.y - height) < 0.00001, 'Bevel must preserve tile elevations');
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
  mesh.updateMatrixWorld();
  const raycaster = new THREE.Raycaster(new THREE.Vector3(0, 5, 0), new THREE.Vector3(0, -1, 0));
  const hit = raycaster.intersectObject(mesh)[0];
  assert.ok(hit && Math.abs(hit.point.y - height / 2) < 0.00001, 'Cell center remains pickable at the original surface');
  geometry.dispose(); mesh.material.dispose();
}

// Evaluate the production placement and ramp geometry with Three.js on the CPU.
const source = ts.createSourceFile('main.ts', readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true);
const terrainDefinitions = [
  'LORDAERON_HIGHGROUND_TOP_Y', 'LORDAERON_SLIDE_TOP_Y', 'LOWGROUND_TOP_Y', 'STANDARD_HIGHGROUND_TOP_Y',
  'SLIDE_RAMP_LOW_EDGE', 'SLIDE_RAMP_HIGH_EDGE', 'SLIDE_RAMP_START_Y', 'TRENCH_TILE_DEPTH',
  'trenchTileDepth', 'slideRampHeight', 'createSlideRamp', 'worldPosition', 'questMarkerPosition',
];
const terrainCode = terrainDefinitions.map((name) => {
  const statement = source.statements.find(node =>
    (ts.isFunctionDeclaration(node) && node.name?.text === name)
    || (ts.isVariableStatement(node) && node.declarationList.declarations.some(declaration => declaration.name.getText(source) === name)));
  assert.ok(statement, name);
  return statement.getText(source);
}).join('\n');
let arena: ArenaDefinition = NAGRAND_ARENA;
const gameState = { elevations: {} as Record<string, number> };
const terrain = runInNewContext(ts.transpile(terrainCode + '\n({ worldPosition, createSlideRamp, questMarkerPosition });', { target: ts.ScriptTarget.ES2022 }), {
  THREE, gameState, cellLabel, fillRampGeometry, PIPE_BASIN_DEPTH,
  visualArena: () => arena, visualBoardWidth: () => arena.width, visualBoardHeight: () => arena.height,
}) as { worldPosition: (cell: Cell) => THREE.Vector3; createSlideRamp: (cell: Cell, color: number) => THREE.Group; questMarkerPosition: (cell: Cell) => THREE.Vector3 };
const cell = (label: string): Cell => ({ x: label.charCodeAt(0) - 64, y: Number(label.slice(1)) - 1 });
function closeHeight(actual: number, expected: number, message: string, tolerance = 0.00001) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${message}: expected ${expected}, got ${actual}`);
}
for (const definition of [NAGRAND_ARENA, THE_PIPE_ARENA, THE_TRENCH_ARENA, LORDAERON_ARENA]) {
  arena = definition;
  gameState.elevations = Object.fromEntries(arena.highground.map(label => [label, 1]));
  const standard = arena.id !== 'lordaeron';
  for (const label of arena.highground) {
    closeHeight(terrain.worldPosition(cell(label)).y, standard ? 0.84 : 1.08, `${arena.id} ${label} standing surface`);
  }
  for (const label of arena.slideSquares ?? []) {
    const square = cell(label);
    const ramp = terrain.createSlideRamp(square, 0xffffff);
    const surface = ramp.getObjectByName('SlideRampSurface');
    assert.ok(surface instanceof THREE.Mesh, `${arena.id} ${label} has a ramp surface`);
    const depth = arena.trenchSquares?.includes(label) ? arena.id === 'pipe' ? PIPE_BASIN_DEPTH : 0.32 : 0;
    closeHeight(surface.geometry.boundingBox!.max.y - depth, standard ? 0.84 : 0.46, `${arena.id} ${label} upper ramp edge`);
    const ray = new THREE.Raycaster(new THREE.Vector3(0, 2, 0), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(surface)[0];
    assert.ok(hit, `${arena.id} ${label} ramp center is pickable`);
    closeHeight(terrain.worldPosition(square).y, hit.point.y - depth, `${arena.id} ${label} standing position matches the ramp`, 0.02);
  }
  if (arena.id === 'nagrand' || arena.id === 'pipe') {
    closeHeight(terrain.questMarkerPosition({ x: 4.5, y: 3.5 }).y, 0.84, `${arena.id} Hot Potato rests above the center ridge`);
  }
}

const foundation = new THREE.Mesh(trenchFoundationGeometry(19.26, 0.32, -0.08), new THREE.MeshBasicMaterial());
const groundHeight = (x: number, z: number) =>
  new THREE.Raycaster(new THREE.Vector3(x, 2, z), new THREE.Vector3(0, -1, 0)).intersectObject(foundation)[0]?.point.y;
closeHeight(groundHeight(0, 2.88)!, -0.09, 'The gap between upper tiles has a flush backing');
closeHeight(groundHeight(8, 0)!, -0.09, 'The perimeter apron reaches beyond the playable board');
closeHeight(groundHeight(0, 0)!, -0.41, 'The exposed trench seams have a recessed backing');
closeHeight(groundHeight(9, 0)!, -0.44, 'The foundation still supports the outer perimeter at its original depth');
const trenchWall = new THREE.Raycaster(new THREE.Vector3(0, -0.25, 0), new THREE.Vector3(0, 0, 1)).intersectObject(foundation)[0];
assert.ok(trenchWall, 'The change in height is closed by a retaining wall');
closeHeight(trenchWall.point.z, 1.92, 'The retaining wall meets the Trench boundary');
assert.ok(foundation.geometry.attributes.uv.count === foundation.geometry.attributes.position.count, 'Every foundation face receives texture coordinates');
foundation.geometry.dispose();
foundation.material.dispose();

visualPolish.enabled = false;
console.log('Visual polish: reversible lighting, tone mapping, tile dimensions, terrain and ramp alignment, Trench foundation, quest markers and raycasting passed.');
