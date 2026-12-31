// Rows, face pulls, rear delt flyes, shrugs, upright rows and high pulls.

import { Body, Limb, Pair, Pose, solve } from '../body';
import {
  band, barbell, bench, disc, dumbbell, handleBar, kettlebell, pad, post, pulley, rod, ropeTo, smithRails, Solid,
  step, stirrup, tower, trapBar, wire,
} from '../kit';
import { foot, heelUp, Move } from '../move';
import { at, mix3, rad, square, sub, unit, V3 } from '../vec';

type XY = [number, number];

// ─── Placing things on the body ─────────────────────────────────────────────

/** A proud chest: the upper back a touch arched, in every one of these. */
const ARCH = -6;

/** A point given from the body: `up` the spine from the hips, `front` of it, `out` to the side. */
const on = (h: XY, lean: number, up: number, front: number, out = 0): V3 => {
  let [x, y] = h;
  let left = up;
  let a = rad(lean);
  // The same three lengths of spine as in body.ts.
  for (const [n, bent] of [[13, 0], [14, 0.5], [999, 1]]) {
    a = rad(lean + ARCH * bent);
    const k = Math.min(left, n);
    x += k * Math.sin(a);
    y += k * Math.cos(a);
    left -= k;
    if (left <= 0) break;
  }
  return [x + front * Math.cos(a), y - front * Math.sin(a), out];
};

/** How far the shoulder blades travel in a row: let forward at the start, drawn back at the end. */
const LONG = 2;
const BACK = -3;

/** A straight arm at an angle: 0 hangs, 90 points forward, 180 is overhead. */
const reachAt = (h: XY, lean: number, raise: number, out: number, reach = LONG, up = 0): V3 => {
  const [x, y] = on(h, lean, 48.5 + up, reach);
  const r = Math.sqrt(57.95 ** 2 - (out - 17.5) ** 2);
  return [x + r * Math.sin(rad(raise)), y - r * Math.cos(rad(raise)), out];
};

/** A straight arm hanging from the shoulder; `dx` is how far in front of it the hand is. */
const hang = (h: XY, lean: number, out: number, dx = 0, reach = LONG, up = 0): V3 => {
  const [x, y] = on(h, lean, 48.5 + up, reach);
  return [x + dx, y - Math.sqrt(57.95 ** 2 - dx ** 2 - (out - 17.5) ** 2), out];
};

/** Elbows going behind the body: `flare` 0.2 is close to the ribs, 1.5 well out to the side. */
const behind = (lean: number, flare: number, down = 0.35): V3 => {
  const s = Math.sin(rad(lean));
  const c = Math.cos(rad(lean));
  return [-c - down * s, s - down * c, flare];
};

/** Hips for bending over with the shoulders above x and the ankles at 0. `leg` 85 is straight, less is bent. */
const hipsFor = (lean: number, x: number, leg = 81): XY => {
  const hx = x - on([0, 0], lean, 48.5, LONG)[0];
  return [hx, 8 + Math.sqrt(leg ** 2 - hx ** 2)];
};

const shift = (list: Solid[], d: V3): Solid[] => {
  const m = (p: V3): V3 => [p[0] + d[0], p[1] + d[1], p[2] + d[2]];
  return list.map(s => {
    switch (s.t) {
      case 'rod': return { ...s, a: m(s.a), b: m(s.b) };
      case 'wire': return { ...s, pts: s.pts.map(m) };
      default: return { ...s, c: m(s.c) };
    }
  });
};

const X: V3 = [1, 0, 0];
const Y: V3 = [0, 1, 0];
const Z: V3 = [0, 0, 1];

type Say = [start: string, end: string];

const both = (b: Body, make: (c: V3, side: 1 | -1) => Solid[]): Solid[] => [...make(b.armR.c, 1), ...make(b.armL.c, -1)];
const dumbbells = (b: Body, along: V3 = X, size = 6.5): Solid[] => both(b, c => dumbbell(c, along, size));

const TALL: XY = [0, 92];

/** Seen from close to the side, so the back shows as one flat line. */
const SIDE: [number, number] = [20, 8];

// ─── Bent over, both hands ──────────────────────────────────────────────────

interface Bent {
  lean: number;
  hips: XY;
  /** Ankles from the middle, in front of 0, and off the floor. */
  stance?: number;
  feet?: number;
  high?: number;
  /** Hands from the middle. */
  grip: number;
  /** Where the hands end: up from the hips, and in front of the spine. */
  touch: [up: number, front: number];
  /** Hands from the middle at the end, when they part. */
  gripEnd?: number;
  flare: number;
  down?: number;
  /** Hands this far in front of straight below the shoulders at the start. */
  dx?: number;
  legs?: Limb;
}

const bentSteps = (o: Bent, say: Say): Move['steps'] => {
  const legs = o.legs ?? { to: foot(o.feet ?? 0, o.stance ?? 12, o.high) };
  const bend = behind(o.lean, o.flare, o.down);
  const base = { hips: o.hips, lean: o.lean, curl: ARCH, nod: -6, legs };
  return [
    { ...base, say: say[0], reach: LONG, arms: { to: hang(o.hips, o.lean, o.grip, o.dx), bend } },
    { ...base, say: say[1], reach: BACK, arms: { to: on(o.hips, o.lean, ...o.touch, o.gripEnd ?? o.grip), bend } },
  ];
};

/** Hips for reaching down to something at x, y with straight arms and this lean. */
const hipsOver = (lean: number, x: number, y: number, out: number): XY => {
  const s = on([0, 0], lean, 48.5, LONG);
  return [x - s[0], y + Math.sqrt(57.95 ** 2 - (out - 17.5) ** 2) - s[1]];
};

/** Standing tall with the bar on the thighs, on the same feet: how it comes off a rack. */
const tallWith = (o: Bent, dx = 12): Pose => {
  const h: XY = [(o.feet ?? 0) + TALL[0], TALL[1] + (o.high ?? 0)];
  return { hips: h, lean: 4, curl: ARCH, legs: o.legs ?? { to: foot(o.feet ?? 0, o.stance ?? 12, o.high) }, arms: swing(dx, o.grip) };
};

/** Knees bent, back flat, reaching down to a handle that rests at x, y. */
const downTo = (o: Bent, lean: number, x: number, y: number): Pose => ({
  hips: hipsOver(lean, x, y, o.grip), lean, curl: ARCH, nod: -10, reach: LONG,
  legs: { to: foot(o.feet ?? 0, o.stance ?? 12, o.high), bend: [1, 0.2, 0.35] }, arms: { to: [x, y, o.grip], bend: [-1, 0, 0.3] },
});

/** Picking the weight up, getting set, two reps, and putting it back: the whole of a heavy row. */
const wholeRow = (o: Bent, first: Pose, [pick, set, pull, done]: [string, string, string, string]): Move['steps'] => {
  const [low, high] = bentSteps(o, [set, pull]);
  const quiet = (p: Move['steps'][number]) => ({ ...p, say: undefined });
  return [{ ...first, say: pick }, low, high, quiet(low), quiet(high), { ...low, say: done }];
};

// ─── Bent over, one arm at a time ───────────────────────────────────────────

/** The right arm works. The left hand and both feet stay where they are put. */
interface OneArm {
  lean: number;
  hips: XY;
  legs: Pair;
  /** The left arm, holding the body up. */
  prop: Limb;
  out: number;
  dx?: number;
  touch: [up: number, front: number, out: number];
  flare: number;
  /** Shoulders turning with the pull, for heavy rows. */
  twist?: [number, number];
}

const oneArmSteps = (o: OneArm, say: Say): Move['steps'] => {
  const bend = behind(o.lean, o.flare);
  const base = { hips: o.hips, lean: o.lean, curl: ARCH, nod: -6, legs: o.legs };
  return [
    { ...base, say: say[0], twist: o.twist?.[0], arms: { r: { to: hang(o.hips, o.lean, o.out, o.dx, 0), bend }, l: o.prop } },
    { ...base, say: say[1], twist: o.twist?.[1], arms: { r: { to: on(o.hips, o.lean, ...o.touch), bend }, l: o.prop } },
  ];
};

/** A hand resting on the front of the left thigh, `t` of the way to the knee. */
const onThigh = (h: XY, lean: number, ankle: V3, t = 0.72): V3 => {
  const { a, b, face } = solve({ hips: h, lean, curl: ARCH, arms: {}, legs: { to: ankle } }).legR;
  const p = at(mix3(a, b, t), [face, 9]);
  return [p[0], p[1], p[2]];
};

/** Split stance, free hand on the front thigh. */
const split = (h: XY, lean: number, front: number, rear: number, out = 12): Pick<OneArm, 'lean' | 'hips' | 'legs' | 'prop'> => ({
  lean, hips: h,
  legs: { r: { to: foot(rear, out) }, l: { to: foot(front, 11) } },
  prop: { to: onThigh(h, lean, foot(front, 11)), bend: [-0.7, 0.3, 1] },
});

// ─── Lying or leaning on a pad ──────────────────────────────────────────────

/** An incline bench used the wrong way round: the figure leans its front on the raised back. */
const proneBench = (h: XY, lean: number, { low = 2, high = 42, wide = 26, gap = 13 } = {}): Solid[] => {
  const a = on(h, lean, low, gap - 1);
  const b = on(h, lean, high, gap);
  const under = on(h, lean, low + (high - low) * 0.7, gap + 4);
  const hinge = on(h, lean, low + 6, gap + 3);
  const rear = under[0] + 12;
  const front = hinge[0] - 6;
  return [
    post(hinge, [hinge[0], 3, 0], 2.2), post(under, [rear - 4, 3, 0], 2.2), post([front, 2.4, 0], [rear, 2.4, 0], 2),
    post([front, 2.4, -17], [front, 2.4, 17], 2), post([rear, 2.4, -17], [rear, 2.4, 17], 2),
    pad(a, b, 6, wide, behind(lean, 0, 0)),
  ];
};

