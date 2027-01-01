// Which muscles a lift helps, and how the week's sets are shared out between them.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXERCISES } from '../../src/data/exercises';
import type { Exercise, MuscleGroup, Workout } from '../../src/types';
import { helpersOf, muscleOf, musclesText } from '../../src/utils/bodyParts';
import { getWorkoutMuscleGroups } from '../../src/utils/helpers';
import { loadOf, mostWorked, workedLately } from '../../src/utils/worked';

const built = (id: string) => EXERCISES.find(e => e.id === id)!;
const saved = (id: string, name: string, primaryMuscle: MuscleGroup, secondaryMuscles: MuscleGroup[] = []): Exercise => ({ id, name, primaryMuscle, secondaryMuscles, category: 'other', force: 'push', isCustom: true });

test('a built-in lift helps what the library says', () => {
  for (const e of EXERCISES) assert.deepEqual(helpersOf(e), e.secondaryMuscles.filter(m => m !== muscleOf(e)), e.name);
  assert.ok(helpersOf(built('db-shoulder-press')).includes('triceps'));
});

test('an old copy that says only "shoulders" follows the library', () => {
  assert.deepEqual(helpersOf(saved('bb-bench-press', 'Incline Bench Press (Barbell)', 'chest', ['triceps', 'shoulders'])), ['triceps', 'front_delts']);
  assert.deepEqual(helpersOf(saved('db-shoulder-press', 'Dumbbell Shoulder Press', 'shoulders', ['triceps', 'traps'])), ['side_delts', 'triceps', 'traps']);
});

test('a built-in lift renamed into another helps what the new one does', () => {
  assert.deepEqual(helpersOf(saved('v-squat', 'Reverse Fly', 'shoulders', ['glutes'])), ['upper_back', 'traps']);
  assert.deepEqual(helpersOf(saved('bb-incline-press', 'Close Grip Bench Press', 'triceps', ['triceps', 'shoulders'])), ['chest', 'front_delts']);
  assert.deepEqual(helpersOf(saved('close-grip-bench', 'Bench Press', 'chest', ['chest', 'shoulders'])), ['triceps', 'front_delts']);
});

test('a lift of your own takes after the one it is named like', () => {
  assert.deepEqual(helpersOf(saved('c1', 'Seated Overhead Press', 'shoulders')), ['side_delts', 'triceps', 'traps']);
  assert.deepEqual(helpersOf(saved('c2', 'Chin Ups', 'back')), ['biceps', 'upper_back']);
  assert.deepEqual(helpersOf(saved('c3', 'Leg press calf raise', 'calves')), []);
  assert.deepEqual(helpersOf(saved('c4', 'Overhead triceps cable', 'triceps')), []);
  assert.deepEqual(helpersOf(saved('c5', 'Something odd', 'chest', ['biceps'])), ['biceps']);
});

const now = new Date(2026, 11, 31, 12);
const did = (daysAgo: number, lifts: [Exercise, number][]): Workout => {
  const t = new Date(2026, 11, 31 - daysAgo, 10).toISOString();
  const set = (i: number, more = {}) => ({ id: `${i}`, setNumber: i, weight: 20, reps: 8, completed: true, ...more });
  return { id: t, name: 'W', startTime: t, endTime: t, duration: 50, totalVolume: 0, totalSets: 0,
    exercises: lifts.map(([exercise, n], order) => ({ id: `${order}`, exerciseId: exercise.id, exercise, order, sets: [set(0, { isWarmup: true }), ...Array.from({ length: n }, (_, i) => set(i + 1)), set(99, { completed: false })] })) } as Workout;
};

test('main and helping sets are kept apart, and only this week counts', () => {
  const w = workedLately([
    did(20, [[built('tricep-pushdown'), 5]]),
    did(3, [[built('db-shoulder-press'), 3], [built('bb-bench-press'), 4], [built('tricep-pushdown'), 2]]),
  ], now);
  const tri = w.get('triceps')!;
  assert.deepEqual([tri.main, tri.helped, tri.helpedIn], [2, 7, ['Barbell Bench Press', 'Dumbbell Shoulder Press']]);
  assert.equal(loadOf(tri), 5.5);
  assert.deepEqual([w.get('front_delts')!.main, w.get('front_delts')!.helped], [3, 4]);
  assert.equal(w.get('rear_delts'), undefined);
  assert.equal(loadOf(undefined), 0);
});

test('the words, and what a whole workout is said to train', () => {
  assert.equal(musclesText(built('db-shoulder-press')), 'Front delts, helped by side delts, triceps and traps');
  assert.equal(musclesText(built('bb-curl')), 'Biceps, helped by forearms');
  assert.equal(musclesText(built('leg-extension')), 'Quads');
  const fly = saved('v-squat', 'Reverse Fly', 'shoulders', ['glutes']);
  assert.deepEqual(getWorkoutMuscleGroups(did(1, [[built('leg-extension'), 3], [fly, 3]])), ['quads', 'rear_delts', 'upper_back', 'traps']);
});

test('the hardest worked comes first, and old work is left out', () => {
  const w = workedLately([did(20, [[built('leg-extension'), 5]]), did(1, [[built('db-shoulder-press'), 3]])], now);
  assert.deepEqual(mostWorked(w).map(([z]) => z), ['front_delts', 'side_delts', 'triceps', 'traps']);
});

test('a muscle that only helped has never been mainly trained', () => {
  const t = workedLately([did(1, [[built('db-shoulder-press'), 3]])], now).get('triceps')!;
  assert.deepEqual([t.main, t.helped, t.last], [0, 3, null]);
});
