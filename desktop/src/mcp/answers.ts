// What Claude can look up. Everything here reads; nothing writes.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import * as path from 'node:path';
import { EXERCISE_MAP, getAllExercises, MUSCLE_GROUP_LABELS, registerCustomExercises } from '../../../src/data/exercises';
import { moveFor } from '../../../src/figure';
import type { Saved } from '../../../src/sync/records';
import type { Exercise, MuscleGroup, UserProfile, Workout, WorkoutExercise, WorkoutSet } from '../../../src/types';
import { muscleOf, targetsLine } from '../../../src/utils/bodyParts';
import { DAY_NAMES, planFor, weekDates, workoutsOn } from '../../../src/utils/plan';
import { addDays, bestSession, buildLifts, byDate, Lift, measured, periodFor, sessionValue, startOfDay, weightSeries } from '../../../src/utils/stats';
import { gainText, liftGain, nextTarget, PART_LABELS, pctText, pickTarget, spanText, StatsRange, strengthReport, targetGap, targetText } from '../../../src/utils/strength';

export const dataFile = () => process.env.IRON_FORGE_FILE || path.join(process.env.APPDATA || path.join(homedir(), 'AppData', 'Roaming'), 'Iron Forge', 'Data', 'iron-forge.json');

/** Said to the person through Claude, not a fault in the add-on. */
export class NotReady extends Error {}

interface All { saved: Saved; workouts: Workout[]; lifts: Lift[]; profile: Partial<UserProfile>; unit: string; tape: string; bodyWeight: number | null }
let kept: { at: string; all: All } | null = null;

function read(): All {
  const file = dataFile();
  if (!existsSync(file)) throw new NotReady("There is no Iron Forge data on this PC yet. Open the Iron Forge app on this PC and link the phone, then ask again.");
  const s = statSync(file);
  const at = `${s.mtimeMs}/${s.size}`;
  if (kept?.at !== at) {
    const saved: Saved = JSON.parse(readFileSync(file, 'utf8'));
    registerCustomExercises(saved.CUSTOM_EXERCISES ?? []);
    const workouts = byDate(saved.WORKOUTS ?? []);
    const profile = saved.PROFILE ?? {};
    kept = { at, all: { saved, workouts, lifts: buildLifts(workouts), profile, unit: profile.weightUnit ?? 'kg', tape: profile.measurementUnit ?? 'cm', bodyWeight: weightSeries(saved.MEASUREMENTS ?? []).pop()?.weight ?? null } };
  }
  return kept!.all;
}

const n = (v: number) => String(Math.round(v * 100) / 100);
const dateOf = (t: string | number | Date) => new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const count = (k: number, one: string) => `${k} ${k === 1 ? one : `${one}s`}`;
const working = (e: WorkoutExercise) => (e.sets ?? []).filter(s => s.completed && !s.isWarmup);

function setLine(s: WorkoutSet, unit: string): string {
  const marks = [s.isWarmup && 'warm-up', s.isDropset && 'drop set', s.isFailure && 'to failure', s.rpe && `RPE ${s.rpe}`].filter(Boolean).join(', ');
  const time = s.seconds ? `${Math.floor(s.seconds / 60)}:${String(Math.round(s.seconds % 60)).padStart(2, '0')}` : '';
  const what = !s.reps && (time || s.distance) ? [time, s.distance && `${n(s.distance / 1000)} km`].filter(Boolean).join(' ') : s.weight ? `${n(s.weight)} ${unit} × ${s.reps}` : `${s.reps} reps`;
  return marks ? `${what} (${marks})` : what;
}

