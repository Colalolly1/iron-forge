// How much stronger: one lift, one body part, everything.
//
// A single session is a poor measure: the same person on the same lift is a
// few percent up or down from day to day. So a lift goes from the middle of
// its first few sessions in the period to the middle of its last few, and a
// body part or the whole is the average of its lifts.

import { BodyMeasurement, Exercise } from '../types';
import { groupOf, muscleOf } from './bodyParts';
import { estimate1RM } from './helpers';
import { bestSession, Lift, LiftSession, measured, Period, sessionValue } from './stats';

/** The stretches offered on Stats and on an exercise's own page. */
export type StatsRange = 'month' | 'quarter' | 'all';
export const STATS_RANGES: { key: StatsRange; label: string }[] = [
  { key: 'month', label: 'Month' },
  { key: 'quarter', label: '3 months' },
  { key: 'all', label: 'All' },
];

export type StrengthPart = 'legs' | 'back' | 'chest' | 'shoulders' | 'arms' | 'core' | 'other';

export const PART_LABELS: Record<StrengthPart, string> = {
  legs: 'Legs', back: 'Back', chest: 'Chest', shoulders: 'Shoulders', arms: 'Arms', core: 'Core', other: 'Full body',
};

export function strengthPartOf(e: Exercise | undefined): StrengthPart {
  if (!e) return 'other';
  const m = muscleOf(e);
  if (m === 'chest' || m === 'core') return m;
  if (m === 'biceps' || m === 'triceps' || m === 'forearms') return 'arms';
  return groupOf(m) ?? 'other';
}

/** Anything closer than this to no change is called level: it can't be told from an ordinary good or bad day. */
export const LEVEL_PCT = 2;
export const isLevel = (pct: number) => Math.abs(pct) < LEVEL_PCT;

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};
const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * A session as an amount of strength, so that lifts can be put side by side as
 * percentages. Help is taken off body weight; without a weigh-in an assisted
 * lift has no percentage. Reps without weight count as they would in a 1RM.
 */
function strengthOf(lift: Lift, s: LiftSession, bodyWeight: number | null): number | null {
  const v = sessionValue(lift, s);
  if (v === null) return null;
  if (lift.mode === 'weight') return v;
  if (lift.mode === 'reps') return 1 + v / 30;
  return bodyWeight !== null && bodyWeight + v > 0 ? bodyWeight + v : null;
}

export interface LiftGain {
  lift: Lift;
  part: StrengthPart;
  /** Its sessions in the period, oldest first. */
  sessions: LiftSession[];
  /** Where it started the period and where it is now, in its own unit. The same when done once. */
  from: number;
  to: number;
  diff: number;
  /** Null when it can't be told: done once in the period, or help with no body weight to take it off. */
  pct: number | null;
  /**
   * Change in strength since the start of the period, as a natural log: none on
   * its first day, then one point for each session after those that make up the start.
   */
  path: { time: number; log: number }[];
}

/** How many sessions stand for "the start" and "now": up to three, never sharing one. */
const blockOf = (n: number) => Math.max(1, Math.min(3, Math.floor(n / 2)));

export function liftGain(lift: Lift, p: Period, bodyWeight: number | null): LiftGain | null {
  const all = measured(lift);
  const sessions = all.filter(s => s.time >= p.start.getTime() && s.time < p.end.getTime());
  if (sessions.length === 0) return null;
  const values = sessions.map(s => sessionValue(lift, s)!);
  const k = blockOf(values.length);
  const from = round1(median(values.slice(0, k)));
  const to = round1(median(values.slice(-k)));

  const strength = sessions.map(s => strengthOf(lift, s, bodyWeight));
  const path: LiftGain['path'] = [];
  if (sessions.length > 1 && strength.every(x => x !== null && x > 0)) {
    const xs = strength as number[];
    const start = median(xs.slice(0, k));
    path.push({ time: sessions[0].time, log: 0 });
    for (let i = k; i < xs.length; i++) {
      path.push({ time: sessions[i].time, log: Math.log(median(xs.slice(i + 1 - k, i + 1)) / start) });
    }
  }
  return {
    lift,
    part: strengthPartOf(lift.exercise),
    sessions,
    from,
    to,
    diff: round1(to - from),
    pct: path.length ? toPct(path[path.length - 1].log) : null,
    path,
  };
}

const toPct = (log: number) => (Math.exp(log) - 1) * 100;

/**
 * The average change of several lifts, each counting the same. One lift far
 * from the rest (a different machine, a mistyped weight) is pulled in to
 * within about a third of the middle one, so it can't carry the figure alone.
 */
function together(logs: number[]): number {
  const mid = median(logs);
  return logs.reduce((n, x) => n + Math.min(mid + 0.3, Math.max(mid - 0.3, x)), 0) / logs.length;
}

