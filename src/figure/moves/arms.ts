// Arms: curls, triceps extensions, wrist and grip work.

import { Angles, Body, Chain, Limb, Pair, Pose } from '../body';
import {
  ball, band, bench, block, disc, dumbbell, handleBar, kettlebell, pad, plate, post, pulley, rod, ropeTo, Solid,
  stirrup, tiltBench, wall, wire,
} from '../kit';
import { foot, heelUp, Move } from '../move';
import { arc, at, mix3, spin, square, sub, unit, V3 } from '../vec';

const X: V3 = [1, 0, 0];
const Y: V3 = [0, 1, 0];
const Z: V3 = [0, 0, 1];

// ─── What is in the hands ───────────────────────────────────────────────────

const forearm = (c: Chain): V3 => unit(sub(c.c, c.b));

/**
 * Which way a handle runs in the fist: 0 is across the body (palms up or down),
 * 90 front to back (palms facing each other, thumbs up).
 */
const held = (c: Chain, twist = 0): V3 => {
  const f = forearm(c);
  return spin(square(Z, f, X), f, -twist * Math.sign(c.a[2] || 1));
};

/** The way the palm faces, for palms-up hands: forward when the arm hangs, back at the body at the top of a curl. */
const palm = (c: Chain): V3 => {
  const f = forearm(c);
  return unit(spin([f[0], f[1], 0], Z, 90));
};

/** Middle of a bar lying in the palms: `up` 1 for palms up, -1 for palms down. */
const inPalms = (b: Body, up: 1 | -1 = 1, k = 1.8): V3 => at(b.grip, [mix3(palm(b.armR), palm(b.armL), 0.5), k * up]);

interface BarSize { half?: number; plate?: number; bias?: number }

/** One end of a bar: the sleeve goes into the plate and out of the other side, whichever side it is seen from. */
const barEnd = (c: V3, s: 1 | -1, from: number, { half = 74, plate: size = 14, bias = 0 }: BarSize): Solid[] => {
  const p = (z: number): V3 => at(c, [Z, z * s]);
  const at0 = half - 11;
  return [
    rod(p(from), p(at0 - 2), 1.25, bias), rod(p(at0 + 2), p(half), 1.7, bias),
    disc(p(at0), Z, size, 4, bias),
  ];
};

/** A light bar with nothing on it, so the hands can be seen. In pieces, for each to be painted over or under the nearest hand. */
const bareBar = (c: V3): Solid[] =>
  [-44, -28, -9, 9, 28].map((z, i, all) => rod(at(c, [Z, z]), at(c, [Z, all[i + 1] ?? 44]), 1.25));

/** A straight bar with its middle at c. */
const straightBar = (c: V3, size: BarSize = {}): Solid[] => [
  ...[-28, -9, 9].map(z => rod(at(c, [Z, z]), at(c, [Z, z + (z === -9 ? 18 : 19)]), 1.25, size.bias ?? 0)),
  ...barEnd(c, 1, 28, size), ...barEnd(c, -1, 28, size),
];

/**
 * An EZ bar lying in the hands, `up` 1 for palms up, -1 for palms down. The hands sit on its slopes, which tip the
 * palms in a little: so its two bends point at the backs of the hands.
 */
const curlBar = (b: Body, up: 1 | -1, size: BarSize = {}, k = 1.8): Solid[] => {
  const bend = mix3([0, 0, 0], mix3(palm(b.armR), palm(b.armL), 0.5), -up);
  // The slope is 1.8 along the bend where the hands are.
  const c = at(b.grip, [bend, -k - 1.8]);
  const p = (z: number, k: number): V3 => at(c, [Z, z], [bend, k]);
  return [
    wire([p(-28, 0), p(-20, 0), p(-9, 3.4), p(0, 0), p(9, 3.4), p(20, 0), p(28, 0)], 1.25, size.bias ?? 0),
    ...barEnd(c, 1, 28, { half: 58, plate: 12, ...size }), ...barEnd(c, -1, 28, { half: 58, plate: 12, ...size }),
  ];
};

const bells = (b: Body, twist = 0, size = 6.5): Solid[] =>
  [b.armR, b.armL].flatMap(c => dumbbell(c.c, held(c, twist), size));

/** A cable machine: a column with its pulley on the side the figure is, and the cable from it to `to`. */
function machine(x: number, high: number, to: V3, z = 0, tall = 176): Solid[] {
  const s = x > 0 ? -1 : 1;
  const px = x + 8 * s;
  return [
    post([x, 2, z], [x, tall, z], 3.4, -14), post([x - 16, 2.4, z], [x + 16, 2.4, z], 2.2, -14), post([x, 2.4, z - 16], [x, 2.4, z + 16], 2.2, -14),
    rod([x, high, z], [px, high, z], 2, 6), disc([px, high, z], Z, 4.8, 3, 8),
    wire([pulley(px, high, z, to), to]),
  ];
}
/** Where a machine's pulley is, for turning a handle towards it. */
const pulleyAt = (x: number, high: number, z = 0): V3 => [x + (x > 0 ? -8 : 8), high, z];

// ─── Standing and sitting ───────────────────────────────────────────────────

const feet = (x = 0, out = 10): Limb => ({ to: foot(x, out) });
/** Standing tall: chest up, shoulders back. */
const stand: Pick<Pose, 'hips' | 'lean' | 'curl' | 'legs'> = { hips: [0, 92], lean: 2, curl: -5, legs: feet() };
/** One foot ahead of the other. */
const split = (front: number, back: number, out = 9): Pair => ({
  r: { ...heelUp(back, out, 22), bend: [1, 0.2, 0.1] }, l: { to: foot(front, out), bend: [1, 0.2, 0.1] },
});
const onHip: Limb = { to: [1, 98, 19], bend: [-0.5, 0, 1] };
/** Hanging loose at the side. */
const loose: Limb = { upper: [-2, 7], lower: [8, 5] };

/** Where the hips are when sitting back into a tilted bench: the body's depth off both pads. */
function sat(tilt: number, hinge: [number, number] = [-10, 45], off = 10.5): [number, number] {
  const [t, s] = [(tilt * Math.PI) / 180, (10 * Math.PI) / 180];
  const [fx, fy, sx, sy] = [Math.sin(t), Math.cos(t), -Math.sin(s), Math.cos(s)];
  const det = fx * sy - fy * sx;
  return [hinge[0] + (off * (sy - fy)) / det, hinge[1] + (off * (fx - sx)) / det];
}

/** A flat bench seen end on to the figure: it runs side to side, its top at `top`. */
const crossBench = (x: number, top = 43, half = 46, deep = 28): Solid[] => [
  ...[1, -1].flatMap(s => [
    post([x, top - 6, s * (half - 12)], [x, 3, s * (half - 12)], 2.2, -2), post([x - 14, 2.4, s * (half - 12)], [x + 14, 2.4, s * (half - 12)], 2, -2),
  ]),
  pad([x, top - 3, -half], [x, top - 3, half], 6, deep, Y),
];

const seat = (x: number, top = 44): Solid[] => [
  post([x, top - 6, 0], [x, 2.4, 0], 2.4), post([x - 16, 2.4, 0], [x + 16, 2.4, 0], 2), pad([x - 15, top - 3, 0], [x + 15, top - 3, 0], 6, 32, Y),
];

// ─── Curls, standing ────────────────────────────────────────────────────────

/** The words that go with every exercise, and those for the two steps of a simple one. */
interface Told { cue: string; breathe: string; tips: string[] }
interface Said extends Told { say: [string, string] }

const words = ({ cue, breathe, tips }: Told): Told & Pick<Move, 'arrows'> => ({ cue, breathe, tips, arrows: ['hands'] });

/** Arms hang, forearms come up, upper arms stay where they are. */
function curl(o: Said & {
  /** Forearm out from the elbow: less brings the hands in. */
  out?: number; from?: number; top?: number; open?: boolean; upper?: [Angles, Angles]; view?: Move['view']; kit: NonNullable<Move['kit']>;
}): Move {
  const { out = 4, from = 13, top = 142, upper = [[9, 4], [10, 4]] } = o;
  return {
    ...words(o),
    view: o.view ?? 46,
    steps: [
      { say: o.say[0], ...stand, arms: { upper: upper[0], lower: [from, out], open: o.open } },
      { say: o.say[1], ...stand, arms: { upper: upper[1], lower: [top, out], open: o.open } },
    ],
    kit: o.kit,
  };
}

const fatGrips = (b: Body, c: V3): Solid[] =>
  [b.armR, b.armL].map(h => post([c[0], c[1], h.c[2] - 9.5], [c[0], c[1], h.c[2] + 9.5], 3.8, 1));

// ─── Curls on a cable or a band ─────────────────────────────────────────────

/** The two cable columns of a crossover, one each side of the figure. */
const sideTowers = (out: number, high: number, tall = 205, x = 0): Solid[] => [1, -1].flatMap(s => [
  post([x, 2, out * s], [x, tall, out * s], 3, -4), post([x - 16, 2.4, out * s], [x + 16, 2.4, out * s], 2.2, -4),
  disc([x, high, out * s - 4 * s], X, 4.5, 3, 1),
]);

/** A band from under each foot to each hand, one loop. */
const underFeet = (b: Body): Solid[] => {
  const arch = (l: Chain): V3 => mix3(l.c, l.tip, 0.45);
  const under = (l: Chain): V3 => { const a = arch(l); return [a[0], 1.5, a[2]]; };
  return [
    band([b.armR.c, under(b.legR)]), band([b.armL.c, under(b.legL)]), band([under(b.legR), under(b.legL)]),
  ];
};

// ─── Curls on a bench ───────────────────────────────────────────────────────

/** A bench tilted up behind the figure, and the figure sat back on it. */
const lean = (tilt: number): Pick<Pose, 'hips' | 'lean' | 'curl' | 'nod' | 'legs'> => {
  const h = sat(tilt);
  return { hips: h, lean: tilt - 90, curl: 0, nod: 0, legs: { to: foot(h[0] + 46, 17), bend: [0.5, 1, 0.2] } };
};

/** Sat at a preacher bench: upper arms on a pad that slopes down and away. */
function preacher(o: Said & {
  /** Slope of the upper arm on the pad: 0 hangs, 90 is level. */
  slope?: number; out?: number; from?: number; top?: number; one?: boolean; view?: Move['view']; body?: Partial<Pose>;
  kit: (b: Body, phase: number) => Solid[];
}): Move {
  const { slope = 47, out = -4, from = slope + 5, top = 158 } = o;
  const base: Pick<Pose, 'hips' | 'lean' | 'curl' | 'legs'> = {
    hips: [0, 54], lean: 14, curl: -4, legs: { to: foot(40, 24), bend: [0.6, 1, 0.3] }, ...o.body,
  };
  const arm = (lower: number): Pair => {
    const work: Limb = { upper: [slope, -2], lower: [lower, out] };
    return o.one ? { r: work, l: { upper: [slope, -2], lower: [88, -52] } } : work;
  };
  return {
    ...words(o),
    view: o.view ?? [38, 14],
    steps: [
      { say: o.say[0], ...base, arms: arm(from) },
      { say: o.say[1], ...base, arms: arm(top) },
    ],
    kit: o.kit,
  };
}