/** Sets for each muscle: one where it does the main work, half where it helps. */
function setsByMuscle(workouts: Workout[], from: number, to: number): string {
  const by = new Map<MuscleGroup, number>();
  for (const w of workouts) {
    const t = Date.parse(w.startTime);
    if (t < from || t >= to) continue;
    for (const e of w.exercises ?? []) {
      if (!e.exercise) continue;
      const sets = working(e).length, main = muscleOf(e.exercise);
      by.set(main, (by.get(main) ?? 0) + sets);
      for (const m of new Set(e.exercise.secondaryMuscles ?? [])) if (m !== main) by.set(m, (by.get(m) ?? 0) + sets / 2);
    }
  }
  return [...by].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([m, v]) => `${MUSCLE_GROUP_LABELS[m]} ${n(v)}`).join(', ') || 'none';
}

const brief = (w: Workout) => `${dateOf(w.startTime)}: ${w.name}, ${count((w.exercises ?? []).reduce((k, e) => k + working(e).length, 0), 'working set')}, ${Math.round(w.duration)} min [id ${w.id}]`;

function whole(w: Workout, unit: string): string {
  const lines = [`${w.name}, ${dateOf(w.startTime)}, ${Math.round(w.duration)} minutes [id ${w.id}]`];
  if (w.notes) lines.push(`Notes: ${w.notes}`);
  for (const e of [...(w.exercises ?? [])].sort((a, b) => a.order - b.order)) {
    const sets = (e.sets ?? []).filter(s => s.completed);
    if (!sets.length) continue;
    lines.push(`- ${e.exercise?.name ?? e.exerciseId}: ${sets.map(s => setLine(s, unit)).join('; ')}`);
    if (e.notes) lines.push(`  Note: ${e.notes}`);
    if (e.nextNote) lines.push(`  For next time: ${e.nextNote}`);
  }
  return lines.join('\n');
}

