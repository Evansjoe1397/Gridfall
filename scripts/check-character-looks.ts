import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { installHeadlessTextures } from './headless-gltf-textures.ts';
import { assetsForScene, GAME_MODEL_PATHS, STARTUP_CHARACTERS } from '../src/game-asset-catalog.ts';
import { attachJohnHealthAnchor } from '../src/johnChristVisuals.ts';
import { ManaComets, MANA_COMETS } from '../src/manaComets.ts';
import { splitObiWanLightsaberGeometry } from '../src/obiWanLightsaberGeometry.ts';
import { CHARACTER_LOOKS, characterLookFor, LOOK_CHARACTERS, type GameStateWithCharacterLooks, type LookCharacter } from '../shared/character-look.ts';
import { applyCommand, createBestOfThreeState, grantMana, type GameState, type PlayerState } from '../shared/game.ts';
import { clientSchemas } from '../shared/protocol.ts';
import { MatchReplayRecorder, ReplayCursor } from '../shared/match-replay.ts';
import { Lobby } from '../server/lobby.ts';
import { onlineView } from '../server/online-view.ts';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
installHeadlessTextures(loader);
const file = (path: string) => new URL(`../${path}`, import.meta.url);
async function load(name: string) {
  const bytes = readFileSync(file(`public/models/${name}.glb`));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, '');
}
const classics: Record<LookCharacter, { files: string[]; body: string }> = {
  fyrebanks: { files: ['crimson-archmage', 'fyrebanks-block', 'fyrebanks-cast-2', 'fyrebanks-pilot', 'fyrebanks-shoved'], body: 'Mesh_0' },
  'john-christ': { files: ['john-christ'], body: 'char1' },
  shinobi: { files: ['obi-wan-optimized'], body: 'char1' },
  magician: { files: ['celestial-archmage'], body: 'Archmage_Game_Body' },
};
/** Everything a look adds to the figure, and the bone that carries it. Nothing else may be there. */
const added: Record<LookCharacter, Record<string, string>> = {
  fyrebanks: { Look_eyes: 'Head', Look_monocle: 'Head' }, 'john-christ': { Look_eyes: 'Head', Look_halo: 'Head' },
  // Obi Wan has no floating objects; Logan's comets belong to his Mana, not to his model.
  shinobi: { Look_buckle: 'Spine02' }, magician: { Look_eyes: 'Head', Look_earring: 'Head', 'Look_rings-left': 'LeftHand', 'Look_rings-right': 'RightHand' },
};
const triangleCount = (model: THREE.Object3D) => {
  let triangles = 0;
  model.traverse(part => { if (part instanceof THREE.Mesh) triangles += part.geometry.index!.count / 3; });
  return triangles;
};
const skinnedBones = (model: THREE.Object3D) => {
  let bones: THREE.Bone[] = [];
  model.traverse(part => { if (part instanceof THREE.SkinnedMesh) bones = part.skeleton.bones; });
  return bones;
};
const meshTop = (model: THREE.Object3D) => {
  const point = new THREE.Vector3();
  let top = -Infinity;
  model.updateMatrixWorld(true);
  model.traverse(part => {
    if (!(part instanceof THREE.Mesh)) return;
    if (part instanceof THREE.SkinnedMesh) part.skeleton.update();
    for (let i = 0; i < part.geometry.getAttribute('position').count; i += 3) top = Math.max(top, part.getVertexPosition(i, point).applyMatrix4(part.matrixWorld).y);
  });
  return top;
};
const summary: string[] = [];

