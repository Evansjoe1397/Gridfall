import {
  BOT_CHALLENGE_ARENAS, BOT_CHALLENGE_PAGE_SIZE, ChallengeFilterSchema, challengeCompletedEntry, challengeReport, filterChallengeMatches,
  type BotChallengeRecord, type ChallengeAggregate, type ChallengeCardAggregate,
  type ChallengeCompletedEntry, type ChallengeReport, type ChallengeSeat,
} from '../shared/bot-challenge.ts';
import { cardDefinition, type HotseatCharacterId } from '../shared/game.ts';
import { HISTORY_CHARACTERS } from '../shared/match-history.ts';
import { challengeRequest, queuedBotChallenges, retryBotChallengeSaves } from './bot-challenge-client.ts';
import { STATS_GROUPS, type StatsGroup } from './statistics-metrics.ts';
import { sortAggregates, type SortDirection } from './statistics-tables.ts';
import { arenaLabel, characterLabel, escape, metricLabel, percent } from './statistics-view.ts';
import { formatSummaryDuration } from './summary-duration.ts';

const role = (seat: ChallengeSeat) => seat === 'P1' ? 'Human' : 'Bot';
const name = (character: string) => HISTORY_CHARACTERS[character] ?? character;
const label = (character: string, winner = false) => characterLabel(character, name(character), winner);
const date = (time: number) => new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const empty = (message: string) => '<p class="statistics-empty">' + message + '</p>';
const option = (value: string, text: string) => '<option value="' + escape(value) + '">' + escape(text) + '</option>';
const tabs = { overview: 'Overview', matchups: 'Matchups', cards: 'Card usage', completed: 'Completed' };
type Tab = keyof typeof tabs;
type Page = { entries: ChallengeCompletedEntry[]; total: number };
type StatisticsResponse = Omit<ChallengeReport, 'cardChallenges' | 'cardDuels'>
  & Partial<Pick<ChallengeReport, 'cardChallenges' | 'cardDuels'>>;

function table(headers: string[], body: string): string {
  return '<div class="statistics-scroll"><table><thead><tr>' + headers.map(column => '<th scope="col">' + column + '</th>').join('')
    + '</tr></thead><tbody>' + body + '</tbody></table></div>';
}

