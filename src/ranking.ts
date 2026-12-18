import type { Spelling } from './engine';

/** One choice of spelling per word (indices into each word's list) and its total log-share. */
export interface Combo {
  ix: number[];
  ls: number;
}

export interface RankedCombo {
  c: Combo;
  lbl: string;
}

export interface Ranking {
  /** Total number of combinations. */
  N: number;
  /** Best combinations, best first (all of them for a single word, else up to 300). */
  best: Combo[];
  /** Number of least-likely combinations shown. */
  nb: number;
  /** Least-likely combinations with rank labels, most likely of them first. */
  worst: RankedCombo[];
  /** Combinations around the median rank. */
  middle: RankedCombo[];
  midCap: string;
}

/** Exact k-best (or k-worst) combinations of per-word lists, each sorted best-first. */
function kbest(lists: Spelling[][], K: number, worst: boolean): Combo[] {
  let combos: Combo[] = [{ ix: [], ls: 0 }];
  for (const L of lists) {
    const n = Math.min(K, L.length), nx: Combo[] = [];
    for (const c of combos)
      for (let j = 0; j < n; j++) {
        const t = worst ? L.length - 1 - j : j;
        nx.push({ ix: c.ix.concat(t), ls: c.ls + L[t].ls });
      }
    nx.sort((x, y) => (worst ? x.ls - y.ls : y.ls - x.ls));
    combos = nx.slice(0, K);
  }
  return combos;
}

export const fmt = (n: number): string =>
  n < 1e15 ? Math.round(n).toLocaleString() : n.toExponential(2).replace('e+', ' × 10^');

export const pctS = (l: number): string => {
  const s = Math.exp(l);
  return s >= 0.001 ? (s * 100).toFixed(s < 0.1 ? 1 : 0) + '%' : s >= 1e-6 ? '<0.1%' : '≈0%';
};

/** Seeded PRNG (mulberry32) keyed by an FNV-1a hash of the string, so estimates are stable. */
function seededRandom(seed: string): () => number {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rank sentence spellings: most likely, middle and least likely, plus the best list. `seed` keys the sampling. */
export function rank(lists: Spelling[][], seed: string): Ranking {
  const single = lists.length === 1;
  const N = lists.reduce((a, l) => a * l.length, 1);
  const K = single ? lists[0].length : 300;
  const best = kbest(lists, K, false);
  const nb = Math.min(5, Math.max(0, N - 5));
  const worstC = nb ? kbest(lists, nb, true).reverse() : [];
  const rankLbl = (i: number) => (N < 1e15 ? (i + 1).toLocaleString() : null);
  const worst = worstC.map((c, k) => {
    const off = nb - 1 - k;
    return { c, lbl: rankLbl(N - 1 - off) || (off ? 'last−' + off : 'last') };
  });

  // middle five: ranks centred on the median, kept clear of the top and bottom groups
  let middle: RankedCombo[] = [], midCap = '';
  const lo = 5, hi = N - nb; // 0-based ranks available for the middle
  if (hi - lo > 0) {
    const cnt = Math.min(5, hi - lo);
    const start = Math.max(lo, Math.min(Math.floor((N - 1) / 2) - 2, hi - cnt));
    if (N <= 200000) {
      // exact: enumerate every combination
      let all: Combo[] = [{ ix: [], ls: 0 }];
      for (const L of lists) {
        const nx: Combo[] = [];
        for (const c of all) for (let j = 0; j < L.length; j++) nx.push({ ix: c.ix.concat(j), ls: c.ls + L[j].ls });
        all = nx;
      }
      all.sort((x, y) => y.ls - x.ls);
      middle = all.slice(start, start + cnt).map((c, k) => ({ c, lbl: (start + k + 1).toLocaleString() }));
      midCap =
        cnt === 1
          ? `Rank ${(start + 1).toLocaleString()} of ${fmt(N)}`
          : `Ranks ${(start + 1).toLocaleString()}–${(start + cnt).toLocaleString()} of ${fmt(N)}`;
    } else {
      // estimated: uniform random combinations share the full ranking's score distribution
      const rnd = seededRandom(seed);
      const S = 20000, smp: Combo[] = [];
      for (let i = 0; i < S; i++) {
        const ix = lists.map(L => Math.floor(rnd() * L.length));
        smp.push({ ix, ls: ix.reduce((t, j, w) => t + lists[w][j].ls, 0) });
      }
      smp.sort((x, y) => y.ls - x.ls);
      const q0 = S / 2 - 2;
      middle = smp.slice(q0, q0 + 5).map((c, k) => ({
        c,
        lbl: N < 1e15 ? '≈' + Number((((q0 + k + 0.5) / S) * N).toPrecision(3)).toLocaleString() : 'mid',
      }));
      midCap = `Around rank ${fmt(N / 2)}, estimated from ${S.toLocaleString()} random samples`;
    }
  }
  return { N, best, nb, worst, middle, midCap };
}