/** The sloping pad under the upper arms, on its post, with the seat. */
function armPad(b: Body, { from = 7, to = 39, wide = 50, legs = true } = {}): Solid[] {
  const s = mix3(b.armR.a, b.armL.a, 0.5);
  const d = unit(sub(mix3(b.armR.b, b.armL.b, 0.5), s));
  const n = spin(d, Z, 90);
  const p = (k: number): V3 => at(s, [d, k], [n, -8.2]);
  const mid = at(s, [d, (from + to) / 2 + 3], [n, -12]);
  return [
    pad(p(from), p(to), 6, wide, n),
    ...(legs ? [post(mid, [mid[0], 3, 0], 2.6), post([-16, 2.4, 0], [mid[0] + 16, 2.4, 0], 2.2), post([mid[0] + 16, 2.4, -20], [mid[0] + 16, 2.4, 20], 2.2)] : []),
    ...seat(0),
  ];
}

/** A machine's moving arm: it turns about the elbows and carries the handles. */
function lever(b: Body, out: number, joined: boolean): Solid[] {
  const parts: Solid[] = [];
  for (const c of [b.armR, b.armL]) {
    const s = Math.sign(c.a[2]);
    const hub: V3 = [c.b[0], c.b[1], out * s];
    const end: V3 = [c.c[0], c.c[1], out * s];
    parts.push(post(hub, end, 2, s > 0 ? 1 : -1), disc(hub, Z, 5, 4, s > 0 ? 2 : -2));
    parts.push(joined ? rod(end, [c.c[0], c.c[1], 0], 1.5) : rod(end, [c.c[0], c.c[1], c.c[2] - 5 * s], 1.5));
  }
  return parts;
}

/** A machine's weight stack. */
const stack = (x: number, tall = 92): Solid[] => [
  ...[0, 1, 2, 3, 4, 5].map(i => block([x, 14 + i * 8, 0], [7.4, 16, 30], 0, -20)),
  post([x, 60, -8], [x, tall, -8], 1.2, -22), post([x, 60, 8], [x, tall, 8], 1.2, -22),
  post([x, 2, -20], [x, tall, -20], 2.4, -22), post([x, 2, 20], [x, tall, 20], 2.4, -22), post([x, tall, -20], [x, tall, 20], 2.4, -22),
];

// ─── Triceps ────────────────────────────────────────────────────────────────

/** How far ahead a pushdown's column stands. */
const HIGH = 56;

/** Elbows at the sides, forearms go from chest height down to straight. */
function pushdown(o: Said & {
  out?: number; outs?: [number, number]; from?: number; end?: number; one?: boolean; open?: boolean; ends?: Angles; view?: Move['view'];
  kit: NonNullable<Move['kit']>;
}): Move {
  const { from = 116, end = 10, view = -28 } = o;
  const [a, b] = o.outs ?? [o.out ?? -1, o.out ?? -1];
  const base = { hips: [-2, 91.5] as [number, number], lean: 9, curl: -5, nod: -2, legs: feet(-1, 10) };
  const arm = (lower: Angles, upper: Angles = [2, 3]): Pair => {
    const work: Limb = { upper, lower, open: o.open };
    return o.one ? { r: work, l: onHip } : work;
  };
  return {
    ...words(o), view,
    steps: [
      { say: o.say[0], ...base, arms: arm([from, a]) },
      { say: o.say[1], ...base, arms: arm([end, b], o.ends) },
    ],
    kit: o.kit,
  };
}

/** Leaning forward a touch against a cable from behind. */
const FORWARD: Pick<Pose, 'hips' | 'lean' | 'curl' | 'nod'> = { hips: [0, 90], lean: 12, curl: -4, nod: -2 };
const UPRIGHT: Pick<Pose, 'hips' | 'lean' | 'curl' | 'legs'> = lean(84);
const UPRIGHT_BENCH = tiltBench(84, { back: 46, wide: 28 });

/** Elbows up by the ears, forearms go from behind the head to straight. */
function overhead(o: Said & {
  out?: number; outs?: [number, number]; upper?: number; start?: number; end?: number; body?: Partial<Pose>;
  /** The spare arm, when one works. */
  one?: Limb;
  /** Starts at the top, as free weights do. */
  flip?: boolean;
  open?: boolean; view?: Move['view']; kit: NonNullable<Move['kit']>;
}): Move {
  const { upper = 173, start = 298, end = 177, view = 30 } = o;
  const [a, b] = o.outs ?? [o.out ?? -8, o.out ?? -8];
  const base = { ...stand, ...o.body };
  const arm = (lower: Angles, fingers: Angles): Pair => {
    const work: Limb = { upper: [upper, -5], lower, ...(o.open ? { open: true, fingers } : {}) };
    return o.one ? { r: work, l: o.one } : work;
  };
  const bent = arm([start, a], [-100, -10]);
  const straight = arm([end, b], [-100, -10]);
  return {
    ...words(o), view,
    steps: [
      { say: o.say[0], ...base, arms: o.flip ? straight : bent },
      { say: o.say[1], ...base, arms: o.flip ? bent : straight },
    ],
    kit: o.kit,
  };
}

/** One knee and one hand on a bench, back level: the right arm works. */
const ON_BENCH: Pick<Pose, 'hips' | 'lean' | 'curl' | 'nod' | 'legs'> = {
  hips: [0, 91], lean: 80, curl: -6, nod: -8,
  legs: { r: { to: foot(-6, 20), bend: [1, 0.2, 0.2] }, l: { upper: [2, 0], lower: [-90, 0], toes: [-96, 0] } },
};
const ON_BENCH_HAND: Limb = { to: [47, 46, 9], bend: [-1, 0, 0.5], open: true, fingers: [90, 4] };
const KNEE_BENCH = bench({ from: 64, to: -50, top: 42, wide: 28 });

/** Bent forward over a staggered stance, back flat. */
const BENT: Pick<Pose, 'hips' | 'lean' | 'curl' | 'nod' | 'legs'> = {
  hips: [-12, 83], lean: 60, curl: -6, nod: -8, legs: split(10, -34),
};

// ─── Wrists and grip ────────────────────────────────────────────────────────

/** Sat with the forearms along the thighs, hands past the knees. */
const ON_THIGHS: Pick<Pose, 'hips' | 'lean' | 'curl' | 'nod' | 'legs'> & { hand: V3 } = {
  hips: [0, 53], lean: 44, curl: -6, nod: -6, legs: { to: foot(43, 17), bend: [0.5, 1, 0.3] }, hand: [51, 61, 16],
};
/** Knelt with the forearms across a bench, hands over the far edge. */
const AT_BENCH: typeof ON_THIGHS = {
  hips: [-34, 36], lean: 44, curl: -6, nod: -6,
  legs: { upper: [46, 6], lower: [-90, 0], toes: [-100, 0] }, hand: [34, 47.5, 16],
};
/** Sat up straight. */
const SIT: Pick<Pose, 'hips' | 'lean' | 'curl' | 'legs'> = { hips: [0, 53], lean: 2, curl: -5, legs: { to: foot(42, 15), bend: [0.5, 1, 0.2] } };
const GRIP: Limb = { upper: [8, 3], lower: [88, -6] };
const REST: Limb = { to: [31, 63, 15], bend: [-1, -0.2, 0.4], open: true, fingers: [84, -14] };
const REST_LOW: Limb = { to: [40, 60, 17], bend: [-1, -0.4, 0.3], open: true, fingers: [80, 0] };
const TURN: Limb = { to: [51, 61, 16], bend: [-1, -0.4, 0.1] };

interface Hold { bar: V3; right: V3; fingers: Solid[] }

/**
 * A hand bent at the wrist, with a bar lying in it: `up` is 1 for palms up (or
 * facing forward), -1 for palms down (or back). The arms need `open`, so that
 * the hand is drawn at its own angle; the fingers are then wrapped over the
 * bar. `shut` runs from 0, the bar out on the finger tips, to 1, a fist.
 */
function holding(b: Body, up: 1 | -1, shut = 1): Hold {
  const bars: V3[] = [];
  const fingers: Solid[] = [];
  for (const c of [b.armR, b.armL]) {
    if (!c.open || c.spec.fingers?.[1]) continue;
    const d = unit(sub(c.tip, c.c));
    const n = spin(d, Z, 90 * up);
    const p = (far: number, off: number): V3 => at(c.c, [d, far], [n, off]);
    const mix = (o: [number, number], f: [number, number]): V3 => p(o[0] + (f[0] - o[0]) * shut, o[1] + (f[1] - o[1]) * shut);
    bars.push(mix([13.5, 2.9], [6.8, 3.6]));
    fingers.push(wire([mix([9, 0], [10, 0.4]), mix([13, -0.4], [11.2, 3.2]), mix([16.5, 1], [9, 6.4]), mix([17.4, 4.2], [5.6, 6.2])], 1.5, 7));
  }
  return { bar: bars.length > 1 ? mix3(bars[0], bars[1], 0.5) : bars[0], right: bars[0], fingers };
}

/**
 * An arrow for a movement the hand's own place doesn't show: a bend or a turn
 * about `c`, from one direction to another.
 */
function sweep(c: V3, from: V3, to: V3, far: number): Solid[] {
  const [a, b] = [unit(from), unit(to)];
  const pts = [0, 0.15, 0.3, 0.45, 0.6, 0.75].map(t => at(c, [arc(a, b, t), far]));
  return arrowTo([...pts, at(c, [arc(a, b, 0.8), far])], at(c, [b, far]), sub(pts[5], c));
}

/** An arrow along `shaft` to `tip`; its head spreads along `wide`. */
function arrowTo(shaft: V3[], tip: V3, wide: V3): Solid[] {
  const end = shaft[shaft.length - 1];
  const d = unit(sub(tip, end));
  const w = square(wide, d, X);
  const p = (along: number, across: number): V3 => at(tip, [d, along], [w, across]);
  return [
    wire([...shaft.slice(0, -1), p(-7, 0)], 1.4, 90),
    // Triangles, one in the other, in one stroke: a filled head with sharp corners, close up as well.
    wire([0, 0.22, 0.44, 0.66, 0.88].flatMap(k => {
      const q = (along: number, across: number): V3 => p(-5.4 + (along + 5.4) * (1 - k), across * (1 - k));
      return [q(0, 0), q(-8, 4.4), q(-8, -4.4), q(0, 0)];
    }), 0.9, 91),
  ];
}

/** Forearms held still, hands bending at the wrist. */
function wrists(o: Said & {
  /** Which way the hands point: 90 is level, less is drooping. */
  from: number; to: number; pose: typeof ON_THIGHS; down?: boolean; one?: Limb; fingers?: boolean; arrowAt?: number; within?: number; view?: Move['view'];
  kit: (b: Body, h: Hold) => Solid[];
}): Move {
  const { hand, ...pose } = o.pose;
  const arm = (a: number): Pair => {
    const work: Limb = { to: hand, bend: [-1, -0.4, 0.1], open: true, fingers: [a, 0] };
    return o.one ? { r: work, l: o.one } : work;
  };
  return {
    ...words(o),
    close: { on: 'hands', within: o.within ?? 30 },
    view: o.view ?? [28, 12],
    steps: [{ say: o.say[0], ...pose, arms: arm(o.from) }, { say: o.say[1], ...pose, arms: arm(o.to) }],
    kit: (b, t) => {
      const h = holding(b, o.down ? -1 : 1, o.fingers ? t : 1);
      const side: V3 = [b.armR.c[0], b.armR.c[1], o.arrowAt ?? 24];
      const way = (a: number): V3 => spin([0, -1, 0], Z, a);
      const [low, high] = o.fingers ? [way(74), way(176)] : [way(o.from), way(o.to)];
      const [about, far] = o.fingers ? [at(side, [way(85), 8]), 18] : [side, 21];
      return [
        ...h.fingers, ...o.kit(b, h),
        ...(t === 0 ? sweep(about, low, high, far) : t === 1 ? sweep(about, high, low, far) : []),
      ];
    },
  };
}

