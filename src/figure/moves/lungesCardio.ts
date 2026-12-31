import { Body, Limb, Pair, Pose, solve } from '../body';
import {
  ball, barbell, block, disc, dumbbell, pad, post, rod, smithRails, Solid, step, wire,
} from '../kit';
import { foot, heelUp, Move, Step } from '../move';
import { add, at, cross, mix3, square, sub, unit, V3 } from '../vec';

// ─── Shared bits ────────────────────────────────────────────────────────────

const X: V3 = [1, 0, 0];
const Y: V3 = [0, 1, 0];
const Z: V3 = [0, 0, 1];

/** A place for a left hand, foot or bend, given as it is in the room (right is +). */
const left = (x: number, y: number, z: number): V3 => [x, y, -z];

/** What an exercise says: one line for each step that has words, the line that matters most, and the checks. */
interface Words { says: string[]; cue: string; tips: string[]; breathe: string }

type Bare = Omit<Step, 'arms'>;
/** A lifted chest and level eyes, for anyone on their feet. */
const proud = <T extends object>(p: T): T => ({ curl: -6, nod: 4, ...p });

/** The same position with left and right swapped: the other half of a stride. */
function swap<T extends Pose>(p: T): T {
  const flip = (q: Pair): Pair => ('r' in q ? { r: q.l, l: q.r } : q);
  const n = (v?: number) => (v === undefined ? undefined : -v);
  return {
    ...p,
    hips: [p.hips[0], p.hips[1], -(p.hips[2] ?? 0)],
    twist: n(p.twist), tip: n(p.tip), side: n(p.side), turn: n(p.turn), look: n(p.look),
    arms: flip(p.arms), legs: flip(p.legs),
  };
}

/** Puts getting ready in front of a move. It plays once; every rep or cycle starts after it, with the equipment counting from there. */
const after = (first: Step[], m: Move, kit: Move['kit'] = m.kit): Move => ({
  ...m, rep: first.length, steps: [...first, ...m.steps],
  kit: (b, t) => (t < first.length ? kit?.(b, t) : m.kit?.(b, t - first.length)) ?? [],
});
/** The same, with the machine standing still at its first position until someone is on it. */
const aboard = (first: Step[], m: Move): Move => {
  const still = m.kit!(solve(m.steps[0]), 0);
  return after(first, m, () => still);
};
/** The words for getting ready, and the words for the rest. */
const split = (w: Words, n = 1): [string[], Words] => [w.says.slice(0, n), { ...w, says: w.says.slice(n) }];

// ─── What is held ───────────────────────────────────────────────────────────

/** Arms hanging with a dumbbell in each hand, palms facing in. */
const HANG: Limb = { upper: [0, 7], lower: [3, 5] };
const twoDumbbells = (b: Body): Solid[] => [...dumbbell(b.armR.c, X), ...dumbbell(b.armL.c, X)];

/** Where a bar across the upper back sits. */
const backBar = (b: Body): V3 => at(b.neck, [b.top[1], -9], [b.top[0], -3]);

type Hold = 'dumbbells' | 'bar';
/** Finishes a pose with the arms holding the weight. */
const hold = (h: Hold) => (q: Bare): Step => {
  const p = proud(q);
  if (h === 'dumbbells') return { ...p, arms: HANG };
  const c = backBar(solve({ ...p, arms: {} }));
  return { ...p, arms: { to: [c[0], c[1], 34], bend: [-0.5, -1, 0.1] } };
};
const held = (h: Hold) => (b: Body): Solid[] => (h === 'bar' ? barbell(backBar(b), { plate: 15 }) : twoDumbbells(b));

/** A rack's two posts and hooks, holding a bar that lies at c. */
const rackAt = ([x, y]: V3): Solid[] => [1, -1].flatMap(s => [
  post([x + 9, 0, 50 * s], [x + 9, 168, 50 * s], 2.4, -2), post([x - 12, 2.4, 50 * s], [x + 26, 2.4, 50 * s], 2.2, -4),
  rod([x + 9, y - 3, 50 * s], [x - 3, y - 3, 50 * s], 1.6), rod([x - 3, y - 3.6, 50 * s], [x - 3, y + 3, 50 * s], 1.6),
]);
/** Under a bar waiting on its hooks at x, knees a little bent, ready to stand up with it. */
const underBar = (x: number, say: string): Step => hold('bar')({ say, hips: [x - 4, 85], lean: 12, legs: flat(x + 2, 13) });

/** One dumbbell held upright against the chest in both hands. */
const chestHold = (b: Body): Solid[] => dumbbell(add(b.grip, [0, 0, 0]), b.top[0], 7);
/** Both hands round a dumbbell at the breastbone. */
function atChest(q: Bare): Step {
  const p = proud(q);
  const b = solve({ ...p, arms: {} });
  const c = at(b.neck, [b.top[1], 20], [b.top[0], -14]);
  const hand = (s: 1 | -1): Limb => ({ to: [c[0], c[1], c[2] * s + 3], bend: [0.1, -1, 0.45] });
  return { ...p, arms: { r: hand(1), l: hand(-1) } };
}

/** An arm stretched out in front to balance. */
const REACH_OUT: Limb = { upper: [84, 4], lower: [88, 0], open: true };

// ─── Split squats and lunges ────────────────────────────────────────────────

/** Back foot on its ball, heel up. x is where the ankle is with the heel up `deg`. */
const ballOf = (x: number, out: number, deg: number): Limb => {
  const h = heelUp(0, out, deg);
  return { to: [x, h.to[1], out], toes: h.toes, bend: [1, -0.2, 0] };
};
const flat = (x: number, out = 10, high = 0): Limb => ({ to: foot(x, out, high), toes: [90, 4], bend: [1, 0.3, 0.05] });
const together = (x: number): Limb => flat(x, 9);

/** The bottom of a lunge, from the hips: front ankle, back ankle, and the height that leaves the back knee just off the floor. */
const LOW = { front: 41, back: -42, y: 52, heel: 57 };
const lungeLow = (x: number, high = 0): Bare => ({
  hips: [x, LOW.y], lean: 5,
  legs: { r: flat(x + LOW.front - high * 0.3, 10, high), l: ballOf(x + LOW.back, 10, LOW.heel) },
});

/** Feet stay where they are; the hips go straight down and up. */
function splitSquat(h: Hold, w: Words, high = 0): Move {
  const p = hold(h);
  // The ball of the back foot stays put: only the heel's angle changes.
  const back = heelUp(LOW.back - heelUp(0, 10, LOW.heel).to[0], 10, 48);
  const front = LOW.front - high * 0.3;
  const [ready, v] = split(w, h === 'bar' ? 1 : 0);
  const m: Move = {
    view: 28,
    steps: [
      p({
        say: v.says[0], hips: [0, 80 + high * 0.35], lean: 3,
        legs: { r: flat(front, 10, high), l: { ...back, bend: [1, -0.2, 0] } },
      }),
      p({ say: v.says[1], ...lungeLow(0, high) }),
    ],
    kit: b => [...held(h)(b), ...(high ? [step(front + 6, high, 40, 44)] : [])],
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: ['hips'],
  };
  if (h !== 'bar') return m;
  // The rack is only there until the bar is off it: its near post would hide the front leg.
  const start = underBar(6, ready[0]);
  const rack = rackAt(backBar(solve(start)));
  return after([start], m, b => [...rack, ...held('bar')(b)]);
}

/** A weight bench standing crossways, its front edge at x. */
function crossBench(x: number, top = 42, half = 44): Solid[] {
  const c = x - 14;
  return [...[1, -1].flatMap(s => [
    post([c, top - 6, s * (half - 12)], [c, 3, s * (half - 12)], 2.2, -2),
    post([c - 13, 2.4, s * (half - 12)], [c + 13, 2.4, s * (half - 12)], 2, -2),
  ]), pad([c, top - 3, -half], [c, top - 3, half], 6, 28, Y)];
}

/** Back foot up on a bench, laces down. */
function bulgarian(h: Hold | 'smith', w: Words): Move {
  const smith = h === 'smith';
  const load: Hold = h === 'dumbbells' ? h : 'bar';
  const p = hold(load);
  const x = smith ? -36 : -38;
  const back: Limb = { to: [x - 32, 46, 10], toes: [-80, 0], bend: [1, -1, 0] };
  const front = flat(smith ? 6 : 2, 10);
  const lean = smith ? 6 : h === 'bar' ? 9 : 12;
  const [[ready], v] = split(w);
  // On the Smith the hips and the lean stay in line, which keeps the bar on its rails.
  const top = p({ say: v.says[0], hips: [smith ? x : -24, smith ? 81 : 88], lean: smith ? 6 : 4, legs: { r: front, l: back } });
  const low = p({ say: v.says[1], hips: [x, 53], lean, legs: { r: front, l: back } });
  const railX = backBar(solve(low))[0];
  const start: Step = smith ? p({ say: ready, hips: [x, 80], lean: 6, legs: flat(x + 2, 12) })
    : h === 'bar' ? underBar(22, ready)
    // Sitting on the edge of the bench, one leg stretched out to find where the front foot goes.
    : proud({
      say: ready, hips: [x - 32, 52], lean: 2, arms: { to: [x - 38, 46, 25], bend: [-1, 0, 0.3], open: true, fingers: [90] },
      legs: { r: { to: [3, 9, 10], toes: [150, 4], bend: [0.3, 1, 0] }, l: flat(x - 2, 10) },
    });
  const kit = (b: Body) => [...crossBench(x - 27), ...held(load)(b), ...(smith ? smithRails(railX, 165, 52) : [])];
  // The rack is only there until the bar is off it: its near post would hide the front leg.
  const rack = h === 'bar' ? rackAt(backBar(solve(start))) : [];
  return after([start], {
    view: smith ? 32 : 28,
    steps: [top, low], kit,
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: ['hips'],
  }, h === 'dumbbells' ? () => [...crossBench(x - 27), ...[24, -24].flatMap(z => dumbbell([8, 7, z], X))] : b => [...kit(b), ...rack]);
}

/** How far the hips are ahead of where a foot stood, once that foot has become the back one. */
const STRIDE = heelUp(0, 10, LOW.heel).to[0] - LOW.back;

/** The bottom of a lunge with one foot still where it stood at x = 0: 1 steps forward, -1 steps back. */
const lungeFrom = (way: 1 | -1) => lungeLow(way > 0 ? STRIDE : -LOW.front);

/** Out of standing into a lunge and back again. `way`: which foot moves, the front one or the back one. */
function lunge(h: Hold, way: 1 | -1, w: Words): Move {
  const p = hold(h);
  const moving: Bare = way > 0
    ? {
      hips: [20, 87], lean: 3,
      legs: { r: { to: [54, 22, 10], toes: [102, 4], bend: [1, 0.3, 0] }, l: { ...heelUp(0, 9, 24), bend: [1, 0.2, 0] } },
    }
    : {
      hips: [-12, 87], lean: 5,
      legs: { r: flat(0, 10), l: { to: [-46, 24, 10], toes: [52, 4], bend: [1, -0.2, 0] } },
    };
  const [ready, v] = split(w, h === 'bar' ? 1 : 0);
  const m: Move = {
    view: 28,
    steps: [
      p({ say: v.says[0], hips: [0, 92.5], legs: together(0) }),
      p({ say: v.says[1], ...moving }),
      p({ say: v.says[2], ...lungeFrom(way) }),
    ],
    kit: held(h),
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: ['hips', 'feet'],
  };
  if (h !== 'bar') return m;
  // The rack is left behind: it is a few steps away once the lunges begin.
  const start = underBar(0, ready[0]);
  const rack = rackAt(backBar(solve(start)));
  return after([start], m, b => [...rack, ...held('bar')(b)]);
}

/**
 * Lines across the floor that slide back under a figure who is travelling, so the
 * ground moves and the figure stays in the picture. `per` is how far in one phase.
 */
const floorLines = (phase: number, per: number, every: number, half = 30, from = -78, to = 78): Solid[] => {
  const out: Solid[] = [];
  const off = ((-phase * per) % every + every) % every;
  for (let x = Math.ceil((from - off) / every) * every + off; x <= to; x += every) {
    out.push({ t: 'wire', pts: [[x, 0, -half], [x, 0, half]], r: 0.6, bias: -200 });
  }
  return out;
};

const walkingLunge = (w: Words): Move => {
  const p = hold('dumbbells');
  const down = p(lungeLow(0));
  const up = p({ hips: [0, 92.5], legs: together(0) });
  // One lunge carries the hips on by a whole step, over two phases.
  const per = (LOW.front - LOW.back + heelUp(0, 10, LOW.heel).to[0]) / 2;
  return {
    view: 28,
    loop: 'round',
    steps: [
      { ...up, say: w.says[0] },
      { ...down, say: w.says[1] },
      { ...up, say: w.says[2] },
      { ...swap(down), say: w.says[3] },
    ],
    kit: (b, phase) => [...floorLines(phase, per, per), ...twoDumbbells(b)],
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: [],
  };
};

const stepThrough = (w: Words): Move => {
  const p = hold('dumbbells');
  const f = lungeFrom(1);
  const legs = f.legs as { r: Limb; l: Limb };
  return {
    view: 28,
    steps: [
      p({ ...lungeFrom(-1), say: w.says[0] }),
      p({
        say: w.says[1], hips: [0, 92], lean: 2,
        legs: { r: flat(0, 10), l: { to: [24, 52, 10], toes: [92, 4], bend: [1, 0.4, 0] } },
      }),
      p({ ...f, legs: { r: legs.l, l: legs.r }, say: w.says[2] }),
    ],
    kit: twoDumbbells,
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: ['feet'],
  };
};

const curtsy = (w: Words): Move => {
  const p = hold('dumbbells');
  return {
    view: [58, 12],
    steps: [
      p({ say: w.says[0], hips: [0, 92.5], legs: together(0) }),
      p({
        say: w.says[1], hips: [-10, 82, 4], lean: 8,
        legs: { r: flat(0, 9), l: { to: left(-42, 24, 14), toes: [45, 0], bend: left(1, -0.2, -0.2) } },
      }),
      p({
        say: w.says[2], hips: [-29, 54, 6], lean: 14,
        legs: { r: flat(0, 9), l: { to: left(-62, 19, 34), toes: [22, 0], bend: left(1, -1, 0) } },
      }),
    ],
    kit: twoDumbbells,
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: ['hips', 'feet'],
  };
};

const lateralLunge = (w: Words): Move => ({
  view: [72, 10],
  steps: [
    atChest({ say: w.says[0], hips: [0, 92.5], legs: together(0) }),
    atChest({
      say: w.says[1], hips: [-8, 82, 28], lean: 14,
      legs: { r: { to: [0, 12, 70], toes: [92, 6], bend: [1, 0.3, 0.3] }, l: { ...flat(0, 9), bend: [1, 0, 0] } },
    }),
    atChest({
      say: w.says[2], hips: [-24, 55, 58], lean: 34, nod: -14,
      legs: { r: { to: [0, 8, 74], toes: [90, 8], bend: [1, 0.3, 0.25] }, l: { ...flat(0, 9), bend: [1, 0, 0] } },
    }),
  ],
  kit: chestHold,
  cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: ['hips', 'feet'],
});

const cossack = (w: Words): Move => {
  const wide = 52;
  const arms: Limb = { upper: [80, 6], lower: [86, -4], open: true };
  const low: Step = proud({
    hips: [-17, 32, 33], lean: 30, nod: -12, arms,
    legs: {
      r: { to: [0, 8, wide], toes: [90, 28], bend: [1, 0.3, 0.55] },
      l: { to: [-2, 6, wide], toes: [168, 20], bend: [0.3, 1, 0] },
    },
  });
  const mid: Step = proud({ hips: [-4, 72, 0], lean: 12, arms, legs: { to: foot(0, wide), toes: [90, 26], bend: [1, 0.2, 0.4] } });
  return {
    view: [68, 10],
    loop: 'round',
    steps: [{ ...mid, say: w.says[0] }, { ...low, say: w.says[1] }, { ...mid, say: w.says[2] }, { ...swap(low), say: w.says[3] }],
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: ['hips'],
  };
};

const jumpLunge = (w: Words): Move => {
  // The arm opposite the front leg comes forward, as in running.
  const arms = { r: { upper: [-38, 6], lower: [48, 2] } as Limb, l: { upper: [32, 6], lower: [122, -4] } as Limb };
  const down: Step = proud({ ...lungeLow(0), arms });
  const air: Step = proud({
    hips: [0, 106], lean: 3,
    arms: { upper: [-4, 10], lower: [78, 0] },
    legs: { r: { to: [8, 34, 10], toes: [62, 4], bend: [1, 0, 0] }, l: { to: [-14, 34, 10], toes: [46, 4], bend: [1, 0, 0] } },
  });
  return {
    view: 28,
    loop: 'round',
    steps: [{ ...down, say: w.says[0] }, { ...air, say: w.says[1] }, { ...swap(down), say: w.says[2] }, swap(air)],
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: [],
  };
};

// ─── On one leg ─────────────────────────────────────────────────────────────

/** The standing foot, close to under the middle of the body so the figure would balance. */
const ONE_FOOT: Limb = { to: [0, 8, 11], toes: [90, 6], bend: [1, 0.3, 0.1] };

const pistol = (w: Words): Move => ({
  view: 34,
  steps: [
    proud({
      say: w.says[0], hips: [-1, 92.5, 4], lean: 2, arms: { upper: [58, 4], lower: [66, 0], open: true },
      legs: { r: ONE_FOOT, l: { upper: [26, 0], lower: [22, 0], toes: [118, 0] } },
    }),
    proud({
      say: w.says[1], hips: [-19, 31, 4], lean: 38, curl: 0, nod: -16, arms: REACH_OUT,
      legs: { r: ONE_FOOT, l: { upper: [96, -4], lower: [94, -2], toes: [172, 0] } },
    }),
  ],
  cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: ['hips'],
});

const shrimp = (w: Words): Move => {
  /** The left hand holds the left foot, wherever the folded leg has put it. Then turned about, so the held foot is the near one. */
  const make = (q: Bare): Step => {
    const p = proud(q);
    const b = solve({ ...p, arms: {} });
    const g = at(b.legL.c, [unit(sub(b.legL.tip, b.legL.c)), 3]);
    return swap({ ...p, arms: { r: REACH_OUT, l: { to: left(g[0], g[1], g[2]), bend: [-1, 0.2, 0.5] } } });
  };
  return {
    view: 24,
    steps: [
      make({ say: w.says[0], hips: [-1, 92.5, 4], lean: 4, legs: { r: ONE_FOOT, l: { upper: [-4, 0], lower: [-150, 0] } } }),
      make({ say: w.says[1], hips: [-24, 43, 4], lean: 34, nod: -14, legs: { r: ONE_FOOT, l: { upper: [-40, 0], lower: [-190, 0] } } }),
    ],
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: ['hips'],
  };
};

