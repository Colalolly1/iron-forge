// The equipment: bars, dumbbells, benches, cables and machine parts.
//
// Every builder gives back solids in the same space as the body (see vec.ts),
// so a bar put at `b.grip` is in the hands from whichever side it is seen.

import { add, at, cross, len, mix3, mul, spin, square, sub, unit, V3 } from './vec';

export type Solid = { /** Nudge nearer (+) or further (-) when the painting order needs help. */ bias?: number } & (
  | { t: 'rod'; a: V3; b: V3; r: number; hollow?: boolean }
  | { t: 'wire'; pts: V3[]; r: number; dash?: string }
  | { t: 'disc'; c: V3; axis: V3; r: number; thick: number }
  | { t: 'ball'; c: V3; r: number; seam?: boolean }
  | { t: 'box'; c: V3; size: V3; axes: [V3, V3, V3] }
);

const X: V3 = [1, 0, 0];
const Y: V3 = [0, 1, 0];
const Z: V3 = [0, 0, 1];

export const rod = (a: V3, b: V3, r = 1.6, bias = 0): Solid => ({ t: 'rod', a, b, r, bias });
/** A machine's frame: a tube drawn hollow, so it never reads as the bar. */
export const post = (a: V3, b: V3, r = 2.4, bias = 0): Solid => ({ t: 'rod', a, b, r, hollow: true, bias });
export const wire = (pts: V3[], r = 0.7, bias = 0): Solid => ({ t: 'wire', pts, r, bias });
/** A resistance band: thicker than a cable. */
export const band = (pts: V3[], bias = 0): Solid => ({ t: 'wire', pts, r: 1.5, bias });
export const disc = (c: V3, axis: V3, r: number, thick: number, bias = 0): Solid => ({ t: 'disc', c, axis, r, thick, bias });
export const ball = (c: V3, r: number, bias = 0): Solid => ({ t: 'ball', c, r, seam: true, bias });

/** A block: size is [height, depth front to back, width]. `lean` tips its top forward. */
export function block(c: V3, size: V3, lean = 0, bias = 0): Solid {
  return { t: 'box', c, size, axes: [spin(Y, Z, -lean), spin(X, Z, -lean), Z], bias };
}

/** A pad running from a to b, `thick` through and `wide` across. `face` is the way its front points. */
export function pad(a: V3, b: V3, thick = 6, wide = 28, face: V3 = Y, bias = 0): Solid {
  const u = unit(sub(b, a));
  const f = square(face, u, X);
  return { t: 'box', c: mix3(a, b, 0.5), size: [len(sub(b, a)), thick, wide], axes: [u, f, cross(f, u)], bias };
}

export interface BarOptions {
  /** Which way the bar runs. Across the body when not given. */
  along?: V3;
  /** Half its drawn length. */
  half?: number;
  /** Size of the plates; 0 for an empty bar. A full-size plate is 22. */
  plate?: number;
  bias?: number;
}

/** A barbell with its middle at c. */
export function barbell(c: V3, { along = Z, half = 72, plate = 20, bias = 0 }: BarOptions = {}): Solid[] {
  const d = unit(along);
  const out: Solid[] = [];
  const cuts = [-half, -half * 0.62, -half * 0.36, -half * 0.12, half * 0.12, half * 0.36, half * 0.62, half];
  for (let i = 1; i < cuts.length; i++) {
    out.push(rod(at(c, [d, cuts[i - 1]]), at(c, [d, cuts[i]]), i === 1 || i === cuts.length - 1 ? 1.7 : 1.25, bias));
  }
  if (plate > 0) {
    for (const s of [1, -1]) {
      out.push(disc(at(c, [d, s * (half - 13)]), d, plate, 4, bias));
      if (plate > 12) out.push(disc(at(c, [d, s * (half - 8)]), d, plate * 0.62, 3, bias));
    }
  }
  return out;
}

/** An EZ bar: the same, shorter, with the bends the hands sit on. */
export function ezBar(c: V3, { along = Z, half = 50, plate = 14, bias = 0 }: BarOptions = {}, bendTo: V3 = X): Solid[] {
  const d = unit(along);
  const f = square(bendTo, d, X);
  const p = (s: number, k: number): V3 => at(c, [d, s], [f, k]);
  const out: Solid[] = [
    wire([p(-half * 0.62, 0), p(-19, 0), p(-11, 3), p(-5, 0), p(5, 0), p(11, 3), p(19, 0), p(half * 0.62, 0)], 1.25, bias),
    rod(p(half * 0.6, 0), p(half, 0), 1.7, bias),
    rod(p(-half * 0.6, 0), p(-half, 0), 1.7, bias),
  ];
  if (plate > 0) for (const s of [1, -1]) out.push(disc(p(s * (half - 9), 0), d, plate, 4, bias));
  return out;
}

