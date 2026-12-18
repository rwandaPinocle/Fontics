import type { Settings } from '../data';

interface Props {
  st: Settings;
  onChange(st: Settings): void;
}

export default function Options({ st, onChange }: Props) {
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...st, [k]: v });
  return (
    <>
      <div className="opts">
        <label className="chk">
          <input type="checkbox" checked={st.strict} onChange={e => set('strict', e.target.checked)} /> Positional
          rules only
        </label>
        <label className="chk">
          <input type="checkbox" checked={st.real} onChange={e => set('real', e.target.checked)} /> Favour real words,
          by how common they are
        </label>
        <label>
          Context the model uses
          <select value={st.order} onChange={e => set('order', +e.target.value)}>
            <option value="3">Two graphemes back (trigram)</option>
            <option value="2">One grapheme back (bigram)</option>
            <option value="1">None (sound alone)</option>
          </select>
        </label>
        <label>
          Adventurousness{' '}
          <span className="note">{st.temp === 1 ? '(as learned)' : `(×${st.temp} flatter)`}</span>
          <input
            type="range"
            min="1"
            max="4"
            step="0.25"
            value={st.temp}
            onChange={e => set('temp', +e.target.value)}
          />
        </label>
        <label>
          Skip graphemes seen in fewer than
          <select value={st.minc} onChange={e => set('minc', +e.target.value)}>
            <option value="1">1 word</option>
            <option value="3">3 words</option>
            <option value="10">10 words</option>
            <option value="30">30 words</option>
          </select>
        </label>
      </div>
      <p className="mute" style={{ fontSize: 13, margin: '-8px 0 14px' }}>
        Each word is spelled on its own, and a sentence's probability is the product of its words' probabilities.
        “Favour real words” boosts spellings that are dictionary words with that pronunciation, more for common words.
        “Positional rules only” blocks a spelling in a position where it never occurs in the training words. That's why
        initial <i>gh</i> can't be /f/.
      </p>
    </>
  );
}