const skater = (w: Words): Move => ({
  view: 24,
  steps: [
    proud({
      say: w.says[0], hips: [-1, 92.5, 4], lean: 6, arms: { upper: [10, 5], lower: [24, 2], open: true },
      legs: { r: ONE_FOOT, l: { upper: [-10, 0], lower: [-84, 0] } },
    }),
    proud({
      say: w.says[1], hips: [-24, 43, 4], lean: 42, nod: -18, arms: REACH_OUT,
      legs: { r: ONE_FOOT, l: { upper: [-40, 0], lower: [-94, 0], toes: [-60, 0] } },
    }),
  ],
  cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: ['hips'],
});

const stepUp = (w: Words): Move => {
  const p = hold('dumbbells');
  const high = 42;
  const up = flat(17, 10, high);
  return {
    view: 30,
    steps: [
      p({ say: w.says[0], hips: [-16, 89], lean: 8, legs: { r: up, l: flat(-24, 9) } }),
      p({ say: w.says[1], hips: [2, 110], lean: 12, legs: { r: up, l: { to: [-20, 44, 9], toes: [38, 2], bend: [1, 0, 0] } } }),
      p({ say: w.says[2], hips: [17, 92.5 + high], legs: { r: up, l: flat(17, 9, high) } }),
    ],
    kit: b => [step(28, high, 44, 54), ...twoDumbbells(b)],
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: ['hips'],
  };
};

const lateralStepUp = (w: Words): Move => {
  const p = hold('dumbbells');
  const high = 32;
  const on: Limb = { to: [0, 8 + high, 27], toes: [90, 6], bend: [1, 0.3, 0.1] };
  return {
    view: [62, 16],
    steps: [
      p({ say: w.says[0], hips: [-6, 90, 6], lean: 8, legs: { r: on, l: { to: left(0, 8, -8), toes: [90, 4], bend: [1, 0, 0] } } }),
      p({ say: w.says[1], hips: [-1, 91.5 + high, 18], lean: 3, legs: { r: on, l: { to: left(-3, 46, 2), toes: [80, 4], bend: [1, 0, 0] } } }),
    ],
    kit: b => [step(9, high, 50, 44, 38), ...twoDumbbells(b)],
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: ['hips'],
  };
};

// ─── Walking and running ────────────────────────────────────────────────────

/** Legs and arms at one moment of a stride with the right foot on the floor, or just leaving it. */
type Stride = Omit<Step, 'say'>;

/** Walking. First the right heel lands with the left toes still down, then the left leg swings past. */
const WALK: { a: Stride; b: Stride; per: number } = {
  a: {
    hips: [0, 87], lean: 3, twist: -7,
    arms: { r: { upper: [-26, 5], lower: [-10, 3] }, l: { upper: [22, 5], lower: [44, 0] } },
    legs: { r: { to: [30, 8, 6], toes: [106, 5], bend: [1, 0.2, 0] }, l: { ...heelUp(-34, 6, 38), bend: [1, 0, 0] } },
  },
  b: {
    hips: [0, 92], lean: 3,
    arms: { upper: [-2, 6], lower: [16, 3] },
    legs: { r: { to: [-2, 8, 6], toes: [90, 5], bend: [1, 0.2, 0] }, l: { to: [-6, 18, 6], toes: [70, 0], bend: [1, 0, 0] } },
  },
  per: 32,
};

const elbows = {
  passing: { upper: [-8, 9], lower: [84, -8] } as Limb,
  forward: { upper: [34, 8], lower: [122, -12] } as Limb,
  behind: { upper: [-56, 8], lower: [30, 2] } as Limb,
};

/** An easy run. First the right foot is down under the hips, then both feet are off the floor. */
const RUN: typeof WALK = {
  a: {
    hips: [0, 85.5], lean: 7,
    arms: elbows.passing,
    legs: { r: { to: [2, 8, 5], toes: [90, 4], bend: [1, 0.2, 0] }, l: { to: [-34, 45, 6], toes: [8, 0], bend: [1, -0.6, 0] } },
  },
  b: {
    hips: [0, 96], lean: 7, twist: 9,
    arms: { r: elbows.forward, l: elbows.behind },
    legs: { r: { to: [-46, 27, 6], toes: [24, 0], bend: [1, -0.3, 0] }, l: { to: [33, 31, 6], toes: [92, 0], bend: [1, 0.3, 0] } },
  },
  per: 48,
};

const SPRINT_ARMS = { forward: { upper: [48, 6], lower: [138, -10] } as Limb, behind: { upper: [-70, 8], lower: [18, 2] } as Limb };

/** Flat out: on the balls of the feet, knee to hip height, long pumping arms. */
const SPRINT: typeof WALK = {
  a: {
    hips: [0, 89], lean: 12,
    arms: { upper: [-10, 8], lower: [84, -6] },
    legs: { r: { ...heelUp(0, 5, 14), bend: [1, 0.2, 0] }, l: { to: [-20, 62, 6], toes: [-14, 0], bend: [1, -0.5, 0] } },
  },
  b: {
    hips: [0, 95], lean: 12, twist: 10,
    arms: { r: SPRINT_ARMS.forward, l: SPRINT_ARMS.behind },
    legs: { r: { to: [-54, 31, 6], toes: [12, 0], bend: [1, -0.3, 0] }, l: { to: [40, 52, 6], toes: [94, 0], bend: [1, 0.4, 0] } },
  },
  per: 58,
};

/** The slope takes some of the push-off: the back foot can't swing as far down behind. */
const HILL_SPRINT: typeof WALK = {
  ...SPRINT,
  b: { ...SPRINT.b, hips: [2, 92], legs: { r: { to: [-38, 30, 6], toes: [6, 0], bend: [1, -0.3, 0] }, l: { to: [38, 40, 6], toes: [80, 0], bend: [1, 0.4, 0] } } },
};

/** Puts the feet on ground that climbs `deg`, or that is `high` above the floor. The body stays upright. */
function onGround(p: Stride, deg: number, high = 0): Stride {
  if (!deg && !high) return p;
  const a = (deg * Math.PI) / 180;
  const f = (l: Limb): Limb => {
    const [x, y, z] = l.to!;
    return {
      ...l,
      to: [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a) + high, z],
      toes: [(l.toes?.[0] ?? 90) + deg, l.toes?.[1] ?? 0],
    };
  };
  const { r, l } = p.legs as { r: Limb; l: Limb };
  return { ...p, hips: [p.hips[0], p.hips[1] + high], legs: { r: f(r), l: f(l) } };
}

interface GaitOptions {
  view?: Move['view'];
  /** How steep the ground is, and how high it is under the hips. */
  climb?: number;
  high?: number;
  /** Changes to the body on top of the stride: more lean, say. */
  more?: Partial<Step>;
  arms?: { a: Pair; b: Pair };
  kit?: (b: Body, phase: number) => Solid[];
}

/** One full cycle: a stride on the right foot, then the same on the left. */
function gait(g: typeof WALK, w: Words, { view = 22, climb = 0, high = 0, more = {}, arms, kit }: GaitOptions = {}): Move {
  const a = proud({ ...onGround(g.a, climb, high), ...more, ...(arms ? { arms: arms.a } : {}) });
  const b = proud({ ...onGround(g.b, climb, high), ...more, ...(arms ? { arms: arms.b } : {}) });
  const steps = [a, b, swap(a), swap(b)] as Step[];
  return {
    view, loop: 'round',
    steps: steps.map((s, i) => ({ ...s, say: w.says[i] })),
    kit, cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: [],
  };
}

/** Behind everything else in the picture. */
const FAR = -300;

/** A leafy tree standing beside the way, `z` to the right. */
const tree = (x: number, z = -95, tall = 165): Solid[] => {
  const crown = Array.from({ length: 57 }, (_, i): V3 => {
    const a = (i / 56) * Math.PI * 2;
    const r = 25 + 7 * Math.abs(Math.sin(a * 3.5));
    return [x + Math.cos(a) * r, tall - 34 + Math.sin(a) * r, z];
  });
  return [post([x, 0, z], [x, tall - 62, z], 3.4, FAR), { t: 'wire', pts: crown, r: 0.8, bias: FAR + 1 }];
};

/** A fir tree: three skirts and a trunk. */
const fir = (x: number, z = -95, tall = 150, base = 0): Solid[] => {
  const half: [number, number][] = [[0, 1], [15, 0.72], [7, 0.72], [21, 0.44], [10, 0.44], [27, 0.16]];
  const pts: V3[] = [...half.map(([w, h]): V3 => [x + w, base + tall * h, z]), ...[...half].reverse().map(([w, h]): V3 => [x - w, base + tall * h, z])];
  return [post([x, base, z], [x, base + tall * 0.16, z], 3, FAR), { t: 'wire', pts, r: 0.8, bias: FAR + 1 }];
};

/** A rock or a root sticking up out of the path. */
const rock = (x: number, z: number, wide: number, high: number, base = 0): Solid => ({
  t: 'wire', r: 0.8, bias: -150,
  pts: [[x - wide, base, z], [x - wide * 0.7, base + high * 0.7, z], [x - wide * 0.1, base + high, z], [x + wide * 0.6, base + high * 0.75, z], [x + wide, base, z]],
});

/** A hillside climbing `deg`, `high` above the floor under the hips, its marks sliding down as the figure climbs. */
function hill(deg: number, high: number, phase: number, per: number): Solid[] {
  const t = Math.tan((deg * Math.PI) / 180);
  const y = (x: number) => high + x * t;
  const x1 = 82;
  const x0 = Math.max(-82, -high / t);
  const out: Solid[] = [];
  for (const z of [-30, 30]) out.push({ t: 'wire', pts: [[x0, y(x0), z], [x1, y(x1), z]], r: 0.9, bias: -180 });
  out.push({ t: 'wire', pts: [[x1, y(x1), -30], [x1, y(x1), 30], [x1, 0, 30], [x0, 0, 30], [x0, y(x0), 30]], r: 0.7, bias: -180 });
  const off = ((-phase * per) % per + per) % per;
  for (let x = Math.ceil((x0 - off) / per) * per + off; x < x1; x += per) out.push({ t: 'wire', pts: [[x, y(x), -30], [x, y(x), 30]], r: 0.6, bias: -190 });
  return out;
}

/** Something beside the way that slides past, once in every cycle of four phases. */
const passing = (phase: number, per: number, start: number): number => {
  const all = per * 4;
  const x = (((start - phase * per) % all) + all) % all;
  return x - all / 2;
};

/** A treadmill, its belt `high` up under the hips and tilted by `climb`. */
function treadmill(climb = 0, high = 16): Solid[] {
  const a = (climb * Math.PI) / 180;
  const u: V3 = [Math.cos(a), Math.sin(a), 0];
  const n: V3 = [-Math.sin(a), Math.cos(a), 0];
  const top: V3 = [0, high, 0];
  const p = (k: number, up: number, z = 0): V3 => at(top, [u, k], [n, up], [Z, z]);
  const front = p(84, -4);
  const desk: V3 = [front[0] - 12, front[1] + 104, 0];
  return [
    pad(p(-76, -4), p(76, -4), 8, 58, n, -90),
    // The belt between its two side rails.
    pad(p(-74, 0.2), p(72, 0.2), 0.6, 42, n, -80),
    pad(p(76, -1), p(98, -1), 15, 60, n, -70),
    ...[1, -1].flatMap(s => [
      post(add(front, [4, 4, 30 * s]), add(desk, [0, -4, 30 * s]), 2.4, s > 0 ? 0 : -40),
      post(add(desk, [0, -6, 30 * s]), add(desk, [-30, -12, 30 * s]), 1.8, s > 0 ? 0 : -40),
      ...(climb ? [post(add(front, [4, -4, 26 * s]), [front[0] + 4, 1, 26 * s], 2.2, -95)] : []),
    ]),
    pad(add(desk, [-6, -5, 0]), add(desk, [6, 9, 0]), 5, 62, [-0.76, 0.65, 0], -20),
  ];
}

/** On a treadmill, but first standing with a foot on each side of the belt and both hands on the rails. */
function treadmillGait(g: typeof WALK, w: Words, o: GaitOptions = {}): Move {
  const [[ready], v] = split(w);
  const high = 16;
  const start: Step = proud({
    say: ready, hips: [12, 91 + high], lean: 8, nod: 10, arms: { to: [43, 105, 30], bend: [-0.6, -1, 0.4] },
    legs: { to: foot(11, 25, high), toes: [90, 4], bend: [1, 0.2, 0.2] },
  });
  return after([start], gait(g, v, { high, kit: () => treadmill(o.climb, o.high), ...o }), () => treadmill());
}

/** Hills and packs change where the arms go and how far the trunk leans. */
const pack = (b: Body, big: boolean): Solid[] => {
  const [u, f] = [b.top[0], mix3(b.top[1], b.low[1], 0.3)];
  const mid = at(b.neck, [u, big ? -20 : -23], [f, big ? -20 : -17]);
  return [
    { t: 'box', c: mid, size: big ? [48, 20, 32] : [36, 14, 28], axes: [u, square(f, u, X), b.top[2]], bias: 0 },
    ...(big ? [{ t: 'box', c: at(mid, [u, 4], [f, -12]), size: [24, 5, 24], axes: [u, square(f, u, X), b.top[2]], bias: -2 } as Solid] : []),
  ];
};
/** The strap over each shoulder, from the pack round to the ribs. */
const straps = (b: Body): Solid[] => [1, -1].map((s): Solid => {
  const p = (up: number, front: number, out: number) => at(b.neck, [b.top[0], up], [b.top[1], front], [b.top[2], out * s]);
  return { t: 'wire', pts: [p(-1, -9, 10), p(3, -1, 10.5), p(-3, 8, 11), p(-14, 11.5, 12.5), p(-24, 6, 16), p(-27, -8, 15)], r: 1, bias: 9 };
});

/** Two trekking poles, held at the grips, their tips on the ground `at` how far behind the hand. */
const poles = (b: Body, ground: (x: number) => number): Solid[] => [b.armR, b.armL].flatMap(a => {
  const x = a.c[0] - 18;
  const tip: V3 = [x, ground(x), a.c[2] + (a === b.armR ? 3 : -3)];
  return [rod(at(a.c, [Y, 5]), tip, 0.9)];
});

/** Going up real stairs two at a time. The steps slide down under the figure, one for each phase. */
const STAIR = { go: 28, rise: 17 };
const stairs = (phase: number, base: number, first = -2, last = 3): Solid[] => {
  const t = phase - Math.floor(phase + 1e-6);
  const out: Solid[] = [];
  for (let k = first; k <= last + 1; k++) {
    const top = base + STAIR.rise * (k - t);
    if (top < 2) continue;
    if (k - t > last + 0.01) continue;
    out.push(block([STAIR.go * (k - t) - 22, top / 2, 0], [top, STAIR.go, 64], 0, -200 - k));
  }
  return out;
};
const stairSprint = (w: Words): Move => {
  const base = STAIR.rise;
  const g: typeof WALK = {
    a: {
      hips: [2, 92 + base], lean: 14, twist: 0,
      arms: { r: SPRINT_ARMS.behind, l: SPRINT_ARMS.forward },
      legs: { r: { to: [30, 42 + base, 7], toes: [90, 4], bend: [1, 0.4, 0] }, l: { ...heelUp(-26, 7, 30, base), bend: [1, 0, 0] } },
    },
    b: {
      hips: [4, 101 + base], lean: 14,
      arms: { upper: [-10, 8], lower: [84, -6] },
      legs: { r: { to: [2, 25 + base, 7], toes: [90, 4], bend: [1, 0.3, 0] }, l: { to: [0, 58 + base, 7], toes: [74, 0], bend: [1, 0.2, 0] } },
    },
    per: STAIR.go,
  };
  return gait(g, w, { view: 24, kit: (_, t) => stairs(t, base) });
};

/** Running on the spot: one leg up, a quick change with both feet just off the floor, then the other. */
const onTheSpot = (up: Limb, change: { r: Limb; l: Limb }, w: Words, more: Partial<Step>, arms: Pair, view: Move['view']): Move => {
  const a: Step = proud({
    hips: [0, 97], lean: 3, twist: -6, arms,
    legs: { r: up, l: { ...heelUp(-3, 8, 25), bend: [1, 0.2, 0] } }, ...more,
  });
  const b: Step = proud({ hips: [0, 98], lean: 3, arms: { upper: [-8, 9], lower: [84, -8] }, legs: change, ...more });
  return {
    view, loop: 'round',
    steps: [{ ...a, say: w.says[0] }, { ...b, say: w.says[1] }, { ...swap(a), say: w.says[2] }, swap(b)],
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: [],
  };
};

// ─── Jumps ──────────────────────────────────────────────────────────────────

/** The quarter squat before a jump and after a landing, feet at x and `high` up. */
const dip = (x: number, arms: Pair, high = 0): Step => proud({
  hips: [x - 20, 68 + high], lean: 36, nod: -10, arms, legs: flat(x, 11, high),
});
const ARMS_BACK: Limb = { upper: [-62, 8], lower: [-42, 4], open: true };
const ARMS_AHEAD: Limb = { upper: [74, 8], lower: [86, 0], open: true };
const ARMS_UP: Limb = { upper: [168, 8], lower: [174, 2], open: true };

const boxJump = (w: Words): Move => {
  const high = 50;
  const x = 66;
  return {
    view: 24, loop: 'round',
    steps: [
      { ...dip(0, ARMS_BACK), say: w.says[0] },
      proud({
        say: w.says[1], hips: [26, 138], lean: 20, arms: { upper: [118, 8], lower: [128, 2], open: true },
        legs: { to: [39, 80, 11], toes: [84, 4], bend: [1, 0.4, 0.1] },
      }),
      { ...dip(x, ARMS_AHEAD, high), say: w.says[2] },
      proud({ say: w.says[3], hips: [x, 92.5 + high], arms: HANG, legs: flat(x, 10, high) }),
      proud({
        say: w.says[4], hips: [34, 91], lean: 12, arms: { upper: [8, 12], lower: [36, 4] },
        legs: { r: flat(x, 10, high), l: { ...heelUp(14, 10, 26), bend: [1, 0, 0] } },
      }),
    ],
    kit: () => [step(x + 7, high, 50, 60, 0, -20)],
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: ['hips'],
  };
};

const broadJump = (w: Words): Move => {
  const x0 = -72;
  const x1 = 66;
  return {
    view: 20, loop: 'round',
    steps: [
      { ...dip(x0, ARMS_BACK), say: w.says[0] },
      proud({
        say: w.says[1], hips: [x0 + 44, 92], lean: 32, nod: -8, arms: { upper: [108, 8], lower: [120, 2], open: true },
        legs: { ...heelUp(x0, 11, 55), bend: [1, 0, 0] },
      }),
      proud({
        say: w.says[2], hips: [8, 98], lean: 34, nod: -10, arms: ARMS_AHEAD,
        legs: { to: [30, 42, 11], toes: [102, 4], bend: [1, 0.6, 0.1] },
      }),
      { ...dip(x1, ARMS_AHEAD), hips: [x1 - 22, 60], lean: 38, say: w.says[3] },
    ],
    kit: () => [{ t: 'wire', pts: [[x0 + 24, 0, -32], [x0 + 24, 0, 32]], r: 1, bias: -200 }],
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: ['hips'],
  };
};

