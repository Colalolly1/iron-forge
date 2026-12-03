// Progress, worked out from the saved workouts each time it is shown.
// Nothing here writes anything: the workouts are only read.

import { BodyMeasurement, Exercise, MuscleGroup, Workout, WorkoutSet } from '../types';
import { EXERCISE_MAP, MUSCLE_GROUP_LABELS } from '../data/exercises';
import { BODY_PART_LABELS, GROUP_MUSCLES, GroupPart, groupOf, muscleOf } from './bodyParts';
import { estimate1RM } from './helpers';

// ─── Dates ──────────────────────────────────────────────────────────────────
// Local days throughout: a workout at 11pm belongs to that evening.

const DAY_MS = 86400000;
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

/** "3 Nov", with the year when asked: "3 Nov 2026". */
export function shortDate(d: Date | string | number, withYear = false): string {
  const x = new Date(d);
  return `${x.getDate()} ${MONTHS[x.getMonth()]}${withYear ? ` ${x.getFullYear()}` : ''}`;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "Thu 26 Nov 2026". Written out here so it reads the same on every phone. */
export function longDate(d: Date | string | number): string {
  const x = new Date(d);
  return `${WEEKDAYS[x.getDay()]} ${shortDate(x, true)}`;
}

const timeOf = (w: Workout) => new Date(w.startTime).getTime();
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Workouts that have a readable date, oldest first. */
export function byDate(workouts: Workout[]): Workout[] {
  return workouts.filter(w => !isNaN(timeOf(w))).sort((a, b) => timeOf(a) - timeOf(b));
}

// ─── The stretch of time being looked at ────────────────────────────────────

export type RangeKey = 'week' | 'month' | 'quarter' | 'year' | 'all';

export const RANGES: { key: RangeKey; label: string; days: number | null }[] = [
  { key: 'week', label: 'Week', days: 7 },
  { key: 'month', label: 'Month', days: 30 },
  { key: 'quarter', label: '3 months', days: 90 },
  { key: 'year', label: 'Year', days: 365 },
  { key: 'all', label: 'All', days: null },
];

export interface Period {
  key: RangeKey;
  /** How many days it covers. All time runs from the first workout to today. */
  days: number;
  /** First day in it. */
  start: Date;
  /** The end of today. */
  end: Date;
  /** Where the equal stretch just before it starts; all time has nothing before it. */
  prevStart: Date | null;
  /**
   * How many of its days the log covers: counted from the first workout when
   * that falls inside it, and never under a week. Weekly rates are worked
   * out over these, so a log three months old doesn't read as a thin year.
   */
  loggedDays: number;
  /**
   * The log reaches back over the stretch before as well, so the two can be
   * compared total for total. False when the log starts part-way through it:
   * half a stretch against a whole one says nothing.
   */
  comparable: boolean;
}

/**
 * The last 7, 30, 90 or 365 days up to and including today, or everything.
 * Rolling stretches, not calendar ones: on a Monday "this week" would be
 * nearly empty and say nothing.
 */
export function periodFor(key: RangeKey, workouts: Workout[], now = new Date()): Period {
  const end = addDays(startOfDay(now), 1);
  const first = byDate(workouts)[0];
  const firstDay = first ? startOfDay(new Date(first.startTime)) : null;
  const daysTo = (from: Date) => Math.round((end.getTime() - from.getTime()) / DAY_MS);
  const days = RANGES.find(r => r.key === key)?.days;
  if (days) {
    const start = addDays(end, -days);
    const prevStart = addDays(start, -days);
    const loggedDays = firstDay && firstDay.getTime() > start.getTime()
      ? Math.min(days, Math.max(7, daysTo(firstDay)))
      : days;
    // A log that starts a few days into the stretch before still covers it.
    const slack = Math.min(7, Math.round(days * 0.15));
    const comparable = !!firstDay && firstDay.getTime() <= addDays(prevStart, slack).getTime();
    return { key, days, start, end, prevStart, loggedDays, comparable };
  }
  const start = firstDay ?? startOfDay(now);
  const span = Math.max(1, daysTo(start));
  return { key: 'all', days: span, start, end, prevStart: null, loggedDays: Math.max(7, span), comparable: false };
}

export function periodTitle(p: Period): string {
  switch (p.key) {
    case 'week': return 'Last 7 days';
    case 'month': return 'Last 30 days';
    case 'quarter': return 'Last 3 months';
    case 'year': return 'Last 12 months';
    default: return 'All time';
  }
}

/** What the changes are measured against, in words. */
export function periodComparedWith(p: Period): string {
  switch (p.key) {
    case 'week': return 'the 7 days before';
    case 'month': return 'the 30 days before';
    case 'quarter': return 'the 3 months before';
    case 'year': return 'the 12 months before';
    default: return 'your first session';
  }
}

const inRange = (w: Workout, start: Date, end: Date) => timeOf(w) >= start.getTime() && timeOf(w) < end.getTime();

// ─── Totals ─────────────────────────────────────────────────────────────────

/** A set that counts: ticked and not a warm-up. The rule a workout's own totals use. */
export function isWorkingSet(s: WorkoutSet): boolean {
  return !!s.completed && !s.isWarmup;
}

export interface Totals {
  sessions: number;
  /** Working sets. */
  sets: number;
  /** Weight × reps over the working sets. */
  volume: number;
  minutes: number;
  /** Different days trained. */
  days: number;
}

function workoutSets(w: Workout): number {
  const n = (w.exercises ?? []).reduce((sum, e) => sum + (e.sets ?? []).filter(isWorkingSet).length, 0);
  // A workout whose sets can't be counted keeps the total it was saved with.
  return n > 0 ? n : (w.totalSets || 0);
}

function workoutVolume(w: Workout): number {
  const v = (w.exercises ?? []).reduce(
    (sum, e) => sum + (e.sets ?? []).filter(isWorkingSet).reduce((s, x) => s + Math.abs(x.weight || 0) * (x.reps || 0), 0), 0);
  return v > 0 ? v : (w.totalVolume || 0);
}

export function totalsBetween(workouts: Workout[], start: Date, end: Date): Totals {
  const days = new Set<number>();
  const t: Totals = { sessions: 0, sets: 0, volume: 0, minutes: 0, days: 0 };
  for (const w of workouts) {
    if (!inRange(w, start, end)) continue;
    t.sessions += 1;
    t.sets += workoutSets(w);
    t.volume += workoutVolume(w);
    t.minutes += w.duration || 0;
    days.add(startOfDay(new Date(w.startTime)).getTime());
  }
  t.days = days.size;
  return t;
}

export interface Change {
  now: number;
  before: number | null;
  diff: number | null;
  /** Percent change; null when there is nothing to measure against. */
  pct: number | null;
}

export function changeFrom(now: number, before: number | null): Change {
  if (before === null) return { now, before, diff: null, pct: null };
  const diff = now - before;
  return { now, before, diff, pct: before > 0 ? (diff / before) * 100 : null };
}

// ─── Lifts: estimated one-rep max over time ─────────────────────────────────

export interface LiftSet {
  weight: number;
  reps: number;
  warmup: boolean;
  seconds?: number;
  distance?: number;
}

export interface LiftSession {
  workoutId: string;
  date: string;
  time: number;
  /** Best estimated 1RM of the day, from working sets with weight on the bar; null when there were none. */
  e1rm: number | null;
  /** The set that estimate came from. */
  topWeight: number;
  topReps: number;
  /** Most reps in one working set: what counts for a lift done without weight. */
  bestReps: number;
  /** Ticked sets in the order they were done, warm-ups included. */
  sets: LiftSet[];
  workingSets: number;
}

/**
 * How a lift's progress is measured: by estimated 1RM once any set has had
 * weight on it, by reps when it never has (push-ups), not at all for timed work.
 */
export type LiftMode = 'weight' | 'reps' | 'none';

export interface Lift {
  exerciseId: string;
  name: string;
  /** The most recent saved copy of the exercise: says which muscle it trains. */
  exercise: Exercise | undefined;
  mode: LiftMode;
  /** Oldest first. */
  sessions: LiftSession[];
}

/** The number a session is judged by, in its lift's mode; null when it has none. */
export function sessionValue(lift: Lift, s: LiftSession): number | null {
  if (lift.mode === 'weight') return s.e1rm;
  if (lift.mode === 'reps') return s.bestReps > 0 ? s.bestReps : null;
  return null;
}

/** Every exercise ever logged, with one entry per workout it appeared in. */
export function buildLifts(workouts: Workout[]): Lift[] {
  const lifts = new Map<string, Lift>();
  for (const w of byDate(workouts)) {
    const today = new Map<string, LiftSession>();
    for (const we of w.exercises ?? []) {
      const id = we.exerciseId || we.exercise?.id;
      const ticked = (we.sets ?? []).filter(s => s.completed);
      if (!id || ticked.length === 0) continue;

      let lift = lifts.get(id);
      if (!lift) {
        lift = { exerciseId: id, name: id, exercise: undefined, mode: 'none', sessions: [] };
        lifts.set(id, lift);
      }
      if (we.exercise) lift.exercise = we.exercise;

      // The same exercise twice in one workout is one session.
      let session = today.get(id);
      if (!session) {
        session = { workoutId: w.id, date: w.startTime, time: timeOf(w), e1rm: null, topWeight: 0, topReps: 0, bestReps: 0, sets: [], workingSets: 0 };
        today.set(id, session);
        lift.sessions.push(session);
      }
      for (const s of ticked) {
        const weight = s.weight || 0;
        const reps = s.reps || 0;
        session.sets.push({ weight, reps, warmup: !!s.isWarmup, seconds: s.seconds, distance: s.distance });
        if (s.isWarmup) continue;
        session.workingSets += 1;
        if (reps > session.bestReps) session.bestReps = reps;
        if (weight > 0 && reps > 0) {
          const e = estimate1RM(weight, reps);
          if (session.e1rm === null || e > session.e1rm || (e === session.e1rm && weight > session.topWeight)) {
            session.e1rm = e;
            session.topWeight = weight;
            session.topReps = reps;
          }
        }
      }
    }
  }

  for (const lift of lifts.values()) {
    for (const s of lift.sessions) if (s.e1rm !== null) s.e1rm = round1(s.e1rm);
    lift.mode = lift.sessions.some(s => s.e1rm !== null) ? 'weight'
      : lift.sessions.some(s => s.bestReps > 0) ? 'reps'
      : 'none';
    // Its name as last logged: a rename rewrites every saved copy, so that is the current one.
    lift.name = lift.exercise?.name ?? EXERCISE_MAP.get(lift.exerciseId)?.name ?? lift.exerciseId;
  }
  return Array.from(lifts.values());
}

/** The sessions that can be judged, oldest first. */
export function measured(lift: Lift): LiftSession[] {
  return lift.sessions.filter(s => sessionValue(lift, s) !== null);
}

function bestOf(lift: Lift, sessions: LiftSession[]): LiftSession | null {
  let best: LiftSession | null = null;
  for (const s of sessions) {
    // The earliest session to reach a value keeps it.
    if (!best || sessionValue(lift, s)! > sessionValue(lift, best)!) best = s;
  }
  return best;
}

export interface LiftProgress {
  lift: Lift;
  /** The session the lift is judged by in this period. */
  session: LiftSession;
  now: number;
  /** What it is measured against; null when the lift is new in this period. */
  before: number | null;
  diff: number | null;
  pct: number | null;
  /** The period holds the best this lift has ever been, beating an earlier best. */
  record: boolean;
  /** Sessions of this lift in the period. */
  sessions: number;
}

/**
 * One line per lift trained in the period.
 *
 * Week, month, 3 months, year: the best of the period against the best of
 * the equal stretch before it; when the lift wasn't trained then, against
 * the last session before that.
 *
 * All time: where the lift is now (its latest session) against its first.
 */
export function liftProgress(lifts: Lift[], p: Period): LiftProgress[] {
  const out: LiftProgress[] = [];
  const start = p.start.getTime();
  const end = p.end.getTime();
  for (const lift of lifts) {
    const all = measured(lift).filter(s => s.time < end);
    const inside = all.filter(s => s.time >= start);
    if (inside.length === 0) continue;

    let session: LiftSession;
    let before: number | null;
    let record = false;
    if (p.prevStart === null) {
      session = inside[inside.length - 1];
      before = inside.length > 1 ? sessionValue(lift, inside[0]) : null;
    } else {
      session = bestOf(lift, inside)!;
      const earlier = all.filter(s => s.time < start);
      const stretchBefore = earlier.filter(s => s.time >= p.prevStart!.getTime());
      const ref = bestOf(lift, stretchBefore) ?? earlier[earlier.length - 1] ?? null;
      before = ref ? sessionValue(lift, ref) : null;
      const earlierBest = bestOf(lift, earlier);
      record = !!earlierBest && sessionValue(lift, session)! > sessionValue(lift, earlierBest)!;
    }
    const now = sessionValue(lift, session)!;
    const c = changeFrom(now, before);
    out.push({ lift, session, now, before, diff: c.diff === null ? null : round1(c.diff), pct: c.pct, record, sessions: inside.length });
  }
  // The lifts trained most in the period first.
  return out.sort((a, b) =>
    b.sessions - a.sessions || b.lift.sessions.length - a.lift.sessions.length || a.lift.name.localeCompare(b.lift.name));
}

export interface StrengthSummary {
  /** Lifts with an estimated 1RM both now and before. */
  compared: number;
  /** Their average change, percent. */
  avgPct: number | null;
  up: number;
  same: number;
  down: number;
  records: number;
  /** Lifts with nothing earlier to measure against. */
  fresh: number;
}

export function strengthSummary(rows: LiftProgress[]): StrengthSummary {
  const s: StrengthSummary = { compared: 0, avgPct: null, up: 0, same: 0, down: 0, records: 0, fresh: 0 };
  let sum = 0;
  for (const r of rows) {
    if (r.record) s.records += 1;
    if (r.diff === null) { s.fresh += 1; continue; }
    // Only lifts measured by weight are summed up: reps are a different scale.
    if (r.lift.mode !== 'weight' || r.pct === null) continue;
    s.compared += 1;
    sum += r.pct;
    if (r.diff > 0) s.up += 1; else if (r.diff < 0) s.down += 1; else s.same += 1;
  }
  if (s.compared > 0) s.avgPct = sum / s.compared;
  return s;
}

/** The latest judged session at or before a moment: what the lift "was" then. */
export function sessionAsOf(lift: Lift, time: number): LiftSession | null {
  let found: LiftSession | null = null;
  for (const s of measured(lift)) {
    if (s.time <= time) found = s; else break;
  }
  return found;
}

export interface LiftSummary {
  latest: LiftSession;
  /** The judged session before the latest. */
  previous: LiftSession | null;
  best: LiftSession;
  first: LiftSession;
  /** Change from then to the latest session, for each stretch that has something to compare. */
  since: { label: string; from: LiftSession; diff: number; pct: number | null }[];
}

/** Everything the exercise page says about one lift; null when it has nothing to judge. */
export function liftSummary(lift: Lift, now = new Date()): LiftSummary | null {
  const all = measured(lift);
  if (all.length === 0) return null;
  const latest = all[all.length - 1];
  const value = (s: LiftSession) => sessionValue(lift, s)!;
  const since: LiftSummary['since'] = [];
  const add = (label: string, from: LiftSession | null) => {
    // A stretch is listed once: the same starting session under two labels says nothing new.
    if (!from || from === latest || since.some(x => x.from === from)) return;
    const c = changeFrom(value(latest), value(from));
    since.push({ label, from, diff: round1(c.diff!), pct: c.pct });
  };
  const today = startOfDay(now);
  add('4 weeks ago', sessionAsOf(lift, addDays(today, -28).getTime()));
  add('3 months ago', sessionAsOf(lift, addDays(today, -91).getTime()));
  add('1 year ago', sessionAsOf(lift, addDays(today, -365).getTime()));
  add('First session', all[0]);
  return { latest, previous: all.length > 1 ? all[all.length - 2] : null, best: bestOf(lift, all)!, first: all[0], since };
}

// ─── Weeks and months side by side ──────────────────────────────────────────

export type BucketUnit = 'week' | 'month' | 'quarter' | 'year';

export interface Bucket extends Totals {
  start: Date;
  end: Date;
  label: string;
  /** Still running: its numbers are not final. */
  current: boolean;
}

function bucketStart(d: Date, unit: BucketUnit, startOfWeek: 0 | 1): Date {
  const x = startOfDay(d);
  if (unit === 'week') return addDays(x, -((x.getDay() - startOfWeek + 7) % 7));
  if (unit === 'month') return new Date(x.getFullYear(), x.getMonth(), 1);
  if (unit === 'quarter') return new Date(x.getFullYear(), Math.floor(x.getMonth() / 3) * 3, 1);
  return new Date(x.getFullYear(), 0, 1);
}

function nextBucket(start: Date, unit: BucketUnit, n = 1): Date {
  if (unit === 'week') return addDays(start, 7 * n);
  if (unit === 'month') return new Date(start.getFullYear(), start.getMonth() + n, 1);
  if (unit === 'quarter') return new Date(start.getFullYear(), start.getMonth() + 3 * n, 1);
  return new Date(start.getFullYear() + n, 0, 1);
}

function bucketLabel(start: Date, unit: BucketUnit, spansYears: boolean): string {
  const yy = String(start.getFullYear()).slice(2);
  if (unit === 'week') return shortDate(start);
  if (unit === 'month') return spansYears ? `${MONTHS[start.getMonth()]} ${yy}` : MONTHS[start.getMonth()];
  if (unit === 'quarter') return `${MONTHS[start.getMonth()]}–${MONTHS[start.getMonth() + 2]} ${yy}`;
  return String(start.getFullYear());
}

/** The last `count` weeks (or months, quarters, years) up to the current one, oldest first. */
export function buckets(workouts: Workout[], unit: BucketUnit, count: number, startOfWeek: 0 | 1, now = new Date()): Bucket[] {
  const currentStart = bucketStart(now, unit, startOfWeek);
  const first = nextBucket(currentStart, unit, -(count - 1));
  const spansYears = first.getFullYear() !== currentStart.getFullYear();
  const out: Bucket[] = [];
  for (let i = 0, start = first; i < count; i++) {
    const end = nextBucket(start, unit);
    out.push({
      ...totalsBetween(workouts, start, end),
      start,
      end,
      label: bucketLabel(start, unit, spansYears),
      current: start.getTime() === currentStart.getTime(),
    });
    start = end;
  }
  return out;
}

/** How a period is laid out side by side: enough weeks or months to see it in context. */
export function bucketPlan(p: Period, startOfWeek: 0 | 1, now = new Date()): { unit: BucketUnit; count: number; title: string } {
  switch (p.key) {
    case 'week': return { unit: 'week', count: 8, title: 'Week by week' };
    case 'month': return { unit: 'week', count: 12, title: 'Week by week' };
    case 'quarter': return { unit: 'month', count: 6, title: 'Month by month' };
    case 'year': return { unit: 'month', count: 12, title: 'Month by month' };
  }
  // All time: months while there are few, then quarters, then years.
  const span = (unit: BucketUnit) => {
    let n = 1;
    for (let s = bucketStart(p.start, unit, startOfWeek); nextBucket(s, unit).getTime() <= now.getTime(); s = nextBucket(s, unit)) n++;
    return n;
  };
  const months = span('month');
  if (months <= 12) return { unit: 'month', count: Math.max(months, 2), title: 'Month by month' };
  const quarters = span('quarter');
  if (quarters <= 12) return { unit: 'quarter', count: quarters, title: 'Quarter by quarter' };
  return { unit: 'year', count: span('year'), title: 'Year by year' };
}

// ─── Days trained ───────────────────────────────────────────────────────────

export interface DayCell {
  date: Date;
  trained: boolean;
  /** After today: nothing to show yet. */
  future: boolean;
}

/** The last `weeks` weeks as columns of seven days (each starting on the week's first day), oldest first. */
export function trainingDays(workouts: Workout[], weeks: number, startOfWeek: 0 | 1, now = new Date()): DayCell[][] {
  const trained = new Set(workouts.map(w => startOfDay(new Date(w.startTime)).getTime()));
  const today = startOfDay(now).getTime();
  const first = addDays(bucketStart(now, 'week', startOfWeek), -7 * (weeks - 1));
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const date = addDays(first, w * 7 + d);
      return { date, trained: trained.has(date.getTime()), future: date.getTime() > today };
    }));
}

