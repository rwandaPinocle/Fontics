import { useEffect, useState } from 'react';
import { createSpeller, loadData, type Data, type Progress, type Speller } from './data';

let pending: Promise<Data> | null = null;
let speller: Speller | null = null;
const listeners = new Set<Progress>();

/** Load the model and dictionary once per page session, however many screens ask for them. */
export function getData(prog?: Progress): Promise<Data> {
  if (prog) listeners.add(prog);
  if (!pending) {
    pending = loadData((label, n) => listeners.forEach(f => f(label, n)));
    pending.catch(() => {
      pending = null; // let a later screen try again
    });
  }
  return pending;
}

/** One shared speller, so its cache survives moving between levels. */
export function getSpeller(data: Data): Speller {
  return (speller ??= createSpeller(data));
}

export function useData(): { data: Data | null; error: string } {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    getData()
      .then(d => live && setData(d))
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, []);
  return { data, error };
}