export function mountBotChallengeStatistics(button: HTMLElement, roster: readonly HotseatCharacterId[]): void {
  const dialog = document.createElement('dialog');
  dialog.id = 'botChallengeStatisticsDialog';
  dialog.className = 'statistics-dialog';
  dialog.setAttribute('aria-labelledby', 'botChallengeStatisticsTitle');
  const characters = roster.map(id => option(id, name(id))).join('');
  dialog.innerHTML = '<header><h2 id="botChallengeStatisticsTitle">Bot Challenge Stats</h2><button type="button" data-close>Back to Statistics</button></header>'
    + '<nav class="statistics-tabs" aria-label="Bot Challenge statistics views">'
    + Object.entries(tabs).map(([id, title]) => '<button type="button" data-tab="' + id + '">' + title + '</button>').join('') + '</nav>'
    + '<form class="statistics-filters"><label>Character<select name="character">' + option('', 'No selection') + characters + '</select></label>'
    + '<label>Bot<select name="bot">' + option('', 'No selection') + characters + '</select></label>'
    + '<label>Player Name<select name="tester">' + option('', 'All testers') + '</select></label>'
    + '<label>Arena<select name="arena">' + option('', 'All arenas') + BOT_CHALLENGE_ARENAS.map(id => option(id, arenaLabel(id))).join('') + '</select></label>'
    + '<details class="statistics-extra-filters"><summary>More filters</summary><div><label>From<input type="date" name="from"></label>'
    + '<label>Through<input type="date" name="to"></label></div></details>'
    + '<div class="statistics-filter-actions"><button type="submit">Apply</button><button type="reset">Reset</button>'
    + '<span class="statistics-status" role="status" aria-live="polite"></span></div></form>'
    + '<section><div class="statistics-section-tools" data-metric-tools><label class="statistics-metric">Stats <select data-metric>'
    + Object.entries(STATS_GROUPS).map(([id, group]) => option(id, group.label)).join('') + '</select></label></div><div data-content></div></section>';
  document.body.append(dialog);
  const element = <T extends HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!;
  const form = element<HTMLFormElement>('form');
  const status = element('.statistics-status');
  const content = element('[data-content]');
  let tab: Tab = 'overview';
  let applied = new URLSearchParams();
  let report: StatisticsResponse | null = null;
  let page: Page | null = null;
  let browserRecords: BotChallengeRecord[] = [];
  let pageNumber = 0;
  let revision = 0;
  let sortColumn = 'games';
  let direction: SortDirection = 'descending';

  function overview(report: StatisticsResponse): string {
    const group = element<HTMLSelectElement>('[data-metric]').value as StatsGroup;
    const rows = [...report.aggregates];
    // Include every bot-supported role in an unfiltered overview, even before its first match.
    if (![...applied.keys()].length) for (const character of roster) for (const seat of ['P1', 'P2'] as const) {
      if (!rows.some(row => row.character === character && row.seat === seat)) rows.push({ character, seat, name: name(character), games: 0, wins: 0, metrics: {} });
    }
    const average = (row: ChallengeAggregate, metric: string) => row.metrics[metric]?.count ? row.metrics[metric].sum / row.metrics[metric].count : null;
    const columns = [
      { key: 'name', label: 'Character', value: (row: ChallengeAggregate) => row.name },
      { key: 'seat', label: 'Played by', value: (row: ChallengeAggregate) => role(row.seat) },
      { key: 'games', label: 'Games', value: (row: ChallengeAggregate) => row.games },
      { key: 'wins', label: 'Wins', value: (row: ChallengeAggregate) => row.wins },
      { key: 'winrate', label: 'Winrate', value: (row: ChallengeAggregate) => row.games ? row.wins / row.games : null },
      ...STATS_GROUPS[group].metrics.map(metric => ({ key: metric, label: 'Avg ' + metricLabel(metric), value: (row: ChallengeAggregate) => average(row, metric) })),
    ];
    const selected = columns.find(column => column.key === sortColumn) ?? columns[2];
    const headers = columns.map(column => '<th scope="col"' + (selected === column ? ' aria-sort="' + direction + '"' : '')
      + '><button type="button" data-sort-column="' + column.key + '">' + escape(column.label)
      + (selected === column ? (direction === 'ascending' ? ' ↑' : ' ↓') : '') + '</button></th>').join('');
    const body = sortAggregates(rows, selected.value, direction).map(row => {
      const metrics = STATS_GROUPS[group].metrics.map(metric => '<td>' + (average(row, metric)?.toFixed(2) ?? '—') + '</td>').join('');
      return '<tr><th scope="row">' + label(row.character) + '</th><td>' + role(row.seat) + '</td><td>' + row.games + '</td><td>' + row.wins
        + '</td><td>' + percent(row.wins, row.games) + '</td>' + metrics + '</tr>';
    }).join('');
    return rows.length ? '<div class="statistics-scroll"><table><thead><tr>' + headers + '</tr></thead><tbody>' + body + '</tbody></table></div>'
      : empty('No duels match these filters.');
  }

  function matchups(report: StatisticsResponse): string {
    return report.matchups.length ? table(['Human character', 'Bot', 'Games', 'Human wins', 'Bot wins', 'Draws'], report.matchups.map(row =>
      '<tr><th scope="row">' + label(row.human) + '</th><td>' + label(row.bot) + '</td><td>' + row.games + '</td><td>' + row.humanWins + ' ('
      + percent(row.humanWins, row.games) + ')</td><td>' + row.botWins + ' (' + percent(row.botWins, row.games) + ')</td><td>'
      + (row.games - row.humanWins - row.botWins) + '</td></tr>').join('')) : empty('No matchups match these filters.');
  }

  function cardUsage(report: StatisticsResponse): string {
    return report.cards.length ? '<p class="statistics-note">Focus usage is the share of opening Focus picks whose selected copy was used at least once.</p>'
      + table(['Card', 'Character', 'Played by', 'Uses', 'Prompted discards', 'Duels used', 'Focus picks', 'Focus usage'], report.cards.map(row =>
        '<tr><th scope="row">' + escape(cardDefinition({ instanceId: '', cardId: row.card }).name) + '</th><td>' + label(row.character)
        + '</td><td>' + role(row.seat) + '</td><td>' + row.used + '</td><td>' + row.discarded + '</td><td>' + row.duelsUsed
        + '</td><td>' + row.focusPicks + '</td><td>' + percent(row.focusUsed, row.focusPicks) + '</td></tr>').join('')) : empty('No card activity matches these filters.');
  }

  function completedRows(page: Page): string {
    if (!page.entries.length) return empty('No completed challenges match these filters.');
    const records = page.entries.map(({ record, canDelete }) => {
      const humanWins = record.matches.filter(match => match.winner === 'P1').length;
      const botWins = record.matches.filter(match => match.winner === 'P2').length;
      return '<details class="statistics-match challenge-completed" data-challenge="' + escape(record.id)
        + '"><summary><strong>' + escape(record.tester) + '</strong><span>' + role(record.winner) + ' team won · ' + humanWins + '–' + botWins
        + '</span><span class="statistics-row-date">' + escape(date(record.endedAt)) + '</span></summary><div class="statistics-match-body">'
        + '<div class="statistics-match-meta"><span>' + record.roster.length + ' vs ' + record.roster.length + '</span><span>' + record.matches.length + ' duels</span>'
        + '<span>' + formatSummaryDuration(record.endedAt - record.startedAt) + '</span></div>'
        + table(['Round / duel', 'Human character', 'Bot', 'Arena', 'Winner'], record.matches.map(match =>
          '<tr><td>' + match.round + ' / ' + match.number + '</td><td>' + label(match.human, match.winner === 'P1') + '</td><td>'
          + label(match.bot, match.winner === 'P2') + '</td><td>' + escape(arenaLabel(match.arena)) + '</td><td>'
          + (match.winner ? role(match.winner) : 'Draw') + '</td></tr>').join(''))
        + '<details data-duel-detail><summary>Battle statistics</summary><div data-detail-content></div></details>'
        + (canDelete ? '<button type="button" data-delete-start>Delete challenge</button><div class="statistics-delete-confirmation" data-delete-confirmation hidden>'
          + '<span>Delete this challenge and its statistics?</span><button type="button" data-delete-confirm>Delete</button><button type="button" data-delete-cancel>Cancel</button></div>' : '')
        + '</div></details>';
    }).join('');
    return records + '<div class="statistics-pagination"><button type="button" data-page="-1"' + (pageNumber === 0 ? ' disabled' : '')
      + '>Previous</button><span>' + (pageNumber * BOT_CHALLENGE_PAGE_SIZE + 1) + '–' + (pageNumber * BOT_CHALLENGE_PAGE_SIZE + page.entries.length)
      + ' / ' + page.total + '</span><button type="button" data-page="1"' + ((pageNumber + 1) * BOT_CHALLENGE_PAGE_SIZE >= page.total ? ' disabled' : '')
      + '>Next</button></div>';
  }

  function render(): void {
    element('[data-metric-tools]').hidden = tab !== 'overview';
    dialog.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(control => {
      if (control.dataset.tab === tab) control.setAttribute('aria-current', 'page');
      else control.removeAttribute('aria-current');
    });
    if (!report) { content.innerHTML = ''; return; }
    content.innerHTML = tab === 'overview' ? overview(report) : tab === 'matchups' ? matchups(report)
      : tab === 'cards' ? cardUsage(report) : page ? completedRows(page) : '';
  }

  function renderTotals(): void {
    if (!report) return;
    const challenges = tab === 'cards' ? report.cardChallenges : report.challenges;
    const duels = tab === 'cards' ? report.cardDuels : report.duels;
    const total = challenges === undefined || duels === undefined ? report.cards.length + ' card entries' : challenges + ' challenges · ' + duels + ' duels';
    status.textContent = browserRecords.length ? total + ' · Showing browser records pending sync.' : total;
  }

  async function refresh(): Promise<void> {
    const current = ++revision;
    status.textContent = 'Loading…';
    const params = new URLSearchParams(applied);
    params.set('page', String(pageNumber));
    let nextReport: StatisticsResponse;
    let nextPage: Page | null;
    let pending: BotChallengeRecord[] = [];
    try {
      [nextReport, nextPage] = await Promise.all([
        challengeRequest<StatisticsResponse>('/report?' + applied),
        tab === 'completed' ? challengeRequest<Page>('/completed?' + params) : Promise.resolve(null),
      ]);
      if (current !== revision) return;
      const human = applied.get('character');
      const bot = applied.get('bot');
      // A running game server can still use the previous report format after a client rebuild.
      if (nextReport.cardDuels === undefined && (human || bot)) {
        const scope = new URLSearchParams(applied);
        scope.delete('character');
        scope.delete('bot');
        const overall = await challengeRequest<{ cards: ChallengeCardAggregate[] }>('/report?' + scope);
        nextReport.cards = overall.cards.filter(row => row.character === (row.seat === 'P1' ? human : bot));
      }
    } catch (error) {
      if (current !== revision) return;
      pending = queuedBotChallenges();
      if (!pending.length) {
        browserRecords = []; report = null; page = null; render();
        status.textContent = error instanceof Error ? error.message : 'Could not load Bot Challenge statistics.';
        return;
      }
      const filter = ChallengeFilterSchema.parse(Object.fromEntries([...applied].map(([key, value]) =>
        [key, key === 'from' || key === 'to' ? Number(value) : value])));
      nextReport = challengeReport(pending, filter);
      const matching = pending.filter(record => filterChallengeMatches(record, filter).length)
        .sort((a, b) => b.endedAt - a.endedAt || a.id.localeCompare(b.id));
      const offset = pageNumber * BOT_CHALLENGE_PAGE_SIZE;
      nextPage = { total: matching.length, entries: matching.slice(offset, offset + BOT_CHALLENGE_PAGE_SIZE)
        .map(record => challengeCompletedEntry(record, false)) };
    }
    if (current !== revision) return;
    if (nextPage && !nextPage.entries.length && pageNumber > 0) {
      pageNumber = Math.max(0, Math.ceil(nextPage.total / BOT_CHALLENGE_PAGE_SIZE) - 1);
      await refresh(); return;
    }
    const testers = element<HTMLSelectElement>('[name="tester"]');
    const selected = testers.value;
    testers.innerHTML = option('', 'All testers') + nextReport.testers.map(tester => option(tester, tester)).join('');
    if (selected && nextReport.testers.includes(selected)) testers.value = selected;
    else if (applied.has('tester') && !nextReport.testers.includes(applied.get('tester')!)) {
      applied.delete('tester'); pageNumber = 0; await refresh(); return;
    }
    report = nextReport;
    page = nextPage;
    browserRecords = pending;
    render();
    renderTotals();
  }

  function apply(): void {
    applied = new URLSearchParams();
    for (const [key, raw] of new FormData(form)) {
      if (typeof raw !== 'string' || !raw) continue;
      if (key === 'from' || key === 'to') {
        const time = new Date(raw + 'T00:00:00');
        if (key === 'to') time.setDate(time.getDate() + 1);
        applied.set(key, String(time.getTime() - Number(key === 'to')));
      } else applied.set(key, raw);
    }
    pageNumber = 0;
    void refresh();
  }

  button.addEventListener('click', async () => {
    if (dialog.open) return;
    dialog.showModal();
    render();
    status.textContent = 'Loading…';
    await retryBotChallengeSaves();
    if (dialog.open) await refresh();
  });
  element('[data-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { revision++; });
  form.addEventListener('submit', event => { event.preventDefault(); apply(); });
  form.addEventListener('reset', () => queueMicrotask(apply));
  element('[data-metric]').addEventListener('change', () => { sortColumn = 'games'; direction = 'descending'; render(); });
  dialog.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(control => control.addEventListener('click', () => {
    tab = control.dataset.tab as Tab;
    render();
    if (tab === 'completed' || !report) void refresh();
    else renderTotals();
  }));
  content.addEventListener('click', async event => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button');
    if (!button) return;
    const column = button.dataset.sortColumn;
    if (column) {
      direction = sortColumn === column ? (direction === 'ascending' ? 'descending' : 'ascending') : column === 'name' ? 'ascending' : 'descending';
      sortColumn = column; render();
      content.querySelector<HTMLButtonElement>('[data-sort-column="' + column + '"]')?.focus({ preventScroll: true });
    }
    if (button.dataset.page) { pageNumber = Math.max(0, pageNumber + Number(button.dataset.page)); void refresh(); return; }
    const card = button.closest<HTMLElement>('[data-challenge]');
    if (!card) return;
    const confirm = card.querySelector<HTMLElement>('[data-delete-confirmation]')!;
    if (button.hasAttribute('data-delete-start')) { confirm.hidden = false; confirm.querySelector('button')?.focus(); }
    else if (button.hasAttribute('data-delete-cancel')) { confirm.hidden = true; card.querySelector<HTMLButtonElement>('[data-delete-start]')?.focus(); }
    else if (button.hasAttribute('data-delete-confirm')) {
      button.disabled = true;
      try { await challengeRequest('/' + encodeURIComponent(card.dataset.challenge!), { method: 'DELETE' }); await refresh(); }
      catch { status.textContent = 'Could not delete the challenge. Try again.'; button.disabled = false; }
    }
  });
  content.addEventListener('toggle', async event => {
    const detail = event.target as HTMLDetailsElement;
    if (!detail.hasAttribute('data-duel-detail') || !detail.open || detail.dataset.loading) return;
    const id = detail.closest<HTMLElement>('[data-challenge]')!.dataset.challenge!;
    const target = detail.querySelector<HTMLElement>('[data-detail-content]')!;
    detail.dataset.loading = 'yes';
    target.textContent = 'Loading…';
    try {
      const record = browserRecords.find(entry => entry.id === id) ?? await challengeRequest<BotChallengeRecord>('/' + encodeURIComponent(id));
      const metrics = ['totalDamage', 'attackDamage', 'perkDamage', 'defensiveRetaliationDamage', 'damageTaken',
        'combatDamageBlocked', 'hitPointsHealed', 'finalHp', 'squaresMoved', 'objectsDestroyed'] as const;
      target.innerHTML = table(['Duel', 'Played by', 'Character', 'Turns', ...metrics.map(metricLabel)], record.matches.flatMap(match =>
        (['P1', 'P2'] as const).map(seat => '<tr><td>' + match.number + '</td><td>' + role(seat) + '</td><td>'
          + label(seat === 'P1' ? match.human : match.bot, match.winner === seat) + '</td><td>' + match.turns + '</td>'
          + metrics.map(metric => '<td>' + match.stats[seat].metrics[metric] + '</td>').join('') + '</tr>')).join(''));
    } catch {
      delete detail.dataset.loading;
      target.textContent = 'Could not load the battle statistics.';
    }
  }, true);
}
