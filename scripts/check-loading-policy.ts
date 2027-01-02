import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdirSync, writeFileSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { STARTUP_CHARACTERS, assetsForScene, artworkForCharacters } from '../src/game-asset-catalog.ts';
import { initializeSceneTextures, registerFadeVariant } from '../src/material-warmup.ts';
import { prewarmPointLightVariants } from '../src/shader-warmup.ts';
import { prepareJohnSpiritTransition, updateJohnSpiritTransition } from '../src/johnChristTransition.ts';
import { EventLoopProbe } from '../server/event-loop-probe.ts';
import { gameAssetsPlugin } from '../build/game-assets-plugin.ts';
import { waitForOnlineMatchResources } from '../src/online-session.ts';

assert.equal(await waitForOnlineMatchResources(Promise.resolve()), true, 'Cached online assets are immediately ready.');
let completeResources!: () => void;
const slowResources = new Promise<void>(resolve => { completeResources = resolve; });
assert.equal(await waitForOnlineMatchResources(slowResources, 1), false, 'A stalled online asset does not hold match startup.');
completeResources();
assert.equal(await waitForOnlineMatchResources(slowResources), true, 'The asset still finishes in the background.');
await assert.rejects(waitForOnlineMatchResources(Promise.reject(Error('broken asset'))), /broken asset/);

const startup = assetsForScene(undefined, STARTUP_CHARACTERS);
assert.ok(!startup.some(path => /spectre|arena-|perimeter|column|textures\//.test(path)));
for (const name of ['john-christ-justice', 'john-christ-scepter', 'obi-wan-meditation', 'sting', 'excalibur', 'moonlight', 'lightbringer']) {
  assert.ok(startup.includes(`models/${name}.glb`), `${name} must not wait for its first spell`);
}
assert.ok(artworkForCharacters('./assets/icons/skull.png', []));
assert.ok(!artworkForCharacters('./assets/combat-portraits/spectre.attack.webp', STARTUP_CHARACTERS));

// Exercise the actual loader/cache/attachment ledger with in-memory image/GLTF adapters.
// No browser or HTTP server is used. Only Vite's build-time expressions are substituted.
const fixture = resolve('output/check-loading-policy/loader.mjs');
mkdirSync(resolve('output/check-loading-policy'), { recursive: true });
let source = readFileSync('src/game-assets.ts', 'utf8');
const artwork = Object.fromEntries(['combat-portraits', 'character-profiles', 'icons'].flatMap(directory =>
  readdirSync(`src/assets/${directory}`).filter(name => /\.(avif|png|webp|svg)$/i.test(name)).map(name =>
    [`./assets/${directory}/${name}`, `/artwork/${directory}/${name}`])));
source = source.replace(/import\.meta\.glob<string>\(\[[\s\S]*?\], \{ eager: true, query: '\?url', import: 'default' \}\)/, JSON.stringify(artwork));
source = source.replaceAll('import.meta.env.BASE_URL', JSON.stringify('/'));
source = source.replace(/from '(\.\/[^']+)'/g, (_, path) => `from '${pathToFileURL(resolve('src', path)).href}'`);
const plugin = gameAssetsPlugin();
const config = await (plugin.config as Function)({}, { command: 'build' });
const globals = ['Image', '__GRIDFALL_ASSETS__', '__GRIDFALL_ARTWORK_BYTES__'] as const;
const originalGlobals = globals.map(key => Object.getOwnPropertyDescriptor(globalThis, key));
const originalModelLoad = GLTFLoader.prototype.loadAsync;
const originalTextureLoad = THREE.TextureLoader.prototype.loadAsync;
const modelLoads: string[] = [], imageLoads: string[] = [], textureLoads: string[] = [];
class MemoryImage {
  set src(url: string) { imageLoads.push(url); queueMicrotask(() => this.onload?.()); }
  onload?: () => void;
  decode() { return Promise.resolve(); }
}
try {
  Object.defineProperty(globalThis, 'Image', { value: MemoryImage, configurable: true });
  for (const key of globals.slice(1)) Object.defineProperty(globalThis, key, { value: JSON.parse(config.define[key]), configurable: true });
  GLTFLoader.prototype.loadAsync = async function(url) {
    modelLoads.push(url);
    return { scene: new THREE.Group(), scenes: [], animations: [], cameras: [], asset: { version: '2.0' }, parser: {} as never, userData: {} };
  };
  THREE.TextureLoader.prototype.loadAsync = async function(url) { textureLoads.push(url); return new THREE.Texture(); };
  writeFileSync(fixture, ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext } }).outputText);
  const loader = await import(pathToFileURL(fixture).href);
  const events: { pending: number; blocking: number }[] = [];
  loader.onGameAssetActivity((value: { pending: number; blocking: number }) => events.push({ ...value }));
  await loader.prepareGameResources(undefined, STARTUP_CHARACTERS);
  await loader.settleGameAssetPreparations();
  assert.equal(modelLoads.length, startup.length);
  assert.equal(textureLoads.length, 0, 'No arena textures at startup');
  const imagesAfterStartup = imageLoads.length;
  assert.ok(imagesAfterStartup > 20, 'Portraits, profiles and icons are decoded at startup');
  for (const character of STARTUP_CHARACTERS) await loader.prepareGameResources(undefined, [character]);
  assert.equal(modelLoads.length, startup.length, 'Hover/first spell reuses parsed GLTFs');
  assert.equal(imageLoads.length, imagesAfterStartup, 'Hover/first spell reuses decoded artwork');
  assert.ok(events.every(event => event.blocking === 0), 'Incidental attachments do not request the loading banner');
  let release!: () => void;
  const blocking = loader.trackGameAssetPreparation(new Promise<void>(done => { release = done; }), true);
  assert.equal(events.at(-1)?.blocking, 1);
  release(); await blocking;
  assert.deepEqual([events.at(-1)?.pending, events.at(-1)?.blocking], [0, 0]);
  await loader.prepareGameResources('trench', ['john-christ', 'merylin']);
  assert.ok(textureLoads.length > 0);
  assert.equal(imageLoads.length, imagesAfterStartup);
  assert.equal(modelLoads.length, startup.length + assetsForScene('trench', []).filter(path => path.endsWith('.glb')).length);
} finally {
  GLTFLoader.prototype.loadAsync = originalModelLoad;
  THREE.TextureLoader.prototype.loadAsync = originalTextureLoad;
  globals.forEach((key, index) => {
    if (originalGlobals[index]) Object.defineProperty(globalThis, key, originalGlobals[index]!);
    else Reflect.deleteProperty(globalThis, key);
  });
  unlinkSync(fixture);
}

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
const hidden = new THREE.Group(); hidden.visible = false; scene.add(hidden);
const texture = new THREE.Texture(), other = new THREE.Texture();
const material = new THREE.MeshStandardMaterial({ map: texture, normalMap: texture });
const shader = new THREE.ShaderMaterial({ uniforms: { image: { value: other } } });
hidden.add(new THREE.Mesh(new THREE.BoxGeometry(), material), new THREE.Mesh(new THREE.BoxGeometry(), shader));
const uploads: THREE.Texture[] = [];
initializeSceneTextures({ initTexture(value) { uploads.push(value); } }, scene);
assert.deepEqual(new Set(uploads), new Set([texture, other]), 'Hidden forms, weapon maps and shader uniforms upload once per texture');
registerFadeVariant(material, { transparent: true, alphaHash: false, alphaToCoverage: true });
const modes: boolean[] = [];
await prewarmPointLightVariants({ async compileAsync() { modes.push(material.transparent); return new Set(); } }, scene, camera, 1);
assert.deepEqual(modes, [false, true, false, true], 'Resting and transition variants warm for each light count');
assert.equal(material.transparent, false);
assert.equal(material.alphaToCoverage, false);
await assert.rejects(prewarmPointLightVariants({ async compileAsync() {
  if (material.transparent) throw Error('driver failure');
  return new Set();
} }, scene, camera, 0), /driver failure/);
assert.equal(material.transparent, false, 'Failure restores material flags');
assert.equal(material.alphaToCoverage, false);

