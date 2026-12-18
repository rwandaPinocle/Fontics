import { DEFAULT_SETTINGS, type Data, type Settings, type Speller } from '../data';
import type { Engine, Segment } from '../engine';
import { IPA, ipa } from '../phonemes';
import { rank } from '../ranking';

/** One grapheme of a respelling, the sound it stands for, and a real word that spells the sound the same way. */
export interface Part {
  /** Letters in the respelling. */
  g: string;
  /** Sound(s), space-separated ARPABET. */
  ph: string;
  /** IPA for the sound(s). */
  ipa: string;
  /** Example word, split around the matching letters: [before, match, after]. */
  ex: [string, string, string] | null;
}

/** Minimum number of training words a grapheme–sound pair needs before a puzzle may use it. */
export const PUZZLE_MIN_COUNT = 7;

/** A piece of the quote: a word to guess, or the punctuation and spaces between words. */
export type Piece = { kind: 'gap'; text: string } | { kind: 'word'; answer: string; shown: string; parts: Part[] };

export interface Puzzle {
  pieces: Piece[];
  /** Indices into `pieces` of the words, in order. */
  words: number[];
}

/** Lower-case, straight apostrophes, letters and inner apostrophes only: "Doin’" and "doin" match. */
export const normalize = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[^a-z']/g, '')
    .replace(/^'+|'+$/g, '');

/** Give the respelling the case pattern of the original word. */
function matchCase(spelling: string, original: string): string {
  if (original.length > 1 && original === original.toUpperCase()) return spelling.toUpperCase();
  if (original[0] === original[0].toUpperCase()) return spelling.charAt(0).toUpperCase() + spelling.slice(1);
  return spelling;
}

/**
 * Respell a quote: look up each word's first pronunciation, generate its spellings, then pick from the
 * middle five sentence spellings exactly as the explorer ranks them. The settings are the explorer's defaults except
 * for a grapheme minimum of PUZZLE_MIN_COUNT; set the explorer to the same to see the same middle five.
 */
export function buildPuzzle(data: Data, speller: Speller, quote: string): Puzzle {
  const pieces: Piece[] = [];
  const raw: { word: string; key: string }[] = [];
  let last = 0;
  for (const m of quote.matchAll(/[A-Za-z]+(?:'[A-Za-z]+)*'?/g)) {
    let word = m[0];
    let key = word.toLowerCase();
    // a trailing apostrophe belongs to the word only if the dictionary spells it that way (doin')
    if (key.endsWith("'") && !data.dict.has(key)) {
      word = word.slice(0, -1);
      key = key.slice(0, -1);
    }
    if (m.index > last) pieces.push({ kind: 'gap', text: quote.slice(last, m.index) });
    pieces.push({ kind: 'word', answer: word, shown: word, parts: [] });
    raw.push({ word, key });
    last = m.index + word.length;
  }
  if (last < quote.length) pieces.push({ kind: 'gap', text: quote.slice(last) });
  const words = pieces.flatMap((p, i) => (p.kind === 'word' ? [i] : []));

  // puzzles skip spellings seen in fewer than PUZZLE_MIN_COUNT training words (rare loanword spellings like kh = /h/)
  const st: Settings = { ...DEFAULT_SETTINGS, minc: PUZZLE_MIN_COUNT };
  const keys = raw.map(r => data.dict.get(r.key)?.prons[0] ?? '');
  const lists = keys.map(k => {
    if (!k) return [];
    const ph = k.split(' ');
    const r = speller(ph, st);
    if (r.length) return r;
    // fall back to looser settings rather than leave a word unspelled: positional rules first, then rare pairs
    const loose = speller(ph, { ...st, strict: false });
    return loose.length ? loose : speller(ph, { ...st, strict: false, minc: 1 });
  });

  if (lists.every(l => l.length)) {
    const { middle, best } = rank(lists, keys.join('|') + JSON.stringify(st));
    // the centre of the middle five is the median spelling; tiny quotes may have no middle group
    const combo = middle.length ? middle[Math.floor(middle.length / 2)].c : best[best.length - 1];
    combo.ix.forEach((j, w) => {
      const p = pieces[words[w]] as Extract<Piece, { kind: 'word' }>;
      p.shown = matchCase(lists[w][j].spelling, raw[w].word);
      p.parts = explain(data.engine, lists[w][j].segs, raw[w].key);
    });
  } else {
    // words with no spelling stay as written; the rest still get their most likely respelling
    lists.forEach((l, w) => {
      const p = pieces[words[w]] as Extract<Piece, { kind: 'word' }>;
      if (l.length) {
        p.shown = matchCase(l[0].spelling, raw[w].word);
        p.parts = explain(data.engine, l[0].segs, raw[w].key);
      }
    });
  }
  return { pieces, words };
}

const tokenIds = new WeakMap<Engine, Map<string, number>>();

/** Mark where the grapheme sits in the example word, looking where its position says it should be. */
function locate(word: string, g: string, at: 'start' | 'middle' | 'end' | 'whole'): [string, string, string] {
  let i =
    at === 'start' || at === 'whole'
      ? word.startsWith(g) ? 0 : -1
      : at === 'end'
        ? word.endsWith(g) ? word.length - g.length : -1
        : word.indexOf(g, 1);
  if (i < 0) i = word.indexOf(g);
  return i < 0 ? [word, '', ''] : [word.slice(0, i), g, word.slice(i + g.length)];
}

/**
 * For each segment of a respelling, pick a common training word in which the same letters spell the same sound
 * in the same part of the word (start, middle or end), avoiding the answer itself when there's another.
 */
export function explain(E: Engine, segs: Segment[], answer: string): Part[] {
  let ids = tokenIds.get(E);
  if (!ids) tokenIds.set(E, (ids = new Map(E.tokens.map((t, i) => [t, i]))));
  const n = segs.length;
  return segs.map(([g, ph], i) => {
    const t = ids.get(g + ':' + ph.split(' ').join('.'));
    const at = n === 1 ? 'whole' : i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle';
    let ex: [string, string, string] | null = null;
    if (t !== undefined) {
      const e = E.ex[t];
      const here = at === 'whole' ? e[3].concat(e[0], e[2]) : at === 'start' ? e[0].concat(e[3]) : at === 'end' ? e[2].concat(e[3]) : e[1];
      const any = here.concat(e[0], e[1], e[2], e[3]);
      const pick = any.find(w => w !== answer) ?? any[0];
      if (pick) ex = locate(pick, g, at);
    }
    // no training example: fall back to the sound's standard example word
    if (!ex) {
      const first = ph.split(' ')[0];
      ex = IPA[first] ? [IPA[first][1], '', ''] : null;
    }
    return { g, ph, ipa: ipa(ph), ex };
  });
}