/** Lying on it: legs long behind, up on the balls of the feet. */
const proneLegs = (h: XY, out = 15, leg = 82): Limb => {
  const up = heelUp(0, out, 38);
  const x = h[0] - Math.sqrt(leg ** 2 - (h[1] - up.to[1]) ** 2);
  return { ...up, to: [x, up.to[1], out], bend: [0.5, -1, 0.2] };
};

/** An incline bench stood over, so only what is rested on its top edge at p touches it. */
const standBench = (p: V3): Solid[] => {
  const d: V3 = unit([0.6, 0.8, 0]);
  const top = at(p, [d, 1], [[0.8, -0.6, 0], 3]);
  const low = at(top, [d, -60]);
  const mid = at(top, [d, -26], [[0.8, -0.6, 0], 4]);
  return [
    pad([low[0] - 24, low[1] + 1, 0], [low[0], low[1] - 1, 0], 6, 22), pad(low, top, 6, 22, [-0.8, 0.6, 0]),
    post([low[0] - 6, low[1] - 3, 0], [low[0] - 6, 3, 0], 2.2), post(mid, [mid[0] + 14, 3, 0], 2.2),
    post([low[0] - 12, 2.4, 0], [mid[0] + 18, 2.4, 0], 2),
    post([low[0] - 12, 2.4, -14], [low[0] - 12, 2.4, 14], 2), post([mid[0] + 18, 2.4, -17], [mid[0] + 18, 2.4, 17], 2),
  ];
};

// ─── Cables and bands ───────────────────────────────────────────────────────

const cable = (x: number, high: number, to: V3): Solid => wire([pulley(x, high, 0, to), to]);

/** A short column with its pulley at the floor. */
const lowPulley = (x: number): Solid[] => [...tower(x, 16, 0, 112).slice(0, 2), disc([x, 16, 0], Z, 4.5, 3, 14)];

/** A rope of fixed length whose tails spread as the hands part. */
const ropeFrom = (b: Body, x: number, high: number, tail = 30): Solid[] => {
  const half = Math.min(tail - 2, Math.abs(b.armR.c[2] - b.armL.c[2]) / 2);
  const clip = at(b.grip, [unit([x - b.grip[0], high - b.grip[1], 0]), Math.sqrt(tail ** 2 - half ** 2)]);
  return [...ropeTo(clip, b.armR.c, b.armL.c), cable(x, high, clip)];
};

/** Two upright grips joined to one clip, held with the palms facing each other. */
const vHandle = (b: Body, x: number, high: number): Solid[] => {
  const clip = at(b.grip, [unit([x - b.grip[0], high - b.grip[1], 0]), 13]);
  return [
    ...both(b, c => {
      const top = at(c, [Y, 5.5]);
      const low = at(c, [Y, -5.5]);
      return [rod(top, low, 1.5), wire([top, clip, low], 0.9)];
    }),
    cable(x, high, clip),
  ];
};

/** The seated cable row: a long seat, a plate for the feet and a low pulley. */
const ROW_HIPS: XY = [0, 54];
const ROW_PULLEY: XY = [118, 66];
const rowStation = (): Solid[] => [
  pad([-20, 41, 0], [30, 41, 0], 6, 30), post([-12, 38, 0], [-12, 2.4, 0]), post([22, 38, 0], [22, 2.4, 0]),
  post([-20, 2.4, 0], [118, 2.4, 0]), post([-20, 2.4, -16], [-20, 2.4, 16]),
  pad([79, 22, 0], [87, 52, 0], 4, 46, [-1, 0.3, 0]), post([83, 32, 0], [94, 3, 0], 2.2),
  ...tower(ROW_PULLEY[0], ROW_PULLEY[1], 0, 140),
];

interface Seated { raise: number; grip: [start: number, end: number]; touch: [up: number, front: number]; flare: number; down?: number }

const seatedSteps = (o: Seated, say: Say): Move['steps'] => {
  const legs: Limb = { to: [70, 38, 12], toes: [162, 6], bend: [0.3, 1, 0.25] };
  const base = { hips: ROW_HIPS, lean: 3, curl: ARCH, legs };
  const bend = behind(3, o.flare, o.down ?? 0.5);
  return [
    { ...base, say: say[0], reach: 4, arms: { to: reachAt(ROW_HIPS, 3, o.raise, o.grip[0], 4), bend } },
    { ...base, say: say[1], reach: BACK, arms: { to: on(ROW_HIPS, 3, ...o.touch, o.grip[1]), bend } },
  ];
};

// ─── Seated machines with a chest pad and levers ────────────────────────────

const SEAT_HIPS: XY = [0, 54];
const SEAT_LEAN = 4;
const seatLegs: Limb = { to: foot(28, 19), bend: [1, 1, 0.4] };

const chestSeat = (column: number, tall: number): Solid[] => {
  const p = on(SEAT_HIPS, SEAT_LEAN, 31, 16);
  return [
    pad([-15, 41, 0], [13, 41, 0], 6, 30), post([-2, 38, 0], [-2, 2.4, 0]), post([-14, 2.4, 0], [column, 2.4, 0]),
    post([-14, 2.4, -17], [-14, 2.4, 17]), post([column, 2.4, -26], [column, 2.4, 26]),
    pad(on(SEAT_HIPS, SEAT_LEAN, 18, 13.4), on(SEAT_HIPS, SEAT_LEAN, 43, 13.4), 6, 24, X),
    post(p, [column, p[1] + 4, 0]), post([column, 2.4, 0], [column, tall, 0], 3, -2),
  ];
};

/** A lever from a pivot to the hand, a little outside it, with the grip across to the hand. */
const lever = (c: V3, side: 1 | -1, pivot: XY, upright = false, off = 9): Solid[] => {
  const end: V3 = [c[0], c[1], c[2] + off * side];
  return [
    post([pivot[0], pivot[1], end[2]], end, 2),
    ...(upright
      ? [rod(end, c, 1.2), rod(at(c, [Y, 6]), at(c, [Y, -6]), 1.5)]
      : [rod(end, [c[0], c[1], c[2] - 6 * side], 1.5)]),
  ];
};

/** Two levers that move on their own, each with its own plate part-way up. */
const plateLevers = (b: Body, pivot: XY, t: number, r: number): Solid[] => [
  post([pivot[0], pivot[1], -38], [pivot[0], pivot[1], 38], 2), post([pivot[0], pivot[1], 0], [pivot[0], 2.4, 0], 2),
  ...both(b, (c, s) => {
    const q = mix3([pivot[0], pivot[1], c[2] + 9 * s], [c[0], c[1], c[2] + 9 * s], t);
    return [...lever(c, s, pivot, true), disc(at(q, [Z, 5 * s]), Z, r, 5)];
  }),
];

const leverSteps = (raise: number, gripS: number, end: V3, flare: number, say: Say, down = 0.5): Move['steps'] => {
  const base = { hips: SEAT_HIPS, lean: SEAT_LEAN, curl: ARCH, legs: seatLegs };
  const bend = behind(SEAT_LEAN, flare, down);
  return [
    { ...base, say: say[0], reach: 4, arms: { to: reachAt(SEAT_HIPS, SEAT_LEAN, raise, gripS, 4), bend } },
    { ...base, say: say[1], reach: BACK, arms: { to: end, bend } },
  ];
};

// ─── A bar with one end fixed to the floor ──────────────────────────────────

/** The bar runs from `base` through `hand` and on past it, with plates `gap` beyond the hand. */
const landmine = (base: V3, hand: V3, { gap = 26, r = 15, end = 14 } = {}): Solid[] => {
  const d = unit(sub(hand, base));
  const n = Math.hypot(...sub(hand, base));
  const p = (k: number) => at(hand, [d, k]);
  const q = (k: number) => at(base, [d, n * k]);
  const plates = [disc(p(gap), d, r, 4), disc(p(gap + 5), d, r, 4)];
  return [
    rod(base, q(0.35), 1.3), rod(q(0.35), q(0.7), 1.3), rod(q(0.7), hand, 1.3),
    rod(hand, p(gap > 0 ? gap - 3 : end), gap > 0 ? 1.3 : 1.9), ...(gap > 0 ? [rod(p(gap - 3), p(gap + end), 1.9)] : []),
    ...plates,
    // The holder on the floor.
    pad([base[0] - 9, 1.5, base[2]], [base[0] + 9, 1.5, base[2]], 3, 18), rod(at(base, [d, -4]), at(base, [d, 7]), 2.6),
  ];
};

// ─── Raising the arms out behind ────────────────────────────────────────────

/** Bent over, arms swinging from hanging to straight out sideways. */
const flySteps = (h: XY, lean: number, legs: Limb, say: Say, start: [Limb['upper'], Limb['lower']] = [[2, 3], [8, 0]]): Move['steps'] => {
  const base = { hips: h, lean, curl: ARCH, nod: -6, legs };
  return [
    { ...base, say: say[0], reach: LONG, arms: { upper: start[0], lower: start[1] } },
    { ...base, say: say[1], reach: BACK, arms: { upper: [4, 84], lower: [30, 74] } },
  ];
};

// ─── Shrugs ─────────────────────────────────────────────────────────────────

/** From let right down to as high as they go. */
const LOW = -2;
const LIFT = 7.8;

/** Standing tall, arms straight, the shoulders the only thing that moves. */
const shrugSteps = (out: number, dx: number, say: Say, pose: Partial<Pose> = {}): Move['steps'] => {
  const lean = pose.lean ?? 3;
  const base = { hips: TALL, lean, curl: ARCH, legs: { to: foot(0, 11) }, ...pose };
  const bend: V3 = [-1, 0, 0.5];
  return [
    { ...base, say: say[0], shrug: LOW, arms: { to: hang(TALL, lean, out, dx, 0, LOW), bend } },
    { ...base, say: say[1], shrug: LIFT, arms: { to: hang(TALL, lean, out, dx, 0, LIFT), bend } },
  ];
};