const john = new THREE.Group();
prepareJohnSpiritTransition(john);
const transition = john.getObjectByName('JohnSpiritTransition')!;
assert.ok(transition && !transition.visible);
const children = transition.children.slice();
for (const blend of [0, .1, .5, 1, .3, 0]) updateJohnSpiritTransition(john, blend);
assert.deepEqual(transition.children, children, 'First transformation reuses prepared effects');
const probe = new EventLoopProbe(0);
assert.equal(probe.sample(250), undefined);
assert.equal(probe.sample(500), undefined);
assert.equal(probe.sample(1100), 350);
assert.equal(probe.sample(1350), undefined, 'A stall is not counted repeatedly');

const bootstrap = readFileSync('src/bootstrap.ts', 'utf8');
assert.ok(bootstrap.indexOf('await prepareGameResources(undefined, STARTUP_CHARACTERS)') < bootstrap.indexOf("main = await import('./main.ts')"));
assert.match(bootstrap, /screen\.hidden && blocking === 0/);
assert.match(bootstrap, /!startupReady/);

// The New Year postcard belongs to January 2027 only, including in a tab that stays open.
const page = readFileSync('index.html', 'utf8');
const seasonal = page.match(/<script id="seasonalLoading">([\s\S]*?)<\/script>/)![1];
let today = new Date(2026, 11, 31, 23, 59, 59), postcard: boolean | undefined, reopen!: () => void;
class LocalDate { getFullYear() { return today.getFullYear(); } getMonth() { return today.getMonth(); } }
class Observer { constructor(update: () => void) { reopen = update; } observe(_: unknown, options: object) {
  assert.deepEqual(options, { attributes: true, attributeFilter: ['hidden'] });
} }
new Function('document', 'Date', 'MutationObserver', seasonal)({ getElementById: (id: string) => {
  assert.equal(id, 'assetLoading');
  return { classList: { toggle(name: string, on: boolean) { assert.equal(name, 'new-year-2027'); postcard = on; } } };
} }, LocalDate, Observer);
assert.equal(postcard, false, 'No postcard before the New Year');
for (const [date, shown] of [[new Date(2027, 0, 1), true], [new Date(2027, 0, 31, 23, 59, 59), true],
  [new Date(2027, 1, 1), false], [new Date(2028, 0, 1), false]] as const) {
  today = date; reopen();
  assert.equal(postcard, shown, `Postcard at ${date}`);
}
// Overriding display would defeat #assetLoading[hidden], which has the same specificity.
assert.doesNotMatch(page.match(/#assetLoading\.new-year-2027 \{([^}]*)\}/)![1], /display/);
console.log('Loading policy checks passed: startup roster/forms/weapons/artwork, parsed and decoded cache reuse, explicit loading scopes, hidden texture uploads, transition shader variants, server stall probe and the January 2027 postcard.');
