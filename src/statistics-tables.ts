import type { CharacterAggregate } from '../shared/match-history.ts';

type SortValue = string | number | null;
export type SortDirection = 'ascending' | 'descending';

export function sortAggregates(
  rows: CharacterAggregate[],
  value: (row: CharacterAggregate) => SortValue,
  direction: SortDirection,
): CharacterAggregate[] {
  const sign = direction === 'ascending' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const left = value(a);
    const right = value(b);
    if (left === null) return right === null ? 0 : 1;
    if (right === null) return -1;
    return sign * (typeof left === 'string' ? left.localeCompare(String(right)) : left - Number(right));
  });
}

export type Matchup = { character: string; opponent: string; games: number; wins: number };

export function pairMatchups(rows: Matchup[]): (Matchup & { opponentWins?: number })[] {
  const key = (character: string, opponent: string) => JSON.stringify([character, opponent]);
  const byDirection = new Map(rows.map(row => [key(row.character, row.opponent), row]));
  return rows.flatMap(row => {
    if (row.character === row.opponent) {
      // The API counts both seats in a same-character battle.
      return [{ ...row, games: row.games / 2 }];
    }
    const reverse = byDirection.get(key(row.opponent, row.character));
    if (reverse && row.character > row.opponent) return [];
    return [{ ...row, opponentWins: reverse?.wins }];
  });
}
