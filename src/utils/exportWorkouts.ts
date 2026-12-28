// What can be exported from the log, and the file it makes. Nothing here saves
// or sends anything: see export.ts for that.

import { Workout } from '../types';
import { addDays, bucketStart, byDate, longDate, MONTHS, shortDate } from './stats';

export function escapeCsv(val: string): string {
  if (val.includes(',') || val.includes('"') || val.includes('\n')) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

const two = (n: number) => String(n).padStart(2, '0');
/** "2026-12-03", by the phone's own clock. */
const dayTag = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const clock = (d: Date) => `${two(d.getHours())}:${two(d.getMinutes())}`;

export function exportWorkoutsCSV(workouts: Workout[]): string {
  // Strong app compatible format — one row per set
  // Duration is Strong's own column ("1h 5m"); without it a re-import gives every workout 0 minutes.
  const header = 'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE';
  const rows: string[] = [];
  workouts.forEach(w => {
    // The time on the clock, as Strong writes it: a workout belongs to the day it was done.
    const start = new Date(w.startTime);
    const date = `${dayTag(start)} ${clock(start)}:${two(start.getSeconds())}`;
    const mins = Math.max(0, Math.round(w.duration ?? 0));
    const duration = mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`;
    w.exercises.forEach(e => {
      const notes = [e.notes, e.nextNote].filter(Boolean).join('; ');
      // Only sets that were done; warm-ups are "W", as in Strong. Weights go out as logged,
      // so assisted lifts keep their minus sign.
      e.sets.filter(s => s.completed).forEach(s => {
        rows.push([
          date,
          escapeCsv(w.name),
          duration,
          escapeCsv(e.exercise.name),
          s.isWarmup ? 'W' : String(s.setNumber),
          String(s.weight || 0),
          s.reps > 0 ? String(s.reps) : '0',
          s.distance ? String(s.distance) : '0',
          s.seconds ? String(s.seconds) : '0',
          escapeCsv(notes),
          escapeCsv(w.notes ?? ''),
          s.rpe ? String(s.rpe) : '',
        ].join(','));
      });
    });
  });
  return [header, ...rows].join('\n');
}

export type ExportKind = 'session' | 'week' | 'month' | 'year' | 'all';

export const EXPORT_KINDS: { key: ExportKind; label: string }[] = [
  { key: 'session', label: 'Session' },
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
  { key: 'year', label: 'Year' },
  { key: 'all', label: 'All' },
];

/** One thing that can be exported: a session, or a stretch of time with sessions in it. */
export interface ExportChoice {
  key: string;
  title: string;
  detail: string;
  filename: string;
  /** Newest first. */
  workouts: Workout[];
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const ticked = (w: Workout) => w.exercises.reduce((n, e) => n + e.sets.filter(s => s.completed).length, 0);

/** A name as part of a file name: "Push Day (A)" is "push-day-a". */
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-$/, '');

/** "30 Nov to 6 Dec 2026": the year is said once, unless the week runs over New Year. */
function weekTitle(start: Date): string {
  const end = addDays(start, 6);
  return `${shortDate(start, start.getFullYear() !== end.getFullYear())} to ${shortDate(end, true)}`;
}

const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * Everything of one kind that can be exported, newest first. Calendar weeks,
 * months and years, and only those with a session in them: a session with no
 * ticked set has nothing to write and is left out.
 */
export function exportChoices(all: Workout[], kind: ExportKind, startOfWeek: 0 | 1): ExportChoice[] {
  const workouts = byDate(all).filter(w => ticked(w) > 0).reverse();
  if (workouts.length === 0) return [];

  if (kind === 'session') {
    const used = new Map<string, number>();
    return workouts.map(w => {
      const d = new Date(w.startTime);
      const name = ['gymapp', dayTag(d), slug(w.name)].filter(Boolean).join('-');
      const n = (used.get(name) ?? 0) + 1;
      used.set(name, n);
      return {
        key: w.id,
        title: w.name,
        detail: `${longDate(d)}, ${clock(d)} · ${plural(ticked(w), 'set')}`,
        filename: `${name}${n > 1 ? `-${n}` : ''}.csv`,
        workouts: [w],
      };
    });
  }

  const count = (ws: Workout[]) => `${plural(ws.length, 'session')} · ${plural(ws.reduce((n, w) => n + ticked(w), 0), 'set')}`;
  if (kind === 'all') {
    const first = new Date(workouts[workouts.length - 1].startTime);
    return [{
      key: 'all',
      title: `Everything since ${shortDate(first, true)}`,
      detail: count(workouts),
      filename: `gymapp-all-to-${dayTag(new Date(workouts[0].startTime))}.csv`,
      workouts,
    }];
  }

  const groups = new Map<number, Workout[]>();
  for (const w of workouts) {
    const d = new Date(w.startTime);
    const start = kind === 'year' ? new Date(d.getFullYear(), 0, 1) : bucketStart(d, kind, startOfWeek);
    const group = groups.get(start.getTime());
    if (group) group.push(w); else groups.set(start.getTime(), [w]);
  }
  return Array.from(groups, ([time, ws]) => {
    const start = new Date(time);
    const year = start.getFullYear();
    return {
      key: `${kind}-${time}`,
      title: kind === 'week' ? weekTitle(start) : kind === 'month' ? `${FULL_MONTHS[start.getMonth()]} ${year}` : String(year),
      detail: count(ws),
      filename: kind === 'week' ? `gymapp-week-${dayTag(start)}.csv`
        : kind === 'month' ? `gymapp-${year}-${two(start.getMonth() + 1)}-${MONTHS[start.getMonth()].toLowerCase()}.csv`
        : `gymapp-${year}.csv`,
      workouts: ws,
    };
  });
}
