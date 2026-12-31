import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Workout,
  WorkoutTemplate,
  PersonalRecord,
  BodyMeasurement,
  UserProfile,
  Exercise,
} from '../types';
import { Part, PARTS, SHARED_SETTINGS } from '../sync/records';
import { countedWeight, estimate1RM, isAssisted, SAFE_VALUE_BYTES, utf8Length } from './helpers';

const KEYS = {
  WORKOUTS: '@ironforge/workouts',
  TEMPLATES: '@ironforge/templates',
  PLAN: '@ironforge/plan',
  PRS: '@ironforge/prs',
  MEASUREMENTS: '@ironforge/measurements',
  PROFILE: '@ironforge/profile',
  ACTIVE_WORKOUT: '@ironforge/active_workout',
  CUSTOM_EXERCISES: '@ironforge/custom_exercises',
  EXERCISE_NOTES: '@ironforge/exercise_notes',
  EXERCISE_REST_TIMERS: '@ironforge/exercise_rest_timers',
} as const;

/**
 * Linking with the PC, kept apart from KEYS so that it is never part of a
 * backup file: it belongs to this phone, and holds the key to the PC.
 */
export const SYNC_KEYS = {
  LINK: '@ironforge/sync_link',
  AGREED: '@ironforge/sync_agreed',
  TOUCHED: '@ironforge/sync_touched',
} as const;

// ─── One change at a time ───────────────────────────────────
// Saving is read, change, write. Two at once would each write back what they
// read, and the second would undo the first, so every change waits its turn.
// A job must not start another through here: it would wait for itself.

let queue: Promise<unknown> = Promise.resolve();
export function exclusive<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job);
  queue = run.catch(() => {});
  return run;
}

type Listener = () => void;
const listeners = new Set<Listener>();
/** Called after something the PC should hear about is saved here. */
export function onSaved(fn: Listener): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/**
 * Notes when a record was changed on this phone, for the rare time it was
 * changed on the PC as well and the later one has to win. Never stops a save.
 */
async function touched(...keys: string[]): Promise<void> {
  try {
    if (await AsyncStorage.getItem(SYNC_KEYS.LINK)) {
      const at = (await getJSONOrNull<Record<string, number>>(SYNC_KEYS.TOUCHED)) ?? {};
      for (const k of keys) at[k] = Date.now();
      await setJSON(SYNC_KEYS.TOUCHED, at);
    }
  } catch {}
  listeners.forEach(fn => fn());
}

// ─── Generic helpers ────────────────────────────────────────

// A value that is stored but can't be read throws instead of looking empty,
// so a read-modify-write never saves over data it couldn't read.
async function getJSON<T>(key: string): Promise<T | null> {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    const name = key.replace('@ironforge/', '').replace(/_/g, ' ');
    throw new Error(`Couldn't read your saved ${name}. Nothing was changed.`);
  }
}

// For values where falling back to a default is safe (profile, PRs, the active workout).
async function getJSONOrNull<T>(key: string): Promise<T | null> {
  try {
    return await getJSON<T>(key);
  } catch {
    return null;
  }
}

async function setJSON(key: string, data: unknown): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(data));
}

function timeOf(w: Workout): number {
  const t = Date.parse(w.startTime);
  return Number.isFinite(t) ? t : 0;
}
const byNewestFirst = (a: Workout, b: Workout) => timeOf(b) - timeOf(a);

// ─── Workouts ────────────────────────────────────────────────

// ─── Weekly plan overrides ───────────────────────────────────
// Keyed by local date "YYYY-MM-DD". Value is a template id, or "rest" to
// clear a day that the weekly pattern would otherwise fill.
export async function getPlanOverrides(): Promise<Record<string, string>> {
  return (await getJSON<Record<string, string>>(KEYS.PLAN)) ?? {};
}

export function setPlanOverride(dateKey: string, value: string | null): Promise<void> {
  return exclusive(async () => {
    const all = await getPlanOverrides();
    if (value === null) delete all[dateKey];
    else all[dateKey] = value;
    await setJSON(KEYS.PLAN, all);
    await touched(`plan/${dateKey}`);
  });
}

