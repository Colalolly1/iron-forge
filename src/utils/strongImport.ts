/**
 * Reads a Strong export (CSV) and works out exactly what importing it would add
 * to the log. Nothing is saved here: importStrong.ts does the saving.
 *
 * Strong has written its export in more than one layout, for example:
 *   Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE
 *   Date;Workout Name;Exercise Name;Set Order;Weight;Weight Unit;Reps;RPE;Distance;Distance Unit;Seconds;Notes;Workout Notes;Workout Duration
 *   Workout #;Date;Workout Name;Duration (sec);Exercise Name;Set Order;Weight (kg);Reps;RPE;Distance (meters);Seconds;Notes;Workout Notes
 * Columns are found by their names, so their order doesn't matter.
 *
 * Nothing is guessed loosely. An exercise is matched by its exact name, then by
 * the table of Strong names below, and otherwise added as a new exercise. A
 * value that can't be read is counted and reported, never turned into 0.
 */
import { Exercise, ExerciseCategory, ExerciseForce, MuscleGroup, Workout, WorkoutExercise, WorkoutSet } from '../types';
import { LIBRARY_MUSCLE, MUSCLE_GROUP_LABELS } from '../data/exercises';
import { calculateVolume, generateId, SAFE_VALUE_BYTES, utf8Length } from './helpers';

type Unit = 'kg' | 'lbs';
type DistUnit = 'm' | 'km' | 'mi' | 'ft' | 'yd';
type SetKind = 'normal' | 'warmup' | 'drop' | 'failure';

export const NOT_STRONG =
  "This doesn't look like a Strong export: it needs a Date and an Exercise Name column. Nothing was imported.";

// ─── CSV ─────────────────────────────────────────────────────

/** The delimiter of the header line: semicolon, comma or tab. */
export function detectDelimiter(text: string): string | null {
  const end = text.search(/[\r\n]/);
  const header = end === -1 ? text : text.slice(0, end);
  let best: string | null = null;
  let bestCount = 0;
  for (const d of [';', ',', '\t']) {
    let count = 0;
    let quoted = false;
    for (const ch of header) {
      if (ch === '"') quoted = !quoted;
      else if (ch === d && !quoted) count++;
    }
    if (count > bestCount) {
      best = d;
      bestCount = count;
    }
  }
  return best;
}

function nextStop(text: string, from: number, delimiter: string): number {
  let j = from;
  while (j < text.length) {
    const c = text[j];
    if (c === delimiter || c === '\n' || c === '\r') break;
    j++;
  }
  return j;
}

/** Splits CSV text into rows of fields, with quoted fields, "" inside quotes and line breaks inside quotes. */
export function parseCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  const n = text.length;
  let row: string[] = [];
  let i = 0;
  while (i < n) {
    let field = '';
    if (text[i] === '"') {
      let start = i + 1;
      i = start;
      for (;;) {
        const q = text.indexOf('"', i);
        if (q === -1) {
          field += text.slice(start);
          i = n;
          break;
        }
        if (text[q + 1] === '"') {
          field += text.slice(start, q + 1);
          i = q + 2;
          start = i;
          continue;
        }
        field += text.slice(start, q);
        i = q + 1;
        break;
      }
      // Anything between the closing quote and the next delimiter is kept as written.
      const stop = nextStop(text, i, delimiter);
      field += text.slice(i, stop);
      i = stop;
    } else {
      const stop = nextStop(text, i, delimiter);
      field = text.slice(i, stop);
      i = stop;
    }
    row.push(field);
    if (i >= n) break;
    if (text[i] === delimiter) {
      i++;
      if (i >= n) row.push('');
      continue;
    }
    i += text[i] === '\r' && text[i + 1] === '\n' ? 2 : 1;
    rows.push(row);
    row = [];
  }
  if (row.length) rows.push(row);
  return rows.filter(r => r.some(f => f.trim() !== ''));
}

// ─── Columns ─────────────────────────────────────────────────

interface Columns {
  workoutNo: number;
  date: number;
  dateUtc: boolean;
  workoutName: number;
  duration: number;
  durationUnit: 's' | 'min' | null;
  exercise: number;
  setOrder: number;
  weight: number;
  weightUnit: Unit | null;
  weightUnitCol: number;
  reps: number;
  distance: number;
  distanceUnit: DistUnit | null;
  distanceUnitCol: number;
  seconds: number;
  notes: number;
  workoutNotes: number;
  rpe: number;
}

const normHeader = (h: string) => h.replace(/^﻿/, '').trim().toLowerCase().replace(/\s+/g, ' ');
/** What a header says in brackets: "Weight (kg)" → "kg". */
const bracket = (h: string) => (h.match(/\(([^)]*)\)/)?.[1] ?? '').trim();
/** A header without its brackets: "weight (kg)" → "weight". */
const bare = (h: string) => h.replace(/\s*\(.*\)\s*$/, '');

function weightUnitOf(s: string): Unit | null {
  const t = s.trim().toLowerCase().replace(/\.$/, '');
  if (/^(kg|kgs|kilos?|kilograms?)$/.test(t)) return 'kg';
  if (/^(lb|lbs|pounds?)$/.test(t)) return 'lbs';
  return null;
}

function distanceUnitOf(s: string): DistUnit | null {
  const t = s.trim().toLowerCase().replace(/\.$/, '');
  if (/^(m|meters?|metres?)$/.test(t)) return 'm';
  if (/^(km|kms|kilometers?|kilometres?)$/.test(t)) return 'km';
  if (/^(mi|miles?)$/.test(t)) return 'mi';
  if (/^(ft|feet|foot)$/.test(t)) return 'ft';
  if (/^(yd|yds|yards?)$/.test(t)) return 'yd';
  return null;
}