await Promise.all(LOOK_CHARACTERS.map(async character => {
  const assets = await Promise.all(classics[character].files.map(load));
  const clips = assets.flatMap(asset => asset.animations);
  assert.ok(clips.length > 0);
  for (const look of CHARACTER_LOOKS[character]) {
    assert.ok(existsSync(file(`src/assets/character-looks/${character}-${look}.webp`)), `${character} ${look} has a selector image`);
    assert.equal(clientSchemas['set-character-look'].safeParse({ character, look }).success, true);
    if (look === 'classic') continue;
    const name = `${character}-${look}`, asset = await load(name);
    // The original files hold the only copy of every clip, so a new one reaches all looks.
    assert.equal(asset.animations.length, 0, `${name} must not carry its own clips`);
    const classic = clone(assets[0].scene), model = clone(asset.scene);
    const bones = skinnedBones(model), originals = skinnedBones(classic);
    assert.deepEqual(bones.map(bone => bone.name), originals.map(bone => bone.name), `${name} has the same skeleton`);
    for (const clip of clips) for (const track of clip.tracks) {
      assert.ok(model.getObjectByName(track.name.split('.')[0]), `${name} can play ${clip.name}: ${track.name}`);
    }
    // Every joint moves exactly as on the original in every clip.
    const mixers = [classic, model].map(rig => new THREE.AnimationMixer(rig));
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    for (const clip of clips) {
      for (const mixer of mixers) { mixer.stopAllAction(); mixer.clipAction(clip).play(); }
      for (let step = 0; step < 8; step++) {
        for (const mixer of mixers) mixer.setTime(clip.duration * step / 8);
        classic.updateMatrixWorld(true); model.updateMatrixWorld(true);
        bones.forEach((bone, i) => assert.ok(bone.getWorldPosition(a).distanceTo(originals[i].getWorldPosition(b)) < 1e-4, `${name}: ${bone.name} in ${clip.name}`));
      }
    }
    const triangles = triangleCount(model);
    assert.ok(triangles < Math.max(115_000, triangleCount(classic) + (character === 'magician' ? 64_000 : 8_000)), `${name}: ${triangles} triangles`);
    const size = readFileSync(file(`public/models/${name}.glb`)).byteLength;
    assert.ok(size < (character === 'magician' ? 5_600_000 : 4_000_000), `${name}: ${size} bytes`);
    const props: Record<string, string> = {};
    model.traverse(part => { if (part.name.startsWith('Look_') && !(part instanceof THREE.SkinnedMesh) && part.parent) props[part.name] = part.parent.name.replace(/^mixamorig:?/, ''); });
    assert.deepEqual(props, added[character], `${name}: props and the bones they follow`);
    // The health bar keeps its height: a halo or monocle must not lift it.
    const [before, after] = character === 'john-christ'
      ? [classic, model].map(rig => attachJohnHealthAnchor(rig).getWorldPosition(new THREE.Vector3()).y)
      : [classic, model].map(meshTop);
    assert.ok(Math.abs(after - before) < .02, `${name}: health bar would move by ${(after - before).toFixed(3)}`);
    // Loaded only when a player picks it.
    assert.ok(GAME_MODEL_PATHS.includes(`models/${name}.glb`));
    const files = character === 'shinobi' ? [name, `${name}-meditation`] : [name];
    for (const extra of files) assert.ok(GAME_MODEL_PATHS.includes(`models/${extra}.glb`));
    assert.deepEqual(assetsForScene(undefined, [name]), files.map(item => `models/${item}.glb`));
    assert.ok(!assetsForScene(undefined, STARTUP_CHARACTERS).includes(`models/${name}.glb`));
    summary.push(`${name}: ${Math.round(triangles)} triangles, ${(size / 1_048_576).toFixed(1)} MiB, ${clips.length} shared clips`);
  }
}));
// Logan's groomed hair, new head and cowl are further surfaces on his own skeleton, and stay with his head in every clip.
{
  const [figure, classic] = [await load('magician-comet'), await load('celestial-archmage')], body = skinnedBones(figure.scene);
  const hair = figure.scene.getObjectByName('Look_hair'), face = figure.scene.getObjectByName('Look_face'), cowl = figure.scene.getObjectByName('Look_cowl');
  assert.ok(hair instanceof THREE.SkinnedMesh && face instanceof THREE.SkinnedMesh && cowl instanceof THREE.SkinnedMesh);
  assert.ok(face.geometry.index!.count / 3 > 12_000, 'The sculpted face keeps its detail.');
  for (const part of [hair, face, cowl]) assert.deepEqual(part.skeleton.bones.map(bone => bone.uuid).sort(), body.map(bone => bone.uuid).sort());
  const material = hair.material as THREE.MeshStandardMaterial;
  assert.ok(material.alphaTest > 0 && !material.transparent && material.map && material.side === THREE.DoubleSide, 'Strands are cut out, so they need no sorting.');
  for (const part of [hair, face, cowl]) {
    const weights = part.geometry.getAttribute('skinWeight');
    for (let i = 0; i < weights.count; i++) assert.ok(Math.abs(weights.getX(i) + weights.getY(i) + weights.getZ(i) + weights.getW(i) - 1) < .001);
  }
  const head = body.find(bone => /Head$/.test(bone.name))!, mixer = new THREE.AnimationMixer(figure.scene), point = new THREE.Vector3(), at = new THREE.Vector3();
  const reach = (part: THREE.SkinnedMesh) => {
    figure.scene.updateMatrixWorld(true); part.skeleton.update(); head.getWorldPosition(at);
    let far = 0;
    for (let i = 0; i < part.geometry.getAttribute('position').count; i += 7) far = Math.max(far, part.getVertexPosition(i, point).applyMatrix4(part.matrixWorld).distanceTo(at));
    return far;
  };
  const rest = [hair, face, cowl].map(reach);
  for (const clip of classic.animations) {
    mixer.stopAllAction(); mixer.clipAction(clip).play();
    for (let step = 0; step < 6; step++) { mixer.setTime(clip.duration * step / 6); [hair, face, cowl].forEach((part, k) => { const stretch = reach(part) / rest[k]; assert.ok(stretch < 1.6, `${clip.name}: ${part.name} stretches ${stretch.toFixed(2)} times`); }); }
  }
}
let oldMonocle = 0;
(await load('fyrebanks-imperial')).scene.getObjectByName('Golden_Monocle')?.traverse(part => { if (part instanceof THREE.Mesh) oldMonocle++; });
assert.equal(oldMonocle, 0, 'The first monocle is replaced, not doubled.');
// Obi Wan's sabre still comes apart into hilt and blade, and he meditates in the same clothes.
const keeper = await load('shinobi-keeper');
const sabre = keeper.scene.getObjectByName('Lightsaber');
assert.ok(sabre instanceof THREE.Mesh);
const { hilt, blade } = splitObiWanLightsaberGeometry(sabre.geometry);
assert.ok(hilt.getAttribute('position').count > 0 && blade.getAttribute('position').count > 0);
const meditation = await load('shinobi-keeper-meditation');
assert.equal(meditation.animations.length, 0);
assert.ok(meditation.scene.getObjectByName('Look_buckle'));
assert.ok(readFileSync(file('public/models/shinobi-keeper-meditation.glb')).byteLength < 1.5 * 1_048_576);
const sitting = new THREE.Box3().setFromObject(meditation.scene).getSize(new THREE.Vector3());
const sittingClassic = new THREE.Box3().setFromObject((await load('obi-wan-meditation')).scene).getSize(new THREE.Vector3());
for (const axis of ['x', 'z'] as const) assert.ok(Math.abs(sitting[axis] / sitting.y - sittingClassic[axis] / sittingClassic.y) < .01, 'Same size in the game as the classic figure.');

