import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { Link } from '../components/Link';
import { getData, getSpeller } from '../useData';
import { CROSSWORDS, markSolved, type Crossword as Puzzle, type Entry } from './crosswords';
import { respellWord, type Part } from './respell';

type Dir = Entry['direction'];
interface Sel {
  r: number;
  c: number;
  dir: Dir;
}

const key = (r: number, c: number) => `${r},${c}`;
const cellsOf = (e: Entry): [number, number][] =>
  [...e.answer].map((_, i) => (e.direction === 'across' ? [e.row, e.col + i] : [e.row + i, e.col]));

export default function Crossword({ level }: { level: number }) {
  const p = CROSSWORDS[level - 1];
  return (
    <>
      <header className="band slim">
        <div className="wrap">
          <nav className="top">
            <Link to={{ page: 'levels' }}>← All puzzles</Link>
            <Link to={{ page: 'explore' }}>Spelling explorer →</Link>
          </nav>
          <h1>{p.title}</h1>
          <p className="cat">Puzzle {level}</p>
        </div>
      </header>
      <main className="band">
        <div className="wrap">
          <Board level={level} p={p} />
        </div>
      </main>
    </>
  );
}

function Board({ level, p }: { level: number; p: Puzzle }) {
  const { entries } = p;
  /** For each letter square, the across and down entries through it (indices into entries). */
  const at = useMemo(() => {
    const m = new Map<string, Partial<Record<Dir, number>>>();
    entries.forEach((e, i) =>
      cellsOf(e).forEach(([r, c]) => {
        const k = key(r, c);
        m.set(k, { ...m.get(k), [e.direction]: i });
      }),
    );
    return m;
  }, [entries]);
  /** Clue numbers by square. */
  const nums = useMemo(() => new Map(entries.map(e => [key(e.row, e.col), e.number])), [entries]);

  const [letters, setLetters] = useState<Record<string, string>>({});
  const first = entries.find(e => e.direction === 'across') ?? entries[0];
  const [sel, setSel] = useState<Sel>({ r: first.row, c: first.col, dir: first.direction });
  /** Per entry: true right, false wrong, null not checked (or edited since). */
  const [mark, setMark] = useState<(boolean | null)[]>(() => entries.map(() => null));
  const [hints, setHints] = useState<boolean[]>(() => entries.map(() => false));
  const [tries, setTries] = useState(0);
  const gridEl = useRef<HTMLDivElement>(null);
  const wasHere = useRef(false);

  const solved = mark.every(m => m === true);
  const right = mark.filter(m => m === true).length;
  const here = at.get(key(sel.r, sel.c)) ?? {};
  const active = here[sel.dir] ?? here[sel.dir === 'across' ? 'down' : 'across'] ?? 0;
  const activeCells = new Set(cellsOf(entries[active]).map(([r, c]) => key(r, c)));
  const locked = (k: string) => Object.values(at.get(k) ?? {}).some(i => mark[i] === true);

  const focus = (r: number, c: number) =>
    gridEl.current?.querySelector<HTMLInputElement>(`input[data-k="${key(r, c)}"]`)?.focus();

  /** Select a square, keeping the current direction if a word runs that way through it. */
  const select = (r: number, c: number, dir: Dir = sel.dir) => {
    const h = at.get(key(r, c));
    if (!h) return;
    setSel({ r, c, dir: h[dir] !== undefined ? dir : dir === 'across' ? 'down' : 'across' });
  };
  const go = (r: number, c: number, dir?: Dir) => {
    if (!at.has(key(r, c))) return;
    select(r, c, dir);
    focus(r, c);
  };

  /** The square before (-1) or after (+1) this one in the active word, if any. */
  const step = (d: 1 | -1): [number, number] | null => {
    const cells = cellsOf(entries[active]);
    const i = cells.findIndex(([r, c]) => r === sel.r && c === sel.c);
    return cells[i + d] ?? null;
  };

  const put = (r: number, c: number, v: string) => {
    setLetters(l => ({ ...l, [key(r, c)]: v }));
    // editing a word clears its right/wrong mark
    const through = Object.values(at.get(key(r, c)) ?? {});
    setMark(m => (through.some(i => m[i] !== null) ? m.map((x, i) => (through.includes(i) ? null : x)) : m));
  };

  const type = (r: number, c: number, ch: string) => {
    if (!locked(key(r, c))) put(r, c, ch);
    const n = step(1);
    if (n) go(n[0], n[1], sel.dir);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>, r: number, c: number) => {
    const k = key(r, c);
    // a checked-right square is read-only and fires no change: typing over it just moves on
    if (/^[a-z]$/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey && locked(k)) {
      e.preventDefault();
      type(r, c, e.key.toLowerCase());
      return;
    }
    if (e.key === 'Backspace') {
      e.preventDefault();
      if (letters[k] && !locked(k)) put(r, c, '');
      else {
        const b = step(-1);
        if (b) {
          if (!locked(key(b[0], b[1]))) put(b[0], b[1], '');
          go(b[0], b[1], sel.dir);
        }
      }
      return;
    }
    const arrows: Record<string, [number, number, Dir]> = {
      ArrowLeft: [0, -1, 'across'],
      ArrowRight: [0, 1, 'across'],
      ArrowUp: [-1, 0, 'down'],
      ArrowDown: [1, 0, 'down'],
    };
    const a = arrows[e.key];
    if (a) {
      e.preventDefault();
      // first turn to face the arrow's way, then move
      if (sel.dir !== a[2] && at.get(k)?.[a[2]] !== undefined) setSel({ r, c, dir: a[2] });
      else go(r + a[0], c + a[1], a[2]);
    }
  };

  const pick = (i: number) => {
    const cells = cellsOf(entries[i]);
    const [r, c] = cells.find(([r, c]) => !letters[key(r, c)]) ?? cells[0];
    setSel({ r, c, dir: entries[i].direction });
    focus(r, c);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (solved) return;
    const next = entries.map(en => cellsOf(en).every(([r, c], j) => letters[key(r, c)] === en.answer[j]));
    setMark(next);
    setTries(t => t + 1);
    if (next.every(Boolean)) markSolved(level);
  };

  /** Remember whether a tap began on the already selected square, before focus moves the selection. */
  const press = (r: number, c: number) => {
    wasHere.current = sel.r === r && sel.c === c;
  };

  /** A second tap on the same square turns to the other direction. */
  const tap = (r: number, c: number) => {
    const h = at.get(key(r, c));
    if (wasHere.current && h?.across !== undefined && h.down !== undefined)
      setSel(s => ({ ...s, dir: s.dir === 'across' ? 'down' : 'across' }));
  };

  /** Square handlers, shared by every square: each reads its square from data-k. */
  const where = (e: { currentTarget: HTMLInputElement }): [number, number] =>
    e.currentTarget.dataset.k!.split(',').map(Number) as [number, number];
  const sq = {
    press: (e: PointerEvent<HTMLInputElement>) => press(...where(e)),
    tap: (e: MouseEvent<HTMLInputElement>) => tap(...where(e)),
    focus: (e: FocusEvent<HTMLInputElement>) => {
      const [r, c] = where(e);
      if (sel.r !== r || sel.c !== c) select(r, c);
    },
    change: (e: ChangeEvent<HTMLInputElement>) => {
      const v = e.target.value.replace(/[^a-z]/gi, '').slice(-1).toLowerCase();
      if (v) type(...where(e), v);
    },
    key: (e: KeyboardEvent<HTMLInputElement>) => onKey(e, ...where(e)),
  };

  const showHint = (i: number) => setHints(h => h.map((x, j) => x || j === i));

  const clueList = (dir: Dir) => (
    <section className="cl">
      <h2>{dir === 'across' ? 'Across' : 'Down'}</h2>
      <ol>
        {entries.map((en, i) =>
          en.direction !== dir ? null : (
            <li key={i} className={i === active ? 'on' : ''}>
              <button type="button" onClick={() => pick(i)}>
                <b className="n">{en.number}</b>
                <span className="sh">{en.clue}</span>
                <span className="len">({en.answer.length})</span>
                {mark[i] === true && <span className="vd ok">✓</span>}
                {mark[i] === false && <span className="vd no">✗</span>}
              </button>
              {hints[i] && <p className="hint">{en.hint}</p>}
            </li>
          ),
        )}
      </ol>
    </section>
  );

  const cur = entries[active];
  return (
    <form onSubmit={submit} noValidate>
      <div className="xwp">
        <div>
          <div className="now" aria-live="polite">
            <p>
              <span className="mute">
                {cur.number} {cur.direction}
              </span>{' '}
              <span className="sh">{cur.clue}</span> <span className="mute">({cur.answer.length})</span>
            </p>
            {hints[active] ? (
              <p className="hint">{cur.hint}</p>
            ) : (
              !solved && (
                <button type="button" className="btn sm" onClick={() => showHint(active)}>
                  Show hint
                </button>
              )
            )}
          </div>
          <div ref={gridEl} className="xw" style={{ ['--w' as string]: p.width }} role="grid" aria-label={`${p.title} crossword`}>
            {p.grid.flatMap((row, r) =>
              [...row].map((ch, c) => {
                const k = key(r, c);
                if (ch === '.') return <div key={k} className="blk" aria-hidden="true" />;
                const through = Object.values(at.get(k) ?? {});
                const ok = through.some(i => mark[i] === true);
                const no = !ok && through.some(i => mark[i] === false);
                const cls = ['sq', activeCells.has(k) && 'on', sel.r === r && sel.c === c && 'cur', ok && 'ok', no && 'no']
                  .filter(Boolean)
                  .join(' ');
                const n = nums.get(k);
                return (
                  <div key={k} className={cls}>
                    {n && <span className="num">{n}</span>}
                    <input
                      data-k={k}
                      value={letters[k] ?? ''}
                      readOnly={ok}
                      onPointerDown={sq.press}
                      onClick={sq.tap}
                      onFocus={sq.focus}
                      onChange={sq.change}
                      onKeyDown={sq.key}
                      autoComplete="off"
                      autoCapitalize="off"
                      autoCorrect="off"
                      spellCheck={false}
                      aria-label={`Row ${r + 1}, column ${c + 1}${n ? `, ${n}` : ''}`}
                      aria-invalid={no}
                    />
                  </div>
                );
              }),
            )}
          </div>

          {solved ? (
            <div className="win" role="status">
              <p className="said">Solved!</p>
              <p className="mute">
                In {tries} {tries === 1 ? 'check' : 'checks'}
                {hints.some(Boolean) ? `, with ${hints.filter(Boolean).length} of ${entries.length} hints` : ', with no hints'}.
              </p>
              <div className="row">
                {level < CROSSWORDS.length && (
                  <Link className="btn pri" to={{ page: 'play', level: level + 1 }}>
                    Next puzzle →
                  </Link>
                )}
                <Link className="btn" to={{ page: 'levels' }}>
                  All puzzles
                </Link>
              </div>
            </div>
          ) : (
            <div className="row">
              <button className="btn pri" type="submit">
                Check
              </button>
              {tries > 0 && (
                <span className="score" role="status">
                  {right} of {entries.length} words right
                </span>
              )}
            </div>
          )}
        </div>
        <div className="clues">
          {clueList('across')}
          {clueList('down')}
        </div>
      </div>
      {solved && <Breakdown entries={entries} />}
    </form>
  );
}

