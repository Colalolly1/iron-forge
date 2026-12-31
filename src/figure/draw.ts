// Turns a body and its equipment into flat outlines, in the order to paint them.
//
// Two inks only, for e-ink: the body is filled, equipment is outlined, and the
// muscles being worked are striped. Nothing is told apart by a shade of grey.
// The inks are named, not coloured, so the same drawing works light or dark.

import { Body, Chain } from './body';
import { Solid, spread } from './kit';
import { add, at, cross, dot, hull, mix3, mul, rad, square, sub, unit, V2, V3 } from './vec';

export type Ink = 'ink' | 'paper' | 'none';

export interface Stroke {
  d: string;
  fill: Ink;
  line: Ink;
  /** In drawing units, like the points. */
  width: number;
  dash?: string;
  butt?: boolean;
  /** On the stripes of a muscle: which one, how strongly, and its whole outline. For a colour screen, which can fill it instead. */
  muscle?: { zone: Zone; strong: boolean; area: string };
}

/** Muscles that can be striped. */
export type Zone =
  | 'chest' | 'lats' | 'upper_back' | 'lower_back' | 'traps'
  | 'front_delts' | 'side_delts' | 'rear_delts'
  | 'biceps' | 'triceps' | 'forearms'
  | 'quads' | 'hamstrings' | 'glutes' | 'adductors' | 'abductors' | 'calves' | 'shins' | 'core';

export interface View {
  /** 0 is from the side, facing right; 90 is face on; -45 from behind the shoulder. */
  yaw: number;
  /** How far the eye is above. */
  pitch: number;
}

interface Eye { right: V3; up: V3; to: V3 }

export function eyeOf(v: View): Eye {
  const a = rad(v.yaw);
  const p = rad(v.pitch);
  const to: V3 = [Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p)];
  const right: V3 = [Math.cos(a), 0, -Math.sin(a)];
  return { right, up: cross(to, right), to };
}

const flat = (e: Eye, p: V3): V2 => [dot(p, e.right), -dot(p, e.up)];
const near = (e: Eye, p: V3) => dot(p, e.to);

const n1 = (n: number) => String(Math.round(n * 10) / 10);
const path = (pts: V2[], closed = true) => `M${pts.map(p => `${n1(p[0])} ${n1(p[1])}`).join('L')}${closed ? 'Z' : ''}`;

/** Things painted together, sorted against the rest by how near they are. */
interface Group { near: number; strokes: Stroke[] }

const RING = 26;
type Ball = [V3, number];

/** The outline of several balls pulled together, like clay over a frame. */
function blob(e: Eye, balls: Ball[]): V2[] {
  const pts: V2[] = [];
  for (const [c, r] of balls) {
    const [x, y] = flat(e, c);
    for (let i = 0; i < RING; i++) {
      const w = (i / RING) * Math.PI * 2;
      pts.push([x + Math.cos(w) * r, y + Math.sin(w) * r]);
    }
  }
  return hull(pts);
}

/** The gap left round each part of the body, so an arm across the chest still reads. */
const EDGE = 2.2;

const skin = (pts: V2[]): Stroke => ({ d: path(pts), fill: 'ink', line: 'none', width: 0 });
const edge = (pts: V2[], w = EDGE): Stroke => ({ d: path(pts), fill: 'paper', line: 'paper', width: w });

// ─── Stripes over the working muscles ───────────────────────────────────────

/** Parallel lines kept inside a convex outline. */
function stripes(pts: V2[], gap: number, slant: number): string {
  const a = rad(slant);
  const dir: V2 = [Math.cos(a), Math.sin(a)];
  const nor: V2 = [-dir[1], dir[0]];
  const reach = pts.map(p => p[0] * nor[0] + p[1] * nor[1]);
  const lo = Math.min(...reach);
  const hi = Math.max(...reach);
  let d = '';
  for (let s = lo + gap * 0.6; s < hi; s += gap) {
    const cuts: number[] = [];
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length];
      const dp = p[0] * nor[0] + p[1] * nor[1] - s;
      const dq = q[0] * nor[0] + q[1] * nor[1] - s;
      if ((dp < 0) === (dq < 0)) return;
      const t = dp / (dp - dq);
      cuts.push((p[0] + (q[0] - p[0]) * t) * dir[0] + (p[1] + (q[1] - p[1]) * t) * dir[1]);
    });
    if (cuts.length < 2) continue;
    const [u, v] = [Math.min(...cuts) + 0.5, Math.max(...cuts) - 0.5];
    if (v - u < 1) continue;
    d += `M${n1(dir[0] * u + nor[0] * s)} ${n1(dir[1] * u + nor[1] * s)}L${n1(dir[0] * v + nor[0] * s)} ${n1(dir[1] * v + nor[1] * s)}`;
  }
  return d;
}

