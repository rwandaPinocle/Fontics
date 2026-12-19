# English spelling generator

A React + TypeScript app (built with Vite) that lists the ways English could spell a sequence of sounds.

## App

Requires Node 26 (see `.nvmrc`) and pnpm.

```
pnpm install
pnpm dev         # dev server
pnpm build       # typecheck, then build everything into one file, dist/index.html
pnpm preview     # serve dist/
pnpm lint        # ESLint
pnpm typecheck   # tsc only
```

- `src/engine.ts`: the spelling engine (beam search over the trigram model)
- `src/data.ts`: loads `model.json` and `dict.tsv`, applies the real-word boost
- `src/ranking.ts`: sentence k-best, least likely, and the middle-five estimate
- `src/phonemes.ts`: ARPABET/IPA tables and parsing
- `src/components/`: the UI
- `src/Root.tsx`, `src/router.ts`: pages at `/` (quote puzzle levels), `/play?level=N` (one level) and `/explore` (the spelling generator)
- `src/game/`: the quote puzzles. `levels.ts` picks 100 quotes from `src/data/pop-quotes.json`; `puzzle.ts` respells each quote with the median of the "middle five" sentence spellings

`model.json` and `dict.tsv` live in `public/`. The dev server serves them and the page fetches them. The build embeds both, together with the JS and CSS, in `dist/index.html` (about 4.7 MB, 1.4 MB gzipped), which works served from anywhere or opened straight from disk. Opened from disk, the pages are at `#/`, `#/explore` and `#/play?level=N`. Only the Google Fonts stylesheet is still loaded from the web, and without it the page falls back to Georgia and the system font.

### GitHub Pages

`.github/workflows/pages.yml` builds the site and deploys `dist/` to GitHub Pages on every push to `main`. You can also run it by hand from the Actions tab. It copies `index.html` to `404.html` too, so a reload on `/explore` or `/play?level=N` still loads the app. One-time setup: in the repo's Settings → Pages, set Source to "GitHub Actions". The site is then at `https://<user>.github.io/Fontics/`.

## Training scripts

The Python scripts build the two data files in `public/`:
`model.json` (the spelling model) and `dict.tsv` (the pronunciation dictionary used for lookups).

### Setup

```
pip install cmudict wordfreq
```

- `cmudict` contains the CMU Pronouncing Dictionary (American English, BSD licence).
- `wordfreq` supplies word frequencies (Zipf scale). These are used to filter training words and to rank real words.

### Run

```
python3 align.py 2.3     # about 1 minute; writes aligned.tsv
python3 train.py         # a few seconds; writes public/model.json and public/dict.tsv
```

The argument to `align.py` is the minimum Zipf frequency for a training word. At 2.3 you get about 56,700 entries, which leaves out most rare names. Lower it to train on more of CMUdict, or raise it to keep only common words.

### What each file does

**align.py** aligns each word's letters to its phonemes using many-to-many EM (forward–backward over a 2-D lattice, 8 iterations, then Viterbi decoding).
- A grapheme chunk is 1–4 letters and maps to one phoneme.
- A few graphemes may map to two phonemes, but only to the pairs listed for them in `TWO`, e.g. *x* → K S or G Z, *u* → Y UW, *le* → AX L. *m* and *l* may carry a schwa that has no letter of its own (*prism*, *bumbling*).
- Abbreviations pronounced letter by letter (*ceo*, *ok*) are skipped.
- The first iteration uses a prior that favours short chunks. A pair pruned by EM stays pruned, in EM and in Viterbi alike.
- After EM, words whose alignment uses a rare one-letter pair other than vowel letter → vowel sound (*a* → N, *n* → T) are dropped and EM is refitted, up to three rounds. These are words whose letters slid off their sounds, usually because a sound has no letter. About 330 words go this way, plus the 240 abbreviations.
- Stress digits are removed, but unstressed AH0 is kept as schwa (`AX`).
- Output: `aligned.tsv`, one row per word: `word  zipf  g:p g:p …`, for example `through 5.07 th:TH r:R ough:UW`.

**train.py** trains a joint trigram model over `grapheme:phoneme` tokens.
- Smoothing is interpolated absolute discounting (D = 0.75), backing off through bigrams to an add-0.5 unigram.
- Trigrams seen only once are pruned.
- It also records how often each token occurs at the start, middle and end of a word, plus a few example words for each position. The page's "positional rules only" switch and its explorer tables use these counts.
- `model.json` stores log-probabilities and backoff weights in compact arrays, indexed by token id.
- It then exports every CMUdict entry that is letters only or a contraction like *don't*, with its Zipf frequency and pronunciations, to `dict.tsv`.

**src/engine.ts** is the generator used by the page. It does a beam search over the phoneme sequence and adds up the probabilities of alignments that give the same spelling. You can also use it in Node (which runs `.ts` directly):

```ts
import { readFileSync } from 'node:fs';
import { buildEngine } from './src/engine.ts';
const E = buildEngine(JSON.parse(readFileSync('public/model.json', 'utf8')));
E.generate(['TH','R','UW'], { strict: true, minCount: 3, topN: 10 });
// options: order (1–3), temp (≥1 flattens the distribution), beam (default 3000)
```

### Not in these scripts

These parts are done in the app itself (`src/data.ts`, `src/ranking.ts`):
- combining words into sentences (k-best search over per-word lists)
- the "favour real words" boost (+1.2 nats per Zipf point for a spelling that is a dictionary word with that pronunciation)
- the middle-five estimate (20,000 seeded uniform samples)