function findColumns(header: string[]): Columns | null {
  const h = header.map(normHeader);
  const find = (test: (x: string) => boolean) => h.findIndex(test);
  const c: Columns = {
    workoutNo: find(x => x === 'workout #' || x === 'workout number' || x === 'workout no' || x === 'workout no.'),
    date: find(x => bare(x) === 'date'),
    dateUtc: false,
    workoutName: find(x => x === 'workout name'),
    duration: find(x => bare(x) === 'duration' || bare(x) === 'workout duration'),
    durationUnit: null,
    exercise: find(x => x === 'exercise name' || x === 'exercise'),
    setOrder: find(x => x === 'set order'),
    weight: find(x => bare(x) === 'weight'),
    weightUnit: null,
    weightUnitCol: find(x => x === 'weight unit'),
    reps: find(x => x === 'reps'),
    distance: find(x => bare(x) === 'distance'),
    distanceUnit: null,
    distanceUnitCol: find(x => x === 'distance unit'),
    seconds: find(x => bare(x) === 'seconds'),
    notes: find(x => x === 'notes' || x === 'exercise notes' || x === 'set notes'),
    workoutNotes: find(x => x === 'workout notes'),
    rpe: find(x => x === 'rpe'),
  };
  if (c.date === -1 || c.exercise === -1) return null;
  if (c.weight === -1 && c.reps === -1 && c.distance === -1 && c.seconds === -1) return null;
  c.dateUtc = /\b(utc|gmt)\b/.test(bracket(h[c.date]));
  if (c.duration >= 0) {
    const u = bracket(h[c.duration]);
    c.durationUnit = /^(s|sec|secs|seconds?)$/.test(u) ? 's' : /^(m|min|mins|minutes?)$/.test(u) ? 'min' : null;
  }
  if (c.weight >= 0) c.weightUnit = weightUnitOf(bracket(h[c.weight]));
  if (c.distance >= 0) c.distanceUnit = distanceUnitOf(bracket(h[c.distance]));
  return c;
}

// ─── Dates ───────────────────────────────────────────────────
// Read by hand, never with new Date(text): phones read text dates differently,
// and Strong writes local time with no time zone ("2024-03-05 18:30:00").

interface Wall {
  y: number; mo: number; d: number; h: number; mi: number; s: number;
  /** Minutes east of UTC when the file says so; null for local time. */
  offsetMin: number | null;
}

const ISO_DATE = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:[.,]\d+)?)?)?\s*(z|utc|gmt|[+-]\d{2}(?::?\d{2})?)?$/i;
const YMD_SLASH = /^(\d{4})[/.](\d{1,2})[/.](\d{1,2}),?(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
const NUM_DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}),?(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap]\.?m\.?)?)?$/i;

function daysIn(y: number, mo: number): number {
  if (mo === 2) return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28;
  return [4, 6, 9, 11].includes(mo) ? 30 : 31;
}

function parseOffset(z: string): number {
  const t = z.toLowerCase();
  if (t === 'z' || t === 'utc' || t === 'gmt') return 0;
  const m = t.match(/^([+-])(\d{2}):?(\d{2})?$/);
  if (!m) return 0;
  const v = +m[2] * 60 + (m[3] ? +m[3] : 0);
  return m[1] === '-' ? -v : v;
}

/** Day-first or month-first, decided once for the whole file. */
function dayMonthOrder(values: string[]): { order: 'dmy' | 'mdy' | null; assumed: boolean } {
  let any = false, dayFirst = false, monthFirst = false;
  for (const v of values) {
    const m = v.trim().match(NUM_DATE);
    if (!m) continue;
    any = true;
    if (+m[1] > 12) dayFirst = true;
    if (+m[2] > 12) monthFirst = true;
  }
  if (!any) return { order: null, assumed: false };
  if (monthFirst && !dayFirst) return { order: 'mdy', assumed: false };
  return { order: 'dmy', assumed: !dayFirst };
}

function parseWall(raw: string, order: 'dmy' | 'mdy' | null, utc: boolean): Wall | null {
  const t = raw.trim();
  let y: number, mo: number, d: number;
  let h = 0, mi = 0, s = 0;
  let offsetMin: number | null = utc ? 0 : null;
  let m = t.match(ISO_DATE);
  if (m) {
    y = +m[1]; mo = +m[2]; d = +m[3];
    if (m[4] !== undefined) { h = +m[4]; mi = +m[5]; s = m[6] !== undefined ? +m[6] : 0; }
    if (m[7]) offsetMin = parseOffset(m[7]);
  } else if ((m = t.match(YMD_SLASH))) {
    y = +m[1]; mo = +m[2]; d = +m[3];
    if (m[4] !== undefined) { h = +m[4]; mi = +m[5]; s = m[6] !== undefined ? +m[6] : 0; }
  } else if ((m = t.match(NUM_DATE))) {
    if (order === 'mdy') { mo = +m[1]; d = +m[2]; } else { d = +m[1]; mo = +m[2]; }
    y = +m[3];
    if (m[4] !== undefined) {
      h = +m[4]; mi = +m[5]; s = m[6] !== undefined ? +m[6] : 0;
      const ap = m[7]?.toLowerCase().replace(/\./g, '');
      if (ap) {
        if (h < 1 || h > 12) return null;
        if (ap === 'pm' && h !== 12) h += 12;
        if (ap === 'am' && h === 12) h = 0;
      }
    }
  } else {
    return null;
  }
  if (y < 1990 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > daysIn(y, mo) || h > 23 || mi > 59 || s > 59) return null;
  return { y, mo, d, h, mi, s, offsetMin };
}

function wallTime(w: Wall): number {
  return w.offsetMin === null
    ? new Date(w.y, w.mo - 1, w.d, w.h, w.mi, w.s).getTime()
    : Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s) - w.offsetMin * 60000;
}

const p2 = (n: number) => String(n).padStart(2, '0');
/** The same Strong workout always gets the same id, so importing a file twice adds nothing twice. */
const wallId = (w: Wall) => `strong-${w.y}${p2(w.mo)}${p2(w.d)}${p2(w.h)}${p2(w.mi)}${p2(w.s)}`;

// ─── Numbers ─────────────────────────────────────────────────

/** null when the field is empty; NaN when something is there that isn't a number. */
function readNumber(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  let t = raw.trim();
  if (t === '') return null;
  if (t.includes(',') && !t.includes('.')) t = t.replace(',', '.'); // 62,5 written with a decimal comma
  const v = Number(t);
  return Number.isFinite(v) ? v : NaN;
}

/** Minutes; null when empty, NaN when unreadable. */
function readDuration(raw: string | undefined, unit: 's' | 'min' | null): number | null {
  if (raw === undefined) return null;
  const t = raw.trim().toLowerCase();
  if (!t) return null;
  if (unit) {
    const v = readNumber(t);
    return v === null || Number.isNaN(v) ? v : unit === 's' ? v / 60 : v;
  }
  const hms = t.match(/^(?:(\d+(?:\.\d+)?)\s*h[a-z]*)?\s*(?:(\d+(?:\.\d+)?)\s*m[a-z]*)?\s*(?:(\d+(?:\.\d+)?)\s*s[a-z]*)?$/);
  if (hms && (hms[1] || hms[2] || hms[3])) return +(hms[1] ?? 0) * 60 + +(hms[2] ?? 0) + +(hms[3] ?? 0) / 60;
  const colon = t.match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
  if (colon) return +colon[1] * 60 + +colon[2] + (colon[3] !== undefined ? +colon[3] / 60 : 0);
  const v = readNumber(t);
  if (v === null || Number.isNaN(v)) return v;
  return v > 300 ? v / 60 : v; // a bare number too big to be minutes is seconds
}

