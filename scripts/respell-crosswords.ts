/**
 * Set each crossword entry's clue to the model's respelling of its answer: respellWord, the median of the
 * middle five with grapheme minimum PUZZLE_MIN_COUNT. The game recomputes the same respelling for its
 * after-win breakdown. Run after make_crosswords.py, which writes the entries with their written hints.
 *
 *   pnpm crosswords
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createSpeller, parseData } from '../src/data';
import { respellWord } from '../src/game/respell';

interface Entry {
  number: number;
  direction: 'across' | 'down';
  row: number;
  col: number;
  answer: string;
  clue?: string;
  hint: string;
}

const DIR = 'src/data/crosswords';
const data = parseData(readFileSync('public/model.json', 'utf8'), readFileSync('public/dict.tsv', 'utf8'));
const speller = createSpeller(data);

const same: string[] = [];
for (const name of readdirSync(DIR).filter(f => f.endsWith('.json')).sort()) {
  const file = join(DIR, name);
  const puzzle = JSON.parse(readFileSync(file, 'utf8')) as { entries: Entry[] };
  puzzle.entries = puzzle.entries.map(({ number, direction, row, col, answer, hint }) => {
    const clue = respellWord(data, speller, answer).shown;
    if (clue === answer) same.push(`${name}: ${answer}`);
    return { number, direction, row, col, answer, clue, hint };
  });
  writeFileSync(file, JSON.stringify(puzzle, null, 2) + '\n');
  console.log(name.padEnd(32), puzzle.entries.map(e => `${e.answer}→${e.clue}`).join('  '));
}
if (same.length) console.log(`\nrespelled the same as the answer (${same.length}):\n  ${same.join('\n  ')}`);