/**
 * A patch of a rounded limb or trunk: from t0 to t1 along the bone, `half`
 * degrees either side of the way it faces. Only the part turned to the eye.
 */
function patch(
  e: Eye, a: V3, b: V3, ra: number, rb: number, face: V3, half: number, t0: number, t1: number, strong: boolean, zone: Zone,
): Stroke[] {
  const axis = unit(sub(b, a));
  const f = square(face, axis, [1, 0, 0]);
  const g = cross(axis, f);
  const pts: V2[] = [];
  const N = 12;
  for (let i = 0; i <= N; i++) {
    const w = rad(-half + (2 * half * i) / N);
    const nor = add(mul(f, Math.cos(w)), mul(g, Math.sin(w)));
    if (dot(nor, e.to) < 0.1) continue;
    for (let k = 0; k <= 6; k++) {
      const s = k / 6;
      const t = t0 + (t1 - t0) * s;
      // Rounded ends: a muscle, not a cuff.
      const pinch = Math.sqrt(Math.max(0, 1 - Math.pow(2 * s - 1, 4)));
      const wide = rad((-half + (2 * half * i) / N) * (0.35 + 0.65 * pinch));
      const nn = add(mul(f, Math.cos(wide)), mul(g, Math.sin(wide)));
      if (dot(nn, e.to) < 0.05) continue;
      pts.push(flat(e, at(mix3(a, b, t), [nn, (ra + (rb - ra) * t) * 0.92])));
    }
  }
  if (pts.length < 3) return [];
  const h = hull(pts);
  if (h.length < 3) return [];
  const d = stripes(h, strong ? 3 : 3.6, -40);
  if (!d) return [];
  return [{ d, fill: 'none', line: 'paper', width: strong ? 1.5 : 0.6, butt: true, muscle: { zone, strong, area: path(h) } }];
}

// ─── The body ───────────────────────────────────────────────────────────────

type Mark = (zone: Zone) => 0 | 1 | 2;

/**
 * One limb: the two bones, whichever is nearer painted last, joined at the
 * bend so it reads as one limb and still shows when it folds over itself.
 */
