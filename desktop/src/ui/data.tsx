// What every page reads: the saved data, and what is worked out from it once.

import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Api, RecordKey, Saved, Status } from '../api';
import { EXERCISE_MAP, registerCustomExercises } from '../../../src/data/exercises';
import { recordsIn, partOf, withRecords, Part } from '../../../src/sync/records';
import type { MuscleGroup, UserProfile, Workout, WorkoutTemplate } from '../../../src/types';
import { muscleOf } from '../../../src/utils/bodyParts';
import type { Zone } from '../../../src/figure/draw';
import { zonesOf } from '../../../src/figure/zones';
import { addDays, buildLifts, byDate, Lift, startOfDay, weightSeries } from '../../../src/utils/stats';

export const forge = (window as unknown as { forge: Api }).forge;

export type Page = 'overview' | 'history' | 'lifts' | 'plan' | 'body' | 'guides' | 'settings';
export interface Where { page: Page; id?: string }

export interface Toast { text: string; undo?: () => void }

interface Shared {
  saved: Saved;
  /** Oldest first. */
  workouts: Workout[];
  lifts: Lift[];
  templates: WorkoutTemplate[];
  profile: Partial<UserProfile>;
  unit: 'kg' | 'lbs';
  startOfWeek: 0 | 1;
  bodyWeight: number | null;
  now: Date;
  status: Status;
  at: Where;
  go(page: Page, id?: string): void;
  /** Opens how an exercise is done, over whatever is on the screen. */
  guide(id: string | null): void;
  /** Saves, with a way back. */
  save(changes: [RecordKey, unknown][], said?: string): Promise<void>;
  say(t: Toast | null): void;
}

const Ctx = createContext<Shared | null>(null);
export const useForge = () => useContext(Ctx)!;

export function ForgeProvider({ saved, status, at, go, guide, say, children }: {
  saved: Saved; status: Status; at: Where; go: Shared['go']; guide: Shared['guide']; say: Shared['say']; children: ReactNode;
}) {
  // The day turns over while the window is open.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(n => (startOfDay(new Date()).getTime() === startOfDay(n).getTime() ? n : new Date())), 60000);
    return () => clearInterval(t);
  }, []);
  const latest = useRef(saved);
  latest.current = saved;

  const worked = useMemo(() => {
    // The names of your own exercises, for everything that looks one up.
    registerCustomExercises(saved.CUSTOM_EXERCISES ?? []);
    const workouts = byDate(saved.WORKOUTS ?? []);
    const weights = weightSeries(saved.MEASUREMENTS ?? []);
    return { workouts, lifts: buildLifts(workouts), bodyWeight: weights.length ? weights[weights.length - 1].weight : null };
  }, [saved]);

  const save = useCallback<Shared['save']>(async (changes, said) => {
    const before: [RecordKey, unknown][] = changes.map(([k]) => {
      const part = partOf(k)!;
      return [k, recordsIn(part, latest.current[part]).get(k) ?? null];
    });
    try {
      await forge.save(changes);
      if (said) say({ text: said, undo: () => { forge.save(before).then(() => say(null)); } });
    } catch (e: any) {
      say({ text: `That wasn't saved. ${String(e?.message ?? '').replace(/^Error invoking remote method '\w+': (Error: )?/, '')}` });
    }
  }, [say]);

  const profile = saved.PROFILE ?? {};
  const value: Shared = {
    saved, ...worked, templates: saved.TEMPLATES ?? [], profile, unit: profile.weightUnit ?? 'kg', startOfWeek: profile.startOfWeek ?? 1,
    now, status, at, go, guide, save, say,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** The window's copy of the data, kept up with whatever the phone sends. */
export function useSaved(): { saved: Saved | null; status: Status | null } {
  const [saved, setSaved] = useState<Saved | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  useEffect(() => {
    const data = () => { forge.data().then(setSaved); };
    const stat = () => { forge.status().then(setStatus); };
    data(); stat();
    const off = [forge.onData(data), forge.onStatus(stat)];
    const t = setInterval(stat, 30000);
    return () => { off.forEach(f => f()); clearInterval(t); };
  }, []);
  return { saved, status };
}

export { withRecords };
export type { Part };

// ─── What has been worked lately ────────────────────────────────────────────

export interface Worked { sets: number; last: number | null }

/**
 * Sets each muscle has had in the last week: one for each set of a lift that
 * mainly trains it, half for one where it only helps.
 */
export function workedLately(workouts: Workout[], now: Date, days = 7): Map<Zone, Worked> {
  const out = new Map<Zone, Worked>();
  const since = addDays(startOfDay(now), 1 - days).getTime();
  const give = (m: MuscleGroup, sets: number, time: number, main: boolean) => {
    for (const z of zonesOf(m)) {
      const was = out.get(z) ?? { sets: 0, last: null };
      out.set(z, { sets: was.sets + (time >= since ? sets : 0), last: main ? Math.max(was.last ?? 0, time) : was.last });
    }
  };
  for (const w of workouts) {
    const time = Date.parse(w.startTime);
    for (const we of w.exercises ?? []) {
      const sets = (we.sets ?? []).filter(s => s.completed && !s.isWarmup).length;
      if (!sets || !we.exercise) continue;
      const main = muscleOf(we.exercise);
      give(main, sets, time, true);
      for (const m of new Set(we.exercise.secondaryMuscles ?? [])) if (m !== main) give(m, sets / 2, time, false);
    }
  }
  return out;
}

/** 0 cold to 4 white hot. */
export const HEAT_STEPS = [0, 0.5, 4, 8, 12];
export const heatOf = (sets: number): number => HEAT_STEPS.filter(s => sets >= s).length - 1;

// ─── Words ──────────────────────────────────────────────────────────────────

export const nameOf = (id: string): string => EXERCISE_MAP.get(id)?.name ?? 'An exercise that was removed';
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const neat = (n: number): string => String(Math.round(n * 100) / 100).replace('-', '−');

/** "today", "yesterday", "3 days ago", "2 weeks ago", then the date. */
export function ago(t: number, now: Date): string {
  const days = Math.round((startOfDay(now).getTime() - startOfDay(new Date(t)).getTime()) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  return `${Math.floor(days / 30.4)} months ago`;
}

export function agoShort(t: number | null, now = Date.now()): string {
  if (!t) return 'Not synced yet';
  const m = Math.floor((now - t) / 60000);
  if (m < 2) return 'Synced just now';
  if (m < 60) return `Synced ${m} min ago`;
  if (m < 60 * 24) return `Synced ${plural(Math.floor(m / 60), 'hour')} ago`;
  return `Synced ${plural(Math.floor(m / 1440), 'day')} ago`;
}

export function setText(s: { weight: number; reps: number; seconds?: number; distance?: number }): { main: string; rest: string } {
  if (!s.reps && s.seconds) return { main: `${Math.floor(s.seconds / 60)}:${String(Math.round(s.seconds % 60)).padStart(2, '0')}`, rest: s.distance ? `${neat(s.distance / 1000)} km` : '' };
  if (!s.reps && s.distance) return { main: `${neat(s.distance / 1000)} km`, rest: '' };
  if (!s.weight) return { main: `${s.reps}`, rest: s.reps === 1 ? 'rep' : 'reps' };
  return { main: neat(s.weight), rest: `× ${s.reps}` };
}