/** Both hands over a wrist roller, one wrist cocked up while the other is down. */
const ROLL = (s: 1 | -1): Pair => {
  const hand = (k: number): Limb => ({ upper: [86, -5], lower: [86, -7], open: true, fingers: [92 + 22 * k, 0] });
  return { r: hand(s), l: hand(-s) };
};

/** A hand gripper in the figure's left hand, seen from the palm side. `t` 0 is open, 1 shut. */
function squeezer(c: Chain, t: number): Solid[] {
  const f = forearm(c);
  const u = square(Y, f, Y);
  const p = (far: number, high: number, near = 0): V3 => at(c.c, [f, far], [u, high], [Z, near]);
  // The near handle lies across the base of the palm; the fingers bring the far one to it.
  const far = 10.6 - 6.8 * t;
  const top = p(0.6 + far / 2, 12.5, 3);
  return [
    // Palm, then each finger from its knuckle to behind the far handle.
    wire([p(0.4, -0.2), p(3.4, -0.2)], 4.3, 5),
    ...[3.1, 0.9, -1.3, -3.4].flatMap(h => [
      wire([p(4.4, h), p(far + 1.4, h, 0.4)], 1.15, 6),
      wire([p(far + 1.7, h, 1), p(far + 1.5, h, 3.6), p(far - 1.8, h, 4.6)], 1.15, 12),
    ]),
    disc(top, Z, 2.6, 3, 9),
    rod(top, p(0.8, 5.4, 3), 0.9, 8), rod(top, p(far, 5.4, 3), 0.9, 8),
    post(p(0.8, 6, 3), p(0.2, -8, 3), 1.5, 9), post(p(far, 6, 3), p(far + 0.8 - 1.4 * t, -8, 3), 1.5, 9),
    // The thumb comes round the near handle and points along the first finger.
    wire([p(-2.4, 1.2, 3), p(-0.6, 3.6, 4), p(3.6, 5.3, 4.4)], 1.5, 13),
  ];
}

// One arm each, for the curls that take turns.
const HANG: Limb = { upper: [9, 5], lower: [14, 6] };
const UP: Limb = { upper: [10, 5], lower: [142, 6] };
const HAMMER: Limb = { upper: [1, 6], lower: [8, 5] };
const ACROSS: Limb = { upper: [10, 3], lower: [132, -50] };
const BAR = (raise: number): Limb => ({ upper: [9, 4], lower: [raise, 4] });

/** Chest down on a raised bench, feet on the floor behind. */
const PRONE: Pick<Pose, 'hips' | 'lean' | 'curl' | 'nod' | 'legs'> = {
  hips: [-20, 66], lean: 46, curl: -4, nod: -10, legs: { ...heelUp(-94, 20, 46), bend: [1, -0.4, 0.2] },
};

/** The bench under a body lying chest down: the pad follows the front of the trunk. */
function chestBench(b: Body): Solid[] {
  const [u, f] = b.low;
  const p = (k: number, n = 13.2): V3 => at(b.hips, [u, k], [f, n]);
  const low = p(-14);
  const mid = p(18, 17);
  return [
    pad(low, p(43), 6, 24, mix3([0, 0, 0], f, -1)),
    pad([low[0] - 32, low[1] - 1, 0], [low[0] - 1, low[1] - 1, 0], 6, 22, Y),
    post([low[0] - 6, low[1] - 5, 0], [low[0] - 6, 3, 0], 2.2), post([low[0] - 34, 2.4, 0], [mid[0] + 22, 2.4, 0], 2),
    post(mid, [mid[0] + 14, 3, 0], 2), post([mid[0] + 22, 2.4, -17], [mid[0] + 22, 2.4, 17], 2), post([low[0] - 34, 2.4, -15], [low[0] - 34, 2.4, 15], 2),
  ];
}

/** Sat on a bench, feet wide, leaning over with a flat back. */
const CONCENTRATE: Pick<Pose, 'hips' | 'lean' | 'curl' | 'nod' | 'legs'> = {
  hips: [0, 53], lean: 53, curl: -5, nod: -6, legs: { to: foot(37, 30), bend: [0.4, 1, 0.42], toes: [90, 22] },
};
/** The spare forearm along its own thigh. */
const ON_KNEE: Limb = { upper: [-40, 22], lower: [82, 4] };

/** One hand on a stirrup handle, with its machine. */
const oneHandle = (c: Chain, x: number, high: number, z: number, twist = 0, tall = 176): Solid[] => {
  const p = pulleyAt(x, high, z);
  return [...machine(x, high, at(c.c, [unit(sub(p, c.c)), 9]), z, tall), ...stirrup(c.c, p, held(c, twist))];
};

const rope = (clip: V3, b: Body): Solid[] => ropeTo(clip, b.armR.c, b.armL.c);

// ─── The list ───────────────────────────────────────────────────────────────

