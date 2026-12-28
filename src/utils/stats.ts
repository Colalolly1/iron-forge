// Progress, worked out from the saved workouts each time it is shown.
// Nothing here writes anything: the workouts are only read.

import { BodyMeasurement, Exercise, Workout } from '../types';
import { EXERCISE_MAP } from '../data/exercises';
import { countedWeight, estimate1RM, isAssisted } from './helpers';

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

function bestOf(lift: Lift, sessions: LiftSession[]): LiftSession | null {
  let best: LiftSession | null = null;
  for (const s of sessions) {
    // The earliest session to reach a value keeps it.
    if (!best || sessionValue(lift, s)! > sessionValue(lift, best)!) best = s;
  }
  return best;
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

// ─── Then and now ───────────────────────────────────────────────────────────

export interface LiftChange {
  lift: Lift;
  /** Its latest session in the period. */
  now: LiftSession;
  nowValue: number;
  /**
   * Where it was: its last session before the period; when it has none, its
   * first session inside the period. Null when it has had one session only.
   */
  then: LiftSession | null;
  thenValue: number | null;
  /** Now less then, to one decimal: the number the page shows. */
  diff: number | null;
  /** The line to draw: `then`, and every session of the period after it. */
  points: LiftSession[];
}

/**
 * One entry per lift trained in the period: where it was against where it is.
 * The same two numbers whether they are read as a row or drawn as a line.
 * In the order the change reads down a list: the biggest gain to the biggest
 * drop. Lifts with nothing to compare yet come last.
 */
export function liftChanges(lifts: Lift[], p: Period): LiftChange[] {
  const start = p.start.getTime();
  const end = p.end.getTime();
  const out: LiftChange[] = [];
  for (const lift of lifts) {
    const all = measured(lift).filter(s => s.time < end);
    const inside = all.filter(s => s.time >= start);
    if (inside.length === 0) continue;
    const earlier = all.filter(s => s.time < start);
    const before = earlier[earlier.length - 1] ?? null;
    const now = inside[inside.length - 1];
    const then = before ?? (inside.length > 1 ? inside[0] : null);
    const nowValue = sessionValue(lift, now)!;
    const thenValue = then ? sessionValue(lift, then)! : null;
    out.push({
      lift,
      now,
      nowValue,
      then,
      thenValue,
      diff: thenValue === null ? null : round1(nowValue - thenValue),
      points: before ? [before, ...inside] : inside,
    });
  }
  return out.sort((a, b) =>
    Number(a.diff === null) - Number(b.diff === null)
    || (b.diff ?? 0) - (a.diff ?? 0)
    || a.lift.name.localeCompare(b.lift.name));
}

export interface StrengthAnswer {
  /** Lifts with something earlier to measure against. */
  compared: number;
  up: number;
  same: number;
  down: number;
  /** Lifts on their first session. */
  fresh: number;
}

export function strengthAnswer(rows: LiftChange[]): StrengthAnswer {
  const a: StrengthAnswer = { compared: 0, up: 0, same: 0, down: 0, fresh: 0 };
  for (const r of rows) {
    if (r.diff === null) { a.fresh += 1; continue; }
    a.compared += 1;
    if (r.diff > 0) a.up += 1; else if (r.diff < 0) a.down += 1; else a.same += 1;
  }
  return a;
}

// ─── Weeks and months side by side ──────────────────────────────────────────

type BucketUnit = 'week' | 'month';

export interface Bucket {
  start: Date;
  end: Date;
  label: string;
  sessions: number;
  /** Still running: its number is not final. */
  current: boolean;
}

export function bucketStart(d: Date, unit: BucketUnit, startOfWeek: 0 | 1): Date {
  const x = startOfDay(d);
  if (unit === 'week') return addDays(x, -((x.getDay() - startOfWeek + 7) % 7));
  return new Date(x.getFullYear(), x.getMonth(), 1);
}

function nextBucket(start: Date, unit: BucketUnit, n = 1): Date {
  if (unit === 'week') return addDays(start, 7 * n);
  return new Date(start.getFullYear(), start.getMonth() + n, 1);
}

function bucketLabel(start: Date, unit: BucketUnit, spansYears: boolean): string {
  if (unit === 'week') return shortDate(start);
  // The year in full: "Oct 25" would read as a day.
  return spansYears ? `${MONTHS[start.getMonth()]} ${start.getFullYear()}` : MONTHS[start.getMonth()];
}

/** The last `count` weeks (or months) up to the current one, oldest first. */
export function buckets(workouts: Workout[], unit: BucketUnit, count: number, startOfWeek: 0 | 1, now = new Date()): Bucket[] {
  const currentStart = bucketStart(now, unit, startOfWeek);
  const first = nextBucket(currentStart, unit, -(count - 1));
  const spansYears = first.getFullYear() !== currentStart.getFullYear();
  const out: Bucket[] = [];
  for (let i = 0, start = first; i < count; i++) {
    const end = nextBucket(start, unit);
    out.push({
      start,
      end,
      label: bucketLabel(start, unit, spansYears),
      sessions: sessionsBetween(workouts, start, end),
      current: start.getTime() === currentStart.getTime(),
    });
    start = end;
  }
  return out;
}

// ─── Sessions a week ────────────────────────────────────────────────────────

export interface SessionBar {
  key: string;
  /** "2 Nov" for a week; "Nov" for a month, "Nov 2025" when the months run over two years. */
  label: string;
  /** Sessions in the week; for a month, its average a week. */
  value: number;
  /** Still running. */
  current: boolean;
}

export interface SessionWeeks {
  unit: 'week' | 'month';
  /** Oldest first, ending with the week (or month) now running. */
  bars: SessionBar[];
  /** Sessions in the calendar week now running. */
  thisWeek: number;
  /** Bars that reached the goal. */
  hit: number;
  /** Sessions a week over everything shown. */
  average: number;
}

/** More weeks than this are shown as months. */
const MAX_WEEK_BARS = 16;
const MAX_MONTH_BARS = 24;

/**
 * Sessions week by week, to be read against a weekly goal. Calendar weeks,
 * the same ones the home screen counts: the last 4 for a week, 5 for a
 * month, 13 for three months; for all time every week since the first
 * workout, or months once there are too many weeks to draw. It never starts
 * before the week of the first workout: a week with no log yet was not missed.
 */
export function sessionWeeks(workouts: Workout[], p: Period, goal: number, startOfWeek: 0 | 1, now = new Date()): SessionWeeks {
  const thisWeekStart = bucketStart(now, 'week', startOfWeek);
  const first = byDate(workouts)[0];
  const firstDay = first ? startOfDay(new Date(first.startTime)) : startOfDay(now);
  /** Weeks the log covers, counting the one with the first workout and the one now running. */
  const logged = Math.max(1,
    Math.round((thisWeekStart.getTime() - bucketStart(firstDay, 'week', startOfWeek).getTime()) / (7 * DAY_MS)) + 1);
  const asked = p.key === 'week' ? 4
    : p.key === 'month' ? 5
    : p.key === 'quarter' ? 13
    : p.key === 'year' ? 53
    : logged;
  const weeks = Math.min(asked, logged);
  const thisWeek = sessionsBetween(workouts, thisWeekStart, addDays(thisWeekStart, 7));

  if (weeks <= MAX_WEEK_BARS) {
    const bars = buckets(workouts, 'week', weeks, startOfWeek, now)
      .map(b => ({ key: String(b.start.getTime()), label: b.label, value: b.sessions, current: b.current }));
    const total = bars.reduce((n, b) => n + b.value, 0);
    return { unit: 'week', bars, thisWeek, hit: bars.filter(b => b.value >= goal).length, average: total / bars.length };
  }

  // Months: each as its sessions a week, so the same goal still reads across them.
  const from = p.key === 'all' ? firstDay : new Date(Math.max(p.start.getTime(), firstDay.getTime()));
  const thisMonth = bucketStart(now, 'month', startOfWeek);
  const monthsBack = (thisMonth.getFullYear() - from.getFullYear()) * 12 + thisMonth.getMonth() - from.getMonth() + 1;
  const count = Math.min(MAX_MONTH_BARS, Math.max(2, monthsBack));
  const today = addDays(startOfDay(now), 1);
  let sessions = 0;
  let days = 0;
  const bars = buckets(workouts, 'month', count, startOfWeek, now).map(b => {
    // Only the days the log covers: from the first workout, up to today.
    const covered = Math.round(
      (Math.min(b.end.getTime(), today.getTime()) - Math.max(b.start.getTime(), firstDay.getTime())) / DAY_MS);
    const span = Math.max(7, covered);
    sessions += b.sessions;
    days += Math.max(0, covered);
    return { key: String(b.start.getTime()), label: b.label, value: round1(b.sessions / (span / 7)), current: b.current };
  });
  return {
    unit: 'month',
    bars,
    thisWeek,
    hit: bars.filter(b => b.value >= goal).length,
    average: sessions / (Math.max(7, days) / 7),
  };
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
  if (p.key === 'all') {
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