function limbGroup(e: Eye, c: Chain, leg: boolean, mark: Mark, side: V3, head: V3): Group[] {
  const { a, b } = c;
  const back = mul(c.face, -1);
  const along = unit(sub(b, a));
  const next = unit(sub(c.c, b));
  const upper: Ball[] = leg
    ? [[a, 8.6], [at(a, [along, 14], [c.face, 0.8]), 8.4], [at(b, [along, -8]), 6.4], [b, 5.9]]
    : [[a, 6], [at(a, [along, 5]), 6.3], [at(a, [along, 14], [c.face, 0.5]), 5.4], [b, 4.1]];
  const shinBack = square(back, next, back);
  const lower: Ball[] = leg
    ? [[b, 5.7], [at(b, [next, 12], [shinBack, 1.7]), 5.5], [at(b, [next, 20], [shinBack, 0.9]), 4.8], [c.c, 3.3]]
    : [[b, 4.1], [at(b, [next, 7]), 4.6], [at(b, [next, 23]), 3]];
  const upPts = blob(e, upper);
  const lowPts = blob(e, lower);

  const upMarks: Stroke[] = [];
  const lowMarks: Stroke[] = [];
  const put = (list: Stroke[], zone: Zone, from: V3, to: V3, ra: number, rb: number, face: V3, half: number, t0: number, t1: number) => {
    const m = mark(zone);
    if (m) list.push(...patch(e, from, to, ra, rb, face, half, t0, t1, m === 2, zone));
  };
  if (leg) {
    const inner = square(mul(side, -1), along, [0, 0, 1]);
    put(upMarks, 'quads', a, b, 9.2, 6.4, c.face, 96, 0.14, 0.9);
    put(upMarks, 'hamstrings', a, b, 8.8, 6.2, back, 92, 0.22, 0.92);
    put(upMarks, 'glutes', at(a, [along, -8]), at(a, [along, 12]), 9, 8.8, unit(add(back, mul(side, 0.35))), 78, 0, 1);
    // On the trunk too: the thigh is painted over the side of the hip.
    put(upMarks, 'abductors', at(a, [along, -8]), at(a, [along, 11]), 9, 8.7, square(side, along, [0, 0, 1]), 58, 0, 1);
    put(upMarks, 'adductors', a, b, 9, 6, inner, 52, 0.06, 0.62);
    put(lowMarks, 'shins', b, c.c, 6, 3.6, mul(shinBack, -1), 92, 0.08, 0.72);
    put(lowMarks, 'calves', b, c.c, 7.6, 3.6, shinBack, 98, 0.06, 0.6);
  } else {
    // The side of the shoulder faces out when the arm hangs, and up once it is out level.
    const outer = square(at(side, [head, Math.max(0, dot(along, side))]), along, [0, 1, 0]);
    put(upMarks, 'biceps', a, b, 5.6, 4, c.face, 88, 0.34, 0.92);
    put(upMarks, 'triceps', a, b, 5.8, 4, back, 92, 0.26, 0.92);
    put(upMarks, 'front_delts', a, b, 6.3, 5.4, unit(add(c.face, mul(outer, 0.3))), 72, -0.1, 0.4);
    put(upMarks, 'side_delts', a, b, 6.3, 5.4, outer, 84, -0.1, 0.42);
    put(upMarks, 'rear_delts', a, b, 6.3, 5.4, unit(add(back, mul(outer, 0.3))), 72, -0.1, 0.4);
    if (mark('forearms')) put(lowMarks, 'forearms', b, c.c, 4.6, 2.8, e.to, 80, 0.06, 0.66);
  }

  // Which bone is in front where they overlap: compare them away from the joint.
  const upNear = near(e, mix3(a, b, 0.4));
  const lowNear = near(e, mix3(b, c.c, 0.6));
  // The line round a limb stops short of its joints. So the arm runs into the
  // shoulder and the shin into the thigh, and a line appears only where one
  // part really passes in front of another.
  const upEdge = edge(blob(e, upper.slice(1).map(([p, r], i): Ball => (i === 0 ? [at(p, [along, leg ? 5 : 3]), r] : [p, r]))));
  const upFree = edge(blob(e, [[at(a, [along, leg ? 19 : 8]), upper[1][1]], [at(b, [along, leg ? -12 : -8]), upper[2][1]]]));
  const lowFree = edge(blob(e, [[at(b, [next, leg ? 14 : 9]), lower[1][1]], lower[lower.length - 1]]));
  const up = [skin(upPts), ...upMarks];
  const low = [skin(lowPts), ...lowMarks];
  const strokes = lowNear >= upNear
    ? [upEdge, edge(lowPts), ...up, lowFree, ...low]
    : [upEdge, edge(lowPts), ...low, upFree, ...up];

  const groups: Group[] = [{ near: (upNear + lowNear) / 2, strokes }];
  if (leg) {
    const heel = at(c.c, [square(sub(c.tip, c.c), next, c.face), -2.4], [next, 3.6]);
    const toe = at(c.tip, [unit(sub(c.tip, heel)), 4.5]);
    const foot = blob(e, [[c.c, 3.4], [heel, 3.3], [c.tip, 3], [toe, 2.1]]);
    groups[0].strokes.unshift(edge(foot));
    groups[0].strokes.push(edge(foot, 1.1), skin(foot), skin(blob(e, [[at(c.c, [next, -1.5]), 3.1]])));
  } else {
    const h = c.open
      ? blob(e, [[at(c.b, [next, 24]), 2.8], [at(c.c, [unit(sub(c.tip, c.c)), 1]), 3.4], [c.tip, 1.6]])
      : blob(e, [[at(c.b, [next, 26]), 2.9], [c.c, 3.9]]);
    // Fingers wrap round what is held, so a hand is painted just after it.
    groups.push({ near: near(e, c.c) + 4, strokes: [edge(h, 1.5), skin(h), skin(blob(e, [[at(c.b, [next, 23]), 2.8]]))] });
  }
  return groups;
}

