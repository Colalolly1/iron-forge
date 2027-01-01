// What each muscle has had lately: the sets that were mainly for it, and the ones it only helped in.

import type { Zone } from '../figure/draw';
import { zonesOf } from '../figure/zones';
import type { Workout } from '../types';
import { helpersOf, muscleOf } from './bodyParts';
import { addDays, startOfDay } from './stats';

export interface Worked {
  /** Sets of lifts that mainly train it. */
  main: number;
  /** Sets of lifts where it only helps. */
  helped: number;
  /** The lifts it helped in, most sets first. */
  helpedIn: string[];
  /** When it was last mainly trained, however long ago. */
  last: number | null;
}

/** The muscles worked at all lately, the hardest worked first. */
export const mostWorked = (worked: Map<Zone, Worked>): [Zone, Worked][] =>
  [...worked].filter(([, w]) => loadOf(w) > 0).sort((a, b) => loadOf(b[1]) - loadOf(a[1]));

export function workedLately(workouts: Workout[], now: Date, days = 7): Map<Zone, Worked> {
  const sums = new Map<Zone, { main: number; last: number | null; help: Map<string, number> }>();
  const of = (z: Zone) => { if (!sums.has(z)) sums.set(z, { main: 0, last: null, help: new Map() }); return sums.get(z)!; };
  const since = addDays(startOfDay(now), 1 - days).getTime();
  for (const w of workouts) {
    const time = Date.parse(w.startTime);
    for (const we of w.exercises ?? []) {
      const sets = (we.sets ?? []).filter(s => s.completed && !s.isWarmup).length;
      if (!sets || !we.exercise) continue;
      const main = new Set(zonesOf(muscleOf(we.exercise)));
      for (const z of main) {
        const x = of(z);
        x.last = Math.max(x.last ?? 0, time);
        if (time >= since) x.main += sets;
      }
      if (time < since) continue;
      for (const z of new Set(helpersOf(we.exercise).flatMap(zonesOf))) {
        if (main.has(z)) continue;
        const { help } = of(z);
        help.set(we.exercise.name, (help.get(we.exercise.name) ?? 0) + sets);
      }
    }
  }
  return new Map([...sums].map(([z, { main, last, help }]) => {
    const by = [...help].sort((a, b) => b[1] - a[1]);
    return [z, { main, last, helped: by.reduce((n, [, k]) => n + k, 0), helpedIn: by.map(([name]) => name) }];
  }));
}

/** How hard it was worked in all: helping counts half. */
export const loadOf = (w?: Worked): number => (w ? w.main + w.helped / 2 : 0);

/** 0 cold to 4 white hot. */
export const HEAT_STEPS = [0, 0.5, 4, 8, 12];
export const heatOf = (sets: number): number => HEAT_STEPS.filter(s => sets >= s).length - 1;
