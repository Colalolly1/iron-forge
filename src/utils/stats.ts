// Progress, worked out from the saved workouts each time it is shown.
// Nothing here writes anything: the workouts are only read.

import { BodyMeasurement, Exercise, Workout } from '../types';
import { EXERCISE_MAP } from '../data/exercises';
import { countedWeight, estimate1RM, isAssisted } from './helpers';

// ─── Dates ──────────────────────────────────────────────────────────────────
// Local days throughout: a workout at 11pm belongs to that evening.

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
  /** First day in it. All time runs from the first workout. */
  start: Date;
  /** The end of today. */
  end: Date;
}

/**
 * The last 7, 30, 90 or 365 days up to and including today, or everything.
 * Rolling stretches, not calendar ones: on a Monday "this week" would be
 * nearly empty and say nothing.
 */
export function periodFor(key: RangeKey, workouts: Workout[], now = new Date()): Period {
  const end = addDays(startOfDay(now), 1);
  const days = RANGES.find(r => r.key === key)?.days;
  if (days) return { key, start: addDays(end, -days), end };
  const first = byDate(workouts)[0];
  return { key: 'all', start: first ? startOfDay(new Date(first.startTime)) : startOfDay(now), end };
}

const inRange = (w: Workout, start: Date, end: Date) => timeOf(w) >= start.getTime() && timeOf(w) < end.getTime();

/** Workouts started from `start` up to, not including, `end`. */
export function sessionsBetween(workouts: Workout[], start: Date, end: Date): number {
  return workouts.reduce((n, w) => n + (inRange(w, start, end) ? 1 : 0), 0);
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
  /**
   * The heaviest working set, counting help as a minus: -20 beats -27, and 0
   * is no help at all. Most reps at that weight. What counts for an assisted lift.
   */
  topLoad: number | null;
  topLoadReps: number;
  /** Ticked sets in the order they were done, warm-ups included. */
  sets: LiftSet[];
  workingSets: number;
}

/**
 * How a lift's progress is measured: by estimated 1RM once any set has had
 * weight on it, by the help used when it is an assisted lift, by reps when it
 * has never had either (push-ups), not at all for timed work.
 */
export type LiftMode = 'weight' | 'assisted' | 'reps' | 'none';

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
  if (lift.mode === 'assisted') return s.topLoad;
  if (lift.mode === 'reps') return s.bestReps > 0 ? s.bestReps : null;
  return null;
}

/**
 * Assisted by name, once any help has been logged; or by its numbers, when a
 * plain lift is logged with minus weights. One stray minus among ordinary
 * sessions is a slip of the key, not an assisted lift.
 */
function measuredByHelp(lift: Lift): boolean {
  const worked = (test: (weight: number) => boolean) =>
    lift.sessions.filter(s => s.sets.some(x => !x.warmup && x.reps > 0 && test(x.weight))).length;
  const minus = worked(w => w < 0);
  const plus = worked(w => w > 0);
  if (isAssisted(lift.exerciseId, lift.name)) return minus + plus > 0;
  return minus >= 2 || (minus === 1 && plus + worked(w => w === 0) === 0);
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
        session = { workoutId: w.id, date: w.startTime, time: timeOf(w), e1rm: null, topWeight: 0, topReps: 0, bestReps: 0, topLoad: null, topLoadReps: 0, sets: [], workingSets: 0 };
        today.set(id, session);
        lift.sessions.push(session);
      }
      const assisted = isAssisted(id, we.exercise?.name ?? EXERCISE_MAP.get(id)?.name);
      for (const s of ticked) {
        const weight = s.weight || 0;
        const reps = s.reps || 0;
        session.sets.push({ weight, reps, warmup: !!s.isWarmup, seconds: s.seconds, distance: s.distance });
        if (s.isWarmup) continue;
        session.workingSets += 1;
        if (reps > session.bestReps) session.bestReps = reps;
        const load = countedWeight(weight, assisted);
        if (reps > 0 && (session.topLoad === null || load > session.topLoad || (load === session.topLoad && reps > session.topLoadReps))) {
          session.topLoad = load;
          session.topLoadReps = reps;
        }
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
    // Its name as last logged: a rename rewrites every saved copy, so that is the current one.
    lift.name = lift.exercise?.name ?? EXERCISE_MAP.get(lift.exerciseId)?.name ?? lift.exerciseId;
    lift.mode = measuredByHelp(lift) ? 'assisted'
      : lift.sessions.some(s => s.e1rm !== null) ? 'weight'
      : lift.sessions.some(s => s.bestReps > 0) ? 'reps'
      : 'none';
  }
  return Array.from(lifts.values());
}

/** The sessions that can be judged, oldest first. */
export function measured(lift: Lift): LiftSession[] {
  return lift.sessions.filter(s => sessionValue(lift, s) !== null);
}

/** The session with its best value ever. */
export function bestSession(lift: Lift): LiftSession | null {
  let best: LiftSession | null = null;
  for (const s of measured(lift)) {
    // The earliest session to reach a value keeps it.
    if (!best || sessionValue(lift, s)! > sessionValue(lift, best)!) best = s;
  }
  return best;
}

export interface LiftSummary {
  latest: LiftSession;
  /** The judged session before the latest. */
  previous: LiftSession | null;
  best: LiftSession;
  first: LiftSession;
}

/** Everything the exercise page says about one lift; null when it has nothing to judge. */
export function liftSummary(lift: Lift): LiftSummary | null {
  const all = measured(lift);
  if (all.length === 0) return null;
  const latest = all[all.length - 1];
  return { latest, previous: all.length > 1 ? all[all.length - 2] : null, best: bestSession(lift)!, first: all[0] };
}

// ─── Weeks and months ───────────────────────────────────────────────────────

/** The first day of the calendar week or month a day falls in. */
export function bucketStart(d: Date, unit: 'week' | 'month', startOfWeek: 0 | 1): Date {
  const x = startOfDay(d);
  if (unit === 'week') return addDays(x, -((x.getDay() - startOfWeek + 7) % 7));
  return new Date(x.getFullYear(), x.getMonth(), 1);
}

/** Sessions in the calendar week now running, the same week the home screen counts. */
export function sessionsThisWeek(workouts: Workout[], startOfWeek: 0 | 1, now = new Date()): number {
  const start = bucketStart(now, 'week', startOfWeek);
  return sessionsBetween(workouts, start, addDays(start, 7));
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
