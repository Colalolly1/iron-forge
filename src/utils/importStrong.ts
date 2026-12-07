import { Exercise } from '../types';
import { getAllExercises, registerCustomExercises } from '../data/exercises';
import {
  addImportedWorkouts,
  getCustomExercises,
  getProfile,
  getWorkouts,
  ImportSnapshot,
  restoreImportSnapshot,
} from './storage';
import { planStrongImport, StrongPlan } from './strongImport';

export type { StrongPlan } from './strongImport';
export type { ImportSnapshot } from './storage';
export { describePlan, describeMapping, describeNothing, describeDone, describeTooBig } from './strongImport';

/**
 * Importing from Strong happens in two steps, so nothing is saved until the
 * user has seen what will happen: plan (reads the file, saves nothing), then
 * apply. Undo puts everything back as it was before the import.
 */
export async function planImportFromStrong(csv: string): Promise<StrongPlan> {
  registerCustomExercises(await getCustomExercises());
  const [existing, profile] = await Promise.all([getWorkouts(), getProfile()]);
  return planStrongImport({ csv, existing, exercises: getAllExercises(), weightUnit: profile.weightUnit });
}

export async function applyImportFromStrong(plan: StrongPlan): Promise<ImportSnapshot> {
  const snapshot = await addImportedWorkouts(plan.toAdd, plan.newExercises);
  registerCustomExercises(await getCustomExercises());
  return snapshot;
}

export async function undoImportFromStrong(snapshot: ImportSnapshot): Promise<void> {
  await restoreImportSnapshot(snapshot);
  registerCustomExercises(await getCustomExercises());
}

// ─── Used by the template import ────────────────────────────

export function fuzzyMatchExercise(name: string): Exercise | null {
  const lower = name.toLowerCase().trim();

  // Exact name match first
  for (const ex of getAllExercises()) {
    if (ex.name.toLowerCase() === lower) return ex;
  }

  // Partial match
  for (const ex of getAllExercises()) {
    if (ex.name.toLowerCase().includes(lower) || lower.includes(ex.name.toLowerCase())) {
      return ex;
    }
  }

  // Word overlap match (at least 2 words match)
  const words = lower.split(/\s+/);
  let bestMatch: Exercise | null = null;
  let bestScore = 0;
  for (const ex of getAllExercises()) {
    const exWords = ex.name.toLowerCase().split(/\s+/);
    const score = words.filter(w => exWords.some(ew => ew.includes(w) || w.includes(ew))).length;
    if (score > bestScore && score >= 2) {
      bestScore = score;
      bestMatch = ex;
    }
  }

  return bestMatch;
}

export function createCustomExerciseFromName(name: string): Exercise {
  return {
    id: `import-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name,
    primaryMuscle: 'full_body',
    secondaryMuscles: [],
    category: 'other',
    force: 'compound',
    isCustom: true,
  };
}