export async function getWorkouts(): Promise<Workout[]> {
  const workouts = await getJSON<Workout[]>(KEYS.WORKOUTS);
  if (workouts !== null && !Array.isArray(workouts)) {
    throw new Error("Couldn't read your saved workouts. Nothing was changed.");
  }
  return workouts ?? [];
}

export function saveWorkout(workout: Workout): Promise<void> {
  return exclusive(async () => {
    const workouts = await getWorkouts();
    const idx = workouts.findIndex(w => w.id === workout.id);
    if (idx >= 0) {
      workouts[idx] = workout;
    } else {
      workouts.unshift(workout);
    }
    await setJSON(KEYS.WORKOUTS, workouts);
    await touched(`workout/${workout.id}`);
  });
}

export function deleteWorkout(id: string): Promise<void> {
  return exclusive(async () => {
    const workouts = await getWorkouts();
    await setJSON(KEYS.WORKOUTS, workouts.filter(w => w.id !== id));
    // Rebuild PRs so deleted workout's records don't linger
    await rebuildPRs();
    await touched(`workout/${id}`);
  });
}

// ─── Active Workout ──────────────────────────────────────────

export async function getActiveWorkout(): Promise<Workout | null> {
  return getJSONOrNull<Workout>(KEYS.ACTIVE_WORKOUT);
}

export async function saveActiveWorkout(workout: Workout | null): Promise<void> {
  if (workout) {
    await setJSON(KEYS.ACTIVE_WORKOUT, workout);
  } else {
    await AsyncStorage.removeItem(KEYS.ACTIVE_WORKOUT);
  }
}

// ─── Templates ───────────────────────────────────────────────

export async function getTemplates(): Promise<WorkoutTemplate[]> {
  return (await getJSON<WorkoutTemplate[]>(KEYS.TEMPLATES)) ?? [];
}

export function saveTemplate(template: WorkoutTemplate): Promise<void> {
  return exclusive(async () => {
    const templates = await getTemplates();
    const idx = templates.findIndex(t => t.id === template.id);
    if (idx >= 0) {
      templates[idx] = template;
    } else {
      templates.unshift(template);
    }
    await setJSON(KEYS.TEMPLATES, templates);
    await touched(`template/${template.id}`);
  });
}

export function deleteTemplate(id: string): Promise<void> {
  return exclusive(async () => {
    const templates = await getTemplates();
    await setJSON(KEYS.TEMPLATES, templates.filter(t => t.id !== id));
    await touched(`template/${id}`);
  });
}

// ─── Personal Records ────────────────────────────────────────

export async function getPRs(): Promise<PersonalRecord[]> {
  const all = (await getJSONOrNull<PersonalRecord[]>(KEYS.PRS)) ?? [];
  // Migrate: only keep E1RM PRs (legacy weight/volume PRs from old system are dropped)
  const filtered = all.filter(p => p.type === 'one_rep_max');
  if (filtered.length !== all.length) {
    await setJSON(KEYS.PRS, filtered);
  }
  return filtered;
}

export function savePR(pr: PersonalRecord): Promise<void> {
  return exclusive(async () => {
    const prs = await getPRs();
    prs.unshift(pr);
    await setJSON(KEYS.PRS, prs);
  });
}

/**
 * What a saved record is worth, measured the way everything is measured now.
 * Earlier versions counted a single rep as 3% over the weight lifted; working
 * the record out again from the set it was saved with puts old records and
 * new sets on the same footing. The saved record itself is left as it is.
 */
function recordValue(p: PersonalRecord): number {
  return p.setWeight !== undefined && p.setReps !== undefined && p.setReps > 0
    ? estimate1RM(countedWeight(p.setWeight, isAssisted(p.exerciseId, p.exerciseName)), p.setReps)
    : p.value;
}

