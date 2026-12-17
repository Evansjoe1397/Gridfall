import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
const ast = ts.createSourceFile('main.ts', source, ts.ScriptTarget.Latest, true);
const code = ['combatEffectsPending', 'renderFlurryModal', 'finishingBlowVisualsActive'].map(name => {
  const fn = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert.ok(fn);
  return fn.getText(ast);
}).join('\n');
const frame = source.match(/if \(manaBlastOfferDeferred && .*renderFlurryModal\(\);/);
assert.ok(frame);
let impact = true, hidden = false, shows = 0;
const modal = {
  innerHTML: '',
  classList: { toggle(_name: string, hide: boolean) { hidden = hide; if (!hide) shows++; } },
  querySelectorAll: () => [], querySelector: () => null,
};
const context: any = {
  gameState: {
    phase: 'mana-blast-offer', pendingAttack: { attackerId: 'P1', defenderId: 'P2' },
    players: { P1: { name: 'Logan' }, P2: { id: 'P2', hand: [] } },
  },
  manaBlastOfferDeferred: false, byId: () => modal, actingPlayer: () => 'P2', canLocalAct: () => true,
  escapeHtml: String, performance: { now: () => 100 }, combatAnimationImpactPending: () => impact,
  actionMovementAndEffectsActive: () => false, postCombatVisualNotBefore: 0, damageNumbers: [],
  statEffectBubbles: [], stoicShellHealAnimations: [], manaConsumeAnimations: [], dummyGroups: new Map(),
  spellblockVisual: null, fireShieldVisual: null, manaShieldVisual: null, oracleBlockVisual: null,
  counterspellVisuals: [], loganAttackVisuals: [],
};
runInNewContext(ts.transpile(code + '\nfunction tick(time) {' + frame[0] + '}', { target: ts.ScriptTarget.ES2022 }), context);
context.renderFlurryModal();
assert.ok(hidden, 'Wait for the cast');
impact = false;
context.loganAttackVisuals.push({});
context.tick(100);
assert.ok(hidden, 'Wait for the impact wave');
context.loganAttackVisuals.pop();
context.damageNumbers.push({});
context.tick(100);
assert.ok(hidden, 'Wait for floating damage');
context.damageNumbers.pop();
context.tick(100);
assert.ok(!hidden);
assert.match(modal.innerHTML, /manaBlastRefuse/);
context.tick(100);
assert.equal(shows, 1, 'Show once without another server update');
impact = true;
context.renderFlurryModal();
context.gameState.pendingAttack.feedSpiritOffered = true;
context.renderFlurryModal();
assert.match(modal.innerHTML, /feedSpiritDecline/);
assert.equal(context.manaBlastOfferDeferred, false);
console.log('Mana Blast follow-up timing and Feed the Spirit isolation passed.');
