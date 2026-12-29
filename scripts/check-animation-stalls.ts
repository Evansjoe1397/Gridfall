import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as THREE from 'three';
import ts from 'typescript';
import { applyCommand, cardDefinition, createHotseatTestState, type BlessingAnimation } from '../shared/game.ts';
import { MatchReplayRecorder, ReplayCursor } from '../shared/match-replay.ts';
import { intersectBoardTargets } from '../src/board-picking.ts';
import { JOHN_BLESSING_RELEASE_SECONDS, johnAnimationAvailableInForm } from '../src/johnChristLocomotion.ts';
import { createStoicShellHealVisual, updateStoicShellAura } from '../src/stoic-shell-aura.ts';

// Clicks and ability hover must not evaluate the detailed animated GLB at all.
const character = new THREE.Group();
character.position.set(2, 0, 0);
character.userData.playerId = 'P1';
const animatedBody = new THREE.SkinnedMesh();
animatedBody.raycast = () => { throw new Error('CPU skinning during board picking'); };
character.add(animatedBody);
const hitArea = new THREE.Mesh(new THREE.BoxGeometry(1, 3, 1));
hitArea.name = 'CharacterHitArea'; hitArea.position.y = 1.5;
character.add(hitArea);
const tile = new THREE.Mesh(new THREE.BoxGeometry(1, .1, 1));
tile.position.set(2, -.1, 0); tile.userData.cell = { x: 1, y: 0 };
const box = new THREE.Group(); box.userData.objectId = 'box';
box.position.set(2, 0, 0);
const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(.5, .5, .5));
box.add(boxMesh);
const hidden = new THREE.Group(); hidden.visible = false;
const hiddenMesh = new THREE.Mesh();
hiddenMesh.raycast = () => { throw new Error('Hidden object picked'); };
hidden.add(hiddenMesh);
const ray = new THREE.Raycaster(new THREE.Vector3(2, 5, 0), new THREE.Vector3(0, -1, 0));
let hits = intersectBoardTargets(ray, [tile, character, box, hidden]);
assert.equal(hits[0].object, hitArea, 'Nearest character proxy wins');
assert.ok(hits.some(hit => hit.object === tile), 'Board Squares remain selectable behind characters');
assert.ok(hits.some(hit => hit.object === boxMesh), 'Board objects remain selectable');
assert.equal(hitArea.parent?.userData.playerId, 'P1', 'Proxy retains owning player identity');
character.visible = false;
hits = intersectBoardTargets(ray, [tile, character, box, hidden]);
assert.ok(hits.every(hit => hit.object !== hitArea), 'Entombed/hidden characters cannot intercept clicks');
character.visible = true; character.position.x = 4;
hits = intersectBoardTargets(ray, [tile, character]);
assert.ok(hits.every(hit => hit.object !== hitArea), 'Picking uses the latest character transform');

// Stoic Shell and its heal use local effects that leave the scene lighting alone.
const john = new THREE.Group();
const body = new THREE.Group(); body.name = 'JohnBody'; john.add(body);
const scene = new THREE.Scene();
const ambient = new THREE.AmbientLight();
scene.add(ambient, john);
const visibleLights = () => {
  const lights: THREE.Light[] = [];
  scene.traverseVisible(part => { if (part instanceof THREE.Light) lights.push(part); });
  return lights;
};
updateStoicShellAura(john, false);
const aura = john.getObjectByName('StoicShellAura')!;
assert.equal(aura.visible, false);
const initialObjects: THREE.Object3D[] = [];
john.traverse(part => initialObjects.push(part));
for (let i = 0; i < 20; i++) {
  updateStoicShellAura(john, true);
  assert.deepEqual(visibleLights(), [ambient], 'Activating Blessing preserves shader light count');
  assert.equal(aura.visible, true);
  aura.scale.setScalar(1.08);
  const heal = createStoicShellHealVisual();
  scene.add(heal.group);
  heal.update(0.5);
  assert.deepEqual(visibleLights(), [ambient], 'Healing preserves shader light count');
  heal.dispose();
  assert.equal(heal.group.parent, null);
  updateStoicShellAura(john, false);
  assert.deepEqual(visibleLights(), [ambient], 'Removing Blessing preserves shader light count');
  assert.equal(aura.scale.x, 1);
}
const finalObjects: THREE.Object3D[] = [];
john.traverse(part => finalObjects.push(part));
assert.deepEqual(finalObjects, initialObjects, 'Repeated toggles reuse aura geometry and materials');

// Play an actual recorded Blessing against the viewer's public board projection.
const initial = createHotseatTestState(true, 'john-christ', 2, 'merylin');
initial.phase = 'active';
initial.players.P1.hand = [{ cardId: 'blessed-prayer', instanceId: 'prayer' }];
const recorder = new MatchReplayRecorder('hotseat', () => 'stoic-shell');
recorder.capture(initial);
const awarded = applyCommand(initial, { type: 'play-perk', playerId: 'P1', cardInstanceId: 'prayer', destination: 'direct' });
assert.ok(awarded.ok, awarded.ok ? '' : awarded.error);
recorder.capture(awarded.state);
const replay = recorder.capture({ ...awarded.state, phase: 'finished', winner: 'P1' });
assert.ok(replay);
const cursor = new ReplayCursor(replay);
const step = cursor.next();
assert.ok(step?.state.blessingAnimations.length);
const questPhases = (step.state as { questPhases?: { usedQuestIds?: string[] } }).questPhases;
assert.ok(questPhases);
assert.equal(questPhases.usedQuestIds, undefined);