/** A dumbbell held at c. `along` is the way its handle runs. */
export function dumbbell(c: V3, along: V3 = Z, size = 6.5, bias = 0): Solid[] {
  const d = unit(along);
  return [
    rod(at(c, [d, -9]), at(c, [d, 9]), 1.3, bias),
    disc(at(c, [d, 10]), d, size, 7, bias),
    disc(at(c, [d, -10]), d, size, 7, bias),
  ];
}

/** A kettlebell held by the handle at c; the ball sits off it in the direction `hang`. */
export function kettlebell(c: V3, hang: V3 = [0, -1, 0], size = 8.5, across: V3 = Z, bias = 0): Solid[] {
  const h = unit(hang);
  const s = square(across, h, X);
  const p = (k: number, n: number): V3 => at(c, [s, k], [h, n]);
  return [
    { t: 'ball', c: at(c, [h, size + 5]), r: size, bias },
    { t: 'wire', pts: [p(-5.2, 8), p(-6, 3), p(-4, -0.4), p(4, -0.4), p(6, 3), p(5.2, 8)], r: 1.5, bias: bias + 0.5 },
  ];
}

/** A weight plate on its own. */
export const plate = (c: V3, axis: V3 = X, r = 15, bias = 0): Solid[] => [disc(c, axis, r, 4, bias)];

/** A trap (hex) bar round the figure, its handles at z ±32, middle at c. */
export function trapBar(c: V3, size = 20): Solid[] {
  const p = (x: number, z: number): V3 => add(c, [x, 0, z]);
  const ring: V3[] = [p(0, 50), p(24, 26), p(24, -26), p(0, -50), p(-24, -26), p(-24, 26), p(0, 50)];
  const out: Solid[] = [];
  for (let i = 1; i < ring.length; i++) out.push(rod(ring[i - 1], ring[i], 1.4));
  for (const s of [1, -1]) {
    out.push(rod(p(-10, 32 * s), p(10, 32 * s), 1.6), rod(p(0, 50 * s), p(0, 72 * s), 1.7), disc(p(0, 60 * s), Z, size, 4), disc(p(0, 65 * s), Z, size * 0.62, 3));
  }
  return out;
}

export interface BenchOptions {
  /** Where the seat end and the head end of the top surface are along x. */
  from?: number;
  to?: number;
  /** Height of the top surface. */
  top?: number;
  /** Width. */
  wide?: number;
}

/**
 * A flat bench. The figure lying on it with the head towards -x and the hips
 * near x = 0 has its hips at about [0, 52]: the pad's top plus the depth of the body.
 */
export function bench({ from = 22, to = -72, top = 43, wide = 28 }: BenchOptions = {}): Solid[] {
  const y = top - 3;
  const foot = (x: number): Solid[] => [post([x, y - 3, 0], [x, 3, 0], 2.2), post([x, 2.4, -17], [x, 2.4, 17], 2)];
  return [...foot(from - 12), ...foot(to + 14), pad([from, y, 0], [to, y, 0], 6, wide, Y)];
}

/**
 * A bench with its back raised: 0 is flat, 30 an incline, 90 upright, -20 a
 * decline. The hinge, where seat meets back, is at `hinge` on the top surface.
 */
export function tiltBench(tilt: number, { hinge = [-10, 45, 0], back = 78, seat = 30, wide = 28, seatTilt }: {
  hinge?: V3; back?: number; seat?: number; wide?: number; seatTilt?: number;
} = {}): Solid[] {
  const up = spin([-1, 0, 0], Z, -tilt);
  const face = spin(Y, Z, -tilt);
  const st = seatTilt ?? (tilt > 5 ? 10 : 0);
  const sd = spin(X, Z, st);
  const sf = spin(Y, Z, st);
  const b0 = at(hinge, [face, -3], [up, 2]);
  const b1 = at(b0, [up, back]);
  const s0 = at(hinge, [sf, -3], [sd, 1]);
  const s1 = at(s0, [sd, seat]);
  const mid = at(b0, [up, back * 0.55], [face, -4]);
  const base: V3 = [hinge[0], 2.4, 0];
  const rear: V3 = [Math.min(mid[0] - 6, hinge[0] - 34), 2.4, 0];
  return [
    post([base[0] + seat * 0.7, 2.4, 0], rear, 2),
    post([hinge[0] + 6, hinge[1] - 6, 0], [base[0] + 6, 3, 0], 2.2),
    post(mid, [rear[0] + 6, 3, 0], 2),
    post([rear[0], 2.4, -17], [rear[0], 2.4, 17], 2),
    post([base[0] + seat * 0.7, 2.4, -15], [base[0] + seat * 0.7, 2.4, 15], 2),
    pad(s0, s1, 6, wide, sf),
    pad(b0, b1, 6, wide, face),
  ];
}

