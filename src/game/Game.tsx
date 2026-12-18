import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from '../components/Link';
import { getSpeller, useData } from '../useData';
import { LEVELS, markSolved } from './levels';
import { buildPuzzle, normalize, type Piece, type Puzzle } from './puzzle';

type Word = Extract<Piece, { kind: 'word' }>;

export default function Game({ level }: { level: number }) {
  const q = LEVELS[level - 1];
  const { data, error } = useData();
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);

  // generating takes up to a second or two, so let the loading message paint first
  useEffect(() => {
    if (!data) return;
    const t = setTimeout(() => setPuzzle(buildPuzzle(data, getSpeller(data), q.quote)), 30);
    return () => clearTimeout(t);
  }, [data, q.quote]);

  if (!puzzle)
    return (
      <Shell level={level}>
        <p className="mute">{error ? `Couldn’t load the model data: ${error}` : data ? 'Respelling the quote…' : 'Loading the spelling model…'}</p>
      </Shell>
    );

  return (
    <Shell level={level}>
      <Board level={level} pieces={puzzle.pieces} words={puzzle.words} />
    </Shell>
  );
}

function Shell({ level, children }: { level: number; children: ReactNode }) {
  const q = LEVELS[level - 1];
  return (
    <>
      <header className="band slim">
        <div className="wrap">
          <nav className="top">
            <Link to={{ page: 'levels' }}>← All levels</Link>
            <Link to={{ page: 'explore' }}>Spelling generator →</Link>
          </nav>
          <h1>Level {level}</h1>
          <p className="cat">{q.category}</p>
        </div>
      </header>
      <main className="band">
        <div className="wrap game">{children}</div>
      </main>
    </>
  );
}

function Board({ level, pieces, words }: { level: number; pieces: Piece[]; words: number[] }) {
  const q = LEVELS[level - 1];
  const [guess, setGuess] = useState<string[]>(() => words.map(() => ''));
  /** Per word: true right, false wrong, null not yet checked (or edited since). */
  const [mark, setMark] = useState<(boolean | null)[]>(() => words.map(() => null));
  const [hints, setHints] = useState(0);
  const [tries, setTries] = useState(0);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);

  const answer = (w: number) => (pieces[words[w]] as Word).answer;
  const solved = mark.every(m => m === true);
  const right = mark.filter(m => m === true).length;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (solved) return;
    const next = words.map((_, w) => normalize(guess[w]) !== '' && normalize(guess[w]) === normalize(answer(w)));
    setMark(next);
    setTries(t => t + 1);
    if (next.every(Boolean)) markSolved(level);
    else inputs.current[next.indexOf(false)]?.focus();
  };

  const edit = (w: number, v: string) => {
    setGuess(g => g.map((x, i) => (i === w ? v : x)));
    setMark(m => (m[w] === null ? m : m.map((x, i) => (i === w ? null : x))));
  };

  let w = -1;
  return (
    <form onSubmit={submit} noValidate>
      <p className="lbl">What does it say?</p>
      <div className="quote" lang="en">
        {pieces.map((p, i) => {
          if (p.kind === 'gap') return p.text.trim() ? <span key={i} className="pn">{p.text.trim()}</span> : null;
          const k = ++w, m = mark[k];
          const st = m === true ? 'ok' : m === false ? 'no' : '';
          return (
            <label key={i} className={`qw ${st}`}>
              <span className="sh">{p.shown}</span>
              <input
                ref={el => {
                  inputs.current[k] = el;
                }}
                value={guess[k]}
                readOnly={m === true}
                onChange={e => edit(k, e.target.value)}
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                size={Math.max(3, p.shown.length + 1)}
                aria-label={`Word ${k + 1} of ${words.length}, respelled “${p.shown}”`}
                aria-invalid={m === false}
              />
              <span className="vd" aria-live="polite">
                {m === true ? '✓ right' : m === false ? '✗ wrong' : ''}
              </span>
            </label>
          );
        })}
      </div>

      {solved ? (
        <div className="win" role="status">
          <p className="said">“{q.quote}”</p>
          <p>
            — {q.author}, <i>{q.source}</i>
          </p>
          <p className="mute">
            Solved in {tries} {tries === 1 ? 'try' : 'tries'}.
          </p>
          <div className="row">
            {level < LEVELS.length && (
              <Link className="btn pri" to={{ page: 'play', level: level + 1 }}>
                Next level →
              </Link>
            )}
            <Link className="btn" to={{ page: 'levels' }}>
              All levels
            </Link>
          </div>
        </div>
      ) : (
        <div className="row">
          <button className="btn pri" type="submit">
            Submit
          </button>
          {tries > 0 && (
            <span className="score" role="status">
              {right} of {words.length} words right
            </span>
          )}
        </div>
      )}

      {solved && <Breakdown pieces={pieces} words={words} />}

      {/* hints stay hidden until asked for; after a win, only the ones already shown remain */}
      {(hints > 0 || !solved) && (
        <section className="hints" aria-label="Hints">
          <h2>Hints</h2>
          {hints > 0 && (
            <ol>
              {q.hints.slice(0, hints).map((h, i) => (
                <li key={i}>{h}</li>
              ))}
            </ol>
          )}
          {hints < q.hints.length && !solved && (
            <button type="button" className="btn" onClick={() => setHints(h => h + 1)}>
              {hints === 0 ? 'Show a hint' : 'Show another hint'} ({q.hints.length - hints} left)
            </button>
          )}
        </section>
      )}
    </form>
  );
}

/** After a win: each respelled word split into its letter groups, the sound of each, and a real word spelled alike. */
function Breakdown({ pieces, words }: { pieces: Piece[]; words: number[] }) {
  return (
    <section className="bd" aria-label="How it sounds out">
      <h2>How it sounds out</h2>
      <p className="mute">Each group of letters, the sound it makes, and a common word that spells that sound the same way.</p>
      <ol>
        {words.map(i => {
          const p = pieces[i] as Word;
          return (
            <li key={i}>
              <p className="bdw">
                <span className="sh">{p.shown}</span> <span className="mute">→</span> <b>{p.answer}</b>
              </p>
              {p.parts.length > 0 ? (
                <ul className="parts">
                  {p.parts.map((x, k) => (
                    <li key={k}>
                      <b className="g">{x.g}</b>
                      <span className="ip">/{x.ipa}/</span>
                      {x.ex && (
                        <span className="eg">
                          as in {x.ex[0]}
                          {x.ex[1] && <mark>{x.ex[1]}</mark>}
                          {x.ex[2]}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mute">Shown as normally spelled.</p>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
