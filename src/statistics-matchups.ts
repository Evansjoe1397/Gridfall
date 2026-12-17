import { HISTORY_CHARACTERS, type CharacterAggregate } from '../shared/match-history.ts';
import { characterLabel, escape } from './statistics-view.ts';

export type Matchup = { character: string; opponent: string; games: number; wins: number };

const direction = (character: string, opponent: string) => JSON.stringify([character, opponent]);
const gamesLabel = (games: number) => `${games} ${games === 1 ? 'game' : 'games'}`;

export function renderMatchupMatrix(container: HTMLElement, rows: Matchup[], aggregates: CharacterAggregate[]): void {
  if (!rows.length) {
    container.innerHTML = '<p class="statistics-empty">No matchups for these filters.</p>';
    return;
  }

  const names = new Map(aggregates.map(row => [row.character, row.name]));
  const name = (id: string) => names.get(id) ?? (Object.hasOwn(HISTORY_CHARACTERS, id) ? HISTORY_CHARACTERS[id] : id);
  const sorted = (ids: string[]) => [...new Set(ids)].sort((a, b) => name(a).localeCompare(name(b)) || a.localeCompare(b));
  const characters = sorted(rows.map(row => row.character));
  const opponents = sorted(rows.map(row => row.opponent));
  const byDirection = new Map(rows.map(row => [direction(row.character, row.opponent), row]));
  const details: string[] = [];

  function cell(character: string, opponent: string): string {
    const row = byDirection.get(direction(character, opponent));
    if (!row?.games) return '<td class="statistics-matchup-missing" aria-label="No games">—</td>';

    const mirror = character === opponent;
    // The API counts both seats for a mirror matchup.
    const games = mirror ? row.games / 2 : row.games;
    const winRate = Math.round(row.wins / row.games * 100);
    const tone = mirror ? 'mirror' : winRate > 50 ? 'high' : winRate < 50 ? 'low' : 'even';
    const opponentWins = byDirection.get(direction(opponent, character))?.wins;
    const label = mirror ? `${name(character)} mirror` : `${name(character)} vs ${name(opponent)}`;
    const opponentResult = opponentWins === undefined ? 'Opponent wins unavailable' : `${name(opponent)} ${opponentWins} wins`;
    const results = mirror
      ? `${row.wins} with a winner`
      : `${name(character)} ${row.wins} wins · ${opponentResult}`;
    const noWinner = mirror ? games - row.wins : opponentWins === undefined ? 0 : games - row.wins - opponentWins;
    const summary = `${label} · ${gamesLabel(games)} · ${results}${noWinner > 0 ? ` · ${noWinner} without a winner` : ''}`;
    const index = details.push(summary) - 1;
    const value = mirror ? 'Mirror' : `${winRate}%`;
    const strength = Math.abs(winRate - 50) * 2;
    return `<td><button type="button" class="statistics-matchup-cell" data-tone="${tone}" data-matchup="${index}" aria-pressed="false"
      aria-label="${escape(`${value} · ${gamesLabel(games)} · ${label}`)}" title="${escape(summary)}" style="--matchup-strength: ${strength}%">
      <strong>${value}</strong><small>${gamesLabel(games)}</small>
    </button></td>`;
  }

  const headers = opponents.map(id => `<th scope="col">${characterLabel(id, name(id))}</th>`).join('');
  const body = characters.map(id => `<tr><th scope="row">${characterLabel(id, name(id))}</th>${opponents.map(opponent => cell(id, opponent)).join('')}</tr>`).join('');
  const prompt = 'Select a matchup to see the score.';
  container.innerHTML = `<div class="statistics-matchup-guide">
    <span id="statisticsMatchupGuide">Two-player battles · Win rate for the character in each row</span>
    <span class="statistics-matchup-legend"><span data-tone="low">Below 50%</span><span data-tone="even">50%</span><span data-tone="high">Above 50%</span></span>
  </div>
  <div class="statistics-matchup-detail" role="status">${prompt}</div>
  <div class="statistics-scroll statistics-matchup-scroll" role="region" aria-label="Matchup matrix" tabindex="0">
    <table class="statistics-matchup-matrix" aria-describedby="statisticsMatchupGuide">
      <thead><tr><th scope="col">Character / opponent</th>${headers}</tr></thead><tbody>${body}</tbody>
    </table>
  </div>`;

  const detail = container.querySelector<HTMLElement>('.statistics-matchup-detail')!;
  const matrix = container.querySelector<HTMLTableElement>('table')!;
  let selected: HTMLButtonElement | null = null;
  matrix.addEventListener('click', event => {
    const button = (event.target as Element).closest<HTMLButtonElement>('[data-matchup]');
    if (!button) return;
    selected?.setAttribute('aria-pressed', 'false');
    selected = selected === button ? null : button;
    selected?.setAttribute('aria-pressed', 'true');
    detail.textContent = selected ? details[Number(selected.dataset.matchup)] : prompt;
  });
}