function trunkGroups(e: Eye, b: Body, mark: Mark): Group[] {
  const [tu, tf, tr] = b.top;
  const [lu, lf, lr] = b.low;
  const both = (c: V3, r: V3, out: number, size: number): Ball[] => [[at(c, [r, out]), size], [at(c, [r, -out]), size]];
  const mr = mix3(tr, lr, 0.5);
  const ribs = at(b.neck, [tu, -16], [tf, 0.6]);
  const sh = at(b.neck, [tu, -4.5]);
  // The back runs level from the ribs over the shoulder blades to the neck. Without
  // the blades the outline falls away early and a flat back looks hunched.
  const blades = at(b.neck, [tu, -9], [tf, -1.4]);
  const pecs = at(b.neck, [tu, -12.5], [tf, 3.2]);
  // The tops of the shoulders go up and forward with the joint, in a shrug or a long reach.
  const tops = (size: number): Ball[] => [b.armR, b.armL].map(({ a }, i): Ball => {
    const d = sub(a, b.neck);
    return [at(sh, [tr, i ? -11.5 : 11.5], [tu, (dot(d, tu) + 2.5) * 0.9], [tf, dot(d, tf) * 0.8]), size];
  });
  const upper: Ball[] = [...tops(6.6), ...both(blades, tr, 8.4, 8.2), ...both(ribs, tr, 8.8, 9.3), ...both(pecs, tr, 7.4, 7.6)];
  const yoke = blob(e, upper);
  const slope = blob(e, [...tops(5.8), ...both(blades, tr, 5, 7.6), [at(b.neck, [tu, 2.5], [tf, -0.8]), 5.4]]);
  const middle = blob(e, [...both(ribs, tr, 8.4, 9.1), ...both(b.waist, mr, 6.2, 8)]);
  const belly = blob(e, [...both(b.waist, mr, 6.2, 8), ...both(b.hips, lr, 7.2, 9.2)]);
  const seat = blob(e, [...both(at(b.hips, [lf, -2], [lu, -1.5]), lr, 6.8, 9.2), ...both(b.hips, lr, 7.2, 9.2)]);
  const parts = [yoke, slope, middle, belly, seat];

  const marks: Stroke[] = [];
  const put = (zone: Zone, from: V3, to: V3, ra: number, rb: number, face: V3, half: number, t0 = 0, t1 = 1) => {
    const m = mark(zone);
    if (m) marks.push(...patch(e, from, to, ra, rb, face, half, t0, t1, m === 2, zone));
  };
  const s = (c: V3, r: V3, out: number) => at(c, [r, out]);
  const tb = mul(tf, -1);
  const lb = mul(lf, -1);
  for (const k of [1, -1] as const) {
    const o = (base: V3, r: V3, x: number) => unit(at(base, [r, x * k]));
    put('chest', s(sh, tr, 8 * k), s(at(ribs, [tu, -1]), tr, 6.6 * k), 8.4, 10, o(tf, tr, 0.25), 46, 0.02, 1);
    put('lats', s(at(sh, [tu, -6]), tr, 9 * k), s(b.waist, tr, 5 * k), 10, 8.4, o(tb, tr, 0.8), 50, 0, 0.92);
    put('upper_back', s(sh, tr, 7 * k), s(at(ribs, [tu, -4]), tr, 5 * k), 8.6, 9.6, o(tb, tr, 0.12), 46, 0.02, 0.96);
    put('traps', s(at(b.neck, [tu, 5]), tr, 2.5 * k), s(sh, tr, 11 * k), 4.8, 6.4, unit(at(tb, [tu, 0.9])), 70, 0.05, 0.85);
    put('traps', s(sh, tr, 4 * k), s(at(ribs, [tu, -2]), tr, 2 * k), 7, 9.6, tb, 32, 0, 0.9);
    put('lower_back', s(at(b.waist, [tu, 8]), tr, 3.2 * k), s(at(b.hips, [lu, 6]), lr, 3 * k), 9, 9.4, lb, 34, 0, 1);
    put('core', s(at(ribs, [tu, -7]), tr, 3.6 * k), s(at(b.hips, [lu, 4]), lr, 3 * k), 9, 9.4, tf, 38, 0, 1);
    put('glutes', s(at(b.hips, [lu, 7], [lf, -1.8]), lr, 6.4 * k), s(at(b.hips, [lu, -9], [lf, -1.8]), lr, 6.4 * k), 8.8, 9.4, o(lb, lr, 0.35), 62, 0, 1);
    put('abductors', s(at(b.hips, [lu, 8]), lr, 7 * k), s(at(b.hips, [lu, -7]), lr, 7.4 * k), 8.6, 9.4, mul(lr, k), 46, 0, 1);
  }

  const mid = near(e, mix3(b.chest, b.hips, 0.5));
  const cu = b.crown[0];
  const cf = b.crown[1];
  const neckPts = blob(e, [[at(b.neck, [tu, -1]), 5.2], [at(b.head, [cu, -7], [cf, -1.5]), 4.7]]);
  const face = blob(e, [[at(b.head, [cu, 2], [cf, -0.8]), 8.9], [at(b.head, [cu, -1], [cf, 1.2]), 8.2], [at(b.head, [cu, -6.6], [cf, 4.6]), 4.3]]);
  // The seat runs into the thighs with no line between them, so its own outline
  // goes behind the legs; the line round the chest stays in front of all that it covers.
  const legs = Math.min(...[b.legR, b.legL].map(l => near(e, mix3(l.a, l.c, 0.45))));
  return [
    { near: Math.min(mid, legs) - 0.5, strokes: [edge(belly), edge(seat)] },
    { near: mid, strokes: [...[yoke, slope, middle].map(p => edge(p)), ...parts.map(skin), ...marks] },
    // The neck never covers a shoulder, so it goes with whichever is further.
    { near: near(e, b.head), strokes: [edge(neckPts, 1.2), skin(neckPts), skin(blob(e, [[at(b.neck, [tu, -4]), 5.6], [at(b.neck, [tu, 1]), 5]])), edge(face, 1.6), skin(face)] },
  ];
}