export function checkAndSavePRs(workout: Workout): Promise<PersonalRecord[]> {
  return exclusive(async () => {
    const existingPRs = await getPRs();
    const newPRs: PersonalRecord[] = [];

    for (const we of workout.exercises) {
      // Find the best estimated 1RM across ALL completed sets for this exercise in this workout
      let bestE1RMThisWorkout = 0;
      let bestSetWeight = 0;
      let bestSetReps = 0;

      let hasAnyCompletedSet = false;
      const assisted = isAssisted(we.exerciseId, we.exercise?.name);
      for (const set of we.sets) {
        if (!set.completed || set.isWarmup || set.weight === 0 || set.reps <= 0) continue;
        hasAnyCompletedSet = true;

        // Works for negative weights too (assisted exercises):
        // less assistance is a higher (less negative) value = better PR.
        const weight = countedWeight(set.weight, assisted);
        const e1rm = estimate1RM(weight, set.reps);

        // For first set or if this is a new best (more positive / less negative)
        if (!bestSetWeight && bestSetReps === 0) {
          bestE1RMThisWorkout = e1rm;
          bestSetWeight = weight;
          bestSetReps = set.reps;
        } else if (e1rm > bestE1RMThisWorkout) {
          bestE1RMThisWorkout = e1rm;
          bestSetWeight = weight;
          bestSetReps = set.reps;
        }
      }

      if (!hasAnyCompletedSet) continue;

      // Compare against existing best E1RM for this exercise
      const bestExisting = existingPRs
        .filter(p => p.exerciseId === we.exerciseId && p.type === 'one_rep_max')
        .sort((a, b) => recordValue(b) - recordValue(a))[0];

      if (!bestExisting || bestE1RMThisWorkout > recordValue(bestExisting)) {
        const pr: PersonalRecord = {
          id: `${we.exerciseId}-e1rm-${Date.now()}`,
          exerciseId: we.exerciseId,
          exerciseName: we.exercise?.name,
          type: 'one_rep_max',
          value: Math.round(bestE1RMThisWorkout * 10) / 10,
          date: workout.startTime,
          workoutId: workout.id,
          previousValue: bestExisting ? Math.round(recordValue(bestExisting) * 10) / 10 : undefined,
          setWeight: bestSetWeight,
          setReps: bestSetReps,
        };
        newPRs.push(pr);
      }
    }

    // Save all new PRs (replace old PRs for same exercise+type)
    if (newPRs.length > 0) {
      // Remove old E1RM PRs for exercises that just got new ones
      const newPRExerciseIds = new Set(newPRs.map(p => p.exerciseId));
      const filtered = existingPRs.filter(p =>
        !(p.type === 'one_rep_max' && newPRExerciseIds.has(p.exerciseId))
      );
      await setJSON(KEYS.PRS, [...newPRs, ...filtered]);
    }

    return newPRs;
  });
}

export function deletePR(prId: string): Promise<void> {
  return exclusive(async () => {
    const prs = await getPRs();
    await setJSON(KEYS.PRS, prs.filter(p => p.id !== prId));
  });
}

export function deletePRsForExercise(exerciseId: string): Promise<void> {
  return exclusive(async () => {
    const prs = await getPRs();
    await setJSON(KEYS.PRS, prs.filter(p => p.exerciseId !== exerciseId));
  });
}

// ─── Body Measurements ──────────────────────────────────────

export async function getMeasurements(): Promise<BodyMeasurement[]> {
  return (await getJSON<BodyMeasurement[]>(KEYS.MEASUREMENTS)) ?? [];
}

export function saveMeasurement(m: BodyMeasurement): Promise<void> {
  return exclusive(async () => {
    const all = await getMeasurements();
    const idx = all.findIndex(x => x.id === m.id);
    if (idx >= 0) {
      all[idx] = m;
    } else {
      all.unshift(m);
    }
    await setJSON(KEYS.MEASUREMENTS, all);
    await touched(`measurement/${m.id}`);
  });
}

export function deleteMeasurement(id: string): Promise<void> {
  return exclusive(async () => {
    const all = await getMeasurements();
    await setJSON(KEYS.MEASUREMENTS, all.filter(x => x.id !== id));
    await touched(`measurement/${id}`);
  });
}

// ─── User Profile ────────────────────────────────────────────