// ─── Sets for each muscle ───────────────────────────────────────────────────

/** Working sets by the muscle each exercise mainly trains. */
export function muscleSets(workouts: Workout[], start: Date, end: Date): Map<MuscleGroup, number> {
  const out = new Map<MuscleGroup, number>();
  for (const w of workouts) {
    if (!inRange(w, start, end)) continue;
    for (const we of w.exercises ?? []) {
      const n = (we.sets ?? []).filter(isWorkingSet).length;
      const exercise = we.exercise ?? EXERCISE_MAP.get(we.exerciseId);
      if (n === 0 || !exercise) continue;
      const m = muscleOf(exercise);
      out.set(m, (out.get(m) ?? 0) + n);
    }
  }
  return out;
}

export interface MuscleRow {
  key: string;
  label: string;
  /** A part of the group above it (Lats under Back). */
  part: boolean;
  sets: number;
  /** Sets in the equal stretch before; null for all time. */
  before: number | null;
}

/**
 * Sets per muscle for the period: Back, Shoulders and Legs as totals with
 * their parts under them. Muscles with nothing in either stretch still get a
 * row, so what is being skipped shows; Full body and Cardio only when used.
 */
export function muscleRows(workouts: Workout[], p: Period): MuscleRow[] {
  const now = muscleSets(workouts, p.start, p.end);
  const prev = p.prevStart ? muscleSets(workouts, p.prevStart, p.start) : null;
  const rows: MuscleRow[] = [];
  const count = (map: Map<MuscleGroup, number> | null, ms: MuscleGroup[]) =>
    map ? ms.reduce((n, m) => n + (map.get(m) ?? 0), 0) : null;
  const row = (key: string, label: string, ms: MuscleGroup[], part = false): MuscleRow =>
    ({ key, label, part, sets: count(now, ms)!, before: count(prev, ms) });

  const single = (m: MuscleGroup) => rows.push(row(m, MUSCLE_GROUP_LABELS[m], [m]));
  const group = (g: GroupPart) => {
    const parts = GROUP_MUSCLES[g];
    // Back and Shoulders also hold work filed under no one part (rotator cuff, old custom exercises).
    const general: MuscleGroup[] = g === 'legs' ? [] : [g];
    rows.push(row(g, BODY_PART_LABELS[g], [...general, ...parts]));
    for (const m of parts) rows.push(row(m, MUSCLE_GROUP_LABELS[m], [m], true));
    const other = row(`${g}-other`, 'Other', general, true);
    if (other.sets > 0 || (other.before ?? 0) > 0) rows.push(other);
  };

  single('chest');
  group('back');
  group('shoulders');
  single('biceps');
  single('triceps');
  single('forearms');
  group('legs');
  single('core');
  for (const m of ['full_body', 'cardio'] as MuscleGroup[]) {
    const r = row(m, MUSCLE_GROUP_LABELS[m], [m]);
    if (r.sets > 0 || (r.before ?? 0) > 0) rows.push(r);
  }
  return rows;
}