/** After a win: each respelling split into its letter groups, the sound of each, and a real word spelled alike. */
function Breakdown({ entries }: { entries: Entry[] }) {
  const [parts, setParts] = useState<(Part[] | null)[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    getData()
      .then(data => {
        const sp = getSpeller(data);
        // the clues were made by the same code; if the model has changed since, skip what no longer matches
        const out = entries.map(e => {
          const r = respellWord(data, sp, e.answer);
          return r.shown === e.clue ? r.parts : null;
        });
        if (live) setParts(out);
      })
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, [entries]);

  let body: ReactNode;
  if (error) body = <p className="mute">Couldn’t load the spelling model: {error}</p>;
  else if (!parts) body = <p className="mute">Loading the spelling model…</p>;
  else
    body = (
      <ol>
        {entries.map((e, i) => (
          <li key={i}>
            <p className="bdw">
              <span className="sh">{e.clue}</span> <span className="mute">→</span> <b>{e.answer}</b>
            </p>
            {parts[i]?.length ? (
              <ul className="parts">
                {parts[i].map((x, k) => (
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
              <p className="mute">No breakdown for this word.</p>
            )}
          </li>
        ))}
      </ol>
    );

  return (
    <section className="bd" aria-label="How it sounds out">
      <h2>How it sounds out</h2>
      <p className="mute">Each group of letters, the sound it makes, and a common word that spells that sound the same way.</p>
      {body}
    </section>
  );
}