const depthJump = (w: Words): Move => {
  const high = 34;
  const hang: Limb = { upper: [4, 10], lower: [14, 6], open: true };
  return {
    // Each rep starts with the step off the box. Getting back up on it isn't part of the jump.
    view: 24, loop: 'round', rep: 1,
    steps: [
      proud({ say: w.says[0], hips: [-49, 92.5 + high], arms: hang, legs: flat(-49, 9, high) }),
      proud({
        say: w.says[1], hips: [-40, 91.5 + high], lean: 3, arms: hang,
        legs: { r: { to: [-14, 16 + high, 10], toes: [98, 4], bend: [1, 0.2, 0] }, l: flat(-49, 9, high) },
      }),
      { ...dip(8, ARMS_BACK), say: w.says[2] },
      proud({ hips: [4, 100], lean: 6, arms: { upper: [104, 8], lower: [118, 2], open: true }, legs: { ...heelUp(8, 11, 50), bend: [1, 0, 0] } }),
      proud({ say: w.says[3], hips: [6, 126], arms: ARMS_UP, legs: { upper: [-2, 3], lower: [-8, 2], toes: [40, 0] } }),
      { ...dip(8, ARMS_AHEAD), say: w.says[4] },
    ],
    kit: () => [step(-52, high, 44, 54, 0, -20)],
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: ['hips'],
  };
};

const tuckJump = (w: Words): Move => ({
  view: 28, loop: 'round',
  steps: [
    { ...dip(0, ARMS_BACK), say: w.says[0] },
    proud({
      say: w.says[1], hips: [2, 106], lean: 4, arms: { upper: [100, 8], lower: [120, 2], open: true },
      legs: { to: [-4, 26, 11], toes: [36, 0], bend: [1, 0, 0] },
    }),
    proud({
      say: w.says[2], hips: [0, 128], lean: 12, arms: { upper: [22, 18], lower: [78, -8], open: true },
      legs: { to: [29, 106, 9], toes: [74, 2], bend: [0.4, 1, 0.1] },
    }),
    // Legs long again before the feet meet the floor.
    proud({ hips: [0, 104], lean: 6, arms: { upper: [50, 14], lower: [80, 0], open: true }, legs: { to: [2, 25, 11], toes: [58, 2], bend: [1, 0.2, 0.1] } }),
    { ...dip(0, ARMS_AHEAD), say: w.says[3] },
  ],
  cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: ['hips'],
});

const pogo = (w: Words): Move => {
  const arms: Limb = { upper: [-6, 10], lower: [74, 2] };
  return {
    view: 24, loop: 'round',
    steps: [
      proud({ say: w.says[0], hips: [-1, 95.5], lean: 2, arms, legs: { ...heelUp(0, 9, 14), bend: [1, 0, 0] } }),
      proud({ say: w.says[1], hips: [0, 114], lean: 2, arms: { upper: [6, 10], lower: [84, 2] }, legs: { upper: [2, 0], lower: [-3, 0], toes: [66, 2] } }),
      proud({ say: w.says[2], hips: [-2, 93.5], lean: 3, arms: { upper: [-12, 10], lower: [70, 2] }, legs: { ...heelUp(0, 9, 11), bend: [1, 0, 0] } }),
    ],
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: ['feet'],
  };
};

const jumpingJack = (w: Words): Move => ({
  view: [80, 8],
  steps: [
    proud({ say: w.says[0], hips: [0, 92.5], arms: { upper: [0, 8], lower: [4, 5], open: true }, legs: flat(0, 6) }),
    proud({ hips: [0, 97], arms: { upper: [4, 82], lower: [6, 86], open: true }, legs: { to: [0, 17, 22], toes: [66, 6], bend: [1, 0, 0.1] } }),
    proud({
      say: w.says[1], hips: [-2, 83], arms: { upper: [178, 20], lower: [179, 10], open: true },
      legs: { to: [0, 8, 42], toes: [90, 14], bend: [1, 0.2, 0.4] },
    }),
  ],
  cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: ['hands'],
});

/** A skipping rope between the hands: `round` is how far it has turned, 0 overhead, 0.25 in front, 0.5 under the feet. */
const skippingRope = (b: Body, round: number): Solid[] => {
  const a = round * Math.PI * 2;
  const d: V3 = [Math.sin(a), Math.cos(a), 0];
  const mid = b.grip;
  const long = mid[1] - 1.5;
  const pts = Array.from({ length: 33 }, (_, i): V3 => {
    const s = i / 32;
    const swell = Math.pow(Math.sin(Math.PI * s), 0.62);
    const p = mix3(b.armR.c, b.armL.c, s);
    return at(p, [d, long * swell], [Z, Math.sin(Math.PI * 2 * s) * 12]);
  });
  const grip = (c: V3, s: number): Solid => rod(at(c, [Z, -3 * s]), at(c, [Z, 8 * s]), 1.6);
  return [{ t: 'wire', pts, r: 0.9 }, grip(b.armR.c, 1), grip(b.armL.c, -1)];
};
const ROPE_ARMS: Limb = { upper: [-8, 8], lower: [58, 36] };

const jumpRope = (w: Words): Move => {
  const [[ready], v] = split(w);
  // Standing on the middle of the rope to check how long it is.
  const measure: Step = proud({ say: ready, hips: [0, 92.5], nod: 14, arms: { to: [7, 126, 25], bend: [-0.6, -1, 0.7] }, legs: flat(0, 7) });
  const under = (b: Body): Solid[] => [
    { t: 'wire', r: 0.9, bias: -6, pts: [b.armR.c, [8, 60, 23], [8, 3, 17], [8, 1, 0], [8, 3, -17], [8, 60, -23], b.armL.c] },
    ...[b.armR.c, b.armL.c].map(c => rod(at(c, [Y, -5]), at(c, [Y, 8]), 1.6)),
  ];
  return after([measure], {
    view: 58, loop: 'round',
    steps: [
      proud({ say: v.says[0], hips: [-1, 93], lean: 2, arms: ROPE_ARMS, legs: { ...heelUp(0, 7, 12), bend: [1, 0, 0] } }),
      proud({ say: v.says[1], hips: [0, 103], lean: 2, arms: ROPE_ARMS, legs: { to: [-2, 22, 7], toes: [62, 2], bend: [1, 0, 0] } }),
      proud({ say: v.says[2], hips: [-3, 90.5], lean: 4, arms: ROPE_ARMS, legs: { ...heelUp(0, 7, 12), bend: [1, 0, 0] } }),
    ],
    kit: (b, t) => skippingRope(b, t <= 1 ? t / 2 : t <= 2 ? 0.5 + (t - 1) * 0.27 : 0.77 + (t - 2) * 0.23),
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: [],
  }, (b, t) => (t < 0.4 ? under(b) : skippingRope(b, 0.75)));
};

/** Two turns of the rope in one jump: on the floor with it overhead, then under, over and under again before landing. */
const doubleUnders = (w: Words): Move => {
  const air: Step = proud({ hips: [0, 116], lean: 2, arms: ROPE_ARMS, legs: { to: [-2, 34, 7], toes: [58, 2], bend: [1, 0, 0] } });
  return {
    view: 58, loop: 'round',
    steps: [
      proud({ say: w.says[0], hips: [-4, 89], lean: 5, arms: ROPE_ARMS, legs: { ...heelUp(0, 7, 12), bend: [1, 0, 0] } }),
      { ...air, say: w.says[1] },
      { ...air, say: w.says[2] },
      proud({ say: w.says[3], hips: [-6, 86], lean: 8, arms: ROPE_ARMS, legs: { ...heelUp(0, 7, 10), bend: [1, 0, 0] } }),
    ],
    kit: (b, t) => skippingRope(b, t <= 1 ? t / 2 : t <= 2 ? t - 0.5 : t <= 3 ? 1.5 + (t - 2) * 0.27 : 1.77 + (t - 3) * 0.23),
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: [],
  };
};

// ─── Out of doors with a load or sticks ─────────────────────────────────────

const hiking = (w: Words): Move => gait(WALK, w, {
  view: 20, climb: 9, high: 14, more: { lean: 9 },
  // Each pole goes down with the opposite foot.
  arms: {
    a: { r: { upper: [-26, 10], lower: [48, 4] }, l: { upper: [24, 10], lower: [84, 4] } },
    b: { r: { upper: [4, 10], lower: [70, 4] }, l: { upper: [-6, 10], lower: [64, 4] } },
  },
  kit: (b, t) => {
    const x = (start: number) => passing(t, WALK.per, start);
    const slope = Math.tan((9 * Math.PI) / 180);
    const y = (at: number) => 14 + at * slope;
    const on = (start: number, z: number, wide: number, tall: number) => rock(x(start), z, wide, tall, y(x(start)));
    return [
      ...hill(9, 14, t, 1000), ...fir(x(20), -100, 120, y(x(20))),
      on(96, -24, 9, 8), on(30, 26, 8, 6), on(64, 4, 6, 5),
      ...pack(b, false), ...straps(b), ...poles(b, y),
    ];
  },
});

const rucking = (w: Words): Move => gait(WALK, w, {
  view: 16, more: { lean: 6 },
  kit: (b, t) => [...floorLines(t, WALK.per, WALK.per), ...pack(b, true), ...straps(b)],
});

/** Moves and turns a pose on the floor: `deg` to its left, to stand at x. */
function place(p: Step, x: number, deg: number): Step {
  const a = (deg * Math.PI) / 180;
  const go = (v: V3, by: number): V3 => [by + v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], -v[0] * Math.sin(a) + v[2] * Math.cos(a)];
  const one = (l: Limb, s: 1 | -1): Limb => {
    const turn = (v: V3, by: number): V3 => { const q = go([v[0], v[1], v[2] * s], by); return [q[0], q[1], q[2] * s]; };
    return { ...l, ...(l.to ? { to: turn(l.to, x) } : {}), ...(l.bend ? { bend: turn(l.bend, 0) } : {}) };
  };
  const both = (q: Pair): Pair => ('r' in q ? { r: one(q.r, 1), l: one(q.l, -1) } : { r: one(q, 1), l: one(q, -1) });
  return { ...p, hips: go([p.hips[0], p.hips[1], p.hips[2] ?? 0], x), turn: (p.turn ?? 0) + deg, arms: both(p.arms), legs: both(p.legs) };
}

const cone = (x: number, z: number): Solid[] => [
  { t: 'wire', pts: [[x - 6, 1, z], [x - 1.2, 20, z], [x + 1.2, 20, z], [x + 6, 1, z], [x - 6, 1, z]], r: 0.9 },
  { t: 'wire', pts: [[x - 9, 1, z], [x + 9, 1, z]], r: 1.2 },
];

const shuttle = (w: Words): Move => {
  const line = 78;
  const run = proud({ ...SPRINT.b, lean: 16 }) as Step;
  /** Half turned already, hips low but both knees off the floor, near foot flat by the line and that hand down to it. */
  const touch: Step = {
    hips: [28, 48, 0], turn: -45, look: 25, lean: 71, side: 12, nod: -28, curl: -6,
    arms: { l: { to: left(line - 4, 9, 18), bend: left(-0.4, 0.2, -1), open: true }, r: { upper: [-70, 14], lower: [-40, 10], open: true } },
    legs: {
      l: { to: left(line - 14, 8, -4), toes: [90, 0], bend: left(1, 0.5, 0) },
      r: { to: [-46, 21, 16], toes: [30, 0], bend: [1, 0.2, 0.2] },
    },
  };
  return {
    view: [14, 14], loop: 'round',
    steps: [
      { ...place(run, -14, 0), say: w.says[0] },
      { ...touch, say: w.says[1] },
      { ...place(swap(run), 14, 180), say: w.says[2] },
      { ...swapX(touch), say: w.says[3] },
    ],
    kit: () => [-line, line].flatMap(x => [
      { t: 'wire', pts: [[x, 0, -42], [x, 0, 42]], r: 1.1, bias: -200 } as Solid, ...cone(x, -48),
    ]),
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: [],
  };
};

/** The same position seen in a mirror standing across the way: right and left change places, and so do the two ends of the floor. */
function swapX(p: Step): Step {
  const f = (l: Limb): Limb => ({
    ...l, ...(l.to ? { to: [-l.to[0], l.to[1], -l.to[2]] as V3 } : {}), ...(l.bend ? { bend: [-l.bend[0], l.bend[1], -l.bend[2]] as V3 } : {}),
  });
  const { arms, legs } = p as { arms: { r: Limb; l: Limb }; legs: { r: Limb; l: Limb } };
  return {
    ...p, hips: [-p.hips[0], p.hips[1], p.hips[2] ?? 0], turn: 180 - (p.turn ?? 0), look: -(p.look ?? 0), side: -(p.side ?? 0),
    arms: { r: f(arms.l), l: f(arms.r) }, legs: { r: f(legs.l), l: f(legs.r) },
  };
}

// ─── Machines ───────────────────────────────────────────────────────────────

const cos = (deg: number) => Math.cos((deg * Math.PI) / 180);
const sin = (deg: number) => Math.sin((deg * Math.PI) / 180);

/** A foot with its ball on a pedal at p and the toes pointing `toes` (90 is flat). */
function onPedal(p: [number, number], out: number, toes: number, bend: V3 = [1, 0.5, 0]): Limb {
  const dir = [sin(toes), -cos(toes)];
  const sole = [cos(toes) * -1, -sin(toes)];
  return {
    to: [p[0] - sole[0] * 9.5 - dir[0] * 15, p[1] - sole[1] * 9.5 - dir[1] * 15, out],
    toes: [toes, 0], bend,
  };
}
/** The pedal under a foot, wherever the foot has gone. */
const pedalUnder = (l: Body['legR']): V3 => {
  const dir = unit(sub(l.tip, l.c));
  // The tip is the ball of the foot, a little off the line of the toes: down through the sole.
  const sole = square(sub(l.c, l.b), unit(sub(l.tip, l.c)), [0, -1, 0]);
  return at(l.tip, [sole, 4.5], [dir, 0]);
};

interface Bike {
  /** Where the cranks turn, and how long they are. */
  hub: [number, number];
  crank?: number;
  /** Which way the toes point with the pedal at a given angle (90 is the top). */
  toes?: (angle: number) => number;
  body: Omit<Step, 'arms' | 'legs'>;
  arms: (angle: number, side: 1 | -1) => Limb;
  bend?: V3;
}
/** Six places round one turn of the pedals, going over the top and down in front. `from` is where the right foot starts. */
function pedalling({ hub, crank = 17, toes = a => 80 - 8 * cos(a - 180), body, arms, bend }: Bike, says: string[], from = 90): Step[] {
  const legAt = (a: number) => onPedal([hub[0] + crank * cos(a), hub[1] + crank * sin(a)], 10, toes(a), bend);
  return [0, 60, 120, 180, 240, 300].map(d => from - d).map((a, i) => ({
    curl: -3, ...body, say: says[i],
    arms: { r: arms(a, 1), l: arms(a + 180, -1) },
    legs: { r: legAt(a), l: legAt(a + 180) },
  }));
}
/** The cranks and pedals under the two feet. */
const cranks = (b: Body, hub: [number, number], flat = true): Solid[] => {
  const c: V3 = [hub[0], hub[1], 0];
  return [
    ...([[b.legR, 1], [b.legL, -1]] as const).flatMap(([l, s]) => {
      const p = pedalUnder(l);
      const at0: V3 = [c[0], c[1], 4 * s];
      return [
        rod(at0, [p[0], p[1], 4 * s], 1.4, s > 0 ? 2 : -2),
        ...(flat ? [rod([p[0], p[1], 4 * s], [p[0], p[1], 15 * s], 1.7, s > 0 ? -4 : -8)] : []),
      ];
    }),
    disc(c, Z, 7, 3, 0),
  ];
};

/** Beside an upright gym bike with the saddle at hip height, then one foot on the low pedal and the other leg swinging over. */
const getOn = (hub: [number, number], says: string[], hand: V3): Step[] => {
  const grip = (out: number): Limb => ({ to: [hand[0], hand[1], out], bend: [-0.6, -1, 0.3] });
  const low = onPedal([hub[0], hub[1] - 17], 10, 88);
  return [
    proud({
      say: says[0], hips: [-6, 92.5, -34], nod: 16, legs: { r: { ...flat(-4, 9), to: [-4, 8, -25] }, l: { ...flat(-4, 9), to: left(-4, 8, -43) } },
      arms: { r: { to: [6, 105, -8], bend: [-1, -0.3, 0.2], open: true, fingers: [90] }, l: HANG },
    }),
    proud({
      say: says[1], hips: [-10, 107, -8], lean: 26, arms: { r: grip(hand[2]), l: grip(hand[2]) },
      legs: { l: low, r: { to: [-66, 112, 16], toes: [20, 10], bend: [0.6, 0.2, 1] } },
    }),
  ];
};

const stationaryBike = (words: Words): Move => {
  const hub: [number, number] = [22, 38];
  const [ready, w] = split(words, 2);
  return aboard(getOn(hub, ready, [47, 122, 19]), {
    view: 24, loop: 'round',
    steps: pedalling({
      hub, body: { hips: [-4, 113], lean: 18, nod: -6 },
      arms: () => ({ to: [47, 122, 19], bend: [-0.6, -1, 0.3] }),
    }, w.says),
    kit: b => [
      ...bikeFrame(hub, [-6, 100], 52),
      disc([60, 34, 0], Z, 21, 7, -6),
      ...cranks(b, hub),
      // Handlebar with a screen above it.
      post([46, 58, 0], [50, 118, 0], 2.4, -4),
      rod([47, 120, -22], [47, 120, 22], 1.6), pad([54, 122, 0], [60, 138, 0], 4, 22, [-0.94, 0.35, 0], -4),
    ],
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: [],
  });
};
/** The parts two upright gym bikes share: a base on the floor, a saddle on its post. */
const bikeFrame = (hub: [number, number], saddle: [number, number], nose: number): Solid[] => [
  post([-40, 4, 0], [82, 4, 0], 3, -12), post([-36, 3, -24], [-36, 3, 24], 2.6, -10), post([78, 3, -24], [78, 3, 24], 2.6, -10),
  post([hub[0] - 6, 6, 0], [saddle[0], saddle[1] - 4, 0], 2.8, -10),
  post([hub[0], hub[1], 0], [nose, 56, 0], 2.6, -10),
  pad([saddle[0] - 13, saddle[1], 0], [saddle[0] + 14, saddle[1], 0], 6, 20, Y, -8),
];