/** Is this muscle row a group total (Back, Shoulders, Legs)? */
export function isGroupRow(r: MuscleRow): boolean {
  return groupOf(r.key as MuscleGroup) === r.key;
}

// ─── Body weight ────────────────────────────────────────────────────────────

export interface WeightPoint {
  id: string;
  date: string;
  time: number;
  weight: number;
}

/** Weigh-ins, oldest first. */
export function weightSeries(measurements: BodyMeasurement[]): WeightPoint[] {
  return measurements
    .filter(m => typeof m.weight === 'number' && m.weight > 0 && !isNaN(new Date(m.date).getTime()))
    .map(m => ({ id: m.id, date: m.date, time: new Date(m.date).getTime(), weight: m.weight! }))
    .sort((a, b) => a.time - b.time);
}

export interface WeightChange {
  latest: WeightPoint | null;
  /** The weigh-in it is measured against: the last one before the period, else the first one in it. */
  from: WeightPoint | null;
  diff: number | null;
  /** The weigh-ins inside the period, with the one it is measured against in front. */
  points: WeightPoint[];
}

export function weightChange(series: WeightPoint[], p: Period): WeightChange {
  const latest = series[series.length - 1] ?? null;
  if (!latest) return { latest: null, from: null, diff: null, points: [] };
  // All time: every weigh-in, the first against the latest.
  if (p.prevStart === null) {
    const first = series.length > 1 ? series[0] : null;
    return { latest, from: first, diff: first ? round1(latest.weight - first.weight) : null, points: series };
  }
  const inside = series.filter(x => x.time >= p.start.getTime() && x.time < p.end.getTime());
  const earlier = series.filter(x => x.time < p.start.getTime());
  const from = earlier[earlier.length - 1] ?? (inside.length > 1 ? inside[0] : null);
  const useful = from && from !== latest && inside.length > 0;
  return {
    latest,
    from: useful ? from : null,
    diff: useful ? round1(latest.weight - from!.weight) : null,
    points: earlier.length > 0 && inside.length > 0 ? [earlier[earlier.length - 1], ...inside] : inside,
  };
}