/** The exercise meant by a name typed any old way; one that has been done wins over one that hasn't. */
function find(name: string, all: All): { hit: Exercise | null; others: string[] } {
  const done = new Set(all.lifts.map(l => l.exerciseId));
  const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const q = plain(name);
  const words = q.split(' ').filter(Boolean).map(w => (w.length > 3 ? w.replace(/s$/, '') : w));
  const list = getAllExercises();
  const byId = list.find(e => e.id === name.trim());
  if (byId) return { hit: byId, others: [] };
  if (!words.length) return { hit: null, others: [] };
  const score = (e: Exercise) => {
    const p = plain(e.name);
    if (p === q) return 1000;
    if (!words.every(w => p.includes(w))) return 0;
    return 100 + (done.has(e.id) ? 200 : 0) + (p.startsWith(words[0]) ? 10 : 0) - p.length / 10;
  };
  const found = list.map(e => ({ e, s: score(e) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
  return { hit: found[0]?.e ?? null, others: found.slice(1, 7).map(x => x.e.name) };
}

const noSuch = (name: string) => `No exercise matches "${name}". Try fewer words, such as "row" or "curl".`;
const RANGES: Record<StatsRange, string> = { month: 'last 30 days', quarter: 'last 3 months', all: 'all time' };

export function overview(now = new Date()): string {
  const a = read();
  if (!a.workouts.length) throw new NotReady('Iron Forge is on this PC but has no workouts yet. Link the phone in the Iron Forge app first.');
  const week = weekDates(a.profile.startOfWeek ?? 1, now);
  const done = week.reduce((k, d) => k + workoutsOn(a.workouts, d).length, 0);
  const target = pickTarget(a.lifts, a.unit as 'kg' | 'lbs', now);
  const start = startOfDay(now);
  const next = Array.from({ length: 7 }, (_, i) => addDays(start, i)).flatMap(d => {
    const t = workoutsOn(a.workouts, d).length ? null : planFor(d, a.saved.TEMPLATES ?? [], a.saved.PLAN ?? {});
    return t ? [`${dateOf(d)}: ${t.name}`] : [];
  });
  const change = (['month', 'quarter', 'all'] as const).map(r => {
    const rep = strengthReport(a.lifts, periodFor(r, a.workouts, now), a.bodyWeight);
    return `- ${RANGES[r]}: ${rep.pct === null ? 'not enough to compare' : `${pctText(rep.pct)} across ${count(rep.compared, 'exercise')}`}`;
  });
  return [
    `Today is ${dateOf(now)}. Weights are in ${a.unit}. ${count(a.workouts.length, 'workout')} since ${dateOf(a.workouts[0].startTime)}.`,
    `This week: ${done} of ${a.profile.weeklyGoal ?? 3} sessions.`,
    `Strength:\n${change.join('\n')}`,
    `Sets by muscle in the last 7 days (half a set where a muscle only helps): ${setsByMuscle(a.workouts, addDays(start, -6).getTime(), Infinity)}`,
    target ? `Next to beat: ${target.lift.name}, ${targetText(target, a.unit as 'kg' | 'lbs')} (${targetGap(target, a.unit as 'kg' | 'lbs').toLowerCase()})` : '',
    `Coming up:\n${next.map(x => `- ${x}`).join('\n') || '- nothing planned'}`,
    `Latest workouts:\n${a.workouts.slice(-5).reverse().map(w => `- ${brief(w)}`).join('\n')}`,
  ].filter(Boolean).join('\n\n');
}

const dayStart = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };

export function listWorkouts({ from, to, search, limit = 20, skip = 0 }: { from?: string; to?: string; search?: string; limit?: number; skip?: number }): string {
  const a = read();
  const q = search?.trim().toLowerCase();
  const all = [...a.workouts].reverse().filter(w => {
    const t = Date.parse(w.startTime);
    return (!from || t >= dayStart(from)) && (!to || t < addDays(new Date(dayStart(to)), 1).getTime())
      && (!q || `${w.name} ${w.notes ?? ''} ${(w.exercises ?? []).map(e => e.exercise?.name).join(' ')}`.toLowerCase().includes(q));
  });
  if (!all.length) return 'No workouts match.';
  const shown = all.slice(skip, skip + limit);
  return `${count(all.length, 'workout')}${shown.length < all.length ? `, showing ${skip + 1} to ${skip + shown.length}` : ''}, newest first:\n${shown.map(w => `- ${brief(w)}`).join('\n')}`;
}

export function getWorkouts({ id, date }: { id?: string; date?: string }): string {
  const a = read();
  const hits = id ? a.workouts.filter(w => w.id === id) : date ? workoutsOn(a.workouts, new Date(dayStart(date))) : a.workouts.slice(-1);
  return hits.length ? hits.map(w => whole(w, a.unit)).join('\n\n') : id ? 'No workout has that id.' : `No workout on ${date}.`;
}

export function exerciseHistory({ exercise, limit = 15 }: { exercise: string; limit?: number }, now = new Date()): string {
  const a = read();
  const unit = a.unit as 'kg' | 'lbs';
  const { hit, others } = find(exercise, a);
  const lift = (hit && a.lifts.find(l => l.exerciseId === hit.id)) ?? a.lifts.find(l => l.name.toLowerCase() === exercise.trim().toLowerCase());
  const also = others.length ? `Other matches: ${others.join(', ')}` : '';
  if (!lift) return hit ? `${hit.name} has never been done. ${also}`.trim() : noSuch(exercise);
  const best = bestSession(lift), target = nextTarget(lift, unit);
  const gains = (['month', 'quarter', 'all'] as const).flatMap(r => { const g = liftGain(lift, periodFor(r, a.workouts, now), a.bodyWeight); return g ? [`- ${RANGES[r]}: ${spanText(g, unit)}${g.pct !== null ? `, ${gainText(g, unit)}` : ''}`] : []; });
  return [
    `${lift.name}: ${count(lift.sessions.length, 'session')} since ${dateOf(lift.sessions[0].time)}`,
    best ? `Best: ${lift.mode === 'weight' ? `${n(best.topWeight)} ${unit} × ${best.topReps} (estimated one-rep max ${n(best.e1rm!)} ${unit})` : lift.mode === 'assisted' ? `${n(best.topLoad!)} ${unit} × ${best.topLoadReps}` : `${n(sessionValue(lift, best)!)} reps`} on ${dateOf(best.time)}` : '',
    target ? `Next to beat: ${targetText(target, unit)} (${targetGap(target, unit).toLowerCase()})` : '',
    gains.length ? `Change${lift.mode === 'weight' ? ' in estimated one-rep max' : ''}:\n${gains.join('\n')}` : '',
    `Sessions, newest first:\n${[...lift.sessions].reverse().slice(0, limit).map(s => {
      const w = a.workouts.find(x => x.id === s.workoutId)!;
      const e = w.exercises.find(x => (x.exerciseId || x.exercise?.id) === lift.exerciseId);
      return `- ${dateOf(s.time)}: ${(e?.sets ?? []).filter(x => x.completed).map(x => setLine(x, unit)).join('; ')}${e?.notes ? ` | note: ${e.notes}` : ''}`;
    }).join('\n')}`,
    lift.sessions.length > limit ? `${lift.sessions.length - limit} older sessions not shown.` : '',
    also,
  ].filter(Boolean).join('\n\n');
}

export function strengthProgress({ range = 'quarter' }: { range?: StatsRange }, now = new Date()): string {
  const a = read();
  const unit = a.unit as 'kg' | 'lbs';
  const r = strengthReport(a.lifts, periodFor(range, a.workouts, now), a.bodyWeight);
  if (!r.lifts.length) return `Nothing was trained in the ${RANGES[range]}.`;
  return [
    `Overall, ${RANGES[range]}: ${r.pct === null ? 'not enough to compare yet' : `${pctText(r.pct)} across ${count(r.compared, 'exercise')}`}. Each figure compares the start of the stretch with the end of it.`,
    ...r.parts.map(p => `${PART_LABELS[p.part]}: ${p.pct === null ? 'too soon to say' : pctText(p.pct)}\n${p.lifts.map(g => `- ${g.lift.name}: ${spanText(g, unit)}${g.pct !== null ? `, ${gainText(g, unit)}` : ''}`).join('\n')}`),
  ].join('\n\n');
}

export function personalBests({ search }: { search?: string }): string {
  const a = read();
  const q = search?.trim().toLowerCase();
  const rows = a.lifts.filter(l => l.mode !== 'none' && (!q || l.name.toLowerCase().includes(q))).map(l => ({ l, b: bestSession(l) })).filter(x => x.b).sort((x, y) => y.b!.time - x.b!.time);
  if (!rows.length) return 'No bests match.';
  return rows.map(({ l, b }) => `- ${l.name}: ${l.mode === 'weight' ? `${n(b!.topWeight)} ${a.unit} × ${b!.topReps}, estimated one-rep max ${n(b!.e1rm!)} ${a.unit}` : l.mode === 'assisted' ? `${n(b!.topLoad!)} ${a.unit} × ${b!.topLoadReps} (assisted)` : `${n(sessionValue(l, b!)!)} reps`}, ${dateOf(b!.time)}${measured(l).length === 1 ? ' (done once)' : ''}`).join('\n');
}

export function weeklyTraining({ weeks = 8 }: { weeks?: number }, now = new Date()): string {
  const a = read();
  const first = weekDates(a.profile.startOfWeek ?? 1, now)[0];
  return `Sets count one where a muscle does the main work and half where it helps. Newest week first.\n\n${Array.from({ length: weeks }, (_, i) => {
    const from = addDays(first, -7 * i), to = addDays(from, 7);
    const ws = a.workouts.filter(w => Date.parse(w.startTime) >= from.getTime() && Date.parse(w.startTime) < to.getTime());
    return `Week of ${dateOf(from)}${i === 0 ? ' (so far)' : ''}: ${ws.length ? `${count(ws.length, 'session')} (${ws.map(w => w.name).join(', ')}). Sets: ${setsByMuscle(ws, 0, Infinity)}` : 'no training'}`;
  }).join('\n')}`;
}

export function planAndTemplates(now = new Date()): string {
  const a = read();
  const templates = a.saved.TEMPLATES ?? [];
  const days = Array.from({ length: 14 }, (_, i) => addDays(startOfDay(now), i)).map(d => { const t = planFor(d, templates, a.saved.PLAN ?? {}); return `- ${dateOf(d)}: ${t ? t.name : 'rest'}`; });
  const lists = templates.map(t => {
    const on = (t.days ?? []).map(d => DAY_NAMES[d]).join(', ');
    const what = t.kind === 'targets' ? `Exercises chosen on the day (exercises × sets): ${targetsLine(t.targets)}`
      : [...t.exercises].sort((x, y) => x.order - y.order).map(e => `- ${EXERCISE_MAP.get(e.exerciseId)?.name ?? 'a removed exercise'}: ${count(e.sets, 'set')}${e.targetReps ? ` of ${e.targetReps}` : ''}${e.targetWeight ? ` at ${n(e.targetWeight)} ${a.unit}` : ''}`).join('\n');
    return `${t.name}${on ? ` (every ${on})` : ''}\n${what}`;
  });
  return `Next two weeks:\n${days.join('\n')}\n\nTemplates:\n\n${lists.join('\n\n') || 'none'}`;
}

export function bodyMeasurements({ limit = 30 }: { limit?: number }): string {
  const a = read();
  const names: [string, string, string][] = [['weight', 'weight', a.unit], ['bodyFat', 'body fat', '%'], ['waist', 'waist', a.tape], ['chest', 'chest', a.tape], ['hips', 'hips', a.tape], ['neck', 'neck', a.tape], ['bicepLeft', 'left arm', a.tape], ['bicepRight', 'right arm', a.tape], ['thighLeft', 'left thigh', a.tape], ['thighRight', 'right thigh', a.tape], ['calfLeft', 'left calf', a.tape], ['calfRight', 'right calf', a.tape]];
  const all = [...(a.saved.MEASUREMENTS ?? [])].sort((x, y) => Date.parse(y.date) - Date.parse(x.date));
  if (!all.length) return 'No body measurements have been saved.';
  return `${count(all.length, 'measurement')}, newest first:\n${all.slice(0, limit).map(m => `- ${dateOf(m.date)}: ${names.filter(([k]) => typeof (m as any)[k] === 'number').map(([k, l, u]) => `${l} ${n((m as any)[k])} ${u}`).join(', ')}${m.notes ? ` | note: ${m.notes}` : ''}`).join('\n')}`;
}

export function howTo({ exercise }: { exercise: string }): string {
  let a: All;
  // The guides need nobody's workouts.
  try { a = read(); } catch (e) { if (!(e instanceof NotReady)) throw e; a = { saved: {}, workouts: [], lifts: [], profile: {}, unit: 'kg', tape: 'cm', bodyWeight: null }; }
  const { hit, others } = find(exercise, a);
  if (!hit) return noSuch(exercise);
  const m = moveFor(hit.id);
  const also = (hit.secondaryMuscles ?? []).filter(x => x !== muscleOf(hit)).map(x => MUSCLE_GROUP_LABELS[x]);
  return [
    `${hit.name}. Works ${m?.works?.name ?? MUSCLE_GROUP_LABELS[muscleOf(hit)]}${also.length ? `, helped by ${also.join(', ')}` : ''}.`,
    m ? `Steps:\n${m.steps.filter(s => s.say).map((s, i) => `${i + 1}. ${s.say}`).join('\n')}` : "This is one the person added, so there is no guide for it.",
    m?.cue ? `Main thing: ${m.cue}` : '', m?.tips?.length ? `Tips:\n${m.tips.map(t => `- ${t}`).join('\n')}` : '', m?.breathe ? `Breathing: ${m.breathe}` : '',
    others.length ? `Other matches: ${others.join(', ')}` : '',
  ].filter(Boolean).join('\n\n');
}