const ast = ts.createSourceFile('main.ts', readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true);
const names = ['renderUI', 'syncBlessingPresentationEvents', 'displayedStoicShell', 'playCharacterClip', 'startJohnBlessingAnimation',
  'releaseBlessingPresentation', 'finishBlessingPresentation', 'updateBlessingPresentationQueues', 'updateJohnAnimation'];
const code = ast.statements.filter(statement => ts.isFunctionDeclaration(statement) && names.includes(statement.name?.text ?? '')
  || ts.isVariableStatement(statement) && statement.declarationList.declarations.some(declaration => declaration.name.getText(ast).startsWith('BLESSING_')))
  .map(statement => statement.getText(ast)).join('\n');
const mixer = new THREE.AnimationMixer(body);
const idle = mixer.clipAction(new THREE.AnimationClip('Idle', 1, [])).play();
const blessing = mixer.clipAction(new THREE.AnimationClip('Blessing', 3, [])).setLoop(THREE.LoopOnce, 1);
const animation = { mixer, actions: { Idle: idle, Blessing: blessing }, current: 'Idle', spirit: false };
john.userData.johnNormalAnimation = john.userData.johnAnimation = animation;
let attackActive = false;
let enemyActive = false;
let overheadRefreshes = 0;
const messages: string[] = [];
const blessingPresentationQueues = new Map();
let currentState = step.state;
const context = runInNewContext(`${ts.transpile(code, { target: ts.ScriptTarget.ES2022 })}\n({ renderUI, syncBlessingPresentationEvents, updateBlessingPresentationQueues, updateJohnAnimation })`, {
  isReplayViewer: true,
  get gameState() { return currentState; },
  get game() { throw new Error('Playback touched live gameplay UI'); },
  JOHN_BLESSING_RELEASE_SECONDS, johnAnimationAvailableInForm, updateStoicShellAura, cardDefinition,
  updateCharacterHealthBars: () => { overheadRefreshes++; },
  spawnEffectMessage: (_playerId: string, message: string) => messages.push(message),
  completedAttackEffectAnimations: new Set(), processedBlessingAnimations: new Set(),
  blessingPresentationQueues, dummyGroups: new Map([['P1', john]]),
  johnAttackAnimationActive: () => attackActive, enemyAttackAnimationActive: () => enemyActive,
});
context.renderUI();
context.syncBlessingPresentationEvents();
context.updateBlessingPresentationQueues(0);
assert.equal(aura.visible, false);
context.updateJohnAnimation(john, 'P1', JOHN_BLESSING_RELEASE_SECONDS + 0.01);
assert.equal(aura.visible, true);
assert.equal(overheadRefreshes, 1);
context.updateJohnAnimation(john, 'P1', 3);
assert.equal(animation.current, 'Idle');
assert.equal(overheadRefreshes, 1, 'Clip completion does not release the Blessing twice');

const recordedBlessing = step.state.blessingAnimations[0];
function queue(blessingEvent: Partial<BlessingAnimation>) {
  currentState = { ...currentState, blessingAnimations: [{ ...recordedBlessing, ...blessingEvent }] };
  context.syncBlessingPresentationEvents();
}
queue({ id: 'missing-attack', source: 'attack', playAttackFirst: true });
context.updateBlessingPresentationQueues(4000);
assert.equal(animation.current, 'Idle');
context.updateBlessingPresentationQueues(6000);
assert.equal(animation.current, 'Blessing', 'A missing attack clip allows Blessing after a short grace period');
context.updateBlessingPresentationQueues(10000);
assert.equal(animation.current, 'Idle', 'A stalled Blessing clip has a completion deadline');
assert.equal(blessingPresentationQueues.size, 0, 'The overdue clip clears the action and replay wait');
assert.equal(messages.length, 2);

queue({ id: 'following-attack', source: 'attack', playAttackFirst: true });
attackActive = true;
context.updateBlessingPresentationQueues(11000);
assert.equal(animation.current, 'Idle');
attackActive = false;
context.updateBlessingPresentationQueues(11100);
assert.equal(animation.current, 'Blessing', 'An observed attack completes before Blessing');
context.updateJohnAnimation(john, 'P1', 3);
assert.equal(animation.current, 'Idle');

queue({ id: 'stalled-enemy', source: 'block' });
enemyActive = true;
context.updateBlessingPresentationQueues(15000);
assert.equal(messages.length, 3);
context.updateBlessingPresentationQueues(23000);
assert.equal(messages.length, 4, 'A stalled enemy attack eventually releases the defender’s Blessing');
assert.equal(overheadRefreshes, 4);

queue({ id: 'interrupted-blessing' });
context.updateBlessingPresentationQueues(24000);
animation.current = 'Attack';
context.updateBlessingPresentationQueues(24100);
assert.equal(blessingPresentationQueues.size, 0, 'An interrupted Blessing clears its wait immediately');
assert.equal(animation.current, 'Attack', 'Finishing a Blessing preserves the clip that interrupted it');
assert.equal(messages.length, 5);

console.log('Animation stall checks passed: lightweight board picking, stable Stoic Shell lighting, Blessing playback, and animation deadlines.');