export interface GroupGain {
  /** Null when no lift in it can be compared yet. */
  pct: number | null;
  /** Lifts it is worked out from. */
  compared: number;
  /** The change so far after each day of training; ends on `pct`. */
  line: { time: number; value: number }[];
}

/** Where a lift's path stands on a day: along the line between its points, level before the first and after the last. */
function along(path: LiftGain['path'], time: number): number {
  const next = path.findIndex(x => x.time >= time);
  if (next === -1) return path[path.length - 1].log;
  const b = path[next];
  if (next === 0 || b.time === time) return b.log;
  const a = path[next - 1];
  return a.log + ((time - a.time) / (b.time - a.time)) * (b.log - a.log);
}

export function groupGain(gains: LiftGain[]): GroupGain {
  const counted = gains.filter(g => g.path.length > 0);
  if (counted.length === 0) return { pct: null, compared: 0, line: [] };
  const times = Array.from(new Set(counted.flatMap(g => g.path.map(x => x.time)))).sort((a, b) => a - b);
  // The same lifts all the way along: one not yet started has not changed, one stopped keeps its last value.
  const line = times.map(time => ({ time, value: toPct(together(counted.map(g => along(g.path, time)))) }));
  return { pct: line[line.length - 1].value, compared: counted.length, line };
}

export interface PartGain extends GroupGain {
  part: StrengthPart;
  /** Biggest gain first; those that can't be compared yet come last. */
  lifts: LiftGain[];
}

export interface StrengthReport extends GroupGain {
  parts: PartGain[];
  lifts: LiftGain[];
}

const byGain = (a: { pct: number | null }, b: { pct: number | null }) =>
  Number(a.pct === null) - Number(b.pct === null) || (b.pct ?? 0) - (a.pct ?? 0);

export function strengthReport(lifts: Lift[], p: Period, bodyWeight: number | null): StrengthReport {
  const gains = lifts
    .map(l => liftGain(l, p, bodyWeight))
    .filter((g): g is LiftGain => g !== null)
    .sort((a, b) => byGain(a, b) || a.lift.name.localeCompare(b.lift.name));
  const parts = (Object.keys(PART_LABELS) as StrengthPart[])
    .map(part => ({ part, lifts: gains.filter(g => g.part === part) }))
    .filter(x => x.lifts.length > 0)
    .map(x => ({ ...x, ...groupGain(x.lifts) }))
    .sort(byGain);
  return { ...groupGain(gains), parts, lifts: gains };
}

/** Lifts whose best ever was set in this workout, not counting ones done for the first time. */
export function bestsIn(lifts: Lift[], workoutId: string): number {
  return lifts.filter(l => {
    const best = bestSession(l);
    return best !== null && best.workoutId === workoutId && best !== measured(l)[0];
  }).length;
}

// ─── What to beat next ──────────────────────────────────────────────────────

export interface NextTarget {
  lift: Lift;
  /** Null for a lift done without weight. A minus is help. */
  weight: number | null;
  reps: number;
  /** Reps more than last time at that weight; null when the weight goes up instead. */
  moreReps: number | null;
  /** The heavier weight, against last time. */
  moreWeight: number | null;
  lastTime: number;
}

/** The smallest step between the weights this lift has been done with: what its plates or stack allow. */
function weightStep(lift: Lift, fallback: number): number {
  const used = Array.from(new Set(lift.sessions.flatMap(s => s.sets.filter(x => !x.warmup).map(x => Math.abs(x.weight))))).sort((a, b) => a - b);
  let step = Infinity;
  for (let i = 1; i < used.length; i++) step = Math.min(step, used[i] - used[i - 1]);
  return step >= 0.5 && step <= 10 ? round1(step) : fallback;
}

/** The smallest thing that would be a new best on this lift, starting from the weight last used. */
export function nextTarget(lift: Lift, unit: 'kg' | 'lbs'): NextTarget | null {
  const all = measured(lift);
  const best = bestSession(lift);
  if (!best) return null;
  const last = all[all.length - 1];
  const lastTime = last.time;
  if (lift.mode === 'reps') {
    return { lift, weight: null, reps: best.bestReps + 1, moreReps: best.bestReps + 1 - last.bestReps, moreWeight: null, lastTime };
  }
  const step = weightStep(lift, unit === 'kg' ? 2.5 : 5);
  if (lift.mode === 'assisted') {
    if (best.topLoad! >= 0) return null;
    const weight = Math.min(0, round1(best.topLoad! + step));
    return { lift, weight, reps: Math.max(1, best.topLoadReps), moreReps: null, moreWeight: round1(weight - last.topLoad!), lastTime };
  }
  const beats = (w: number) => {
    // Past 12 reps the estimate stops rising, so a target never asks for more.
    for (let r = 1; r <= 12; r++) if (round1(estimate1RM(w, r)) > best.e1rm!) return r;
    return null;
  };
  const same = beats(last.topWeight);
  if (same !== null && same > last.topReps) {
    return { lift, weight: last.topWeight, reps: same, moreReps: same - last.topReps, moreWeight: null, lastTime };
  }
  for (let w = round1(last.topWeight + step), i = 0; i < 40; i++, w = round1(w + step)) {
    const r = beats(w);
    if (r !== null) return { lift, weight: w, reps: r, moreReps: null, moreWeight: round1(w - last.topWeight), lastTime };
  }
  return null;
}