// Logan's comets show exactly the Mana he has stored, through the function the board uses.
const source = readFileSync(file('src/main.ts'), 'utf8');
const parsed = ts.createSourceFile('main.ts', source, ts.ScriptTarget.Latest, true);
const wanted = ['rootAttachment', 'randomizeManaOrbit', 'syncManaOrbVisual', 'updateManaOrbAnimation'];
const production = parsed.statements.filter(node => ts.isFunctionDeclaration(node) && wanted.includes(node.name?.text ?? ''));
assert.equal(production.length, wanted.length);
const board = runInNewContext(`${ts.transpileModule(production.map(node => node.getText(parsed)).join('\n'), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText}
({ syncManaOrbVisual, updateManaOrbAnimation });`, { gameState: { activePlayerId: 'P1' }, performance, Math, Number, Boolean }) as {
  syncManaOrbVisual: (group: THREE.Group, player: PlayerState) => void; updateManaOrbAnimation: (group: THREE.Group, time: number) => void;
};
const logan = new THREE.Group(), comets = new ManaComets(1);
logan.add(comets.root); logan.userData.manaComets = comets;
const visible = () => comets.comets.filter(comet => comet.visible).length;
assert.equal(visible(), 0, 'No Mana, no comet.');
const stored = { id: 'P1', character: 'magician', manaMode: 'generate', manaPoints: 0 } as PlayerState;
for (let points = 0; points <= MANA_COMETS; points++) {
  board.syncManaOrbVisual(logan, stored); assert.equal(visible(), points);
  grantMana(stored);
}
assert.equal(stored.manaPoints, MANA_COMETS, 'There is a comet for every point he can store.');
const heads = (time: number) => {
  board.updateManaOrbAnimation(logan, time); logan.updateMatrixWorld(true);
  return comets.comets.map(comet => comet.children[0].getWorldPosition(new THREE.Vector3()));
};
const now = performance.now() + 1_000, before = heads(now), later = heads(now + 500);
before.forEach((point, i) => {
  assert.ok(point.distanceTo(later[i]) > .1, 'They circle him.');
  before.slice(i + 1).forEach(other => assert.ok(point.distanceTo(other) > .6, 'They keep apart.'));
  assert.ok(Math.hypot(point.x, point.z) > .35, 'They stay outside his body.');
});
// The tail trails behind the head.
const spark = new THREE.Vector3(), light = comets.comets[0].children[1] as THREE.Mesh, points = light.geometry.getAttribute('position');
const angles = Array.from({ length: points.count }, (_, i) => { spark.fromBufferAttribute(points, i); return Math.atan2(-spark.z, spark.x); });
assert.ok(Math.min(...angles) < -1 && Math.max(...angles) < .25);
const shown = () => comets.comets.map(comet => comet.children.slice(1).filter(part => part.visible).map(part => part.name).join());
assert.deepEqual(shown(), Array(3).fill('generate'));
board.syncManaOrbVisual(logan, { ...stored, manaMode: 'consume' }); assert.deepEqual(shown(), Array(3).fill('consume'), 'Violet on the turn he spends it.');
board.syncManaOrbVisual(logan, { ...stored, manaPoints: 1 }); assert.equal(visible(), 1);
board.syncManaOrbVisual(logan, { ...stored, manaPoints: 0 }); assert.equal(visible(), 0);
assert.equal(new THREE.Raycaster(new THREE.Vector3(0, 1, 5), new THREE.Vector3(0, 0, -1)).intersectObject(logan).length, 0, 'They never catch a click.');

