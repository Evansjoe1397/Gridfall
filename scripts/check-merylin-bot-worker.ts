import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { Worker } from 'node:worker_threads';
import { applyCommand, createHotseatTestState, createPipeTestState, createTrenchTestState, isBonusDrawSquare } from '../shared/game.ts';
import { observeMerylinMatch } from '../src/merylin-bot-observation.ts';

// Execute the actual production browser-worker bundle under a small message shim.
// This verifies packaging and serialization without launching a browser.
const assets = process.env.GRIDFALL_WORKER_ASSETS ? new URL(process.env.GRIDFALL_WORKER_ASSETS) : new URL('../dist/assets/', import.meta.url);
const file = readdirSync(assets).find((name) => /^merylin-bot-worker-.*\.js$/.test(name));
assert.ok(file, 'Run npm run build before checking the production bot worker');
const url = new URL(file, assets).href;
const worker = new Worker(`
  const { parentPort } = require('node:worker_threads');
  globalThis.self = globalThis;
  globalThis.postMessage = (data) => parentPort.postMessage(data);
  import(${JSON.stringify(url)}).then(() => {
    parentPort.on('message', (data) => globalThis.onmessage({ data }));
    parentPort.postMessage({ ready: true });
  });
`, { eval: true });
try {
  const orkk = process.argv.includes('--orkk');
  const shinobi = process.argv.includes('--shinobi');
  const logan = process.argv.includes('--logan');
  const john = process.argv.includes('--john');
  const fyrebanks = process.argv.includes('--fyrebanks');
  const wreckna = process.argv.includes('--wreckna');
  const opponent = wreckna ? 'wreckna' : fyrebanks ? 'fyrebanks' : john ? 'john-christ' : logan ? 'magician' : shinobi ? 'shinobi' : orkk ? 'orkk' : 'merylin';
  const state = createHotseatTestState(true, 'shinobi', 2, opponent);
  state.phase = 'active'; state.activePlayerId = 'P2'; state.objects = []; state.elevations = {};
  state.players.P1.position = { x: 3, y: 3 }; state.players.P1.hp = 2; state.players.P1.hand = [];
  state.players.P2.position = { x: john ? 6 : shinobi || orkk || fyrebanks ? 4 : 5, y: 3 };
  state.players.P2.hand = [{ instanceId: 'worker-blade', cardId: wreckna ? 'hex' : fyrebanks ? 'dragon-claws' : john ? 'blessed-might' : logan ? 'arcane-bolt' : shinobi ? 'cut-them-legs' : orkk ? 'fistbolt' : 'excalibur' }];
  state.players.P2.merylinSummonActive = true; state.players.P2.freeMoveUsed = true;
  const result = await new Promise<any>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Production bot worker timed out')), 10000);
    worker.on('error', (error) => { clearTimeout(timeout); reject(error); });
    worker.on('message', (message) => {
      if (message.ready) { worker.postMessage({ revision: 42, observation: observeMerylinMatch(state) }); return; }
      clearTimeout(timeout); resolve(message);
    });
  });
  assert.equal(result.revision, 42); assert.equal(result.error, undefined);
  assert.equal(result.decision.command.type, 'attack');
  assert.ok(applyCommand(state, result.decision.command).ok);
  const boomerang = structuredClone(state);
  boomerang.phase = 'choosing-boomerang-target'; boomerang.players.P2.position = { x: 4, y: 3 };
  boomerang.players.P2.actionsRemaining = 0; boomerang.players.P2.hand = [{ instanceId: 'worker-boomerang', cardId: 'boomerang' }];
  boomerang.boomerang = { casterId: 'P2', cardInstanceId: 'worker-boomerang' };
  worker.removeAllListeners('message'); worker.removeAllListeners('error');
  const recovery = await new Promise<any>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Production Boomerang recovery timed out')), 10000);
    worker.once('error', error => { clearTimeout(timeout); reject(error); });
    worker.once('message', message => { clearTimeout(timeout); resolve(message); });
    worker.postMessage({ revision: 44, observation: observeMerylinMatch(boomerang) });
  });
  assert.equal(recovery.revision, 44); assert.equal(recovery.error, undefined);
  assert.equal(recovery.decision.command.type, 'cancel-targeting');
  assert.ok(applyCommand(boomerang, recovery.decision.command).ok, 'Production Worker recovers the stuck Boomerang prompt');
  for (const [create, position, mov, revision] of [
    [createTrenchTestState, { x: 2, y: 3 }, 1, 90],
    [createPipeTestState, { x: 2, y: 6 }, 2, 91],
  ] as const) {
    const duel = create(true, 'shinobi', opponent);
    duel.phase = 'active'; duel.activePlayerId = 'P2';
    duel.objects = duel.objects.filter(object => object.kind !== 'wooden-box');
    duel.players.P1.position = { x: 8, y: 6 };
    Object.assign(duel.players.P2, { position, movementRemaining: mov, actionsRemaining: 0, freeMoveUsed: true,
      hand: [{ instanceId: 'worker-reserve', cardId: 'defend-1' }], deck: [{ instanceId: 'worker-yellow', cardId: 'attack-3' }] });
    if (revision === 91) duel.pipeFloodUntil = { 1: 4 };
    worker.removeAllListeners('message');
    worker.removeAllListeners('error');
    const reply = await new Promise<any>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Production arena decision timed out')), 10000);
      worker.once('error', error => { clearTimeout(timeout); reject(error); });
      worker.once('message', message => { clearTimeout(timeout); resolve(message); });
      worker.postMessage({ revision, observation: observeMerylinMatch(duel) });
    });
    assert.equal(reply.revision, revision);
    assert.equal(reply.error, undefined);
    assert.equal(reply.decision.command.type, 'move');
    const result = applyCommand(duel, reply.decision.command);
    assert.ok(result.ok && isBonusDrawSquare(result.state, result.state.players.P2.position));
  }
  if (orkk) {
    const fixtures = JSON.parse(readFileSync(new URL('./orkk-pressure-2026-11-22.fixture.json', import.meta.url), 'utf8'));
    let pressure = fixtures.find((fixture: { event: number }) => fixture.event === 1816).observation.state;
    for (let index = 0; index < 8 && pressure.phase !== 'finished'; index++) {
      worker.removeAllListeners('message'); worker.removeAllListeners('error');
      const reply = await new Promise<any>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Production pressure forecast timed out')), 10000);
        worker.once('error', error => { clearTimeout(timeout); reject(error); });
        worker.once('message', message => { clearTimeout(timeout); resolve(message); });
        worker.postMessage({ revision: 45 + index, observation: observeMerylinMatch(pressure) });
      });
      assert.equal(reply.revision, 45 + index); assert.equal(reply.error, undefined); assert.ok(reply.decision);
      assert.ok(!['guard', 'dash', 'end-turn'].includes(reply.decision.command.type));
      const next = applyCommand(pressure, reply.decision.command); assert.ok(next.ok); pressure = next.state;
    }
    assert.equal(pressure.winner, 'P2', 'Built Worker finds the recorded Round 18 finishing line');
    const latest = JSON.parse(readFileSync(new URL('./orkk-two-games-2026-11-23.fixture.json', import.meta.url), 'utf8'));
    for (const event of [437, 1475]) {
      const observation = latest.find((fixture: { event: number }) => fixture.event === event).observation;
      worker.removeAllListeners('message'); worker.removeAllListeners('error');
      const settled = await new Promise<any>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Production turn-end forecast timed out')), 10000);
        worker.once('error', error => { clearTimeout(timeout); reject(error); });
        worker.once('message', message => { clearTimeout(timeout); resolve(message); });
        worker.postMessage({ revision: event, observation });
      });
      assert.equal(settled.revision, event); assert.equal(settled.error, undefined);
      assert.equal(settled.decision.command.type, event === 437 ? 'guard' : 'move', 'Built Worker finishes or finds a safer retreat instead of oscillating');
      if (event === 1475) assert.deepEqual(settled.decision.command.to, { x: 2, y: 2 });
      assert.ok(applyCommand(observation.state, settled.decision.command).ok);
    }
    const retreat = JSON.parse(readFileSync(new URL('./orkk-retreat-2026-11-23.fixture.json', import.meta.url), 'utf8')).find((fixture: { event: number }) => fixture.event === 861).observation;
    worker.removeAllListeners('message'); worker.removeAllListeners('error');
    const escaped = await new Promise<any>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Production retreat forecast timed out')), 10000);
      worker.once('error', error => { clearTimeout(timeout); reject(error); });
      worker.once('message', message => { clearTimeout(timeout); resolve(message); });
      worker.postMessage({ revision: 861, observation: retreat });
    });
    assert.equal(escaped.revision, 861); assert.equal(escaped.error, undefined);
    assert.equal(escaped.decision.command.type, 'move'); assert.deepEqual(escaped.decision.command.to, { x: 1, y: 5 });
    assert.ok(applyCommand(retreat.state, escaped.decision.command).ok);
    const fiveGames = JSON.parse(readFileSync(new URL('./orkk-five-games-2026-11-28.fixture.json', import.meta.url), 'utf8'));
    for (const event of [725, 611]) {
      const observation = fiveGames.find((fixture: { event: number }) => fixture.event === event).observation;
      worker.removeAllListeners('message'); worker.removeAllListeners('error');
      const pursuit = await new Promise<any>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Production loaded-Hand pursuit timed out')), 10000);
        worker.once('error', error => { clearTimeout(timeout); reject(error); });
        worker.once('message', message => { clearTimeout(timeout); resolve(message); });
        worker.postMessage({ revision: event, observation });
      });
      assert.equal(pursuit.revision, event); assert.equal(pursuit.error, undefined);
      assert.equal(pursuit.decision.command.type, 'dash', 'Built Worker buys a legal combat lane instead of camping High Ground');
      assert.ok(applyCommand(observation.state, pursuit.decision.command).ok);
    }
  }
  if (logan) {
    const lordaeron = createHotseatTestState(true, 'shinobi', 3, 'magician');
    lordaeron.phase = 'active';
    lordaeron.activePlayerId = 'P3';
    lordaeron.objects = [];
    lordaeron.elevations = {};
    Object.assign(lordaeron.players.P1, { position: { x: 1, y: 2 }, hand: [] });
    Object.assign(lordaeron.players.P2, { position: { x: 4, y: 9 }, hp: 2, hand: [] });
    Object.assign(lordaeron.players.P3, { position: { x: 4, y: 10 }, freeMoveUsed: true,
      hand: [{ instanceId: 'worker-logan-bolt', cardId: 'arcane-bolt' }] });
    worker.removeAllListeners('message'); worker.removeAllListeners('error');
    const reply = await new Promise<any>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Production Lordaeron bot worker timed out')), 10000);
      worker.once('error', error => { clearTimeout(timeout); reject(error); });
      worker.once('message', message => { clearTimeout(timeout); resolve(message); });
      worker.postMessage({ revision: 93, observation: observeMerylinMatch(lordaeron, 'P3') });
    });
    assert.equal(reply.revision, 93);
    assert.equal(reply.error, undefined);
    assert.deepEqual(reply.decision.command, { type: 'attack', playerId: 'P3', cardInstanceId: 'worker-logan-bolt', targetId: 'P2', targetKind: 'player' });
    assert.ok(applyCommand(lordaeron, reply.decision.command).ok);
  }
  console.log(`Production ${opponent} bot worker check passed: arena movement, legal tactical commands and Boomerang stall recovery.`);
} finally { await worker.terminate(); }
