import { buildEngine, type Engine, type Model, type Spelling } from './engine';

export interface DictEntry {
  /** Zipf frequency. */
  z: number;
  /** Pronunciations as space-separated ARPABET. */
  prons: string[];
}

export interface Data {
  engine: Engine;
  /** Word → entry. */
  dict: Map<string, DictEntry>;
  /** Pronunciation → words. */
  rev: Map<string, string[]>;
}

export interface Settings {
  strict: boolean;
  order: number;
  temp: number;
  minc: number;
  real: boolean;
}

export const DEFAULT_SETTINGS: Settings = { strict: true, order: 3, temp: 1, minc: 3, real: true };

export type Progress = (label: string, bytes: number) => void;

async function fetchText(url: string, label: string, prog: Progress): Promise<string> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  if (!r.body) return r.text();
  const rd = r.body.getReader(), parts: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    parts.push(value);
    n += value.length;
    prog(label, n);
  }
  const buf = new Uint8Array(n);
  let o = 0;
  for (const p of parts) {
    buf.set(p, o);
    o += p.length;
  }
  return new TextDecoder().decode(buf);
}

/** The single-file build embeds each data file in a <script type="text/plain"> with this id. */
export const EMBED_IDS = { model: 'data-model', dict: 'data-dict' } as const;

const embedded = (id: string): string | null => document.getElementById(id)?.textContent ?? null;

export async function loadData(prog: Progress): Promise<Data> {
  const base = import.meta.env.BASE_URL;
  const [m, d] = await Promise.all([
    embedded(EMBED_IDS.model) ?? fetchText(`${base}model.json`, 'model', prog),
    embedded(EMBED_IDS.dict) ?? fetchText(`${base}dict.tsv`, 'dictionary', prog),
  ]);
  return parseData(m, d);
}

/** Build the engine and dictionary from the text of model.json and dict.tsv. */
export function parseData(modelJson: string, dictTsv: string): Data {
  const engine = buildEngine(JSON.parse(modelJson) as Model);
  const dict = new Map<string, DictEntry>(), rev = new Map<string, string[]>();
  for (const line of dictTsv.split('\n')) {
    const [w, z, ps] = line.split('\t');
    if (!ps) continue;
    const prons = ps.split('|');
    dict.set(w, { z: +z, prons });
    for (const p of prons) {
      let words = rev.get(p);
      if (!words) rev.set(p, (words = []));
      words.push(w);
    }
  }
  return { engine, dict, rev };
}

export type Speller = (phones: string[], st: Settings) => Spelling[];

/** Generate every spelling for one word, with the optional real-word boost, cached by input and settings. */
export function createSpeller({ engine, dict }: Data): Speller {
  const cache = new Map<string, Spelling[]>();
  return (ph, st) => {
    const k = ph.join(' ') + '|' + JSON.stringify(st);
    let r = cache.get(k);
    if (!r) {
      r = engine.generate(ph, { strict: st.strict, order: st.order, temp: st.temp, minCount: st.minc, topN: 1e9, beam: 3000 });
      if (st.real && r.length) {
        // word-frequency prior: a spelling that is a dictionary word with this pronunciation gets a bonus of 1.2 nats per Zipf point
        const key = ph.join(' ');
        r = r.map(x => {
          const d = dict.get(x.spelling);
          return { ...x, ls: x.ls + (d && d.prons.includes(key) ? 1.2 * Math.max(d.z, 1) : 0) };
        });
        const m = Math.max(...r.map(x => x.ls));
        let Z = 0;
        for (const x of r) Z += Math.exp(x.ls - m);
        for (const x of r) {
          x.ls = x.ls - m - Math.log(Z);
          x.share = Math.exp(x.ls);
        }
        r.sort((a, b) => b.ls - a.ls);
      }
      if (cache.size > 300) cache.clear();
      cache.set(k, r);
    }
    return r;
  };
}