export const DEFAULT_PROFILE: UserProfile = {
  name: 'Athlete',
  weightUnit: 'lbs',
  measurementUnit: 'in',
  restTimerDefault: 90,
  weeklyGoal: 3,
  theme: 'dark',
  startOfWeek: 1,
  showRPE: true,
  autoRestTimer: true,
  sound: true,
  vibration: true,
  previousDataSource: 'last_workout',
};

export async function getProfile(): Promise<UserProfile> {
  return { ...DEFAULT_PROFILE, ...(await getJSONOrNull<Partial<UserProfile>>(KEYS.PROFILE)) };
}

export function saveProfile(profile: UserProfile): Promise<void> {
  return exclusive(async () => {
    const before: Partial<UserProfile> = await getProfile();
    await setJSON(KEYS.PROFILE, profile);
    const changed = SHARED_SETTINGS.filter(f => before[f] !== profile[f]);
    if (changed.length > 0) await touched(...changed.map(f => `setting/${f}`));
  });
}

// ─── Previous Exercise Data ─────────────────────────────────

export interface PreviousSetData {
  weight: number;
  reps: number;
}

export async function getPreviousExerciseData(exerciseId: string): Promise<PreviousSetData[]> {
  // Newest first by date, whatever order they were saved in.
  const workouts = [...(await getWorkouts())].sort(byNewestFirst);
  // Find the most recent workout where this exercise was actually performed (had completed sets).
  // Skip workouts where the exercise was added but skipped (no completed working sets).
  for (const w of workouts) {
    const we = w.exercises.find(e => e.exerciseId === exerciseId);
    if (!we) continue;
    const completedSets = we.sets
      .filter(s => s.completed && !s.isWarmup)
      .map(s => ({ weight: s.weight, reps: s.reps }));
    if (completedSets.length > 0) {
      return completedSets;
    }
  }
  return [];
}

export interface LastSessionNote {
  text: string;
  /** Start time of the session it was written in. */
  date: string;
}

/**
 * The note left for this session the last time the exercise came up, or null.
 * It lives in the workout it was written in, so it goes by itself: once the
 * exercise has been done again, that newer session is the last one. A session
 * where the exercise was skipped only counts if a note was left on it.
 */
export async function getLastSessionNote(exerciseId: string): Promise<LastSessionNote | null> {
  const workouts = [...(await getWorkouts())].sort(byNewestFirst);
  for (const w of workouts) {
    const mine = w.exercises.filter(e => e.exerciseId === exerciseId);
    const text = mine.map(e => e.nextNote?.trim()).filter(Boolean).join('\n');
    if (text) return { text, date: w.startTime };
    if (mine.some(e => e.sets.some(s => s.completed && !s.isWarmup))) return null;
  }
  return null;
}

/** When each exercise was last done (start time of the latest workout with a ticked working set). */
export async function getLastUsed(): Promise<Record<string, string>> {
  const last: Record<string, string> = {};
  for (const w of await getWorkouts()) {
    for (const we of w.exercises) {
      if (!we.sets.some(s => s.completed && !s.isWarmup)) continue;
      const prev = last[we.exerciseId];
      if (!prev || new Date(w.startTime).getTime() > new Date(prev).getTime()) last[we.exerciseId] = w.startTime;
    }
  }
  return last;
}

// ─── Custom Exercises ────────────────────────────────────────

export async function getCustomExercises(): Promise<Exercise[]> {
  return (await getJSON<Exercise[]>(KEYS.CUSTOM_EXERCISES)) ?? [];
}

export function saveCustomExercise(exercise: Exercise): Promise<void> {
  return exclusive(async () => {
    const exercises = await getCustomExercises();
    const idx = exercises.findIndex(e => e.id === exercise.id);
    if (idx >= 0) {
      exercises[idx] = exercise;
    } else {
      exercises.unshift(exercise);
    }
    await setJSON(KEYS.CUSTOM_EXERCISES, exercises);
    await touched(`exercise/${exercise.id}`);
  });
}

export function deleteCustomExercise(id: string): Promise<void> {
  return exclusive(async () => {
    const exercises = await getCustomExercises();
    await setJSON(KEYS.CUSTOM_EXERCISES, exercises.filter(e => e.id !== id));
    await touched(`exercise/${id}`);
  });
}

