import { useState } from 'react';
import { Link } from '../components/Link';
import { CROSSWORDS, loadSolved } from './crosswords';

export default function Levels() {
  const [solved] = useState(loadSolved);

  return (
    <>
      <header className="band">
        <div className="wrap">
          <nav className="top">
            <Link to={{ page: 'explore' }}>Spelling explorer →</Link>
          </nav>
          <h1>Fontics</h1>
          <p>
            Themed crosswords where every clue is its answer, respelled. Each word is spelled the way English
            could plausibly spell its sounds, but doesn’t. Say the clue aloud, hear the word, and fill it in as it’s
            normally spelled.
          </p>
          <p className="prog">
            {solved.size} of {CROSSWORDS.length} solved
          </p>
        </div>
      </header>
      <main className="band">
        <div className="wrap">
          <ol className="levels">
            {CROSSWORDS.map((p, i) => {
              const n = i + 1, done = solved.has(n);
              return (
                <li key={p.id}>
                  <Link
                    to={{ page: 'play', level: n }}
                    className={done ? 'lv done' : 'lv'}
                    aria-label={`Puzzle ${n}, ${p.title}${done ? ', solved' : ''}`}
                  >
                    <b>{n}</b>
                    <span>{p.title}</span>
                    {done && <span className="ck">✓ solved</span>}
                  </Link>
                </li>
              );
            })}
          </ol>
        </div>
      </main>
    </>
  );
}