const LB = 0.45359237;
const round2 = (n: number) => Math.round(n * 100) / 100;
const METERS: Record<DistUnit, number> = { m: 1, km: 1000, mi: 1609.344, ft: 0.3048, yd: 0.9144 };

function convertWeight(w: number, from: Unit, to: Unit): number {
  if (from === to) return w;
  return round2(from === 'lbs' ? w * LB : w / LB);
}

// ─── Exercise names ──────────────────────────────────────────

/** Compares names the way a person would: case, apostrophes, dashes and spacing don't count. */
export function normName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[‘’'`]/g, '')
    .replace(/\s*&\s*/g, ' and ')
    .replace(/[‐-―_-]+/g, ' ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The id an imported exercise gets; the same as earlier imports, so they are found again. */
export function importId(name: string): string {
  return `import-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}

/**
 * Strong's own names for exercises the library has under another name. Only
 * the same movement on the same equipment is listed. A name that could mean
 * more than one exercise, such as "Triceps Extension (Cable)", is left out and
 * becomes a new exercise instead.
 */
export const STRONG_NAMES: Record<string, string> = {
  // Chest
  'bench press (barbell)': 'bb-bench-press',
  'bench press (dumbbell)': 'db-bench-press',
  'bench press (smith machine)': 'smith-bench',
  'bench press (cable)': 'cable-chest-press',
  'bench press close grip (barbell)': 'close-grip-bench',
  'bench press close grip (smith machine)': 'smith-close-grip-bench',
  'bench press reverse grip (barbell)': 'reverse-grip-bench',
  'incline bench press (barbell)': 'bb-incline-press',
  'incline bench press (dumbbell)': 'db-incline-press',
  'incline bench press (smith machine)': 'smith-incline-bench',
  'decline bench press (barbell)': 'bb-decline-press',
  'decline bench press (dumbbell)': 'db-decline-press',
  'decline bench press (smith machine)': 'smith-decline-bench',
  'floor press (barbell)': 'bb-floor-press',
  'floor press (dumbbell)': 'db-floor-press',
  'chest fly (dumbbell)': 'db-fly',
  'chest fly (band)': 'band-chest-fly',
  'chest fly (machine)': 'machine-fly',
  'chest fly (cable)': 'cable-fly',
  'incline chest fly (dumbbell)': 'db-incline-fly',
  'decline chest fly (dumbbell)': 'db-decline-fly',
  'pec deck (machine)': 'pec-deck',
  'chest press (machine)': 'chest-press-machine',
  'incline chest press (machine)': 'incline-chest-press-machine',
  'decline chest press (machine)': 'decline-chest-press-machine',
  'iso lateral chest press (machine)': 'hammer-strength-chest-press',
  'chest dip': 'dip-chest',
  'chest dip (assisted)': 'assisted-dip',
  'chest dip (weighted)': 'weighted-dip',
  'push up (band)': 'band-push-up',
  'push up (weighted)': 'weighted-push-up',
  // Back
  'bent over row (barbell)': 'bb-row',
  'bent over row underhand (barbell)': 'yates-row',
  'bent over one arm row (dumbbell)': 'db-row',
  'bent over row (band)': 'band-row',
  'bent over row (smith machine)': 'smith-row',
  'pendlay row (barbell)': 'pendlay-row',
  'seated row (cable)': 'seated-cable-row',
  'seated row (machine)': 'machine-row',
  'seated wide grip row (cable)': 'wide-grip-cable-row',
  'iso lateral row (machine)': 'iso-lateral-row',
  'incline row (dumbbell)': 'db-chest-supported-row',
  'inverted row (bodyweight)': 'inverted-row',
  'pull up (assisted)': 'assisted-pull-up',
  'pull up (band)': 'band-assisted-pull-up',
  'pull up (weighted)': 'weighted-pull-up',
  'chin up (weighted)': 'weighted-chin-up',
  'wide pull up': 'wide-grip-pull-up',
  'lat pulldown (cable)': 'lat-pulldown',
  'lat pulldown (machine)': 'machine-pulldown',
  'lat pulldown (single arm)': 'single-arm-pulldown',
  'lat pulldown (band)': 'band-lat-pulldown',
  'lat pulldown underhand (cable)': 'reverse-grip-pulldown',
  'lat pulldown wide grip (cable)': 'wide-grip-pulldown',
  'lat pulldown close grip (cable)': 'close-grip-pulldown',
  'straight arm pulldown (cable)': 'straight-arm-pulldown',
  'pullover (dumbbell)': 'db-pullover',
  'pullover (machine)': 'machine-pullover',
  'pullover (cable)': 'cable-pullover',
  'deadlift (barbell)': 'deadlift',
  'deadlift (trap bar)': 'trap-bar-deadlift',
  'deficit deadlift (barbell)': 'deficit-deadlift',
  'rack pull (barbell)': 'rack-pull',
  'sumo deadlift (barbell)': 'sumo-deadlift',
  'sumo deadlift high pull (barbell)': 'sumo-deadlift-high-pull',
  'romanian deadlift (barbell)': 'rdl',
  'romanian deadlift (dumbbell)': 'db-rdl',
  'stiff leg deadlift (barbell)': 'stiff-leg-deadlift',
  'snatch grip deadlift (barbell)': 'snatch-grip-deadlift',
  'good morning (barbell)': 'good-morning',
  'face pull (cable)': 'cable-face-pull',
  'face pull (band)': 'band-face-pull',
  'shrug (barbell)': 'bb-shrug',
  'shrug (dumbbell)': 'db-shrug',
  'shrug (smith machine)': 'smith-shrug',
  'shrug (machine)': 'machine-shrug',
  'shrug (cable)': 'cable-shrug',
  'shrug (trap bar)': 'trap-bar-shrug',
  'deadlift high pull (barbell)': 'bb-high-pull',
  // Shoulders
  'overhead press (barbell)': 'ohp',
  'strict military press (barbell)': 'ohp',
  'overhead press (dumbbell)': 'db-shoulder-press',
  'seated overhead press (dumbbell)': 'db-shoulder-press',
  'seated overhead press (barbell)': 'seated-bb-press',
  'overhead press (smith machine)': 'smith-shoulder-press',
  'overhead press (band)': 'band-shoulder-press',
  'shoulder press (machine)': 'machine-shoulder-press',
  'push press (barbell)': 'push-press',
  'behind the neck press (barbell)': 'behind-neck-press',
  'arnold press (dumbbell)': 'arnold-press',
  'lateral raise (dumbbell)': 'db-lateral-raise',
  'lateral raise (cable)': 'cable-lateral-raise',
  'lateral raise (machine)': 'machine-lateral-raise',
  'lateral raise (band)': 'band-lateral-raise',
  'front raise (dumbbell)': 'db-front-raise',
  'front raise (cable)': 'cable-front-raise',
  'front raise (plate)': 'plate-front-raise',
  'reverse fly (dumbbell)': 'db-rear-delt-fly',
  'reverse fly (cable)': 'cable-rear-delt-fly',
  'reverse fly (machine)': 'reverse-pec-deck',
  'reverse fly (band)': 'band-rear-delt-fly',
  'upright row (barbell)': 'bb-upright-row',
  'upright row (dumbbell)': 'db-upright-row',
  'upright row (cable)': 'cable-upright-row',
  // Arms
  'bicep curl (barbell)': 'bb-curl',
  'bicep curl (dumbbell)': 'db-curl',
  'bicep curl (cable)': 'cable-curl',
  'bicep curl (machine)': 'machine-curl',
  'bicep curl (band)': 'band-curl',
  'bicep curl (ez bar)': 'ez-curl',
  'hammer curl (dumbbell)': 'hammer-curl',
  'hammer curl (cable)': 'cable-hammer-curl',
  'hammer curl (band)': 'band-hammer-curl',
  'incline curl (dumbbell)': 'incline-curl',
  'concentration curl (dumbbell)': 'concentration-curl',
  'preacher curl (barbell)': 'preacher-curl',
  'preacher curl (dumbbell)': 'db-preacher-curl',
  'preacher curl (machine)': 'machine-preacher-curl',
  'preacher curl (ez bar)': 'ez-preacher-curl',
  'preacher curl (cable)': 'cable-preacher-curl',
  'drag curl (barbell)': 'drag-curl',
  'zottman curl (dumbbell)': 'zottman-curl',
  'reverse curl (barbell)': 'reverse-curl',
  'reverse curl (dumbbell)': 'db-reverse-curl',
  'reverse curl (cable)': 'cable-reverse-curl',
  'reverse curl (ez bar)': 'ez-reverse-curl',
  'wrist curl (barbell)': 'wrist-curl',
  'wrist curl (dumbbell)': 'db-wrist-curl',
  'seated palms up wrist curl (dumbbell)': 'db-wrist-curl',
  'reverse wrist curl (barbell)': 'reverse-wrist-curl',
  'triceps pushdown (cable straight bar)': 'tricep-pushdown',
  'triceps pushdown': 'tricep-pushdown',
  'triceps pushdown (cable rope)': 'rope-pushdown',
  'triceps pushdown (band)': 'band-pushdown',
  'triceps extension (dumbbell)': 'db-tricep-ext',
  'triceps extension (machine)': 'machine-tricep-ext',
  'triceps kickback (dumbbell)': 'tricep-kickback',
  'skullcrusher (barbell)': 'skull-crusher',
  'skullcrusher (dumbbell)': 'db-skull-crusher',
  'skullcrusher (ez bar)': 'ez-skull-crusher',
  'triceps dip': 'dip-tricep',
  'triceps dip (assisted)': 'assisted-dip',
  'triceps dip (weighted)': 'weighted-dip',
  'jm press (barbell)': 'jm-press',
  // Legs
  'squat (barbell)': 'bb-squat',
  'squat (smith machine)': 'smith-squat',
  'squat (dumbbell)': 'db-squat',
  'squat (bodyweight)': 'bodyweight-squat',
  'squat (band)': 'band-squat',
  'front squat (barbell)': 'front-squat',
  'front squat (dumbbell)': 'db-front-squat',
  'goblet squat (kettlebell)': 'kb-goblet-squat',
  'goblet squat (dumbbell)': 'goblet-squat',
  'box squat (barbell)': 'box-squat',
  'overhead squat (barbell)': 'overhead-squat',
  'zercher squat (barbell)': 'zercher-squat',
  'pause squat (barbell)': 'pause-squat',
  'hack squat (machine)': 'hack-squat',
  'leg press (machine)': 'leg-press',
  'seated leg press (machine)': 'horizontal-leg-press',
  'leg extension (machine)': 'leg-extension',
  'lying leg curl (machine)': 'leg-curl',
  'seated leg curl (machine)': 'seated-leg-curl',
  'standing leg curl (machine)': 'standing-leg-curl',
  'lunge (barbell)': 'bb-lunge',
  'lunge (dumbbell)': 'db-lunge',
  'split squat (barbell)': 'bb-split-squat',
  'step up (dumbbell)': 'step-up',
  'hip thrust (barbell)': 'hip-thrust',
  'hip thrust (machine)': 'hip-thrust-machine',
  'hip thrust (smith machine)': 'smith-hip-thrust',
  'hip thrust (dumbbell)': 'db-hip-thrust',
  'glute bridge (barbell)': 'bb-glute-bridge',
  'glute kickback (machine)': 'machine-glute-kickback',
  'glute kickback (cable)': 'cable-glute-kickback',
  'hip abductor (machine)': 'hip-abduction',
  'hip adductor (machine)': 'hip-adduction',
  'hip abduction (cable)': 'cable-hip-abduction',
  'standing calf raise (machine)': 'standing-calf-raise',
  'standing calf raise (barbell)': 'bb-calf-raise',
  'standing calf raise (dumbbell)': 'db-calf-raise',
  'standing calf raise (smith machine)': 'smith-calf-raise',
  'standing calf raise (bodyweight)': 'bodyweight-calf-raise',
  'seated calf raise (machine)': 'seated-calf-raise',
  'seated calf raise (plate loaded)': 'seated-calf-raise',
  'seated calf raise (dumbbell)': 'seated-db-calf-raise',
  'calf press on leg press': 'leg-press-calf-raise',
  // Core
  'crunch (machine)': 'ab-crunch-machine',
  'crunch (stability ball)': 'swiss-ball-crunch',
  'crunch (weighted)': 'weighted-crunch',
  'ab wheel': 'ab-wheel',
  'flat leg raise': 'leg-raise',
  'leg raise (captains chair)': 'captains-chair-leg-raise',
  'side bend (dumbbell)': 'db-side-bend',
  'pallof press (cable)': 'pallof-press',
  // Olympic lifts and whole body
  'power clean (barbell)': 'clean',
  'clean and jerk (barbell)': 'clean-and-jerk',
  'hang clean (barbell)': 'hang-clean',
  'hang power clean (barbell)': 'hang-power-clean',
  'snatch (barbell)': 'snatch',
  'power snatch (barbell)': 'power-snatch',
  'hang snatch (barbell)': 'hang-snatch',
  'snatch pull (barbell)': 'snatch-pull',
  'clean pull (barbell)': 'clean-pull',
  'split jerk (barbell)': 'split-jerk',
  'push jerk (barbell)': 'push-jerk',
  'thruster (barbell)': 'thruster',
  'thruster (kettlebell)': 'kb-thruster',
  'thruster (dumbbell)': 'db-thruster',
  'kettlebell turkish get up': 'turkish-getup',
  'turkish get up (kettlebell)': 'turkish-getup',
  'ball slams': 'medicine-ball-slam',
  'jumping jack': 'jumping-jacks',
  // Cardio
  'running': 'outdoor-run',
  'running (treadmill)': 'treadmill-run',
  'walking': 'outdoor-walk',
  'walking (treadmill)': 'treadmill-walk',
  'cycling': 'outdoor-cycling',
  'cycling (indoor)': 'stationary-bike',
  'rowing (machine)': 'rowing-machine',
  'elliptical machine': 'elliptical',
  'stair stepper': 'stair-climber',
  'skierg': 'ski-erg',
  'air bike': 'assault-bike',
};

// For a new exercise: the body part its name points to. First match wins.
const MUSCLE_HINTS: [RegExp, MuscleGroup][] = [
  [/\b(clean|snatch|jerk|thrusters?|get up|man maker|complex|burpees?)\b/, 'full_body'],
  [/\b(calf|calves)\b/, 'calves'],
  [/\b(leg curl|hamstrings?|nordic|glute ham|romanian|rdl|stiff leg|good morning)\b/, 'hamstrings'],
  [/adduct/, 'adductors'],
  [/abduct|monster walk|lateral walk|clamshell|fire hydrant/, 'abductors'],
  [/\b(glutes?|hip thrusts?|bridges?|pull through|donkey kicks?)\b/, 'glutes'],
  [/\b(squats?|lunges?|leg press|leg extension|step ups?|sissy|wall sit)\b/, 'quads'],
  [/\b(rear delts?|reverse fly|face pulls?|reverse pec)\b/, 'rear_delts'],
  [/\b(lateral raises?|side raises?|upright rows?|y raises?|lu raises?)\b/, 'side_delts'],
  [/\b(front raises?|overhead press|shoulder press|military press|arnold|push press|neck press|z press|handstand)\b/, 'front_delts'],
  [/\b(shrugs?|farmers|carry|high pull|yoke)\b/, 'traps'],
  [/\b(running|run|jogging|walking|walk|cycling|bike|biking|spinning|swimming|hiking|rowing|rower|elliptical|stairs?|stepper|treadmill|jump rope|skipping|sprints?|aerobics|cardio|erg|jumping jacks?)\b/, 'cardio'],
  [/\b(pulldowns?|pull ups?|chin ups?|pullovers?|muscle ups?)\b/, 'lats'],
  [/\b(back extensions?|hyperextensions?|superman|deadlifts?|rack pulls?)\b/, 'lower_back'],
  [/\brows?\b/, 'upper_back'],
  [/\bchest dips?\b/, 'chest'],
  [/\b(triceps?|pushdowns?|skull ?crushers?|dips?|kickbacks?|close grip|jm press|french press)\b/, 'triceps'],
  [/\b(bench|chest|fly|flyes?|pec|push ups?|press ups?|crossovers?|floor press)\b/, 'chest'],
  [/\b(wrist|forearms?|grip|reverse curl|roller|dead hang|gripper|pinch)\b/, 'forearms'],
  [/\b(curls?|biceps?)\b/, 'biceps'],
  [/\b(crunch(es)?|planks?|sit ups?|abs?|leg raises?|knee raises?|twists?|wood ?chops?|oblique|v ups?|toes to bar|hollow|rollouts?|ab wheel|side bends?|knees to elbows|jackknife|dead bugs?|bird dogs?|pallof|flutter|l sit|dragon flag|core)\b/, 'core'],
];

export function guessMuscle(norm: string): MuscleGroup {
  for (const [re, muscle] of MUSCLE_HINTS) if (re.test(norm)) return muscle;
  return 'full_body';
}

function guessCategory(norm: string, muscle: MuscleGroup): ExerciseCategory {
  if (muscle === 'cardio') return 'cardio';
  if (/\((barbell|ez bar|trap bar|safety bar)/.test(norm)) return 'barbell';
  if (/\(dumbbell/.test(norm)) return 'dumbbell';
  if (/\(smith machine/.test(norm)) return 'smith_machine';
  if (/\((machine|plate loaded|lever)/.test(norm)) return 'machine';
  if (/\(cable/.test(norm)) return 'cable';
  if (/\(band/.test(norm)) return 'band';
  if (/\(kettlebell/.test(norm)) return 'kettlebell';
  if (/\((bodyweight|assisted|weighted)/.test(norm)) return 'bodyweight';
  return 'other';
}

function guessForce(norm: string): ExerciseForce {
  return /\b(planks?|hold|hang|wall sit|l sit|carry|stretch(ing)?|yoga)\b/.test(norm) ? 'static' : 'compound';
}

// ─── The plan ────────────────────────────────────────────────

export type MatchHow = 'same name' | 'earlier import' | 'matched' | 'new';

export interface MappingRow {
  /** The name as Strong wrote it. */
  strongName: string;
  exerciseId: string;
  exerciseName: string;
  how: MatchHow;
  muscle: MuscleGroup;
  /** Sets of it being imported. */
  sets: number;
}

export interface StrongPlan {
  /** Workouts to add, oldest first. */
  toAdd: Workout[];
  /** Exercises to add for names GymApp doesn't have (only those the workouts use). */
  newExercises: Exercise[];
  /** Every exercise in the workouts being added, and where it goes. */
  mapping: MappingRow[];
  workoutsInFile: number;
  /** Workouts in the file that are already in the log. */
  duplicates: number;
  /** Sets in the workouts being added, warm-ups included. */
  sets: number;
  first: number | null;
  last: number | null;
  weight: { file: Unit | 'mixed' | null; app: Unit; converted: boolean };
  /** The unit used for distances the file gives no unit for, if any. */
  distanceAssumed: DistUnit | null;
  dateOrderAssumed: boolean;
  skipped: {
    emptySets: number;
    restTimers: number;
    noExercise: number;
    badDates: number;
    emptyWorkouts: number;
    unreadable: number;
  };
  /** How big the saved log would be. */
  projectedBytes: number;
  tooBig: boolean;
}

export interface StrongImportInput {
  csv: string;
  /** The log as it is now. */
  existing: Workout[];
  /** Every exercise GymApp knows: the library (with any edits) and custom ones. */
  exercises: Exercise[];
  weightUnit: Unit;
}

interface Row {
  exercise: string;
  kind: SetKind;
  weight: number;
  reps: number;
  distance: number;
  seconds: number;
  rpe?: number;
  notes: string;
}

interface Group {
  dateRaw: string;
  name: string;
  durationRaw: string;
  notes: string;
  rows: Row[];
}

const HOW_RANK: Record<MatchHow, number> = { 'same name': 0, 'earlier import': 1, matched: 2, new: 3 };
const THREE_HOURS = 3 * 60 * 60 * 1000;

const byNewestFirst = (a: Workout, b: Workout) => timeOf(b) - timeOf(a);
function timeOf(w: Workout): number {
  const t = Date.parse(w.startTime);
  return Number.isFinite(t) ? t : 0;
}

export function planStrongImport(input: StrongImportInput): StrongPlan {
  const text = input.csv.replace(/^﻿/, '');
  const delimiter = detectDelimiter(text);
  if (!delimiter) throw new Error(NOT_STRONG);
  const table = parseCsv(text, delimiter);
  const cols = table.length > 0 ? findColumns(table[0]) : null;
  if (!cols) throw new Error(NOT_STRONG);
  const body = table.slice(1);
  if (body.length === 0) throw new Error('This Strong file has no workouts in it. Nothing was imported.');

  const app = input.weightUnit;
  const skipped = { emptySets: 0, restTimers: 0, noExercise: 0, badDates: 0, emptyWorkouts: 0, unreadable: 0 };
  const fileUnits = new Set<Unit>();
  let weightUnknown = false;
  let distanceUnknown = false;
  const assumedDistance: DistUnit = app === 'kg' ? 'km' : 'mi';
  const dates = dayMonthOrder(body.map(r => (cols.date >= 0 ? r[cols.date] ?? '' : '')));

  // ── 1. Rows into workouts ──
  const groups = new Map<string, Group>();
  for (const r of body) {
    const get = (i: number) => (i >= 0 ? r[i] ?? '' : '');
    const dateRaw = get(cols.date).trim();
    const name = get(cols.workoutName).trim();
    const no = get(cols.workoutNo).trim();
    const key = no ? `#${no}` : `${dateRaw}\u0000${name}`;
    let g = groups.get(key);
    if (!g) {
      g = { dateRaw, name, durationRaw: '', notes: '', rows: [] };
      groups.set(key, g);
    }
    if (!g.dateRaw) g.dateRaw = dateRaw;
    if (!g.name) g.name = name;
    if (!g.durationRaw) g.durationRaw = get(cols.duration).trim();
    if (!g.notes) g.notes = get(cols.workoutNotes).trim();

    const order = get(cols.setOrder).trim().toLowerCase();
    if (/^rest/.test(order)) {
      skipped.restTimers++;
      continue;
    }
    const exercise = get(cols.exercise).trim();
    if (!exercise) {
      skipped.noExercise++;
      continue;
    }
    const kind: SetKind =
      order === 'w' || order.startsWith('warm') ? 'warmup'
      : order === 'd' || order.startsWith('drop') ? 'drop'
      : order === 'f' || order.startsWith('fail') ? 'failure'
      : 'normal';

    const read = (i: number) => {
      const v = readNumber(i >= 0 ? r[i] : undefined);
      if (v !== null && Number.isNaN(v)) {
        skipped.unreadable++;
        return null;
      }
      return v;
    };
    let weight = read(cols.weight) ?? 0;
    const reps = read(cols.reps) ?? 0;
    let distance = read(cols.distance) ?? 0;
    const seconds = read(cols.seconds) ?? 0;
    const rpe = read(cols.rpe);

    if (weight !== 0) {
      const unit = (cols.weightUnitCol >= 0 ? weightUnitOf(get(cols.weightUnitCol)) : null) ?? cols.weightUnit;
      if (unit) {
        fileUnits.add(unit);
        weight = convertWeight(weight, unit, app);
      } else {
        weightUnknown = true;
      }
    }
    if (distance !== 0) {
      const unit = (cols.distanceUnitCol >= 0 ? distanceUnitOf(get(cols.distanceUnitCol)) : null) ?? cols.distanceUnit;
      if (!unit) distanceUnknown = true;
      distance = round2(distance * METERS[unit ?? assumedDistance]);
    }
    if (weight === 0 && reps === 0 && distance === 0 && seconds === 0) {
      skipped.emptySets++;
      continue;
    }
    const row: Row = { exercise, kind, weight, reps, distance, seconds, notes: get(cols.notes).trim() };
    if (rpe !== null && rpe > 0 && rpe <= 10) row.rpe = rpe;
    g.rows.push(row);
  }

  // ── 2. Workouts that can be imported ──
  interface Ready { wall: Wall; g: Group }
  const ready: Ready[] = [];
  for (const g of groups.values()) {
    const wall = parseWall(g.dateRaw, dates.order, cols.dateUtc);
    if (!wall) skipped.badDates++;
    else if (g.rows.length === 0) skipped.emptyWorkouts++;
    else ready.push({ wall, g });
  }

  // ── 3. Where each exercise goes ──
  const names = new Map<string, { display: string; sets: number }>();
  for (const { g } of ready) {
    for (const r of g.rows) {
      const k = normName(r.exercise);
      const n = names.get(k);
      if (n) n.sets++;
      else names.set(k, { display: r.exercise, sets: 1 });
    }
  }
  const mapping = resolveExercises(names, input.exercises, usageOf(input.existing));

  // ── 4. The workouts ──
  const existingIds = new Set(input.existing.map(w => w.id));
  const existing = input.existing.map(w => ({
    t: Date.parse(w.startTime),
    ids: new Set(w.exercises.map(e => e.exerciseId)),
    name: normName(w.name ?? ''),
  }));
  const usedIds = new Set<string>();
  const toAdd: Workout[] = [];
  let duplicates = 0;
  for (const { wall, g } of ready) {
    const blocks = new Map<string, Row[]>();
    for (const r of g.rows) {
      const k = normName(r.exercise);
      const list = blocks.get(k);
      if (list) list.push(r);
      else blocks.set(k, [r]);
    }
    const exercises: WorkoutExercise[] = [];
    for (const [k, rows] of blocks) {
      const target = mapping.get(k)!;
      const shared = rows[0].notes && rows.every(r => r.notes === rows[0].notes) ? rows[0].notes : '';
      let working = 0;
      let warm = 0;
      const sets = rows.map(r => {
        const set: WorkoutSet = {
          id: generateId(),
          setNumber: r.kind === 'warmup' ? ++warm : ++working,
          weight: r.weight,
          reps: r.reps,
          completed: true,
        };
        if (r.kind === 'warmup') set.isWarmup = true;
        if (r.kind === 'drop') set.isDropset = true;
        if (r.kind === 'failure') set.isFailure = true;
        if (r.rpe !== undefined) set.rpe = r.rpe;
        if (r.distance) set.distance = r.distance;
        if (r.seconds) set.seconds = r.seconds;
        if (!shared && r.notes) set.notes = r.notes;
        return set;
      });
      const entry: WorkoutExercise = {
        id: generateId(),
        exerciseId: target.exercise.id,
        exercise: target.exercise,
        sets,
        order: exercises.length,
      };
      if (shared) entry.notes = shared;
      exercises.push(entry);
    }

    const t = wallTime(wall);
    const minutes = readDuration(g.durationRaw, cols.durationUnit);
    if (minutes !== null && Number.isNaN(minutes)) skipped.unreadable++;
    const duration = minutes !== null && minutes > 0 ? minutes : 0;
    let id = wallId(wall);
    for (let n = 2; usedIds.has(id); n++) id = `${wallId(wall)}-${n}`;
    usedIds.add(id);
    const workout: Workout = {
      id,
      name: g.name || 'Workout',
      startTime: new Date(t).toISOString(),
      exercises,
      totalVolume: exercises.reduce((sum, e) => sum + calculateVolume(e.sets), 0),
      totalSets: exercises.reduce((sum, e) => sum + e.sets.filter(s => s.completed && !s.isWarmup).length, 0),
      duration: Math.round(duration),
    };
    if (duration > 0) workout.endTime = new Date(t + Math.round(duration * 60) * 1000).toISOString();
    if (g.notes) workout.notes = g.notes;

    // Already in the log: imported before, or the same session logged in GymApp too.
    const name = normName(workout.name);
    const dup =
      existingIds.has(id) ||
      existing.some(e =>
        Number.isFinite(e.t) && Math.abs(e.t - t) <= THREE_HOURS &&
        (e.name === name || exercises.some(x => e.ids.has(x.exerciseId))));
    if (dup) duplicates++;
    else toAdd.push(workout);
  }
  toAdd.sort((a, b) => timeOf(a) - timeOf(b));

  // ── 5. What it adds up to ──
  const setsOf = new Map<string, number>();
  for (const w of toAdd) for (const e of w.exercises) setsOf.set(e.exerciseId, (setsOf.get(e.exerciseId) ?? 0) + e.sets.length);
  const rows: MappingRow[] = [];
  const newExercises: Exercise[] = [];
  for (const [k, m] of mapping) {
    const sets = setsOf.get(m.exercise.id);
    if (!sets) continue;
    rows.push({
      strongName: names.get(k)!.display,
      exerciseId: m.exercise.id,
      exerciseName: m.exercise.name,
      how: m.how,
      muscle: m.exercise.primaryMuscle,
      sets,
    });
    if (m.how === 'new') newExercises.push(m.exercise);
  }
  rows.sort((a, b) => a.strongName.localeCompare(b.strongName));

  const merged = [...input.existing, ...toAdd].sort(byNewestFirst);
  const projectedBytes = utf8Length(JSON.stringify(merged));
  return {
    toAdd,
    newExercises,
    mapping: rows,
    workoutsInFile: groups.size,
    duplicates,
    sets: toAdd.reduce((n, w) => n + w.exercises.reduce((m, e) => m + e.sets.length, 0), 0),
    first: toAdd.length ? timeOf(toAdd[0]) : null,
    last: toAdd.length ? timeOf(toAdd[toAdd.length - 1]) : null,
    weight: {
      file: weightUnknown && fileUnits.size === 0 ? null : fileUnits.size > 1 ? 'mixed' : fileUnits.size === 1 ? [...fileUnits][0] : null,
      app,
      converted: [...fileUnits].some(u => u !== app),
    },
    distanceAssumed: distanceUnknown ? assumedDistance : null,
    dateOrderAssumed: dates.assumed,
    skipped,
    projectedBytes,
    tooBig: projectedBytes > SAFE_VALUE_BYTES,
  };
}

function usageOf(workouts: Workout[]): Map<string, number> {
  const usage = new Map<string, number>();
  for (const w of workouts) for (const e of w.exercises) usage.set(e.exerciseId, (usage.get(e.exerciseId) ?? 0) + 1);
  return usage;
}

/**
 * Decides where every Strong exercise goes. Two different Strong exercises
 * never end up as one: if two would, the stronger claim keeps it (exact name
 * first, then more sets) and the other is added as a new exercise.
 */
function resolveExercises(
  names: Map<string, { display: string; sets: number }>,
  known: Exercise[],
  usage: Map<string, number>,
): Map<string, { exercise: Exercise; how: MatchHow }> {
  const byId = new Map(known.map(e => [e.id, e]));
  const byName = new Map<string, Exercise[]>();
  for (const e of known) {
    const k = normName(e.name);
    const list = byName.get(k);
    if (list) list.push(e);
    else byName.set(k, [e]);
  }
  const score = (e: Exercise) => (usage.get(e.id) ?? 0) * 2 + (LIBRARY_MUSCLE.has(e.id) ? 1 : 0);

  const claims = new Map<string, { exercise: Exercise | null; how: MatchHow }>();
  for (const [k, info] of names) {
    const same = byName.get(k);
    if (same?.length) {
      claims.set(k, { exercise: same.reduce((a, b) => (score(b) > score(a) ? b : a)), how: 'same name' });
      continue;
    }
    const earlier = byId.get(importId(info.display));
    if (earlier) {
      claims.set(k, { exercise: earlier, how: 'earlier import' });
      continue;
    }
    const alias = STRONG_NAMES[k];
    const target = alias ? byId.get(alias) : undefined;
    claims.set(k, target ? { exercise: target, how: 'matched' } : { exercise: null, how: 'new' });
  }

  // One GymApp exercise per Strong exercise.
  const holder = new Map<string, string>();
  for (const [k, c] of claims) {
    if (!c.exercise) continue;
    const other = holder.get(c.exercise.id);
    if (!other) {
      holder.set(c.exercise.id, k);
      continue;
    }
    const o = claims.get(other)!;
    const better =
      HOW_RANK[c.how] - HOW_RANK[o.how] ||
      names.get(other)!.sets - names.get(k)!.sets ||
      (k < other ? -1 : 1);
    const loser = better < 0 ? other : k;
    if (better < 0) holder.set(c.exercise.id, k);
    claims.set(loser, { exercise: null, how: 'new' });
  }

  const taken = new Set(known.map(e => e.id));
  const result = new Map<string, { exercise: Exercise; how: MatchHow }>();
  for (const [k, c] of claims) {
    if (c.exercise) {
      result.set(k, { exercise: c.exercise, how: c.how });
      continue;
    }
    const display = names.get(k)!.display;
    let id = importId(display);
    for (let n = 2; taken.has(id); n++) id = `${importId(display)}-${n}`;
    taken.add(id);
    const muscle = guessMuscle(k);
    result.set(k, {
      exercise: {
        id,
        name: display,
        primaryMuscle: muscle,
        secondaryMuscles: [],
        category: guessCategory(k, muscle),
        force: guessForce(k),
        isCustom: true,
      },
      how: 'new',
    });
  }
  return result;
}

// ─── What to tell the user ───────────────────────────────────

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function day(t: number | null): string {
  if (t === null) return '';
  const d = new Date(t);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
function thousands(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
function count(n: number, word: string): string {
  return `${thousands(n)} ${word}${n === 1 ? '' : 's'}`;
}

function skippedLines(p: StrongPlan): string[] {
  const s = p.skipped;
  const out: string[] = [];
  if (s.badDates) out.push(`${count(s.badDates, 'workout')} with a date that can't be read will be left out.`);
  if (s.emptyWorkouts) out.push(`${count(s.emptyWorkouts, 'workout')} with no sets will be left out.`);
  if (s.emptySets) out.push(`${count(s.emptySets, 'empty set')} (no weight, reps, time or distance) will be left out.`);
  if (s.noExercise) out.push(`${count(s.noExercise, 'row')} with no exercise name will be left out.`);
  if (s.unreadable) out.push(`${count(s.unreadable, 'value')} that aren't numbers will be left out.`);
  return out;
}

/** The text of the "Import from Strong?" question. */
export function describePlan(p: StrongPlan): string {
  const lines: string[] = [];
  lines.push(`${count(p.toAdd.length, 'workout')}, ${count(p.sets, 'set')}, from ${day(p.first)} to ${day(p.last)}.`);
  const added = p.newExercises.length;
  lines.push(`${count(p.mapping.length, 'exercise')}: ${p.mapping.length - added} already in GymApp, ${added} to be added.`);
  const w = p.weight;
  if (w.file === null) {
    if (p.toAdd.some(x => x.exercises.some(e => e.sets.some(s => s.weight !== 0)))) {
      lines.push(`The file doesn't say kg or lbs, so weights are read as ${w.app}, GymApp's unit.`);
    }
  } else if (w.file === 'mixed') {
    lines.push(`Weights are in kg and lbs; all will be in ${w.app}.`);
  } else if (w.converted) {
    lines.push(`Weights are in ${w.file} and will be changed to ${w.app}.`);
  } else {
    lines.push(`Weights are in ${w.file}, as in GymApp.`);
  }
  if (p.distanceAssumed) lines.push(`Distances don't say their unit, so they're read as ${p.distanceAssumed}.`);
  if (p.dateOrderAssumed) lines.push('Dates are read day first: 5/3 is 5 March.');
  if (p.duplicates) lines.push(`${count(p.duplicates, 'workout')} already in your log will be left out.`);
  lines.push(...skippedLines(p));
  lines.push('Nothing already in your log is changed.');
  return lines.join('\n\n');
}

/** Where every Strong exercise goes. */
export function describeMapping(p: StrongPlan): string {
  const matched = p.mapping.filter(m => m.how !== 'new');
  const added = p.mapping.filter(m => m.how === 'new');
  const parts: string[] = [];
  if (matched.length) {
    parts.push(`Already in GymApp (${matched.length})\n` + matched.map(m => `${m.strongName} → ${m.exerciseName}`).join('\n'));
  }
  if (added.length) {
    parts.push(`To be added (${added.length})\n` + added.map(m => `${m.strongName}: ${MUSCLE_GROUP_LABELS[m.muscle]}`).join('\n'));
  }
  return parts.join('\n\n');
}

/** Why there's nothing to import. */
export function describeNothing(p: StrongPlan): string {
  if (p.duplicates > 0 && p.duplicates === p.workoutsInFile) {
    return `All ${count(p.duplicates, 'workout')} in this file are already in your log. Nothing was imported.`;
  }
  return ['No workouts in this file could be imported. Nothing was imported.', ...skippedLines(p)].join('\n\n');
}

/** After the import. */
export function describeDone(p: StrongPlan): string {
  const added = p.newExercises.length;
  return (
    `Added ${count(p.toAdd.length, 'workout')}` +
    (added ? ` and ${count(added, 'new exercise')}` : '') +
    '. Your records were worked out again from the whole log.'
  );
}

/** When the log would be too big to keep. */
export function describeTooBig(p: StrongPlan): string {
  const mb = (n: number) => (n / 1e6).toFixed(1);
  return `This would make your log ${mb(p.projectedBytes)} MB, more than the ${mb(SAFE_VALUE_BYTES)} MB the phone can safely keep in one place. Nothing was imported.`;
}