/**
 * The one target worth showing: a lift one rep away before one further off,
 * and among equals the one waiting longest, as that is likely the next session.
 */
export function pickTarget(lifts: Lift[], unit: 'kg' | 'lbs', now = new Date()): NextTarget | null {
  const recent = now.getTime() - 21 * 86400000;
  const found = lifts
    .filter(l => l.mode === 'weight' && measured(l).length >= 2)
    .map(l => nextTarget(l, unit))
    .filter((t): t is NextTarget => t !== null && t.lastTime >= recent);
  const far = (t: NextTarget) => t.moreReps ?? 2;
  return found.sort((a, b) => far(a) - far(b) || a.lastTime - b.lastTime || a.lift.name.localeCompare(b.lift.name))[0] ?? null;
}

// ─── The tape, next to the strength it belongs to ───────────────────────────
// Nothing is given until there are two measurements to compare.

type Tape = keyof Pick<BodyMeasurement, 'weight' | 'waist' | 'chest' | 'bicepLeft' | 'bicepRight' | 'thighLeft' | 'thighRight'>;

export const TAPE: Partial<Record<StrengthPart, Tape[]>> = {
  arms: ['bicepLeft', 'bicepRight'],
  chest: ['chest'],
  legs: ['thighLeft', 'thighRight'],
};

/**
 * First and last measurement in the period, left and right averaged. Only
 * sides measured both times count, so one arm is never set against two.
 */
export function tapeChange(keys: Tape[] | undefined, measurements: BodyMeasurement[], p: Period): { from: number; to: number } | null {
  if (!keys) return null;
  const has = (m: BodyMeasurement, k: Tape) => typeof m[k] === 'number' && m[k]! > 0;
  const time = (m: BodyMeasurement) => new Date(m.date).getTime();
  const taken = measurements
    .filter(m => !isNaN(time(m)) && keys.some(k => has(m, k))
      && (p.key === 'all' || (time(m) >= p.start.getTime() && time(m) < p.end.getTime())))
    .sort((a, b) => time(a) - time(b));
  if (taken.length < 2) return null;
  const first = taken[0];
  const last = taken[taken.length - 1];
  const both = keys.filter(k => has(first, k) && has(last, k));
  if (both.length === 0) return null;
  const mean = (m: BodyMeasurement) => round1(both.reduce((n, k) => n + m[k]!, 0) / both.length);
  return { from: mean(first), to: mean(last) };
}

// ─── The words, the same on every page ──────────────────────────────────────

const trim = (n: number) => String(round1(n)).replace('-', '−');

/** "+14%", "−4%", or "level" when it can't be told from no change. */
export function pctText(pct: number): string {
  return isLevel(pct) ? 'level' : `${pct > 0 ? '+' : '−'}${Math.round(Math.abs(pct))}%`;
}

/** "53.2 → 60.5 kg", "8 → 10 reps", "−32 → −27 kg help"; one number for a lift done once. */
export function spanText(g: LiftGain, unit: string): string {
  const u = g.lift.mode === 'reps' ? 'reps' : g.lift.mode === 'assisted' ? `${unit} help` : unit;
  return `${g.sessions.length > 1 ? `${trim(g.from)} → ` : ''}${trim(g.to)} ${u}`;
}

/** What stands at the end of a lift's row. */
export function gainText(g: LiftGain, unit: string): string {
  if (g.pct !== null) return pctText(g.pct);
  if (g.sessions.length < 2) return measured(g.lift).length === 1 ? 'new' : 'once';
  return g.diff === 0 ? 'same' : `${g.diff > 0 ? '+' : ''}${trim(g.diff)} ${unit}`;
}

/** "63.5 kg × 9", "13 reps". */
export function targetText(t: NextTarget, unit: string): string {
  if (t.weight === null) return `${t.reps} reps`;
  return t.lift.mode === 'assisted' && t.weight === 0 ? `No help × ${t.reps}` : `${trim(t.weight)} ${unit} × ${t.reps}`;
}

/** How far that is from last time: "One more rep than last time". */
export function targetGap(t: NextTarget, unit: string): string {
  if (t.moreReps !== null) return t.moreReps === 1 ? 'One more rep than last time' : `${t.moreReps} more reps than last time`;
  if (!t.moreWeight) return 'Same weight as last time';
  return t.lift.mode === 'assisted'
    ? `${trim(t.moreWeight)} ${unit} less help than last time`
    : `${trim(t.moreWeight)} ${unit} more than last time`;
}
