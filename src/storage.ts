import { DEFAULT_SETTINGS, type Settings } from './data';
import { BREAK, isPhone } from './phonemes';

const KEY = 'spellgen';
const DEFAULT_SEQ = ['DH', 'AX', BREAK, 'D', 'OW', BREAK, 'IH', 'Z', BREAK, 'R', 'AH', 'F'];

export interface Saved {
  seq: string[];
  st: Settings;
}

export function loadSaved(): Saved {
  let seq: string[] = [];
  const st: Settings = { ...DEFAULT_SETTINGS };
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null') as Partial<Saved> | null;
    if (s) {
      if (Array.isArray(s.seq)) seq = s.seq.filter((p): p is string => typeof p === 'string');
      Object.assign(st, s.st || {});
    }
  } catch {
    // ignore unreadable storage
  }
  if (!seq.length) seq = DEFAULT_SEQ;
  return { seq: seq.filter(p => isPhone(p) || p === BREAK), st };
}

export function save(saved: Saved): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // storage full or unavailable
  }
}
