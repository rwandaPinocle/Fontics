import { useEffect, useMemo, useState } from 'react';
import { createSpeller, type Data, type Settings } from './data';
import { getData } from './useData';
import { Link } from './components/Link';
import { BREAK, parseCode } from './phonemes';
import { loadSaved, save } from './storage';
import { useDebounced } from './useDebounced';
import SoundPicker, { type Chosen } from './components/SoundPicker';
import Options from './components/Options';
import Results from './components/Results';
import Explorer from './components/Explorer';
import Footer from './components/Footer';

const initial = loadSaved();

export default function App() {
  const [data, setData] = useState<Data | null>(null);
  const [status, setStatus] = useState('Loading model…');
  const [seq, setSeq] = useState<string[]>(initial.seq);
  const [st, setSt] = useState<Settings>(initial.st);
  const [shown, setShown] = useState(15);
  const [chosen, setChosen] = useState<Chosen[] | null>(null);
  const [msg, setMsg] = useState('');
  const [exph, setExph] = useState('F');

  useEffect(() => {
    let live = true;
    const got: Record<string, number> = {};
    getData((label, n) => {
      got[label] = n;
      if (live)
        setStatus('Loading… ' + Object.entries(got).map(([k, v]) => `${k} ${(v / 1048576).toFixed(1)} MB`).join(' · '));
    })
      .then(d => {
        if (!live) return;
        setData(d);
        setStatus(
          `Ready: ${d.engine.tokens.length - 2} grapheme–sound pairs learned, ${d.dict.size.toLocaleString()} dictionary words for lookup.`,
        );
      })
      .catch((e: unknown) => {
        if (live) setStatus('Couldn’t load the model data: ' + (e instanceof Error ? e.message : String(e)));
      });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => save({ seq, st }), [seq, st]);

  const speller = useMemo(() => (data ? createSpeller(data) : null), [data]);
  const resultSeq = useDebounced(seq, 60);
  const resultSt = useDebounced(st, 60);

  /** Change the sequence by hand, dropping any loaded words' pronunciation choices. */
  const setManual = (next: string[]) => {
    setSeq(next);
    setChosen(null);
  };

  const applyChosen = (c: Chosen[]) => {
    setChosen(c);
    setSeq(c.map(x => x.prons[x.k]).join(` ${BREAK} `).split(' '));
  };

  const loadWords = (text: string) => {
    const words = (text.toLowerCase().match(/[a-z']+/g) || []).map(w => w.replace(/^'+|'+$/g, '')).filter(Boolean);
    if (!words.length) return;
    const dict = data?.dict;
    const miss = words.filter(w => !dict?.has(w));
    const ok = words.filter(w => dict?.has(w));
    setMsg(miss.length ? `Not in the dictionary, skipped: ${miss.join(', ')}` : '');
    if (!ok.length || !dict) {
      setChosen(null);
      return;
    }
    applyChosen(ok.map(w => ({ w, prons: dict.get(w)!.prons, k: 0 })));
  };

  const applyCode = (text: string) => {
    if (!text.trim()) return;
    const r = parseCode(text);
    if (!r.ok) {
      setMsg(r.error);
      return;
    }
    setMsg('');
    setManual(r.seq);
  };

  return (
    <>
      <header className="band">
        <div className="wrap">
          <nav className="top">
            <Link to={{ page: 'levels' }}>← Quote puzzles</Link>
          </nav>
          <h1>English spelling generator</h1>
          <p>
            Give it the sounds of a word or a whole sentence and it lists the ways English could spell them, ranked by
            a model of how sounds are spelled in context. It learned from about 56,000 common words in the CMU
            Pronouncing Dictionary.
          </p>
          <div id="load">{status}</div>
        </div>
      </header>

      <main className="band">
        <div className="wrap" id="tool">
          <SoundPicker
            seq={seq}
            chosen={chosen}
            msg={msg}
            onKey={p => {
              setManual([...seq, p]);
              if (p !== BREAK) setExph(p);
            }}
            onRemoveAt={i => setManual(seq.filter((_, j) => j !== i))}
            onBack={() => setManual(seq.slice(0, -1))}
            onClear={() => setManual([])}
            onLoadWords={loadWords}
            onChoose={(wi, k) => chosen && applyChosen(chosen.map((c, i) => (i === wi ? { ...c, k } : c)))}
            onCode={applyCode}
          />
          <section aria-label="Spellings">
            <Options st={st} onChange={setSt} />
            <h2 style={{ fontSize: 26, marginBottom: 8 }}>Possible spellings</h2>
            {data && speller && (
              <Results
                data={data}
                speller={speller}
                seq={resultSeq}
                st={resultSt}
                shown={shown}
                onMore={() => setShown(s => s + 15)}
              />
            )}
          </section>
        </div>
      </main>

      <Explorer engine={data?.engine ?? null} phone={exph} onPhone={setExph} />
      <Footer />
    </>
  );
}