const assaultBike = (words: Words): Move => {
  const hub: [number, number] = [22, 38];
  const [ready, w] = split(words, 2);
  const pivot: [number, number] = [44, 52];
  // The handle on a side comes back as the pedal on that side goes forward.
  const hand = (a: number): V3 => [42 - 11 * cos(a), 124 + 2 * cos(a), 21];
  const fan: V3 = [84, 48, 0];
  return aboard(getOn(hub, ready, hand(90)), {
    view: 24, loop: 'round',
    steps: pedalling({
      hub, body: { hips: [-4, 113], lean: 17, nod: -6 },
      arms: a => ({ to: hand(a), bend: [-0.6, -1, 0.35] }),
    }, w.says),
    kit: (b, t) => [
      ...bikeFrame(hub, [-6, 100], 62),
      // The fan in its cage.
      ring(fan, 36, 1.3, -14), ring(fan, 31, 0.6, -14), ring(fan, 8, 0.9, -13),
      ...Array.from({ length: 10 }, (_, i): Solid => {
        const a = i * 36 + t * 11;
        return { t: 'wire', pts: [[fan[0] + 8 * cos(a), fan[1] + 8 * sin(a), 0], [fan[0] + 31 * cos(a), fan[1] + 31 * sin(a), 0]], r: 1.1, bias: -14 };
      }),
      ...cranks(b, hub),
      // Each lever turns on its pivot and is pushed and pulled by its hand.
      ...([[b.armR.c, 1], [b.armL.c, -1]] as const).flatMap(([h, s]) => [
        rod([pivot[0], pivot[1], 16 * s], [h[0] + 3, h[1] - 14, 20 * s], 1.8, s > 0 ? -2 : -10),
        rod([h[0] + 3, h[1] - 14, 20 * s], [h[0] - 1, h[1] + 7, 21 * s], 2, s > 0 ? -2 : -10),
      ]),
      rod([pivot[0], pivot[1], -16], [pivot[0], pivot[1], 16], 2.2, -8),
    ],
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: [],
  });
};

/** A circle standing in line with the figure: a wheel's rim, or a cage. */
const ring = (c: V3, r: number, thick: number, bias = 0): Solid => ({
  t: 'wire', r: thick, bias,
  pts: Array.from({ length: 49 }, (_, i): V3 => [c[0] + r * cos(i * 7.5), c[1] + r * sin(i * 7.5), c[2]]),
});

const roadBike = (words: Words): Move => {
  const hub: [number, number] = [2, 28];
  const [ready, w] = split(words, 2);
  const bars = (out: number): Limb => ({ to: [47, 98, out], bend: [-0.5, -1, 0.3] });
  const on: Step[] = [
    // Beside it, a hand on the saddle, which is level with the top of the hip.
    proud({
      say: ready[0], hips: [-20, 92.5, -34], nod: 16, legs: { r: { ...flat(-18, 9), to: [-18, 8, -25] }, l: { ...flat(-18, 9), to: left(-18, 8, -43) } },
      arms: { r: { to: [-10, 96, -8], bend: [-1, -0.3, 0.2], open: true, fingers: [90] }, l: HANG },
    }),
    proud({
      hips: [-2, 92, -12], lean: 32, nod: -8, arms: bars(19),
      legs: { l: { ...flat(6, 9), to: left(6, 8, -20) }, r: { to: [-60, 106, 14], toes: [10, 10], bend: [0.6, 0.2, 1] } },
    }),
    proud({
      say: ready[1], hips: [8, 91, 0], lean: 28, nod: -10, arms: bars(19),
      legs: { l: { ...flat(10, 9), to: left(12, 8, -15) }, r: onPedal([hub[0], hub[1] + 17], 10, 88) },
    }),
  ];
  const rear: V3 = [-41, 34, 0];
  const front: V3 = [60, 34, 0];
  const wheel = (c: V3, t: number): Solid[] => [
    ring(c, 32.5, 1.3, -10), disc(c, Z, 3.5, 5, -9),
    ...Array.from({ length: 9 }, (_, i): Solid => {
      const a = i * 40 - t * 13;
      return { t: 'wire', pts: [c, [c[0] + 32 * cos(a), c[1] + 32 * sin(a), 0]], r: 0.35, bias: -11 };
    }),
  ];
  const tube = (a: [number, number], b: [number, number], r = 1.7): Solid => rod([a[0], a[1], 0], [b[0], b[1], 0], r, -8);
  return aboard(on, {
    view: 16, loop: 'round',
    steps: pedalling({
      hub, body: { hips: [-18, 103], lean: 44, curl: 0, nod: -26 },
      arms: () => ({ to: [47, 98, 19], bend: [-0.5, -1, 0.3] }),
    }, w.says),
    kit: (b, t) => [
      ...wheel(rear, t), ...wheel(front, t),
      tube(hub, [-19, 88]), tube(hub, [42, 72], 2), tube([-15, 77], [41, 80]), tube([40, 84], [46, 66], 2),
      tube([46, 66], [60, 34], 1.5), tube(hub, [-41, 34], 1.3), tube([-15, 77], [-41, 34], 1.3),
      pad([-31, 92, 0], [-6, 93, 0], 4, 13, Y, -8),
      ...cranks(b, hub),
      // Drop handlebar: across, forward to the brake levers, then down and back.
      tube([40, 86], [46, 90], 1.5), rod([44, 90, -19], [44, 90, 19], 1.4, -2),
      ...[19, -19].map((z): Solid => ({ t: 'wire', pts: [[40, 90, z], [47, 92, z], [54, 90, z], [55, 82, z], [49, 76, z], [40, 76, z]], r: 1.4, bias: z > 0 ? 2 : -4 })),
      ...floorLines(t, 24, 48, 24, -92, 104),
    ],
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: [],
  });
};

const recumbent = (words: Words): Move => {
  const hub: [number, number] = [78, 48];
  const back = 24;
  const [ready, w] = split(words);
  const bike: Bike = {
    hub, crank: 16, toes: a => 142 + 6 * cos(a), bend: [0.2, 1, 0],
    body: { hips: [0, 57], lean: -back, nod: 14, curl: -2 },
    arms: () => ({ to: [14, 62, 27], bend: [-1, -0.3, 0.5] }),
  };
  // One pedal at its furthest, which is where the seat is set.
  const furthest = pedalling(bike, ready, 173)[0];
  return after([furthest], {
    view: 26, loop: 'round',
    steps: pedalling(bike, w.says),
    kit: b => [
      // Seat, and a back rest behind the whole back.
      pad([-14, 44, 0], [20, 46, 0], 7, 40, Y, -14),
      pad([-13, 48, 0], [-13 - 62 * sin(back), 48 + 62 * cos(back), 0], 7, 40, [cos(back), sin(back), 0], -16),
      post([-40, 4, 0], [104, 4, 0], 3, -16), post([2, 6, 0], [2, 40, 0], 4, -16),
      post([-36, 3, -26], [-36, 3, 26], 2.6, -14), post([100, 3, -26], [100, 3, 26], 2.6, -14),
      // Handles beside the seat.
      ...[1, -1].flatMap(s => [post([2, 42, 22 * s], [14, 56, 27 * s], 1.8, s > 0 ? -2 : -14), rod([7, 62, 27 * s], [22, 62, 27 * s], 1.8, s > 0 ? -2 : -14)]),
      // The wheel housing and the screen.
      disc([hub[0] + 6, hub[1] - 8, 0], Z, 24, 8, -10),
      post([96, 40, 0], [92, 112, 0], 2.6, -10), pad([90, 110, 0], [94, 130, 0], 4, 24, [-1, 0.2, 0], -8),
      ...cranks(b, hub),
    ],
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: [],
  });
};

const elliptical = (w: Words): Move => {
  const wheel: [number, number] = [-80, 36];
  const R = 20;
  const long = 150;
  /** The two arms: from a pin on the wheel to a roller on the track in front. Feet stand half-way along. */
  const armAt = (a: number) => {
    const pin: [number, number] = [wheel[0] + R * cos(a), wheel[1] + R * sin(a)];
    return { pin, front: [pin[0] + long, 14] as [number, number], tread: [pin[0] + long / 2, (pin[1] + 14) / 2] as [number, number] };
  };
  const leg = (a: number): Limb => {
    const { tread } = armAt(a);
    // The heel lifts a little as the foot goes back.
    const up = 10 - 12 * cos(a);
    const h = heelUp(0, 10, Math.max(0, up));
    return { to: [tread[0] + h.to[0], tread[1] + 4 + h.to[1], 10], toes: h.toes, bend: [1, 0.2, 0] };
  };
  const hand = (a: number): V3 => [35 - 12 * cos(a), 122, 22];
  const poseAt = (a: number): Step => proud({
    hips: [0, 109], lean: 5,
    arms: { r: { to: hand(a), bend: [-0.6, -1, 0.35] }, l: { to: hand(a + 180), bend: [-0.6, -1, 0.35] } },
    legs: { r: leg(a), l: leg(a + 180) },
  });
  return {
    view: 24, loop: 'round',
    steps: [0, -90, -180, -270].map((a, i) => ({ ...poseAt(a), say: w.says[i] })),
    kit: (b, t) => {
      const sides = [[1, -90 * t, b.legR, b.armR], [-1, 180 - 90 * t, b.legL, b.armL]] as const;
      return [
        post([-104, 4, 0], [96, 4, 0], 3, -50), post([-100, 3, -26], [-100, 3, 26], 2.6, -50), post([92, 3, -28], [92, 3, 28], 2.6, -50),
        disc([wheel[0], wheel[1], 0], Z, 28, 9, -40),
        // The track the arms roll on.
        ...[13, -13].map(z => post([44, 9, z], [98, 9, z], 2, -45)),
        // Mast and screen.
        post([88, 6, 0], [76, 134, 0], 3, -20), pad([72, 128, 0], [78, 146, 0], 4, 24, [-0.94, 0.34, 0], -18),
        rod([66, 78, -22], [66, 78, 22], 2, -18), post([81, 78, 0], [66, 78, 0], 2, -19),
        ...sides.flatMap(([s, a, l, arm]) => {
          const { pin } = armAt(a);
          const tread: V3 = [l.tip[0] - 12, l.tip[1] - 6, 13 * s];
          const front: V3 = [tread[0] * 2 - pin[0], tread[1] * 2 - pin[1], 13 * s];
          const far = s > 0 ? 0 : -14;
          const pivot: V3 = [66, 78, 22 * s];
          return [
            post([pin[0], pin[1], 13 * s], front, 2.2, far - 6),
            block([tread[0], tread[1] + 1, 11 * s], [4, 36, 13], 0, far - 4),
            // The moving handle: held at the top, turned about its middle, joined to the arm at the bottom.
            rod(at(arm.c, [unit(sub(arm.c, pivot)), 8]), arm.c, 1.9, far),
            rod(arm.c, pivot, 1.9, far),
            rod(pivot, [front[0] + 2, front[1] + 2, 18 * s], 1.9, far - 2),
          ];
        }),
      ];
    },
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: [],
  };
};

/** The desk and rails in front of a climbing machine. */
const climberFront = (x: number, top: number): Solid[] => [
  ...[1, -1].flatMap(s => [
    post([x, 4, 30 * s], [x - 4, top, 30 * s], 2.6, s > 0 ? -4 : -40),
    { t: 'wire', pts: [[x - 4, top - 18, 30 * s], [x - 34, top - 22, 30 * s], [x - 52, top - 44, 30 * s]], r: 1.8, bias: s > 0 ? -2 : -40 } as Solid,
  ]),
  pad([x - 8, top - 6, 0], [x + 2, top + 14, 0], 5, 64, [-0.9, 0.44, 0], -30),
];

const stairmaster = (words: Words): Move => {
  const [ready, w] = split(words);
  const go = 25;
  const rise = 20;
  const base = 26;
  // Hands rest on the side rails, which bend down towards the user.
  const rail: Limb = { to: [30, 132, 29], bend: [-0.7, -1, 0.4] };
  const a: Step = proud({
    hips: [3, 91 + base], lean: 7, arms: rail,
    legs: { r: { to: [22, 28 + base, 9], toes: [90, 3], bend: [1, 0.4, 0] }, l: { ...heelUp(-4, 9, 16, base), bend: [1, 0.1, 0] } },
  });
  const b: Step = proud({
    hips: [3, 97 + base], lean: 7, arms: rail,
    legs: { r: { to: [9.5, 18 + base, 9], toes: [90, 3], bend: [1, 0.3, 0] }, l: { to: [2, 44 + base, 9], toes: [76, 0], bend: [1, 0.3, 0] } },
  });
  const start: Step = proud({ say: ready[0], hips: [2, 92 + base], lean: 4, nod: 12, arms: rail, legs: flat(-1, 9, base) });
  return aboard([start], {
    view: 26, loop: 'round',
    steps: [a, b, swap(a), swap(b)].map((p, i) => ({ ...p, say: w.says[i] })),
    kit: (_, t) => {
      const out: Solid[] = [];
      const off = (t / 2) % 1;
      for (let k = -1; k <= 3; k++) {
        const y = base + rise * (k - off);
        const x = go * (k - off) + 6;
        if (y < 6 || k - off > 2.2) continue;
        // A tread and the riser in front of it.
        out.push(pad([x - go / 2, y - 2, 0], [x + go / 2, y - 2, 0], 4, 50, Y, -100 - k), pad([x + go / 2 + 1, y, 0], [x + go / 2 + 1, y + rise - 4, 0], 2, 50, [-1, 0, 0], -101 - k));
      }
      return [
        ...out, ...climberFront(74, 160),
        // The body of the machine under the stairs.
        ...[1, -1].map((s): Solid => ({ t: 'wire', pts: [[-26, 2, 27 * s], [56, 58, 27 * s], [72, 58, 27 * s], [72, 2, 27 * s], [-26, 2, 27 * s]], r: 1, bias: s > 0 ? -20 : -130 })),
      ];
    },
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: [],
  });
};

const stepper = (words: Words): Move => {
  const [ready, w] = split(words);
  const rail: Limb = { to: [36, 122, 29], bend: [-0.7, -1, 0.4] };
  const footAt = (y: number): Limb => ({ to: [4, y + 11, 10], toes: [90, 2], bend: [1, 0.3, 0] });
  const p: Step = proud({ hips: [0, 109], lean: 7, arms: rail, legs: { r: footAt(18), l: footAt(46) } });
  const start: Step = proud({ say: ready[0], hips: [2, 109], lean: 4, nod: 10, arms: rail, legs: footAt(18) });
  return after([start], {
    view: 28, loop: 'round',
    steps: [{ ...p, say: w.says[0] }, { ...swap(p), say: w.says[1] }],
    kit: b => [
      post([-30, 4, 0], [84, 4, 0], 3, -60), post([-26, 3, -30], [-26, 3, 30], 2.6, -60), post([80, 3, -32], [80, 3, 32], 2.6, -60),
      block([68, 34, 0], [58, 22, 34], 0, -50),
      // Each pedal on its own long arm from the housing, going up and down.
      ...([[b.legR, 1], [b.legL, -1]] as const).flatMap(([l, s]) => {
        const y = l.c[1] - 11;
        return [
          post([60, 36, 13 * s], [18, y - 1, 13 * s], 2, s > 0 ? -8 : -30),
          block([9, y + 1, 11 * s], [4, 34, 15], 0, s > 0 ? -6 : -28),
        ];
      }),
      ...climberFront(82, 150),
    ],
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: ['feet'],
  });
};

const rower = (words: Words): Move => {
  const [ready, w] = split(words);
  const legs: Limb = { to: [46, 28, 9], toes: [132, 0], bend: [0.2, 1, 0.1] };
  const straight = (x: number, y: number): Limb => ({ to: [x, y, 7], bend: [-0.2, -1, 0.5] });
  const p = (say: string, q: Omit<Step, 'legs' | 'say'>): Step => ({ say, curl: -5, ...q, legs });
  // Sitting back a little and reaching down to do the straps up.
  const start = p(ready[0], { hips: [-12, 49], lean: 44, curl: -2, nod: 6, arms: { to: [52, 42, 13], bend: [-0.4, 0.3, 1] } });
  const m: Move = {
    view: 16,
    steps: [
      p(w.says[0], { hips: [6, 49], lean: 30, nod: -16, arms: straight(84, 80) }),
      p(w.says[1], { hips: [-31, 49], lean: 28, nod: -14, arms: straight(44, 80) }),
      p(w.says[2], { hips: [-33, 49], lean: -16, nod: 8, arms: straight(6, 79) }),
      p(w.says[3], { hips: [-33, 49], lean: -18, nod: 8, arms: { to: [-27, 73, 9], bend: [-1, -0.25, 0.35] } }),
    ],
    kit: b => {
      const seat = b.hips[0];
      const h = b.grip;
      return [
        // Rail on its two feet, seat riding on it, wheel housing in front.
        pad([-86, 31, 0], [58, 34, 0], 5, 9, Y, -40), post([-80, 30, 0], [-80, 3, 0], 2.4, -42), post([-80, 2.6, -20], [-80, 2.6, 20], 2.2, -42),
        post([62, 32, 0], [66, 3, 0], 2.4, -42), post([70, 2.6, -24], [70, 2.6, 24], 2.2, -42),
        pad([seat - 13, 38, 0], [seat + 13, 38, 0], 4, 24, Y, -20),
        disc([88, 46, 0], Z, 27, 14, -36),
        // Foot plates.
        ...[9, -9].map(z => pad([42, 14, z], [64, 40, z], 3, 12, [-0.76, 0.65, 0], z > 0 ? -10 : -30)),
        post([80, 66, 0], [84, 104, 0], 2, -38), pad([78, 100, 0], [84, 118, 0], 4, 18, [-0.94, 0.34, 0], -37),
        wire([[76, 70, 0], h], 0.7), rod([h[0], h[1], -24], [h[0], h[1], 24], 1.5),
      ];
    },
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: ['hips', 'hands'],
  };
  // Until it is taken hold of, the handle waits by the wheel.
  return after([start], m, b => m.kit!({ ...b, grip: [73, 71, 0] }, 0));
};

const skiErg = (w: Words): Move => {
  const top: V3 = [66, 206, 0];
  return {
    view: 22,
    steps: [
      proud({ say: w.says[0], hips: [0, 92.5], lean: 5, nod: -4, arms: { to: [37, 183, 15], bend: [0.1, -1, 0.5] }, legs: flat(0, 11) }),
      { say: w.says[1], hips: [-12, 85], lean: 28, curl: -2, nod: -8, arms: { to: [33, 124, 16], bend: [-0.4, -1, 0.7] }, legs: flat(0, 11) },
      { say: w.says[2], hips: [-22, 77], lean: 44, curl: -5, nod: -18, arms: { to: [-15, 64, 25], bend: [-1, 0.4, 0.5] }, legs: flat(0, 11) },
    ],
    kit: b => [
      post([72, 4, 0], [72, 212, 0], 4, -30), pad([-26, 2, 0], [80, 2, 0], 4, 60, Y, -90),
      // The wheel housing at the top, a screen below it, and the two cords.
      disc([76, 186, 0], Z, 22, 14, -28), pad([64, 138, 0], [68, 154, 0], 4, 20, [-0.97, 0.24, 0], -26),
      ...([[b.armR.c, 1], [b.armL.c, -1]] as const).flatMap(([h, s]) => [
        wire([[top[0], top[1], 11 * s], h], 0.7), rod(at(h, [X, -3], [Y, -6]), at(h, [X, 3], [Y, 7]), 1.7),
      ]),
      post([68, 206, -14], [68, 206, 14], 2.4, -20),
    ],
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: ['hands'],
  };
};

