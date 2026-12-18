import { useMemo } from 'react';
import type { Data, Settings, Speller } from '../data';
import type { Spelling } from '../engine';
import { ipa, splitWords } from '../phonemes';
import { fmt, pctS, rank, type Combo } from '../ranking';

interface Props {
  data: Data;
  speller: Speller;
  seq: string[];
  st: Settings;
  shown: number;
  onMore(): void;
}

function MiniList({ title, cap, items, cls, text }: {
  title: string;
  cap?: string;
  items: { c: Combo; lbl: string }[];
  cls?: string;
  text(c: Combo): string;
}) {
  return (
    <div className={cls ? `xc ${cls}` : 'xc'}>
      <h3>{title}</h3>
      {cap && <p className="cap">{cap}</p>}
      <ol>
        {items.map(({ c, lbl }, i) => (
          <li key={i}>
            <span className="rk">{lbl}</span>
            <span className="w">{text(c)}</span>
            <span className="pc">{pctS(c.ls)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function Results({ data, speller, seq, st, shown, onMore }: Props) {
  const { dict, rev } = data;
  const words = useMemo(() => splitWords(seq), [seq]);
  const keys = useMemo(() => words.map(w => w.join(' ')), [words]);
  const lists = useMemo(() => words.map(w => speller(w, st)), [words, speller, st]);
  const failed = lists.some(l => !l.length);
  const ranking = useMemo(
    () => (words.length && !failed ? rank(lists, keys.join('|') + JSON.stringify(st)) : null),
    [lists, keys, st, words.length, failed],
  );

  if (!words.length) return null;

  const single = words.length === 1;
  const homsOf = (k: string) => (rev.get(k) || []).slice().sort((a, b) => dict.get(b)!.z - dict.get(a)!.z);

  const context = single ? (
    (() => {
      const h = homsOf(keys[0]);
      return (
        <p id="homo">
          {h.length ? (
            <>
              Dictionary words pronounced /{ipa(keys[0])}/: <b>{h.slice(0, 12).join(', ')}</b>
              {h.length > 12 ? ' …' : ''}
            </>
          ) : (
            `No dictionary word is pronounced /${ipa(keys[0])}/.`
          )}
        </p>
      );
    })()
  ) : (
    <>
      <p id="homo">
        <span className="mute">{words.length} words. Each word on its own:</span>
      </p>
      <div id="per">
        {words.map((_, i) => {
          const h = homsOf(keys[i]).slice(0, 3);
          return (
            <div key={i}>
              <b className="i">/{ipa(keys[i])}/</b>
              <span className="mute">{h.length ? h.join(', ') : 'no dictionary word'}</span>
              <ol>
                {lists[i].length ? (
                  lists[i].slice(0, 3).map((r, j) => (
                    <li key={j}>
                      {r.spelling} <span className="mute">{pctS(r.ls)}</span>
                    </li>
                  ))
                ) : (
                  <li className="mute">none</li>
                )}
              </ol>
            </div>
          );
        })}
      </div>
    </>
  );

  if (!ranking) {
    const bad = keys.filter((_, i) => !lists[i].length).map(k => '/' + ipa(k) + '/');
    return (
      <>
        {context}
        <ol id="res">
          <li>
            <span></span>
            <span className="mute">
              No spelling found for {bad.join(', ')} under these settings. Try turning off positional rules or lowering
              the grapheme minimum.
            </span>
          </li>
        </ol>
      </>
    );
  }

  const { N, best, nb, worst, middle, midCap } = ranking;
  const text = (c: Combo) => c.ix.map((j, w) => lists[w][j].spelling).join(' ');
  const W = single ? 'spelling' : 'sentence';
  const avail = Math.min(best.length, N - nb);
  const end = Math.min(shown, avail);
  const mid = best.slice(5, end);
  const topls = best[0].ls;

  return (
    <>
      {context}
      <div id="ext">
        <MiniList title="Most likely 5" items={best.slice(0, 5).map((c, i) => ({ c, lbl: String(i + 1) }))} text={text} />
        {middle.length > 0 && (
          <MiniList title={`Middle ${middle.length}`} cap={midCap} cls="md" items={middle} text={text} />
        )}
        {nb > 0 && <MiniList title={`Least likely ${nb}`} cls="lo" items={worst} text={text} />}
      </div>
      <p id="listh" className="mute">
        {`${fmt(N)} ${W}${N === 1 ? '' : 's'} possible. ` +
          (mid.length ? `Ranks 6–${end} are below.` : 'All of them are shown above.') +
          (!single && end >= avail && avail < N - nb ? ` The list stops at rank ${avail}.` : '')}
      </p>
      <ol id="res">
        {mid.map((c, k) => {
          const parts: Spelling[] = c.ix.map((j, w) => lists[w][j]);
          const real = parts.map((r, w) => {
            const d = dict.get(r.spelling);
            return d ? (d.prons.includes(keys[w]) ? 2 : 1) : 0;
          });
          const tag = real.every(x => x === 2) ? (
            <span className="tag">real word{single ? '' : 's'}</span>
          ) : single && real[0] === 1 ? (
            <span className="tag o">word, other sound</span>
          ) : null;
          return (
            <li key={k}>
              <span className="rk">{k + 6}</span>
              <span className="sp">
                {parts.map((r, w) => (
                  <span className="wd" key={w}>
                    {r.segs.map(([g, p], s) => (
                      <span className="sg" key={s}>
                        <b>{g}</b>
                        <span>{ipa(p)}</span>
                      </span>
                    ))}
                  </span>
                ))}
                {tag}
              </span>
              <span className="pc">{pctS(c.ls)}</span>
              <span></span>
              <span className="bar">
                <i style={{ width: `${(Math.exp(c.ls - topls) * 100).toFixed(1)}%` }}></i>
              </span>
            </li>
          );
        })}
      </ol>
      <div className="row">
        <button className="btn" hidden={end >= avail} onClick={onMore}>
          Show more
        </button>
      </div>
    </>
  );
}