// ─── Rename Exercise ────────────────────────────────────────

export function renameExercise(exerciseId: string, newName: string, newMuscle?: string, originalExercise?: Exercise): Promise<void> {
  return exclusive(async () => {
    // 1. Update custom exercises (or create override for built-in)
    const custom = await getCustomExercises();
    const customIdx = custom.findIndex(e => e.id === exerciseId);
    if (customIdx >= 0) {
      custom[customIdx].name = newName;
      if (newMuscle) custom[customIdx].primaryMuscle = newMuscle as any;
      await setJSON(KEYS.CUSTOM_EXERCISES, custom);
    } else if (originalExercise) {
      // Built-in exercise — save an override entry so rename persists across restarts
      const override: Exercise = {
        ...originalExercise,
        name: newName,
        primaryMuscle: newMuscle ? (newMuscle as any) : originalExercise.primaryMuscle,
        isCustom: true,
      };
      custom.push(override);
      await setJSON(KEYS.CUSTOM_EXERCISES, custom);
    }

    // 2. Update all past workouts
    const workouts = await getWorkouts();
    let changed = false;
    for (const w of workouts) {
      for (const we of w.exercises) {
        if (we.exerciseId === exerciseId && we.exercise) {
          we.exercise.name = newName;
          if (newMuscle) we.exercise.primaryMuscle = newMuscle as any;
          changed = true;
        }
      }
    }
    if (changed) await setJSON(KEYS.WORKOUTS, workouts);

    // 3. Update active workout if any
    const active = await getActiveWorkout();
    if (active) {
      let activeChanged = false;
      for (const we of active.exercises) {
        if (we.exerciseId === exerciseId && we.exercise) {
          we.exercise.name = newName;
          if (newMuscle) we.exercise.primaryMuscle = newMuscle as any;
          activeChanged = true;
        }
      }
      if (activeChanged) await saveActiveWorkout(active);
    }
    await touched(`exercise/${exerciseId}`);
  });
}

// ─── Rebuild PRs from All Workouts ──────────────────────────

async function rebuildPRs(): Promise<number> {
  const workouts = await getWorkouts();
  // Only track best estimated 1RM per exercise
  const bestPRs: Record<string, PersonalRecord> = {};

  for (const w of workouts) {
    for (const we of w.exercises) {
      const eid = we.exerciseId;
      const assisted = isAssisted(eid, we.exercise?.name);

      for (const set of we.sets) {
        if (!set.completed || set.isWarmup || set.weight === 0 || set.reps <= 0) continue;

        const weight = countedWeight(set.weight, assisted);
        const e1rm = estimate1RM(weight, set.reps);

        const existing = bestPRs[eid];
        if (!existing || e1rm > existing.value) {
          bestPRs[eid] = {
            id: `${eid}-e1rm-rebuilt`,
            exerciseId: eid,
            exerciseName: we.exercise?.name,
            type: 'one_rep_max',
            value: Math.round(e1rm * 10) / 10,
            date: w.startTime,
            workoutId: w.id,
            previousValue: existing?.value,
            setWeight: weight,
            setReps: set.reps,
          };
        }
      }
    }
  }

  const prs = Object.values(bestPRs);
  await setJSON(KEYS.PRS, prs);
  return prs.length;
}

export const rebuildAllPRs = (): Promise<number> => exclusive(rebuildPRs);

// ─── Importing many workouts at once ────────────────────────

/** The saved values an import changes, exactly as they were before it. */
export interface ImportSnapshot {
  workouts: string | null;
  customExercises: string | null;
  prs: string | null;
}

/**
 * Adds workouts, and the new exercises they use, in one save, kept newest first
 * with the rest of the log. A workout whose id is already in the log is left
 * out. If any step fails, everything is put back exactly as it was.
 */
export const addImportedWorkouts = (add: Workout[], newExercises: Exercise[]): Promise<ImportSnapshot> =>
  exclusive(() => addImported(add, newExercises));

