import quotes from '../data/pop-quotes.json';

export interface Quote {
  id: number;
  quote: string;
  author: string;
  source: string;
  category: string;
  hints: string[];
}

/**
 * Quote ids for levels 1–100, in play order (fewest words first).
 * 100 of the 138 pop-culture quotes, keeping roughly the file's mix of categories.
 */
const LEVEL_IDS = [
  148, 193, 238, 134, 142, 164, 214, 220, 227, 235, 237, 107, 126, 129, 131, 162, 163, 170, 171, 175,
  177, 188, 191, 198, 204, 211, 212, 213, 217, 228, 230, 115, 117, 130, 132, 137, 144, 147, 160, 169,
  173, 180, 181, 183, 186, 194, 197, 219, 103, 106, 110, 111, 116, 125, 143, 158, 172, 182, 185, 201,
  202, 205, 207, 210, 215, 225, 105, 109, 114, 120, 124, 136, 165, 179, 190, 200, 145, 149, 152, 195,
  208, 216, 224, 232, 101, 113, 122, 128, 146, 121, 156, 167, 199, 150, 226, 157, 141, 234, 118, 138,
];

const byId = new Map((quotes as Quote[]).map(q => [q.id, q]));

/** Level n is LEVELS[n - 1]. */
export const LEVELS: Quote[] = LEVEL_IDS.map(id => {
  const q = byId.get(id);
  if (!q) throw new Error(`Level quote ${id} is missing from pop-quotes.json`);
  return q;
});

const KEY = 'spellgen-levels';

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
