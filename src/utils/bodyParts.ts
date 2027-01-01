import { BodyPart, BodyPartTarget, Exercise, MuscleGroup, Workout } from '../types';
import { EXERCISES, EXERCISE_MAP, LIBRARY_MUSCLE, MUSCLE_GROUP_LABELS } from '../data/exercises';

/** The body parts with parts of their own: one tab, then its muscles in a second row. */
export type GroupPart = 'back' | 'shoulders' | 'legs';

export const GROUP_PARTS: GroupPart[] = ['back', 'shoulders', 'legs'];

/** The muscles inside each group, in the order they are listed. */
export const GROUP_MUSCLES: Record<GroupPart, MuscleGroup[]> = {
  back: ['lats', 'upper_back', 'lower_back', 'traps'],
  shoulders: ['front_delts', 'side_delts', 'rear_delts'],
  legs: ['quads', 'hamstrings', 'glutes', 'adductors', 'abductors', 'calves'],
};

export const BODY_PARTS: BodyPart[] = [
  'chest',
  'back', 'lats', 'upper_back', 'lower_back', 'traps',
  'shoulders', 'front_delts', 'side_delts', 'rear_delts',
  'biceps', 'triceps', 'forearms',
  'legs', 'quads', 'hamstrings', 'glutes', 'adductors', 'abductors', 'calves',
  'core',
];

/** The leg muscles: shown as subcategories of Legs wherever muscles are listed. */
export const LEG_MUSCLES: MuscleGroup[] = GROUP_MUSCLES.legs;

/** A muscle filter: one muscle group, or a whole group (Back, Shoulders, Legs) at once. */
export type MuscleChip = MuscleGroup | 'legs';

function isGroup(c: string | null | undefined): c is GroupPart {
  return c === 'back' || c === 'shoulders' || c === 'legs';
}

/** The group a filter or body part is, or sits in: 'lats' and 'back' both give 'back'. */
export function groupOf(c: MuscleChip | BodyPart | null | undefined): GroupPart | null {
  if (!c) return null;
  if (isGroup(c)) return c;
  return GROUP_PARTS.find(g => GROUP_MUSCLES[g].includes(c as MuscleGroup)) ?? null;
}

/** A group's own row of filters: the whole group first, then each of its muscles. */
export function groupChips(g: GroupPart): MuscleChip[] {
  return [g, ...GROUP_MUSCLES[g]];
}

export const BODY_PART_LABELS: Record<BodyPart, string> = {
  chest: 'Chest',
  back: 'Back',
  lats: 'Lats',
  upper_back: 'Upper back',
  lower_back: 'Lower back',
  traps: 'Traps',
  shoulders: 'Shoulders',
  front_delts: 'Front delts',
  side_delts: 'Side delts',
  rear_delts: 'Rear delts',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  legs: 'Legs',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  adductors: 'Adductors',
  abductors: 'Abductors',
  calves: 'Calves',
  core: 'Core',
};

/** What a whole group is called when it is asked for as a target. */
export const ANY_PART_LABELS: Record<GroupPart, string> = {
  back: 'Any back exercise',
  shoulders: 'Any shoulder exercise',
  legs: 'Any leg exercise',
};

/** What a filter is called. In its group's own row the whole group reads "All back". */
export function chipLabel(c: MuscleChip, inGroupRow = false): string {
  if (isGroup(c)) return inGroupRow ? `All ${BODY_PART_LABELS[c].toLowerCase()}` : BODY_PART_LABELS[c];
  return MUSCLE_GROUP_LABELS[c];
}

// ─── Which muscle an exercise trains ────────────────────────────────────────
//
// Workouts keep a copy of each exercise as it was when it was logged, and so
// do renamed and custom exercises. Copies made before the delts and the back
// parts existed say only 'shoulders' or 'back'. Nothing saved is rewritten:
// the precise muscle is worked out here, each time it is needed.

// Exercises filed as full body (mostly ones imported from Strong under names
// the app didn't know, like "Squat (Barbell)") are placed by their name.
const LEG_HINTS: [RegExp, MuscleGroup][] = [
  [/\bcalf|calves/i, 'calves'],
  [/leg curl|hamstring|romanian|\brdl\b|stiff[- ]?leg|good ?morning|nordic/i, 'hamstrings'],
  [/adduct|copenhagen/i, 'adductors'],
  [/abduct|clamshell|fire hydrant/i, 'abductors'],
  [/hip thrust|glute|kick ?back|bridge/i, 'glutes'],
  [/squat|lunge|leg press|leg extension|step[- ]?up|sissy|pistol/i, 'quads'],
];

