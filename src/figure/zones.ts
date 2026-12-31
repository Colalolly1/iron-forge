// Which muscles are striped on the figure, from what the library says an exercise trains.

import { Exercise, MuscleGroup } from '../types';
import { Zone } from './draw';
import type { Move } from './move';

const ZONES: Partial<Record<MuscleGroup, Zone[]>> = {
  back: ['lats', 'upper_back'],
  shoulders: ['front_delts', 'side_delts', 'rear_delts'],
  full_body: [],
  cardio: [],
};

export const zonesOf = (m: MuscleGroup): Zone[] => ZONES[m] ?? [m as Zone];

export function zonesFor(e: Pick<Exercise, 'primaryMuscle' | 'secondaryMuscles'>, m?: Pick<Move, 'works'>): { main: Zone[]; also: Zone[] } {
  const main = m?.works ? [m.works.zone] : zonesOf(e.primaryMuscle);
  return { main, also: (e.secondaryMuscles ?? []).flatMap(zonesOf).filter(z => !main.includes(z)) };
}