const versa = (words: Words): Move => {
  const [ready, w] = split(words);
  const mast = (y: number) => 14 + y * 0.25;
  const footAt = (y: number): Limb => ({ to: [mast(y) - 16, y, 12], toes: [94, 0], bend: [1, 0.3, 0.1] });
  const handAt = (y: number): Limb => ({ to: [mast(y) - 9, y, 20], bend: [-0.3, -1, 0.5] });
  // Opposite hand and foot go up together, as in climbing.
  const p: Step = proud({
    hips: [-11, 106], lean: 13, nod: -8,
    arms: { r: handAt(178), l: handAt(146) },
    legs: { r: footAt(30), l: footAt(66) },
  });
  const start: Step = { ...p, say: ready[0], arms: handAt(158), legs: footAt(48) };
  return after([start], {
    view: 30, loop: 'round',
    steps: [{ ...p, say: w.says[0] }, { ...swap(p), say: w.says[1] }],
    kit: b => [
      // One leaning mast on a base, with handles and foot pedals that slide up and down it.
      pad([mast(4), 4, 0], [mast(216), 216, 0], 7, 13, [-0.97, 0.24, 0], -20),
      post([-34, 3, 0], [62, 3, 0], 3, -60), post([-30, 3, -30], [-30, 3, 30], 2.6, -60), post([58, 3, -30], [58, 3, 30], 2.6, -60),
      post([58, 4, 0], [mast(120) + 4, 120, 0], 2.6, -40),
      pad([mast(168) - 6, 170, 0], [mast(184) - 6, 186, 0], 3, 14, [-0.97, 0.24, 0], -16),
      ...([[b.legR, 1], [b.legL, -1]] as const).flatMap(([l, s]) => [
        block([l.c[0] + 9, l.c[1] - 9.5, 13 * s], [3.5, 26, 13], 0, s > 0 ? -6 : -24),
        rod([mast(l.c[1] - 9), l.c[1] - 9, 5 * s], [mast(l.c[1] - 9) - 2, l.c[1] - 9, 18 * s], 1.6, -22),
      ]),
      ...([[b.armR, 1], [b.armL, -1]] as const).flatMap(([a, s]) => [
        rod([mast(a.c[1]), a.c[1], 5 * s], [a.c[0], a.c[1], 18 * s], 1.6, s > 0 ? -4 : -24),
        rod(at(a.c, [Y, -7], [X, -1.5]), at(a.c, [Y, 8], [X, 2]), 1.7, s > 0 ? -2 : -20),
      ]),
    ],
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: ['hands', 'feet'],
  });
};

const jacobsLadder = (w: Words): Move => {
  const tilt = 42;
  const gap = 26;
  const P = (k: number, up = 0): [number, number] => [-78 + k * cos(tilt) - up * sin(tilt), 10 + k * sin(tilt) + up * cos(tilt)];
  const footOn = (k: number, up = 0): Limb => onPedal(P(k, up + 1.5), 9, 104, [1, 0.4, 0.15]);
  const handOn = (k: number, up = 0): Limb => { const q = P(k, up + 2); return { to: [q[0], q[1], 15], bend: [-0.4, -1, 0.6] }; };
  const hips: Bare = { hips: [-39, 104], lean: 44, nod: -26, legs: {} };
  // Opposite hand and foot stay on the rungs together while the other pair climbs past.
  const first = 20;
  const a: Step = { ...proud(hips), arms: { r: handOn(first + 130), l: handOn(first + 104) }, legs: { r: footOn(first), l: footOn(first + 26) } };
  const b: Step = { ...proud(hips), arms: { r: handOn(first + 117), l: handOn(first + 120, 8) }, legs: { r: footOn(first + 16, 8), l: footOn(first + 13) } };
  return {
    view: [-38, 14], loop: 'round',
    steps: [a, b, swap(a), swap(b)].map((p, i) => ({ ...p, say: w.says[i] })),
    kit: (body, t) => {
      const out: Solid[] = [];
      const off = ((t / 2) % 1) * gap;
      for (let k = first - gap - off; k <= 206; k += gap) {
        if (k < 2) continue;
        const [x, y] = P(k);
        out.push(rod([x, y, -25], [x, y, 25], 1.7, -60));
      }
      const line = (z: number, up: number): [V3, V3] => { const [p, q] = [P(-4, up), P(212, up)]; return [[p[0], p[1], z], [q[0], q[1], z]]; };
      const top = P(204, -4);
      return [
        ...out,
        ...[27, -27].flatMap(z => [
          post(...line(z, 0), 2.6, z > 0 ? -30 : -80),
          post([top[0], top[1], z], [top[0] + 6, 3, z], 2.4, z > 0 ? -40 : -90),
        ]),
        post([-84, 3, -30], [-84, 3, 30], 2.4, -90), post([top[0] + 6, 3, -30], [top[0] + 6, 3, 30], 2.4, -90),
        // The belt round the hips, tied back to the machine.
        wire([at(body.hips, [body.low[0], 3], [body.low[1], -10]), [-84, 34, 0], [-84, 4, 0]], 0.8, -20),
      ];
    },
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: [],
  };
};

/** A treadmill with no motor: slats on a track that dips in the middle. */
const curvedTreadmill = (w: Words): Move => {
  const k = 0.0042;
  const low = 16;
  const y = (x: number) => low + k * x * x;
  // The feet follow the curve: up at the front, up at the back.
  const f = (l: Limb): Limb => ({ ...l, to: [l.to![0], l.to![1] + y(l.to![0] + 6), l.to![2]], toes: [(l.toes?.[0] ?? 90) + Math.atan(2 * k * l.to![0]) * 57.3, 0] });
  const lift = (g: Stride, dx = 0): Stride => {
    const { r, l } = g.legs as { r: Limb; l: Limb };
    const on: Limb = dx ? { ...r, to: [r.to![0] + dx, r.to![1], r.to![2]] } : r;
    return { ...g, hips: [g.hips[0], g.hips[1] + low], legs: { r: f(on), l: f(l) } };
  };
  const slats: Solid[] = [];
  for (let x = -76; x < 76; x += 9.5) slats.push(pad([x + 0.6, y(x + 0.6) - 1.5, 0], [x + 8.9, y(x + 8.9) - 1.5, 0], 3, 46, Y, -120));
  const curve = (z: number, up: number, r: number, bias: number): Solid => ({ t: 'wire', r, bias, pts: Array.from({ length: 17 }, (_, i): V3 => { const x = -80 + i * 10; return [x, y(x) + up, z]; }) });
  const [[ready], v] = split(w);
  const start: Step = proud({
    say: ready, hips: [4, 91 + low], lean: 7, nod: 8, arms: { to: [38, 109, 27], bend: [-0.6, -1, 0.4] },
    legs: { to: foot(2, 10, low), toes: [90, 4], bend: [1, 0.2, 0.1] },
  });
  return after([start], gait({ a: lift(RUN.a, 10), b: lift(RUN.b), per: RUN.per }, v, {
    more: { lean: 9 },
    kit: () => [
      ...slats, curve(27, -3, 2.6, -60), curve(-27, -3, 2.6, -130),
      ...[27, -27].flatMap(z => [
        post([-62, y(-62) - 6, z], [-62, 2, z], 2.4, -130), post([62, y(62) - 6, z], [62, 2, z], 2.4, -130),
        post([74, y(74) - 4, z], [66, 118, z], 2.4, z > 0 ? 0 : -60), post([66, 116, z], [36, 108, z], 1.8, z > 0 ? 0 : -60),
      ]),
      rod([66, 116, -27], [66, 116, 27], 1.8, -20), pad([64, 116, 0], [70, 130, 0], 4, 22, [-0.9, 0.42, 0], -20),
    ],
  }));
};

// ─── Water, ropes, circuits and sport ───────────────────────────────────────

const swimming = (w: Words): Move => {
  const water = 62;
  const legs = (up: boolean) => (up
    ? { r: { upper: [-80, 2], lower: [-94, 1], toes: [-76, 0] }, l: { upper: [-98, 2], lower: [-88, 1], toes: [-70, 0] } }
    : { r: { upper: [-98, 2], lower: [-88, 1], toes: [-70, 0] }, l: { upper: [-80, 2], lower: [-94, 1], toes: [-76, 0] } }) as Pair;
  const base = { hips: [0, 56] as [number, number], spine: [1, 0.07, 0] as V3 };
  // Right arm stretched out in front, left hand finishing its push by the thigh.
  const a: Step = {
    ...base, front: [0, -1, -0.45], nod: -8, legs: legs(true),
    arms: { r: { upper: [96, 2], lower: [86, 0], open: true }, l: { upper: [-86, 12], lower: [-74, 4], open: true } },
  };
  // Right hand pulls back under the chest, left elbow comes high over the water, so the left shoulder is the higher one.
  const b: Step = {
    ...base, front: [0, -1, -0.4], nod: -8, legs: legs(false),
    arms: { r: { upper: [38, 26], lower: [-14, -14], open: true }, l: { upper: [-172, 38], lower: [66, 14], open: true } },
  };
  const other = (p: Step): Step => ({ ...swap(p), front: [0, -1, -p.front![2]] });
  const wave = (z: number, t: number, bias: number): Solid => ({
    t: 'wire', r: 0.8, bias,
    pts: Array.from({ length: 45 }, (_, i): V3 => { const x = -118 + i * 5.6; return [x, water + 2.4 * Math.sin((x + t * 22) / 7), z]; }),
  });
  return {
    view: [16, 26], loop: 'round', floor: false,
    steps: [{ ...a, say: w.says[0] }, { ...b, say: w.says[1] }, { ...other(a), say: w.says[2] }, { ...other(b), look: -62, say: w.says[3] }],
    kit: (_, t) => [wave(-66, t, -60), wave(-34, t, -50), wave(58, t, 60)],
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: [],
  };
};

const battleRopes = (w: Words): Move => {
  const anchor: V3 = [168, 5, 0];
  const hand = (y: number): Limb => ({ to: [y < 96 ? 25 : 30, y, 19], bend: [-0.6, -1, 0.4] });
  const p: Step = { hips: [-16, 78], lean: 20, curl: -6, nod: -8, arms: { r: hand(122), l: hand(75) }, legs: { to: foot(0, 17), toes: [90, 14], bend: [1, 0.3, 0.3] } };
  return {
    view: [24, 12], loop: 'round',
    steps: [{ ...p, say: w.says[0] }, { ...swap(p), say: w.says[1] }],
    kit: (b, t) => [
      post([anchor[0], 0, 0], [anchor[0], 34, 0], 4, -4), post([anchor[0] - 14, 2.4, 0], [anchor[0] + 14, 2.4, 0], 2.4, -5),
      ...([[b.armR.c, 0, 1], [b.armL.c, 1, -1]] as const).map(([h, half, s]): Solid => ({
        t: 'wire', r: 1.9, bias: s > 0 ? 3 : -8,
        // A wave runs along the rope from the hand and dies away towards the anchor.
        pts: Array.from({ length: 41 }, (_, i): V3 => {
          const k = i / 40;
          const crest = 0.5 + 0.5 * Math.cos(2 * Math.PI * (2.1 * k - (t + half) / 2));
          const free = 3 + 62 * Math.pow(1 - k, 1.4) * crest;
          const near = Math.exp(-Math.pow(k / 0.09, 2));
          return [h[0] + (anchor[0] - h[0]) * k, h[1] * near + free * (1 - near), h[2] * (1 - k) + s * 3 * k];
        }),
      })),
    ],
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: ['hands'],
  };
};

const hiit = (w: Words): Move => ({
  view: 32, loop: 'round',
  steps: [
    proud({ say: w.says[0], hips: [-24, 56], lean: 38, nod: -12, arms: { upper: [-44, 12], lower: [-24, 6], open: true }, legs: { to: foot(0, 14), toes: [90, 14], bend: [1, 0.3, 0.3] } }),
    proud({ say: w.says[1], hips: [2, 122], lean: 2, arms: { upper: [112, 10], lower: [150, 0], open: true }, legs: { upper: [0, 5], lower: [-10, 3], toes: [38, 2] } }),
    proud({ say: w.says[2], hips: [-22, 66], lean: 34, nod: -10, arms: { upper: [54, 10], lower: [70, 0], open: true }, legs: { to: foot(0, 14), toes: [90, 14], bend: [1, 0.3, 0.3] } }),
    proud({ say: w.says[3], hips: [0, 92], lean: 2, arms: { to: [3, 101, 17], bend: [-0.5, 0, 1] }, legs: { to: foot(0, 13), toes: [90, 10], bend: [1, 0.2, 0.1] } }),
  ],
  cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: [],
});

const circuit = (w: Words): Move => {
  const crouch: Step = {
    hips: [-32, 59], lean: 93, curl: -4, nod: -26, arms: { to: [29, 4, 21], bend: [-1, 0, 0.5], open: true, fingers: [90] },
    legs: { ...heelUp(-10, 12, 30), bend: [1, 0.4, 0.1] },
  };
  // Push-ups: hands and toes stay put, one straight line from head to heels.
  const press = (hips: [number, number], lean: number, toes: number, bend: V3): Step => ({
    hips, lean, curl: -2, nod: -8,
    arms: { to: [39, 4, 24], bend, open: true, fingers: [90] },
    legs: { to: [-93.4, 18.9, 14], toes: [toes, 0], bend: [1, 0.4, 0.1] },
  });
  const high = press([-12, 43], 73.5, 16, [-1, 0, 0.6]);
  const low = lungeLow(-14);
  // Up off the floor, hands on hips: between the push-ups and the lunges, and again before the next squat.
  const stand = proud({ hips: [0, 92.5], arms: { to: [3, 101.5, 17], bend: [-0.5, 0, 1] }, legs: { to: foot(0, 12), toes: [90, 8], bend: [1, 0.2, 0.1] } }) as Step;
  return {
    view: [24, 12], loop: 'round',
    steps: [
      proud({ say: w.says[0], hips: [-26, 54], lean: 36, nod: -12, arms: ARMS_AHEAD, legs: { to: foot(0, 14), toes: [90, 14], bend: [1, 0.3, 0.3] } }),
      crouch,
      { ...high, say: w.says[1] },
      { ...press([-9, 25], 85.7, 8, [-1, 0.3, 0.8]), say: w.says[2] },
      high,
      crouch,
      stand,
      proud({ ...low, say: w.says[3], arms: { to: [low.hips[0] + 3, low.hips[1] + 9, 17], bend: [-0.5, 0, 1] } }),
      stand,
    ],
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: [],
  };
};

/** Boxing gloves over both fists. */
const gloves = (b: Body): Solid[] => [b.armR, b.armL].map((a): Solid => ({ t: 'ball', c: at(a.c, [unit(sub(a.c, a.b)), 2.5]), r: 7, bias: 6 }));

/** Toes at `deg` round towards the viewer from straight ahead, whichever way the body has turned. */
const toesAt = (side: 'r' | 'l', turn: number, deg: number, raise = 90): [number, number] => [raise, side === 'r' ? deg + turn : -turn - deg];

/** A fighter's stance, left foot and left shoulder in front, both fists by the chin. */
const STANCE = {
  left: { to: left(20, 8, -9), toes: toesAt('l', -38, 24), bend: left(1, 0.2, -0.1) } as Limb,
  right: { to: [-24, 14, 15], toes: toesAt('r', -38, 70, 62), bend: [1, 0.2, 0.4] } as Limb,
  guardL: { to: left(28, 140, -1), bend: left(0.1, -1, -0.3) } as Limb,
  guardR: { to: [16, 140, 9], bend: [0, -1, 0.5] } as Limb,
};
const fighter = (more: Partial<Step>): Step => ({
  hips: [-3, 86, 2], lean: 7, curl: -2, nod: 8, turn: -38, look: 38,
  arms: { r: STANCE.guardR, l: STANCE.guardL }, legs: { r: STANCE.right, l: STANCE.left }, ...more,
});
/** The straight left: the shoulder goes with it, the other fist stays home. */
const JAB: Partial<Step> = { hips: [4, 86, 2], turn: -46, twist: -14, look: 58, arms: { r: { ...STANCE.guardR, to: [20, 139, 10] }, l: { to: left(79, 142, 1), bend: left(0, -1, -0.4) } }, legs: { r: STANCE.right, l: { ...STANCE.left, toes: toesAt('l', -46, 24) } } };
/** The straight right: back heel lifts, hips and shoulders turn in behind it. */
const CROSS: Partial<Step> = {
  hips: [6, 84, 2], turn: 8, twist: 38, look: -44, lean: 10,
  arms: { r: { to: [82, 142, 2], bend: [0, -1, 0.5] }, l: { to: left(24, 139, -10), bend: left(0.1, -1, -0.4) } },
  legs: { r: { to: [-20, 19, 15], toes: toesAt('r', 8, 8, 38), bend: [1, 0, 0.1] }, l: { ...STANCE.left, toes: toesAt('l', 8, 24) } },
};
/** The left hook: a small step in, elbow up level with the fist, the whole body turning right. */
const HOOK: Partial<Step> = {
  hips: [31, 84, 0], turn: -52, twist: -30, look: 68, lean: 6,
  arms: { r: { ...STANCE.guardR, to: [41, 138, 13] }, l: { to: left(82, 138, -13), bend: left(0.1, 0.1, -1) } },
  legs: { r: { ...STANCE.right, to: [3, 14, 15] }, l: { to: left(45, 12, -9), toes: toesAt('l', -52, 62, 70), bend: left(1, 0.1, 0) } },
};

/** Every punch goes out from the guard and comes straight back to it. */
const boxing = (w: Words): Move => ({
  view: 20, loop: 'round',
  steps: [fighter({ say: w.says[0] }), fighter({ ...JAB, say: w.says[1] }), fighter({}), fighter({ ...CROSS, say: w.says[2] })],
  kit: gloves,
  cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: ['hands'],
});

const heavyBag = (w: Words): Move => ({
  view: 20, loop: 'round',
  steps: [fighter({ say: w.says[0] }), fighter({ ...CROSS, say: w.says[1] }), fighter({}), fighter({ ...HOOK, say: w.says[2] })],
  kit: (b, t) => {
    // The bag gives a little when it is hit.
    const push = t === 1 ? 4 : t === 1.5 ? 3 : t === 3 ? 1 : 0;
    const x = 107 + push;
    return [
      { t: 'disc', c: [x, 122, 0], axis: unit([push / 100, 1, 0]), r: 17, thick: 96, bias: -8 },
      ...[[12, 0], [-12, 0], [0, 12], [0, -12]].map(([dx, dz]) => wire([[x + dx, 170, dz], [107, 204, 0]], 0.6, -9)),
      post([107, 204, 0], [107, 222, 0], 2, -9),
      ...gloves(b),
    ];
  },
  cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: ['hands'],
});

const frontKick = (w: Words): Move => {
  const stand = { to: left(4, 8, -5), toes: [90, 26], bend: left(1, 0.2, -0.3) } as Limb;
  const guard = { r: { to: [22, 140, 12], bend: [0, -1, 0.5] } as Limb, l: { to: left(28, 142, -8), bend: left(0, -1, -0.5) } as Limb };
  return {
    view: 22,
    steps: [
      fighter({ say: w.says[0] }),
      { say: w.says[1], hips: [-2, 90, 0], lean: 0, curl: -4, nod: 4, turn: -14, look: 14, arms: guard, legs: { l: stand, r: { to: [26, 72, 8], toes: [84, 0], bend: [1, 1, 0] } } },
      { say: w.says[2], hips: [2, 90, 0], lean: -16, curl: 4, nod: 14, turn: -8, look: 8, arms: guard, legs: { l: stand, r: { to: [84, 107, 6], toes: [158, 0], bend: [0.4, 1, 0] } } },
    ],
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: ['feet'],
  };
};