// The same for imported and custom exercises filed as full body, where the
// name leaves no doubt. Built-in full-body lifts (cleans, snatches) stay put.
const IMPORT_HINTS: [RegExp, MuscleGroup][] = [
  [/rear delt|reverse (fly|flye|pec)|face ?pull|pull[- ]?apart/i, 'rear_delts'],
  [/lateral raise|side raise|upright row/i, 'side_delts'],
  [/front raise|(shoulder|overhead|military|arnold) press|\bohp\b/i, 'front_delts'],
  [/shrug/i, 'traps'],
  [/pull[- ]?down|pull[- ]?up|chin[- ]?up|pull[- ]?over/i, 'lats'],
  [/dead ?lift|rack pull|back extension|hyperextension/i, 'lower_back'],
  [/\brows?\b/i, 'upper_back'],
];

// For an exercise that says only 'shoulders' or 'back': its part, by name.
const PART_HINTS: Record<'shoulders' | 'back', [RegExp, MuscleGroup][]> = {
  shoulders: [
    [/rear|reverse (fly|flye|pec)|face ?pull|pull[- ]?apart/i, 'rear_delts'],
    [/lateral|side raise|upright row|\blu raise/i, 'side_delts'],
    [/front raise|press|push[- ]?up|handstand|\bohp\b/i, 'front_delts'],
  ],
  back: [
    [/shrug/i, 'traps'],
    [/pull[- ]?down|pull[- ]?up|chin[- ]?up|pull[- ]?over|\blats?\b/i, 'lats'],
    [/dead ?lift|rack pull|block pull|extension|hyper|good ?morning|superman|lower back/i, 'lower_back'],
    [/\brows?\b|face ?pull|pull[- ]?apart|upper back|mid back/i, 'upper_back'],
  ],
};

// Built-in exercises that left Back for the rear delts. A copy saved while
// they were still under Back follows them; one the user moved there doesn't.
const WAS_BACK = new Set(['cable-face-pull', 'band-pull-apart']);

// Built-in exercises the library once filed under the wrong muscle, and which.
// A copy saved back then follows the correction; one the user moved doesn't.
const WAS_FILED: Partial<Record<string, MuscleGroup>> = {
  'around-the-world': 'side_delts',
  'db-y-raise': 'rear_delts',
  'kb-halo': 'full_body',
  'band-lateral-walk': 'glutes',
  'monster-walk': 'glutes',
  'trap-bar-deadlift': 'lower_back',
};

function hinted(hints: [RegExp, MuscleGroup][], name: string): MuscleGroup | undefined {
  return hints.find(([re]) => re.test(name))?.[1];
}

/** The muscle an exercise trains, as precisely as the app knows it. */
export function muscleOf(e: Exercise): MuscleGroup {
  const saved = e.primaryMuscle;
  // Asked of the exercise as it is now, so putting it back there by hand still counts.
  const m = saved === WAS_FILED[e.id] ? EXERCISE_MAP.get(e.id)?.primaryMuscle ?? saved : saved;
  if (m === 'shoulders' || m === 'back') {
    const library = LIBRARY_MUSCLE.get(e.id);
    if (library) {
      // The library keeps a few general on purpose (rotator cuff work, mobility).
      if (library === m) return m;
      if (groupOf(library) === m || (m === 'back' && WAS_BACK.has(e.id))) return library;
    }
    return hinted(PART_HINTS[m], e.name) ?? m;
  }
  if (m === 'full_body') {
    return hinted(LEG_HINTS, e.name)
      ?? (LIBRARY_MUSCLE.has(e.id) ? undefined : hinted(IMPORT_HINTS, e.name))
      ?? m;
  }
  return m;
}

// ─── Which muscles only help ────────────────────────────────────────────────

const LIBRARY: ReadonlyMap<string, Exercise> = new Map(EXERCISES.map(e => [e.id, e]));