/** A box, step or block standing on the floor: its middle, its height, depth and width. */
export const step = (x: number, height: number, deep = 40, wide = 50, z = 0, bias = 0): Solid =>
  block([x, height / 2, z], [height, deep, wide], 0, bias);

/** A cable column at x, z with its pulley at `high`. Draw the cable itself with `wire`. */
export function tower(x: number, high: number, z = 0, tall = 205): Solid[] {
  return [
    post([x, 2, z], [x, tall, z], 3, -4),
    post([x - 16, 2.4, z], [x + 16, 2.4, z], 2.2, -4),
    disc([x, high, z], Z, 4.5, 3, 1),
  ];
}

/** The pulley's edge, where the cable leaves a `tower` for a hand at `hand`. */
export const pulley = (x: number, high: number, z: number, hand: V3): V3 =>
  at([x, high, z], [unit(sub(hand, [x, high, z])), 4.5]);

/** A pull-up bar at height y, on two uprights. */
export function pullUpBar(y = 220, x = 0, half = 62): Solid[] {
  return [
    post([x, 0, -half], [x, y, -half], 2.4),
    post([x, 0, half], [x, y, half], 2.4),
    rod([x, y, -half], [x, y, 0], 1.7),
    rod([x, y, 0], [x, y, half], 1.7),
  ];
}

/** The two rails a Smith machine's bar runs on. */
export const smithRails = (x: number, tall = 205, half = 52, lean = 0): Solid[] =>
  [1, -1].flatMap(s => [
    post([x, 0, half * s], [x - lean, tall, half * s], 2, -2),
    post([x - 18, 2.4, half * s], [x + 18, 2.4, half * s], 2, -2),
  ]);

/** A squat rack's uprights. */
export const rack = (x: number, tall = 175, half = 46): Solid[] =>
  [1, -1].flatMap(s => [post([x, 0, half * s], [x, tall, half * s], 2.4, -2), post([x - 20, 2.4, half * s], [x + 20, 2.4, half * s], 2.2, -2)]);

/** A wall or upright board the figure is against. */
export const wall = (x: number, tall = 190, wide = 90, thick = 5): Solid => block([x, tall / 2, 0], [tall, thick, wide], 0, -30);

/** A rope handle: two tails from the clip to each hand. */
export const ropeTo = (clip: V3, r: V3, l: V3): Solid[] => [
  wire([clip, r], 1.3), wire([clip, l], 1.3),
  { t: 'ball', c: at(r, [unit(sub(r, clip)), 4]), r: 2.4 }, { t: 'ball', c: at(l, [unit(sub(l, clip)), 4]), r: 2.4 },
];

/** A straight handle between or across the hands, as on a pulldown. */
export const handleBar = (c: V3, half = 30, along: V3 = Z, bias = 0): Solid[] =>
  [rod(at(c, [unit(along), -half]), c, 1.4, bias), rod(c, at(c, [unit(along), half]), 1.4, bias)];

/** One stirrup handle, held at c with the cable going to `from`. */
export function stirrup(c: V3, from: V3, along: V3 = Z): Solid[] {
  const d = unit(along);
  const tip = at(c, [unit(sub(from, c)), 9]);
  return [rod(at(c, [d, -6]), at(c, [d, 6]), 1.4), wire([at(c, [d, -6]), tip, at(c, [d, 6])], 0.8)];
}

export { mul, unit };

/** The points that mark out how much floor a solid takes up. */
export function spread(s: Solid): V3[] {
  switch (s.t) {
    case 'rod': return [s.a, s.b];
    case 'wire': return s.pts;
    case 'disc':
    case 'ball': return [s.c];
    case 'box': {
      const [u, f, r] = s.axes;
      const h = s.size;
      return [1, -1].flatMap(a => [1, -1].flatMap(b => [1, -1].map(c => at(s.c, [u, (a * h[0]) / 2], [f, (b * h[1]) / 2], [r, (c * h[2]) / 2]))));
    }
  }
}