function bodyGroups(e: Eye, b: Body, mark: Mark): Group[] {
  return [
    ...trunkGroups(e, b, mark),
    ...limbGroup(e, b.legL, true, mark, mul(b.low[2], -1), b.low[0]),
    ...limbGroup(e, b.legR, true, mark, b.low[2], b.low[0]),
    ...limbGroup(e, b.armL, false, mark, mul(b.top[2], -1), b.top[0]),
    ...limbGroup(e, b.armR, false, mark, b.top[2], b.top[0]),
  ];
}

// ─── Equipment ──────────────────────────────────────────────────────────────

const LINE = 1.5;
const outline = (pts: V2[], w = LINE): Stroke => ({ d: path(pts), fill: 'paper', line: 'ink', width: w });

function rim(e: Eye, c: V3, axis: V3, r: number): V2[] {
  const u = square([0, 1, 0], axis, [1, 0, 0]);
  const v = cross(axis, u);
  return Array.from({ length: 40 }, (_, i) => {
    const w = (i / 40) * Math.PI * 2;
    return flat(e, at(c, [u, Math.cos(w) * r], [v, Math.sin(w) * r]));
  });
}

function solidGroup(e: Eye, s: Solid): Group {
  const bias = s.bias ?? 0;
  switch (s.t) {
    case 'rod': {
      const p = [flat(e, s.a), flat(e, s.b)];
      const d = path(p, false);
      const w = s.r * 2;
      const strokes: Stroke[] = [
        { d, fill: 'none', line: 'paper', width: w + 2, butt: true },
        { d, fill: 'none', line: 'ink', width: w, butt: true },
      ];
      // A frame is a hollow tube; a bar is solid.
      if (s.hollow) strokes.push({ d, fill: 'none', line: 'paper', width: Math.max(0.6, w - LINE * 1.7), butt: true });
      return { near: near(e, mix3(s.a, s.b, 0.5)) + bias, strokes };
    }
    case 'wire': {
      const d = path(s.pts.map(p => flat(e, p)), false);
      const mid = s.pts.reduce((n, p) => n + near(e, p), 0) / s.pts.length;
      return {
        near: mid + bias,
        strokes: [
          { d, fill: 'none', line: 'paper', width: s.r * 2 + 1.6 },
          { d, fill: 'none', line: 'ink', width: s.r * 2, dash: s.dash },
        ],
      };
    }
    case 'disc': {
      const ax = unit(s.axis);
      const facing = dot(ax, e.to) >= 0 ? 1 : -1;
      const front = at(s.c, [ax, (s.thick / 2) * facing]);
      const rear = at(s.c, [ax, (-s.thick / 2) * facing]);
      const f = rim(e, front, ax, s.r);
      const strokes = [edge(hull([...f, ...rim(e, rear, ax, s.r)]), 3.4), outline(hull([...f, ...rim(e, rear, ax, s.r)])), outline(f, 1.2)];
      if (s.r > 7) strokes.push(outline(rim(e, front, ax, s.r * 0.62), 0.9), { ...skin(rim(e, front, ax, 2.6)) });
      return { near: near(e, s.c) + bias, strokes };
    }
    case 'ball': {
      const p = blob(e, [[s.c, s.r]]);
      const strokes = [edge(p, 3.4), outline(p)];
      if (s.seam) strokes.push({ d: path(rim(e, s.c, unit([0.3, 1, 0.2]), s.r * 0.98), true), fill: 'none', line: 'ink', width: 0.8 });
      return { near: near(e, s.c) + bias, strokes };
    }
    case 'box': {
      const [u, f, r] = s.axes;
      const [hu, hf, hr] = [s.size[0] / 2, s.size[1] / 2, s.size[2] / 2];
      const corner = (a: number, b: number, c: number) => at(s.c, [u, a * hu], [f, b * hf], [r, c * hr]);
      const faces: [V3, V3[]][] = [
        [u, [corner(1, 1, 1), corner(1, 1, -1), corner(1, -1, -1), corner(1, -1, 1)]],
        [mul(u, -1), [corner(-1, 1, 1), corner(-1, 1, -1), corner(-1, -1, -1), corner(-1, -1, 1)]],
        [f, [corner(1, 1, 1), corner(1, 1, -1), corner(-1, 1, -1), corner(-1, 1, 1)]],
        [mul(f, -1), [corner(1, -1, 1), corner(1, -1, -1), corner(-1, -1, -1), corner(-1, -1, 1)]],
        [r, [corner(1, 1, 1), corner(1, -1, 1), corner(-1, -1, 1), corner(-1, 1, 1)]],
        [mul(r, -1), [corner(1, 1, -1), corner(1, -1, -1), corner(-1, -1, -1), corner(-1, 1, -1)]],
      ];
      const seen = faces.filter(([n]) => dot(n, e.to) > 0.02).map(([, c]) => c.map(p => flat(e, p)));
      const all = hull(seen.flat());
      return { near: near(e, s.c) + bias, strokes: [edge(all, 3.4), ...seen.map(p => outline(p, 1.2)), { ...outline(all), fill: 'none' }] };
    }
  }
}