const football = (w: Words): Move => {
  const ballAt = (t: number): V3 => (t <= 2 ? [32, 11, 11] : t < 3 ? [72, 28, 9] : t === 3 ? [124, 56, 6] : [32, 11, 11]);
  const plant: Limb = { to: left(24, 8, -8), toes: [90, 4], bend: left(1, 0.2, 0) };
  /** A running step with the hips at x. */
  const jog = (x: number): Step => ({
    hips: [x, 90, 0], lean: 8, curl: -5, nod: 14, arms: { r: { upper: [32, 14], lower: [80, 0] }, l: { upper: [-36, 16], lower: [14, 6] } },
    legs: { r: { to: [x - 18, 22, 9], toes: [44, 0], bend: [1, 0, 0] }, l: { to: left(x + 28, 20, -8), toes: [100, 0], bend: left(1, 0.3, 0) } },
  });
  return {
    view: 20, loop: 'round',
    steps: [
      { ...jog(-46), say: w.says[0] },
      { say: w.says[1], hips: [2, 88, 0], lean: 6, curl: -5, nod: 20, twist: 12, arms: { r: { upper: [-34, 20], lower: [-8, 10] }, l: { upper: [38, 58], lower: [60, 40] } },
        legs: { l: plant, r: { to: [-52, 60, 12], toes: [-30, 0], bend: [1, -0.5, 0.2] } } },
      { say: w.says[2], hips: [14, 87, 0], lean: 10, curl: -4, nod: 24, twist: -4, arms: { r: { upper: [-20, 24], lower: [6, 12] }, l: { upper: [14, 64], lower: [36, 50] } },
        legs: { l: plant, r: { to: [21, 22, 11], toes: [44, -4], bend: [1, 0, 0.1] } } },
      { say: w.says[3], hips: [22, 91, 0], lean: 2, curl: -4, nod: 8, twist: 14, arms: { r: { upper: [-42, 22], lower: [-18, 12] }, l: { upper: [46, 46], lower: [70, 24] } },
        legs: { l: { ...heelUp(24, 8, 14), bend: [1, 0.1, 0] }, r: { to: [82, 58, 4], toes: [106, -4], bend: [0.6, 1, 0.1] } } },
      // And he runs on: the next one is a new run-up, not a slide back.
      jog(58),
    ],
    kit: (_, t) => (t > 3 ? [] : [ball(ballAt(t), 11)]),
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: [],
  };
};

const basketball = (w: Words): Move => {
  /** Right hand under and behind the ball, left hand on its side. */
  const holding = (x: number, y: number): Pair => ({
    r: { to: [x - 8, y - 5, 9], bend: [0.6, -1, 0.3], open: true, fingers: [165] },
    l: { to: left(x + 1, y, -11), bend: left(0.4, -1, -0.8), open: true, fingers: [150] },
  });
  const balls: Record<string, V3> = { 0: [30, 112, 1], 0.5: [31, 136, 1], 1: [28, 172, 2], 1.5: [34, 197, 3], 2: [66, 238, 3], 2.5: [96, 250, 3] };
  return {
    view: 34, loop: 'round',
    steps: [
      proud({ say: w.says[0], hips: [-18, 74], lean: 26, nod: -10, arms: holding(30, 112), legs: { to: foot(0, 14), toes: [90, 6], bend: [1, 0.3, 0.2] } }),
      proud({ say: w.says[1], hips: [-1, 94], lean: 2, nod: -10, arms: holding(28, 172), legs: { ...heelUp(0, 13, 22), bend: [1, 0.2, 0.1] } }),
      proud({
        say: w.says[2], hips: [2, 116], lean: 2, nod: -14,
        arms: { r: { upper: [150, 2], lower: [152, 0], open: true, fingers: [70] }, l: { upper: [138, 12], lower: [160, 0], open: true } },
        legs: { upper: [2, 4], lower: [-10, 3], toes: [40, 0] },
      }),
      proud({ say: w.says[3], hips: [-12, 82], lean: 18, arms: { upper: [58, 12], lower: [80, 0], open: true }, legs: { to: foot(4, 14), toes: [90, 6], bend: [1, 0.3, 0.2] } }),
    ],
    kit: (_, t) => (balls[String(t)] ? [ball(balls[String(t)], 12, t < 2 ? -3 : 0)] : []),
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: [],
  };
};

/** A racket held at `c`, its handle running along `along`, its strings facing `face`. */
const racket = (c: V3, along: V3, face: V3): Solid[] => {
  const u = unit(along);
  const across = unit(cross(u, square(face, u, X)));
  const mid = at(c, [u, 46]);
  const loop = Array.from({ length: 33 }, (_, i): V3 => at(mid, [u, 16 * cos(i * 11.25)], [across, 12.5 * sin(i * 11.25)]));
  const strings = [-7, 0, 7].flatMap((k): Solid[] => {
    const long = 14 * Math.sqrt(1 - (k / 12.5) ** 2);
    const wide = 11.4 * Math.sqrt(1 - ((k * 1.2) / 16) ** 2);
    return [
      { t: 'wire', pts: [at(mid, [across, k], [u, -long]), at(mid, [across, k], [u, long])], r: 0.3 },
      { t: 'wire', pts: [at(mid, [u, k * 1.2], [across, -wide]), at(mid, [u, k * 1.2], [across, wide])], r: 0.3 },
    ];
  });
  return [...strings, { t: 'wire', pts: loop, r: 1.2 }, rod(at(c, [u, -7]), at(c, [u, 30]), 1.5)];
};

const tennis = (w: Words): Move => {
  // Where the racket points and which way its strings face, at each step.
  const aim: [V3, V3][] = [[[0.75, 0.55, -0.35], [0.2, 0.2, 1]], [[-0.75, 0.62, 0.2], [0.4, 0, 0.9]], [[0.12, 0.08, 1], [1, 0.05, -0.1]], [[-0.45, 0.35, -0.82], [0.3, 0.9, 0.2]]];
  const pick = (t: number, i: 0 | 1): V3 => {
    const k = Math.floor(t);
    return unit(mix3(unit(aim[k % 4][i]), unit(aim[(k + 1) % 4][i]), t - k));
  };
  const balls: Record<string, V3> = { 1: [128, 74, 40], 1.5: [88, 84, 54], 2: [56, 101, 82], 2.5: [92, 112, 30], 3: [130, 128, 4] };
  return {
    view: [54, 10], loop: 'round',
    steps: [
      proud({
        say: w.says[0], hips: [-10, 82], lean: 18, nod: -4,
        arms: { r: { to: [30, 104, 6], bend: [-0.4, -1, 0.7] }, l: { to: left(40, 112, -2), bend: left(-0.3, -1, -0.7), open: true } },
        legs: { to: foot(0, 20), toes: [90, 12], bend: [1, 0.2, 0.2] },
      }),
      {
        say: w.says[1], hips: [-10, 82, 4], turn: -72, twist: -18, look: 66, lean: 8, curl: -4,
        arms: { r: { to: [-46, 124, 30], bend: [-0.4, -0.7, 0.6] }, l: { to: left(38, 124, 26), bend: left(0.2, -1, 0.3), open: true } },
        legs: { r: { to: [-24, 8, 16], toes: toesAt('r', -72, 76), bend: [0.4, 0.2, 1] }, l: { to: left(16, 8, -6), toes: toesAt('l', -72, 44), bend: left(1, 0.2, 0.4) } },
      },
      {
        say: w.says[2], hips: [4, 84, 4], turn: -14, twist: 8, lean: 8, curl: -4,
        arms: { r: { to: [44, 98, 38], bend: [-0.6, -1, 0.5] }, l: { to: left(12, 118, -26), bend: left(-0.3, -1, -0.6), open: true } },
        legs: { r: { to: [-24, 17, 14], toes: toesAt('r', -14, 40, 44), bend: [1, 0, 0.3] }, l: { to: left(24, 8, -8), toes: toesAt('l', -14, 20), bend: left(1, 0.2, -0.1) } },
      },
      {
        say: w.says[3], hips: [8, 88, 2], turn: 22, twist: 34, look: -50, lean: 6, curl: -4,
        arms: { r: { to: [24, 146, -24], bend: [0.8, 0.1, 0.6] }, l: { to: left(16, 130, -24), bend: left(0, -1, -0.6), open: true } },
        legs: { r: { to: [-18, 20, 12], toes: toesAt('r', 22, 16, 32), bend: [1, 0, 0.1] }, l: { to: left(24, 8, -8), toes: toesAt('l', 22, 20), bend: left(1, 0.2, -0.1) } },
      },
    ],
    kit: (b, t) => [...racket(b.armR.c, pick(t, 0), pick(t, 1)), ...(balls[String(t)] ? [ball(balls[String(t)], 4.5)] : [])],
    cue: w.cue, tips: w.tips, breathe: w.breathe, arrows: [],
  };
};

