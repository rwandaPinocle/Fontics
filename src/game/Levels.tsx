import { useEffect, useState } from 'react';
import { Link } from '../components/Link';
import { getData } from '../useData';
import { LEVELS, loadSolved } from './levels';

export default function Levels() {
  const [solved] = useState(loadSolved);

  // start fetching the model now, so the first level opens quickly
  useEffect(() => {
    getData().catch(() => {});
  }, []);

  return (
    <>
      <header className="band">
        <div className="wrap">
          <nav className="top">
            <Link to={{ page: 'explore' }}>Spelling generator →</Link>
          </nav>
          <h1>Sound it out</h1>
          <p>
            Each level is a famous line from film, TV, music, ads or games, respelled by the model in a
            plausible-but-odd way. Read it aloud, work out what it says, and type each word as it's normally spelled.
          </p>
          <p className="prog">
            {solved.size} of {LEVELS.length} solved
          </p>
        </div>
      </header>
      <main className="band">
        <div className="wrap">
          <ol className="levels">
            {LEVELS.map((q, i) => {
              const n = i + 1, done = solved.has(n);
              return (
                <li key={q.id}>
                  <Link
                    to={{ page: 'play', level: n }}
                    className={done ? 'lv done' : 'lv'}
                    aria-label={`Level ${n}, ${q.category}${done ? ', solved' : ''}`}
                  >
                    <b>{n}</b>
                    <span>{done ? '✓ solved' : q.category}</span>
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