// An exercise of your own says nothing about what helps, and a built-in one
// renamed into another lift ("Reverse Fly" on what was the V squat) still says
// what helped the old one. Both take after the built-in lift they are named like.
const NAMED_LIKE: [RegExp, string][] = [
  [/\bcalf|calves/i, 'standing-calf-raise'],
  [/reverse (fly|flye|pec)|rear delt/i, 'db-rear-delt-fly'],
  [/face ?pull|pull[- ]?apart/i, 'cable-face-pull'],
  [/lateral raise|side raise/i, 'db-lateral-raise'],
  [/front raise/i, 'db-front-raise'],
  [/upright row/i, 'bb-upright-row'],
  [/\brows?\b/i, 'bb-row'],
  [/pull[- ]?over/i, 'cable-pullover'],
  [/pull[- ]?down|pull[- ]?up|chin[- ]?up/i, 'lat-pulldown'],
  [/\bdips?\b/i, 'dip-chest'],
  [/(shoulder|overhead|military|arnold|push) press|\bohp\b/i, 'db-shoulder-press'],
  [/bench|chest press|push[- ]?up/i, 'bb-bench-press'],
  [/\b(fly|flye|flies)\b|pec deck/i, 'cable-fly'],
  [/romanian|\brdl\b|stiff[- ]?leg|good ?morning/i, 'rdl'],
  [/dead ?lift|rack pull/i, 'deadlift'],
  [/back extension|hyperextension/i, 'back-extension'],
  [/hip thrust|glute bridge/i, 'hip-thrust'],
  [/leg press/i, 'leg-press'],
  [/squat|lunge|step[- ]?up/i, 'bb-squat'],
];

/** The muscles an exercise also works while mainly training another: triceps in a shoulder press. */
export function helpersOf(e: Exercise): MuscleGroup[] {
  const main = muscleOf(e);
  const own = LIBRARY.get(e.id);
  // Still the lift it was filed as, so the library knows best. It is also more
  // precise than an old copy, which says 'shoulders' where only the front helps.
  if (own && muscleOf(own) === main) return own.secondaryMuscles.filter(m => m !== main);
  const like = LIBRARY.get(NAMED_LIKE.find(([re]) => re.test(e.name))?.[1] ?? '');
  const found = like ? [muscleOf(like), ...like.secondaryMuscles] : e.secondaryMuscles ?? [];
  return [...new Set(found)].filter(m => m !== main);
}

/** "side delts, triceps and traps", or nothing when it is all down to the main muscle. */
export function helpersText(e: Exercise): string {
  const also = helpersOf(e).map(m => MUSCLE_GROUP_LABELS[m].toLowerCase());
  return also.length > 1 ? `${also.slice(0, -1).join(', ')} and ${also[also.length - 1]}` : also[0] ?? '';
}

/** "Front delts, helped by side delts, triceps and traps" */
export function musclesText(e: Exercise): string {
  const also = helpersText(e);
  return `${MUSCLE_GROUP_LABELS[muscleOf(e)]}${also ? `, helped by ${also}` : ''}`;
}

/** Which body part an exercise trains. */
export function bodyPartOf(e: Exercise): BodyPart | null {
  const m = muscleOf(e);
  return m === 'cardio' || m === 'full_body' ? null : (m as BodyPart);
}

/** Does an exercise count for a target on this body part? A group takes any of its parts. */
export function partMatches(part: BodyPart, e: Exercise): boolean {
  const p = bodyPartOf(e);
  if (!p) return false;
  return p === part || (isGroup(part) && GROUP_MUSCLES[part].includes(p as MuscleGroup));
}

/** Is an exercise under this filter? */
export function exerciseInChip(c: MuscleChip, e: Exercise): boolean {
  if (isGroup(c)) return partMatches(c, e);
  // Full Body lists everything filed there, also what its name places under a muscle.
  if (c === 'full_body') return e.primaryMuscle === 'full_body';
  return muscleOf(e) === c;
}

/** The muscle groups a body part covers (for badges and stats). */
export function musclesOfPart(part: BodyPart): MuscleGroup[] {
  return part === 'legs' ? LEG_MUSCLES : [part as MuscleGroup];
}

/**
 * The muscles a template trains, from what is in it now: its exercises' own,
 * or what its targets cover. `saved` is shown when none of it can be placed.
 */
export function templateMuscles(
  t: { kind?: 'fixed' | 'targets'; exercises: { exerciseId: string }[]; targets?: BodyPartTarget[] },
  saved: MuscleGroup[] = [],
): MuscleGroup[] {
  const found = new Set<MuscleGroup>();
  if (t.kind === 'targets') {
    (t.targets ?? []).forEach(x => musclesOfPart(x.part).forEach(m => found.add(m)));
  } else {
    t.exercises.forEach(x => {
      const e = EXERCISE_MAP.get(x.exerciseId);
      if (e) found.add(muscleOf(e));
    });
  }
  return found.size > 0 ? Array.from(found) : saved;
}

