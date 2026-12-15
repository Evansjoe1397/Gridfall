import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { BotChallenge } from '../shared/bot-challenge.ts';
import { createChallengeDuel } from '../src/bot-challenge-client.ts';
import ts from 'typescript';
import { createInitialState, createBestOfThreeState, applyCommand, type GameState } from '../shared/game.ts';
import { elapsedSummaryDuration, formatSummaryDuration } from '../src/summary-duration.ts';

// Execute the actual summary renderer with small DOM stand-ins; no browser needed.
const source = ts.createSourceFile('main.ts', readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true);
const names = ['matchStatsTable', 'seriesMatchResults', 'challengeResultsSummary', 'renderMatchResults'];
const functions = names.map((name) => {
  const node = source.statements.find((statement) => ts.isFunctionDeclaration(statement) && statement.name?.text === name);
  assert.ok(node, `Missing ${name}`);
  return node.getText(source);
}).join('\n');
const javascript = ts.transpileModule(functions, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;

function render(state: GameState, botChallengeSession: { run: BotChallenge; duel: NonNullable<BotChallenge['next']> } | null = null): string {
  const classes = new Set(['hidden']);
  const modal = {
    innerHTML: '',
    classList: { add: (name: string) => classes.add(name), remove: (name: string) => classes.delete(name) },
    querySelectorAll: () => [],
    querySelector: () => ({ addEventListener() {} }),
  };
  runInNewContext(`${javascript}\nrenderMatchResults();`, {
    gameState: state, matchEndPresentation: { phase: 'ready' }, mode: 'hotseat', localSeat: 'P1',
    botChallengeSession, mortalKombatSession: null, isReplayViewer: false,
    restartHotseat: null, currentReplaySummary: () => ({ id: 'replay' }),
    replayLibrary: { isSaved: () => false }, replayRequestBusy: false,
    saveChallengeResults() {}, updateChallengeSaveStatus() {},
    CHARACTER_SELECT_INFO: { shinobi: { name: 'Shinobi' }, orkk: { name: 'Orkk' } }, arenaLabel: (arena: string) => arena,
    byId: () => modal, ensureMatchEndPresentation() {}, resetMatchEndPresentation() {}, dispatch() {},
    playerUiColor: () => '#fff', escapeHtml: (value: string) => value,
    elapsedSummaryDuration, formatSummaryDuration,
  });
  assert.equal(classes.has('hidden'), state.phase !== 'finished');
  return modal.innerHTML;
}

const single = createInitialState();
single.phase = 'finished';
single.winner = 'P1';
single.matchStartedAt = 1000;
single.matchEndedAt = 66000;
const html = render(single);
assert.ok(html.includes('wins'));
assert.ok(html.includes('Match duration: <strong>1m 5s</strong>'));
assert.ok(html.includes('Review battlefield'));
assert.ok(html.includes('Play Replay'));
assert.ok(html.includes('Save Replay'));
assert.doesNotMatch(html, /downloadCombatSummary|Download CSV summary/i);
assert.ok(!html.includes('data-series-ready'));
single.winner = null;
assert.ok(render(single).includes('Match results'));
single.phase = 'active';
assert.equal(render(single), '');

let series = createBestOfThreeState('tournament', { P1: ['shinobi', 'magician'], P2: ['orkk', 'spectre'] }, true);
function command(state: GameState, raw: unknown): GameState {
  const result = applyCommand(state, raw);
  assert.equal(result.ok, true, result.ok ? '' : result.error);
  return result.state;
}
function win(state: GameState): GameState {
  state.phase = 'active';
  state.activePlayerId = 'P1';
  state.players.P2.hp = 0;
  return command(state, { type: 'free-move', playerId: 'P1' });
}
series = win(series);
assert.ok(render(series).includes('Ready for Match 2'));
series = command(series, { type: 'ready-series-match', playerId: 'P1' });
series = command(series, { type: 'ready-series-match', playerId: 'P2' });
series = win(series);
const tournamentHtml = render(series);
assert.ok(tournamentHtml.includes('Tournament total duration:'));
assert.ok(tournamentHtml.includes('Match 1 ·'));
assert.ok(tournamentHtml.includes('Match 2 ·'));
assert.ok(!tournamentHtml.includes('data-series-ready'));

const draw = createBestOfThreeState('duel', { P1: ['shinobi', 'shinobi'], P2: ['orkk', 'orkk'] }, true);
draw.phase = 'finished';
draw.winner = null;
assert.ok(render(draw).includes('Replay Match 1'));
const challenge = new BotChallenge('017f915e-2599-4c86-820a-463dc1044a69', 'Tester', ['shinobi', 'orkk'], 0, () => 0.4);
const duel = challenge.next!;
const duelState = createChallengeDuel(duel);
duelState.phase = 'finished'; duelState.winner = 'P1'; duelState.players.P2.hp = 0;
const challengeHtml = render(duelState, { run: challenge, duel });
assert.ok(challengeHtml.includes('Next Duel'));
assert.ok(challengeHtml.includes('Human survivors'));
assert.ok(!challengeHtml.includes('Review battlefield'));
assert.equal(challenge.matches.length, 1);
assert.ok(render(duelState, { run: challenge, duel }).includes('Next Duel'));
assert.equal(challenge.matches.length, 1);
const lastDuel = challenge.next!;
const finalState = createChallengeDuel(lastDuel);
finalState.phase = 'finished'; finalState.winner = 'P1'; finalState.players.P2.hp = 0;
const finalHtml = render(finalState, { run: challenge, duel: lastDuel });
assert.ok(finalHtml.includes('Human team wins'));
assert.ok(finalHtml.includes('challengeSaveStatus'));
assert.ok(!finalHtml.includes('Next Duel'));
console.log('Match summary rendering checks passed, including Bot Challenge advancement and final results.');