// ─── The whole drawing ──────────────────────────────────────────────────────

/** The floor as a ring: its middle, [forward, right], and how far across. */
export type Floor = [x: number, z: number, r: number];

type Marks = { main: Zone[]; also: Zone[] };

const ringOf = (e: Eye, [x, z, r]: Floor, n: number): V2[] => Array.from({ length: n }, (_, i) => {
  const w = (i / n) * Math.PI * 2;
  return flat(e, [x + Math.cos(w) * r, 0, z + Math.sin(w) * r]);
});

export function drawFrame(b: Body, kit: Solid[], view: View, marks: Marks, floor?: Floor): Stroke[] {
  const e = eyeOf(view);
  const mark: Mark = z => (marks.main.includes(z) ? 2 : marks.also.includes(z) ? 1 : 0);
  const strokes = [...kit.map(k => solidGroup(e, k)), ...bodyGroups(e, b, mark)]
    .map((g, i) => ({ g, i }))
    .sort((x, y) => x.g.near - y.g.near || x.i - y.i)
    .flatMap(x => x.g.strokes);
  if (floor) strokes.unshift({ d: path(ringOf(e, floor, 64)), fill: 'none', line: 'ink', width: 0.9 });
  return strokes;
}

/** Left, top, right and bottom. */
export type Box = [number, number, number, number];