async function addImported(add: Workout[], newExercises: Exercise[]): Promise<ImportSnapshot> {
  const snapshot: ImportSnapshot = {
    workouts: await AsyncStorage.getItem(KEYS.WORKOUTS),
    customExercises: await AsyncStorage.getItem(KEYS.CUSTOM_EXERCISES),
    prs: await AsyncStorage.getItem(KEYS.PRS),
  };
  // Both throw before anything is written if what's saved can't be read.
  const workouts = await getWorkouts();
  const custom = await getCustomExercises();

  const haveWorkout = new Set(workouts.map(w => w.id));
  const merged = [...workouts, ...add.filter(w => !haveWorkout.has(w.id))].sort(byNewestFirst);
  const json = JSON.stringify(merged);
  const bytes = utf8Length(json);
  if (bytes > SAFE_VALUE_BYTES) {
    const mb = (n: number) => (n / 1e6).toFixed(1);
    throw new Error(`This would make your log ${mb(bytes)} MB, more than the ${mb(SAFE_VALUE_BYTES)} MB the phone can safely keep in one place. Nothing was imported.`);
  }
  const haveExercise = new Set(custom.map(e => e.id));
  const freshExercises = newExercises.filter(e => !haveExercise.has(e.id));

  try {
    if (freshExercises.length > 0) await setJSON(KEYS.CUSTOM_EXERCISES, [...freshExercises, ...custom]);
    await AsyncStorage.setItem(KEYS.WORKOUTS, json);
    // A value the phone can't read back must not stay saved.
    if ((await AsyncStorage.getItem(KEYS.WORKOUTS)) !== json) throw new Error('The log read back differently.');
    await rebuildPRs();
  } catch {
    try {
      await putBack(snapshot);
    } catch {
      throw new Error("The import couldn't be saved, and putting your log back failed too. Don't log anything until this is looked at.");
    }
    throw new Error("The import couldn't be saved, so it was undone. Your log is as it was.");
  }
  await touched();
  return snapshot;
}

/**
 * Puts the values an import changed back exactly as they were. Each value is
 * tried even if another fails, and one that is already as it was isn't rewritten.
 */
export const restoreImportSnapshot = (s: ImportSnapshot): Promise<void> =>
  exclusive(async () => { await putBack(s); await touched(); });

async function putBack(s: ImportSnapshot): Promise<void> {
  const values: [string, string | null][] = [
    [KEYS.WORKOUTS, s.workouts],
    [KEYS.CUSTOM_EXERCISES, s.customExercises],
    [KEYS.PRS, s.prs],
  ];
  let failure: unknown = null;
  for (const [key, raw] of values) {
    let now: string | null | undefined;
    try {
      now = await AsyncStorage.getItem(key);
    } catch {
      now = undefined; // can't be read: write it back regardless
    }
    if (now === raw) continue;
    try {
      if (raw === null) await AsyncStorage.removeItem(key);
      else await AsyncStorage.setItem(key, raw);
    } catch (e) {
      failure = e;
    }
  }
  if (failure) throw failure;
}

// ─── Backup & Restore ────────────────────────────────────────

export async function exportAllData(): Promise<string> {
  const data: Record<string, unknown> = {};
  for (const [name, key] of Object.entries(KEYS)) {
    const raw = await AsyncStorage.getItem(key);
    if (raw) data[name] = JSON.parse(raw);
  }
  return JSON.stringify(data, null, 2);
}

export function importAllData(json: string): Promise<void> {
  return exclusive(async () => {
    const data = JSON.parse(json) as Record<string, unknown>;
    const keyMap = KEYS as Record<string, string>;
    for (const [name, value] of Object.entries(data)) {
      const key = keyMap[name];
      if (key) {
        await AsyncStorage.setItem(key, JSON.stringify(value));
      }
    }
    // A restore is for getting things back. Forgetting what was agreed with the
    // PC means what the file lacks is fetched from there, not deleted there.
    await AsyncStorage.removeItem(SYNC_KEYS.AGREED);
    await touched();
  });
}

// ─── Clear All Data ─────────────────────────────────────────

