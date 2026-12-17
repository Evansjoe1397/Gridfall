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