/** Targets an exercise could count for: its own body part before a whole group. */
function matchingTargets<T extends BodyPartTarget>(targets: T[], e: Exercise): T[] {
  const fits = targets.filter(t => partMatches(t.part, e));
  return [...fits.filter(t => !isGroup(t.part)), ...fits.filter(t => isGroup(t.part))];
}

/** Sets for each of a target's exercises, e.g. [4, 3]. */
export function slotSets(t: BodyPartTarget): number[] {
  return Array.from({ length: t.exercises }, (_, k) => t.setsPer?.[k] ?? t.sets);
}

/** Sets for the target's k-th chosen exercise; extras get the last one's. */
export function setsForSlot(t: BodyPartTarget, k: number): number {
  const per = slotSets(t);
  return per[Math.min(k, per.length - 1)] ?? t.sets;
}

/** "2×3" when every exercise has the same sets, else "4+3". */
export function setsText(t: BodyPartTarget): string {
  const per = slotSets(t);
  return per.every(s => s === per[0]) ? `${t.exercises}×${per[0] ?? t.sets}` : per.join('+');
}

/** "Chest 2×3 · Back 4+3" (exercises × sets, or each exercise's sets) */
export function targetsLine(targets: BodyPartTarget[] | undefined): string {
  return (targets ?? []).map(t => `${BODY_PART_LABELS[t.part]} ${setsText(t)}`).join(' · ');
}

export interface TargetProgress {
  id: string;
  part: BodyPart;
  exercisesNeeded: number;
  reps?: string;
  chosen: number;
  exercisesDone: number;
  setsDone: number;
  setsNeeded: number;
  done: boolean;
}

/**
 * The target an exercise added with Add Exercise counts toward: the first one
 * for its body part that still needs exercises, else the first for that part.
 */
export function targetForExercise(workout: Workout, exercise: Exercise): (BodyPartTarget & { id: string }) | undefined {
  const matching = matchingTargets(workout.targets ?? [], exercise);
  return matching.find(t => workout.exercises.filter(we => we.targetId === t.id).length < t.exercises) ?? matching[0];
}

/**
 * How far each target has got. An exercise counts for a target when it was
 * chosen for it (or has no target and trains that body part) and still trains
 * that body part. The exercise with the most ticked working sets is measured
 * against the biggest set count, the next against the next, and so on.
 */
export function targetProgress(workout: Workout): TargetProgress[] {
  const targets = workout.targets ?? [];
  return targets.map(t => {
    // Exercises with no target go to the first target they fit.
    const mine = workout.exercises.filter(we =>
      partMatches(t.part, we.exercise) &&
      (we.targetId === t.id || (!we.targetId && matchingTargets(targets, we.exercise)[0]?.id === t.id)));
    const counts = mine
      // Only ticked working sets with reps in them count; an empty tick isn't a set.
      .map(we => we.sets.filter(s => s.completed && !s.isWarmup && s.reps > 0).length)
      .sort((a, b) => b - a)
      .slice(0, t.exercises);
    const needed = slotSets(t).sort((a, b) => b - a);
    const exercisesDone = needed.filter((s, i) => (counts[i] ?? 0) >= s).length;
    const setsDone = needed.reduce((n, s, i) => n + Math.min(counts[i] ?? 0, s), 0);
    return {
      id: t.id,
      part: t.part,
      exercisesNeeded: t.exercises,
      reps: t.reps,
      chosen: mine.length,
      exercisesDone,
      setsDone,
      setsNeeded: needed.reduce((n, s) => n + s, 0),
      done: exercisesDone >= t.exercises,
    };
  });
}

/** What's still missing, one line per unfinished target, for the Finish check. */
export function whatsLeft(workout: Workout): string[] {
  return targetProgress(workout)
    .filter(p => !p.done)
    .map(p => `${BODY_PART_LABELS[p.part]}: ${p.setsNeeded - p.setsDone} more set${p.setsNeeded - p.setsDone === 1 ? '' : 's'}`
      + (p.chosen < p.exercisesNeeded ? `, ${p.exercisesNeeded - p.chosen} exercise${p.exercisesNeeded - p.chosen === 1 ? '' : 's'} still to choose` : ''));
}
