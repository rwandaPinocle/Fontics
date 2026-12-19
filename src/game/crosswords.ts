export interface Entry {
  number: number;
  direction: 'across' | 'down';
  /** Row and column of the first letter, from 0. */
  row: number;
  col: number;
  answer: string;
  /** The model's respelling of the answer. */
  clue: string;
  /** A written description of the answer, revealed on request. */
  hint: string;
}

export interface Crossword {
  id: number;
  title: string;
  width: number;
  height: number;
  /** One string per row: a letter, or "." for an empty square. */
  grid: string[];
  entries: Entry[];
}

const files = import.meta.glob<Crossword>('../data/crosswords/*.json', { eager: true, import: 'default' });

/** Puzzle n is CROSSWORDS[n - 1]. */
export const CROSSWORDS: Crossword[] = Object.values(files).sort((a, b) => a.id - b.id);

const KEY = 'spellgen-crosswords';

export function loadSolved(): Set<number> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]') as unknown;
    return new Set(Array.isArray(v) ? v.filter((n): n is number => typeof n === 'number') : []);
  } catch {
    return new Set();
  }
}

export function markSolved(level: number): void {
  const s = loadSolved();
  s.add(level);
  try {
    localStorage.setItem(KEY, JSON.stringify([...s].sort((a, b) => a - b)));
  } catch {
    // storage full or unavailable
  }
}
