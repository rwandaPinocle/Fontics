/** Word-break marker in a phoneme sequence. */
export const BREAK = '_';

/** ARPABET → [IPA symbol, example word]. */
export const IPA: Record<string, [ipa: string, example: string]> = {
  AA: ['ɑ', 'father'], AE: ['æ', 'cat'], AH: ['ʌ', 'cup'], AX: ['ə', 'about'], AO: ['ɔ', 'thought'], AW: ['aʊ', 'now'],
  AY: ['aɪ', 'my'], EH: ['ɛ', 'bed'], ER: ['ɝ', 'bird'], EY: ['eɪ', 'day'], IH: ['ɪ', 'sit'], IY: ['i', 'see'],
  OW: ['oʊ', 'go'], OY: ['ɔɪ', 'boy'], UH: ['ʊ', 'book'], UW: ['u', 'food'],
  B: ['b', 'bat'], CH: ['tʃ', 'chin'], D: ['d', 'dog'], DH: ['ð', 'this'], F: ['f', 'fun'], G: ['ɡ', 'go'],
  HH: ['h', 'hat'], JH: ['dʒ', 'jam'], K: ['k', 'kit'], L: ['l', 'leg'], M: ['m', 'man'], N: ['n', 'no'],
  NG: ['ŋ', 'sing'], P: ['p', 'pen'], R: ['r', 'red'], S: ['s', 'sun'], SH: ['ʃ', 'ship'], T: ['t', 'top'],
  TH: ['θ', 'thin'], V: ['v', 'van'], W: ['w', 'wet'], Y: ['j', 'yes'], Z: ['z', 'zoo'], ZH: ['ʒ', 'vision'],
};

export const VOWELS = ['IY', 'IH', 'EY', 'EH', 'AE', 'AA', 'AO', 'OW', 'UH', 'UW', 'AH', 'AX', 'ER', 'AY', 'AW', 'OY'];
export const CONSONANTS = ['P', 'B', 'T', 'D', 'K', 'G', 'F', 'V', 'TH', 'DH', 'S', 'Z', 'SH', 'ZH', 'HH', 'CH', 'JH', 'M', 'N', 'NG', 'L', 'R', 'W', 'Y'];

export const isPhone = (p: string): boolean => Object.hasOwn(IPA, p);

/** IPA prefixes → ARPABET, longest matches first. */
const IPA_PARSE: [string, string][] = [
  ['tʃ', 'CH'], ['dʒ', 'JH'], ['eɪ', 'EY'], ['aɪ', 'AY'], ['ɔɪ', 'OY'], ['aʊ', 'AW'], ['oʊ', 'OW'], ['əʊ', 'OW'],
  ['ɜr', 'ER'], ['ɝ', 'ER'], ['ɚ', 'ER'], ['ɜ', 'ER'], ['iː', 'IY'], ['uː', 'UW'], ['ɑː', 'AA'], ['ɔː', 'AO'],
  ['ɑ', 'AA'], ['ɒ', 'AA'], ['æ', 'AE'], ['ʌ', 'AH'], ['ə', 'AX'], ['ɔ', 'AO'], ['ɛ', 'EH'], ['e', 'EH'],
  ['ɪ', 'IH'], ['i', 'IY'], ['ʊ', 'UH'], ['u', 'UW'], ['o', 'OW'], ['a', 'AE'],
  ['b', 'B'], ['d', 'D'], ['ð', 'DH'], ['f', 'F'], ['ɡ', 'G'], ['g', 'G'], ['h', 'HH'], ['k', 'K'], ['l', 'L'],
  ['m', 'M'], ['n', 'N'], ['ŋ', 'NG'], ['p', 'P'], ['ɹ', 'R'], ['r', 'R'], ['s', 'S'], ['ʃ', 'SH'], ['t', 'T'],
  ['θ', 'TH'], ['v', 'V'], ['w', 'W'], ['j', 'Y'], ['z', 'Z'], ['ʒ', 'ZH'],
];

/** Space-separated ARPABET → IPA string. */
export const ipa = (p: string): string => p.split(' ').map(x => (isPhone(x) ? IPA[x][0] : x)).join('');

export type ParseResult = { ok: true; seq: string[] } | { ok: false; error: string };

/** Parse ARPABET (TH R UW | DH AX) or IPA (θru ðə) into a phoneme sequence with word breaks. */
export function parseCode(input: string): ParseResult {
  const s = input.trim();
  const toks = s
    .toUpperCase()
    .replace(/[|/#]/g, ` ${BREAK} `)
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(t => t.replace(/[0-2]$/, ''));
  if (toks.every(t => isPhone(t) || t === BREAK)) return { ok: true, seq: toks };
  const out: string[] = [];
  let x = s.toLowerCase().replace(/[ˈˌ./[\]]/g, '').trim().replace(/\s+/g, ' ');
  while (x.length) {
    if (x[0] === ' ') {
      out.push(BREAK);
      x = x.slice(1);
      continue;
    }
    const m = IPA_PARSE.find(([k]) => x.startsWith(k));
    if (!m) {
      if (x[0] === 'ː') {
        x = x.slice(1);
        continue;
      }
      return { ok: false, error: `Couldn't read “${x[0]}”.` };
    }
    out.push(m[1]);
    x = x.slice(m[0].length);
  }
  return { ok: true, seq: out };
}

/** Split a sequence on word breaks into per-word phoneme lists, dropping empty words. */
export const splitWords = (seq: string[]): string[][] =>
  seq
    .join(' ')
    .split(BREAK)
    .map(w => w.trim().split(' ').filter(Boolean))
    .filter(w => w.length);
