// Spelling engine: joint trigram over grapheme:phoneme tokens, beam search.

/** Compact model as written by train.py. Token ids index every array. */
export interface Model {
  tokens: string[];
  /** Unigram log-probabilities. */
  p1: number[];
  /** Bigram log-probabilities: [a, b, logp]. */
  p2: [number, number, number][];
  /** Bigram backoff weights: [a, weight]. */
  g2: [number, number][];
  /** Trigram log-probabilities: [a, b, c, logp]. */
  p3: [number, number, number, number][];
  /** Trigram backoff weights: [a, b, weight]. */
  g3: [number, number, number][];
  /** Per token: word counts at [start, middle, end, whole word]. */
  pos: [number, number, number, number][];
  /** Per token: example words at [start, middle, end, whole word]. */
  ex: [string[], string[], string[], string[]][];
}

export interface GenerateOptions {
  /** Beam width per phoneme position. Default 3000. */
  beam?: number;
  /** Skip tokens seen in fewer than this many words. Default 1. */
  minCount?: number;
  /** Only allow tokens in positions where they occurred in training. */
  strict?: boolean;
  /** Maximum number of spellings returned. Default 30. */
  topN?: number;
  /** n-gram order, 1–3. Default 3. */
  order?: number;
  /** Temperature; values above 1 flatten the distribution. Default 1. */
  temp?: number;
}

/** A grapheme and the phonemes (space-separated ARPABET) it spells. */
export type Segment = [grapheme: string, phonemes: string];

export interface Spelling {
  spelling: string;
  /** Share of probability among the spellings found. */
  share: number;
  /** Log of share. */
  ls: number;
  /** Total log-probability, summed over alignments. */
  logp: number;
  /** Segmentation of the best alignment. */
  segs: Segment[];
}

export interface Engine {
  generate(phones: string[], opts?: GenerateOptions): Spelling[];
  gra: string[];
  pho: string[][];
  tokens: string[];
  pos: Model['pos'];
  ex: Model['ex'];
  total(t: number): number;
}

interface Hyp {
  a: number;
  b: number;
  lp: number;
  segs: number[];
}

export function buildEngine(M: Model): Engine {
  const T = M.tokens, V = T.length;
  const gra = T.map(t => (t.includes(':') ? t.slice(0, t.lastIndexOf(':')) : ''));
  const pho = T.map(t => (t.includes(':') ? t.slice(t.lastIndexOf(':') + 1).split('.') : []));
  const p1 = M.p1;
  const p2 = new Map<number, number>(), g2 = new Map<number, number>();
  const p3 = new Map<number, number>(), g3 = new Map<number, number>();
  for (const [a, b, l] of M.p2) p2.set(a * V + b, l);
  for (const [a, l] of M.g2) g2.set(a, l);
  for (const [a, b, c, l] of M.p3) p3.set((a * V + b) * V + c, l);
  for (const [a, b, l] of M.g3) g3.set(a * V + b, l);
  const lp2 = (b: number, c: number): number => {
    const v = p2.get(b * V + c);
    return v !== undefined ? v : (g2.get(b) || 0) + p1[c];
  };
  const lp3 = (a: number, b: number, c: number): number => {
    const v = p3.get((a * V + b) * V + c);
    return v !== undefined ? v : (g3.get(a * V + b) || 0) + lp2(b, c);
  };
  const lpFor = (order: number) => (a: number, b: number, c: number): number =>
    order === 3 ? lp3(a, b, c) : order === 2 ? lp2(b, c) : p1[c];
  const total = (t: number) => M.pos[t][0] + M.pos[t][1] + M.pos[t][2] + M.pos[t][3];

  // index tokens by first phoneme
  const byFirst = new Map<string, number[]>();
  for (let t = 2; t < V; t++) {
    const f = pho[t][0];
    let list = byFirst.get(f);
    if (!list) byFirst.set(f, (list = []));
    list.push(t);
  }
  const posOk = (t: number, start: number, end: number, n: number) => {
    const p = M.pos[t];
    if (start === 0 && end === n) return p[3] > 0 || (p[0] > 0 && p[2] > 0);
    if (start === 0) return p[0] > 0;
    if (end === n) return p[2] > 0;
    return p[1] > 0;
  };

  function generate(phones: string[], opts: GenerateOptions = {}): Spelling[] {
    const beam = opts.beam || 3000, minCount = opts.minCount || 1, strict = !!opts.strict, topN = opts.topN || 30;
    const n = phones.length;
    const lp = lpFor(opts.order || 3);
    const invT = 1 / (opts.temp || 1);
    if (!n) return [];
    const buckets: Hyp[][] = Array.from({ length: n + 1 }, () => []);
    buckets[0].push({ a: 0, b: 0, lp: 0, segs: [] });
    for (let j = 0; j < n; j++) {
      let hs = buckets[j];
      if (!hs.length) continue;
      if (hs.length > beam) {
        hs.sort((x, y) => y.lp - x.lp);
        hs = hs.slice(0, beam);
      }
      const cands = byFirst.get(phones[j]) || [];
      for (const t of cands) {
        const ps = pho[t];
        if (ps.length === 2 && phones[j + 1] !== ps[1]) continue;
        if (total(t) < minCount) continue;
        const end = j + ps.length;
        if (end > n) continue;
        if (strict && !posOk(t, j, end, n)) continue;
        for (const h of hs) {
          buckets[end].push({ a: h.b, b: t, lp: h.lp + invT * lp(h.a, h.b, t), segs: h.segs.concat(t) });
        }
      }
    }
    // finish and aggregate by spelling (sum over alignments)
    const agg = new Map<string, { spelling: string; lp: number; best: number; segs: number[] }>();
    for (const h of buckets[n]) {
      const l = h.lp + invT * lp(h.a, h.b, 1);
      const sp = h.segs.map(t => gra[t]).join('');
      const cur = agg.get(sp);
      if (!cur) agg.set(sp, { spelling: sp, lp: l, best: l, segs: h.segs });
      else {
        const m = Math.max(cur.lp, l);
        cur.lp = m + Math.log(Math.exp(cur.lp - m) + Math.exp(l - m));
        if (l > cur.best) {
          cur.best = l;
          cur.segs = h.segs;
        }
      }
    }
    const res = [...agg.values()].sort((x, y) => y.lp - x.lp);
    if (!res.length) return [];
    const m = res[0].lp;
    let Z = 0;
    for (const r of res) Z += Math.exp(r.lp - m);
    return res.slice(0, topN).map(r => ({
      spelling: r.spelling,
      share: Math.exp(r.lp - m) / Z,
      ls: r.lp - m - Math.log(Z),
      logp: r.lp,
      segs: r.segs.map((t): Segment => [gra[t], pho[t].join(' ')]),
    }));
  }

  return { generate, gra, pho, tokens: T, pos: M.pos, ex: M.ex, total };
}