/** Also unlinks the PC, which keeps its copy: clearing the phone must not empty both. */
export function clearAllData(): Promise<void> {
  return exclusive(async () => {
    for (const key of Object.values(SYNC_KEYS)) await AsyncStorage.removeItem(key);
    for (const key of Object.values(KEYS)) await AsyncStorage.removeItem(key);
    listeners.forEach(fn => fn());
  });
}

// ─── What the sync reads and writes ─────────────────────────

/** Each synced part exactly as it is stored. */
export async function readParts(): Promise<Record<Part, string | null>> {
  const raw = await AsyncStorage.getMany(PARTS.map(p => KEYS[p]));
  return Object.fromEntries(PARTS.map(p => [p, raw[KEYS[p]] ?? null])) as Record<Part, string | null>;
}

/** Saves changed parts and anything that has to be saved with them, all or none. Only from inside `exclusive`. */
export async function writeParts(parts: Partial<Record<Part, string>>, also: Record<string, string> = {}): Promise<void> {
  const log = parts.WORKOUTS;
  if (log !== undefined && utf8Length(log) > SAFE_VALUE_BYTES) {
    throw new Error("Your PC holds more workouts than this phone can keep. Nothing on the phone was changed.");
  }
  const entries = Object.fromEntries(Object.entries(parts).map(([p, v]) => [KEYS[p as Part], v as string]));
  await AsyncStorage.setMany({ ...entries, ...also });
  if (log !== undefined) await rebuildPRs();
}

// ─── Exercise Notes (Sticky Notes) ──────────────────────────

export async function getExerciseNotes(): Promise<Record<string, string>> {
  return (await getJSON<Record<string, string>>(KEYS.EXERCISE_NOTES)) ?? {};
}

export async function getExerciseNote(exerciseId: string): Promise<string | null> {
  const notes = await getExerciseNotes();
  return notes[exerciseId] ?? null;
}

export function saveExerciseNote(exerciseId: string, note: string): Promise<void> {
  return exclusive(async () => {
    const notes = await getExerciseNotes();
    if (note.trim()) {
      notes[exerciseId] = note.trim();
    } else {
      delete notes[exerciseId];
    }
    await setJSON(KEYS.EXERCISE_NOTES, notes);
    await touched(`note/${exerciseId}`);
  });
}

// ─── Exercise Rest Timers (persistent per exercise) ─────────

export async function getExerciseRestTimer(exerciseId: string): Promise<number | null> {
  const timers = (await getJSON<Record<string, number>>(KEYS.EXERCISE_REST_TIMERS)) ?? {};
  return timers[exerciseId] ?? null;
}

export function saveExerciseRestTimer(exerciseId: string, seconds: number): Promise<void> {
  return exclusive(async () => {
    const timers = (await getJSON<Record<string, number>>(KEYS.EXERCISE_REST_TIMERS)) ?? {};
    timers[exerciseId] = seconds;
    await setJSON(KEYS.EXERCISE_REST_TIMERS, timers);
    await touched(`rest/${exerciseId}`);
  });
}

export async function getExerciseRestTimers(): Promise<Record<string, number>> {
  return (await getJSON<Record<string, number>>(KEYS.EXERCISE_REST_TIMERS)) ?? {};
}

// Bulk merges used by template import — existing entries for other exercises are kept
export function mergeExerciseNotes(notes: Record<string, string>): Promise<void> {
  return exclusive(async () => {
    const existing = await getExerciseNotes();
    for (const [id, note] of Object.entries(notes)) {
      if (note && note.trim()) existing[id] = note.trim();
    }
    await setJSON(KEYS.EXERCISE_NOTES, existing);
    await touched(...Object.keys(notes).map(id => `note/${id}`));
  });
}

export function mergeExerciseRestTimers(timers: Record<string, number>): Promise<void> {
  return exclusive(async () => {
    const existing = await getExerciseRestTimers();
    for (const [id, secs] of Object.entries(timers)) {
      if (Number.isFinite(secs) && secs > 0) existing[id] = Math.round(secs);
    }
    await setJSON(KEYS.EXERCISE_REST_TIMERS, existing);
    await touched(...Object.keys(timers).map(id => `rest/${id}`));
  });
}
