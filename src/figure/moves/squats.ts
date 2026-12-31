// Squats of every kind, thrusters, leg machines and calf raises.
//
// A squat here is built from its depth, its lean and where the weight sits on
// the body. The hips then go wherever keeps that weight over the middle of the
// foot, and the knees go out over the toes, so the bar path comes out straight.

import { Body, Limb, Pair, Pose, solve, towards } from '../body';
import {
  ball, band, barbell, block, disc, dumbbell, kettlebell, pad, post, rod, smithRails, Solid, step, wall, wire,
} from '../kit';
import { heelUp, Move, Step } from '../move';
import { add, at, dot, lerp, mix3, rad, spin, sub, unit, V3 } from '../vec';

/** The words that go with a whole move, not with one step. */
type Words = 'cue' | 'tips' | 'breathe';

const X: V3 = [1, 0, 0];
const Y: V3 = [0, 1, 0];
const Z: V3 = [0, 0, 1];
/** The same on both sides of the body. */
const both = (make: (k: 1 | -1) => Solid[]): Solid[] => [...make(1), ...make(-1)];
const HIP = 9.5;
/** Hip to ankle with the knees straight but not locked. */
const SOFT = 84.5;
/** The middle of a foot whose ankle is at 0. */
const MIDFOOT = 6;

// ─── Things carried on the trunk ────────────────────────────────────────────

type Trunk = Pick<Pose, 'hips' | 'lean' | 'curl' | 'reach' | 'shrug'>;
/** A place on the upper body, from the base of the neck: so far up the spine, so far in front of it. */
type Spot = [up: number, front: number];

const HIGH_BAR: Spot = [-2.5, -9];
const MID_BAR: Spot = [-4.5, -9.5];
const LOW_BAR: Spot = [-9, -10.5];
const FRONT_BAR: Spot = [2.5, 8.5];

const upOf = (lean: number): V3 => [Math.sin(rad(lean)), Math.cos(rad(lean)), 0];
const frontOf = (lean: number): V3 => [Math.cos(rad(lean)), -Math.sin(rad(lean)), 0];
const alone = (p: Trunk): Body => solve({ ...p, arms: {}, legs: {} });
/** Where a spot on the upper body is in the room. */
const onTrunk = (p: Trunk, [up, front]: Spot, out = 0): V3 => {
  const b = alone(p);
  return add(at(b.neck, [b.top[0], up], [b.top[1], front]), [0, 0, out]);
};
/** A direction given along the upper body. */
const along = (p: Trunk, up: number, front: number, out = 0): V3 => {
  const b = alone(p);
  return add(at([0, 0, 0], [b.top[0], up], [b.top[1], front]), [0, 0, out]);
};

// ─── Legs ───────────────────────────────────────────────────────────────────

interface Stance {
  /** Ankles from the middle, and how far the toes turn out. */
  out: number;
  toe: number;
  x?: number;
  /** Height of what the feet are on. */
  high?: number;
  /** Heels raised by this many degrees, the ball of the foot staying put. */
  heel?: number;
}

/** Which way the knee bends to stay over the toes, on a platform sloping up `tilt` degrees towards them. */
function overToes(hip: V3, ankle: V3, toe: number, tilt = 0): V3 {
  const d = towards([90 + tilt, toe], 1);
  const n: V3 = [-Math.sin(rad(tilt)), Math.cos(rad(tilt)), 0];
  const v = sub(hip, ankle);
  const [A, B] = [dot(d, v), dot(n, v)];
  const c = (42 * 42 + dot(v, v) - 43 * 43) / 2 / (42 * Math.hypot(A, B));
  if (c >= 0.995) return d;
  const w = Math.atan2(B, A);
  const k = Math.acos(Math.max(-1, c));
  const s = [w - k, w + k].map(a => [42 * Math.cos(a), 42 * Math.sin(a)]).sort((p, q) => q[0] - p[0])[0];
  return sub(at(ankle, [d, s[0]], [n, s[1]]), mix3(hip, ankle, 0.5));
}

/** A leg from the hips to an ankle whose foot is on something sloping `tilt`. */
const legOn = (hips: Pose['hips'], ankle: V3, toe: number, tilt = 0): Limb => ({
  to: ankle, toes: [90 + tilt, toe], bend: overToes([hips[0], hips[1], HIP], ankle, toe, tilt),
});

const ankleOf = ({ out, x = 0, high = 0, heel = 0 }: Stance): V3 => heelUp(x, out, heel, high).to;
/** A leg to a foot on the floor or a step. */
const legTo = (hips: Pose['hips'], s: Stance): Limb => legOn(hips, ankleOf(s), s.toe, -(s.heel ?? 0));

// ─── Free squats ────────────────────────────────────────────────────────────

type Held = Trunk & Pick<Pose, 'nod' | 'legs'>;

/** Hips, trunk and legs with the load over the middle of the foot. 'top' stands up. */
function squat(y: number | 'top', lean: number, load: Spot, s: Stance, over = MIDFOOT, more: Partial<Trunk> = {}): Held {
  const shape = { lean, curl: -6, ...more };
  const x = over + (s.x ?? 0) - onTrunk({ ...shape, hips: [0, 0] }, load)[0];
  const a = ankleOf(s);
  const h = y === 'top' ? a[1] + Math.sqrt(SOFT * SOFT - (s.out - HIP) ** 2 - (x - a[0]) ** 2) : y;
  return { ...shape, hips: [x, h], nod: 3 - lean * 0.15, legs: legTo([x, h], s) };
}

interface Stop {
  y: number | 'top';
  lean: number;
  say?: string;
  over?: number;
  /** Feet this far forward of where the squat is done: still at the rack. */
  x?: number;
}

interface Squat extends Pick<Move, 'view' | Words | 'line' | 'arrows' | 'loop'> {
  load: Spot;
  stance: Stance;
  over?: number;
  more?: Partial<Trunk>;
  stops: Stop[];
  arms: (p: Held, i: number) => Pair;
  kit?: Move['kit'];
}

function squatMove({ load, stance, over, more, stops, arms, kit, arrows = ['hips'], ...rest }: Squat): Move {
  const steps = stops.map((s, i): Step => {
    const p = squat(s.y, s.lean, load, { ...stance, x: s.x ?? stance.x }, s.over ?? over, more);
    return { ...p, say: s.say, arms: arms(p, i) };
  });
  const bar = stops[0].x ? solve(steps[0]).grip : null;
  // Out of the rack once, then every rep from the stepped-back stand.
  return { ...rest, arrows, steps, ...(bar && { rep: 2 }), kit: bar ? (b, phase) => [...hooks(bar), ...(kit?.(b, phase) ?? [])] : kit };
}

/** A squat rack in front of the figure, its two hooks just under a bar resting at `bar`. */
const hooks = ([x, y]: V3): Solid[] => both(k => [
  post([x + 9, 0, 50 * k], [x + 9, 172, 50 * k], 2.4, -2), post([x - 12, 2.4, 50 * k], [x + 26, 2.4, 50 * k], 2.2, -4),
  rod([x + 9, y - 3, 50 * k], [x - 3, y - 3, 50 * k], 1.6), rod([x - 3, y - 3.6, 50 * k], [x - 3, y + 3, 50 * k], 1.6),
]);

/** Under the bar at the rack, stood up with it, stepped back, and down. */
const fromRack = (top: number, low: [y: number, lean: number], say: [string, string, string]): Stop[] => [
  { y: 82, lean: top + 6, x: 62, say: say[0] },
  { y: 'top', lean: top, x: 62 },
  { y: 'top', lean: top, say: say[1] },
  { y: low[0], lean: low[1], say: say[2] },
];

/** A bar with its plates as far out as on a real one, which also keeps them off the figure's back. */
const fullBar = (c: V3, plate = 17): Solid[] => barbell(c, { half: 86, plate });

interface BackSquat extends Omit<Squat, 'load' | 'stance' | 'arms' | 'kit'> {
  load?: Spot;
  stance?: Stance;
  grip?: number;
  plate?: number;
  extra?: (b: Body) => Solid[];
}

/** A barbell on the back, hands beside the shoulders with the elbows down under them. */
const backSquat = ({ load = MID_BAR, stance = { out: 17, toe: 18 }, grip = 35, plate = 17, extra, ...rest }: BackSquat): Move => squatMove({
  view: 32, line: 'back', ...rest, load, stance,
  arms: p => ({ to: onTrunk(p, load, grip), bend: along(p, -1, load === LOW_BAR ? -0.75 : -0.3, 0.1) }),
  kit: b => [...fullBar(b.grip, plate), ...(extra?.(b) ?? [])],
});

/** Hands on a bar across the front of the shoulders, elbows up in front. */
const RACKED: Partial<Trunk> = { shrug: 2, reach: 4 };
const frontRack = (p: Trunk): Limb => ({ to: onTrunk(p, FRONT_BAR, 31), bend: along(p, -0.1, 1, 0) });

/** Both hands cupped together in front of the chest. */
const cupped = (p: Trunk, spot: Spot, apart = 5): Limb => ({ to: onTrunk(p, spot, apart), bend: along(p, -1, -0.1, 0.35) });


/** Half a rack behind the figure, with arms to catch the bar at a height. */
const spotterArms = (y: number, x = -38, long = 66): Solid[] => [1, -1].flatMap(k => [
  post([x, 0, 50 * k], [x, 165, 50 * k], 2.4, -2),
  post([x - 14, 2.4, 50 * k], [x + long - 4, 2.4, 50 * k], 2.2, -2),
  post([x, y, 50 * k], [x + long, y, 50 * k], 2.2),
]);
/** The safety bars of a whole rack, from its back posts to the front ones, a hand's width under the bar at the bottom of the squat. */
const safeties = (low: Trunk, load: Spot, front = 70): Solid[] => spotterArms(onTrunk(low, load)[1] - 9.5, -38, front + 38);

/** A safety squat bar on the shoulders: padded yoke, two handles in front, sleeves dropped a little. */
function safetyBar(b: Body, plate = 17): Solid[] {
  const p = (up: number, front: number, out: number): V3 => at(b.neck, [b.top[0], up], [b.top[1], front], [b.top[2], out]);
  return [
    ...[-48, -24, 0, 24].map(z => rod(p(-2, -9.5, z), p(-2, -9.5, z + 24), 1.4)),
    ...[1, -1].flatMap(k => [
      rod(p(-2, -9.5, 48 * k), p(-7, -5, 52 * k), 1.6),
      rod(p(-7, -5, 52 * k), p(-7, -5, 86 * k), 1.8),
      disc(p(-7, -5, 72 * k), b.top[2], plate, 4),
      disc(p(-7, -5, 77 * k), b.top[2], plate * 0.62, 3),
      post(p(0, -8, 11 * k), p(4.5, 0, 11 * k), 3.2, 3), post(p(4.5, 0, 11 * k), p(1, 9, 11 * k), 3.2, 4),
      rod(p(1, 9, 11 * k), p(-4, 24, 11 * k), 1.4, 2),
    ]),
  ];
}

/** A dumbbell stood on end with the hands cupped under its top plate. */
const uprightDumbbell = (hands: V3, up: V3 = Y): Solid[] => dumbbell(at(hands, [up, -5]), up, 7.5);

/** A wedge under raised heels: a sloping board from the ball of the foot back, on a block. */
function heelWedge(s: Stance): Solid[] {
  const h = s.heel ?? 0;
  const a = ankleOf(s);
  const n: V3 = [Math.sin(rad(h)), Math.cos(rad(h)), 0];
  const d: V3 = [Math.cos(rad(h)), -Math.sin(rad(h)), 0];
  const low = at([a[0], a[1], 0], [n, -9.6], [d, 11]);
  const top = at([a[0], a[1], 0], [n, -9.6], [d, -9]);
  return [
    block([top[0] + 1, (top[1] - 1) / 2, 0], [Math.max(2, top[1] - 1), 5, s.out * 2 + 18], 0, -20),
    pad(low, top, 2.4, s.out * 2 + 20, n, -12),
  ];
}

/** The middle of a bar lying in the crooks of both elbows. */
function crook(b: Body): V3 {
  const one = (a: Body['armR']) => at(a.b, [unit(add(unit(sub(a.a, a.b)), unit(sub(a.c, a.b)))), 5.6]);
  return mix3(one(b.armR), one(b.armL), 0.5);
}


/** Straight arms hanging down, clear of the legs. */
const HANG: Limb = { upper: [2, 13], lower: [2, 9] };
const handsUp = (p: Trunk, x: number, out: number): Limb => {
  const s = alone(p).armR.a;
  return { to: [x, s[1] + Math.sqrt(57.3 ** 2 - (out - 17.5) ** 2 - (s[0] - x) ** 2), out], bend: [0.4, -0.2, 1] };
};

