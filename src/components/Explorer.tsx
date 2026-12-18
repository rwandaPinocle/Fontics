import { useMemo, useState } from 'react';
import type { Engine } from '../engine';
import { CONSONANTS, IPA, VOWELS, ipa } from '../phonemes';

const COLS = ['Start of word', 'Middle', 'End of word'];

interface Row {
  label: string;
  c: number[];
  ex: string[][];
  s: number;
}

/** Word counts at [start, middle, end]; whole-word uses count as both start and end. */
function posCounts(E: Engine, t: number): number[] {
  const p = E.pos[t];
  return [p[0] + p[3], p[1], p[2] + p[3]];
}

function exList(E: Engine, t: number, c: number): string[] {
  const e = E.ex[t];
  return (c === 0 ? e[0].concat(e[3]) : c === 1 ? e[1] : e[2].concat(e[3])).slice(0, 3);
}

function makeRow(E: Engine, t: number, label: string): Row {
  const c = posCounts(E, t);
  return { label, c, ex: [0, 1, 2].map(i => exList(E, t, i)), s: c[0] + c[1] + c[2] };
}

function ExCell({ n, tot, exs }: { n: number; tot: number; exs: string[] }) {
  if (!n)
    return (
      <td className="z">
        <div className="cell">
          <span className="n">—</span>
        </div>
      </td>
    );
  const f = n / tot;
  return (
    <td>
      <div className="cell">
        <span className="n">
          {n}{' '}
          <span className="mute" style={{ fontWeight: 400 }}>
            {(f * 100).toFixed(f < 0.1 ? 1 : 0)}%
          </span>
        </span>
        <span className="mb">
          <i style={{ width: `${Math.max(2, f * 100).toFixed(1)}%` }}></i>
        </span>
        <span className="e">{exs.join(', ')}</span>
      </div>
    </td>
  );
}

function ExTable({ firstHead, rows }: { firstHead: string; rows: Row[] }) {
  if (!rows.length)
    return (
      <table>
        <tbody>
          <tr>
            <td className="mute">Not found in the training words.</td>
          </tr>
        </tbody>
      </table>
    );
  const tots = [0, 1, 2].map(c => rows.reduce((s, r) => s + r.c[c], 0));
  return (
    <table>
      <thead>
        <tr>
          <th>{firstHead}</th>
          {COLS.map(c => (
            <th key={c}>{c}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            <td className="g">{r.label}</td>
            {[0, 1, 2].map(c => (
              <ExCell key={c} n={r.c[c]} tot={tots[c]} exs={r.ex[c]} />
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

interface Props {
  engine: Engine | null;
  phone: string;
  onPhone(p: string): void;
}

export default function Explorer({ engine: E, phone, onPhone }: Props) {
  const [gr, setGr] = useState('gh');

  const phRows = useMemo(() => {
    if (!E) return null;
    const rows: Row[] = [];
    for (let t = 2; t < E.tokens.length; t++) {
      if (E.pho[t].length !== 1 || E.pho[t][0] !== phone) continue;
      const r = makeRow(E, t, E.gra[t]);
      if (r.s >= 2) rows.push(r);
    }
    return rows.sort((a, b) => b.s - a.s).slice(0, 18);
  }, [E, phone]);

  const grRows = useMemo(() => {
    if (!E) return null;
    const g = gr.trim().toLowerCase(), rows: Row[] = [];
    for (let t = 2; t < E.tokens.length; t++) {
      if (E.gra[t] === g) rows.push(makeRow(E, t, '/' + ipa(E.pho[t].join(' ')) + '/'));
    }
    return rows.sort((a, b) => b.s - a.s);
  }, [E, gr]);

  return (
    <section className="band" id="explore">
      <div className="wrap">
        <h2>Where each spelling is allowed</h2>
        <p style={{ maxWidth: '70ch', margin: '8px 0 0' }}>
          These are the positional patterns (graphotactics) the model learned, counted over the aligned training
          words. Percentages are shares within each column. Counts are words.
        </p>
        <div className="ex">
          <div>
            <h3>How a sound is spelled</h3>
            <p className="mute">Pick a sound. Tapping a key above also sets it.</p>
            <select aria-label="Sound" value={phone} onChange={e => onPhone(e.target.value)}>
              {[...CONSONANTS, ...VOWELS].map(p => (
                <option key={p} value={p}>
                  /{IPA[p][0]}/ as in {IPA[p][1]} ({p})
                </option>
              ))}
            </select>
            <div className="scroll">{phRows && <ExTable firstHead="Spelling" rows={phRows} />}</div>
          </div>
          <div>
            <h3>What a spelling sounds like</h3>
            <p className="mute">Type a letter group, e.g. gh, ough, c, ti.</p>
            <input
              type="text"
              value={gr}
              onChange={e => setGr(e.target.value)}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              aria-label="Letter group"
            />
            <div className="scroll">{grRows && <ExTable firstHead="Sound" rows={grRows} />}</div>
          </div>
        </div>
      </div>
    </section>
  );
}