/** How much of the page a scene takes up, worked out without drawing it. */
export function extent(b: Body, kit: Solid[], view: View, floor?: Floor, extra: V3[] = []): Box {
  const e = eyeOf(view);
  const box: Box = [Infinity, Infinity, -Infinity, -Infinity];
  const take = ([x, y]: V2, r: number) => {
    box[0] = Math.min(box[0], x - r);
    box[1] = Math.min(box[1], y - r);
    box[2] = Math.max(box[2], x + r);
    box[3] = Math.max(box[3], y + r);
  };
  const ball = (p: V3, r: number) => take(flat(e, p), r);
  ball(b.hips, 14);
  ball(b.chest, 14);
  ball(b.neck, 9);
  ball(b.head, 11);
  for (const a of [b.armR, b.armL]) [a.a, a.b, a.c].forEach(p => ball(p, 6)), a.open && ball(a.tip, 3);
  for (const l of [b.legR, b.legL]) ball(l.b, 7), ball(l.c, 6), ball(l.tip, 6);
  for (const s of kit) {
    if (s.t === 'disc') rim(e, s.c, unit(s.axis), s.r).forEach(p => take(p, 3));
    else spread(s).forEach(p => ball(p, 'r' in s ? s.r + 1 : 2));
  }
  extra.forEach(p => ball(p, 4));
  if (floor) ringOf(e, floor, 16).forEach(p => take(p, 1));
  return box;
}

// ─── Guides drawn over the figure ───────────────────────────────────────────

/** A curved arrow along points in space, bold enough to read over the body and off it. */
export function arrow(view: View, pts: V3[]): Stroke[] {
  const e = eyeOf(view);
  const p = pts.map(q => flat(e, q));
  const long = p.slice(1).reduce((n, q, i) => n + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);
  if (long < 9) return [];
  const tip = p[p.length - 1];
  const from = p[p.length - 2];
  const n = Math.hypot(tip[0] - from[0], tip[1] - from[1]) || 1;
  const d: V2 = [(tip[0] - from[0]) / n, (tip[1] - from[1]) / n];
  const size = Math.min(10, long * 0.5);
  const base: V2 = [tip[0] - d[0] * size, tip[1] - d[1] * size];
  const head: V2[] = [tip, [base[0] - d[1] * size * 0.55, base[1] + d[0] * size * 0.55], [base[0] + d[1] * size * 0.55, base[1] - d[0] * size * 0.55]];
  // The shaft stops inside the head, whatever the last bend was.
  const shaft = path([...p.slice(0, -1).filter(q => Math.hypot(q[0] - tip[0], q[1] - tip[1]) > size), base], false);
  return [
    { d: shaft, fill: 'none', line: 'paper', width: 6.4 },
    { d: path(head), fill: 'paper', line: 'paper', width: 4.4 },
    { d: shaft, fill: 'none', line: 'ink', width: 2.6, butt: true },
    { d: path(head), fill: 'ink', line: 'none', width: 0 },
  ];
}

/** A dashed line to copy, beside the body. */
export function guide(view: View, a: V3, b: V3): Stroke[] {
  const e = eyeOf(view);
  const d = path([flat(e, a), flat(e, b)], false);
  return [
    { d, fill: 'none', line: 'paper', width: 4 },
    { d, fill: 'none', line: 'ink', width: 1.8, dash: '6 4', butt: true },
  ];
}

/** How far a direction points at the viewer: 1 straight at them, 0 across the page, -1 away. */
export const nearness = (v: View, d: V3) => near(eyeOf(v), d);

/** Where a point lands on the page. */
export const project = (v: View, p: V3): V2 => flat(eyeOf(v), p);
