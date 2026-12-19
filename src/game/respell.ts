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

/** Minimum number of training words a grapheme–sound pair needs before a respelling may use it. */
export const PUZZLE_MIN_COUNT = 7;

export interface Respelling {
  /** The respelled word; the word itself if it has no pronunciation or no spelling. */
  shown: string;
  /** The respelling split into letter groups with their sounds; empty when the word is shown as is. */
  parts: Part[];
}

/**
 * Respell a dictionary word: take its first pronunciation, generate its spellings, then pick the median of the
 * middle five exactly as the explorer ranks them. The settings are the explorer's defaults except for a grapheme
 * minimum of PUZZLE_MIN_COUNT; set the explorer to the same to see the same middle five.
 */
export function respellWord(data: Data, speller: Speller, word: string): Respelling {
  // skip spellings seen in fewer than PUZZLE_MIN_COUNT training words (rare loanword spellings like kh = /h/)
  const st: Settings = { ...DEFAULT_SETTINGS, minc: PUZZLE_MIN_COUNT };
  const key = data.dict.get(word.toLowerCase())?.prons[0];
  if (!key) return { shown: word, parts: [] };
  const ph = key.split(' ');
  let list = speller(ph, st);
  // fall back to looser settings rather than leave the word unspelled: positional rules first, then rare pairs
  if (!list.length) list = speller(ph, { ...st, strict: false });
  if (!list.length) list = speller(ph, { ...st, strict: false, minc: 1 });
  if (!list.length) return { shown: word, parts: [] };
  const { middle, best } = rank([list], key + JSON.stringify(st));
  // the centre of the middle five is the median spelling; a word with few spellings may have no middle group
  const combo = middle.length ? middle[Math.floor(middle.length / 2)].c : best[best.length - 1];
  const s = list[combo.ix[0]];
  return { shown: s.spelling, parts: explain(data.engine, s.segs, word.toLowerCase()) };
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