export const ARMS: Record<string, Move> = {
  'bb-curl': curl({
    say: [
      'Stand with your feet hip width apart and hold the bar at shoulder width, palms forward. Arms straight, elbows touching your sides.',
      'Bend your elbows to bring the bar up in front of your shoulders. Then lower it slowly until your arms are straight again.',
    ],
    cue: 'Your upper arms stay still by your sides. If you have to swing or lean back, the bar is too heavy.',
    breathe: 'Breathe out as you bring the bar up, in as you lower it.',
    tips: ['Keep your wrists straight, not bent back', 'Bend your knees, back flat, to pick the bar up and put it down', 'You should feel it in the front of your upper arms'],
    kit: b => straightBar(inPalms(b)),
  }),
  'ez-curl': curl({
    out: -4, view: 56, upper: [[9, 0], [10, 0]],
    say: [
      'Hold the EZ bar (the one with bends) on the slopes either side of its middle. Stand tall, arms straight, palms forward and tipped slightly in.',
      'Bend your elbows to bring the bar up in front of your shoulders, wrists straight. Then lower it slowly until your arms are straight.',
    ],
    cue: 'The slopes are there to save your wrists. Let your hands tilt with them, and keep your elbows by your sides.',
    breathe: 'Breathe out as you bring the bar up, in as you lower it.',
    tips: ['Bend your knees, back flat, to pick the bar up and put it down', 'Do not lean back to get the bar moving', 'You should feel it in the front of your upper arms'],
    kit: b => curlBar(b, 1),
  }),
  'fat-grip-curl': curl({
    say: [
      'Wrap a thick rubber grip round the bar where each hand goes, at shoulder width. Hold them palms forward, arms straight, elbows by your sides.',
      'Squeeze hard and bend your elbows to bring the bar up in front of your shoulders. Then lower it slowly until your arms are straight.',
    ],
    cue: 'The thick handle is meant to tire your grip. Use a lighter bar than you do for a normal curl.',
    breathe: 'Breathe out as you bring the bar up, in as you lower it.',
    tips: ['Do not let the bar roll down towards your fingertips', 'Elbows stay by your sides, body still', 'You should feel it in your forearms as much as your upper arms'],
    kit: b => [...straightBar(inPalms(b), { half: 68, plate: 13 }), ...fatGrips(b, inPalms(b))],
  }),
  'reverse-curl': curl({
    from: 17, upper: [[12, 4], [13, 4]],
    top: 126, open: true,
    say: [
      'Stand tall holding the bar at shoulder width, palms facing your thighs, thumbs towards each other. Arms straight, elbows by your sides.',
      'Bend your elbows to bring the bar up to chest height, backs of your hands facing up. Then lower it slowly until your arms are straight.',
    ],
    cue: 'This is a curl with the palms down. It is harder, so use a lighter bar than for a normal curl.',
    breathe: 'Breathe out as you bring the bar up, in as you lower it.',
    tips: ['Wrists stay in line with your forearms, never drooping', 'Elbows stay by your sides, body still', 'You should feel it along the top of your forearms'],
    kit: b => { const h = holding(b, -1); return [...h.fingers, ...straightBar(h.bar, { half: 68, plate: 12 })]; },
  }),
  'ez-reverse-curl': curl({
    top: 126, out: -4, view: 56, from: 17, upper: [[12, 0], [13, 0]],
    say: [
      'Hold the EZ bar (the one with bends) on the slopes either side of its middle, palms facing your thighs. Stand tall, arms straight.',
      'Bend your elbows to bring the bar up to chest height, backs of your hands facing up. Then lower it slowly until your arms are straight.',
    ],
    cue: 'Palms stay down the whole way. The slopes let your thumbs sit a little higher, which is easier on your wrists.',
    breathe: 'Breathe out as you bring the bar up, in as you lower it.',
    tips: ['Keep your wrists straight, not drooping', 'Elbows stay by your sides, body still', 'You should feel it along the top of your forearms'],
    kit: b => curlBar(b, -1, { plate: 11 }, 2.4),
  }),
  'db-reverse-curl': curl({
    top: 126, out: 5, from: 14,
    say: [
      'Stand tall with a dumbbell in each hand in front of your thighs, palms facing your legs. Arms straight, elbows by your sides.',
      'Bend your elbows to bring both up to chest height, backs of your hands facing the ceiling. Then lower slowly until your arms are straight.',
    ],
    cue: 'Palms face down the whole time. If your wrists droop, use lighter dumbbells.',
    breathe: 'Breathe out as you bring the dumbbells up, in as you lower them.',
    tips: ['Keep both dumbbells level, do not let them tip', 'Upper arms stay still by your sides', 'You should feel it along the top of your forearms'],
    kit: b => bells(b, 0, 6),
  }),
  'db-curl': curl({
    out: 6, from: 14,
    say: [
      'Stand tall with a dumbbell in each hand, feet hip width apart. Arms straight, palms forward, elbows tucked in by your sides.',
      'Bend both elbows to bring the dumbbells up to your shoulders, palms facing you. Then lower slowly until your arms are straight.',
    ],
    cue: 'Your upper arms stay still by your sides. Only your forearms move.',
    breathe: 'Breathe out as you bring the dumbbells up, in as you lower them.',
    tips: ['If you have to swing or lean back, go lighter', 'Take twice as long to lower as to lift', 'You should feel it in the front of your upper arms'],
    kit: b => bells(b),
  }),
  'hammer-curl': curl({
    out: 5, from: 8, top: 138, upper: [[1, 6], [6, 5]],
    say: [
      'Stand tall with a dumbbell in each hand at your sides, palms facing your legs and thumbs forward. Elbows by your sides.',
      'Bend your elbows to bring both up to your shoulders, thumbs on top, like two hammers. Then lower slowly until your arms are straight.',
    ],
    cue: 'Palms face each other all the way up and down. That is what makes it different from a normal curl.',
    breathe: 'Breathe out as you bring the dumbbells up, in as you lower them.',
    tips: ['Do not turn your wrists', 'Elbows stay by your sides, no swinging', 'You should feel it in your upper arms and the tops of your forearms'],
    kit: b => bells(b, 90),
  }),
  'db-alternating-curl': {
    ...words({
      cue: 'One arm at a time. Lower the first one all the way before the other starts.',
      breathe: 'Breathe out as each dumbbell goes up, in as it comes down.',
      tips: ['Do not lean or twist towards the working arm', 'Do the same number with each arm', 'You should feel it in the front of your upper arms'],
    }),
    view: 46,
    loop: 'round',
    steps: [
      { say: 'Stand tall with a dumbbell in each hand, arms straight, palms forward, elbows by your sides.', ...stand, arms: HANG },
      { say: 'Bend one elbow to bring that dumbbell up to your shoulder, palm facing you. The other arm stays straight.', ...stand, arms: { r: UP, l: HANG } },
      { say: 'Lower it slowly, elbow still by your side, until that arm is straight again.', ...stand, arms: HANG },
      { say: 'Now bring the other one up the same way, and lower it slowly. Keep swapping arms.', ...stand, arms: { r: HANG, l: UP } },
    ],
    kit: b => bells(b),
  },
  'cross-body-curl': {
    ...words({
      cue: 'The dumbbell crosses your chest instead of going straight up. Your elbow stays by your side.',
      breathe: 'Breathe out as each dumbbell goes up, in as it comes down.',
      tips: ['Keep your thumb on top, do not turn your wrist', 'Do not twist your body to help', 'You should feel it in your outer upper arm and forearm'],
    }),
    view: 62,
    loop: 'round',
    steps: [
      { say: 'Stand tall with a dumbbell in each hand at your sides, palms facing your legs, thumbs forward.', ...stand, arms: HAMMER },
      { say: 'Bend one elbow to bring that dumbbell across your chest towards the opposite shoulder, thumb on top.', ...stand, arms: { r: ACROSS, l: HAMMER } },
      { say: 'Lower it slowly back along the same path until that arm hangs straight by your side.', ...stand, arms: HAMMER },
      { say: 'Now do the same with the other arm, towards the other shoulder. Keep swapping arms.', ...stand, arms: { r: HAMMER, l: ACROSS } },
    ],
    kit: b => bells(b, 90),
  },
  'zottman-curl': {
    ...words({
      cue: 'Palms up on the way up, palms down on the way down.',
      breathe: 'Breathe out as you bring the dumbbells up, in as you turn and lower them.',
      tips: ['Pick a weight you can lower slowly with palms down', 'Elbows stay by your sides, even while you turn', 'You should feel it in your forearms on the way down'],
    }),
    view: 46,
    loop: 'round',
    steps: [
      { say: 'Stand tall with a dumbbell in each hand, arms straight, palms forward, elbows by your sides.', ...stand, arms: HANG },
      { say: 'Bend your elbows to bring both up to your shoulders, palms facing you, elbows still by your sides.', ...stand, arms: UP },
      { say: 'Stop at the top. Turn your thumbs in towards each other until your palms face forward.', ...stand, arms: { upper: [8, 4], lower: [134, 6] } },
      { say: 'Lower slowly with your palms facing down until your arms are straight. Then turn your palms forward again for the next one.', ...stand, arms: { upper: [5, 4], lower: [84, 6] } },
    ],
    // The whole turn happens at the top: half-way round, nearly there, then palms down all the way to the bottom.
    kit: (b, t) => bells(b, t <= 1 ? 0 : t < 2 ? 90 : t === 2 ? 155 : 180),
  },
  'drag-curl': {
    ...words({
      cue: 'The bar stays touching you all the way, so your elbows have to travel back behind you.',
      breathe: 'Breathe out as you slide the bar up, in as you lower it.',
      tips: ['Point your elbows behind you, not out to the sides', 'Do not shrug your shoulders to get it higher', 'You should feel it in the front of your upper arms'],
    }),
    view: 38,
    steps: [
      { say: 'Stand tall holding the bar at shoulder width, palms forward, arms straight. Rest the bar against your thighs.', ...stand, arms: { to: [11.5, 83.4, 20], bend: [-1, -0.1, 0.15] } },
      { say: 'Pull your elbows back and slide the bar up your body to the bottom of your chest. Then slide it slowly back down to your thighs.', ...stand, arms: { to: [12.5, 119, 20], bend: [-1, -0.1, 0.15] } },
    ],
    kit: b => straightBar(inPalms(b, 1, 1), { half: 74, plate: 10 }),
  },
  'waiter-curl': {
    ...words({
      cue: 'Keep the top of the dumbbell flat and level, like a waiter carrying a tray.',
      breathe: 'Breathe out as you bring the dumbbell up, in as you lower it.',
      tips: ['Palms stay flat, do not close them round the handle', 'Elbows stay by your sides', 'You should feel it in the front of your upper arms'],
    }),
    view: 34,
    steps: [
      { say: 'Stand a light dumbbell on its end on a bench, then lift it with both palms flat under its top end, fingers forward. Stand tall, elbows by your sides.', ...stand, arms: { upper: [4, 2], lower: [38, -30], open: true, fingers: [92, 4] } },
      { say: 'Bend your elbows to bring it up to your upper chest, palms still facing the ceiling. Then lower it slowly back to hip height.', ...stand, arms: { upper: [8, 2], lower: [122, -30], open: true, fingers: [92, 4] } },
    ],
    // Its top end rests on the palms, the handle hangs between them.
    kit: b => dumbbell(at(b.grip, [X, 6], [Y, -4.5]), Y, 7.5),
  },
  'kb-curl': curl({
    out: 6, from: 14, top: 138,
    say: [
      'Stand tall with a kettlebell in each hand, holding the middle of each handle, palms forward. Arms straight, elbows by your sides.',
      'Bend your elbows to bring both up to your shoulders, the weights hanging below your hands. Then lower slowly until your arms are straight.',
    ],
    cue: 'The weight hangs below your hand and pulls on your wrist, so work to keep that wrist straight.',
    breathe: 'Breathe out as you bring the kettlebells up, in as you lower them.',
    tips: ['Grip the handles hard so they cannot swing', 'Elbows stay by your sides', 'You should feel it in your upper arms and forearms'],
    kit: b => [b.armR, b.armL].flatMap(c => {
      // It hangs, but the forearm keeps it from swinging in under the elbow.
      const f = forearm(c);
      const hang = f[1] < 0 ? unit([f[0] * 0.5, -1, 0]) : unit([0.42, -1, 0]);
      return kettlebell(c.c, hang, 7.5, Z);
    }),
  }),
  'bb-21s': {
    ...words({
      cue: 'Seven bottom halves, seven top halves, seven full curls: 21 in a row without putting the bar down.',
      breathe: 'Breathe out each time the bar goes up, in each time it comes down.',
      tips: ['Use about half the weight of your normal curl', 'Elbows stay by your sides through all 21', 'It will burn in your upper arms. Stop if you start to swing'],
    }),
    view: 46,
    loop: 'round',
    steps: [
      { say: 'Stand tall holding the bar at shoulder width, palms forward, arms straight, elbows by your sides.', ...stand, arms: BAR(14) },
      { say: 'First seven: bend your elbows only until your forearms are level with the floor, then lower all the way.', ...stand, arms: BAR(90) },
      { ...stand, arms: BAR(14) },
      { ...stand, arms: BAR(90) },
      { say: 'Next seven: go from that halfway point up to your shoulders, then back down to halfway.', ...stand, arms: BAR(142) },
      { ...stand, arms: BAR(90) },
      { say: 'Last seven: go all the way, from straight arms right up to your shoulders and down again.', ...stand, arms: BAR(142) },
    ],
    kit: b => straightBar(inPalms(b), { half: 70, plate: 12 }),
  },

  // ─── Cable and band curls
  'cable-curl': curl({
    from: 14, view: 34,
    say: [
      'Set the cable to its lowest position and clip on a straight bar. Face it, take a step back, and hold the bar palms up, arms straight.',
      'Bend your elbows to bring the bar up to your chest. Then lower it slowly until your arms are straight again.',
    ],
    cue: 'Stand far enough back that the cable is still pulling when your arms are straight.',
    breathe: 'Breathe out as you bring the bar up, in as you lower it.',
    tips: ['Elbows stay by your sides', 'Stand tall, do not lean back against the pull', 'You should feel it in the front of your upper arms'],
    kit: b => { const c = inPalms(b); return [...machine(68, 14, c), ...handleBar(c, 27)]; },
  }),
  'cable-reverse-curl': curl({
    from: 17, upper: [[12, 4], [13, 4]], top: 124, view: 34,
    say: [
      'Set the cable to its lowest position with a straight bar. Face it, a step back, and hold the bar at shoulder width, palms down, arms straight.',
      'Bend your elbows to bring the bar up to chest height, backs of your hands facing up. Then lower it slowly until your arms are straight.',
    ],
    cue: 'Palms face down the whole way. Do not let the cable pull your wrists into a bend.',
    breathe: 'Breathe out as you bring the bar up, in as you lower it.',
    tips: ['Elbows stay by your sides', 'Use less weight than you do with palms up', 'You should feel it along the top of your forearms'],
    kit: b => { const c = inPalms(b, -1, 2.4); return [...machine(68, 14, c), ...handleBar(c, 24)]; },
  }),
  'cable-hammer-curl': curl({
    out: -10, from: 18, top: 138, view: 34, upper: [[13, -6], [12, -2]],
    say: [
      'Clip a rope to the cable at its lowest position. Face it, take a step back, and hold one end in each hand, palms facing each other.',
      'Bend your elbows to bring the rope up to your shoulders, thumbs on top. Then lower it slowly until your arms are straight.',
    ],
    cue: 'Palms face each other all the way. Do not turn your wrists.',
    breathe: 'Breathe out as you bring the rope up, in as you lower it.',
    tips: ['Grip right up against the knobs at the ends of the rope', 'Elbows stay by your sides', 'You should feel it in your upper arms and the tops of your forearms'],
    kit: b => {
      const clip = at(b.grip, [unit(sub(pulleyAt(68, 14), b.grip)), 17]);
      return [...machine(68, 14, clip), ...rope(clip, b)];
    },
  }),
  'single-arm-cable-curl': {
    ...words({
      cue: 'Your elbow stays beside your ribs. If it slides forward, use less weight.',
      breathe: 'Breathe out as you bring the handle up, in as you lower it.',
      tips: ['Both shoulders face the machine, do not twist', 'Finish all of one side, then swap arms', 'You should feel it in the front of your upper arm'],
    }),
    view: 34,
    steps: [
      { say: 'Set the cable to its lowest position with a single handle. Face it, a step back. Hold it palm up, arm straight, other hand on your hip.', ...stand, arms: { r: { upper: [9, 4], lower: [14, 2] }, l: onHip } },
      { say: 'Bend your elbow to bring the handle up to your shoulder. Then lower it slowly until your arm is straight.', ...stand, arms: { r: { upper: [10, 4], lower: [140, 2] }, l: onHip } },
    ],
    kit: b => {
      return oneHandle(b.armR, 68, 14, 16);
    },
  },
  'bayesian-curl': {
    ...words({
      cue: 'Your elbow starts behind you and stays there. That stretch is the whole point, so do not let it swing forward.',
      breathe: 'Breathe out as you bring the handle up, in as you let it go back.',
      tips: ['Lean forward slightly and stay there, no twisting', 'Finish all of one side, then swap arms', 'You should feel your upper arm stretch at the start'],
    }),
    view: 28,
    steps: [
      {
        say: 'Set the cable low, take the handle in one hand, palm forward. Turn your back to it and step forward, other foot first, until your arm is pulled behind you.',
        hips: [-1, 90], lean: 10, curl: -5, nod: -3, arms: { r: { upper: [-26, 5], lower: [-22, 5] }, l: onHip }, legs: split(14, -26),
      },
      {
        say: 'Keep your elbow back and bring the handle up beside your shoulder. Then let it go back slowly until your arm is straight behind you.',
        hips: [-1, 90], lean: 10, curl: -5, nod: -3, arms: { r: { upper: [-18, 5], lower: [122, 4] }, l: onHip }, legs: split(14, -26),
      },
    ],
    kit: b => {
      return oneHandle(b.armR, -80, 24, 26);
    },
  },
  'overhead-cable-curl': {
    ...words({
      cue: 'Your upper arms stay level with the floor. Only your forearms move.',
      breathe: 'Breathe out as you bring your hands in, in as they go back out.',
      tips: ['Fetch one handle first, then step across for the other', 'Do not let your elbows drop below your shoulders', 'You should feel it in the front of your upper arms'],
    }),
    view: [82, 8],
    steps: [
      {
        say: 'Set two facing cables just above head height, a handle on each. Stand midway, arms straight out at shoulder height, palms up.',
        ...stand, arms: { upper: [90, 86], lower: [160, 74] },
      },
      {
        say: 'Bend your elbows to bring both hands in beside your ears. Then let your arms straighten slowly out to the sides.',
        ...stand, arms: { upper: [90, 86], lower: [168, -44] },
      },
    ],
    kit: b => [
      ...sideTowers(104, 186),
      ...[b.armR, b.armL].flatMap(c => {
        const p: V3 = [0, 186, 100 * Math.sign(c.a[2])];
        return [wire([p, at(c.c, [unit(sub(p, c.c)), 9])]), ...stirrup(c.c, p, X)];
      }),
    ],
  },
  'lying-cable-curl': {
    ...words({
      cue: 'Your upper arms stay on the floor, so you cannot swing. If they lift, use less weight.',
      breathe: 'Breathe out as you bring the bar up, in as you lower it.',
      tips: ['Lie far enough back that the cable is always tight', 'To finish, let the bar down to your thighs, then sit up', 'You should feel it in the front of your upper arms'],
    }),
    view: [24, 20],
    steps: [
      {
        say: 'Set the cable to its lowest position with a straight bar. Sit facing it, take the bar palms up, then lie back with your arms by your sides.',
        hips: [0, 10], lean: -90, arms: { upper: [90, 6], lower: [112, 3] }, legs: { to: [80, 9, 17], bend: [0, 1, 0.1], toes: [168, 12] },
      },
      {
        say: 'Bend your elbows to bring the bar up and over towards your shoulders. Then lower it slowly until it almost touches your thighs.',
        hips: [0, 10], lean: -90, arms: { upper: [90, 6], lower: [206, 3] }, legs: { to: [80, 9, 17], bend: [0, 1, 0.1], toes: [168, 12] },
      },
    ],
    kit: b => { const c = inPalms(b); return [...machine(120, 18, c, 0, 130), ...handleBar(c, 28)]; },
  },
  'band-curl': curl({
    out: 5, from: 14, top: 138,
    say: [
      'Stand on the middle of a long band with both feet and hold an end in each hand, palms forward. Arms straight, elbows by your sides.',
      'Bend your elbows to pull both hands up to your shoulders. Then lower them slowly until your arms are straight.',
    ],
    cue: 'Your elbows stay by your sides, and the band never snaps your hands back down.',
    breathe: 'Breathe out as you pull the band up, in as you lower your hands.',
    tips: ['Keep both feet flat so the band cannot slip out', 'Too easy? Stand with your feet wider apart', 'You should feel it in the front of your upper arms'],
    kit: b => [...underFeet(b), ...[b.armR, b.armL].flatMap(c => handleBar(c.c, 6.5, held(c)))],
  }),
  'band-hammer-curl': curl({
    out: 5, from: 14, top: 134, view: 34,
    say: [
      'Stand on the middle of a long band with both feet. Hold an end in each hand at your sides, palms facing in, thumbs forward.',
      'Bend your elbows to pull both hands up to your shoulders, thumbs on top. Then lower them slowly until your arms are straight.',
    ],
    cue: 'Palms face each other the whole way, as if holding two hammers. Elbows stay by your sides.',
    breathe: 'Breathe out as you pull the band up, in as you lower your hands.',
    tips: ['Keep both feet flat so the band cannot slip out', 'Too easy? Stand with your feet wider apart', 'You should feel it in your upper arms and the tops of your forearms'],
    kit: b => [...underFeet(b), ...[b.armR, b.armL].flatMap(c => handleBar(c.c, 6.5, held(c, 90)))],
  }),

  // ─── Bench curls
  'seated-db-curl': {
    ...words({
      cue: 'Your back stays against the pad, so your arms have to do all of it.',
      breathe: 'Breathe out as you bring the dumbbells up, in as you lower them.',
      tips: ['Elbows point at the floor the whole time', 'Turn your palms back in as you lower', 'You should feel it in the front of your upper arms'],
    }),
    view: 42,
    steps: [
      { say: 'Set the back of a bench upright and sit tall against it, feet flat. Let the dumbbells hang by your sides, palms facing in.', ...lean(82), arms: { upper: [-2, 7], lower: [4, 6] } },
      { say: 'Bring both up to your shoulders, turning your palms up as they pass your thighs. Then lower slowly until your arms are straight.', ...lean(82), arms: { upper: [3, 7], lower: [138, 6] } },
    ],
    kit: (b, t) => [...tiltBench(82, { back: 56, wide: 26 }), ...bells(b, 90 * Math.max(0, 1 - t * 1.4))],
  },
  'incline-curl': {
    ...words({
      cue: 'Your upper arms hang straight down behind your body. Do not let your elbows swing forward.',
      breathe: 'Breathe out as you bring the dumbbells up, in as you lower them.',
      tips: ['Rest the dumbbells on your thighs while you lie back', 'Keep your head and back on the bench', 'You should feel your upper arms stretch at the bottom'],
    }),
    view: [14, 7],
    steps: [
      { say: 'Set the back of a bench a bit more than halfway up and lie back on it. Let your arms hang straight down, a dumbbell in each hand, palms forward.', ...lean(60), arms: { upper: [-3, 6], lower: [2, 5] } },
      { say: 'Bend your elbows to bring both up towards your shoulders, upper arms still hanging. Then lower slowly until your arms are straight.', ...lean(60), arms: { upper: [2, 6], lower: [130, 5] } },
    ],
    kit: b => [...tiltBench(60, { wide: 24, back: 88 }), ...bells(b)],
  },
  'incline-hammer-curl': {
    ...words({
      cue: 'Thumbs stay on top, and your upper arms hang straight down the whole time.',
      breathe: 'Breathe out as you bring the dumbbells up, in as you lower them.',
      tips: ['Rest the dumbbells on your thighs while you lie back', 'Keep your head and back on the bench', 'You should feel it in your upper arms and the tops of your forearms'],
    }),
    view: [14, 7],
    steps: [
      { say: 'Set the back of a bench a bit more than halfway up and lie back on it. Let your arms hang straight down, palms facing each other.', ...lean(60), arms: { upper: [-3, 6], lower: [2, 5] } },
      { say: 'Bend your elbows to bring both up towards your shoulders, thumbs on top. Then lower slowly until your arms are straight.', ...lean(60), arms: { upper: [2, 6], lower: [126, 5] } },
    ],
    kit: b => [...tiltBench(60, { wide: 24, back: 88 }), ...bells(b, 90)],
  },
  'spider-curl': {
    ...words({
      cue: 'Your upper arms hang straight down from your shoulders and never swing.',
      breathe: 'Breathe out as you bring the dumbbells up, in as you lower them.',
      tips: ['First put the dumbbells on the floor under the high end', 'Keep your chest pressed into the bench', 'You should feel it in the front of your upper arms'],
    }),
    view: 24,
    steps: [
      { say: 'Set the back of a bench about halfway up. Lie on it chest down, feet on the floor behind you, arms hanging straight down, palms forward.', ...PRONE, arms: { upper: [0, 5], lower: [5, 4] } },
      { say: 'Bend your elbows to bring the dumbbells up towards your shoulders. Then lower slowly until your arms hang straight again.', ...PRONE, arms: { upper: [2, 5], lower: [136, 4] } },
    ],
    kit: b => [...chestBench(b), ...bells(b, 0, 6)],
  },
  'concentration-curl': {
    ...words({
      cue: 'The back of your upper arm stays pressed against your thigh. Only your forearm moves.',
      breathe: 'Breathe out as you bring the dumbbell up, in as you lower it.',
      tips: ['Rest your free hand on your other thigh', 'Finish all of one side, then swap arms', 'You should feel it in the front of your upper arm'],
    }),
    view: [48, 12],
    steps: [
      {
        say: 'Sit on a bench, feet wide, dumbbell in one hand. Lean over, back flat, and rest the back of that upper arm on your inner thigh, arm straight, palm forward.',
        ...CONCENTRATE, arms: { l: { upper: [0, -5], lower: [6, -6] }, r: ON_KNEE },
      },
      {
        say: 'Bend your elbow to bring the dumbbell up towards your shoulder, palm facing you. Then lower it slowly until your arm is straight.',
        ...CONCENTRATE, arms: { l: { upper: [0, -5], lower: [138, -12] }, r: ON_KNEE },
      },
    ],
    kit: b => [...crossBench(-3), ...dumbbell(b.armL.c, held(b.armL))],
  },
  'preacher-curl': preacher({
    say: [
      'Set the seat so your armpits reach the top of the sloping pad. Lay your upper arms flat on it and hold the bar at shoulder width, palms up.',
      'Bend your elbows until your forearms are nearly upright. Then lower the bar slowly until your arms are almost straight.',
    ],
    cue: 'Never drop into the bottom or snap your elbows straight. Count to three as you lower.',
    breathe: 'Breathe out as you bring the bar up, in as you lower it.',
    tips: ['Take the bar from its rest, or ask someone to pass it', 'Upper arms stay flat on the pad', 'You should feel it low in your upper arms, near the elbow'],
    kit: b => [...armPad(b), ...straightBar(inPalms(b), { half: 70, plate: 12 })],
  }),
  'ez-preacher-curl': preacher({
    out: -11, view: [52, 14],
    say: [
      'Sit with your armpits at the top of the sloping pad, upper arms flat on it. Hold the EZ bar (the one with bends) on its slopes, palms up.',
      'Bend your elbows until your forearms are nearly upright. Then lower the bar slowly until your arms are almost straight.',
    ],
    cue: 'Upper arms stay flat on the pad. Let the slopes tip your palms slightly in, so your wrists stay straight.',
    breathe: 'Breathe out as you bring the bar up, in as you lower it.',
    tips: ['Take the bar from its rest, or ask someone to pass it', 'Count to three as you lower, no bouncing', 'You should feel it low in your upper arms, near the elbow'],
    kit: b => [...armPad(b), ...curlBar(b, 1, { plate: 11 })],
  }),
  'db-preacher-curl': preacher({
    one: true, view: [40, 14],
    say: [
      'Set the seat so your armpit reaches the top of the sloping pad. Lay one upper arm flat on it, palm up. Rest your free hand on the pad.',
      'Bend your elbow until your forearm is nearly upright. Then lower the dumbbell slowly until your arm is almost straight.',
    ],
    cue: 'Your upper arm stays flat on the pad from start to finish. Lower slowly and never drop into the bottom.',
    breathe: 'Breathe out as you bring the dumbbell up, in as you lower it.',
    tips: ['Keep your wrist straight, palm up', 'Finish all of one side, then swap arms', 'You should feel it low in your upper arm, near the elbow'],
    kit: b => [...armPad(b), ...dumbbell(b.armR.c, held(b.armR))],
  }),
  'cable-preacher-curl': preacher({
    view: [32, 14],
    say: [
      'Put a bench with a sloping arm pad in front of a cable set to its lowest position. Lay your upper arms on the pad and hold the bar palms up.',
      'Bend your elbows until your forearms are nearly upright. Then lower the bar slowly until your arms are almost straight.',
    ],
    cue: 'The cable keeps pulling even at the top, so pause there for a second before you lower.',
    breathe: 'Breathe out as you bring the bar up, in as you lower it.',
    tips: ['Upper arms stay flat on the pad', 'Sit far enough back that the cable is always tight', 'You should feel it low in your upper arms, near the elbow'],
    kit: b => { const c = inPalms(b); return [...armPad(b), ...machine(110, 14, c, 0, 150), ...handleBar(c, 26)]; },
  }),
  'machine-preacher-curl': preacher({
    view: [36, 14],
    say: [
      'Set the seat so your armpits reach the top of the sloping pad. Lay your upper arms flat on it and hold the machine\'s bar palms up.',
      'Bend your elbows to bring the bar up and over towards your shoulders. Then lower it slowly until your arms are almost straight.',
    ],
    cue: 'Line your elbows up with the round pivot at the side, where the machine turns. Then it moves the way your arms do.',
    breathe: 'Breathe out as you bring the bar up, in as you lower it.',
    tips: ['Put the pin in a light weight before you sit down', 'Upper arms stay flat on the pad', 'You should feel it low in your upper arms, near the elbow'],
    kit: b => [...armPad(b), ...lever(b, 29, true), ...stack(92)],
  }),
  'machine-curl': preacher({
    slope: 74, from: 80, top: 186, view: [36, 14], out: 2,
    body: { lean: 2, hips: [0, 58] },
    say: [
      'Set the seat so your upper arms lie flat on the pad in front. Sit back and take a handle in each hand, palms up, arms nearly straight.',
      'Bend your elbows to bring the handles up towards your shoulders. Then lower them slowly until your arms are almost straight.',
    ],
    cue: 'If the pad pushes your shoulders up to your ears, the seat is too low. Raise it until your upper arms lie flat.',
    breathe: 'Breathe out as you bring the handles up, in as you lower them.',
    tips: ['Put the pin in a light weight before you sit down', 'Elbows stay down on the pad, back against the seat', 'You should feel it in the front of your upper arms'],
    kit: b => [
      ...armPad(b, { from: 14, to: 40, wide: 54 }), ...lever(b, 30, false), ...stack(92),
      pad([-13, 62, 0], [-13, 104, 0], 6, 28, X), post([-18, 2.4, 0], [-18, 92, 0], 2.4),
    ],
  }),

  // ─── Pushdowns
  'tricep-pushdown': pushdown({
    view: 31,
    say: [
      'Set the cable to its highest position with a straight bar. Stand close, lean forward slightly, and hold it at chest height, palms down.',
      'Push the bar down to your thighs until your arms are straight. Then let it rise slowly until your hands are back at chest height.',
    ],
    cue: 'Your elbows stay pinned to your sides. Only your forearms move.',
    breathe: 'Breathe out as you push the bar down, in as it comes back up.',
    tips: ['Do not lean your weight on the bar', 'Stop the bar rising before your elbows drift forward', 'You should feel it in the backs of your upper arms'],
    kit: b => { const c = inPalms(b, -1, 2.2); return [...machine(HIGH, 192, c, 0, 205), ...handleBar(c, 26)]; },
  }),
  'reverse-grip-pushdown': pushdown({
    out: -5, from: 108, end: 14, view: 30, open: true,
    say: [
      'Set the cable to its highest position with a straight bar. Stand close and hold it palms up, just inside shoulder width, elbows by your sides.',
      'Straighten your arms to pull the bar down to your thighs. Then let it rise slowly until your hands are back at chest height.',
    ],
    cue: 'Palms face up at the top and forward at the bottom. Use less weight than you do with palms down.',
    breathe: 'Breathe out as you pull the bar down, in as it comes back up.',
    tips: ['Keep your wrists straight, not bent back', 'Elbows stay pinned to your sides', 'You should feel it in the backs of your upper arms'],
    kit: b => { const h = holding(b, 1); return [...h.fingers, ...machine(HIGH, 192, h.bar, 0, 205), ...handleBar(h.bar, 21)]; },
  }),
  'v-bar-pushdown': pushdown({
    outs: [-17, -8], end: 12, ends: [6, -2], view: 52,
    say: [
      'Clip a V-shaped bar to the cable at its highest position. Stand close and hold one side in each hand at chest height, palms down and tipped in.',
      'Push down in front of your thighs until your arms are straight. Then let it rise slowly until your hands are back at chest height.',
    ],
    cue: 'Your hands are close together here, so keep your elbows pinned in. They will want to drift out to the sides.',
    breathe: 'Breathe out as you push the bar down, in as it comes back up.',
    tips: ['Thumbs sit higher than your little fingers', 'Shoulders down, away from your ears', 'You should feel it in the backs of your upper arms'],
    kit: b => {
      const p = pulleyAt(HIGH, 192);
      const up = unit(sub(p, b.grip));
      const top = at(b.grip, [up, 13]);
      // The sides come out below the hands, so the V shows.
      const end = (c: Chain): V3 => at(top, [sub(c.c, top), 1.65]);
      return [...machine(HIGH, 192, top, 0, 205), post(top, end(b.armR), 2, 2), post(top, end(b.armL), 2, 2), ball(top, 2.4, 3)];
    },
  }),
  'rope-pushdown': pushdown({
    outs: [-22, 6], end: 6, view: 50,
    say: [
      'Clip a rope to the cable at its highest position. Stand close and hold the ends at chest height, palms facing each other, elbows by your sides.',
      'Push down until your arms are straight, pulling the ends apart to finish beside your thighs. Then let it rise slowly to chest height.',
    ],
    cue: 'Spread the rope at the bottom. Your hands finish either side of your thighs, not in front of them.',
    breathe: 'Breathe out as you push the rope down, in as it comes back up.',
    tips: ['Elbows stay pinned to your sides', 'Pause for a second with your arms straight', 'You should feel it in the backs of your upper arms'],
    kit: b => {
      const half = Math.abs(b.armR.c[2]);
      const clip = at(b.grip, [unit(sub(pulleyAt(HIGH, 192), b.grip)), Math.sqrt(Math.max(30, 26 * 26 - half * half))]);
      return [...machine(HIGH, 192, clip, 0, 205), ...rope(clip, b)];
    },
  }),
  'single-arm-pushdown': pushdown({
    one: true,
    say: [
      'Set the cable to its highest position with a single handle. Stand close and hold it at chest height, palm down, other hand on your hip.',
      'Push the handle down beside your thigh until your arm is straight. Then let it rise slowly to chest height.',
    ],
    cue: 'Your elbow stays tight against your ribs. Only your forearm moves.',
    breathe: 'Breathe out as you push the handle down, in as it comes back up.',
    tips: ['Do not lean over the working arm', 'Finish all of one side, then swap arms', 'You should feel it in the back of your upper arm'],
    kit: b => oneHandle(b.armR, HIGH, 192, 18, 0, 205),
  }),
  'band-pushdown': pushdown({
    say: [
      'Hang a band over a high bar, or knot it and shut the knot behind the top of a door. Hold an end in each hand at chest height, elbows by your sides.',
      'Push both hands down to your thighs until your arms are straight. Then let the band pull them back up slowly to chest height.',
    ],
    cue: 'The band should already be tight with your hands at chest height. If it is slack, hold it higher up.',
    breathe: 'Breathe out as you push down, in as your hands come back up.',
    tips: ['Use a door that opens away from you, and shut it tight', 'Elbows stay pinned to your sides', 'You should feel it in the backs of your upper arms'],
    kit: b => {
      const top = (c: Chain): V3 => [50, 201, Math.sign(c.a[2]) * 5];
      return [
        wall(56, 200, 76), ball([51, 104, -30], 2.6, -8),
        band([[54, 202, 5], top(b.armR), b.armR.c]), band([[54, 202, -5], top(b.armL), b.armL.c]),
        ...[b.armR, b.armL].flatMap(c => handleBar(c.c, 6, held(c))),
      ];
    },
  }),
  'cross-cable-tricep-ext': {
    ...words({
      cue: 'The two cables make an X in front of you: each hand pulls the one from the opposite side.',
      breathe: 'Breathe out as you straighten your arms, in as they come back.',
      tips: ['Grip the rubber ball at the end of each cable', 'Upper arms stay still, only your forearms move', 'You should feel it in the backs of your upper arms'],
    }),
    view: [72, 8],
    steps: [
      {
        say: 'Set two facing cables to the top, no handles. Stand midway, a step behind them. Hold the left one in your right hand, the right in your left, at your chest.',
        ...stand, lean: 5, arms: { upper: [14, 24], lower: [142, -50] },
      },
      {
        say: 'Keep your elbows still and push both hands down and out until your arms are straight. Then let them come back slowly to your chest.',
        ...stand, lean: 5, arms: { upper: [10, 28], lower: [12, 34] },
      },
    ],
    kit: b => [
      ...sideTowers(96, 188, 205, 30),
      ...[b.armR, b.armL].flatMap(c => {
        const p: V3 = [30, 188, -92 * Math.sign(c.a[2])];
        return [wire([p, at(c.c, [unit(sub(p, c.c)), 6])]), ball(at(c.c, [unit(sub(p, c.c)), 5]), 2.2)];
      }),
    ],
  },

  // ─── Overhead extensions
  'overhead-tricep-ext': overhead({
    out: -6, view: 44, body: { ...FORWARD, legs: split(14, -22) }, start: 296, end: 166, upper: 166,
    say: [
      'Set the cable low with a straight bar. Turn your back to it, one foot forward, and hold the bar behind your head, elbows pointing up.',
      'Straighten your arms to push the bar up overhead. Then bend your elbows to lower it slowly behind your head until you feel a stretch.',
    ],
    cue: 'Your upper arms stay beside your ears. Only your forearms move.',
    breathe: 'Breathe out as you push the bar up, in as you lower it.',
    tips: ['To start, lift the bar to your forehead, then turn round', 'Ribs down, do not arch your lower back', 'You should feel it in the backs of your upper arms'],
    kit: b => { const c = b.grip; return [...machine(-62, 16, c, 0, 150), ...handleBar(c, 24)]; },
  }),
  'overhead-rope-ext': overhead({
    out: -20, outs: [-20, 4], start: 258, end: 134, upper: 128, view: 16,
    body: { hips: [-4, 88], lean: 38, curl: -6, nod: -8, legs: split(24, -34) },
    say: [
      'Set a rope just above head height, hold it and turn your back to it. Step forward and lean, back flat, hands behind your head.',
      'Push your hands forward and up until your arms are straight, rope ends apart. Then bend your elbows to let them back slowly.',
    ],
    cue: 'Your body stays leaning at the same angle. If you rock back and forth, use less weight.',
    breathe: 'Breathe out as you straighten your arms, in as you bend them.',
    tips: ['Upper arms stay beside your ears', 'Elbows point forward, not out to the sides', 'You should feel it in the backs of your upper arms'],
    kit: b => {
      const half = Math.abs(b.armR.c[2]);
      const clip = at(b.grip, [unit(sub(pulleyAt(-66, 172), b.grip)), Math.sqrt(Math.max(30, 24 * 24 - half * half))]);
      return [...machine(-66, 172, clip, 0, 196), ...rope(clip, b)];
    },
  }),
  'french-press': overhead({
    out: -4, view: 42,
    say: [
      'Take a light bar off a rack (a stand with hooks) at shoulder height, hands just inside shoulder width, palms forward. Press it up until your arms are straight.',
      'Bend your elbows to lower the bar slowly behind your head until you feel a stretch. Then push it back up until your arms are straight.',
    ],
    flip: true,
    cue: 'Keep your elbows pointing up and close to your head. They will want to spread apart.',
    breathe: 'Breathe in as you lower the bar, out as you push it up.',
    tips: ['To finish, lower it to your shoulders, then back to the rack', 'Ribs down, do not arch your lower back', 'You should feel it in the backs of your upper arms'],
    kit: b => straightBar(b.grip, { half: 62, plate: 11 }),
  }),
  'overhead-ez-ext': overhead({
    out: -11, view: [42, 10], flip: true, body: UPRIGHT,
    say: [
      'Sit tall against an upright bench, feet flat. Hold the EZ bar (the one with bends) straight up overhead by its slopes, palms forward.',
      'Bend your elbows to lower the bar slowly behind your head until you feel a stretch. Then push it back up until your arms are straight.',
    ],
    cue: 'Your upper arms stay beside your ears. The bar moves, your elbows do not.',
    breathe: 'Breathe in as you lower the bar, out as you push it up.',
    tips: ['To start, press it up from your shoulders. Finish the same way', 'Keep your back against the pad', 'You should feel it in the backs of your upper arms'],
    kit: b => [...UPRIGHT_BENCH, ...curlBar(b, -1, { half: 56, plate: 10 }, 0)],
  }),
  'db-tricep-ext': overhead({
    out: -26, view: [-26, 10], flip: true, body: UPRIGHT, open: true,
    say: [
      'Sit tall against an upright bench. Hold one dumbbell on end, straight up overhead, both palms flat under its top end.',
      'Bend your elbows to lower it slowly behind your head until you feel a stretch. Then push it back up until your arms are straight.',
    ],
    cue: 'Keep your elbows pointing up and close in, not spreading out to the sides.',
    breathe: 'Breathe in as you lower the dumbbell, out as you push it up.',
    tips: ['Hook your thumbs round the handle so it cannot slip', 'Start and finish with it resting on one shoulder', 'You should feel it in the backs of your upper arms'],
    kit: b => [...UPRIGHT_BENCH, ...dumbbell(at(b.grip, [Y, -6]), Y, 7.5)],
  }),
  'single-arm-db-ext': overhead({
    out: -14, flip: true, one: onHip, start: 300, view: -34,
    say: [
      'Stand tall and press one dumbbell from your shoulder straight up overhead, palm forward. Put your other hand on your hip.',
      'Bend your elbow to lower it slowly behind your head until you feel a stretch. Then push it back up until your arm is straight.',
    ],
    cue: 'Your elbow points at the ceiling and stays there. Only your forearm moves.',
    breathe: 'Breathe in as you lower the dumbbell, out as you push it up.',
    tips: ['Stand straight, do not lean to the other side', 'Finish all of one side, then swap arms', 'You should feel it in the back of your upper arm'],
    kit: b => dumbbell(b.armR.c, held(b.armR), 6),
  }),
  'single-arm-cable-overhead-ext': overhead({
    out: -4, one: onHip, body: { ...FORWARD, legs: split(14, -22) }, start: 294, end: 168, upper: 168,
    say: [
      'Set the cable low with one handle. Lift it to your shoulder, turn your back to the machine, one foot forward, then point your elbow up, hand behind your head.',
      'Straighten your arm until your hand is above your head. Then bend your elbow to lower it slowly until you feel a stretch.',
    ],
    cue: 'Your upper arm stays beside your ear from start to finish. Only your forearm moves.',
    breathe: 'Breathe out as you straighten your arm, in as you bend it.',
    tips: ['Ribs down, do not arch your lower back', 'Finish all of one side, then swap arms', 'You should feel it in the back of your upper arm'],
    kit: b => oneHandle(b.armR, -62, 16, 16, 90, 150),
  }),
  'katana-extension': {
    ...words({
      cue: 'Think of drawing a sword from behind your back: up and out to the side, in line with the cable.',
      breathe: 'Breathe out as you straighten your arm, in as you bend it.',
      tips: ['Pass the handle over your other shoulder with your free hand', 'Finish all of one side, then swap arms', 'You should feel it in the back of your upper arm'],
    }),
    view: [-62, 10],
    steps: [
      {
        say: 'Set the cable low with one handle. Turn your back to it and stand so it is behind your other shoulder. Hold the handle behind your neck, elbow pointing up and out.',
        ...stand, lean: 6, legs: split(12, -16), arms: { r: { upper: [170, 36], lower: [297, -64] }, l: onHip },
      },
      {
        say: 'Straighten your arm up and out to the side in one long diagonal line, upper arm still. Then bend your elbow and let it come back slowly.',
        ...stand, lean: 6, legs: split(12, -16), arms: { r: { upper: [170, 36], lower: [172, 36] }, l: onHip },
      },
    ],
    kit: b => oneHandle(b.armR, -58, 30, -44, 0, 150),
  },
  'band-overhead-tricep-ext': overhead({
    out: -20, body: { ...FORWARD, legs: { r: { to: foot(-24, 9), bend: [1, 0.2, 0.1] }, l: { to: foot(14, 9), bend: [1, 0.2, 0.1] } } }, start: 296, end: 170, upper: 170, view: -24,
    say: [
      'Stand on one end of a long band, under the middle of your back foot, heel down. Hold the other end behind your head in both hands, elbows pointing up.',
      'Push your hands up until your arms are straight. Then bend your elbows to let them come down slowly behind your head.',
    ],
    cue: 'Your elbows stay up beside your ears. Do not let the band drag them down.',
    breathe: 'Breathe out as you push your hands up, in as they come down.',
    tips: ['Keep your back foot firmly on the band so it cannot slip', 'Ribs down, do not arch your lower back', 'You should feel it in the backs of your upper arms'],
    kit: b => {
      const f = mix3(b.legR.c, b.legR.tip, 0.45);
      // It lies against the back once the arms are up.
      const back = at(b.chest, [b.top[1], -12]);
      const over = b.grip[0] < back[0] ? [] : [back];
      const side = (z: number): Solid => band([[f[0], 1.5, f[2] + z], ...over.map((p): V3 => [p[0], p[1], z]), at(b.grip, [Z, z])], 8);
      return [side(-2.6), side(2.6)];
    },
  }),

  // ─── Kickbacks and the triceps machine
  'tricep-kickback': {
    ...words({
      cue: 'Your upper arm stays level with your back. If your elbow drops, use a lighter dumbbell.',
      breathe: 'Breathe out as you straighten your arm, in as you lower the dumbbell.',
      tips: ['Keep your back flat, like a table', 'Finish all of one side, then swap arms', 'You should feel it in the back of your upper arm'],
    }),
    view: [12, 8],
    steps: [
      {
        say: 'Put one knee and the hand on that side on a bench, back flat. Take a light dumbbell in your other hand, palm in, and lift that elbow level with your back.',
        ...ON_BENCH, arms: { r: { upper: [-80, 3], lower: [6, 2] }, l: ON_BENCH_HAND },
      },
      {
        say: 'Straighten your arm behind you until it is level with your body. Then bend your elbow slowly until the dumbbell hangs down again.',
        ...ON_BENCH, arms: { r: { upper: [-80, 3], lower: [-84, 3] }, l: ON_BENCH_HAND },
      },
    ],
    kit: b => [...KNEE_BENCH, ...dumbbell(b.armR.c, held(b.armR, 90), 6)],
  },
  'cable-kickback': {
    ...words({
      cue: 'Your upper arm stays along your side the whole time. Only your forearm moves.',
      breathe: 'Breathe out as you straighten your arm, in as you bend it.',
      tips: ['Keep your back flat and your chest up', 'Finish all of one side, then swap arms', 'You should feel it in the back of your upper arm'],
    }),
    view: [10, 8],
    steps: [
      {
        say: 'Set a cable at knee height with one handle. Face it, step back, other foot in front. Lean over, back flat, free hand on that thigh, working elbow up by your side.',
        ...BENT, arms: { r: { upper: [-72, 3], lower: [22, 2] }, l: { to: [13, 60, 10], bend: [-1, 0.2, 0.6] } },
      },
      {
        say: 'Straighten your arm behind you until it is in line with your body. Then bend your elbow slowly until your forearm hangs down again.',
        ...BENT, arms: { r: { upper: [-72, 3], lower: [-74, 3] }, l: { to: [13, 60, 10], bend: [-1, 0.2, 0.6] } },
      },
    ],
    kit: b => oneHandle(b.armR, 100, 48, 21, 90, 150),
  },
  'machine-tricep-ext': preacher({
    slope: 60, from: 186, top: 64, view: [24, 12], out: 1,
    body: { lean: 4, hips: [0, 57] },
    say: [
      'Set the seat so your upper arms lie flat on the pad in front. Sit back and hold the handles by your shoulders, palms forward, elbows bent.',
      'Push the handles forward and down until your arms are straight. Then let them come back slowly to your shoulders.',
    ],
    cue: 'Line your elbows up with the round pivot at the side, where the machine turns.',
    breathe: 'Breathe out as you push the handles down, in as they come back.',
    tips: ['Put the pin in a light weight before you sit down', 'Upper arms stay flat on the pad', 'You should feel it in the backs of your upper arms'],
    kit: b => [
      ...armPad(b, { from: 13, to: 38, wide: 54 }), ...lever(b, 31, false), ...stack(92),
      pad([-12, 62, 0], [-10, 104, 0], 6, 28, X), post([-17, 2.4, 0], [-16, 92, 0], 2.4),
    ],
  }),

  // ─── Wrists and grip
  'wrist-curl': wrists({
    from: 44, to: 140, pose: ON_THIGHS,
    say: [
      'Sit with your forearms flat on your thighs, hands past your knees, palms up. Let the bar pull your knuckles down towards the floor.',
      'Curl your knuckles up towards you as far as they will go. Then lower slowly until your hands hang down again.',
    ],
    cue: 'Only your hands move. Your forearms stay flat on your thighs.',
    breathe: 'Breathe out as you curl your hands up, in as you lower them.',
    tips: ['Start with a light bar, with no plates on it', 'Go right down and right up, slowly', 'You should feel it on the inside of your forearms'],
    kit: (b, h) => [...crossBench(-6, 43, 32), ...bareBar(h.bar)],
  }),
  'reverse-wrist-curl': wrists({
    from: 40, to: 128, pose: AT_BENCH, down: true,
    say: [
      'Kneel at a bench with your forearms flat across it, palms down, hands over the far edge. Let the bar pull your knuckles down.',
      'Lift the backs of your hands up towards you as far as they will go. Then lower slowly until your hands hang down again.',
    ],
    cue: 'Palms face down, and these muscles are small. Start with a light bar with no plates on it.',
    breathe: 'Breathe out as you lift your hands, in as you lower them.',
    tips: ['Forearms stay flat on the bench, only your hands move', 'Keep your thumbs wrapped round the bar', 'You should feel it along the top of your forearms'],
    kit: (b, h) => [...crossBench(b.armR.c[0] - 18, 43, 40, 26), ...bareBar(h.bar)],
  }),
  'db-wrist-curl': wrists({
    from: 44, to: 140, pose: AT_BENCH, arrowAt: 2, view: [50, 12], one: { to: [20, 54, -13], bend: [-0.4, -1, 0.6], open: true, fingers: [84, -50] },
    say: [
      'Kneel at a bench with one forearm flat across it, palm up, hand over the far edge. Let the dumbbell pull your knuckles down.',
      'Curl your knuckles up towards you as far as they will go. Then lower slowly until your hand hangs down again.',
    ],
    cue: 'Your forearm stays flat on the bench. Only your hand moves.',
    breathe: 'Breathe out as you curl your hand up, in as you lower it.',
    tips: ['Hold the forearm down with your other hand', 'Finish all of one side, then swap arms', 'You should feel it on the inside of your forearm'],
    kit: (b, h) => [...crossBench(b.armR.c[0] - 18, 43, 36, 26), ...dumbbell(h.right, Z, 5)],
  }),
  'cable-wrist-curl': wrists({
    from: 44, to: 140, pose: ON_THIGHS,
    say: [
      'Put a bench by a cable at its lowest position with a straight bar. Sit facing it, forearms on your thighs, palms up. Let the bar pull your knuckles down.',
      'Curl your knuckles up towards you as far as they will go. Then let the cable pull them down slowly.',
    ],
    cue: 'Sit far enough back that the cable stays tight even with your hands down.',
    breathe: 'Breathe out as you curl your hands up, in as you lower them.',
    tips: ['Forearms stay flat on your thighs, only your hands move', 'Put the pin in one of the lightest weights to start', 'You should feel it on the inside of your forearms'],
    kit: (b, h) => [...crossBench(-6, 43, 32), ...handleBar(h.bar, 25), ...machine(104, 14, h.bar, 0, 100)],
  }),
  'finger-curl': wrists({
    from: 82, to: 88, pose: ON_THIGHS, fingers: true, within: 24,
    say: [
      'Sit with your forearms on your thighs, palms up, holding a light bar. Open your fingers and let the bar roll down to your fingertips.',
      'Close your fingers to roll the bar back up into your palms, and squeeze into a tight fist. Then open them slowly again.',
    ],
    cue: 'Only your fingers move. If your wrists bend, the bar is too heavy.',
    breathe: 'Breathe out as you close your fingers, in as you open them.',
    tips: ['Lower it slowly so it cannot roll off your fingers', 'Use all four fingers evenly', 'You should feel it in your fingers and the inside of your forearms'],
    kit: (b, h) => [...crossBench(-6, 43, 32), ...bareBar(h.bar)],
  }),
  'behind-back-wrist-curl': {
    ...words({
      cue: 'Your arms stay straight. The bar only moves as far as your wrists can bend.',
      breathe: 'Breathe out as you curl your hands up, in as you lower them.',
      tips: ['Take the bar from a rack or bench just behind you', 'Stand tall, do not lean forward', 'You should feel it on the inside of your forearms'],
    }),
    view: [-30, 9],
    close: { on: 'hands', within: 32 },
    steps: [
      {
        say: 'Stand tall and hold the bar behind you at arm\'s length, hands shoulder width apart, palms facing back.',
        ...stand, arms: { upper: [-11, 4], lower: [-11, 3], open: true, fingers: [12, 0] },
      },
      {
        say: 'Curl your knuckles up and back, away from your legs, as far as they will go. Then lower slowly until your hands hang down.',
        ...stand, arms: { upper: [-11, 4], lower: [-11, 3], open: true, fingers: [-66, 0] },
      },
    ],
    kit: (b, t) => {
      const h = holding(b, -1);
      const side: V3 = [b.armR.c[0], b.armR.c[1], 27];
      const [low, high]: V3[] = [spin([0, -1, 0], Z, 12), spin([0, -1, 0], Z, -66)];
      return [
        ...h.fingers, ...straightBar(h.bar, { half: 62, plate: 8 }),
        ...(t === 0 ? sweep(side, low, high, 19) : t === 1 ? sweep(side, high, low, 19) : []),
      ];
    },
  },
  'wrist-roller': {
    ...words({
      cue: 'Your arms stay straight out at shoulder height. Your wrists do the winding.',
      breathe: 'Keep breathing steadily all the way up and all the way down.',
      tips: ['Never let the cord spin loose, lower it under control', 'Stand tall, do not lean back', 'You should feel it all along your forearms'],
    }),
    view: [34, 10],
    arrows: [],
    steps: [
      { say: 'Hold the roller (a handle with a weight on a cord) straight out at shoulder height, palms down, the weight hanging near the floor.', ...stand, arms: ROLL(1) },
      { say: 'Turn the roller with one wrist and then the other, as if wringing a towel, to wind the cord up around it.', ...stand, arms: ROLL(-1) },
      { say: 'Keep going until the weight reaches the roller. Then unwind it slowly the same way, one wrist at a time.', ...stand, arms: ROLL(1) },
    ],
    kit: (b, t) => {
      const h = holding(b, -1);
      const drop = 108 - 47 * t;
      const c = h.bar;
      const side = (y: number): V3 => at(c, [X, 17], [Y, -y]);
      const up = arrowTo([side(80), side(56)], side(48), X);
      const down = arrowTo([side(26), side(50)], side(58), X);
      return [
        ...(t === 0 ? up : t === 2 ? down : []), ...h.fingers, rod(at(c, [Z, -24]), at(c, [Z, 24]), 1.7), post(at(c, [Z, -3 - t]), at(c, [Z, 3 + t]), 2 + t * 0.4, 1),
        wire([at(c, [Y, -2]), at(c, [Y, -drop])], 0.7), ...plate(at(c, [Y, -drop - 2]), Z, 10),
      ];
    },
  },
  'plate-pinch': {
    ...words({
      cue: 'Hold with your fingertips and thumb only. Do not hook your fingers under the edge.',
      breathe: 'Keep breathing steadily while you hold. Do not hold your breath.',
      tips: ['Start with the smallest plates you have', 'Keep your toes clear in case one drops', 'You should feel it in your thumbs, fingers and forearms'],
    }),
    view: [32, 10],
    steps: [
      {
        say: 'Stand two small plates on edge by each foot, smooth sides out. Bend your knees, back flat, and pinch each pair together: thumb inside, fingers outside.',
        hips: [-20, 44], lean: 50, curl: -6, nod: -14, legs: { to: foot(-2, 10), bend: [1, 0.6, 0.15] }, arms: { to: [4, 28, 24], bend: [-1, 0, 0.5], open: true, fingers: [2, 0] },
      },
      {
        say: 'Squeeze hard and stand up tall, arms straight. Hold until they start to slip, then bend your knees and put them down gently.',
        hips: [0, 92], lean: 1, curl: -5, legs: { to: foot(-2, 10), bend: [1, 0.6, 0.15] }, arms: { to: [2, 82.8, 24], bend: [-1, 0, 0.5], open: true, fingers: [2, 0] },
      },
    ],
    kit: b => [b.armR, b.armL].flatMap(c => {
      const s = Math.sign(c.a[2]);
      const m: V3 = [c.c[0], c.c[1] - 16, c.c[2] - 2.5 * s];
      return [disc(at(m, [Z, 1.7]), Z, 12, 3, s > 0 ? 0 : -1), disc(at(m, [Z, -1.7]), Z, 12, 3, s > 0 ? -1 : 0)];
    }),
  },
  gripper: {
    ...words({
      cue: 'Set the handle deep in the base of your palm. If it sits out by your fingers, it will not close.',
      breathe: 'Breathe out as you squeeze, in as you let it open.',
      tips: ['Take twice as long to open as to squeeze', 'Finish all of one side, then swap hands', 'You should feel it in your fingers and the inside of your forearm'],
    }),
    view: [24, 10],
    close: { on: 'hands', within: 16 },
    arrows: [],
    steps: [
      { say: 'Sit tall, elbow by your side. Rest one handle against the base of your thumb and wrap your four fingers round the other.', ...SIT, arms: { l: GRIP, r: REST } },
      { say: 'Squeeze until the two handles touch and hold for a second. Then let it open slowly, keeping hold of it.', ...SIT, arms: { l: GRIP, r: REST } },
    ],
    kit: (b, t) => [...crossBench(-4, 43, 28), ...squeezer(b.armL, t)],
  },
  'pronation-supination': {
    ...words({
      cue: 'Hold the dumbbell near one end. The long end is what makes your forearm work.',
      breathe: 'Breathe out as you turn your hand over, in as you turn it back.',
      tips: ['Your elbow and forearm stay on your thigh', 'Finish all of one side, then swap arms', 'You should feel it deep in your forearm'],
    }),
    view: [58, 12],
    close: { on: 'hands', within: 34 },
    arrows: [],
    steps: [
      { say: 'Sit with one forearm on your thigh, hand past your knee. Hold a light dumbbell near one end, palm up, the long end pointing out to the side.', ...ON_THIGHS, arms: { r: TURN, l: REST_LOW } },
      { say: 'Turn your forearm until the dumbbell stands upright, thumb on top.', ...ON_THIGHS, arms: { r: TURN, l: REST_LOW } },
      { say: 'Keep turning until your palm faces the floor. Then turn slowly back the same way until your palm faces up.', ...ON_THIGHS, arms: { r: TURN, l: REST_LOW } },
    ],
    kit: (b, t) => {
      // From pointing out, over the top, to pointing in.
      const long: V3 = spin(Z, X, -90 * t);
      const turn = t === 0 ? sweep(b.armR.c, long, spin(long, X, -82), 25) : t === 2 ? sweep(b.armR.c, long, spin(long, X, 82), 25) : [];
      return [...crossBench(-6, 43, 32), ...dumbbell(at(b.armR.c, [long, 6]), long, 6), ...turn];
    },
  },
};
