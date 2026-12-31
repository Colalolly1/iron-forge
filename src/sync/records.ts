// What is saved, cut into small records that can be compared and sent one by one.
//
// A record is one workout, one template, one day of the plan and so on. The
// phone and the PC each work out a short fingerprint of every record they
// hold; two with the same fingerprint are the same and needn't be sent.
//
// Nothing here touches storage or the network, so both apps share it.

import type { BodyMeasurement, Exercise, UserProfile, Workout, WorkoutTemplate } from '../types';

/** Everything that is synced, under the names a backup file uses. */
export interface Saved {
  WORKOUTS?: Workout[];
  TEMPLATES?: WorkoutTemplate[];
  PLAN?: Record<string, string>;
  MEASUREMENTS?: BodyMeasurement[];
  PROFILE?: Partial<UserProfile>;
  CUSTOM_EXERCISES?: Exercise[];
  EXERCISE_NOTES?: Record<string, string>;
  EXERCISE_REST_TIMERS?: Record<string, number>;
}
export type Part = keyof Saved;

/** `workout/abc`, `plan/2026-12-31`: the part it belongs to, and which one it is. */
export type RecordKey = string;
/** Fingerprint of each record. */
export type Prints = Record<RecordKey, string>;

const LISTS = { workout: 'WORKOUTS', template: 'TEMPLATES', measurement: 'MEASUREMENTS', exercise: 'CUSTOM_EXERCISES' } as const;
const MAPS = { plan: 'PLAN', note: 'EXERCISE_NOTES', rest: 'EXERCISE_REST_TIMERS' } as const;
type ListKind = keyof typeof LISTS;
type MapKind = keyof typeof MAPS;

/**
 * The settings both apps share. Weights are saved as bare numbers, so the unit
 * has to be the same on both; sound, vibration and the like stay on each device.
 */
export const SHARED_SETTINGS = ['name', 'weightUnit', 'measurementUnit', 'weeklyGoal', 'startOfWeek', 'restTimerDefault'] as const;

export const PARTS: Part[] = [...Object.values(LISTS), ...Object.values(MAPS), 'PROFILE'];

export const kindOf = (key: RecordKey): string => key.slice(0, key.indexOf('/'));
const idOf = (key: RecordKey): string => key.slice(key.indexOf('/') + 1);
export const keyOf = (kind: ListKind | MapKind | 'setting', id: string): RecordKey => `${kind}/${id}`;

/** Which saved part a record lives in; null for a kind this version doesn't know. */
export function partOf(key: RecordKey): Part | null {
  const kind = kindOf(key);
  if (kind === 'setting') return (SHARED_SETTINGS as readonly string[]).includes(idOf(key)) ? 'PROFILE' : null;
  return LISTS[kind as ListKind] ?? MAPS[kind as MapKind] ?? null;
}

/** The records in one saved part. */
export function recordsIn<P extends Part>(part: P, value: Saved[P]): Map<RecordKey, unknown> {
  const out = new Map<RecordKey, unknown>();
  if (!value) return out;
  if (part === 'PROFILE') {
    for (const f of SHARED_SETTINGS) {
      const v = (value as Partial<UserProfile>)[f];
      if (v !== undefined && v !== null) out.set(keyOf('setting', f), v);
    }
    return out;
  }
  for (const [kind, name] of Object.entries(LISTS)) {
    if (name !== part) continue;
    // Without an id a record can't be told from the next one, so it stays where it is.
    for (const x of value as { id?: string }[]) if (x?.id) out.set(keyOf(kind as ListKind, x.id), x);
  }
  for (const [kind, name] of Object.entries(MAPS)) {
    if (name !== part) continue;
    for (const [id, v] of Object.entries(value as Record<string, unknown>)) out.set(keyOf(kind as MapKind, id), v);
  }
  return out;
}

const startOf = (w: Workout) => Date.parse(w.startTime) || 0;

/**
 * One saved part with some of its records replaced, added or (null) taken out.
 * Everything else in it is left exactly as it was, in the order it was in.
 */
export function withRecords<P extends Part>(part: P, value: Saved[P], changes: Map<RecordKey, unknown>): Saved[P] {
  if (part === 'PROFILE') {
    const next = { ...(value as Partial<UserProfile> | undefined) } as Record<string, unknown>;
    for (const [key, v] of changes) {
      // A setting is only ever changed, never removed.
      if (v !== null) next[idOf(key)] = v;
    }
    return next as Saved[P];
  }
  if ((Object.values(MAPS) as Part[]).includes(part)) {
    const next = { ...(value as Record<string, unknown> | undefined) };
    for (const [key, v] of changes) {
      if (v === null) delete next[idOf(key)];
      else next[idOf(key)] = v;
    }
    return next as Saved[P];
  }
  const left = new Map([...changes].map(([key, v]) => [idOf(key), v]));
  const next: unknown[] = [];
  for (const x of (value as { id?: string }[] | undefined) ?? []) {
    if (!x?.id || !left.has(x.id)) { next.push(x); continue; }
    const v = left.get(x.id);
    left.delete(x.id);
    if (v !== null) next.push(v);
  }
  const added = [...left.values()].filter(v => v !== null);
  if (added.length === 0) return next as Saved[P];
  if (part !== 'WORKOUTS') return [...added, ...next] as Saved[P];
  // The log is kept newest first.
  return [...added, ...next].sort((a, b) => startOf(b as Workout) - startOf(a as Workout)) as Saved[P];
}

