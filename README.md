# Fontics

Fontics is a crossword game where every clue is its answer, respelled. Each clue is the answer spelled the way English *could* spell its sounds but doesn't: *juliow* for yellow, *bullache* for black. Say the clue aloud, hear the word, and fill it in with its normal spelling.

- 50 themed puzzles, from Colors to Kings and castles. Every answer in a puzzle comes from its theme. Solved puzzles are remembered in the browser.
- Click a square or a clue to pick a word, then type. Click the same square again to switch between across and down. Arrow keys move and Backspace goes back.
- **Check** marks every word right or wrong. Checks are unlimited, and words checked right are locked.
- Every clue has a written hint ("Color of a lemon"). None show at first; **Show hint** reveals the hint for the current clue.
- Once you solve a puzzle, the page breaks each respelling into its letter–sound pieces and gives a real word that uses each one, e.g. *ough* /uː/ as in *through*.

The respellings come from a statistical model of how English spells sounds, trained on the CMU Pronouncing Dictionary. The repo also includes a tool for exploring that model, the **spelling explorer** at `/explore`. It lists the ways English could spell a word or sentence, from most to least likely.

## Running the game

Requires Node 26 (see `.nvmrc`) and pnpm.

```
pnpm install
pnpm dev          # dev server
pnpm build        # typecheck, then build everything into one file, dist/index.html
pnpm preview      # serve dist/
pnpm lint         # ESLint
pnpm typecheck    # tsc only
pnpm crosswords   # rebuild the puzzles in src/data/crosswords/ (see below)
```

Pages: `/` (the puzzle list), `/play?level=N` (one puzzle) and `/explore` (the spelling explorer).

The build is one self-contained file, `dist/index.html` (about 4.7 MB, 1.4 MB gzipped). It holds the JS, the CSS and both data files, so it works served from anywhere or opened straight from disk. Opened from disk, the pages are at `#/`, `#/play?level=N` and `#/explore`. Only the Google Fonts stylesheet is still loaded from the web; without it the page falls back to Georgia and the system font. The puzzles themselves don't need the spelling model. It loads only for the explorer and for the breakdown after a win.

### GitHub Pages

`.github/workflows/pages.yml` builds the site and deploys `dist/` to GitHub Pages on every push to `main`. You can also run it by hand from the Actions tab. It copies `index.html` to `404.html` too, so a reload on `/explore` or `/play?level=N` still loads the app. One-time setup: in the repo's Settings → Pages, set Source to "GitHub Actions". The site is then at `https://<user>.github.io/Fontics/`.

## How the puzzles are made

`src/data/crosswords/` holds the 50 puzzles, one JSON file each (`01-colors.json` … `50-kings-and-castles.json`). Each file has `id`, `title`, `width`, `height`, `grid` (one string per row, `.` for an empty square) and `entries`. Each entry has a `number`, a `direction` (`across` or `down`), the `row` and `col` of its first letter (0-based), the `answer`, the `clue` and the `hint`.

`pnpm crosswords` rebuilds them in two steps:
1. `make_crosswords.py` lays out the grids from the word lists and hints inside it. It stops if a word is missing from `dict.tsv`. For each list it tries 400 seeded layouts and keeps the one that fits the most words, then has the most crossings, then the smallest area, so reruns give the same grids.
2. `scripts/respell-crosswords.ts` fills in each `clue` with `respellWord` from `src/game/respell.ts`. It is bundled with `vite build --ssr`, then run with Node.

To respell a word, `respellWord`:
1. looks up the word's first pronunciation in `dict.tsv`;
2. generates candidate spellings with the spelling model. Only letter–sound pairs seen at least 7 times in training are allowed, which keeps out oddities from loanwords and names;
3. ranks them and takes the "middle five", a band of spellings that are neither the obvious real spelling nor the least likely nonsense. The clue is the middle one of the five, so it is the same every time.

The after-win breakdown calls `respellWord` again in the browser. Rerun step 2 after retraining the model, so the clues and the breakdown stay in step. A clue that no longer matches the model gets no breakdown.

## Code layout

Game:
- `src/Root.tsx`, `src/router.ts`, `src/components/Link.tsx`: page routing. Uses the URL path, or the `#` fragment when opened from disk
- `src/game/Levels.tsx`: the puzzle list
- `src/game/Crossword.tsx`: one puzzle: the grid, clue lists, Check, hints, and the breakdown shown after a win
- `src/game/crosswords.ts`: loads the puzzle files and keeps track of solved puzzles (localStorage)
- `src/game/respell.ts`: a word's respelling and its letter–sound breakdown

Shared spelling model:
- `src/engine.ts`: the spelling engine (beam search over the trigram model)
- `src/data.ts`, `src/useData.ts`: load `model.json` and `dict.tsv` (fetched in dev, embedded in the build) and apply the real-word boost
- `src/ranking.ts`: sentence k-best, least likely, and the middle five
- `src/phonemes.ts`: ARPABET/IPA tables and parsing

Explorer tool:
- `src/App.tsx`, `src/components/`: the `/explore` page

`model.json` and `dict.tsv` live in `public/` and are produced by the training scripts below.

## Training the spelling model

The Python scripts build the two data files in `public/`:
`model.json` (the spelling model) and `dict.tsv` (the pronunciation dictionary used for lookups). You only need to run them to change the model; the built files are checked in.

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
- It also records how often each token occurs at the start, middle and end of a word, plus a few example words for each position. The explorer's "positional rules only" switch and tables, and the game's after-win breakdown, use these counts.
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
- the middle five (every combination when there are at most 200,000, otherwise 20,000 seeded random samples)