for (const choice of ['imperial', { character: 'fyrebanks', look: 'pontiff' }, { character: 'shinobi', look: 'comet' }, { character: 'magician', look: 'keeper' }, { character: 'orkk', look: 'classic' }, { character: 'john-christ', look: 'x' }]) {
  assert.equal(clientSchemas['set-character-look'].safeParse(choice).success, false);
}

// Online, the choices travel with the match, one per character, and never alter it.
const lobby = new Lobby({ format: 'bo3', seriesMode: 'duel' });
lobby.join('a'); lobby.join('b');
assert.equal(lobby.setCharacterLook('P1', { character: 'fyrebanks', look: 'classic' }), false, 'Classic is already the default.');
assert.equal(lobby.setCharacterLook('P1', { character: 'fyrebanks', look: 'imperial' }), true);
assert.equal(lobby.setCharacterLook('P2', { character: 'john-christ', look: 'pontiff' }), true);
assert.equal(lobby.setCharacterLook('P1', { character: 'john-christ', look: 'pontiff' }), true);
assert.deepEqual(lobby.snapshot().characterLooks, { P1: { fyrebanks: 'imperial', 'john-christ': 'pontiff' }, P2: { 'john-christ': 'pontiff' } });
lobby.confirm('P1', 'fyrebanks');
const started = lobby.confirm('P2', 'john-christ');
assert.ok('game' in started && started.game);
const match = started.game;
assert.equal(lobby.setCharacterLook('P2', { character: 'john-christ', look: 'classic' }), false, 'The choice is fixed once the match starts.');
for (const seat of ['P1', 'P2', undefined] as const) {
  assert.equal(characterLookFor(onlineView(match, seat), 'P1', 'fyrebanks'), 'imperial', 'Opponents and replays see it.');
  assert.equal(characterLookFor(onlineView(match, seat), 'P2', 'john-christ'), 'pontiff');
  assert.equal(characterLookFor(onlineView(match, seat), 'P2', 'fyrebanks'), 'classic');
}
const series = createBestOfThreeState('tournament', { P1: ['fyrebanks', 'john-christ'], P2: ['merylin', 'orkk'] }, true) as GameState & GameStateWithCharacterLooks;
series.series!.characterLooks = { P1: { fyrebanks: 'imperial', 'john-christ': 'pontiff' } };
series.phase = 'finished'; series.winner = 'P1';
let next: GameState = series;
// The first command records the victory; both players then confirm.
for (const playerId of ['P1', 'P2', 'P1'] as const) {
  const result = applyCommand(next, { type: 'ready-series-match', playerId } as unknown as Parameters<typeof applyCommand>[1]);
  assert.ok(result.ok, result.ok ? '' : result.error);
  next = result.state;
}
assert.equal(next.series!.match, 2);
assert.equal(characterLookFor(next, 'P1', next.players.P1.character), next.players.P1.character === 'fyrebanks' ? 'imperial' : 'pontiff', 'Later series matches keep the looks of both characters.');
assert.equal(characterLookFor({ characterLooks: { P1: { fyrebanks: 'unknown' } } }, 'P1', 'fyrebanks'), 'classic', 'An unknown name falls back to the classic model.');
assert.equal(characterLookFor({}, 'P1', 'john-christ'), 'classic');
const recorder = new MatchReplayRecorder('hotseat', () => 'character-looks-check');
recorder.capture(match);
const finished = structuredClone(match);
finished.phase = 'finished'; finished.winner = 'P1'; finished.combatReveal = null;
const replay = recorder.capture(finished);
assert.ok(replay);
assert.equal(characterLookFor(new ReplayCursor(replay).state, 'P2', 'john-christ'), 'pontiff', 'Replays show the model that played.');
console.log(`Character looks: shared skeletons and clips, props, health height, Mana comets, syncing and defaults passed.\n${summary.join('\n')}`);