// ─── Fingerprints ───────────────────────────────────────────────────────────

/** The same text for the same content, whatever order its fields were written in. */
export function canonical(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).filter(k => o[k] !== undefined).sort().map(k => `${JSON.stringify(k)}:${canonical(o[k])}`).join(',')}}`;
}

/** Two rounds of cyrb53: 106 bits, far past any chance of two of your workouts matching. Not for security. */
export function fingerprint(v: unknown): string {
  const s = canonical(v);
  let a1 = 0xdeadbeef, a2 = 0x41c6ce57, b1 = 0xdeadbeef ^ 0x9e3779b9, b2 = 0x41c6ce57 ^ 0x9e3779b9;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a1 = Math.imul(a1 ^ c, 2654435761);
    a2 = Math.imul(a2 ^ c, 1597334677);
    b1 = Math.imul(b1 ^ c, 2246822519);
    b2 = Math.imul(b2 ^ c, 3266489917);
  }
  const end = (h1: number, h2: number) => {
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  };
  return `${end(a1, a2)}.${end(b1, b2)}`;
}

export function printsOf(records: Map<RecordKey, unknown>): Prints {
  const out: Prints = {};
  for (const [key, v] of records) out[key] = fingerprint(v);
  return out;
}

// ─── Working out what to do ─────────────────────────────────────────────────

export interface Plan {
  /** On the PC and not here, or newer there: fetch. */
  pull: RecordKey[];
  /** Here and not on the PC, or newer here: send. */
  push: RecordKey[];
  /** Deleted on the PC since last time. */
  dropHere: RecordKey[];
  /** Deleted here since last time. */
  dropThere: RecordKey[];
  /** Already the same on both: remember that. */
  same: RecordKey[];
  /** Gone from both. */
  gone: RecordKey[];
  /** Changed on both, and the PC's kept: the phone's version is put aside on the PC, not lost. */
  beaten: RecordKey[];
}

/**
 * Compares both sides with what they agreed on last time, so a record missing
 * from one can be told from one that was never there.
 *
 * Changed on one side: that change wins. Changed on both: the later one, or
 * the phone's when that can't be told. Deleted on one and changed on the
 * other: the change wins, because a workout is worth more than its deletion.
 */
export function planSync(
  here: Prints, there: Prints, agreed: Prints,
  hereAt: Record<RecordKey, number> = {}, thereAt: Record<RecordKey, number> = {},
): Plan {
  const plan: Plan = { pull: [], push: [], dropHere: [], dropThere: [], same: [], gone: [], beaten: [] };
  const keys = new Set([...Object.keys(here), ...Object.keys(there), ...Object.keys(agreed)]);
  for (const key of keys) {
    // A kind from a newer version is left alone rather than guessed at.
    if (!partOf(key)) continue;
    const l = here[key], r = there[key], b = agreed[key];
    if (l === r) {
      if (l === undefined) plan.gone.push(key);
      else if (b !== l) plan.same.push(key);
    } else if (l === undefined) {
      if (b === r && kindOf(key) !== 'setting') plan.dropThere.push(key);
      else plan.pull.push(key);
    } else if (r === undefined) {
      if (b === l && kindOf(key) !== 'setting') plan.dropHere.push(key);
      else plan.push.push(key);
    } else if (b === l) {
      plan.pull.push(key);
    } else if (b === r) {
      plan.push.push(key);
    } else if ((thereAt[key] ?? 0) > (hereAt[key] ?? 0) && b !== undefined) {
      plan.pull.push(key);
      plan.beaten.push(key);
    } else {
      plan.push.push(key);
    }
  }
  return plan;
}

/** Losing this many workouts at once is more likely a wipe or a mistake than a tidy-up, so it is asked about first. */
export function tooManyGone(dropped: RecordKey[], held: Prints): number {
  const gone = dropped.filter(k => kindOf(k) === 'workout').length;
  const all = Object.keys(held).filter(k => kindOf(k) === 'workout').length;
  return gone >= 5 && gone > all * 0.1 ? gone : 0;
}