/** Dumbbells resting on the shoulders, palms facing each other, the upper arms pointing as far forward however much the body leans. */
const dbRack = (p: Trunk): Limb => {
  const l = p.lean ?? 0;
  return { to: onTrunk(p, [8.5 + l * 0.13, 9.5 - l * 0.17], 20), bend: along(p, -0.5 + l * 0.016, 1, 0.05) };
};
const dbsAlong = (b: Body, dir: V3): Solid[] => [...dumbbell(b.armR.c, dir), ...dumbbell(b.armL.c, dir)];

/** Kettlebells in the rack: fists under the chin, elbows tucked, the bells lying on the forearms. */
const kbRack = (p: Trunk): Limb => ({ to: onTrunk(p, [-2.5, 13.5], 11), bend: along(p, -1, 0.1, 0.05) });
/** Racked to overhead, the bell goes from the outside of the forearm to the back of it. */
const kbsHeld = (b: Body): Solid[] => [b.armR, b.armL].flatMap((a, i) => {
  const side = i ? -1 : 1;
  const t = Math.min(1, Math.max(0, (a.c[1] - a.a[1]) / 50));
  return kettlebell(a.c, unit(mix3([0.25, -0.5, 0.85 * side], [-0.85, -0.55, 0.15 * side], t)), 8.5, unit(mix3([0.4, 0.7, 0.5 * side], Z, t)));
});

const THRUST: Stance = { out: 17, toe: 20 };
interface Thruster extends Pick<Move, 'kit' | Words | 'arrows'> {
  load: Spot;
  more?: Partial<Trunk>;
  rack: (p: Trunk) => Limb;
  /** Distance of the hands from the middle overhead. */
  wide: number;
  say: [string, string, string];
}

/** A front squat that runs straight on into a press overhead. */
function thruster({ load, more, rack, wide, say, ...rest }: Thruster): Move {
  const stand = squat('top', 3, load, THRUST, MIDFOOT, more);
  const low = squat(38, 23, load, THRUST, MIDFOOT, more);
  const tall = squat('top', 3, [-2.5, 0], THRUST, MIDFOOT, { shrug: 3 });
  return {
    view: 34, loop: 'round', arrows: ['hands'], ...rest,
    steps: [
      { ...stand, arms: rack(stand), say: say[0] },
      { ...low, arms: rack(low), say: say[1] },
      { ...stand, arms: rack(stand) },
      { ...tall, arms: handsUp(tall, MIDFOOT - 1, wide), say: say[2] },
    ],
  };
}

/** Where the ball is in a wall ball: in the hands, off to the target, and back. */
const TARGET: V3 = [50, 232, 0];
function ballAt(b: Body, phase: number): V3 {
  const held = at([b.grip[0], b.grip[1], 0], [[1, 0, 0], 3], [Y, 4]);
  const t = phase <= 2 ? 0 : phase <= 3 ? phase - 2 : 4 - phase;
  return mix3(held, TARGET, t);
}


// ─── Leg machines ───────────────────────────────────────────────────────────

/** Along a slope rising forward at `deg`, and square to it (up and back). */
const slope = (deg: number): { r: V3; q: V3 } => ({
  r: [Math.cos(rad(deg)), Math.sin(rad(deg)), 0], q: [-Math.sin(rad(deg)), Math.cos(rad(deg)), 0],
});
const mid = ([x, y]: Pose['hips'] | V3, z = 0): V3 => [x, y, z];

/** The pad behind a back, `gap` off the spine, from a little below the hips to so far up. */
const backPad = (b: Body, long = 66, wide = 40, bias = -8): Solid =>
  pad(at(b.hips, [b.low[1], -13.4], [b.low[0], 0]), at(b.hips, [b.low[1], -13.4], [b.low[0], long]), 6, wide, b.low[1], bias);

/** Pads over both shoulders, with the grips the hands hold in front of them. */
const shoulderPads = (b: Body): Solid[] => both(k => {
  const p = (up: number, front: number, out: number): V3 => at(b.neck, [b.top[0], up], [b.top[1], front], [b.top[2], out * k]);
  return [{ t: 'box', c: p(5, 0, 14.5), size: [5, 21, 11], axes: b.top, bias: 6 }];
});

interface Press extends Pick<Move, Words | 'view'> {
  say: string[];
  /** Hips to ankles along the rails, bent. */
  short: number;
  stance?: { out: number; toe: number };
  /** Only the right leg works; the left foot waits on the floor. */
  single?: boolean;
  /** Straight legs, only the ankles moving: heel angles down and up. */
  heels?: [number, number];
}

const PRESS = { hips: [0, 34] as [number, number], lean: -50, rail: 45, lift: 9 };

/** A leg press with its plate running on rails at 45 degrees. */
function legPress({ say, short, stance = { out: 15, toe: 12 }, single, heels, view = [18, 9], ...rest }: Press): Move {
  const { hips, lean, rail, lift } = PRESS;
  const { r, q } = slope(rail);
  const ankle = (k: number): V3 => at(mid(hips, stance.out), [r, k], [q, lift]);
  const tilt = 90 + rail;
  const long = Math.sqrt(83.4 ** 2 - lift ** 2 - (stance.out - HIP) ** 2);
  const pose = (k: number, heel: number, words: string): Step => {
    const work: Limb = { ...legOn(hips, ankle(k), stance.toe, tilt), toes: [90 + tilt - heel, stance.toe] };
    return {
      hips, lean, nod: 8, say: words,
      arms: { to: [6, 32, 26], bend: [-0.6, -1, 0.5] },
      legs: single ? { r: work, l: { to: [44, 8, 25], toes: [90, 14], bend: [0.3, 1, 0.45] } } : work,
    };
  };
  return {
    view, arrows: ['feet'], ...rest,
    steps: heels ? [pose(long, heels[0], say[0]), pose(long, heels[1], say[1])] : [pose(long, 0, say[0]), pose(short, 0, say[1])],
    kit: b => {
      const h = mid(hips);
      const t = at([b.legR.tip[0], b.legR.tip[1], 0], [r, 3.2]);
      const edge = heels ? -5 : -32;
      const rail0 = at(h, [r, 12], [q, -15]);
      const rail1 = at(h, [r, 128], [q, -15]);
      return [
        backPad(b, 80), pad([-8, h[1] - 13.4, 0], [17, h[1] - 10.5, 0], 6, 38, Y, -8),
        post([-34, 60, 0], [-34, 3, 0], 2.4, -20), post([-52, 2.4, 0], [rail1[0], 2.4, 0], 2.2, -20), post([2, 18, 0], [2, 3, 0], 2.4, -10),
        pad(at(t, [r, 2.5], [q, edge]), at(t, [r, 2.5], [q, heels ? 38 : 18]), 5, 46, [-r[0], -r[1], 0], 2),
        ...both(k => [
          post(mid(rail0, 33 * k), mid(rail1, 33 * k), 2.4, -3), post(mid(rail1, 33 * k), [rail1[0], 2, 33 * k], 2.4, -3),
          post(at(t, [r, 6], [q, 14], [Z, 21 * k]), at(t, [r, 38], [q, -30], [Z, 27 * k]), 2),
          post(at(t, [r, 4], [q, -30], [Z, 27 * k]), at(t, [r, 44], [q, -30], [Z, 27 * k]), 2.4),
          disc(at(t, [r, 36], [q, -22], [Z, 39 * k]), Z, 15, 4), disc(at(t, [r, 36], [q, -22], [Z, 44 * k]), Z, 15, 4),
          rod([6, 20, 26 * k], [6, 35, 26 * k], 1.5), post([6, 20, 26 * k], [2, 18, 0], 1.8, -6),
        ]),
      ];
    },
  };
}

const HACK = { lean: -38, tilt: 25, ankle: [40, 26] as [number, number], ahead: 12 };

/** The parts of a hack squat machine that don't move: the sloping foot plate and two rails. */
function hackFrame(lean: number, tilt: number, tip: V3, on: V3, from = -16, to = 34): Solid[] {
  const u = upOf(lean);
  const { r: d, q: n } = slope(tilt);
  const t = at([tip[0], tip[1], 0], [n, -5.6]);
  // The rails run through `on`, from the floor up.
  const low = at(on, [u, -(on[1] - 5) / u[1]]);
  const high = at(low, [u, 152]);
  const [x0, x1] = [Math.min(low[0], high[0], t[0] - 20), Math.max(low[0], high[0], t[0] + 20)];
  return [
    pad(at(t, [d, from - 15]), at(t, [d, to - 15]), 5, 62, n, -14),
    ...both(k => [
      post(mid(low, 25 * k), mid(high, 25 * k), 2.4, -10), post(mid(high, 25 * k), [high[0], 2, 25 * k], 2.4, -12),
      post([x0, 2.4, 25 * k], [x1, 2.4, 25 * k], 2.2, -16),
      post(at(t, [d, to - 20], [n, -3], [Z, 25 * k]), [at(t, [d, to - 20])[0], 3, 25 * k], 2.2, -16),
    ]),
  ];
}

const gripsHeld = (b: Body): Solid[] => [b.armR, b.armL].flatMap(a => [rod(at(a.c, [b.top[0], -4]), at(a.c, [b.top[0], 6]), 1.5)]);
const PAD_GRIP: Spot = [-3, 17];
const padArms = (p: Trunk): Limb => ({ to: onTrunk(p, PAD_GRIP, 20), bend: along(p, -1, -0.2, 0.5) });
/** The bar from a shoulder pad out to its grip. */
const padBars = (b: Body): Solid[] => both(k => {
  const p = (up: number, front: number, out: number): V3 => at(b.neck, [b.top[0], up], [b.top[1], front], [b.top[2], out * k]);
  return [rod(p(5, 8, 17), p(3, 17, 20), 1.5, 4)];
});

/** The figure under a hack squat's pads, `k` from the hips to the feet along the rails. */
function hackPose(k: number, stance: { out: number; toe: number }, say?: string): Step {
  const { lean, tilt, ankle, ahead } = HACK;
  const [hx, hy] = at(mid(ankle), [upOf(lean), k], [frontOf(lean), -ahead]);
  const p: Trunk = { hips: [hx, hy], lean };
  return { ...p, nod: 4, say, arms: padArms(p), legs: legOn(p.hips, mid(ankle, stance.out), stance.toe, tilt) };
}

/** What slides on the rails: back pad, shoulder pads and weights. */
const sled = (b: Body): Solid[] => [
  backPad(b, 62), ...shoulderPads(b), ...padBars(b), ...gripsHeld(b),
  ...both(k => [disc(at(b.hips, [b.low[0], 26], [b.low[1], -21], [Z, 36 * k]), Z, 15, 4, -4), disc(at(b.hips, [b.low[0], 26], [b.low[1], -21], [Z, 41 * k]), Z, 15, 4, -4)]),
];

interface Lever extends Pick<Move, Words | 'view'> {
  pivot: [number, number];
  /** How far the arm swings down. */
  swing: number;
  hips: [number, number];
  lean: number;
  ankle: [number, number];
  tilt: number;
  stance: { out: number; toe: number };
  /** A short arm beyond the pivot with its own weight. */
  counter?: boolean;
  say: [string, string];
}

/** A squat machine whose pads are on a long arm, so the body goes down along an arc. */
function leverSquat({ pivot, swing, hips, lean, ankle, tilt, stance, counter, say, ...rest }: Lever): Move {
  const P = mid(pivot);
  const pose = (turn: number, words?: string): Step => {
    const [x, y] = add(P, spin(sub(mid(hips), P), Z, -turn));
    const p: Trunk = { hips: [x, y], lean: lean + turn };
    return { ...p, nod: 3, say: words, arms: padArms(p), legs: legOn(p.hips, mid(ankle, stance.out), stance.toe, tilt) };
  };
  const { r: d, q: n } = slope(tilt);
  return {
    arrows: ['hips'], ...rest,
    // The middle one keeps the path a curve.
    steps: [pose(0, say[0]), pose(swing / 2), pose(swing, say[1])],
    kit: b => {
      const t = at([b.legR.tip[0], b.legR.tip[1], 0], [n, -5.6]);
      const hold = at(b.hips, [b.low[0], 34], [b.low[1], -17]);
      const arm = unit(sub(hold, P));
      return [
        backPad(b, 62), ...shoulderPads(b), ...padBars(b), ...gripsHeld(b),
        pad(at(t, [d, -34]), at(t, [d, 20]), 5, 74, n, -14),
        post(at(t, [d, 14], [n, -3]), [at(t, [d, 14])[0], 3, 0], 2.4, -16),
        ...both(k => [
          post(mid(P, 26 * k), mid(hold, 26 * k), 2.6, -4), post(mid(P, 30 * k), [P[0] + 14, 2, 30 * k], 2.4, -6), post(mid(P, 30 * k), [P[0] - 20, 2, 30 * k], 2.4, -6),
          post([P[0] - 20, 2.4, 30 * k], [ankle[0] + 26, 2.4, 30 * k], 2.2, -18),
          disc(at(P, [arm, len2(hold, P) - 26], [Z, 36 * k]), Z, 15, 4, -2), disc(at(P, [arm, len2(hold, P) - 26], [Z, 41 * k]), Z, 15, 4, -2),
          disc(mid(P, 31 * k), Z, 4.5, 3),
        ]),
        ...(counter ? [post(P, at(P, [arm, -34]), 2.6, -6), disc(at(P, [arm, -36]), Z, 11, 5, -6)] : []),
        post(mid(hold, -26), mid(hold, 26), 2.2, -10),
      ];
    },
  };
}
const len2 = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1]);