/** A straight arm by its angles, so that it stays straight while the body moves: `dx` is how far forward the hand is. */
const swing = (dx: number, out: number): Limb => {
  const o = Math.asin((out - 17.5) / 58);
  const angles: [number, number] = [(Math.asin(dx / (58 * Math.cos(o))) * 180) / Math.PI, (o * 180) / Math.PI];
  return { upper: angles, lower: angles };
};

// ─── Upright rows ───────────────────────────────────────────────────────────

const uprightSteps = (grip: [number, number], say: Say, dx = 13): Move['steps'] => {
  const base = { hips: TALL, lean: 2, curl: ARCH, legs: { to: foot(0, 11) } };
  const bend: V3 = [-0.2, 0.55, 1];
  return [
    { ...base, say: say[0], arms: { to: hang(TALL, 2, grip[0], dx, 0), bend } },
    { ...base, say: say[1], shrug: 2, arms: { to: on(TALL, 2, 30, 15, grip[1]), bend } },
  ];
};

export const ROWS: Record<string, Move> = {
  // ── Barbell rows ──
  'bb-row': {
    view: SIDE, line: 'back', loop: 'round',
    steps: (() => {
      const o: Bent = { lean: 64, hips: hipsFor(64, 9), grip: 28, touch: [24, 11.5], flare: 0.7 };
      return wholeRow(o, tallWith(o), [
        'Start with the bar on a rack (a stand with hooks) at mid-thigh height. Grip it just wider than your legs, palms facing you, and step back with it.',
        'Bend your knees a little and push your hips back until your chest is well over the bar. Back flat, arms straight, bar at your knees.',
        'Pull the bar to the bottom of your ribs, elbows going up and back. Then lower it until your arms are straight. Only your arms move.',
        'After your last rep, stand up first with your back still flat. Then walk the bar back to the rack.',
      ]);
    })(),
    kit: b => barbell(b.grip, { plate: 14, half: 78 }),
    cue: 'Your back stays at the same angle from start to finish. If you have to stand up to move the bar, it is too heavy.',
    tips: ['Squeeze your shoulder blades together at the top', 'Keep the bar close to your legs on the way up', 'You should feel it between your shoulder blades, not your lower back'],
    breathe: 'Breathe out as you pull the bar in, and in as you lower it.',
  },
  'pendlay-row': {
    view: [30, 8], line: 'back',
    steps: bentSteps({ lean: 88, hips: [-38, 76], grip: 30, touch: [31, 12], flare: 0.9 }, [
      'Bar on the floor over the middle of your feet. Bend your knees, push your hips back and grip it wider than your legs, palms facing you, back level.',
      'Pull it hard to your lower chest without lifting your back. Then put it right down on the floor, let it stop, and flatten your back again.',
    ]),
    kit: b => barbell(b.grip, { plate: 22, half: 82 }),
    cue: 'Your back stays level with the floor, and the bar comes to a dead stop on the floor each time.',
    tips: ['Small plates sit too low. Rest them on blocks or steps', 'Keep your hips at the same height all the way through', 'You should feel it across your upper back'],
    breathe: 'Breathe in while the bar is on the floor, and out as you pull it up.',
  },
  'yates-row': {
    view: SIDE, line: 'back', loop: 'round',
    steps: (() => {
      const o: Bent = { lean: 36, hips: hipsFor(36, 14), grip: 21, touch: [10, 11], flare: 0.15 };
      return wholeRow(o, tallWith(o), [
        'Start with the bar on a rack (a stand with hooks) at mid-thigh height. Grip it at shoulder width, palms facing away from you, and step back with it.',
        'Bend your knees a little and tip forward only slightly, back flat, until the bar hangs a little above your knees.',
        'Slide the bar up your thighs into your lower belly, elbows brushing your sides. Then lower it until your arms are straight.',
        'After your last rep, stand up straight, then walk the bar back to the rack.',
      ]);
    })(),
    kit: b => barbell(b.grip, { plate: 14, half: 78 }),
    cue: 'Stay much more upright than in a normal barbell row, with your hands turned the other way.',
    tips: ['Keep your elbows tight to your sides', 'Do not lean back to finish the pull', 'You should feel it down the sides of your back and in your arms'],
    breathe: 'Breathe out as the bar slides up your thighs, and in as it goes down.',
  },
  'smith-row': {
    view: [45, 9], line: 'back', loop: 'round',
    steps: (() => {
      const o: Bent = { lean: 60, hips: [-23, 90], feet: -12, grip: 28, touch: [21.5, 13], flare: 0.6, dx: -17 };
      return wholeRow(o, tallWith(o, 14), [
        'Set the sliding bar at mid-thigh height. Hold it just wider than your legs, palms facing you, and turn it to free it from its hooks.',
        'Keep your feet just behind the bar. Bend your knees a little, push your hips back and lean well over, back flat, arms straight.',
        'Pull the bar straight up its rails to the top of your belly, elbows back. Then lower it until your arms are straight again.',
        'After your last rep, stand up first. Then turn the bar back on to its hooks.',
      ]);
    })(),
    kit: b => [...barbell(b.grip, { plate: 14, half: 82 }), ...smithRails(6, 150, 55)],
    cue: 'The bar can only go straight up and down, so set your feet so that it meets the top of your belly.',
    tips: ['Set the safety stops just below where the bar hangs', 'Hold the same lean for the whole set', 'You should feel it between your shoulder blades'],
    breathe: 'Breathe out as the bar goes up, and in as it comes down.',
  },
  't-bar-row': {
    view: [27, 9], line: 'back', loop: 'round',
    steps: (() => {
      const o: Bent = { lean: 58, hips: hipsFor(58, 10), stance: 21, high: 5, grip: 24, touch: [26, 14], flare: 0.7 };
      return wholeRow(o, downTo(o, 66, 13, 35), [
        'Stand on the foot plates with the bar between your legs. Bend your knees, back flat, and take hold of the handles.',
        'Push through your feet to lift the bar off its rest. Stay leaning over with your back flat, knees a little bent, arms straight.',
        'Pull the handles up towards your lower chest, elbows going back. Then lower the bar slowly until your arms are straight.',
        'After your last rep, bend your knees and set the bar back on its rest, back still flat.',
      ]);
    })(),
    kit: b => [
      ...landmine([-132, 14, 0], b.grip, { gap: 31, r: 13 }), ...handleBar(b.grip, 31),
      step(6, 5, 34, 16, 21), step(6, 5, 34, 16, -21), post([-132, 2.4, 0], [34, 2.4, 0], 2), post([-132, 12, 0], [-132, 2.4, 0], 2.4),
      // What the bar rests on between sets.
      post([32, 34, 0], [32, 2.4, 0], 2),
    ],
    cue: 'Set your lean first, then hold it. The bar moves, your back does not.',
    tips: ['Push your chest out and keep your back flat', 'Let your arms go fully straight at the bottom', 'You should feel it across the middle of your back'],
    breathe: 'Breathe out as you pull the handles up, and in as you lower them.',
  },
  'landmine-row': {
    view: [27, 9], line: 'back', loop: 'round',
    steps: (() => {
      const o: Bent = { lean: 54, hips: hipsFor(54, 10), stance: 20, grip: 5, touch: [20, 14], flare: 0.15 };
      return wholeRow(o, downTo(o, 72, 14, 12), [
        'Push one end of a bar into a corner or floor holder and put plates on the other. Stand over it, bend your knees and hook a V-shaped handle under it.',
        'Push through your feet to lift it. Stay leaning over with your back flat, knees a little bent, arms straight, palms facing each other.',
        'Pull the handle up to your belly, elbows sliding close past your ribs. Then lower it slowly until your arms are straight.',
        'After your last rep, bend your knees and set the plates down on the floor, back still flat.',
      ]);
    })(),
    kit: b => [
      ...landmine([-130, 5, 0], at(b.grip, [Y, 2]), { gap: 28, r: 13 }),
      ...both(b, (c, s) => [rod(at(c, [X, -6]), at(c, [X, 6]), 1.5), wire([at(c, [X, 6]), [c[0] + 8, c[1] + 2, 1.5 * s], at(c, [X, -6])], 0.9)]),
    ],
    cue: 'Use small plates. Big ones hit your chest before your elbows get past your back.',
    tips: ['Keep your weight over the middle of your feet', 'Keep your hips and back still while your arms pull', 'You should feel it down the sides of your back'],
    breathe: 'Breathe out as the handle comes to your belly, and in as it goes down.',
  },

  // ── One arm at a time ──
  'db-row': {
    view: [18, 12], line: 'back',
    steps: oneArmSteps({
      lean: 80, hips: [0, 87], out: 20, touch: [18, 8, 20], flare: 0.2,
      legs: { r: { to: foot(-8, 24), bend: [1, 0.2, 0.2] }, l: { upper: [22, 0], lower: [-90, 0], toes: [-80, 0] } },
      prop: { to: [50, 47, 15], bend: [-1, 0, 0.6], open: true, fingers: [90, 0] },
    }, [
      'Stand a dumbbell on the floor by a bench. Put one knee and the hand on that side on the bench, back flat and nearly level, then pick it up.',
      'Pull the dumbbell up beside your waist until your elbow is just above your back. Lower it until your arm is straight. Finish the set, then swap sides.',
    ]),
    kit: b => [...shift(bench({ from: 16, to: -72 }), [46, 0, -13]), ...dumbbell(b.armR.c, X)],
    cue: 'Pull towards your hip, not your armpit, and keep both shoulders facing the floor.',
    tips: ['Lead with your elbow, as if tucking it in a back pocket', 'Put the dumbbell down before you get off the bench', 'You should feel it in the side of your back, below the armpit'],
    breathe: 'Breathe out as you pull the dumbbell up, and in as you lower it.',
  },
  'kroc-row': {
    view: [18, 10], line: 'back',
    steps: oneArmSteps({
      lean: 71, hips: [-22, 85], out: 21, touch: [16, 2, 22], flare: 0.25, twist: [7, -7],
      legs: { r: { to: foot(-28, 17) }, l: { to: foot(8, 11) } },
      prop: { to: [27, 48, 17], bend: [-1, 0, 0.5], open: true, fingers: [90, 0] },
    }, [
      'Lean one hand on a bench, feet on the floor, chest higher than your hips. Bend your knees to pick up a heavy dumbbell, back flat, and let it hang.',
      'Drive your elbow up past your ribs. Your shoulder may turn a little to help. Lower to a full stretch, do lots of reps, then swap sides.',
    ]),
    kit: b => [...shift(bench({ from: 18, to: -46 }), [69, 0, -17]), ...dumbbell(b.armR.c, X, 10)],
    cue: 'This is a heavy row for high reps. A little body movement is fine, but your lower back stays flat.',
    tips: ['Learn the normal dumbbell row before this one', 'Stop the set if your lower back starts to round', 'You should feel it down the side of your back and in your grip'],
    breathe: 'Breathe out on every pull and in on the way down. Do not hold your breath.',
  },
  'kb-row': {
    view: [18, 8], line: 'back',
    steps: oneArmSteps({
      ...split([-20, 78], 62, 21, -42), out: 21, touch: [16, 8, 21], flare: 0.2,
    }, [
      'Step one foot forward, that hand on your front thigh. Bend your knees and lean over, back flat, to pick the kettlebell up off the floor. Let it hang.',
      'Pull the kettlebell towards your hip until your elbow is just above your back. Lower until your arm is long. Do all your reps, then swap sides.',
    ]),
    kit: b => kettlebell(b.armR.c, [0, -1, 0], 9, X),
    cue: 'Your chest keeps facing the floor. Only your arm and shoulder blade move.',
    tips: ['Keep most of your weight on your front foot', 'Lift with your elbow, not by twisting your body', 'You should feel it in the side of your back, below the armpit'],
    breathe: 'Breathe out as you pull the kettlebell up, and in as you lower it.',
  },
  'single-arm-landmine-row': {
    view: [27, 9], line: 'back',
    steps: oneArmSteps({
      ...split([-20, 78], 60, 21, -42, 9), out: 27, touch: [17, 8, 27], flare: 0.2,
    }, [
      'Push one end of a bar into a corner or floor holder. Face away, bar by your side, far foot in front, free hand on that thigh. Back flat, hold it just behind the plates.',
      'Pull the bar up beside your waist until your elbow is just above your back. Lower it until your arm is straight. Do all your reps, then swap sides.',
    ]),
    kit: b => landmine([-132, 5, 27], b.armR.c, { gap: 13, r: 9, end: 11 }),
    cue: 'The bar swings in a slight curve. Let it, and keep your shoulders square to the floor.',
    tips: ['Use small plates. Big ones hit your chest or arm', 'Keep your back flat and at the same angle', 'You should feel it in the side of your back, below the armpit'],
    breathe: 'Breathe out as you pull the bar up, and in as you lower it.',
  },
  'meadows-row': {
    view: [68, 10], line: 'back',
    steps: oneArmSteps({
      ...split([-22, 80], 70, 20, -44), out: 24, touch: [20, 0, 31], flare: 0.9,
    }, [
      'Push one end of a bar into a corner or floor holder. Stand side-on to the loaded end, far foot in front, hand on that thigh. Back flat, hold the very tip.',
      'Pull your elbow up and slightly out until your hand is beside your waist. Lower to a deep stretch. Do all your reps, then swap sides.',
    ]),
    kit: b => landmine([b.armR.c[0], 5, 135], b.armR.c, { gap: -14, r: 14, end: 7 }),
    cue: 'Palm faces back and your elbow goes a little out, not tight against your ribs.',
    tips: ['Turn your hips slightly up on the working side', 'Feel your back stretch before each new pull', 'You should feel it in your upper back and behind the armpit'],
    breathe: 'Breathe out as your elbow goes up, and in as you lower to the stretch.',
  },
  'gorilla-row': (() => {
    const h: XY = [-34, 66];
    const lean = 78;
    const base = { hips: h, lean, curl: ARCH, nod: -6, legs: { to: foot(0, 32), toes: [90, 22] as [number, number], bend: [1, 0.3, 0.7] as V3 } };
    const down: Limb = { to: [10, 21, 10], bend: behind(lean, 0.6) };
    const up: Limb = { to: on(h, lean, 26, 11, 14), bend: behind(lean, 0.25) };
    return {
      view: [48, 10], line: 'back', loop: 'round',
      steps: [
        { ...base, say: 'Stand wide with two kettlebells on the floor between your feet. Sit your hips back, back flat, and take hold of both handles.', arms: { r: down, l: down } },
        { ...base, say: 'Pull one kettlebell up to your ribs, elbow just above your back, while you push the other hard into the floor. Keep your chest facing down.', arms: { r: up, l: down } },
        { ...base, say: 'Set it down with control. Your hips and back stay exactly where they are.', arms: { r: down, l: down } },
        { ...base, say: 'Now row the other one the same way. Keep swapping sides, one pull each.', arms: { r: down, l: up } },
      ],
      kit: (b: Body) => both(b, c => kettlebell(c, [0, -1, 0], 8, X)),
      cue: 'Lean on the kettlebell that stays down. It stops your body from twisting.',
      tips: ['Keep your hips low and your back flat', 'Do not let your shoulders tip to one side', 'You should feel it in your back and all round your waist'],
      breathe: 'Breathe out on each pull, and in as you set the kettlebell down.',
    } as Move;
  })(),

  // ── Chest on a bench ──
  'db-chest-supported-row': (() => {
    const h: XY = [-6, 64];
    const lean = 56;
    return {
      view: [22, 10],
      steps: bentSteps({ lean, hips: h, legs: proneLegs(h), grip: 20, touch: [22, 5], gripEnd: 23, flare: 0.35 }, [
        'Tilt a bench about halfway up. With a dumbbell in each hand, lean your chest on to it, feet on the floor behind you, arms hanging, palms facing in.',
        'Pull both dumbbells up beside your ribs and squeeze your shoulder blades together. Then lower them until your arms are straight.',
      ]),
      kit: b => [...proneBench(h, lean), ...dumbbells(b)],
      cue: 'Your chest stays pressed into the bench, so your back does the work and nothing swings.',
      tips: ['Keep your head up off the pad, in line with your back', 'To finish, lower them to the floor before you get up', 'You should feel it between your shoulder blades'],
      breathe: 'Breathe out as you pull the dumbbells up, and in as you lower them.',
    };
  })(),
  'db-seal-row': (() => {
    const h: XY = [-26, 82];
    const legs: Limb = { upper: [-90, 3], lower: [-91, 3], toes: [-40, 0] };
    return {
      view: [22, 10],
      steps: bentSteps({ lean: 92, hips: h, legs, grip: 21, touch: [24, 6], gripEnd: 23, flare: 0.45 }, [
        'Lie flat on your front on a high bench, chin just past the end. Pick the dumbbells up off low boxes, or have them passed to you. Let them hang.',
        'Pull both elbows up past your back until the dumbbells are beside your ribs. Then lower them until your arms are straight.',
      ]),
      kit: b => [
        pad([-92, 69, 0], [20, 69, 0], 6, 23), ...[-74, 4].flatMap(x => [post([x, 66, 0], [x, 3, 0], 2.4), post([x, 2.4, -20], [x, 2.4, 20], 2)]),
        post([-74, 2.4, 0], [4, 2.4, 0], 2), ...dumbbells(b),
      ],
      cue: 'Your chest and legs never lift off the bench. Only your arms move.',
      tips: ['Stand the bench on solid blocks so the weights clear the floor', 'Put the dumbbells down before you climb off', 'You should feel it across the middle of your back'],
      breathe: 'Breathe out as your elbows go up, and in as you lower the weights.',
    };
  })(),
  'helms-row': (() => {
    const h: XY = [-32, 86];
    const lean = 66;
    return {
      view: [22, 10],
      steps: bentSteps({ lean, hips: h, feet: -14, stance: 19, grip: 21, touch: [27, 4], gripEnd: 31, flare: 0.8 }, [
        'Tilt the back of a bench up and stand over it, a dumbbell in each hand. Push your hips back, rest only your chest on the top edge, arms hanging.',
        'Pull the dumbbells up to the sides of your lower chest, elbows halfway out. Lower until your arms are straight, chest still on the pad.',
      ]),
      kit: b => [...standBench(on(h, lean, 42, 11.5)), ...dumbbells(b)],
      cue: 'Only your chest touches the bench. Your legs hold you up and your hips stay back.',
      tips: ['Your hips and legs stay still', 'Pull your shoulder blades together at the top', 'You should feel it across your upper back'],
      breathe: 'Breathe out as you pull the dumbbells up, and in as you lower them.',
    };
  })(),

  // ── Seated cable rows ──
  'seated-cable-row': {
    view: [-24, 10],
    steps: seatedSteps({ raise: 72, grip: [5, 5], touch: [15, 14], flare: 0.1 }, [
      'Sit with your feet on the plate, knees bent, and take the close handle, palms facing each other. Push back with your legs and sit up tall, arms straight.',
      'Pull the handle to your belly button, elbows sliding back past your sides. Stay upright, then let your arms go long again.',
    ]),
    kit: b => [...rowStation(), ...vHandle(b, ...ROW_PULLEY)],
    cue: 'Your body stays still and upright. Do not rock back and forth to move the weight.',
    tips: ['Let your shoulders reach forward between reps', 'To finish, slide forward with a flat back to put the weight down', 'You should feel it in the middle of your back'],
    breathe: 'Breathe out as you pull the handle in, and in as your arms go long.',
  },
  'wide-grip-cable-row': {
    view: [38, 14],
    steps: seatedSteps({ raise: 76, grip: [38, 40], touch: [26, 13], flare: 1.1, down: 0.25 }, [
      'Sit with your feet on the plate and hold a long bar, hands well wider than your shoulders, palms down. Push back with your legs and sit up tall.',
      'Pull the bar to just below your chest with your elbows pointing out to the sides. Then let it go forward until your arms are straight.',
    ]),
    kit: b => [...rowStation(), ...handleBar(b.grip, 50), cable(...ROW_PULLEY, b.grip)],
    cue: 'Wide hands and wide elbows: this one works your upper back and the backs of your shoulders.',
    tips: ['Keep your elbows up, almost level with your hands', 'Keep your shoulders down, away from your ears', 'You should feel it between and behind your shoulders'],
    breathe: 'Breathe out as you pull the bar in, and in as it goes forward.',
  },
  'rope-cable-row': {
    view: [34, 14],
    steps: seatedSteps({ raise: 72, grip: [6, 21], touch: [17, 6], flare: 0.35 }, [
      'Clip a rope to the low pulley. Sit with your feet on the plate and hold one end in each hand, thumbs up. Push back with your legs and sit up tall.',
      'Pull the rope to your waist and spread the ends apart, one each side of your body. Then let your arms go long again.',
    ]),
    kit: b => [...rowStation(), ...ropeFrom(b, ...ROW_PULLEY)],
    cue: 'Pull the ends apart as they reach you, so your elbows can travel further back.',
    tips: ['Sit still. Only your arms and shoulder blades move', 'Hold the end position for a second', 'You should feel it in the middle of your back'],
    breathe: 'Breathe out as you pull the rope in, and in as your arms go long.',
  },
  'high-cable-row': {
    view: [36, 8],
    steps: (() => {
      const h: XY = [0, 49];
      const base = { hips: h, lean: 0, curl: ARCH, legs: { upper: [2, 4], lower: [-90, 0], toes: [-80, 0] } as Limb };
      const bend = behind(0, 0.9, 0.6);
      return [
        { ...base, say: 'Set the pulley above your head with a rope on it. Hold one end in each hand, step back and kneel facing it, body tall, arms straight and reaching up.', reach: 2, nod: -10, arms: { to: reachAt(h, 0, 132, 7, 2), bend } },
        { ...base, say: 'Pull the rope down to the top of your chest, elbows going out and back. Then let your arms go long towards the pulley.', reach: BACK, nod: -4, arms: { to: on(h, 0, 40, 15, 20), bend } },
      ];
    })(),
    kit: b => ropeFrom(b, 92, 178).concat(tower(92, 178, 0, 190)),
    cue: 'Pull with your elbows and shoulder blades. If you have to lean back, the weight is too heavy.',
    tips: ['Stay tall from your knees to your head', 'Bring your shoulders down before you bend your arms', 'You should feel it between your shoulder blades'],
    breathe: 'Breathe out as you pull the rope down, and in as it goes back up.',
  },
  'single-arm-cable-row': (() => {
    const h: XY = [-10, 88];
    const lean = 12;
    const base = { hips: h, lean, curl: ARCH, legs: { r: { to: foot(-32, 12) }, l: { to: foot(12, 10) } } };
    const hip: Limb = { to: [-7, 95, 21], bend: [-0.6, 0.1, 1] };
    const bend = behind(lean, 0.2, 0.5);
    return {
      view: [22, 8],
      steps: [
        { ...base, say: 'Set the pulley at waist height with a single handle. Take it in one hand, step back with the other foot in front, and let your arm reach out straight.', arms: { r: { to: reachAt(h, lean, 62, 15, 0), bend }, l: hip } },
        { ...base, say: 'Pull the handle to the side of your waist until your elbow is just behind your back. Reach out again slowly, then swap sides after your reps.', arms: { r: { to: on(h, lean, 18, 10, 22), bend }, l: hip } },
      ],
      kit: b => [...tower(104, 92, 12, 150), ...stirrup(b.armR.c, [104, 92, 12], Y), wire([pulley(104, 92, 12, b.armR.c), at(b.armR.c, [unit(sub([104, 92, 12], b.armR.c)), 9])])],
      cue: 'Keep your shoulders and hips square to the machine. Do not turn to help the pull.',
      tips: ['Let your shoulder blade slide forward as you reach', 'Rest your free hand on your hip and stand still', 'You should feel it in the side of your back, below the armpit'],
      breathe: 'Breathe out as you pull the handle in, and in as you reach out.',
    };
  })(),
  'band-row': (() => {
    const h: XY = [0, 11];
    const legs: Limb = { to: [77, 8, 9], toes: [172, 6], bend: [0, 1, 0.2] };
    const base = { hips: h, lean: 2, curl: ARCH, legs };
    const bend = behind(0, 0.2, 0.5);
    return {
      view: [24, 12],
      steps: [
        { ...base, say: 'Sit on the floor with your legs out and the band looped round your feet. Hold one end in each hand, sit up tall, arms straight.', reach: 4, arms: { to: reachAt(h, 2, 68, 9, 4), bend } },
        { ...base, say: 'Pull your hands to the sides of your waist, elbows close and going straight back. Then let the band draw your arms out slowly.', reach: BACK, arms: { to: on(h, 2, 18, 8, 19), bend } },
      ],
      kit: b => both(b, (c, s) => [band([c, [86, 14, 9 * s]])]).concat(band([[86, 14, 13], [87, 14, 0], [86, 14, -13]])),
      cue: 'Sit up tall the whole time. Only your arms and shoulder blades move.',
      tips: ['Check the band cannot slip off your feet before you pull', 'Hold for a second with your elbows behind you', 'You should feel it between your shoulder blades'],
      breathe: 'Breathe out as you pull the band back, and in as it draws your arms out.',
    };
  })(),

  // ── Row machines ──
  'machine-row': {
    view: [28, 10],
    steps: leverSteps(80, 21, on(SEAT_HIPS, SEAT_LEAN, 24, 9, 23), 0.35, [
      'Set the seat so the handles are level with your lower chest. Sit with your chest on the pad, feet flat, and reach out to the handles.',
      'Pull the handles back until your hands are beside your ribs, elbows close. Then let your arms go straight without the weights touching down.',
    ]),
    kit: b => [...chestSeat(78, 140), ...both(b, (c, s) => lever(c, s, [60, 12], true)), pad([92, 12, 0], [92, 100, 0], 16, 34, X), rod([92, 100, 0], [92, 136, 0], 1), post([60, 12, -34], [60, 12, 34], 2)],
    cue: 'Keep your chest on the pad. If it lifts off, the weight is too heavy.',
    tips: ['Cannot reach the handles? Move the chest pad towards them', 'Squeeze your shoulder blades together for a second', 'You should feel it in the middle of your back'],
    breathe: 'Breathe out as you pull the handles back, and in as they go forward.',
  },
  'iso-lateral-row': (() => {
    const end = on(SEAT_HIPS, SEAT_LEAN, 25, 9, 25);
    const long = reachAt(SEAT_HIPS, SEAT_LEAN, 80, 23, 0);
    const bend = behind(SEAT_LEAN, 0.4, 0.5);
    const base = { hips: SEAT_HIPS, lean: SEAT_LEAN, curl: ARCH, legs: seatLegs };
    const out: Limb = { to: long, bend };
    const back: Limb = { to: end, bend };
    return {
      view: [28, 10], loop: 'round',
      steps: [
        { ...base, say: 'Set the seat so the handles are level with your lower chest. Sit with your chest on the pad, feet flat, and hold both handles, arms straight.', arms: { r: out, l: out } },
        { ...base, say: 'Pull one handle back beside your ribs while the other arm stays long. Keep both shoulders square to the pad.', arms: { r: back, l: out } },
        { ...base, say: 'Let it go forward slowly until that arm is straight.', arms: { r: out, l: out } },
        { ...base, say: 'Then pull with the other arm. Take turns like this, or pull both together.', arms: { r: out, l: back } },
      ],
      kit: (b: Body) => [...chestSeat(80, 120), ...plateLevers(b, [62, 14], 0.45, 12)],
      cue: 'Each handle moves on its own, so your strong arm cannot help your weak one.',
      tips: ['Do not twist to finish the pull', 'Do the same number of reps on each side', 'You should feel it in the middle of your back, one side at a time'],
      breathe: 'Breathe out each time you pull, and in as the handle goes forward.',
    } as Move;
  })(),
  'low-row-machine': {
    view: [28, 10],
    steps: leverSteps(98, 21, on(SEAT_HIPS, SEAT_LEAN, 7, -1, 27), 0.15, [
      'Set the seat so the handles are at chest height. Sit with your chest on the pad, feet flat, and reach out to them, palms facing each other.',
      'Pull down and back until your hands are beside your hips, elbows brushing your sides. Then let the handles rise slowly to the start.',
    ], 0.9),
    kit: b => [...chestSeat(84, 120), ...plateLevers(b, [74, 18], 0.36, 12)],
    cue: 'Pull low, to your hips, not to your chest. That is what makes it a low row.',
    tips: ['Keep your shoulders down, away from your ears', 'Keep your chest against the pad', 'You should feel it low down the sides of your back'],
    breathe: 'Breathe out as you pull down to your hips, and in as the handles rise.',
  },
  'chest-supported-machine-row': (() => {
    const h: XY = [-22, 78];
    const lean = 44;
    const legs: Limb = { to: [-58, 16, 14], toes: [72, 6], bend: [1, 0.3, 0.2] };
    const base = { hips: h, lean, curl: ARCH, nod: -10, legs };
    const bend = behind(lean, 0.9, 0.2);
    const pivot = on(h, lean, -44, 34);
    return {
      view: [26, 10],
      steps: [
        { ...base, say: 'Stand on the foot plate and lie forward, chest on the long pad. Take the wide handles, palms down, and lift them off their rest, arms straight.', reach: LONG, arms: { to: reachAt(h, lean, 90 - lean + 3, 31), bend } },
        { ...base, say: 'Pull the handles up until your elbows pass your back, elbows out to the sides. Lower until your arms are straight again.', reach: BACK, arms: { to: on(h, lean, 32, 9, 33), bend } },
      ],
      kit: b => [
        pad(on(h, lean, 0, 12.5), on(h, lean, 43, 13), 6, 24, behind(lean, 0, 0)),
        post(on(h, lean, 24, 17), [on(h, lean, 24, 17)[0] + 8, 3, 0], 2.6),
        post([-62, 2.4, 0], [on(h, lean, 24, 17)[0] + 12, 2.4, 0], 2.2),
        pad([-66, 3, 0], [-38, 14, 0], 4, 44, Y), post([pivot[0], pivot[1], -42], [pivot[0], pivot[1], 42], 2),
        ...both(b, (c, s) => {
          const e: V3 = [c[0], c[1], c[2] + 9 * s];
          const d = unit(sub(e, [pivot[0], pivot[1], e[2]]));
          return [...lever(c, s, [pivot[0], pivot[1]]), disc(at([pivot[0], pivot[1], e[2]], [d, 40], [Z, 5 * s]), Z, 12, 5)];
        }),
      ],
      cue: 'The pad holds your weight, so your lower back can rest. Keep your chest on it for every rep.',
      tips: ['Set the pad so its top edge is at your upper chest', 'Put the handles back on their rest before you stand up', 'You should feel it across your upper back'],
      breathe: 'Breathe out as you pull the handles up, and in as you lower them.',
    };
  })(),
  'chest-supported-t-bar-row': (() => {
    const h: XY = [-24, 74];
    const lean = 54;
    const legs: Limb = { to: [-79, 16, 15], toes: [66, 6], bend: [1, 0.2, 0.2] };
    return {
      view: [24, 10],
      steps: bentSteps({ lean, hips: h, legs, grip: 17, dx: 10, touch: [26, 17], flare: 0.45 }, [
        'Lie chest down on the sloping pad, feet on the foot plates. Hold the handles, palms facing in, and lift the bar off its rest, arms straight.',
        'Pull the bar up towards the pad, elbows going back past your ribs. Then lower it until your arms are straight. Chest stays down.',
      ]),
      kit: b => [
        pad(on(h, lean, 2, 11.5), on(h, lean, 41, 12.5), 5, 18, behind(lean, 0, 0)),
        ...[1, -1].map(s => post([on(h, lean, 14, 15)[0], on(h, lean, 14, 15)[1], 8 * s], [on(h, lean, 14, 15)[0] + 2, 3, 15 * s], 2)),
        post([-90, 2.4, 0], [30, 2.4, 0], 2.2), post([-14, 2.4, -17], [-14, 2.4, 17], 2),
        ...[1, -1].map(s => pad([-87, 3, 15 * s], [-61, 12, 15 * s], 4, 15, Y)),
        ...landmine([-92, 9, 0], b.grip, { gap: 31, r: 13 }).slice(0, -2),
        ...handleBar(b.grip, 17), ...both(b, c => [rod(at(c, [X, -7]), at(c, [X, 7]), 1.5)]),
      ],
      cue: 'Only the bar moves. Your chest and belly stay heavy on the pad.',
      tips: ['Look down and forward, neck long', 'Put the bar back on its rest before you get up', 'You should feel it in the middle of your back'],
      breathe: 'Breathe out as you pull the bar up, and in as you lower it.',
    };
  })(),

  // ── Face pulls and pull aparts ──
  'cable-face-pull': (() => {
    const h: XY = [0, 92];
    const base = { hips: h, lean: -2, curl: ARCH, legs: { r: { to: foot(-14, 12) }, l: { to: foot(12, 11) } } };
    return {
      view: [56, 10],
      steps: [
        { ...base, say: 'Set the pulley at face height with a rope on it. Hold one end in each hand, thumbs towards you, and step back until your arms are straight.', reach: 3, arms: { to: reachAt(h, -2, 95, 7, 3), bend: [-0.2, 0.2, 1] } },
        { ...base, say: 'Pull the rope to your face, elbows high and wide, and spread the ends until a hand is beside each ear. Then reach forward slowly.', reach: BACK, arms: { to: on(h, -2, 68, 8, 27), bend: [-0.75, -0.15, 1] } },
      ],
      kit: b => [...tower(112, 160, 0, 182), ...ropeFrom(b, 112, 160)],
      cue: 'At the end your knuckles point back and your elbows are level with your shoulders.',
      tips: ['Lead with your elbows and keep them high', 'Do not lean back. If you have to, use less weight', 'You should feel it in the backs of your shoulders'],
      breathe: 'Breathe out as you pull the rope to your face, and in as you reach forward.',
    };
  })(),
  'band-face-pull': (() => {
    const h: XY = [0, 90];
    const base = { hips: h, lean: 0, curl: ARCH, legs: { to: foot(0, 15) } };
    return {
      view: [56, 10],
      steps: [
        { ...base, say: 'Loop a band round a solid post at face height. Hold one end in each hand and step back until it is just tight, feet apart, knees a little bent.', reach: 3, arms: { to: reachAt(h, 0, 95, 11, 3), bend: [-0.2, 0.2, 1] } },
        { ...base, say: 'Pull the band towards your face and apart, elbows high, until your hands are beside your ears. Let it draw your arms out slowly.', reach: BACK, arms: { to: on(h, 0, 67, 8, 28), bend: [-0.75, -0.15, 1] } },
      ],
      kit: b => [
        post([108, 0, 0], [108, 182, 0], 4), post([92, 2.4, 0], [124, 2.4, 0], 2.2),
        band([b.armR.c, [105, 158, 3], [112, 158, 0], [105, 158, -3], b.armL.c]),
      ],
      cue: 'Pull the band apart as well as back, so your hands finish wider than your face.',
      tips: ['Check the band for splits, and that the post cannot move', 'Stand tall and still. Do not arch your lower back', 'You should feel it in the backs of your shoulders'],
      breathe: 'Breathe out as you pull the band to your face, and in as it goes back.',
    };
  })(),
  'band-pull-apart': (() => {
    const base = { hips: TALL, lean: 0, curl: ARCH, legs: { to: foot(0, 11) } };
    return {
      view: [52, 14],
      steps: [
        { ...base, say: 'Stand tall and hold a band straight out in front of you at chest height, hands shoulder width apart, palms down.', reach: 3, arms: { upper: [86, -1], lower: [88, -1] } },
        { ...base, say: 'Keep your arms straight and open them wide until the band touches your chest. Then bring your hands together again slowly.', reach: BACK, arms: { upper: [84, 82], lower: [86, 80] } },
      ],
      kit: b => [band([b.armL.c, [Math.max(b.grip[0], 12), b.grip[1], 0], b.armR.c])],
      cue: 'Your arms stay straight and at chest height. Bending your elbows takes the work off your shoulders.',
      tips: ['Squeeze your shoulder blades together at the end', 'Keep your shoulders down, away from your ears', 'You should feel it in the backs of your shoulders'],
      breathe: 'Breathe out as you open your arms, and in as you bring them together.',
    };
  })(),

  // ── Rear delt flyes ──
  'db-rear-delt-fly': (() => {
    const h = hipsFor(76, 8, 80);
    return {
      view: [42, 14], line: 'back',
      steps: flySteps(h, 76, { to: foot(0, 12) }, [
        'Hold two light dumbbells, palms facing each other. Bend your knees a little, push your hips back and lean over until your back is almost level.',
        'Lift both arms out to the sides, elbows a little bent, until they are level with your shoulders. Lower them slowly.',
      ]),
      kit: b => dumbbells(b, X, 5.5),
      cue: 'Go light. Your arms make wide wings, and your back stays exactly where it is.',
      tips: ['Lead with your elbows, not your hands', 'Do not swing or bob up and down', 'You should feel it in the backs of your shoulders'],
      breathe: 'Breathe out as you lift your arms, and in as you lower them.',
    };
  })(),
  'incline-rear-delt-fly': (() => {
    const h: XY = [-6, 64];
    return {
      view: [42, 12],
      steps: flySteps(h, 58, proneLegs(h), [
        'Tilt a bench about a third of the way up. With a light dumbbell in each hand, lean your chest on to it and let your arms hang, palms facing each other.',
        'Lift your arms out to the sides in a wide curve until they are level with your shoulders. Lower slowly, chest still on the bench.',
      ]),
      kit: b => [...proneBench(h, 58), ...dumbbells(b, X, 5.5)],
      cue: 'The bench stops you swinging, so use less weight than you think you need.',
      tips: ['Keep the same small bend in your elbows', 'Keep your chest down and your neck long', 'You should feel it in the backs of your shoulders'],
      breathe: 'Breathe out as your arms open, and in as you lower them.',
    };
  })(),
  'band-rear-delt-fly': (() => {
    const h = hipsFor(66, 8, 80);
    const steps = flySteps(h, 66, { to: foot(0, 15) }, [
      'Stand on the middle of a band. Cross the ends over and take one in each hand. Push your hips back and lean over, back flat, knees a little bent.',
      'Open your arms out to the sides, elbows a little bent, until your hands are level with your shoulders. Lower against the band.',
    ], [[4, 0], [10, -6]]);
    return {
      view: [42, 12], line: 'back', steps,
      kit: b => [band([b.armR.c, [8, 3, -15]]), band([b.armL.c, [8, 3, 15]]), band([[8, 1.5, 15], [8, 1.5, -15]])],
      cue: 'Crossing the band is what makes it pull inwards, so your arms have to work to open.',
      tips: ['Both feet flat on the band, so it cannot slip out', 'Control the way down. Do not let the band snap', 'You should feel it in the backs of your shoulders'],
      breathe: 'Breathe out as you open your arms, and in as you lower them.',
    };
  })(),
  'cable-rear-delt-fly': (() => {
    const base = { hips: TALL, lean: 2, curl: ARCH, legs: { to: foot(0, 11) } };
    const side = (b: Body, k: 1 | -1): Solid[] => {
      const c = k > 0 ? b.armR.c : b.armL.c;
      const p: V3 = [38, 146, -92 * k];
      return [...shift(tower(38, 146, 0, 170), [0, 0, -92 * k]), wire([at(p, [unit(sub(c, p)), 4.5]), c]), rod(at(c, [Y, 5]), at(c, [Y, -5]), 1.4)];
    };
    return {
      view: [64, 12],
      steps: [
        { ...base, say: 'Set two pulleys at shoulder height. Stand midway, a small step behind them. Take the left cable in your right hand and the right one in your left, arms crossed.', reach: 2, arms: { upper: [88, -12], lower: [88, -16] } },
        { ...base, say: 'Open your arms out and back, almost straight, until they point to the sides. Then let them cross in front of you again slowly.', reach: BACK, arms: { upper: [84, 80], lower: [87, 70] } },
      ],
      kit: b => [...side(b, 1), ...side(b, -1)],
      cue: 'Keep your hands at shoulder height the whole way. Only your shoulders move.',
      tips: ['Keep a small bend in your elbows that never changes', 'Stand still. Do not lean back to help', 'You should feel it in the backs of your shoulders'],
      breathe: 'Breathe out as you open your arms, and in as they cross again.',
    };
  })(),
  'reverse-pec-deck': (() => {
    const base = { hips: SEAT_HIPS, lean: SEAT_LEAN, curl: ARCH, legs: seatLegs };
    return {
      view: [44, 14],
      steps: [
        { ...base, say: 'Sit facing the machine with your chest on the pad. Set the seat so the handles are at shoulder height, and hold them in front of you.', reach: 2, arms: { upper: [86, -2], lower: [88, -4] } },
        { ...base, say: 'Open your arms out to the sides in a wide half circle until they are level with your shoulders. Then bring them back slowly.', reach: BACK, arms: { upper: [84, 80], lower: [87, 72] } },
      ],
      kit: b => {
        const top = 150;
        return [
          ...chestSeat(74, top), post([74, top, 0], [-2, top, 0], 3), post([-2, top, -18], [-2, top, 18], 2.6),
          ...both(b, (c, s) => {
            const z = 17 * s;
            const d = unit([c[0] + 2, 0, c[2] - z]);
            const e: V3 = at([-2, top, z], [d, 57]);
            return [post([-2, top, z], e, 2), post(e, [e[0], c[1] - 7, e[2]], 1.7), rod([e[0], c[1] - 7, e[2]], [e[0], c[1] + 7, e[2]], 1.7)];
          }),
        ];
      },
      cue: 'Keep your chest on the pad and your arms nearly straight. The movement is all at the shoulder.',
      tips: ['Set the machine so its arms start straight in front of the pad', 'Stop when your arms are in line with your shoulders', 'You should feel it in the backs of your shoulders'],
      breathe: 'Breathe out as you open your arms, and in as you bring them back.',
    };
  })(),
  'db-rear-delt-row': (() => {
    const h = hipsFor(72, 8, 80);
    const base = { hips: h, lean: 72, curl: ARCH, nod: -6, legs: { to: foot(0, 12) } };
    return {
      view: [42, 14], line: 'back',
      steps: [
        { ...base, say: 'Hold a dumbbell in each hand, palms facing back. Bend your knees a little and lean over until your back is almost level, arms hanging straight.', reach: LONG, arms: { upper: [0, 4], lower: [2, 4] } },
        { ...base, say: 'Pull your elbows straight out to the sides, away from your ribs, until they are level with your shoulders. Lower slowly.', reach: BACK, arms: { upper: [0, 80], lower: [4, 6] } },
      ],
      kit: b => dumbbells(b, Z),
      cue: 'Elbows go out wide, not back. If they brush your ribs, it has turned into a normal row.',
      tips: ['Keep your hands under your elbows', 'Pull towards your upper chest, not your waist', 'You should feel it in the backs of your shoulders'],
      breathe: 'Breathe out as your elbows go up, and in as you lower them.',
    };
  })(),
  'trap-3-raise': (() => {
    const h: XY = [-34, 86];
    const lean = 72;
    const base = { hips: h, lean, curl: ARCH, nod: 0, legs: { to: foot(-14, 13) } };
    const prop: Limb = { to: [36, 86, 6], bend: [-0.3, -1, 0.6] };
    return {
      view: [-24, 12], line: 'back',
      steps: [
        { ...base, say: 'Lean over and rest one hand on the top of a tilted bench, back flat. Let a very light dumbbell hang from the other hand, thumb forward.', arms: { r: { upper: [4, 4], lower: [4, 4] }, l: prop } },
        { ...base, say: 'Lift your straight arm forward and out, halfway between ahead and sideways, thumb up, level with your ear. Lower slowly. Do all your reps, then swap sides.', arms: { r: { upper: [108, 42], lower: [108, 42] }, l: prop } },
      ],
      kit: b => {
        const arm = unit(sub(b.armR.c, b.armR.b));
        return [...standBench([38, 79, 0]), ...dumbbell(b.armR.c, square([0.5, 1, 0], arm, X), 4.5)];
      },
      cue: 'Start by sliding your shoulder blade down your back, then let the arm follow. Use very little weight.',
      tips: ['Keep your elbow straight', 'Do not twist your body to get the arm higher', 'You should feel it low between your shoulder blades'],
      breathe: 'Breathe out as your arm lifts, and in as you lower it.',
    };
  })(),

  // ── Shrugs ──
  'bb-shrug': {
    view: [-52, 12],
    arrows: ['shoulders'],
    steps: shrugSteps(25, 12, [
      'Take the bar off a rack (a stand with hooks) at mid-thigh height, hands just outside your legs, palms facing you. Stand tall, arms straight.',
      'Lift your shoulders straight up towards your ears and hold for a second. Then lower them slowly as far as they will go.',
    ]),
    kit: b => [...barbell(b.grip, { plate: 17 })],
    cue: 'Only your shoulders move, straight up and straight down. Do not roll them.',
    tips: ['Keep your arms straight. They are just hooks', 'At the end, walk it back to the rack. Do not put it on the floor', 'You should feel it between your neck and shoulders'],
    breathe: 'Breathe out as you lift your shoulders, and in as you lower them.',
  },
  'db-shrug': {
    view: [-52, 12],
    arrows: ['shoulders'],
    steps: shrugSteps(26, 0, [
      'Take the dumbbells from a rack, or bend your knees and pick them up with a flat back. Stand tall, arms long at your sides, palms facing in.',
      'Lift both shoulders straight up as if to touch your ears. Hold for a second, then let the dumbbells sink slowly.',
    ]),
    kit: b => [...dumbbells(b, X, 8)],
    cue: 'The dumbbells rise only a few centimetres. If your elbows bend, your arms are doing the work.',
    tips: ['Let your shoulders sink fully before the next rep', 'Stand still. No bounce from your knees', 'You should feel it between your neck and shoulders'],
    breathe: 'Breathe out as your shoulders go up, and in as they sink.',
  },
  'trap-bar-shrug': {
    view: [-52, 14],
    arrows: ['shoulders'],
    steps: shrugSteps(32, 0, [
      'Stand in the middle of the bar. Bend your knees, hold the side handles with your back flat, and stand up with it. Arms straight, shoulders low.',
      'Lift your shoulders straight up towards your ears and pause. Lower them slowly until your arms pull them right down.',
    ]),
    kit: b => [...trapBar(b.grip, 16)],
    cue: 'With the handles at your sides the weight sits right under you, so stay upright and go straight up.',
    tips: ['Set it down the way you lifted it: knees bent, back flat', 'Hold the handles in the middle so the bar stays level', 'You should feel it between your neck and shoulders'],
    breathe: 'Breathe out as you lift your shoulders, and in as you lower them.',
  },
  'smith-shrug': {
    view: [62, 10],
    arrows: ['shoulders'],
    steps: shrugSteps(25, 12, [
      'Set the sliding bar at mid-thigh height. Hold it just outside your legs, palms facing you, turn it off its hooks and stand tall, arms straight.',
      'Lift your shoulders straight up towards your ears and hold for a second. The rails keep the bar steady. Lower slowly.',
    ]),
    kit: b => [...barbell(b.grip, { plate: 14, half: 82 }), ...smithRails(b.grip[0] + 4, 172, 55)],
    cue: 'Stand close, so the bar slides up and down against your thighs with your arms hanging straight.',
    tips: ['Keep your elbows straight all the way through', 'Turn the bar back on to its hooks when you finish', 'You should feel it between your neck and shoulders'],
    breathe: 'Breathe out as the bar goes up, and in as it comes down.',
  },
  'cable-shrug': {
    view: [40, 10],
    arrows: ['shoulders'],
    steps: shrugSteps(21, 14, [
      'Clip a straight bar to the lowest pulley. Bend your knees to pick it up, palms facing you, then stand tall close to the machine, arms straight.',
      'Lift your shoulders straight up towards your ears and pause. Then let the cable pull them down slowly. Arms stay straight.',
    ]),
    kit: b => [...lowPulley(34), ...handleBar(b.grip, 30), cable(34, 16, b.grip)],
    cue: 'The cable pulls you forward a little. Stay tall and lift straight up, not back.',
    tips: ['Stand close enough for the cable to pull nearly straight down', 'Pause for a second at the top of every rep', 'You should feel it between your neck and shoulders'],
    breathe: 'Breathe out as you lift your shoulders, and in as the cable pulls them down.',
  },
  'behind-back-shrug': {
    view: [-52, 12],
    arrows: ['shoulders'],
    steps: shrugSteps(25, -13, [
      'Set the bar on a rack (a stand with hooks) at mid-thigh height, behind you. Hold it outside your hips, palms facing back. Stand up and take a small step forward.',
      'Lift your shoulders up and slightly back, sliding the bar up behind you. Hold for a second, then lower it slowly.',
    ], { lean: 1 }),
    kit: b => [...barbell(b.grip, { plate: 17 })],
    cue: 'Keep your chest open. The bar behind you stops your shoulders rolling forward.',
    tips: ['To finish, step back slowly until the bar is over the hooks', 'Keep the bar close to your body', 'You should feel it between your neck and shoulders'],
    breathe: 'Breathe out as you lift your shoulders, and in as you lower them.',
  },
  'overhead-shrug': (() => {
    const base = { hips: TALL, lean: 2, curl: ARCH, legs: { to: foot(0, 12) } };
    const over = (up: number): Limb => ({ to: reachAt(TALL, 2, 181, 40, 0, up), bend: [0.2, 0, 1] });
    return {
      view: [58, 10],
      arrows: ['shoulders'],
      steps: [
        { ...base, say: 'Take a light bar off a rack (a stand with hooks) at shoulder height, hands wide. Press it overhead until your elbows are straight, shoulders low.', shrug: LOW, arms: over(LOW) },
        { ...base, say: 'Push the bar higher by lifting your shoulders towards your ears. Your elbows stay straight. Hold, then sink back slowly.', shrug: LIFT, arms: over(LIFT) },
      ],
      kit: b => [...barbell(b.grip, { plate: 12 })],
      cue: 'Your arms are already straight, so the last few centimetres come only from your shoulders.',
      tips: ['Bar over the middle of your feet, no arch in your lower back', 'To finish, lower it to your shoulders, then back to the rack', 'You should feel it at the top of your back, by your neck'],
      breathe: 'Breathe out as you push the bar higher, and in as you sink back.',
    };
  })(),
  'incline-db-shrug': (() => {
    const h: XY = [-8, 66];
    const lean = 50;
    const base = { hips: h, lean, curl: ARCH, nod: -6, legs: proneLegs(h) };
    const bend: V3 = [-1, 0, 0.4];
    return {
      view: [30, 12],
      arrows: ['shoulders'],
      steps: [
        { ...base, say: 'Tilt a bench about halfway up. With a dumbbell in each hand, lean your chest on to it and let your arms hang straight down, shoulders loose.', reach: 4, shrug: -1, arms: { to: hang(h, lean, 21, 0, 4, -1), bend } },
        { ...base, say: 'Keep your arms straight and draw your shoulders up and back, squeezing the shoulder blades together. Hold, then let them drop slowly.', reach: -4, shrug: 6, arms: { to: hang(h, lean, 21, 0, -4, 6), bend } },
      ],
      kit: b => [...proneBench(h, lean), ...dumbbells(b, X, 8)],
      cue: 'It is a shrug, not a row. If your elbows bend, use less weight.',
      tips: ['Keep your chest on the pad all the time', 'To finish, lower them to the floor before you get up', 'You should feel it across the top of your back'],
      breathe: 'Breathe out as you squeeze your shoulders up and back, and in as they drop.',
    };
  })(),
  'machine-shrug': {
    view: [-40, 12],
    arrows: ['shoulders'],
    steps: shrugSteps(28, 2, [
      'Stand between the two handles. Bend your knees to take hold, palms facing in, and stand up with a flat back. Arms straight, shoulders low.',
      'Lift your shoulders straight up towards your ears and hold for a second. Lower slowly until they are right down again.',
    ]),
    kit: b => [
      post([-62, 40, -38], [-62, 40, 38], 2.4), post([-62, 40, 30], [-62, 3, 30], 2.4), post([-62, 40, -30], [-62, 3, -30], 2.4),
      post([-72, 2.4, 30], [34, 2.4, 30], 2), post([-72, 2.4, -30], [34, 2.4, -30], 2), post([-72, 2.4, -30], [-72, 2.4, 30], 2),
      ...both(b, (c, s) => {
        const e: V3 = [c[0], c[1], c[2] + 8 * s];
        const d = unit(sub(e, [-62, 40, e[2]]));
        return [
          post([-62, 40, e[2]], at(e, [d, 10]), 2), rod(at(c, [X, -8]), at(c, [X, 8]), 1.6), rod(at(c, [X, 8]), at(e, [X, 8]), 1.3), rod(at(c, [X, -8]), at(e, [X, -8]), 1.3),
          disc(at(e, [d, 26 - 58], [Z, 5 * s]), Z, 14, 5),
        ];
      }),
    ],
    cue: 'The machine guides the weight, so think only about lifting your shoulders as high as they go.',
    tips: ['Bend your knees to put the handles back down, back flat', 'Keep your knees still while you lift your shoulders', 'You should feel it between your neck and shoulders'],
    breathe: 'Breathe out as your shoulders go up, and in as they come down.',
  },
  'power-shrug': (() => {
    const low: XY = [-13, 88];
    const top: XY = [2, 97];
    return {
      view: [32, 10], loop: 'round',
      steps: [
        { say: 'Take the bar off a rack (a stand with hooks) at mid-thigh height, hands just outside your legs, palms facing you. Step back, stand tall.', hips: TALL, lean: 3, curl: ARCH, arms: swing(12, 25), legs: { to: foot(0, 11) } },
        { say: 'Bend your knees and push your hips back a little, back flat, so the bar slides down to the middle of your thighs.', hips: low, lean: 32, curl: ARCH, nod: -8, arms: swing(-1, 25), legs: { to: foot(0, 11) } },
        { say: 'Snap your hips forward to stand tall and shrug hard as you get there. Your heels may lift. Then let the bar back down to your thighs.', hips: top, lean: -3, curl: ARCH, shrug: 8, arms: swing(18, 25), legs: heelUp(0, 11, 24) },
      ],
      kit: b => [...barbell(b.grip, { plate: 18 })],
      cue: 'Your legs and hips start the bar moving. The shrug only finishes it. Learn the normal barbell shrug first.',
      tips: ['Start light. At the end, walk the bar back to the rack', 'Arms straight and bar close to your thighs all the way', 'You should feel it between your neck and shoulders, and in your hips'],
      breathe: 'Take a breath in before you dip, and let it out as you lower the bar.',
    };
  })(),

  // ── High pull and upright rows ──
  'bb-high-pull': (() => {
    const low: XY = [-22, 84];
    const top: XY = [3, 98];
    const end: XY = [1, 96];
    return {
      view: [34, 10], loop: 'round',
      steps: [
        { say: 'Take the bar off a rack (a stand with hooks) at mid-thigh height, hands a little wider than your legs, palms facing you. Stand tall.', hips: TALL, lean: 3, curl: ARCH, arms: swing(12, 27), legs: { to: foot(0, 12) } },
        { say: 'Push your hips back and lean over until the bar is just above your knees. Back flat, arms straight.', hips: low, lean: 50, curl: ARCH, nod: -10, arms: swing(-4, 27), legs: { to: foot(0, 12) } },
        { say: 'Drive your feet into the floor and snap your hips forward until you are standing tall on your toes. Arms still straight.', hips: top, lean: -4, curl: ARCH, shrug: 5, arms: swing(19, 27), legs: heelUp(0, 12, 28) },
        { say: 'Let the bar keep rising to your upper chest, elbows high and out to the sides. Then lower it to your thighs, close to your body.', hips: end, lean: -3, curl: ARCH, shrug: 4, arms: { to: on(end, -3, 37, 15, 27), bend: [-0.2, 0.7, 1] }, legs: heelUp(0, 12, 18) },
      ],
      kit: b => [...barbell(b.grip, { plate: 18 })],
      cue: 'Your legs throw the bar up. Your arms only guide it, and they bend last.',
      tips: ['Start light. After your last one, walk the bar back to the rack', 'Keep the bar close to your body all the way up', 'You should feel your hips snap, then the tops of your shoulders'],
      breathe: 'Take a breath in before you lean over, and let it out as the bar comes down.',
    };
  })(),
  'bb-upright-row': {
    view: [40, 10],
    steps: uprightSteps([21, 22], [
      'Take a light bar from a rack (a stand with hooks), or bend your knees and pick it up, back flat. Stand tall, hands shoulder width apart, palms facing you.',
      'Pull the bar straight up your body, elbows leading, until your elbows are level with your shoulders. Then lower it slowly.',
    ]),
    kit: b => barbell(b.grip, { plate: 14 }),
    cue: 'Stop at chest height. Pulling the bar up to your chin can pinch your shoulders.',
    tips: ['Your elbows are always higher than your hands', 'Stand still. No swing from your hips', 'You should feel it on the outside of your shoulders'],
    breathe: 'Breathe out as you pull the bar up, and in as you lower it.',
  },
  'db-upright-row': {
    view: [40, 10],
    steps: uprightSteps([17, 25], [
      'Stand tall with a light dumbbell in front of each thigh, palms facing you, arms straight.',
      'Pull both dumbbells up close to your body, elbows going up and out, until your elbows reach shoulder height. Lower slowly.',
    ], 15),
    kit: b => dumbbells(b, Z),
    cue: 'Let the dumbbells drift apart as they rise. That is easier on your shoulders than a bar.',
    tips: ['Lead with your elbows, and let your hands hang below', 'Stop when your elbows are level with your shoulders', 'You should feel it on the outside of your shoulders'],
    breathe: 'Breathe out as you pull the dumbbells up, and in as you lower them.',
  },
  'cable-upright-row': {
    view: [40, 10],
    steps: uprightSteps([18, 21], [
      'Clip a straight bar to the lowest pulley and stand close, facing it. Hold the bar at your thighs, hands shoulder width apart, palms facing you.',
      'Pull the bar up close to your body, elbows leading, to the middle of your chest. Let the cable pull it down slowly.',
    ]),
    kit: b => [...lowPulley(56), ...handleBar(b.grip, 28), cable(56, 16, b.grip)],
    cue: 'The cable pulls all the way, so do not let it drag you forward. Stay tall.',
    tips: ['Elbows go up and out, higher than your hands', 'Do not lift your elbows above your shoulders', 'You should feel it on the outside of your shoulders'],
    breathe: 'Breathe out as you pull the bar up, and in as the cable draws it down.',
  },
};
