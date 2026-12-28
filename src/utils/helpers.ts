import { Workout, WorkoutSet, MuscleGroup } from '../types';
import { Colors } from '../theme/colors';
import { groupOf, muscleOf } from './bodyParts';

export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}

/**
 * The most one saved value may hold. On Android a value much past 2 MB is
 * written without complaint but can't be read back, which would lock the log.
 */
export const SAFE_VALUE_BYTES = 1800000;

/** Size of a string once stored as UTF-8. */
export function utf8Length(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      const d = s.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) { n += 4; i++; } else n += 3;
    } else n += 3;
  }
  return n;
}

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.floor(minutes % 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function formatWeight(weight: number, unit: 'kg' | 'lbs' = 'lbs'): string {
  if (weight === 0) return 'BW';
  return `${weight}${unit}`;
}

export function formatNumber(n: number): string {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return n.toFixed(0);
}

export function calculateVolume(sets: WorkoutSet[]): number {
  return sets
    .filter(s => s.completed && !s.isWarmup)
    .reduce((sum, s) => sum + Math.abs(s.weight) * s.reps, 0);
}

/** Reps past this add nothing to a one-rep-max estimate: it stops being reliable. */
export const E1RM_REP_CAP = 12;

/** True for a lift whose machine or band takes weight off you, e.g. Assisted Pull-Up. */
export function isAssisted(exerciseId: string | undefined, name: string | undefined): boolean {
  return /\bassist/i.test(`${exerciseId ?? ''} ${name ?? ''}`);
}

/**
 * The weight a set counts for. On an assisted lift the number is help, logged
 * by some with the minus and by some without; it always counts as a minus.
 */
export function countedWeight(weight: number, assisted: boolean): number {
  return assisted && weight > 0 ? -weight : weight;
}

/**
 * Estimated one-rep max (Epley): the one formula used for records, charts and
 * tables, so they always agree. A single rep is the weight itself. A minus
 * weight is help, and stays as it is: less help is better, and multiplying it
 * by the reps would make every extra rep look like a step back.
 */
export function estimate1RM(weight: number, reps: number): number {
  if (reps <= 0) return 0;
  if (weight < 0) return weight;
  if (reps === 1) return weight;
  return weight * (1 + Math.min(reps, E1RM_REP_CAP) / 30);
}

export function calculateE1RM(weight: number, reps: number): number {
  return Math.round(estimate1RM(weight, reps) * 10) / 10;
}

export function getMuscleGroupColor(muscle: MuscleGroup): string {
  const map: Partial<Record<MuscleGroup, string>> = {
    chest: Colors.chest,
    back: Colors.back,
    shoulders: Colors.shoulders,
    front_delts: Colors.shoulders,
    side_delts: Colors.shoulders,
    rear_delts: Colors.shoulders,
    biceps: Colors.arms,
    triceps: Colors.arms,
    forearms: Colors.arms,
    quads: Colors.legs,
    hamstrings: Colors.legs,
    glutes: Colors.legs,
    adductors: Colors.legs,
    abductors: Colors.legs,
    calves: Colors.legs,
    core: Colors.core,
    traps: Colors.back,
    lats: Colors.back,
    upper_back: Colors.back,
    lower_back: Colors.back,
    full_body: Colors.fullBody,
    cardio: Colors.cardio,
  };
  return map[muscle] ?? Colors.primary;
}

export function getRelativeTime(dateStr: string): string {
  const now = new Date();
  const date = new Date(dateStr);
  const diff = now.getTime() - date.getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  if (days < 30) return `${Math.floor(days / 7)}w ago`;
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function getWeekday(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-GB', { weekday: 'short' });
}

export function isSameDay(d1: string, d2: string): boolean {
  const a = new Date(d1);
  const b = new Date(d2);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function getWorkoutMuscleGroups(workout: Workout): MuscleGroup[] {
  // What each exercise mainly trains first, then the muscles that only assist.
  const muscles = new Set<MuscleGroup>();
  workout.exercises.forEach(e => muscles.add(muscleOf(e.exercise)));
  workout.exercises.forEach(e => (e.exercise.secondaryMuscles ?? []).forEach(m => muscles.add(m)));
  // "Back" or "Shoulders" on its own says nothing once one of its parts is listed.
  const all = Array.from(muscles);
  return all.filter(m => !((m === 'back' || m === 'shoulders') && all.some(o => o !== m && groupOf(o) === m)));
}

export function plateCalculator(
  targetWeight: number,
  barWeight: number = 45,
  unit: 'lbs' | 'kg' = 'lbs'
): number[] {
  const availablePlates =
    unit === 'lbs'
      ? [45, 35, 25, 10, 5, 2.5]
      : [25, 20, 15, 10, 5, 2.5, 1.25];

  const perSide = (targetWeight - barWeight) / 2;
  if (perSide <= 0) return [];

  const plates: number[] = [];
  let remaining = perSide;

  for (const plate of availablePlates) {
    while (remaining >= plate) {
      plates.push(plate);
      remaining -= plate;
    }
  }

  return plates;
}