interface Extension extends Pick<Move, Words> {
  single?: boolean;
  say: [string, string];
}

/** Knees at the edge of a seat, a round pad on the fronts of the ankles. */
function legExtension({ single, say, ...rest }: Extension): Move {
  const thigh: [number, number] = [91, 1];
  const low: Limb = { upper: thigh, lower: [-10, 1], toes: [86, 4] };
  const high: Limb = { upper: thigh, lower: [84, 1], toes: [170, 2] };
  const sit = { hips: [0, 62] as [number, number], lean: -14, curl: -3, nod: 6, arms: { to: [5, 54, 24], bend: [-1, -0.2, 0.5] } as Limb };
  return {
    view: [24, 9], arrows: ['feet'], ...rest,
    steps: [
      { ...sit, say: say[0], legs: low },
      { ...sit, say: say[1], legs: single ? { r: high, l: low } : high },
    ],
    kit: b => {
      const { b: knee, c: ankle } = b.legR;
      const d = unit(sub(ankle, knee));
      const front: V3 = [-d[1], d[0], 0];
      const roll = at([ankle[0], ankle[1], 0], [d, -4], [front, 8.6]);
      const out = -25;
      const K: V3 = [knee[0], knee[1], out];
      return [
        backPad(b, 64), pad([-13, 49, 0], [35, 49.5, 0], 6, 40, Y, -8),
        post([4, 46, 0], [4, 3, 0], 3, -10), post([-52, 2.4, 0], [46, 2.4, 0], 2.4, -12), post([34, 2.4, -22], [34, 2.4, 22], 2.2, -12),
        post([-21, 84, 0], [-46, 84, 0], 2.4, -14), block([-54, 58, 0], [112, 16, 34], 0, -20), block([-54, 36, 0], [56, 10, 22], 0, -19),
        disc(K, Z, 8, 4, -4), post(K, at([roll[0], roll[1], out], [front, -2]), 2.4, -4), post([knee[0] - 12, 46, out], [4, 30, 0], 2.2, -12), post(K, [knee[0] - 12, 46, out], 2.2, -12),
        disc(at(roll, [Z, -3]), Z, 5, 44, 16),
        ...both(k => [rod([5, 46, 24 * k], [5, 57, 24 * k], 1.5)]),
      ];
    },
  };
}

// ─── Calf raises ────────────────────────────────────────────────────────────

interface Calf {
  /** Height of the block under the balls of the feet. */
  high: number;
  out?: number;
  toe?: number;
  /** Hips along x. Over the balls of the feet, which carry everything on a block. */
  over?: number;
  lean?: number;
  /** Stand on the right leg, the left foot tucked behind it. */
  single?: boolean;
}

/** Standing on the balls of the feet with the heels at an angle: below the block is minus. */
function onToes(deg: number, { high, out = 9, toe = 5, over = 10, lean = 1, single }: Calf): Held {
  const a = heelUp(0, single ? 5 : out, deg, high);
  const y = a.to[1] + Math.sqrt(84.4 ** 2 - (over - a.to[0]) ** 2 - (HIP - a.to[2]) ** 2);
  const work: Limb = { to: a.to, toes: [90 - deg, toe], bend: [1, 0.2, 0.1] };
  return {
    hips: [over, y], lean, curl: -5, nod: 2,
    legs: single ? { r: work, l: { upper: [12, 0], lower: [-58, 0], toes: [25, 0] } } : work,
  };
}

interface CalfRaise extends Calf, Pick<Move, 'view' | Words | 'kit'> {
  angles?: [number, number];
  arms: (p: Held) => Pair;
  say: [string, string];
}

const calfBlock = (high: number): Solid => step(27.5, high, 37, 50, 0, -4);

function calfRaise({ angles = [-20, 40], arms, say, kit, view = -38, breathe, cue, tips, ...at0 }: CalfRaise): Move {
  const pose = (deg: number, words: string): Step => {
    const p = onToes(deg, at0);
    return { ...p, arms: arms(p), say: words };
  };
  return {
    view, breathe, cue, tips, arrows: ['heels'], steps: [pose(angles[0], say[0]), pose(angles[1], say[1])],
    kit: (b, phase) => [...(at0.high ? [calfBlock(at0.high)] : []), ...(kit?.(b, phase) ?? [])],
  };
}

/** A post to steady yourself on, a hand's reach in front. */
const steadyPost = (z: number): Solid[] => [post([52, 0, z], [52, 175, z], 2.6, -4), post([50, 2.4, z], [72, 2.4, z], 2.2, -10)];
const steadyHand = (out: number): Limb => ({ to: [52, 128, out], bend: [-0.2, -1, 0.3] });

/** Arms folded up round a bar in the crooks of the elbows, for a body in a given position. */
const cradle = (p: Trunk): Limb => ({ upper: [22 - (p.lean ?? 0) + 6, 8], lower: [132 - (p.lean ?? 0) * 0.5, -20] });
const ZERCHER: { load: Spot; stance: Stance } = { load: [-24, 15], stance: { out: 18, toe: 22 } };
/** Where the safety bars go for it. */
const ZERCHER_LOW = (() => {
  const p = squat(40, 28, ZERCHER.load, ZERCHER.stance);
  return crook(solve({ ...p, arms: cradle(p) }))[1] - 9.5;
})();