export const LUNGES_CARDIO: Record<string, Move> = {
  // ── Split squats and lunges
  'bulgarian-split-squat': bulgarian('dumbbells', {
    says: [
      'Sit on the edge of a knee-high bench and stretch one leg out straight. Where that heel lands is where your front foot goes.',
      'Stand up on that foot, a dumbbell in each hand, and rest the laces of the other foot on the bench behind you.',
      'Bend the front knee and sink straight down until that thigh is level with the floor. Push the floor away to stand. Swap legs after the set.',
    ],
    cue: 'The front leg does the work. The back foot is only there for balance, so don\'t push off the bench.',
    tips: ['Front heel stays flat, knee points the same way as the toes', 'Too wobbly? Hold a post with one hand, one dumbbell in the other', 'You should feel it in the front thigh and that side\'s buttock'],
    breathe: 'Breathe in as you sink down, out as you push back up.',
  }),
  'bb-bulgarian-split-squat': bulgarian('bar', {
    says: [
      'Put a knee-high bench a big step behind a rack. With the bar at armpit height, duck under and rest it across your upper back, hands wide.',
      'Stand up to lift it off and step back. Rest the laces of one foot on the bench, the front foot two foot-lengths ahead of it.',
      'Sink straight down until the front thigh is level, chest up. Push through the whole front foot to stand. Swap legs after the set.',
    ],
    cue: 'Learn it with dumbbells first. If you lose your balance, a bar on your back is much harder to save.',
    tips: ['Stay over the rack\'s safety bars, set just below your lowest point', 'To finish, stand on both feet and walk the bar back to its hooks', 'You should feel it in the front thigh and that side\'s buttock'],
    breathe: 'Take a big breath and hold it on the way down. Let it out as you stand up.',
  }),
  'smith-bulgarian-split-squat': bulgarian('smith', {
    says: [
      'A Smith machine\'s bar slides on rails. Put a knee-high bench behind it, set the bar level with your armpits and duck under, bar on your upper back.',
      'Put one foot a good step ahead and the laces of the other on the bench. Push up a little and twist the bar off its hooks.',
      'Sink straight down until the front thigh is level with the floor. Push up through the whole front foot. Swap legs after the set.',
    ],
    cue: 'The bar only goes straight up and down, so put the front foot a good step ahead of it.',
    tips: ['Twist the bar back on to its hooks before you step out', 'Set the safety stops just below your lowest point', 'You should feel it in the front thigh, not the back one'],
    breathe: 'Breathe in as the bar goes down, out as you push it up.',
  }),
  'bb-split-squat': splitSquat('bar', {
    says: [
      'Set a bar on a rack level with your armpits. Duck under and rest it across your upper back, not your neck, hands wider than your shoulders.',
      'Stand up to lift it off and take two steps back. Put one foot nearly a metre in front of the other, feet hip width apart, back heel up.',
      'Drop straight down until the back knee is just above the floor, front shin upright. Push up. Your feet never move. Swap legs after the set.',
    ],
    cue: 'Go down like a lift in a shaft: straight down and straight up, not forwards.',
    tips: ['Stay over the rack\'s safety bars, set just below your lowest point', 'To finish, feet together, then walk the bar back to its hooks', 'You should feel it in the front thigh and that side\'s buttock'],
    breathe: 'Take a big breath and hold it on the way down. Let it out as you stand up.',
  }),
  'ffe-split-squat': splitSquat('dumbbells', {
    says: [
      'Put one whole foot on a low step or thick plate and the other nearly a metre behind it, heel up. Hold a dumbbell at each side.',
      'Sink straight down until the back knee is just above the floor and your hips are below the front knee. Push up. Swap legs after the set.',
    ],
    cue: 'The step lets you go deeper than an ordinary split squat, so use all of that depth.',
    tips: ['A step as high as your hand is wide is plenty', 'Front heel stays flat on the step', 'You should feel a stretch at the front of the back leg\'s hip'],
    breathe: 'Breathe in as you sink down, out as you push back up.',
  }, 13),
  'bb-lunge': lunge('bar', 1, {
    says: [
      'Set a bar on a rack level with your armpits. Duck under and rest it across your upper back, not your neck, hands wider than your shoulders.',
      'Stand up to lift it off and take three steps back, so there is clear floor in front of you. Stand tall, feet under your hips.',
      'Take one long step forward, nearly a metre. The back foot stays put.',
      'Land heel first, then the whole foot, and drop the back knee to just above the floor, front shin upright. Push off the front foot, back to the start. Then the other leg.',
    ],
    cue: 'Step long. If the front knee goes well past your toes, the step was too short.',
    tips: ['Learn it with dumbbells first. Stop with two good reps to spare', 'To finish, walk the bar back in and lower it on to its hooks', 'You should feel it in the front thigh and that side\'s buttock'],
    breathe: 'Breathe in as you step and sink, out as you push back.',
  }),
  'db-lunge': lunge('dumbbells', 1, {
    says: [
      'Stand tall with a dumbbell hanging at each side, palms facing your legs, feet under your hips.',
      'Take one long step forward, nearly a metre. Let the dumbbells hang still.',
      'Land heel first, then the whole foot, and lower until the back knee is just above the floor. Push hard off the front foot, back to standing. Then the other leg.',
    ],
    cue: 'Go down, not forwards: chest up and front shin close to upright at the bottom.',
    tips: ['Feet hip width apart, not one behind the other on a line', 'Don\'t swing the dumbbells to help', 'You should feel it in the front thigh and that side\'s buttock'],
    breathe: 'Breathe in as you step and sink, out as you push back.',
  }),
  'reverse-lunge': lunge('dumbbells', -1, {
    says: [
      'Stand tall with a dumbbell hanging at each side, feet under your hips.',
      'Keep one foot planted. Reach the other straight back in a long step, nearly a metre.',
      'Land on the ball of that foot and lower the back knee to just above the floor, front shin upright. Push through the planted foot to stand. Then the other leg.',
    ],
    cue: 'Your weight stays on the front foot the whole time. The back foot only touches down lightly.',
    tips: ['The front foot never lifts, not even the heel', 'Chest up, don\'t fold over the front thigh', 'You should feel it in the front thigh and that side\'s buttock'],
    breathe: 'Breathe in as you step back and sink, out as you stand up.',
  }),
  'walking-lunge': walkingLunge({
    says: [
      'Stand tall with a dumbbell at each side and at least ten steps of clear floor in front of you.',
      'Take a long step, nearly a metre, and lower until the back knee is just above the floor, chest up.',
      'Push through the front foot and bring the back foot up beside it. You have moved one step forward.',
      'Step straight into the next lunge with the other leg. Carry on across the room, then turn round.',
    ],
    cue: 'Get your balance each time you stand up, before you take the next step.',
    tips: ['Front shin upright at the bottom, heel down', 'Look ahead, not down at your feet', 'You should feel it in your thighs and buttocks'],
    breathe: 'Breathe in as you step and sink, out as you stand up.',
  }),
  'step-through-lunge': stepThrough({
    says: [
      'Hold a dumbbell at each side. Step one foot back nearly a metre and lower that knee to just above the floor. The front foot stays put.',
      'Push up through the planted foot and bring the back leg past it, knee high, without touching down.',
      'Land that same leg in front and sink into a forward lunge. Push off it and swing it back again: one rep. Swap legs after the set.',
    ],
    cue: 'One foot never leaves its spot. The other swings from behind you to in front of you.',
    tips: ['Stand right up tall in the middle', 'Too wobbly? Tap the foot down as it passes, or drop the weights', 'You should feel it in the buttock of the planted leg'],
    breathe: 'Breathe in as you sink into each lunge, out as you rise.',
  }),
  'curtsy-lunge': curtsy({
    says: [
      'Stand tall, feet under your hips, a dumbbell hanging at each side.',
      'Step one foot back and across, behind the other leg, as if curtsying. Hips and chest keep facing the front.',
      'Bend both knees until the back one is just above the floor, behind your front heel. Push through the front foot to stand. Then swap legs.',
    ],
    cue: 'Keep the front knee pointing over your toes. If it falls inwards, step less far across.',
    tips: ['Your hips face forward, they don\'t turn with the back leg', 'Front heel stays flat', 'You should feel it in the outside of the front leg\'s buttock'],
    breathe: 'Breathe in as you step back and sink, out as you stand up.',
  }),
  'lateral-lunge': lateralLunge({
    says: [
      'Stand with your feet under your hips. Hold one dumbbell upright against your chest with both hands.',
      'Take a big step straight out to the side, about twice the width of your shoulders, toes still pointing forward.',
      'Put the whole foot down and sit your hips back over it, other leg straight. Push off the bent leg, back to standing. Then swap sides.',
    ],
    cue: 'Only one leg bends. Push your hips back, not your knee forwards.',
    tips: ['Both heels stay flat on the floor', 'Chest up, back flat as you sit back', 'You should feel a stretch in the straight leg\'s inner thigh'],
    breathe: 'Breathe in as you step and sit back, out as you push off.',
  }),
  'cossack-squat': cossack({
    says: [
      'Stand with your feet about twice as wide as your shoulders, toes turned out a little. Hold your arms out in front.',
      'Sink down over one foot as low as you can, heel flat. The other leg stays straight and its toes point up.',
      'Push up through the bent leg and move back to the middle, staying fairly low.',
      'Now sink to the other side. Go only as low as you can with the bent leg\'s heel on the floor.',
    ],
    cue: 'The heel of the bent leg stays down and its knee points the same way as its toes.',
    tips: ['Chest up. Hold on to a post in front if you tip backwards', 'Start shallow and go a little lower each week', 'You should feel a stretch in the straight leg\'s inner thigh'],
    breathe: 'Breathe in as you sink to the side, out as you push back up.',
  }),
  'jump-lunge': jumpLunge({
    says: [
      'Start low in a lunge, feet nearly a metre apart, back knee just above the floor, opposite arm to your front leg forward.',
      'Swing your arms, jump straight up off both feet and swap your legs over in the air.',
      'Land softly with the other foot in front, ball of the foot then heel, and sink straight down into the next lunge. Then jump again.',
    ],
    cue: 'Land quietly on bent knees. If you land with a thud or wobble, stop and rest.',
    tips: ['Chest up, land with your feet hip width apart', 'Get steady at ordinary lunges before you add the jump', 'You should feel it in your thighs and buttocks'],
    breathe: 'Breathe out as you jump, in as you land and sink.',
  }),

  // ── On one leg
  'pistol-squat': pistol({
    says: [
      'Stand on one leg. Hold the other leg straight out just ahead of you, off the floor, and lift your arms in front for balance.',
      'Sit back and down slowly on one leg as low as you can, heel flat, free leg straight out in front. Push up to stand. Swap legs after the set.',
    ],
    cue: 'Your standing heel stays down. New to it? Sit down to a bench on one leg, and use both legs to get up.',
    tips: ['Reach your arms forward as you sit back', 'Standing knee points over the toes, not inwards', 'You should feel it in the front of the standing thigh'],
    breathe: 'Breathe in as you sink down, out as you push up.',
  }),
  'shrimp-squat': shrimp({
    says: [
      'Stand on one leg. Fold the other knee and hold that foot behind you with the hand on the same side. Other arm out in front.',
      'Lean forward a little and lower until the folded knee gently touches the floor behind your heel. Push back up. Swap legs after the set.',
    ],
    cue: 'You keep hold of the back foot the whole time. The knee touches down softly, it doesn\'t drop.',
    tips: ['Standing heel stays flat', 'Put a thick cushion where the knee lands, then a thinner one', 'You should feel it in the front of the standing thigh'],
    breathe: 'Breathe in as you lower the knee, out as you push up.',
  }),
  'skater-squat': skater({
    says: [
      'Stand on one leg with the other knee bent and that foot off the floor behind you. Nothing holds it. Arms by your sides.',
      'Lean forward, reach both arms ahead and lower until the back knee lightly touches the floor. Push back up. Swap legs after the set.',
    ],
    cue: 'Your back foot never touches the floor. Only the knee does, and only lightly.',
    tips: ['Lean from the hips and keep your back flat', 'Start with a few mats piled under the knee, then take them away', 'You should feel it in the standing thigh and buttock'],
    breathe: 'Breathe in as you lower the knee, out as you push up.',
  }),
  'step-up': stepUp({
    says: [
      'Stand facing a steady box about knee height, a dumbbell at each side. Put one whole foot flat on top.',
      'Lean your weight over that foot and push down through it to rise. Don\'t bounce off the floor leg.',
      'Stand up tall and bring the other foot beside the first. Step back down with that same foot, slowly. Swap legs after the set.',
    ],
    cue: 'The leg on the box does all the lifting. If you have to spring off the floor, use a lower box.',
    tips: ['Whole foot on the box, heel included', 'Take two or three seconds to lower yourself', 'You should feel it in the thigh and buttock of the top leg'],
    breathe: 'Breathe out as you step up, in as you lower yourself.',
  }),
  'lateral-step-up': lateralStepUp({
    says: [
      'Stand side on to a steady box about shin height, a dumbbell at each side. Put the whole of the nearer foot on top, toes forward.',
      'Push down through that foot until the leg is straight. The other foot hangs beside the box. Lower it slowly to the floor. Swap sides after the set.',
    ],
    cue: 'Only tap the floor at the bottom. The leg on the box does the work both ways.',
    tips: ['Hips level, don\'t let the free side drop', 'Knee points over the toes, not inwards', 'You should feel it in the thigh of the leg on the box'],
    breathe: 'Breathe out as you push up, in as you lower the foot.',
  }),

  // ── Jumps
  'box-jump': boxJump({
    says: [
      'Stand half a step back from a steady box, feet hip width apart. Dip into a quarter squat and swing your arms back.',
      'Swing your arms forward and jump up, pulling your knees up so your feet clear the edge easily.',
      'Land softly with both whole feet in the middle of the box, knees bent, in the same quarter squat you jumped from.',
      'Stand up straight on top of the box.',
      'Step back down one foot at a time. Don\'t jump down. Set yourself again before the next one.',
    ],
    cue: 'If you have to land in a deep squat, the box is too high. Start with one about knee height.',
    tips: ['Knees point over your toes when you land, never inwards', 'Land so quietly that nobody looks round', 'You should feel it in your thighs and buttocks'],
    breathe: 'Breathe in as you dip, out as you jump, then normally as you step down.',
  }),
  'broad-jump': broadJump({
    says: [
      'Stand with your toes behind a line, feet hip width apart. Dip into a quarter squat and swing your arms back.',
      'Swing your arms forward and up, lean out over the line and push off hard until your legs are straight.',
      'Pull your knees up in the air and reach your feet out in front of you.',
      'Land on both feet at once, heels then toes, sink into bent knees and hold still. Stand up, walk back and go again.',
    ],
    cue: 'It only counts if you can hold still where you land. If you stumble, jump a little less far.',
    tips: ['Jump out and up, not just along the floor', 'Knees point over your toes when you land', 'You should feel it in your thighs and buttocks'],
    breathe: 'Breathe in as you dip, out as you jump.',
  }),
  'depth-jump': depthJump({
    says: [
      'Not for beginners: get box jumps and broad jumps right first. Stand tall on a low, steady box, no higher than your knee, toes near the edge.',
      'Step off with one foot, as if walking off it. Don\'t jump.',
      'Land on both feet at the same moment, balls of the feet first, knees bent, arms back.',
      'Spring straight up at once, as high as you can, arms overhead.',
      'Land softly on bent knees and hold still. Then step back up on the box for the next one.',
    ],
    cue: 'Leave the floor as if it were hot. If you sink low or pause when you land, use a lower box.',
    tips: ['Knees point over your toes, never inwards', 'Five at most in a set, with a full rest between sets', 'You should feel it in your thighs, buttocks and calves'],
    breathe: 'Breathe in before you step off, out as you spring up.',
  }),
  'tuck-jump': tuckJump({
    says: [
      'Stand with your feet hip width apart. Dip into a quarter squat and swing your arms back.',
      'Swing your arms up and jump straight up, pushing right through your toes.',
      'At the top, pull both knees up to your chest.',
      'Drop your legs and land softly, balls of the feet first, knees bent and over your toes. Steady yourself before the next one.',
    ],
    cue: 'Bring your knees up to your chest, not your chest down to your knees.',
    tips: ['Start with single jumps. Get steady before each one', 'Stop when you can\'t land quietly any more', 'You should feel it in your thighs and stomach'],
    breathe: 'Breathe out as you jump, in as you land.',
  }),
  'pogo-jump': pogo({
    says: [
      'Stand tall on the balls of your feet, heels just off the floor, knees almost straight, elbows bent.',
      'Bounce straight up off your ankles, legs long, toes pulled up a little.',
      'Land on the balls of your feet, heels still off the floor, and bounce again at once.',
    ],
    cue: 'The spring comes from your ankles. If your knees bend a lot, you are doing squat jumps.',
    tips: ['Your heels never touch the floor', 'Small, quick bounces, about ten to a set', 'You should feel it in your calves'],
    breathe: 'Short, easy breaths in time with the bounces. Don\'t hold it.',
  }),
  'jumping-jacks': jumpingJack({
    says: [
      'Stand tall with your feet together and your arms by your sides.',
      'Jump your feet out wider than your shoulders and swing your arms out and up overhead. Then jump straight back in and go again.',
    ],
    cue: 'Arms and legs move together: feet out as the hands go up, feet in as they come down.',
    tips: ['Land on the balls of your feet, knees soft', 'If jumping hurts, step one foot out at a time instead', 'You should feel it in your calves and shoulders'],
    breathe: 'Breathe in as you jump out, out as you jump in, or just steadily.',
  }),
  'high-knees': onTheSpot(
    { to: [38, 54, 8], toes: [84, 0], bend: [1, 1, 0] },
    { r: { to: [6, 24, 8], toes: [58, 0], bend: [1, 0.2, 0] }, l: { to: [2, 21, 8], toes: [54, 0], bend: [1, 0.2, 0] } },
    {
      says: [
        'Run on the spot. Bring one knee up level with your hip, opposite arm forward, and stay tall on the ball of the other foot.',
        'Change legs with a quick, light hop, both feet just off the floor.',
        'Bring the other knee up just as high. Keep going, left and right, for twenty to thirty seconds.',
      ],
      cue: 'Knee as high as your hip every time. Don\'t lean back to make it look higher.',
      tips: ['Chest up, land on the balls of your feet', 'Quick and quiet, no stamping', 'You should feel it in the fronts of your hips and thighs'],
      breathe: 'Quick, steady breaths in and out. Don\'t hold it.',
    },
    { lean: 1 }, { r: elbows.behind, l: elbows.forward }, 24,
  ),
  'butt-kicks': onTheSpot(
    { to: [-24, 87, 8], toes: [-40, 0], bend: [0.2, -1, 0] },
    { r: { to: [-16, 30, 8], toes: [30, 0], bend: [1, -0.1, 0] }, l: { to: [-8, 23, 8], toes: [46, 0], bend: [1, 0, 0] } },
    {
      says: [
        'Jog on the spot. Flick one heel up towards your buttock while you stand tall on the ball of the other foot.',
        'Change legs with a quick, light hop, both feet just off the floor.',
        'Flick the other heel up. Keep going, left and right, for twenty to thirty seconds, arms swinging as if you were running.',
      ],
      cue: 'Your knees stay pointing down at the floor. Only the lower legs swing back.',
      tips: ['Stay tall, don\'t tip forward', 'Land softly on the balls of your feet', 'You should feel it in the backs of your thighs'],
      breathe: 'Quick, steady breaths in and out. Don\'t hold it.',
    },
    { lean: 4 }, { r: elbows.behind, l: elbows.forward }, 14,
  ),
  'jump-rope': jumpRope({
    says: [
      'Stand on the middle of the rope with both feet and pull the handles up beside you. They should reach your armpits.',
      'Start with the rope behind your heels, elbows by your ribs, hands level with your hips. Swing it over your head with your wrists.',
      'As the rope reaches your toes, hop just high enough to let it pass under both feet.',
      'Land on the balls of your feet, knees soft, as the rope comes up behind you. Keep turning it.',
    ],
    cue: 'Turn the rope with your wrists, not your arms. If your hands drift up and out, the rope gets too short.',
    tips: ['Little hops, only a few centimetres high', 'Your upper arms stay still beside your ribs', 'You should feel it in your calves'],
    breathe: 'Easy, steady breaths. Don\'t hold it while you learn the rhythm.',
  }),
  'double-unders': doubleUnders({
    says: [
      'The rope goes under you twice in one jump. Skip normally to find a rhythm, then dip your knees slightly and jump higher than usual.',
      'Flick your wrists fast so the rope whips under your feet once as you go up.',
      'Spin it round and under a second time while you are still in the air.',
      'Land softly on the balls of your feet, knees soft. Skip a few ordinary ones, then try again.',
    ],
    cue: 'Jump higher, not wilder: keep your legs nearly straight and let your wrists speed up the rope.',
    tips: ['Hands stay low, just in front of your hips', 'Don\'t kick your heels back or tuck your knees', 'Learn it as three ordinary skips, then one double'],
    breathe: 'Short, steady breaths. Don\'t hold it through the jumps.',
  }),

  // ── Running and walking
  'treadmill-run': treadmillGait(RUN, {
    says: [
      'Clip the safety cord to your clothes. Stand with a foot on each side of the belt, hold the rails and start it at walking speed.',
      'Step on, walk for a few minutes, then build up to a run. Each foot lands right under your hips, knee soft.',
      'Push off behind you so both feet leave the belt for a moment. Opposite arm and leg go forward together.',
      'Land on the other foot and keep going. To stop, slow to a walk for a few minutes, press stop and hold the rails until the belt is still.',
    ],
    cue: 'Run tall in the middle of the belt and let go of the rails. Holding on spoils your stride.',
    tips: ['Look straight ahead, not at your feet or the screen', 'Quick, quiet steps, no stamping', 'Your trunk stays tall and still as your arms and legs swing'],
    breathe: 'Breathe steadily, in for two or three steps and out for two or three.',
  }),
  'treadmill-walk': treadmillGait(WALK, {
    says: [
      'Clip the safety cord to your clothes. Stand with a foot on each side of the belt, hold the rails and start it slowly.',
      'Step on and let go of the rails. Your heel lands first, and the opposite arm swings forward.',
      'Stand on the whole foot as the other leg swings past, then push off your toes. One foot is always on the belt.',
      'Land on the other heel and carry on. To stop, slow the belt right down, press stop and hold the rails until it is still.',
    ],
    cue: 'Let go of the rails and swing your arms. Hold on only to get on, get off or steady yourself.',
    tips: ['Your trunk stays tall, eyes ahead, shoulders loose', 'Stay near the front of the belt', 'Right speed: you breathe harder but can still talk'],
    breathe: 'Breathe normally, in and out in your own rhythm.',
  }),
  'treadmill-incline-walk': treadmillGait(WALK, {
    says: [
      'Clip the safety cord to your clothes. Stand with a foot on each side of the belt, hold the rails and start it slowly, with no slope.',
      'Step on, then raise the slope with the incline button. Take short steps, heel first, opposite arm forward.',
      'Stand up over that foot as the other leg swings past, then push the slope away behind you. Lean from the ankles a little, never from the waist.',
      'Land on the other heel and keep climbing. To stop, lower the slope, slow the belt right down, then press stop.',
    ],
    cue: 'Don\'t hang on to the rails: it does half the work for you. If you need them, lower the slope or the speed.',
    tips: ['Chest up, don\'t bend over at the hips', 'Push through your whole foot, heel too', 'You should feel it in your buttocks and calves'],
    breathe: 'Deep, steady breaths. If you can\'t say a sentence, ease off.',
  }, { climb: 9, high: 27, more: { lean: 9 } }),
  'curved-treadmill': curvedTreadmill({
    says: [
      'There is no motor: your feet turn the belt. Hold the rails first, then step on from the side into the dip. Start with slow, small steps.',
      'Let go once it rolls smoothly. Land on the rising curve just ahead of your hips.',
      'Pull the belt back under you and push off behind. The further up the front you land, the faster it goes.',
      'Land on the other foot and settle in. To stop, drop back into the dip, take short steps, hold the rails and wait until it is still.',
    ],
    cue: 'You set the speed: step further up the front curve to go faster, stay in the dip to go slower.',
    tips: ['Stay tall, with your eyes ahead', 'Quick, light steps on the balls of your feet', 'You should feel it more in the backs of your thighs'],
    breathe: 'Breathe steadily, in for two or three steps and out for two or three.',
  }),
  'outdoor-run': gait(RUN, {
    says: [
      'Walk briskly for five minutes first. Then run, each foot landing right under your hips, not way out in front.',
      'Push off behind you so both feet leave the ground for a moment. Opposite arm and leg go forward together.',
      'Land softly on the other foot and keep going. New to it? Run a minute, walk a minute. Finish with a few minutes of walking.',
    ],
    cue: 'Short, quick steps beat long ones. If your foot lands well ahead of your knee, shorten your stride.',
    tips: ['Run tall, eyes on the way ahead, shoulders down', 'Right speed: you can still talk in short sentences', 'You should feel it in your calves and thighs'],
    breathe: 'Breathe steadily, in for two or three steps and out for two or three.',
  }, { kit: (_, t) => [...floorLines(t, RUN.per, RUN.per), ...tree(passing(t, RUN.per, 130))] }),
  'outdoor-walk': gait(WALK, {
    says: [
      'Stand tall and step out. Your heel lands first, and the opposite arm swings forward.',
      'Stand on the whole foot as the other leg swings past, then push off from your toes. One foot is always on the ground.',
      'Land on the other heel and keep a steady, brisk pace. Ease off for the last few minutes.',
    ],
    cue: 'Walk as if you are slightly late for something. That is the difference between exercise and a stroll.',
    tips: ['Your trunk stays tall, eyes ahead, not down', 'Let your arms swing freely from the shoulders', 'Right speed: you breathe harder but can still talk'],
    breathe: 'Breathe normally, in and out in your own rhythm.',
  }, { kit: (_, t) => [...floorLines(t, WALK.per, WALK.per), ...tree(passing(t, WALK.per, 96), -85, 150)] }),
  'sprints': gait(SPRINT, {
    says: [
      'Jog for ten minutes first and do a few faster runs. Then run flat out, on the balls of your feet, whole body leaning forward a little.',
      'Drive one knee up to hip height as the other leg pushes you off behind. Swing your arms hard from the shoulders.',
      'Strike down under your hips with the other foot. Go for ten to twenty seconds, slow down gently, then walk until you have your breath back.',
    ],
    cue: 'Every sprint should be as fast as the first. When you slow down, rest longer or stop for the day.',
    tips: ['Elbows bent, hands swing from hip to chin', 'New to it? Four runs at three-quarter speed for the first few weeks', 'You should feel it in your buttocks and the backs of your thighs'],
    breathe: 'Breathe hard and freely as you run. Never hold it.',
  }, {
    kit: (_, t) => [
      ...floorLines(t, SPRINT.per, SPRINT.per, 26),
      ...[-26, 26].map((z): Solid => ({ t: 'wire', pts: [[-85, 0, z], [85, 0, z]], r: 0.9, bias: FAR })),
    ],
  }),
  'trail-run': gait({
    ...RUN,
    // Feet come up higher than on a road, to clear roots and stones.
    a: { ...RUN.a, legs: { ...RUN.a.legs, l: { to: [-28, 52, 6], toes: [2, 0], bend: [1, -0.5, 0] } } as Pair },
    b: { ...RUN.b, legs: { r: { to: [-42, 29, 6], toes: [24, 0], bend: [1, -0.3, 0] }, l: { to: [32, 42, 6], toes: [94, 0], bend: [1, 0.4, 0] } } },
  }, {
    says: [
      'Run on an uneven path with short, quick steps. Land softly on the middle of the foot, right under your hips, knee bent.',
      'Pick your feet up higher than on a road to clear roots and stones. Hold your elbows out a little for balance.',
      'Choose where the next foot goes and keep going. Walk the steep bits, and walk for a few minutes to finish.',
    ],
    cue: 'Watch the path about three strides ahead, not your toes. By the time you look down it is too late.',
    tips: ['Slow down on loose or wet ground', 'Wear shoes with grip, and tell someone your route', 'You should feel it in your calves, thighs and ankles'],
    breathe: 'Breathe steadily. If you are gasping on a hill, walk it.',
  }, {
    more: { nod: 14 },
    kit: (_, t) => {
      const x = (start: number) => passing(t, RUN.per, start);
      return [
        ...fir(x(150), -100, 150), ...fir(x(60), -112, 120),
        rock(x(136), 0, 13, 13), rock(x(40), 0, 11, 11), rock(x(90), 34, 9, 7), rock(x(180), -34, 12, 9),
      ];
    },
  }),
  'hill-sprints': gait(HILL_SPRINT, {
    says: [
      'Find a hill you can run up and warm up for ten minutes. Lean your whole body into it, chest up, and land on the balls of your feet.',
      'Drive the knee up high in front and push the hill away behind you until that leg is straight. Swing your arms hard.',
      'Land and drive the other knee. Go hard for ten to thirty seconds. Walk back down, get your breath and go again.',
    ],
    cue: 'Lean from the ankles, not the waist. Bending at the hips stops your legs pushing.',
    tips: ['Short, powerful steps', 'Eyes a few strides up the hill, not on your feet', 'You should feel it in your buttocks and calves'],
    breathe: 'Breathe hard and freely on the way up. Get it back on the walk down.',
  }, { climb: 13, high: 20, more: { lean: 18, nod: -4 }, kit: (_, t) => hill(13, 20, t, SPRINT.per) }),
  'stair-sprints': stairSprint({
    says: [
      'Warm up, then face a clear, dry flight of stairs. Run up, putting the front half of each foot or more on the step.',
      'Push down hard to straighten that leg as the other knee drives up past it. Pump your arms.',
      'Land on the next step and keep driving to the top. Walk down slowly with a hand on the rail, get your breath and go again.',
    ],
    cue: 'Walk down every time. Most falls happen on the way down, when your legs are tired.',
    tips: ['Look at the steps just ahead of you', 'One step at a time first. Two at a time is harder', 'You should feel it in your thighs and buttocks'],
    breathe: 'Breathe hard and freely on the way up. Never hold it.',
  }),
  'shuttle-run': shuttle({
    says: [
      'Jog for five minutes first. Mark two lines about ten big steps apart. Run hard from one to the other, leaning forward, arms pumping.',
      'Take short steps to slow down, turn half side on, drop your hips and touch the line. The foot nearer the line stays flat.',
      'Push off that foot and run back the other way.',
      'Touch the other line, facing the same side as before so both legs share the work. Keep going for the set distance or time.',
    ],
    cue: 'Bend your knees and sink to reach the line. Don\'t fold over on straight legs.',
    tips: ['Several short steps to brake, not one big stamp', 'Knee stays over the toes as you turn, never inwards', 'Shoes with good grip, on a dry floor'],
    breathe: 'Breathe hard and freely. Never hold it on the turns.',
  }),
  'hiking': hiking({
    says: [
      'Boots laced, small pack, a pole in each hand if you like. Uphill, take short steps, whole foot down, and plant the opposite pole.',
      'Lean a little into the hill and push up through the whole foot. The other leg swings past with a bent knee.',
      'Plant the other foot and the other pole. Keep a pace you could hold for an hour, and stop for water.',
    ],
    cue: 'Short steps and a steady rhythm. If you can\'t talk on the way up, you are going too fast.',
    tips: ['Check the weather, take water, tell someone your route', 'Going down, bend your knees and shorten your steps', 'You should feel it in your thighs, buttocks and calves'],
    breathe: 'Deep, steady breaths in time with your steps.',
  }),
  'rucking': rucking({
    says: [
      'Rucking is walking with a weighted rucksack. Pack the weight high and close to your back, straps tight. Chest up, heel landing first.',
      'Roll over the whole foot as the other leg swings past. Lean forward only a touch, from the ankles.',
      'Land on the other heel and keep a brisk walk. Don\'t run with the pack on.',
    ],
    cue: 'If you have to bend forward to carry it, it is too heavy. Start light and add a little each week.',
    tips: ['Shoulders down and back, not up by your ears', 'Pack stays still: if it bounces, tighten the straps', 'You should feel it in your upper back and legs'],
    breathe: 'Deep, steady breaths. You should still be able to talk.',
  }),

  // ── Machines
  'elliptical': elliptical({
    says: [
      'Hold the fixed bars in the middle. Step on to the lower pedal first, then the other: they move as you step. Take the moving handles and stand tall, feet flat.',
      'Push down and back through the whole foot, one handle pushing, one pulling. Opposite hand and foot go forward together.',
      'Now the other foot is in front. The pedals carry your feet round in one smooth loop.',
      'Keep it even, one side after the other. To stop, slow right down, wait until the pedals are still, then step off.',
    ],
    cue: 'Stand tall over your feet. If you are leaning on the handles, your legs are getting a rest.',
    tips: ['Heels stay down as much as you can', 'Push and pull the handles, don\'t just hold on', 'You should feel it in your thighs and buttocks'],
    breathe: 'Breathe steadily, in and out in time with your legs.',
  }),
  'stairmaster': stairmaster({
    says: [
      'This is the moving staircase. Hold both rails, climb on to a low step and stand still. Press start and pick the slowest speed.',
      'Put your whole foot on the next step as it comes down to you.',
      'Push down through that foot and stand up tall on it as the stairs carry you down. Lift the other foot past.',
      'Put it flat on the next step and keep climbing at the speed of the stairs. To stop, press stop and hold on until they are still.',
    ],
    cue: 'Rest your fingers on the rails. If you are hanging on them with straight arms, go slower.',
    tips: ['Stand tall, don\'t bend over the screen', 'Whole foot on every step, no tiptoes', 'You should feel it in your buttocks and thighs'],
    breathe: 'Deep, steady breaths. If you can\'t say a sentence, slow down.',
  }),
  'stair-climber': stepper({
    says: [
      'This is the kind with two pedals. Hold the rails and step on, one whole foot on each. The pedals sink to the bottom.',
      'Lift one foot and let its pedal rise while you stand on the other, that leg almost straight.',
      'Push the high pedal down as you lift the other foot. Keep swapping. To stop, let both sink to the bottom, then step off backwards.',
    ],
    cue: 'Take full, even steps. Tiny fast ones with your weight on the rails do very little.',
    tips: ['Stand tall, fingers light on the rails', 'Don\'t let a pedal bang the bottom or the top', 'You should feel it in your thighs and buttocks'],
    breathe: 'Breathe steadily, in and out in time with your steps.',
  }),
  'versaclimber': versa({
    says: [
      'Hold the side rails, step on to the pedals and strap your feet in. Get both feet level, then take the handles, about level with your face.',
      'Reach one hand high as the opposite foot comes up.',
      'Push down with the high foot, pull down with the high hand, and keep swapping. To stop, slow down, hold the rails and undo the straps before you step off.',
    ],
    cue: 'Do most of it with your legs. If your arms tire first, you are pulling yourself up instead of pushing.',
    tips: ['Some machines pair hand and foot on the same side. Just follow it', 'Stand tall, hips close to the machine', 'You should feel it in your thighs, back and shoulders'],
    breathe: 'Short, steady breaths in time with the strokes. Don\'t hold it.',
  }),
  'jacobs-ladder': jacobsLadder({
    says: [
      'Clip the belt round your hips and climb on. Hands on two rungs in front, feet on two below: one hand high, opposite foot high.',
      'The rungs come down as you climb. Lift the lower hand and lower foot together and move them up to the next free rungs.',
      'Push down through that foot and keep climbing. The higher up you go, the faster it runs. Stay still and it carries you down and stops.',
    ],
    cue: 'Climb with your legs and only steady yourself with your hands.',
    tips: ['Hips low, back flat, eyes on the rungs ahead', 'Ball of the foot on the middle of the rung', 'You should feel it in your thighs, buttocks and stomach'],
    breathe: 'Breathe steadily in time with your steps. Don\'t hold it.',
  }),
  'rowing-machine': rower({
    says: [
      'Sit down, put your feet on the plates and pull the straps tight across the widest part of your shoes. Set the lever on the wheel to about 4.',
      'Take the handle, palms down. Slide forward until your shins are upright, arms straight, leaning forward from the hips.',
      'Legs first: push the foot plates away until your legs are nearly straight. Arms stay straight, body still leaning forward.',
      'Then your body: swing back from the hips until you lean back a little, arms still straight.',
      'Arms last: pull the handle to your lower ribs. Go back in reverse: arms out, lean forward, and only then bend your knees.',
    ],
    cue: 'Legs, body, arms. Then arms, body, legs. The handle must pass your knees before they bend.',
    tips: ['Back flat, never slumped over your knees', 'Push fast, slide back twice as slowly', 'You should feel it in your legs first, then your back'],
    breathe: 'Breathe out as you push and pull, in as you slide forward.',
  }),
  'ski-erg': skiErg({
    says: [
      'Stand an arm\'s length from the machine, feet hip width apart. Reach up and take a handle in each hand just above head height.',
      'Pull down with bent arms. Let your hips go back and your knees bend so your body weight helps.',
      'Drive the handles down past your thighs until your arms are nearly straight. Then stand up tall and let your hands float back up.',
    ],
    cue: 'It is a whole-body pull. Drop your weight on to the handles, don\'t just use your arms.',
    tips: ['Fold at your hips, keep your back flat', 'Stand right up tall between pulls', 'You should feel it in the sides of your back and your stomach'],
    breathe: 'Breathe out as you pull down, in as your hands go up.',
  }),
  'stationary-bike': stationaryBike({
    says: [
      'Stand beside the bike and set the saddle level with the bone at the top of your hip.',
      'Hold the bar, put one foot on the low pedal and swing the other leg over the saddle.',
      'Sit tall, the balls of your feet on the pedals, hands resting lightly on the bar.',
      'Push one pedal forward and down.',
      'Keep pushing as the pedal comes round.',
      'At the bottom that knee is only slightly bent. Now the other foot comes over the top and takes over. Go easy for a few minutes before you stop.',
    ],
    cue: 'At the bottom your knee should be slightly bent. If your hips rock from side to side, the saddle is too high.',
    tips: ['Knees go straight up and down, not outwards', 'Sit tall, don\'t lean your weight on your hands', 'You should feel it in the fronts of your thighs'],
    breathe: 'Breathe steadily, in and out in your own rhythm.',
  }),
  'assault-bike': assaultBike({
    says: [
      'This bike has a big fan and moving handles. Stand beside it and set the saddle level with the bone at the top of your hip.',
      'Hold the handles, put one foot on the low pedal and swing the other leg over the saddle.',
      'Sit tall, the balls of your feet on the pedals, a handle in each hand.',
      'Push one foot forward and down and push the opposite handle away at the same time.',
      'Pull the other handle towards you as you go. The harder you push, the harder the fan pushes back.',
      'Change over: other foot down, other hand forward. To stop, ease off and let the fan run down before you get off.',
    ],
    cue: 'Start slower than you think. Going twice as fast feels far more than twice as hard.',
    tips: ['Chest up, don\'t curl over the handles', 'Push and pull, don\'t just hold on', 'You should feel it in your thighs, shoulders and back'],
    breathe: 'Breathe hard and freely. Don\'t hold it, even in a sprint.',
  }),
  'recumbent-bike': recumbent({
    says: [
      'Sit right back, whole back on the back rest, balls of your feet on the pedals. Slide the seat until your furthest knee is still a little bent.',
      'Hold the handles beside the seat and let one knee come up towards you.',
      'Push that pedal away from you with the ball of your foot.',
      'At the far end the knee is still a little bent.',
      'The other leg takes over. Keep the circles smooth. Make it easy for a few minutes before you stop.',
    ],
    cue: 'If your hips slide forward or a knee goes completely straight, move the seat a notch closer.',
    tips: ['Back stays flat on the back rest', 'Knees point straight ahead, not outwards', 'You should feel it in the fronts of your thighs'],
    breathe: 'Breathe steadily, in and out in your own rhythm.',
  }),
  'outdoor-cycling': roadBike({
    says: [
      'Helmet on, tyres and brakes checked. Stand beside the bike and set the saddle level with the bone at the top of your hip.',
      'Swing a leg over and stand astride the bike, both brakes on. Put one foot on the raised pedal and keep the other on the ground.',
      'Let go of the brakes, push off and sit back on the saddle. Lean forward from the hips, back long, elbows a little bent.',
      'Push one pedal forward and down with the ball of your foot.',
      'Keep pushing as the pedal comes round.',
      'At the bottom that knee is only slightly bent. The other foot takes over. To stop, squeeze both brakes gently, slide forward off the saddle and put one foot down.',
    ],
    cue: 'Turn an easier gear faster rather than grinding a hard one. It is kinder to your knees.',
    tips: ['Look well ahead, not at the front wheel', 'Your trunk stays still. Only your legs go round', 'You should feel it in the fronts of your thighs'],
    breathe: 'Breathe steadily, in and out in your own rhythm.',
  }),

  // ── Water, ropes, circuits and sport
  'swimming': swimming({
    says: [
      'This is front crawl. Lie flat, looking at the bottom of the pool. One arm reaches out in front as the other hand passes your thigh.',
      'Bend the front elbow and pull the water back under your chest. Bring the other arm forward over the water, elbow high.',
      'Now the arms have changed over. Keep your legs long and kick small and fast from the hips.',
      'As the hand by your thigh lifts out, roll to that side and turn your head with it, just enough to breathe. Face down again before that hand goes in.',
    ],
    cue: 'Roll your body to breathe. If you lift your head, your legs sink.',
    tips: ['Hips and heels stay near the surface', 'New to it? Stay where you can stand, with a lifeguard on duty', 'You should feel it in the sides of your back and shoulders'],
    breathe: 'Breathe out slowly under water, in quickly as you roll to the side.',
  }),
  'battle-ropes': battleRopes({
    says: [
      'Loop the rope round a post and hold an end in each hand. Feet wider than your hips, knees bent, chest up. Whip one arm up, one down.',
      'Swap them at once, fast enough to send waves all the way to the post. Keep going for twenty to thirty seconds, then rest.',
    ],
    cue: 'Stand close enough for the rope to hang loose. A tight rope won\'t make waves.',
    tips: ['Knees stay bent and your body stays still', 'Move from the shoulders, not just the wrists', 'You should feel it in your shoulders and stomach'],
    breathe: 'Short, steady breaths in time with the waves. Don\'t hold it.',
  }),
  'hiit-session': hiit({
    says: [
      'HIIT means short hard bursts with rests between. This example uses squat jumps. Warm up, then sink down, arms back, chest up.',
      'Swing your arms and jump up hard.',
      'Land softly on bent knees, balls of the feet first, and go straight into the next. Work for about twenty seconds.',
      'Rest for about forty seconds: stand tall or walk about until you can talk again. That is one round. Do six to ten.',
    ],
    cue: 'Work hard in the bursts and really rest in the rests. If a burst feels easy, go faster, not longer.',
    tips: ['Any move works: bike, run, skip or jump', 'Chest stays up as you land, knees never fall inwards', 'Stop when you can\'t land quietly any more'],
    breathe: 'Breathe out as you jump, in as you land. Slow it down in the rests.',
  }),
  'circuit-training': circuit({
    says: [
      'A circuit is a few exercises, one after the other. This is one example. First, about ten squats: sit down and back, chest up, heels flat.',
      'Next, push-ups. Hands under your shoulders, body straight from head to heels.',
      'Lower until your chest nearly touches the floor, then push up. Do about ten.',
      'Last, about ten lunges on each leg: a long step, back knee to just above the floor. Rest for a minute or two, then go round again.',
    ],
    cue: 'Pick exercises that use different parts of the body, so one part rests while another works.',
    tips: ['Push-ups too hard? Put your hands on a bench', 'Back stays flat and stomach tight in all three', 'Three rounds is plenty to begin with'],
    breathe: 'Breathe out on the hard part of each move, in on the easy part.',
  }),
  'boxing': boxing({
    says: [
      'This example is two punches thrown at the air. Stand half side on, one foot in front, back heel up. Fists by your chin, elbows in: the guard.',
      'Jab: shoot the front hand straight out from the chin and bring it straight back. The other fist stays by your chin.',
      'Cross: turn your back foot, hips and shoulders and send the back hand straight out. Then straight back to the guard.',
    ],
    cue: 'The power comes from turning your hips and back foot, not from your arm.',
    tips: ['Hands go back to your chin after every punch', 'Right-handed? Left foot in front. Left-handed? Right foot', 'You should feel it in your shoulders and stomach'],
    breathe: 'A short, sharp breath out with every punch.',
  }),
  'heavy-bag': heavyBag({
    says: [
      'Wrap your hands and wear gloves. Stand half side on, just over an arm\'s length from the bag, fists by your chin, back heel up.',
      'Cross: turn your back foot and hips and drive the back hand straight into the bag, wrist straight. Straight back to your chin.',
      'Hook: step in, bend the front arm like an L, elbow as high as the fist, and turn your whole body to swing it in. Back to the guard.',
    ],
    cue: 'Hit and pull straight back. Snap the bag, don\'t shove it.',
    tips: ['Wrist straight, land on the first two knuckles', 'Start at half power until your wrists are used to it', 'You should feel it in your shoulders and stomach'],
    breathe: 'A short, sharp breath out with every punch.',
  }),
  'martial-arts': frontKick({
    says: [
      'Every style differs. This example is a front kick. Stand half side on, one foot in front, both hands up by your chin.',
      'Lift the back knee high in front of you and point it at the target. Hands stay up.',
      'Snap the foot out, toes pulled back, to hit with the ball of the foot. Pull the knee back first, then put the foot down. Swap legs.',
    ],
    cue: 'Knee up first, then the kick. If the knee is low, the kick is low.',
    tips: ['Standing knee stays a little bent', 'Kick low and well before you kick high', 'You should feel it in your stomach and the front of the thigh'],
    breathe: 'Breathe out sharply as you kick, in as the foot comes back.',
  }),
  'football': football({
    says: [
      'A match mixes jogging, sprints and turns. This example is a shot. Run up at a slight angle, eyes on the ball.',
      'Plant your other foot beside the ball, pointing where you want it to go. Swing the kicking leg back, knee bent.',
      'Strike the middle of the ball with your laces, toes pointed down, ankle stiff, knee over the ball.',
      'Follow through towards the target and let your body go with it.',
    ],
    cue: 'The standing foot aims the shot. Put it beside the ball, not behind it.',
    tips: ['Lean over the ball to keep it low', 'Jog and stretch your legs before you shoot hard', 'You should feel it in the front of your hip and thigh'],
    breathe: 'Breathe steadily as you play, and out as you strike the ball.',
  }),
  'basketball': basketball({
    says: [
      'A game mixes sprints, jumps and quick turns. This example is a jump shot. Bend your knees, ball held in front of you.',
      'Rise up and lift the ball to just above your forehead. Shooting hand under it, elbow below the ball, other hand on its side.',
      'Jump straight up, straighten the arm and flick your wrist so the ball rolls off your fingers. Leave your hand up.',
      'Land softly on both feet, knees bent, close to where you took off.',
    ],
    cue: 'Your legs send the ball. The arm and wrist only aim it.',
    tips: ['Eyes on the ring from start to finish', 'Elbow points at the ring, not out to the side', 'Learn it from close in, and move back as it gets easy'],
    breathe: 'Breathe in as you bend, out as you shoot.',
  }),
  'tennis': tennis({
    says: [
      'A match is short sprints and swings. This example is a forehand. Face the net, knees bent, racket in front of you in both hands.',
      'Turn side on as the ball comes and take the racket back. Your free hand points towards the ball.',
      'Step in, turn your hips and shoulders to the net and meet the ball ahead of your body, about waist high.',
      'Let the racket swing on up and over the other shoulder. Then get back to where you started, ready again.',
    ],
    cue: 'Turn your shoulders early. If you turn late, you hit the ball beside you instead of in front.',
    tips: ['Small quick steps to get to the ball', 'Swing from low to high', 'You should feel your hips and stomach turn, not just your arm'],
    breathe: 'Breathe in as you take the racket back, out as you hit.',
  }),
};
