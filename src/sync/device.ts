// The phone's saved data, as the sync sees it.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { exclusive, readParts, SYNC_KEYS, writeParts } from '../utils/storage';
import type { Device } from './client';
import { fingerprint, Part, partOf, PARTS, Prints, RecordKey, recordsIn, Saved, withRecords } from './records';

const parse = <T,>(raw: string | null | undefined, name: string): T | undefined => {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as T;
  } catch {
    // Never taken for empty: that would look like everything had been deleted.
    throw new Error(`Couldn't read your saved ${name.toLowerCase().replace(/_/g, ' ')}, so nothing was synced.`);
  }
};

/** Working out fingerprints for a long log takes a moment, so each part's are kept until it changes. */
const known = new Map<Part, { raw: string | null; prints: Prints }>();
function printsFor(part: Part, raw: string | null): Prints {
  const was = known.get(part);
  if (was && was.raw === raw) return was.prints;
  const prints: Prints = {};
  for (const [key, v] of recordsIn(part, parse<Saved[Part]>(raw, part))) prints[key] = fingerprint(v);
  known.set(part, { raw, prints });
  return prints;
}

const map = async <T,>(key: string): Promise<Record<string, T>> => {
  try {
    return JSON.parse((await AsyncStorage.getItem(key)) || '{}');
  } catch {
    return {};
  }
};

/** What both sides last agreed on, and which of the PC's epochs that was with. */
async function agreement(): Promise<{ epoch: string; prints: Prints }> {
  const a = await map<any>(SYNC_KEYS.AGREED);
  return { epoch: a.epoch ?? '', prints: a.prints ?? {} };
}

/** Cheap enough to ask often: has anything here changed since this was last asked? */
export async function sameAsAgreed(): Promise<boolean> {
  const [here, agreed] = [await phoneDevice.prints(), await phoneDevice.agreed()];
  const keys = Object.keys(here);
  return keys.length === Object.keys(agreed).length && keys.every(k => agreed[k] === here[k]);
}

export const phoneDevice: Device = {
  async prints() {
    const raw = await readParts();
    return Object.assign({}, ...PARTS.map(p => printsFor(p, raw[p])));
  },
  changedAt: () => map<number>(SYNC_KEYS.TOUCHED),
  agreed: async () => (await agreement()).prints,
  begin: epoch => exclusive(async () => {
    if ((await agreement()).epoch !== epoch) await AsyncStorage.setItem(SYNC_KEYS.AGREED, JSON.stringify({ epoch, prints: {} }));
  }),

  async values(keys) {
    const raw = await readParts();
    const out = new Map<RecordKey, unknown>();
    for (const part of PARTS) {
      const wanted = keys.filter(k => partOf(k) === part);
      if (wanted.length === 0) continue;
      const all = recordsIn(part, parse<Saved[Part]>(raw[part], part));
      for (const k of wanted) if (all.has(k)) out.set(k, all.get(k));
    }
    return out;
  },

  take: items => exclusive(async () => {
    const raw = await readParts();
    const { epoch, prints: agreed } = await agreement();
    const parts: Partial<Record<Part, string>> = {};
    const took: RecordKey[] = [];
    for (const part of PARTS) {
      const held = printsFor(part, raw[part]);
      const mine = items.filter(i => partOf(i.key) === part && (held[i.key] ?? null) === i.expect);
      if (mine.length === 0) continue;
      const next = withRecords(part, parse<Saved[Part]>(raw[part], part), new Map(mine.map(i => [i.key, i.value])));
      parts[part] = JSON.stringify(next);
      for (const i of mine) {
        took.push(i.key);
        if (i.value === null) delete agreed[i.key];
        else agreed[i.key] = fingerprint(i.value);
      }
    }
    if (took.length > 0) await writeParts(parts, { [SYNC_KEYS.AGREED]: JSON.stringify({ epoch, prints: agreed }) });
    return took;
  }),

  agree: prints => exclusive(async () => {
    const { epoch, prints: agreed } = await agreement();
    const at = await map<number>(SYNC_KEYS.TOUCHED);
    for (const [k, p] of Object.entries(prints)) {
      if (p === null) delete agreed[k];
      else agreed[k] = p;
      delete at[k];
    }
    await AsyncStorage.setMany({ [SYNC_KEYS.AGREED]: JSON.stringify({ epoch, prints: agreed }), [SYNC_KEYS.TOUCHED]: JSON.stringify(at) });
  }),
};