export const SQUATS: Record<string, Move> = {
  'bb-squat': backSquat({
    view: 29,
    stops: fromRack(9, [41, 46], [
      'Set the rack hooks level with the middle of your chest. Duck under the bar so it rests on the muscle across your upper back, hands just outside your shoulders.',
      'Stand up to lift the bar off the hooks, then take two small steps back. Feet shoulder width apart, toes turned out a little.',
      'Bend your knees and hips together and sit down until the crease of your hips is level with your knees. Then push the floor away to stand.',
    ]),
    extra: () => safeties(squat(41, 46, MID_BAR, { out: 17, toe: 18 }), MID_BAR),
    breathe: 'Take a big breath and hold it on the way down. Let it out near the top.',
    cue: 'Knees go the same way as your toes, heels stay down, and the bar stays over the middle of your feet.',
    tips: ['Safety bars just below your lowest point. Stuck? Sit the bar on them', 'Keep your chest up and your back as flat as the dashed line', 'To finish, walk in until the bar hits the rack, then bend your knees'],
  }),
  'high-bar-squat': backSquat({
    load: HIGH_BAR, stance: { out: 16, toe: 20 }, grip: 32, view: 29,
    stops: fromRack(8, [36, 38], [
      'Set the rack hooks level with the middle of your chest. Rest the bar on the muscle at the base of your neck, never on the bone, elbows under the bar.',
      'Stand up to lift the bar off, then take two small steps back. Feet shoulder width apart, toes turned out a little.',
      'Sit straight down between your heels, chest tall, until your hips are just below your knees. Then drive back up. To finish, walk the bar into the rack.',
    ]),
    breathe: 'Take a big breath and hold it on the way down. Let it out near the top.',
    cue: 'Let your knees travel forward over your toes. That is what keeps your body upright.',
    tips: ['Safety bars just below your lowest point. Stuck? Sit the bar on them', 'Keep your chest tall and your heels on the floor', 'You should feel it most in the fronts of your thighs'],
  }),
  'low-bar-squat': backSquat({
    load: LOW_BAR, stance: { out: 20, toe: 25 }, grip: 42, view: -30, plate: 15,
    stops: fromRack(11, [42, 51.5], [
      'Set the rack hooks a little below mid-chest. Rest the bar across the backs of your shoulders, a hand\'s width below your neck, hands wide, chest up.',
      'Stand up to lift the bar off, then take two small steps back. Feet a little wider than your shoulders, toes turned out.',
      'Push your hips back and lean forward as you sit, until your hips are level with your knees. Then drive your hips up. To finish, walk the bar into the rack.',
    ]),
    breathe: 'Take a big breath and hold it on the way down. Let it out near the top.',
    cue: 'You lean further forward than in other squats. That is right, as long as your back stays flat.',
    tips: ['Safety bars just below your lowest point. Stuck? Sit the bar on them', 'Squeeze your shoulder blades together to hold the bar still', 'You should feel it in your bum and thighs, not your lower back'],
  }),
  'front-squat': squatMove({
    load: FRONT_BAR, stance: { out: 16, toe: 20 }, more: RACKED, view: 28, line: 'back',
    stops: fromRack(3, [37, 23], [
      'Set the rack hooks just below your shoulders. Rest the bar on the fronts of your shoulders, close to your throat, fingers under it, elbows pointing forward.',
      'Stand up to lift the bar off, then take two small steps back. Feet shoulder width apart, toes turned out a little.',
      'Sit straight down between your heels, elbows still forward, until your hips are just below your knees. Then stand back up. To finish, walk the bar into the rack.',
    ]),
    arms: frontRack,
    kit: b => [...fullBar(b.grip), ...safeties(squat(37, 23, FRONT_BAR, { out: 16, toe: 20 }, MIDFOOT, RACKED), FRONT_BAR)],
    breathe: 'Take a big breath and hold it on the way down. Let it out near the top.',
    cue: 'Keep your elbows up. If they drop, the bar rolls forward and your back rounds.',
    tips: ['Your shoulders hold the bar, your fingers only steady it', 'If your wrists hurt, cross your arms over the bar instead', 'Safety bars just below your lowest point. Stuck? Rest the bar on them'],
  }),
  'pause-squat': backSquat({
    stance: { out: 18, toe: 20 },
    stops: [
      { y: 'top', lean: 9, say: 'Take the bar from a rack, as for a normal back squat, and step back. Feet shoulder width apart, toes turned out a little.' },
      { y: 38, lean: 43, say: 'Sit down at your normal speed until the crease of your hips is just below your knees.' },
      { y: 38, lean: 43, say: 'Stay there, dead still, for a slow count of two. Then stand up hard, without dipping or bouncing first.' },
    ],
    breathe: 'Breathe in at the top and hold it through the pause. Let it out as you stand up.',
    cue: 'Stay tight while you wait. Do not relax, sink lower or let your back round.',
    tips: ['Learn the ordinary back squat first, and use less weight here', 'Safety bars just below your lowest point. Stuck? Sit the bar on them', 'You should feel your thighs and bum working the whole time'],
  }),
  'tempo-squat': backSquat({
    stance: { out: 17, toe: 18 },
    stops: [
      { y: 'top', lean: 9, say: 'Take the bar from a rack and step back, feet shoulder width, toes out a little. Use much less weight than you normally squat.' },
      { y: 65, lean: 32, say: 'Go down slowly, counting to four on the way. At two you are only here, halfway, and still moving.' },
      { y: 41, lean: 46, say: 'Reach the bottom on four, hips level with your knees. Do not rest there: stand up at your normal speed.' },
    ],
    breathe: 'Take a big breath at the top, hold it on the slow way down, let it out as you stand.',
    cue: 'Keep one steady speed all the way down. Most people rush the last part.',
    tips: ['Safety bars just below your lowest point. Stuck? Sit the bar on them', 'Keep your chest up and your back as flat as the dashed line', 'You should feel your thighs burn before the weight feels heavy'],
  }),
  'box-squat': backSquat({
    load: [-6.5, -10], stance: { out: 24, toe: 28 }, grip: 40, view: 34, plate: 15,
    stops: [
      { y: 'top', lean: 10, say: 'Put a box about knee height behind you. Take the bar from a rack, step back until you are just in front of the box, feet wider than your shoulders.' },
      { y: 46, lean: 52, over: -6.5, say: 'Push your hips back until you sit on the box, shins nearly upright. Stay tight for a second, then drive up off your whole foot.' },
    ],
    extra: () => [step(-39, 36.5, 36, 46, 0, -10)],
    breathe: 'Take a big breath before you sit back and hold it. Let it out as you stand up.',
    cue: 'Sit down under control. Never drop onto the box or rock back and forth to get up.',
    tips: ['Try it without the bar first, to know where the box is', 'Keep your back flat and your chest up while you sit', 'Set the safety bars just below where the bar is when you sit'],
  }),
  'pin-squat': backSquat({
    stance: { out: 17, toe: 18 },
    stops: [
      { y: 'top', lean: 9, say: 'Set the rack\'s safety bars so your bar meets them when your hips are level with your knees. Take the bar on your back and stand between them.' },
      { y: 42, lean: 45, say: 'Lower the bar until it rests on both safety bars and stops completely. Stay tight, then push up from that dead stop.' },
    ],
    extra: () => spotterArms(onTrunk(squat(42, 45, MID_BAR, { out: 17, toe: 18 }), MID_BAR)[1] - 3.6),
    breathe: 'Take a big breath at the top and hold it. Let it out once you are standing again.',
    cue: 'Let the bar settle without a bounce, but keep your legs and back tight.',
    tips: ['Set the bar down softly, both sides together', 'Keep your back flat and your chest up before you push', 'You should feel it in the fronts of your thighs and your bum'],
  }),
  'smith-squat': backSquat({
    stance: { out: 17, toe: 18 }, over: -5, plate: 16, line: undefined,
    stops: [
      { y: 'top', lean: 4, say: 'Set the bar level with the middle of your chest. Stand with it on your upper back, feet a small step in front of it, and turn it to unhook.' },
      { y: 41, lean: 30, say: 'Sit straight down until your thighs are level with the floor, then push through your whole foot to stand. Turn the bar to hook it when you finish.' },
    ],
    extra: b => smithRails(b.grip[0], 190, 60),
    breathe: 'Breathe in as you sit down, out as you push up.',
    cue: 'The rails keep the bar straight, so your body can stay upright with your feet slightly forward.',
    tips: ['Set the stops so the bar cannot come lower than you can squat', 'Keep your lower back flat, not tucked under, at the bottom', 'You should feel it in the fronts of your thighs'],
  }),
  'safety-bar-squat': squatMove({
    load: [-2, -7], stance: { out: 17, toe: 18 }, view: 34, line: 'back',
    stops: [
      { y: 'top', lean: 8, say: 'This bar has shoulder pads and two handles. Take it from a rack, a pad either side of your neck, and hold the handles at your chest. Feet shoulder width.' },
      { y: 40, lean: 38, say: 'Sit down between your heels, chest up, until the crease of your hips is level with your knees. Then push the floor away to stand.' },
    ],
    arms: p => ({ to: onTrunk(p, [-3.6, 22], 11), bend: along(p, -1, 0, 0.35) }),
    kit: b => safetyBar(b),
    breathe: 'Take a big breath and hold it on the way down. Let it out near the top.',
    cue: 'The bar tries to tip you forward. Push your upper back into the pad to stay upright.',
    tips: ['Rack\'s catch bars just below your lowest point. Stuck? Sit it on them', 'Hold the handles lightly, do not pull them up or down', 'You should feel it in your thighs, and your upper back works too'],
  }),
  'hatfield-squat': squatMove({
    load: [-2, -7], stance: { out: 17, toe: 18 }, view: 16,
    stops: [
      { y: 'top', lean: 3, over: -2, say: 'Take a padded safety bar on your shoulders, the kind that stays put without your hands. Hold a fixed bar in front of you at about waist height.' },
      { y: 38, lean: 20, over: -11, say: 'Sit straight down, body nearly upright, steadying yourself with your hands, until your hips are just below your knees. Then stand with your legs.' },
    ],
    arms: () => ({ to: [46, 104, 22], bend: [-0.3, -1, 0.6] }),
    kit: b => [
      ...safetyBar(b),
      ...[1, -1].flatMap(k => [post([46, 0, 40 * k], [46, 112, 40 * k], 2.4, -2), post([28, 2.4, 40 * k], [66, 2.4, 40 * k], 2.2, -2)]),
      rod([46, 104, -40], [46, 104, 0], 1.5), rod([46, 104, 0], [46, 104, 40], 1.5),
    ],
    breathe: 'Take a big breath and hold it on the way down. Let it out near the top.',
    cue: 'Your hands keep you balanced and upright. Your legs do the lifting, so only pull if you get stuck.',
    tips: ['Set the rack\'s catch bars just below the bar\'s lowest point', 'Let your knees go forward, heels staying down', 'You should feel it almost all in the fronts of your thighs'],
  }),
  'cyclist-squat': backSquat({
    load: HIGH_BAR, stance: { out: 9, toe: 8, heel: 24 }, over: 9, grip: 32, line: undefined,
    stops: [
      { y: 'top', lean: 5, say: 'Put a wedge or two small plates two steps behind you, inside the rack. Take the bar high on your upper back, step back and set your heels on it, feet close together.' },
      { y: 34, lean: 29, say: 'Sit straight down, body upright, letting your knees go well past your toes, until your hips are close to your heels. Then stand up.' },
    ],
    extra: () => heelWedge({ out: 9, toe: 8, heel: 24 }),
    breathe: 'Breathe in as you sink down, out as you push back up.',
    cue: 'Knees forward, body tall. If you lean over, your hips take the work away from your thighs.',
    tips: ['Set the safety bars just below the bar at its lowest point', 'Go down slowly and do not bounce at the bottom', 'You should feel it low in your thighs, just above the knees'],
  }),
  'zercher-squat': squatMove({
    ...ZERCHER, view: 40, line: 'back',
    stops: [
      { y: 'top', lean: 1, say: 'Set the rack hooks at belly height. Hold the bar in the crooks of your elbows, tight against you, fists up. Stand and step back, feet shoulder width.' },
      { y: 40, lean: 28, say: 'Sit down until your elbows come just inside your knees, chest up. Then push the floor away and stand tall.' },
    ],
    arms: cradle,
    kit: b => [...fullBar(crook(b), 15), ...spotterArms(ZERCHER_LOW)],
    breathe: 'Take a big breath and hold it on the way down. Let it out near the top.',
    cue: 'Keep the bar pressed into your body. If it drifts forward, it pulls your back round.',
    tips: ['Wrap a pad or towel round the bar if it digs in', 'Keep your fists up so the bar cannot roll out', 'Safety bars just below the bar\'s lowest point. Stuck? Rest it on them'],
  }),
  'overhead-squat': squatMove({
    load: [-2.5, 0], stance: { out: 18, toe: 24 }, over: 8, view: 34, line: 'back', more: { shrug: 2 },
    stops: [
      { y: 'top', lean: 3, say: 'Take the bar from a rack onto your upper back, hands very wide, and push it up until your arms are straight. Feet shoulder width, toes turned out.' },
      { y: 37, lean: 34, say: 'Sit down between your heels with the bar still above the middle of your feet, until your hips are below your knees. Then stand back up.' },
    ],
    arms: p => {
      const s = alone(p).armR.a;
      return { to: [MIDFOOT, s[1] + Math.sqrt(57.4 ** 2 - 35 ** 2 - (s[0] - MIDFOOT) ** 2), 17.5 + 35], bend: [-0.5, 0, 1] };
    },
    kit: b => fullBar(b.grip, 15),
    breathe: 'Take a big breath before you go down and hold it. Let it out as you stand.',
    cue: 'Keep pushing up against the bar the whole time. Slack arms are what make it tip.',
    tips: ['Learn it with a broomstick first, then with an empty bar', 'Rubber plates only. If you lose it, let it drop behind, step forward', 'To finish, bend your knees and lower it to your upper back'],
  }),
  'landmine-squat': (() => {
    const stance = { out: 18, toe: 22 };
    const end: V3 = [172, 4, 0];
    const at1 = (hips: [number, number], lean: number, hand: V3, say: string): Step => ({
      hips, lean, curl: -5, nod: 2, say, legs: legTo(hips, stance),
      arms: { to: hand, bend: [-0.2, -1, 0.5] },
    });
    return {
      view: 38, arrows: ['hips'],
      steps: [
        at1([5, 92], 6, [33, 126, 5], 'Wedge one end of a bar in a corner or a floor holder. Cup the other end in both hands at your chest, feet shoulder width, leaning into it a little.'),
        at1([-25, 40], 25, [16.5, 76, 5], 'Sit back and down, chest up, elbows inside your knees, until your hips are level with them. Then drive up and slightly forward.'),
      ],
      kit: (b: Body) => {
        const h: V3 = [b.grip[0], b.grip[1], 0];
        const d = unit(sub(end, h));
        return [
          rod(at(h, [d, -7]), at(h, [d, 28]), 2.2, 3), rod(at(h, [d, 28]), at(h, [d, 80]), 1.4), rod(at(h, [d, 80]), end, 1.4),
          disc(at(h, [d, 14]), d, 15, 4), disc(at(h, [d, 18.5]), d, 9, 3),
          block([end[0] + 2, 3, 0], [6, 22, 24]),
        ];
      },
      breathe: 'Breathe in as you sit back, out as you drive up.',
      cue: 'The bar swings in an arc, so let it bring your hips back as you go down.',
      tips: ['Keep the end of the bar close to your chest', 'Keep your heels down and your back flat', 'You should feel it in the fronts of your thighs and your bum'],
    } satisfies Move;
  })(),
  'bodyweight-squat': squatMove({
    load: [-9, 1], stance: { out: 16, toe: 18 }, view: 32,
    stops: [
      { y: 'top', lean: 1, say: 'Stand with your feet shoulder width apart, toes turned out a little, arms by your sides.' },
      { y: 40, lean: 35, say: 'Sit down and back as if onto a low chair, arms out in front, until your hips are level with your knees. Then push the floor away and stand tall.' },
    ],
    arms: (_, i) => (i ? { upper: [84, 0], lower: [88, -3], open: true } : { upper: [0, 7], lower: [6, 5], open: true }),
    breathe: 'Breathe in as you sit down, out as you stand up.',
    cue: 'Keep your heels on the floor. If they lift, turn your toes out more or stop a little higher.',
    tips: ['Not sure of the depth? Squat to a low chair, touch it and stand', 'Push your knees out in line with your toes, chest up', 'You should feel it in the fronts of your thighs and your bum'],
  }),
  'goblet-squat': squatMove({
    load: [-6, 3], stance: { out: 18, toe: 24 }, view: 38,
    stops: [
      { y: 'top', lean: 1, say: 'Hold a dumbbell upright against your chest, both hands cupped under its top end like a big cup. Feet shoulder width, toes out a little.' },
      { y: 36, lean: 27, say: 'Sit down between your knees, elbows brushing the insides of them, until your hips are just below your knees. Then stand up tall.' },
    ],
    arms: p => cupped(p, [-8.5, 18.5]),
    kit: b => uprightDumbbell(b.grip, b.top[0]),
    breathe: 'Breathe in as you sit down, out as you stand up.',
    cue: 'Keep the dumbbell touching your chest. It stops you tipping forward.',
    tips: ['Keep your chest tall and your heels down', 'Push your knees out over your toes', 'You should feel it in the fronts of your thighs and your bum'],
  }),
  'kb-goblet-squat': squatMove({
    load: [-6, 3], stance: { out: 18, toe: 24 }, view: 38,
    stops: [
      { y: 'top', lean: 1, say: 'Hold a kettlebell by the sides of its handle, close to your chest, the ball hanging below. Feet shoulder width, toes out a little.' },
      { y: 36, lean: 27, say: 'Sit down between your knees with your elbows inside them, until your hips are just below your knees. Then push the floor away and stand.' },
    ],
    arms: p => cupped(p, [-9, 16.5], 6.5),
    kit: b => kettlebell(b.grip, at([0, 0, 0], [b.top[0], -1], [b.top[1], 0.12]), 9),
    breathe: 'Breathe in as you sit down, out as you stand up.',
    cue: 'Keep your elbows down and the handle at chest height all the way.',
    tips: ['Stay tall, do not let the weight pull your chest down', 'Keep both heels on the floor', 'You should feel it in the fronts of your thighs and your bum'],
  }),
  'db-squat': squatMove({
    load: [-2.5, 0], stance: { out: 12, toe: 12 }, view: 30,
    stops: [
      { y: 'top', lean: 2, say: 'Stand with a dumbbell in each hand, arms hanging straight by your sides, palms facing in. Feet about hip width apart.' },
      { y: 44, lean: 38, say: 'Sit down and back until your thighs are nearly level, the dumbbells dropping straight down beside your ankles. Then push up to stand.' },
    ],
    arms: () => HANG,
    kit: b => dbsAlong(b, X),
    breathe: 'Breathe in as you sit down, out as you stand up.',
    cue: 'Your arms are just hooks. The weights travel straight up and down beside you.',
    tips: ['Keep your chest up and your back flat', 'Heels down, knees over your toes', 'You should feel it in the fronts of your thighs and your bum'],
  }),
  'db-front-squat': squatMove({
    load: [-1, 5], stance: { out: 17, toe: 20 }, view: 36,
    stops: [
      { y: 'top', lean: 2, say: 'Lift two dumbbells so one end of each rests on the front of each shoulder. Palms face each other, elbows point forward, feet shoulder width.' },
      { y: 37, lean: 25, say: 'Sit straight down with your elbows still pointing forward, until your hips are just below your knees. Then stand straight back up.' },
    ],
    arms: dbRack,
    kit: b => dbsAlong(b, at([0, 0, 0], [b.top[1], 1], [b.top[0], -0.15])),
    breathe: 'Breathe in as you sit down, out as you stand up.',
    cue: 'Keep your elbows up. If they drop, the dumbbells slide and your back rounds.',
    tips: ['Swing the dumbbells up from your thighs one at a time', 'Let your shoulders carry the weight, not your arms', 'You should feel it in the fronts of your thighs'],
  }),
  'kb-front-squat': squatMove({
    load: [-3, 6], stance: { out: 18, toe: 22 }, view: 44,
    stops: [
      { y: 'top', lean: 1, say: 'Bring two kettlebells up to your chest: fists under your chin, elbows tucked in, the balls resting on the outsides of your forearms. Feet shoulder width.' },
      { y: 37, lean: 24, say: 'Sit down between your heels, elbows staying close to your ribs, until your hips are just below your knees. Then stand up tall.' },
    ],
    arms: kbRack,
    kit: kbsHeld,
    breathe: 'Breathe in as you sit down, out as you stand up.',
    cue: 'Keep your wrists straight and the weights close. If they drift forward, they pull you over.',
    tips: ['Use your legs to help swing each one up to your chest', 'Knees out over your toes, heels down', 'You should feel it in your thighs, with your belly working hard'],
  }),
  'sumo-squat': squatMove({
    load: [-2.5, 0], stance: { out: 38, toe: 45 }, over: 4, view: 62, arrows: ['hands'],
    stops: [
      { y: 'top', lean: 2, say: 'Stand with your feet much wider than your shoulders, toes turned well out. Hang one dumbbell upright from both hands, cupped under its top end.' },
      { y: 46, lean: 17, say: 'Sit straight down, knees going out over your toes, until your thighs are level. Then squeeze your bum and stand up.' },
    ],
    arms: p => {
      const a = alone(p).armR.a;
      return { to: [a[0] + 5, a[1] - 54.5, 4.5], bend: [-0.4, 0, 1] };
    },
    kit: b => uprightDumbbell(b.grip),
    breathe: 'Breathe in as you sit down, out as you stand up.',
    cue: 'Keep your body upright and push your knees out. The weight drops straight down between your feet.',
    tips: ['Keep your arms long and loose, your legs do the lifting', 'If the weight touches the floor, stand on two low steps', 'You should feel it in your inner thighs and your bum'],
  }),
  'belt-squat': (() => {
    const stance: Stance = { out: 21, toe: 24, high: 22 };
    const pose = (y: number | 'top', lean: number, say: string): Step => {
      const p = squat(y, lean, [-14, 0], stance, 4);
      return { ...p, say, arms: { to: [47, 126, 20], bend: [-0.3, -1, 0.7] } };
    };
    return {
      view: 30, arrows: ['hips'],
      steps: [
        pose('top', 2, 'Put the belt round your hips and clip it to the arm between your feet. Stand up tall on the platforms, hold the bar, and let the machine\'s catch go.'),
        pose(60, 26, 'Sit down until your thighs are level, letting the belt pull straight down from your hips. Then stand up tall.'),
      ],
      kit: (b: Body) => {
        // The part of the belt round the front and the near side; the rest is behind the body.
        const ring = [-55, -30, 0, 30, 60, 90, 115].map(w => at(b.hips, [b.low[1], 10.5 * Math.cos(rad(w))], [b.low[2], 17.5 * Math.sin(rad(w))], [b.low[0], 4 - 5 * Math.cos(rad(w))]));
        const buckle = at(b.hips, [b.low[1], 11], [b.low[0], -2]);
        const hook: V3 = [6, b.hips[1] - 41, 0];
        const pivot: V3 = [70, 42, 0];
        const d = unit(sub(hook, pivot));
        const end = at(hook, [d, 26]);
        return [
          step(8, 22, 58, 20, 21, -30), step(8, 22, 58, 20, -21, -30),
          { t: 'wire' as const, pts: ring, r: 2, bias: 14 },
          wire([buckle, hook], 1.1, 6),
          post(pivot, at(pivot, [d, 40]), 2.4), post(at(pivot, [d, 40]), end, 2.4, -20),
          disc(at(end, [Z, 6]), Z, 11, 4, -20), disc(at(end, [Z, -6]), Z, 11, 4, -20),
          ...[1, -1].map(k => post([58, 0, 30 * k], [50, 126, 30 * k], 2.4)),
          rod([49, 126, -32], [49, 126, 0], 1.6), rod([49, 126, 0], [49, 126, 32], 1.6),
        ];
      },
      breathe: 'Breathe in as you sit down, out as you stand up.',
      cue: 'The weight hangs from your hips, so nothing presses on your back. Hold the bar only for balance.',
      tips: ['Keep the belt low on your hips, not round your waist', 'Put the catch back on before you unclip the belt', 'You should feel it in your thighs and bum, not your back'],
    } satisfies Move;
  })(),
  'band-squat': squatMove({
    load: [-6, 2], stance: { out: 17, toe: 18 }, view: 36,
    stops: [
      { y: 'top', lean: 2, say: 'Stand on one end of a long loop band, feet shoulder width. Bring the other end up over your shoulders and hold it at your chest.' },
      { y: 39, lean: 32, say: 'Sit down until your hips are level with your knees, the band going slacker. Then stand up against it as it tightens.' },
    ],
    arms: p => ({ to: onTrunk(p, [-9, 13], 21), bend: along(p, -1, -0.2, 0.35) }),
    kit: b => {
      const side = (a: Body['armR'], k: number): Solid[] => [
        band([[MIDFOOT + 1, 1.6, 23 * k], a.c], k * 6),
        band([a.c, at(b.neck, [b.top[0], -3], [b.top[1], 8], [b.top[2], 15 * k]), at(b.neck, [b.top[0], 3], [b.top[1], 1], [b.top[2], 12 * k]), at(b.neck, [b.top[0], 1], [b.top[1], -8], [b.top[2], 7 * k])], 8),
      ];
      return [
        ...side(b.armR, 1), ...side(b.armL, -1),
        band([[MIDFOOT + 1, 1.4, -23], [MIDFOOT + 1, 1.4, 23]], -30),
        band([at(b.neck, [b.top[0], 1], [b.top[1], -8], [b.top[2], 7]), at(b.neck, [b.top[0], 1], [b.top[1], -8], [b.top[2], -7])]),
      ];
    },
    breathe: 'Breathe in as you sit down, out as you stand up.',
    cue: 'The band pulls hardest at the top, so finish every rep standing fully upright.',
    tips: ['Stand on the middle of the band so both sides pull the same', 'Go down slowly, do not let the band drop you', 'You should feel it in the fronts of your thighs and your bum'],
  }),
  'spanish-squat': (() => {
    const s: Stance = { out: 15, toe: 10 };
    const arms: Limb = { upper: [80, 0], lower: [86, -6], open: true };
    return {
      view: 26, arrows: ['hips'],
      steps: [
        {
          hips: [-3, 91.5], lean: 0, curl: -5, legs: legTo([-3, 91.5], s), arms: { upper: [40, 2], lower: [60, -4], open: true },
          say: 'Face a solid post with a strong band looped round it at knee height. Step both legs in so it sits behind your knees, and walk back until it is tight.',
        },
        {
          hips: [-40, 52], lean: 9, curl: -5, legs: legTo([-40, 52], s), arms,
          say: 'Sit straight back until your thighs are level, shins upright, body tall, the band holding you. Hold for about 30 seconds, then stand up.',
        },
      ],
      kit: (b: Body) => {
        const far: V3 = [88, 46, 0];
        const k = (l: Body['legR'], side: number, out: number, back: number): V3 => [l.b[0] - back, l.b[1] - 4, l.b[2] + out * side];
        return [
          post([92, 0, 0], [92, 150, 0], 3.4), post([74, 2.4, 0], [110, 2.4, 0], 2.2), post([92, 2.4, -18], [92, 2.4, 18], 2.2),
          band([k(b.legR, 1, 6.5, -2), [far[0] + 7, far[1], 4]], 4), band([k(b.legL, -1, 6.5, -2), [far[0] + 7, far[1], -4]], -4),
          band([k(b.legR, 1, 6.5, -2), k(b.legR, 1, 3, 7), k(b.legL, -1, 3, 7), k(b.legL, -1, 6.5, -2)], -14),
        ];
      },
      breathe: 'Breathe in as you sit back, then keep breathing slowly while you hold.',
      cue: 'Your shins stay upright and your knees stay still. Only your hips go back and down.',
      tips: ['Check the post and band are solid before you lean back', 'Keep your body tall, not folded forward', 'You should feel a deep burn in the fronts of your thighs'],
    } satisfies Move;
  })(),
  'wall-sit': {
    view: 34, arrows: ['hips'],
    steps: [
      {
        say: 'Lean your back flat against a wall and walk your feet about two foot lengths out, hip width apart.',
        hips: [0, 80.5], lean: 0, legs: legTo([0, 80.5], { out: 12, toe: 6, x: 42 }), arms: { upper: [0, 8], lower: [4, 5], open: true },
      },
      {
        say: 'Slide down until your thighs are level and your knees are right above your ankles. Hold for 20 to 40 seconds, then push back up the wall.',
        hips: [0, 50], lean: 0, legs: legTo([0, 50], { out: 12, toe: 6, x: 42 }), arms: { upper: [0, 8], lower: [4, 5], open: true },
      },
    ],
    kit: () => [wall(-13.5, 164, 80)],
    breathe: 'Keep breathing slowly the whole time. Do not hold your breath.',
    cue: 'Keep your hands off your thighs. Let your legs do all of it.',
    tips: ['Press your whole back into the wall', 'Too hard? Stop a little higher up the wall and hold there', 'You should feel a steady burn in the fronts of your thighs'],
  },
  'deep-squat-hold': squatMove({
    load: [-8, 2], stance: { out: 21, toe: 30 }, view: 60, arrows: [],
    stops: [
      { y: 'top', lean: 1, say: 'Stand with your feet a little wider than your shoulders, toes turned out, hands together in front of your chest.' },
      { y: 25, lean: 34, say: 'Sink as low as you can with your heels down, elbows inside your knees. Gently press your knees out and stay there for 30 seconds.' },
    ],
    arms: (p, i) => ({ to: onTrunk(p, i ? [-10, 18] : [-10, 17], 2.5), bend: along(p, -1, 0, 0.9), open: true, fingers: [170, 0] }),
    breathe: 'Breathe slowly through your nose and sink a little lower with each breath out.',
    cue: 'Heels stay flat. If they lift, put a folded towel under them or hold on to something.',
    tips: ['Lift your chest and make your back long', 'Come out by putting your hands down or standing straight up', 'You should feel a stretch in your hips, ankles and inner thighs'],
  }),
  'sissy-squat': (() => {
    // Knees, hips and shoulders in one line, leaning back from the balls of the feet.
    const pose = (heel: number, shin: number, back: number, say?: string): Step => {
      const a = heelUp(0, 12, heel);
      const hips: [number, number] = [a.to[0] + 42 * Math.sin(rad(shin)) - 43 * Math.sin(rad(back)), a.to[1] + 42 * Math.cos(rad(shin)) + 43 * Math.cos(rad(back))];
      return {
        hips, lean: -back, nod: back * 0.35, say,
        legs: { to: a.to, toes: [90 - heel, 4], bend: [1, 0.4, 0.05] },
        arms: { l: { to: [26, 108, 30], bend: [-0.2, -1, 0.4] }, r: { to: onTrunk({ hips, lean: -back }, [-14, 11], 3), bend: along({ hips, lean: -back }, -1, 0, 0.7), open: true, fingers: [150 - back, -65] } },
      };
    };
    return {
      view: 18, arrows: ['knees', 'hips'],
      steps: [
        pose(24, 6, 3, 'Stand beside a solid post and hold it with one hand, the other hand on your chest. Feet hip width, up on the balls of your feet.'),
        pose(36, 38, 24),
        pose(50, 64, 46, 'Push your knees forward and down while you lean back, straight from knees to shoulders. Then pull yourself up with your thighs.'),
      ],
      kit: () => [post([26, 0, -30], [26, 165, -30], 2.6), post([10, 2.4, -30], [42, 2.4, -30], 2.2)],
      breathe: 'Breathe in as you lean back and down, out as you come up.',
      cue: 'Do not bend at the hips. Knees, hips and shoulders stay in one straight line.',
      tips: ['Start with small bends and go lower over the weeks', 'Use your hand to help as much as you need', 'You should feel a strong stretch in the fronts of your thighs'],
    } satisfies Move;
  })(),
  'reverse-nordic': (() => {
    const pose = (back: number, say?: string): Step => {
      const knee: V3 = [0, 7, 11];
      const hips: [number, number] = [knee[0] - 43 * Math.sin(rad(back)), knee[1] + Math.sqrt(43 ** 2 - 1.5 ** 2) * Math.cos(rad(back))];
      const p: Trunk = { hips, lean: -back };
      return {
        ...p, nod: back * 0.3, say,
        legs: { to: [-41.9, 8.4, 11], toes: [-94, 0], bend: [1, 0.2, 0] },
        arms: { r: { to: onTrunk(p, [-10, 13], -7), bend: along(p, -1, 0.1, 0.8), open: true, fingers: [170 - back, -40] }, l: { to: onTrunk(p, [-10, 10.5], -7), bend: along(p, -1, 0.1, 0.8), open: true, fingers: [170 - back, -40] } },
      };
    };
    return {
      view: [16, 8], arrows: ['hips'],
      steps: [
        pose(0, 'Kneel upright on a mat, knees hip width apart, tops of your feet flat on the floor. Cross your arms on your chest.'),
        pose(28),
        pose(52, 'Lean back slowly from your knees, straight from knees to head, only as far as you can control. Then pull yourself upright.'),
      ],
      kit: () => [block([-14, 0.6, 0], [1.2, 92, 60], 0, -40)],
      breathe: 'Breathe in as you lean back, out as you come up.',
      cue: 'Squeeze your bum so your hips never bend. Only your knees move.',
      tips: ['A small lean is plenty at first', 'If you get stuck, sit back on your heels and start again', 'You should feel a deep stretch in the fronts of your thighs'],
    } satisfies Move;
  })(),
  'terminal-knee-extension': (() => {
    const left: Limb = { to: [-14, 8, 12], toes: [90, 8], bend: [1, 0.3, 0.1] };
    const bent = heelUp(0, 10, 26);
    const arms: Limb = { to: [2, 96, 24], bend: [-1, 0, 0.8] };
    return {
      view: 26, arrows: ['knees'],
      steps: [
        {
          say: 'Face a post with a band looped round it at knee height. Step one leg in, band behind that knee. Step back until it pulls, then let the knee bend, heel up.',
          hips: [-4, 91], lean: 2, curl: -4, arms, legs: { r: { to: bent.to, toes: [64, 4], bend: [1, 0.2, 0.1] }, l: left },
        },
        {
          say: 'Press that heel down and push the back of your knee into the band until the leg is straight. Hold for a second, let it bend, and swap legs after the set.',
          hips: [-4, 92.75], lean: 0, curl: -4, arms, legs: { r: { to: [0, 8, 10], toes: [90, 4], bend: [1, 0.2, 0.1] }, l: left },
        },
      ],
      kit: (b: Body) => {
        const k = b.legR.b;
        const far: V3 = [80, 50, 6];
        return [
          post([84, 0, 6], [84, 130, 6], 3.2), post([68, 2.4, 6], [100, 2.4, 6], 2.2), post([84, 2.4, -12], [84, 2.4, 24], 2.2),
          band([[k[0] + 1, k[1] - 1, k[2] + 6.5], [far[0] + 7, far[1], far[2] + 4]], 6),
          band([[k[0] + 1, k[1] - 1, k[2] - 6.5], [far[0] + 7, far[1], far[2] - 4]], -4),
          band([[k[0] + 1, k[1] - 1, k[2] + 6.5], [k[0] - 6.5, k[1] - 1, k[2] + 3], [k[0] - 6.5, k[1] - 1, k[2] - 3], [k[0] + 1, k[1] - 1, k[2] - 6.5]], -10),
        ];
      },
      breathe: 'Breathe out as you straighten your knee, in as you let it bend.',
      cue: 'Straighten the knee with your thigh. Do not swing your hips back to do it.',
      tips: ['Squeeze the front of your thigh hard at the end', 'Keep your body still and tall', 'You should feel it just above your kneecap'],
    } satisfies Move;
  })(),
  'jump-squat': (() => {
    const s: Stance = { out: 15, toe: 12 };
    const load: Spot = [-9, 1];
    const low = squat(48, 38, load, s);
    const land = squat(64, 28, load, s);
    const off = heelUp(0, 15, 45);
    const back: Limb = { upper: [-42, 12], lower: [-18, 8] };
    const up: Limb = { upper: [118, 8], lower: [140, 4], open: true };
    return {
      view: 32, loop: 'round', arrows: ['hips'],
      steps: [
        { ...squat('top', 1, load, s), arms: { upper: [0, 8], lower: [10, 5] }, say: 'Stand with your feet about shoulder width apart, arms loose by your sides.' },
        { ...low, arms: back, say: 'Dip quickly into a squat, thighs just above level, swinging your arms back.' },
        { hips: [8, 99.5], lean: 4, curl: -5, arms: up, legs: { to: off.to, toes: [45, 10], bend: [1, 0.2, 0.2] } },
        { hips: [8, 121], lean: 2, curl: -5, arms: up, legs: { to: [4, 37, 13], toes: [30, 8], bend: [1, 0.2, 0.2] }, say: 'Throw your arms up and jump straight off the floor, legs long, toes pointing down.' },
        { ...land, arms: { upper: [30, 12], lower: [70, 0] }, say: 'Land on the balls of your feet, let your heels come down and bend your knees to soak it up. Stand, then go again.' },
      ],
      breathe: 'Breathe in as you dip, out as you jump.',
      cue: 'Land as quietly as you can. If you land with a thud, jump lower.',
      tips: ['Knees over your toes on every landing, never falling inwards', 'Get your balance before you jump again', 'You should feel it in your thighs, bum and calves'],
    } satisfies Move;
  })(),
  thruster: thruster({
    load: FRONT_BAR, more: RACKED, rack: frontRack, wide: 29,
    kit: b => fullBar(b.grip, 16),
    say: [
      'Take the bar from a rack at upper chest height onto the fronts of your shoulders and step back. Elbows high, hands just outside your shoulders, feet shoulder width.',
      'Sit down until your hips are just below your knees, chest up, elbows off your knees.',
      'Stand up fast and let that speed carry the bar overhead until your arms are straight. Lower it to your shoulders. To finish, walk it back into the rack.',
    ],
    breathe: 'Breathe in as you sit down, out as you push the bar overhead.',
    cue: 'It is one movement. Start the press only as your legs finish straightening.',
    tips: ['Move your head back to let the bar pass, then forward under it', 'Heels stay down until the bar leaves your shoulders', 'Rubber plates only. If you miss, push the bar forward, step back'],
  }),
  'db-thruster': thruster({
    load: [-1, 5], rack: dbRack, wide: 21,
    kit: b => dbsAlong(b, at([0, 0, 0], [b.top[1], 1], [b.top[0], -0.1])),
    say: [
      'Lift two dumbbells so one end of each rests on the front of each shoulder, palms facing each other, elbows forward. Feet shoulder width.',
      'Sit down until your hips are just below your knees, dumbbells staying on your shoulders.',
      'Stand up fast and push the dumbbells straight up until your arms are straight. Bring them back to your shoulders and repeat.',
    ],
    breathe: 'Breathe in as you sit down, out as you push the dumbbells up.',
    cue: 'Use the push from your legs. If your arms do it all, you pressed too late.',
    tips: ['Keep your elbows up at the bottom of the squat', 'Finish with your arms beside your ears', 'You should feel it in your thighs and your shoulders'],
  }),
  'kb-thruster': thruster({
    load: [-3, 6], rack: kbRack, wide: 20, arrows: ['hands', 'hips'],
    kit: kbsHeld,
    say: [
      'Bring two kettlebells up to your chest: fists under your chin, elbows tucked in, the balls resting on the outsides of your forearms.',
      'Sit down until your hips are just below your knees, the weights staying tight against you.',
      'Stand up fast and punch both overhead, palms turning forward, until your arms are straight. Lower them to your chest and go again.',
    ],
    breathe: 'Breathe in as you sit down, out as you punch up.',
    cue: 'Turn your hands as you punch, so each ball rolls round your wrist instead of banging it.',
    tips: ['Keep your wrists straight, never bent back', 'Do not lean back as you press', 'You should feel it in your thighs and your shoulders'],
  }),
  'wall-ball': (() => {
    const s: Stance = { out: 17, toe: 20 };
    const load: Spot = [-6, 3];
    const hold = (p: Trunk): Limb => ({ to: onTrunk(p, [-10, 21], 13), bend: along(p, -1, -0.1, 0.3), open: true, fingers: [100, 0] });
    const stand = squat('top', 1, load, s);
    const low = squat(37, 26, load, s);
    const off = heelUp(0, 17, 22);
    const throwing: Pick<Step, 'hips' | 'lean' | 'curl' | 'shrug' | 'legs' | 'nod'> = {
      hips: [7, 98.5], lean: 3, curl: -6, shrug: 3, nod: -18, legs: { to: off.to, toes: [68, 14], bend: [1, 0.2, 0.2] },
    };
    const reach: Limb = { to: [26, 193, 12], bend: [0.2, -0.4, 1], open: true, fingers: [170, 0] };
    return {
      view: [-22, 8], loop: 'round', arrows: ['hands'],
      steps: [
        { ...stand, arms: hold(stand), say: 'Stand an arm\'s length from a wall, holding a soft medicine ball at your chest, elbows under it. Feet shoulder width.' },
        { ...low, arms: hold(low), say: 'Sit down until your hips are just below your knees, ball still at your chest, eyes up at the target.' },
        { ...throwing, arms: reach, say: 'Stand up fast and throw the ball up the wall as your legs straighten, finishing with your arms long.' },
        { ...stand, nod: -18, arms: { to: [26, 188, 14], bend: [0.2, -0.4, 1], open: true, fingers: [170, 0] }, say: 'Aim for a mark well above your head. Keep your hands up, catch the ball and sink straight into the next squat.' },
      ],
      kit: (b: Body, phase: number) => [
        wall(66.5, 252, 90), disc([63.5, TARGET[1], 0], X, 15, 1, -26), ball(ballAt(b, phase), 13),
      ],
      breathe: 'Breathe in as you catch and sit down, out as you throw.',
      cue: 'The throw comes from your legs. Your arms only guide the ball.',
      tips: ['Keep your chest up in the squat so you can see the target', 'Catch it high and let it bring you down', 'You should feel it in your thighs, then in your shoulders'],
    } satisfies Move;
  })(),
  'leg-press': legPress({
    short: 58,
    say: [
      'Sit with your back and bum flat on the pads, feet shoulder width in the middle of the plate. Push it up, then turn the side handles to free it.',
      'Lower the plate until your knees are bent to a right angle, or just past. Then push it away until your legs are nearly straight.',
    ],
    breathe: 'Breathe in as you lower the plate, out as you push it away.',
    cue: 'Stop lowering before your bum or lower back lifts off the pad.',
    tips: ['Never lock your knees hard at the top', 'Turn the handles back to lock the plate before you climb out', 'You should feel it in the fronts of your thighs and your bum'],
  }),
  'single-leg-press': legPress({
    short: 58, single: true, stance: { out: 9, toe: 6 },
    say: [
      'Sit back flat on the pads, one foot in the middle of the plate, the other on the floor. Push it up, then turn the side handles to free it.',
      'Lower slowly until your knee is bent to a right angle, then push until the leg is nearly straight. Do all your reps, then swap legs.',
    ],
    breathe: 'Breathe in as you lower the plate, out as you push it away.',
    cue: 'Keep both sides of your bum on the seat. Do not twist to help the working leg.',
    tips: ['Use less than half of what you press with both legs', 'Knee in line with your toes, never locked hard at the top', 'You should feel it in the front of one thigh and your bum'],
  }),
  'leg-press-calf-raise': legPress({
    short: 58, heels: [-20, 34], stance: { out: 10, toe: 3 },
    say: [
      'Push the plate up with your whole feet and leave the safety catches on. Slide your feet down until only the balls are on the bottom edge, knees nearly straight.',
      'Let the plate push your toes back, then push it away by pointing them as far as you can. Hold for a second, then come back slowly.',
    ],
    breathe: 'Breathe out as you point your toes, in as the plate comes back.',
    cue: 'Only your ankles move. Your knees stay just short of straight the whole time.',
    tips: ['Leave the safety catches on, in case your feet slip', 'Pause at the bottom, no bouncing', 'You should feel a stretch, then a squeeze, in your calves'],
  }),
  'horizontal-leg-press': (() => {
    const at0: [number, number] = [66, 60];
    const s = { out: 14, toe: 10 };
    const pose = (x: number, say: string): Step => {
      const hips: [number, number] = [x, 52];
      return { hips, lean: -26, nod: 5, say, arms: { to: [x + 8, 46, 24], bend: [-1, -0.4, 0.5] }, legs: legOn(hips, mid(at0, s.out), s.toe, 90) };
    };
    return {
      view: [20, 9], arrows: ['hips'],
      steps: [
        pose(13, 'Sit with your back flat on the pad, feet shoulder width on the plate. Slide the seat forward until your knees are bent to a right angle.'),
        pose(-16, 'Push with your whole foot until your legs are nearly straight and the seat slides back. Then return slowly.'),
      ],
      kit: (b: Body) => {
        const x = b.hips[0];
        const face = at0[0] + 8.2;
        return [
          backPad(b, 74), pad([x - 10, 38.6, 0], [x + 17, 41, 0], 6, 38, Y, -8),
          post([x, 35, 0], [x, 18, 0], 3, -8), post([x - 26, 60, 0], [x - 12, 20, 0], 2.4, -14),
          block([x - 2, 15, 0], [5, 40, 30], 0, -8),
          pad([face + 2.5, 34, 0], [face + 2.5, 88, 0], 5, 46, [-1, 0, 0], 2),
          post([face + 7, 62, 0], [face + 22, 62, 0], 2.6), block([face + 32, 56, 0], [104, 18, 40], 0, -4), block([face + 32, 30, 0], [46, 12, 26], 0, -3),
          ...both(k => [post([-52, 10, 13 * k], [face + 30, 10, 13 * k], 2.2, -10), rod([x + 8, 38, 24 * k], [x + 8, 49, 24 * k], 1.5)]),
          post([-52, 2.4, -20], [-52, 2.4, 20], 2.2, -10), post([-52, 10, 0], [-52, 2, 0], 2.2, -10),
        ];
      },
      breathe: 'Breathe out as you push, in as you come back.',
      cue: 'Keep your lower back pressed into the pad, even when your knees are at their most bent.',
      tips: ['On some machines the plate moves and the seat stays still', 'Stop just before your knees lock', 'You should feel it in the fronts of your thighs and your bum'],
    } satisfies Move;
  })(),
  'hack-squat': {
    view: 30, arrows: ['hips'],
    steps: [
      hackPose(82.5, { out: 15, toe: 14 }, 'Lie back on the pad, shoulders tight under the shoulder pads, feet shoulder width in the middle of the plate. Push up and turn the handles to free it.'),
      hackPose(33, { out: 15, toe: 14 }, 'Slide down until your thighs are level with the foot plate. Then push through your whole foot until your legs are nearly straight.'),
    ],
    kit: b => [...sled(b), ...hackFrame(HACK.lean, HACK.tilt, b.legR.tip, at(b.hips, [b.low[1], -20]))],
    breathe: 'Breathe in as you slide down, out as you push up.',
    cue: 'Keep your bum and back against the pad all the way down.',
    tips: ['Heels stay flat on the plate, knees over your toes', 'Turn the handles back to lock it before you step off', 'You should feel it in the fronts of your thighs'],
  },
  'hack-squat-calf-raise': (() => {
    const { lean, tilt } = HACK;
    const { r: d, q: n } = slope(tilt);
    const base: V3 = [34, 20, 0];
    const pose = (deg: number, say: string): Step => {
      const [c, q] = [Math.cos(rad(deg)), Math.sin(rad(deg))];
      const ankle = at(base, [d, 15 - (15 * c - 5 * q)], [n, 3 + 15 * q + 5 * c]);
      // The hips stay on their own line up the rails, a straight leg away from the ankle.
      const line = at(base, [n, 8], [frontOf(lean), -5]);
      const v = sub(line, ankle);
      const u = upOf(lean);
      const k = -dot(v, u) + Math.sqrt(dot(v, u) ** 2 - dot(v, v) + 84.2 ** 2);
      const [x, y] = at(line, [u, k]);
      const p: Trunk = { hips: [x, y], lean };
      return { ...p, nod: 4, say, arms: padArms(p), legs: { to: mid(ankle, 10), toes: [90 + tilt - deg, 4], bend: [1, 0.6, 0.1] } };
    };
    return {
      view: 24, arrows: ['hips'],
      steps: [
        pose(-20, 'Shoulders under the pads, balls of your feet on the plate\'s lower edge. Push up and turn the handles to free it. Legs nearly straight, let your heels sink.'),
        pose(40, 'Push up onto the balls of your feet, heels as high as they go. Hold for a second, then lower slowly.'),
      ],
      kit: (b: Body) => [
        ...sled(b), ...hackFrame(lean, tilt, at([b.legR.tip[0], b.legR.tip[1], 0], [n, 2.6]), at(b.hips, [b.low[1], -20]), 10, 48),
      ],
      breathe: 'Breathe out as you rise, in as your heels sink.',
      cue: 'Keep your knees still. If they bend and straighten, your thighs are doing the work.',
      tips: ['Go low enough to feel a stretch every rep', 'Turn the handles back to lock it before you step off', 'You should feel it in your calves only'],
    } satisfies Move;
  })(),
  'reverse-hack-squat': (() => {
    const slant = 30;
    const tilt = -10;
    const u = upOf(slant);
    const f = frontOf(slant);
    const ankle: [number, number] = [-20, 26];
    const s = { out: 17, toe: 16 };
    // The body keeps the slant of the pad and slides along it with the knees bending underneath.
    const pose = (up: number, say: string): Step => {
      const [x, y] = at(mid(ankle), [u, up], [f, -33.5]);
      const p: Trunk = { hips: [x, y], lean: slant + 1, curl: -5 };
      return { ...p, nod: 0, say, arms: { to: onTrunk(p, [0, 16], 24), bend: along(p, -1, -0.1, 0.7) }, legs: legOn(p.hips, mid(ankle, s.out), s.toe, tilt) };
    };
    return {
      view: -26, arrows: ['hips'],
      steps: [
        pose(75, 'Face the machine, chest on the back pad, shoulders under the shoulder pads, feet shoulder width. Push up and turn the handles to free it.'),
        pose(22, 'Push your hips back and bend your knees, chest staying on the pad, until your thighs are level. Then drive back up.'),
      ],
      kit: (b: Body) => {
        const N = b.neck;
        return [
          pad(at(N, [u, -34], [f, 14]), at(N, [u, 4], [f, 14]), 6, 38, [-f[0], -f[1], 0], -2),
          ...both(k => [
            { t: 'box' as const, c: at(N, [u, 5.5], [f, 1], [Z, 14.5 * k]), size: [5, 24, 11] as V3, axes: [u, f, Z] as [V3, V3, V3], bias: 6 },
            rod(at(N, [u, 5], [f, 11], [Z, 18 * k]), at(b.grip, [Z, 24 * k]), 1.5, 2),
            disc(at(N, [u, -20], [f, 27], [Z, 36 * k]), Z, 15, 4, -4), disc(at(N, [u, -20], [f, 27], [Z, 41 * k]), Z, 15, 4, -4),
          ]),
          ...hackFrame(slant, tilt, b.legR.tip, at(N, [f, 25]), -16, 28),
        ];
      },
      breathe: 'Breathe in as you sit back, out as you push up.',
      cue: 'Your hips go back and your chest stays put. Keep your back flat the whole way.',
      tips: ['Heels stay flat, push through your whole foot', 'Turn the handles back to lock it before you step off', 'You should feel it in your bum and thighs'],
    } satisfies Move;
  })(),
  'v-squat': leverSquat({
    pivot: [-108, 100], swing: 27, hips: [1, 105.5], lean: -5, ankle: [6, 22], tilt: 10, stance: { out: 22, toe: 26 }, view: 28,
    say: [
      'Stand with your back on the pad and shoulders under the shoulder pads. Feet wider than your shoulders, toes out. Push up and free the catch.',
      'Sit down and back as the arm swings, until your thighs are level. Then push through your whole foot until your legs are nearly straight.',
    ],
    breathe: 'Breathe in as you go down, out as you push up.',
    cue: 'Let the machine tip you forward a little on the way down, but keep your back against the pad.',
    tips: ['Push your knees out over your toes, heels flat', 'Put the catch back on before you step out', 'You should feel it in the fronts of your thighs and your bum'],
  }),
  'pendulum-squat': leverSquat({
    pivot: [-112, 108], swing: 30, hips: [-5, 107], lean: -20, ankle: [10, 25], tilt: 24, stance: { out: 14, toe: 12 }, counter: true, view: 26,
    say: [
      'Lean back on the pad with your shoulders tight under the shoulder pads, feet shoulder width on the plate. Push up and free the catch.',
      'Let the arm swing you down and back, as deep as you can with your heels flat. Then push until your legs are nearly straight.',
    ],
    breathe: 'Breathe in as you swing down, out as you push up.',
    cue: 'Go slowly and go deep. Stop when your heels or your lower back want to lift.',
    tips: ['Keep your bum and back pressed into the pad', 'Put the catch back on before you step out', 'You should feel it in the fronts of your thighs'],
  }),
  'leg-extension': legExtension({
    say: [
      'Slide the back pad until your knees meet the edge of the seat. Set the round pad on the fronts of your ankles, then hold the side handles.',
      'Straighten your knees until your legs are level, toes up. Squeeze for a second, then lower slowly for a count of three.',
    ],
    breathe: 'Breathe out as you straighten your legs, in as you lower them.',
    cue: 'Line your knees up with the point the machine\'s arm turns on.',
    tips: ['Keep your bum on the seat and your back on the pad', 'Move smoothly both ways, no kicking', 'You should feel it only in the fronts of your thighs'],
  }),
  'single-leg-extension': legExtension({
    single: true,
    say: [
      'Set the back pad so your knees meet the edge of the seat and the round pad sits on the fronts of your ankles. Pick a light weight and hold the handles.',
      'Straighten one leg until it is level and leave the other hanging. Squeeze, lower slowly, finish the set, then swap legs.',
    ],
    breathe: 'Breathe out as you straighten your leg, in as you lower it.',
    cue: 'Keep both hips square on the seat. Do not roll towards the working leg.',
    tips: ['Start with your weaker leg and match its reps with the other', 'Keep the resting leg loose, not helping', 'You should feel it only in the front of one thigh'],
  }),
  'standing-calf-raise': calfRaise({
    high: 14, view: -26,
    say: [
      'Set the pads just below shoulder height. Stand under them, balls of your feet on the block, legs straight, and let your heels sink below the edge.',
      'Push up as high as you can onto the balls of your feet. Hold for a second, then lower slowly until you feel a stretch.',
    ],
    arms: p => ({ to: onTrunk(p, [-4, 21], 19), bend: along(p, -1, -0.2, 0.5) }),
    kit: b => {
      const y = b.neck[1];
      return [
        ...shoulderPads(b),
        ...both(k => [
          post([17, y + 5, 15 * k], [54, y + 5, 15 * k], 2.4, 2), rod([31, y + 5, 19 * k], [31, y - 8, 19 * k], 1.5, 2),
          post([58, 0, 17 * k], [58, 205, 17 * k], 2.6, -4),
        ]),
        post([58, 205, -17], [58, 205, 17], 2.6, -4), block([60, 42, 0], [66, 12, 26], 0, -6), post([14, 2.4, 0], [74, 2.4, 0], 2.4, -24),
        wire([[56, y + 5, 0], [56, 200, 0]], 0.7, -5), post([54, y + 5, -15], [54, y + 5, 15], 2.4, -2),
      ];
    },
    breathe: 'Breathe out as you rise, in as your heels sink.',
    cue: 'Go slowly and use the full range. Small bouncy reps do very little.',
    tips: ['Knees straight but not locked, and never bending to help', 'Press through your big toes so your ankles do not roll out', 'You should feel a stretch, then a squeeze, in your calves'],
  }),
  'bb-calf-raise': calfRaise({
    high: 5, angles: [-15, 40], lean: 6, over: 8, view: -28,
    say: [
      'First put a low block or two plates inside the rack, where you will stand. Take the bar onto your upper back, balls of your feet on the block, heels on the floor.',
      'Rise as high as you can onto the balls of your feet. Hold for a second, then lower your heels slowly to the floor.',
    ],
    arms: p => ({ to: onTrunk(p, MID_BAR, 35), bend: along(p, -1, -0.4, 0.1) }),
    kit: b => fullBar(b.grip, 15),
    breathe: 'Breathe out as you rise, in as your heels go down.',
    cue: 'Go straight up, not forwards. The bar should rise in a straight line.',
    tips: ['Stay inside the rack in case you lose your balance', 'Keep your knees straight and your body tall', 'You should feel it in your calves only'],
  }),
  'smith-calf-raise': calfRaise({
    high: 12, lean: 7, view: -28,
    say: [
      'Put a block under the bar. Bar across your upper back, balls of your feet on the block, turn the bar to unhook it, then let your heels sink.',
      'Rise as high as you can onto the balls of your feet. Hold for a second, then lower slowly below the edge again.',
    ],
    arms: p => ({ to: onTrunk(p, MID_BAR, 35), bend: along(p, -1, -0.4, 0.1) }),
    kit: b => [...fullBar(b.grip, 15), ...smithRails(b.grip[0], 200, 60)],
    breathe: 'Breathe out as you rise, in as your heels sink.',
    cue: 'The rails keep you balanced, so put all your effort into height and a slow way down.',
    tips: ['Turn the bar back onto a hook before you step off', 'Keep your knees straight, only your ankles move', 'You should feel a stretch, then a squeeze, in your calves'],
  }),
  'db-calf-raise': calfRaise({
    high: 14, view: -26,
    say: [
      'Hold a dumbbell in each hand by your sides. Stand with the balls of your feet on a step and let your heels sink below it.',
      'Rise as high as you can onto the balls of your feet. Hold for a second, then lower slowly until you feel a stretch.',
    ],
    arms: () => ({ upper: [1, 8], lower: [2, 5] }),
    kit: b => dbsAlong(b, X),
    breathe: 'Breathe out as you rise, in as your heels sink.',
    cue: 'Keep your arms still. If you shrug or swing, the weights are too heavy.',
    tips: ['Look at one spot ahead to keep your balance', 'Keep your knees straight, only your ankles move', 'You should feel a stretch, then a squeeze, in your calves'],
  }),
  'kb-calf-raise': calfRaise({
    high: 14, out: 10, view: -32,
    say: [
      'Hold a kettlebell in each hand, arms straight, hanging beside your thighs. Balls of your feet on a step, heels low.',
      'Push up through your big toes until your heels are as high as they go. Pause at the top, then sink slowly back down.',
    ],
    arms: () => ({ upper: [1, 10], lower: [2, 7] }),
    kit: b => [...kettlebell(b.armR.c, [0, -1, 0], 8.5, X), ...kettlebell(b.armL.c, [0, -1, 0], 8.5, X)],
    breathe: 'Breathe out as you rise, in as your heels sink.',
    cue: 'Let the kettlebells hang still. The only thing moving is your ankles.',
    tips: ['Stand tall with your shoulders back and knees straight', 'Take about three seconds to lower', 'You should feel a stretch, then a squeeze, in your calves'],
  }),
  'bodyweight-calf-raise': calfRaise({
    high: 0, angles: [0, 42], over: 8, view: -28,
    say: [
      'Stand facing a wall with your feet hip width apart, legs straight. Rest your fingertips on the wall for balance.',
      'Push through the balls of your feet and lift your heels as high as you can. Hold for a second, then lower slowly to the floor.',
    ],
    arms: () => ({ to: [55, 128, 17], bend: [-0.2, -1, 0.3], open: true, fingers: [172, 0] }),
    kit: () => [wall(60, 190, 90)],
    breathe: 'Breathe out as you rise, in as your heels go down.',
    cue: 'Rise straight up. Do not lean into the wall or push with your hands.',
    tips: ['Press through your big toes so your ankles do not roll out', 'When this gets easy, use a step or one leg', 'You should feel a squeeze in your calves at the top'],
  }),
  'single-leg-calf-raise': calfRaise({
    high: 16, single: true, view: -26,
    say: [
      'Stand on one foot with the ball of it on the edge of a step, other foot tucked behind. Hold on to something and let the heel sink.',
      'Push up as high as you can on that one foot. Hold for a second, lower slowly, finish your reps, then swap legs.',
    ],
    arms: () => ({ l: { upper: [-4, 9], lower: [8, 6], open: true }, r: steadyHand(14) }),
    kit: () => steadyPost(14),
    breathe: 'Breathe out as you rise, in as your heel sinks.',
    cue: 'Your hand is only for balance. Do not pull yourself up with it.',
    tips: ['Keep the standing knee straight', 'Keep your hips level, not tipping to one side', 'You should feel a deep stretch, then a squeeze, in one calf'],
  }),
  'single-leg-db-calf-raise': calfRaise({
    high: 16, single: true, view: -26,
    say: [
      'Stand on one foot on the edge of a step, dumbbell in the hand on that side. Hold on with your other hand and let your heel sink.',
      'Push up as high as you can on that one foot. Hold for a second and lower slowly. After the set, swap legs and swap the dumbbell over.',
    ],
    arms: () => ({ r: { upper: [1, 9], lower: [2, 6] }, l: steadyHand(8) }),
    kit: b => [...steadyPost(-8), ...dumbbell(b.armR.c, X)],
    breathe: 'Breathe out as you rise, in as your heel sinks.',
    cue: 'Stay straight up and down. Do not lean towards the dumbbell.',
    tips: ['Your free hand only steadies you, it does not pull', 'Keep the standing knee straight', 'You should feel a deep stretch, then a squeeze, in one calf'],
  }),
  'donkey-calf-raise': (() => {
    const shoulder: V3 = [62, 118, 0];
    const pose = (deg: number, say: string): Step => {
      const a = heelUp(0, 9, deg, 14);
      const x = 9;
      const y = a.to[1] + Math.sqrt(84.2 ** 2 - (x - a.to[0]) ** 2);
      const p0 = alone({ hips: [0, 0], lean: 90 }).armR.a;
      const span = Math.hypot(p0[0], p0[1]);
      // The shoulders stay put on the arm pad while the hips ride up.
      const drop = Math.asin((shoulder[1] - y) / span);
      const lean = 90 - (drop * 180) / Math.PI;
      const hips: [number, number] = [shoulder[0] - Math.cos(drop) * span, y];
      return {
        hips, lean, curl: -3, nod: -12, say,
        arms: { to: [shoulder[0] + 26, 92, 13], bend: [-0.3, -1, 0.2] },
        legs: { to: a.to, toes: [90 - deg, 4], bend: [1, 0.2, 0.1] },
      };
    };
    return {
      view: [-22, 8], arrows: ['hips'],
      steps: [
        pose(-18, 'Bend over with your forearms on the front pad and the machine\'s other pad on top of your hips. Balls of your feet on the block, heels low.'),
        pose(40, 'Push up onto the balls of your feet and lift your hips straight up. Hold for a second, then sink slowly into a stretch.'),
      ],
      kit: (b: Body) => {
        const rest = at(b.hips, [b.low[1], -13], [b.low[0], 3]);
        const hinge: V3 = [96, 150, 0];
        return [
          calfBlock(14),
          pad([shoulder[0] - 8, 84.5, 0], [shoulder[0] + 34, 84.5, 0], 6, 46, Y, -6), post([shoulder[0] + 14, 81, 0], [shoulder[0] + 14, 3, 0], 3, -8),
          rod([shoulder[0] + 26, 88, 0], [shoulder[0] + 26, 92, 13], 1.5), rod([shoulder[0] + 26, 88, 0], [shoulder[0] + 26, 92, -13], 1.5),
          { t: 'box' as const, c: rest, size: [16, 6, 34] as V3, axes: b.low, bias: 4 },
          ...both(k => [post(at(rest, [Z, 20 * k], [Y, 3]), mid(hinge, 20 * k), 2.2, k * 4), post(mid(hinge, 24 * k), [96, 2, 24 * k], 2.6, k * 2)]),
          post(at(rest, [Z, -20], [Y, 4]), at(rest, [Z, 20], [Y, 4]), 2, 5),
          post([10, 2.4, 0], [112, 2.4, 0], 2.4, -24), block([96, 40, 0], [70, 12, 30], 0, -8),
        ];
      },
      breathe: 'Breathe out as you rise, in as your heels sink.',
      cue: 'Keep your legs straight. Bending your knees takes the work away from your calves.',
      tips: ['Keep your back flat, not rounded', 'Pause at the top and at the bottom', 'You should feel a long stretch from your heels to your knees'],
    } satisfies Move;
  })(),
  'seated-calf-raise': (() => {
    const pose = (deg: number, say: string): Step => ({
      hips: [0, 57], lean: 4, curl: -5, nod: 2, say,
      arms: { to: [52, 78 + (deg > 0 ? 12 : 0), 9], bend: [-0.4, -1, 0.4] },
      legs: { to: heelUp(38, 11, deg, 14).to, toes: [90 - deg, 4], bend: [0.6, 1, 0] },
    });
    return {
      view: [-30, 9], arrows: ['knees'],
      steps: [
        pose(-16, 'Set the pad to rest snugly on your thighs, just above your knees. Balls of your feet on the block, lift the pad to free the catch, heels low.'),
        pose(30, 'Push up onto the balls of your feet so your knees lift the pad. Hold for a second, then lower slowly into a stretch.'),
      ],
      kit: (b: Body) => {
        const k = mix3(b.legR.b, b.legL.b, 0.5);
        const top = at(k, [X, -7], [Y, 10]);
        const hinge: V3 = [84, 62, 0];
        return [
          step(66, 14, 38, 50, 0, -20), pad([-16, 43, 0], [16, 43, 0], 6, 34, Y, -8), post([0, 40, 0], [0, 3, 0], 3, -10), post([-16, 2.4, 0], [104, 2.4, 0], 2.4, -26),
          pad(at(top, [X, -7]), at(top, [X, 7]), 7, 46, Y, 3),
          post(at(top, [Y, 2]), hinge, 2.6), post(hinge, [84, 3, 0], 3, -4),
          rod(at(top, [X, 4], [Y, 3], [Z, 9]), at(b.armR.c, [Y, 5]), 1.5), rod(at(top, [X, 4], [Y, 3], [Z, -9]), at(b.armL.c, [Y, 5]), 1.5),
          disc(at(mix3(top, hinge, 0.62), [Z, 11]), Z, 13, 4), disc(at(mix3(top, hinge, 0.62), [Z, -11]), Z, 13, 4),
        ];
      },
      breathe: 'Breathe out as you push up, in as your heels sink.',
      cue: 'Go slowly and pause low. Let your heels drop below your toes every rep.',
      tips: ['Sit tall, hands only steadying the pad', 'Put the catch back on before you take your feet away', 'You should feel it low in your calves, near your heels'],
    } satisfies Move;
  })(),
  'seated-db-calf-raise': (() => {
    const pose = (deg: number, say: string): Step => {
      const a = heelUp(38, 11, deg, 10);
      const hips: [number, number] = [0, 55];
      const legs: Limb = { to: a.to, toes: [90 - deg, 4], bend: [0.6, 1, 0] };
      const knee = solve({ hips, arms: {}, legs }).legR.b;
      return { hips, lean: 8, curl: -5, nod: 2, say, legs, arms: { to: [knee[0] - 9, knee[1] + 21, 12], bend: [-0.6, -1, 0.5] } };
    };
    return {
      view: [-30, 9], arrows: ['knees'],
      steps: [
        pose(-16, 'Sit on a bench with a dumbbell stood upright on each thigh, just above the knee. Balls of your feet on a step, heels low.'),
        pose(30, 'Push up onto the balls of your feet so your knees lift the dumbbells. Hold for a second, then lower slowly.'),
      ],
      kit: (b: Body) => [
        step(66, 10, 38, 50, 0, -20), pad([-46, 42, 0], [18, 42, 0], 6, 30, Y, -8), post([-36, 39, 0], [-36, 3, 0], 2.4, -10), post([8, 39, 0], [8, 3, 0], 2.4, -10),
        post([-36, 2.4, -17], [-36, 2.4, 17], 2, -10), post([8, 2.4, -17], [8, 2.4, 17], 2, -10),
        ...dumbbell(b.armR.c, Y, 6), ...dumbbell(b.armL.c, Y, 6),
      ],
      breathe: 'Breathe out as you push up, in as your heels sink.',
      cue: 'Your hands only stop the dumbbells sliding. Your calves do the lifting.',
      tips: ['Put a folded towel under the dumbbells if they dig in', 'Pause at the top, then take your time coming down', 'You should feel it low in your calves, near your heels'],
    } satisfies Move;
  })(),
  'tibialis-raise': (() => {
    const pose = (up: number, say: string): Step => ({
      hips: [0, 8 + Math.sqrt(84.3 ** 2 - 34 ** 2)], lean: 0, say,
      arms: { upper: [0, 9], lower: [6, 6], open: true },
      legs: { to: [34, 8, 10], toes: [90 + up, 4], bend: [1, 0.4, 0] },
    });
    return {
      view: [24, 8], arrows: ['toes'], works: { zone: 'shins', name: 'Shins' },
      steps: [
        pose(0, 'Lean your bum and back against a wall, feet hip width apart and a big step out in front. Legs straight, feet flat.'),
        pose(38, 'Pull your toes up towards your shins as far as they go, heels staying on the floor. Hold for a second, then lower slowly.'),
      ],
      kit: () => [wall(-13.5, 164, 80)],
      breathe: 'Breathe out as you lift your toes, in as you lower them.',
      cue: 'Keep your knees straight and your heels down. Only the fronts of your feet move.',
      tips: ['Move your feet further from the wall to make it harder', 'Lower your feet slowly, do not let them slap down', 'You should feel it in the fronts of your shins'],
    } satisfies Move;
  })(),
};
