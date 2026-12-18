import { useState, type KeyboardEvent } from 'react';
import { BREAK, CONSONANTS, IPA, VOWELS, ipa } from '../phonemes';

/** A loaded word, its pronunciations and the one picked. */
export interface Chosen {
  w: string;
  prons: string[];
  k: number;
}

interface Props {
  seq: string[];
  chosen: Chosen[] | null;
  msg: string;
  onKey(p: string): void;
  onRemoveAt(i: number): void;
  onBack(): void;
  onClear(): void;
  onLoadWords(text: string): void;
  onChoose(word: number, pron: number): void;
  onCode(text: string): void;
}

const onEnter = (fn: () => void) => (e: KeyboardEvent) => {
  if (e.key === 'Enter') fn();
};

function Keys({ list, onKey }: { list: string[]; onKey(p: string): void }) {
  return (
    <div className="keys">
      {list.map(p => (
        <button key={p} title={`${p} as in ${IPA[p][1]}`} onClick={() => onKey(p)}>
          <b>{IPA[p][0]}</b>
          <span>{IPA[p][1]}</span>
        </button>
      ))}
    </div>
  );
}

export default function SoundPicker(props: Props) {
  const { seq, chosen, msg, onKey } = props;
  const [word, setWord] = useState('');
  const [code, setCode] = useState('');
  const loadWords = () => props.onLoadWords(word);
  const submitCode = () => props.onCode(code);
  const multi = chosen?.some(c => c.prons.length > 1);

  return (
    <section aria-label="Choose sounds">
      <span className="lbl" id="seqlbl">
        Sounds to spell
      </span>
      <div id="seq" aria-labelledby="seqlbl">
        {seq.length ? (
          seq.map((p, i) =>
            p === BREAK ? (
              <button key={i} className="ph br" title="Remove word break" onClick={() => props.onRemoveAt(i)}>
                ␣<i>✕</i>
              </button>
            ) : (
              <button key={i} className="ph" title={`Remove ${p}`} onClick={() => props.onRemoveAt(i)}>
                {IPA[p][0]}
                <i>{p} ✕</i>
              </button>
            ),
          )
        ) : (
          <span className="empty">Tap sounds below, or load a word or sentence</span>
        )}
      </div>
      <div className="row">
        <button className="btn" onClick={props.onBack}>
          ⌫ Remove last
        </button>
        <button className="btn" onClick={props.onClear}>
          Clear
        </button>
      </div>
      <div className="row">
        <input
          type="text"
          placeholder="Load a word or sentence, e.g. the dough is rough"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-label="Word or sentence to load"
          value={word}
          onChange={e => setWord(e.target.value)}
          onKeyDown={onEnter(loadWords)}
        />
        <button className="btn pri" onClick={loadWords}>
          Load
        </button>
      </div>
      <div id="prons">
        {chosen && multi && (
          <>
            <span className="mute" style={{ fontSize: 14, width: '100%' }}>
              More than one pronunciation. Pick one:
            </span>
            {chosen.map((c, wi) =>
              c.prons.length < 2 ? null : (
                <div className="pw" key={wi}>
                  <b>{c.w}</b>
                  {c.prons.map((p, k) => (
                    <button
                      key={k}
                      aria-pressed={k === c.k}
                      style={k === c.k ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : undefined}
                      onClick={() => props.onChoose(wi, k)}
                    >
                      /{ipa(p)}/
                    </button>
                  ))}
                </div>
              ),
            )}
          </>
        )}
      </div>
      <div className="row">
        <input
          type="text"
          placeholder="Or type ARPABET (TH R UW | DH AX) or IPA (θru ðə)"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-label="ARPABET or IPA"
          value={code}
          onChange={e => setCode(e.target.value)}
          onKeyDown={onEnter(submitCode)}
        />
        <button className="btn" onClick={submitCode}>
          Use
        </button>
      </div>
      <div id="msg">{msg}</div>
      <div className="kb">
        <h3>Consonants</h3>
        <Keys list={CONSONANTS} onKey={onKey} />
        <h3>Vowels</h3>
        <Keys list={VOWELS} onKey={onKey} />
        <h3>Between words</h3>
        <div className="keys">
          <button className="wide" title="Word break" onClick={() => onKey(BREAK)}>
            <b>␣</b>
            <span>word break</span>
          </button>
        </div>
      </div>
    </section>
  );
}
