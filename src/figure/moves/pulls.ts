// Pull-ups, pulldowns, hangs, body rows, and stomach work on the floor.

import {
  ball, band, bench, block, disc, handleBar, pad, post, pullUpBar, pulley, rod, Solid, step, stirrup, tower, wire,
} from '../kit';
import { Body, Limb, Pair, Pose, solve } from '../body';
import { foot, Move, Step } from '../move';
import { at, mul, square, sub, unit, V3 } from '../vec';

// ─── Hanging and pulling up ─────────────────────────────────────────────────

/** Height of the pull-up bar. */
const BAR = 220;

/** Hip height for a loose, straight-armed hang with the hands `out` from the middle. */
const hangHips = (out: number, bar = BAR, shrug = 3) => bar - Math.sqrt(57.6 ** 2 - (out - 17.5) ** 2) - 48.5 - shrug;

/** Legs hanging straight, a touch in front, toes loose. */
const LEGS_STRAIGHT: Limb = { upper: [5, 2], lower: [1, 2], toes: [40, 4] };
/** Knees bent and one ankle crossed over the other behind. */
const LEGS_CROSSED: Pair = {
  r: { upper: [2, -2], lower: [-68, -8], toes: [-38, 0] },
  l: { upper: [2, -2], lower: [-58, -8], toes: [-28, 0] },
};

/** A bar hung from the ceiling, with nothing in front of the body. */
const ceilingBar = (y = BAR, half = 64, up = 20): Solid[] => [
  rod([0, y, -half], [0, y, 0], 1.7), rod([0, y, 0], [0, y, half], 1.7),
  ...[1, -1].flatMap(s => [
    post([0, y - 2, (half - 2) * s], [0, y + up, (half - 2) * s], 2, -2), block([0, y + up, (half - 2) * s], [3, 14, 12]),
  ]),
];

/** The box for getting up to the bar, clear of where the feet will hang: behind them, or in front. */
const mount = (x = -38) => step(x, 24, 34, 46);

interface PullUp {
  /** Half the hand spacing. */
  out: number;
  /** Which way the elbows point at the top. */
  elbow?: V3;
  legs?: Pair;
  view: Move['view'];
  kit?: (b: Body) => Solid[];
  /** Hips at the top, when not the usual. */
  high?: number;
  low?: number;
  say: [string, string];
  cue: string;
  tips: string[];
  breathe: string;
}

/** Hang, then chin over the bar. The face passes behind the bar and the chest comes up to it. */
const pullUp = ({ out, elbow = [0.45, -1, 0.45], legs = LEGS_STRAIGHT, view, kit = () => [...pullUpBar(BAR), mount(46)], high = 167, low, say, cue, tips, breathe }: PullUp): Move => ({
  view,
  steps: [
    { say: say[0], hips: [-1, low ?? hangHips(out)], lean: -1, shrug: 3, arms: { to: [0, BAR, out], bend: elbow }, legs },
    { say: say[1], hips: [2, high], lean: -9, curl: -13, nod: 14, arms: { to: [0, BAR, out], bend: elbow }, legs },
  ],
  kit,
  cue,
  tips,
  breathe,
  arrows: ['chest'],
});

/** Two handles running front to back, on a crossbar ahead of the face. */
const parallelBars = (out: number, bar = BAR): Solid[] => [
  ...pullUpBar(bar, 16),
  ...[1, -1].flatMap(s => [rod([16, bar, out * s], [-11, bar, out * s], 1.6)]),
];

/** A belt round the hips, seen from in front. */
function belt(b: Body): Solid {
  const [u, f, s] = b.low;
  const pts = Array.from({ length: 13 }, (_, i): V3 => {
    const w = ((i - 6) / 6) * 1.35;
    return at(b.hips, [s, Math.sin(w) * 17], [f, Math.cos(w) * 10], [u, 3 - Math.cos(w) * 2]);
  });
  return wire(pts, 1.3, 14);
}

/** A plate on a chain from a belt round the hips. */
function beltAndPlate(b: Body, r = 14, drop = 42): Solid[] {
  const [u, f, s] = b.low;
  const front = at(b.hips, [f, 10.5], [u, 1]);
  const hang: V3 = [front[0] + 4, front[1] - drop, 0];
  const top: V3 = [hang[0], hang[1] + r - 3, 0];
  return [belt(b), wire([at(front, [s, 6]), top, at(front, [s, -6])], 0.7, 16), disc(hang, [1, 0, 0], r, 4, 16)];
}

const PULL_UPS: Record<string, Move> = {
  'pull-up': pullUp({
    out: 27, view: -38,
    say: [
      'Step onto a box to reach the bar. Hold it a little wider than your shoulders, palms facing away from you. Step off and hang, arms straight.',
      'Pull your elbows down towards your ribs until your chin is over the bar. Then lower slowly until your arms are straight.',
    ],
    cue: 'Start by pulling your shoulders down away from your ears. No swinging or kicking. Step back onto the box to finish.',
    tips: ['Lift your chest up to meet the bar', 'You should feel it down the sides of your back', 'Can\'t do one yet? Start with the Assisted or Negative Pull-Up'],
    breathe: 'Breathe out as you pull yourself up, in as you lower.',
  }),
  'chin-up': pullUp({
    out: 17, elbow: [0.7, -1, 0.15], legs: LEGS_CROSSED, view: 40, high: 165.5, kit: () => [...ceilingBar(), mount()],
    say: [
      'Step onto a box to reach the bar. Hold it at shoulder width with your palms facing you. Step off and hang, arms straight, ankles crossed behind you.',
      'Pull your elbows down in front of you to your sides until your chin is over the bar. Then lower until your arms are straight.',
    ],
    cue: 'Lift your chest to the bar; don\'t just poke your chin at it. Step back onto the box to finish.',
    tips: ['Keep your elbows close to your sides', 'You should feel it in your back and the fronts of your arms', 'Can\'t do one yet? Start with the Negative or Assisted Pull-Up'],
    breathe: 'Breathe out as you pull yourself up, in as you lower.',
  }),
  'neutral-grip-pull-up': pullUp({
    out: 21, elbow: [0.5, -1, 0.15], view: [-50, 18], high: 165.5, kit: () => [...parallelBars(21), mount(46)],
    say: [
      'Step onto a box and hold the two handles that point forwards, so your palms face each other. Step off and hang with your arms straight.',
      'Pull your elbows straight down past your ribs until your chin is above your hands, face behind the crossbar. Then lower to straight arms.',
    ],
    cue: 'Keep your elbows close to your body, not out to the sides. Step back onto the box to finish.',
    tips: ['Lift your chest up between the handles', 'You should feel it down the sides of your back', 'Can\'t do one yet? Start with the Assisted or Negative Pull-Up'],
    breathe: 'Breathe out as you pull yourself up, in as you lower.',
  }),
  'wide-grip-pull-up': pullUp({
    out: 44, elbow: [0, -1, 0.3], view: -62, high: 165,
    say: [
      'Step onto a box to reach the bar. Hold it a hand and a half wider than each shoulder, palms facing away. Step off and hang, arms straight.',
      'Pull your elbows down and in towards your sides until your chin is over the bar. Then lower slowly to straight arms.',
    ],
    cue: 'Think of pushing your elbows down to the floor, chest lifted to the bar. Step back onto the box to finish.',
    tips: ['Learn the normal Pull-Up first; this one is harder', 'You should feel it high on the sides of your back', 'Bring your hands in a little if your shoulders pinch'],
    breathe: 'Breathe out as you pull yourself up, in as you lower.',
  }),
  'assisted-pull-up': pullUp({
    out: 28, view: [-32, 8], legs: { upper: [2, 2], lower: [-88, 2], toes: [-86, 0] },
    say: [
      'Set the weight, climb the steps and hold the handles, palms facing away. Kneel on the pad and let it sink until your arms are straight.',
      'Pull your elbows down to your ribs until your chin is over your hands. The pad helps push you up. Then sink slowly back down.',
    ],
    cue: 'More weight makes this one easier, not harder, because the weight helps push you up.',
    tips: ['Stay tall from knees to shoulders; don\'t sit back', 'You should feel it down the sides of your back', 'To finish, step off one foot at a time, still holding on'],
    breathe: 'Breathe out as you pull yourself up, in as you sink back down.',
    kit: b => {
      const knee = (b.legR.b[1] + b.legL.b[1]) / 2 - 10;
      const x = b.legR.b[0];
      return [
        ...[1, -1].flatMap(s => [
          post([50, 0, 33 * s], [50, BAR, 33 * s], 2.4), post([50, BAR, 33 * s], [0, BAR, 33 * s], 2),
          post([20, 0, 33 * s], [20, 30, 33 * s], 1.8), block([20, 30, 27 * s], [3, 18, 13]),
          rod([0, BAR, 18 * s], [0, BAR, 42 * s], 1.6, 2), post([52, 2.4, 33 * s], [-24, 2.4, 33 * s], 2),
        ]),
        post([50, 2.4, -33], [50, 2.4, 33], 2), post([50, 150, -33], [50, 150, 33], 2),
        post([x + 4, knee - 4, 0], [50, 92, 0], 2.2), post([50, 92, -33], [50, 92, 33], 2),
        pad([x + 9, knee, 0], [x - 40, knee, 0], 7, 40),
        block([62, 40, 0], [70, 12, 30]), block([62, 52, 0], [1, 12.5, 30]), block([62, 28, 0], [1, 12.5, 30]),
      ];
    },
  }),
  'weighted-pull-up': pullUp({
    out: 27, view: 46, kit: b => [...pullUpBar(BAR), mount(), ...beltAndPlate(b)],
    say: [
      'Buckle on a hip belt with a weight plate on its chain. Step onto a box and hold the bar just wider than your shoulders, palms away. Ease off and hang.',
      'Pull your elbows down to your ribs until your chin is over the bar, plate hanging still. Then lower slowly to straight arms.',
    ],
    cue: 'If the plate swings, you are going too fast. Step back onto the box to finish; never drop off with the plate on.',
    tips: ['Be able to do ten good ones without weight first', 'Lift your chest up to the bar', 'You should feel it down the sides of your back'],
    breathe: 'Breathe in as you hang, out as you pull up, and in again as you lower.',
  }),
  'weighted-chin-up': pullUp({
    out: 17, elbow: [0.7, -1, 0.15], view: 34, high: 165.5, kit: b => [...ceilingBar(), mount(), ...beltAndPlate(b)],
    say: [
      'Buckle on a hip belt with a weight plate on its chain. Step onto a box and hold the bar at shoulder width, palms facing you. Ease off and hang.',
      'Pull your elbows down in front of you to your sides until your chin is over the bar. Then lower slowly to straight arms.',
    ],
    cue: 'Go down to straight arms every time. Step back onto the box to finish; never drop off with the plate on.',
    tips: ['Be able to do ten good ones without weight first', 'Keep your elbows close to your sides', 'You should feel it in your back and the fronts of your arms'],
    breathe: 'Breathe in as you hang, out as you pull up, and in again as you lower.',
  }),
  'band-assisted-pull-up': pullUp({
    out: 27, view: 48,
    legs: { r: { upper: [9, -7], lower: [3, -6], toes: [78, 0] }, l: { upper: [2, 0], lower: [-50, -6], toes: [-20, 0] } },
    say: [
      'Loop a long band over the bar and through itself. From a box, hold the bar just wider than your shoulders, palms away, then put one foot in the band.',
      'Hang with straight arms, then pull your elbows down to your ribs until your chin is over the bar, foot pressing the band. Lower slowly.',
    ],
    cue: 'Keep the leg in the band straight. A thicker band helps more; change to a thinner one as you get stronger.',
    tips: ['Lift your chest up to the bar', 'You should feel it down the sides of your back', 'To finish, stand on the box before you take your foot out'],
    breathe: 'Breathe out as you pull yourself up, in as you lower.',
    kit: b => {
      const f = b.legR.c;
      const under = f[1] - 9;
      return [
        ...pullUpBar(BAR), mount(),
        band([[0, BAR - 1, -2.5], [f[0] + 5, f[1] - 2, f[2] - 5.5], [f[0] + 5, under, f[2] - 2.5], [f[0] + 5, under, f[2] + 2.5], [f[0] + 5, f[1] - 2, f[2] + 5.5], [0, BAR - 1, 2.5]], 12),
        disc([0, BAR, 0], [0, 0, 1], 3.6, 7, 6),
      ];
    },
  }),
  'negative-pull-up': {
    view: [30, 8],
    loop: 'round',
    steps: [
      {
        say: 'Stand on a box so your chin is already over the bar. Hold it just wider than your shoulders, palms facing away from you.',
        hips: [2, 147], lean: -9, curl: -13, nod: 14, arms: { to: [0, 200, 27], bend: [0.45, -1, 0.45] },
        legs: { to: foot(20, 9, 55), bend: [1, 0.2, 0] },
      },
      {
        say: 'Lift your feet off the box and hold still for a second, chin still over the bar.',
        hips: [2, 147], lean: -9, curl: -13, nod: 14, arms: { to: [0, 200, 27], bend: [0.45, -1, 0.45] },
        legs: LEGS_CROSSED,
      },
      {
        say: 'Lower yourself as slowly as you can, about five seconds. Fight it the whole way down.',
        hips: [0, 118], lean: -7, curl: -4, arms: { to: [0, 200, 27], bend: [0.45, -1, 0.45] },
        legs: LEGS_CROSSED,
      },
      {
        say: 'Finish hanging with your arms completely straight.',
        hips: [-1, hangHips(27, 200)], lean: -1, shrug: 3, arms: { to: [0, 200, 27], bend: [0.45, -1, 0.45] },
        legs: LEGS_CROSSED,
      },
      {
        say: 'Put your feet back on the box and stand up to the top again. Your legs do that part, not your arms.',
        hips: [-3, hangHips(27, 200)], lean: 1, shrug: 3, arms: { to: [0, 200, 27], bend: [0.45, -1, 0.45] },
        legs: { to: foot(20, 9, 55), bend: [1, 0.6, 0.1] },
      },
    ],
    kit: () => [...pullUpBar(200), step(36, 55, 40, 50)],
    arrows: ['chest'],
    cue: 'Only the way down counts here. When you start to drop instead of lower, stop.',
    tips: ['Keep a little pull in your shoulders at the bottom', 'You should feel it down the sides of your back', 'Once you can take ten seconds, try a full Pull-Up'],
    breathe: 'Breathe out slowly all the way down. Breathe in as you stand back up.',
  },
  'l-sit-pull-up': {
    view: [-20, 8],
    steps: [
      {
        say: 'Hold the bar just wider than your shoulders, palms away. Hang with straight arms and lift both legs level in front of you, knees straight.',
        hips: [3, hangHips(27, 175) + 1], lean: -7, curl: 2, shrug: 1, arms: { to: [0, 175, 27], bend: [0.45, -1, 0.45] },
        legs: { upper: [92, 0], lower: [92, 0], toes: [120, 0] },
      },
      {
        say: 'Keep your legs level and pull your elbows down to your ribs until your chin is over the bar. Then lower to straight arms.',
        hips: [4, 122], lean: -11, curl: -10, nod: 14, arms: { to: [0, 175, 27], bend: [0.45, -1, 0.45] },
        legs: { upper: [92, 0], lower: [92, 0], toes: [120, 0] },
      },
    ],
    kit: () => ceilingBar(175),
    arrows: ['chest'],
    cue: 'If your heels drop, bend your knees and hold your thighs level instead. Lower your legs and stand to finish.',
    tips: ['Learn the Pull-Up and the L-Sit on their own first', 'Only your arms move; your legs stay level', 'You should feel it in your back and your stomach'],
    breathe: 'Breathe out as you pull yourself up, in as you lower.',
  },
  'muscle-up': {
    view: [-24, 6],
    steps: [
      {
        say: 'Pick a bar with clear space above it. From a box, hold it just wider than your shoulders, palms away, wrists over the top. Step off, legs a little in front.',
        hips: [5, hangHips(26) + 1], lean: -7, curl: 6, shrug: 1, arms: { to: [0, BAR, 26], bend: [0.45, -1, 0.45] },
        legs: { upper: [16, 1], lower: [13, 1], toes: [45, 0] },
      },
      {
        say: 'Lean back and pull hard and fast, driving your elbows down, until the bar is level with your lower chest.',
        hips: [3, 184], lean: -22, curl: -4, nod: 14, arms: { to: [0, BAR, 26], bend: [0.45, -1, 0.45] },
        legs: { upper: [22, 1], lower: [14, 1], toes: [45, 0] },
      },
      {
        say: 'Throw your chest forward over the bar and let your elbows swing up behind you, so you are on top of it.',
        hips: [-26, 197], lean: 30, curl: 8, nod: -14, arms: { to: [0, BAR, 26], bend: [-1, 0.25, 0.3] },
        legs: { upper: [18, 1], lower: [6, 1], toes: [40, 0] },
      },
      {
        say: 'Push down until your arms are straight and the bar is at the top of your thighs. Come down the same way, slowly, to a hang. Step onto the box to finish.',
        hips: [-12, 229], lean: 12, curl: 4, nod: -6, arms: { to: [0, BAR, 26], bend: [-1, 0, 0.3] },
        legs: { upper: [-4, 1], lower: [-8, 1], toes: [30, 0] },
      },
    ],
    kit: () => [...pullUpBar(BAR), mount()],
    arrows: ['shoulders'],
    cue: 'It needs a much higher pull than a pull-up. If the bar only gets to your neck, you won\'t get over it.',
    tips: ['Learn chest-high pull-ups and deep dips first', 'Keep both elbows going over together', 'You should feel it in your back, then in your chest and arms'],
    breathe: 'Breathe in as you hang, then out hard as you pull and go over the bar.',
  },
  'towel-pull-up': {
    view: [-42, 8],
    steps: [
      {
        say: 'Hang two towels over the bar, shoulder width apart. From a box, grip each one, both ends together, palms facing each other. Step off, arms straight.',
        hips: [-1, hangHips(16, 200)], lean: -1, shrug: 3, arms: { to: [0, 200, 16], bend: [0.5, -1, 0.3] }, legs: LEGS_CROSSED,
      },
      {
        say: 'Squeeze the towels hard and pull your elbows down to your sides until your chin is above your hands. Then lower slowly.',
        hips: [2, 145.5], lean: -9, curl: -13, nod: 14, arms: { to: [0, 200, 16], bend: [0.5, -1, 0.3] }, legs: LEGS_CROSSED,
      },
    ],
    kit: b => [
      ...ceilingBar(), mount(46),
      ...[b.armR.c, b.armL.c].map(h => pad([h[0], BAR + 2.5, h[2]], [h[0], h[1] - 24, h[2]], 3.5, 8, [1, 0, 0], -2)),
    ],
    arrows: ['chest'],
    cue: 'Your grip will give out first. Hold higher up, near the bar, to make it easier. Step down before your hands slip.',
    tips: ['Use thick, strong towels and test them with your feet down', 'Keep your chest up and your legs still', 'You should feel it in your forearms and your back'],
    breathe: 'Breathe out as you pull yourself up, in as you lower.',
  },
};

// ─── Pulldowns ──────────────────────────────────────────────────────────────

/** Top of the seat, and the hips of someone on it. */
const SEAT = 44;

interface Station {
  /** Where the cable drops from, forward of the hips. */
  drop?: number;
  /** No thigh rollers. */
  open?: boolean;
}

/** A pulldown station: a seat, rollers over the thighs, and a pulley overhead on a boom. */
const station = ({ drop = 4, open }: Station = {}): Solid[] => [
  pad([-19, SEAT - 3, 0], [15, SEAT - 3, 0], 6, 34), post([-2, SEAT - 6, 0], [-2, 4, 0], 2.4), post([-18, 2.4, 0], [66, 2.4, 0], 2.2),
  post([66, 2.4, -20], [66, 2.4, 20], 2.2), post([66, 0, 0], [66, 218, 0], 3, -4), post([66, 218, 0], [drop - 4, 218, 0], 2.4),
  disc([drop, 212, 0], [0, 0, 1], 5, 3, 1),
  block([74, 50, 0], [84, 11, 28], 0, -8), block([74, 62, 0], [0.8, 11.2, 28], 0, -7.5), block([74, 74, 0], [0.8, 11.2, 28], 0, -7.5),
  ...(open ? [] : [
    post([66, 68, 0], [25, 68, 0], 2), rod([25, 68, -21], [25, 68, 21], 1.4),
    disc([25, 68, 13], [0, 0, 1], 6.8, 15), disc([25, 68, -13], [0, 0, 1], 6.8, 15),
  ]),
];

/** The cable from the station's pulley down to a handle. */
const cable = (to: V3, drop = 4): Solid => wire([[drop, 207, 0], to], 0.7);

const LEGS_SEATED: Limb = { to: foot(38, 13), bend: [1, 1, 0.1] };

/** The long bar with its ends bent down. */
const latBar = (c: V3, half = 60, bent = 46): Solid[] => [
  wire([[c[0], c[1] - 7, c[2] - half], [c[0], c[1], c[2] - bent], c], 1.4), wire([c, [c[0], c[1], c[2] + bent], [c[0], c[1] - 7, c[2] + half]], 1.4),
  rod(c, [c[0], c[1] + 6, c[2]], 1),
];

interface Pulldown {
  /** Hands at the top and at the bottom. */
  up: V3;
  down: V3;
  elbow?: V3;
  /** Lean at the top and at the bottom. */
  lean?: [number, number];
  view: Move['view'];
  grab: (b: Body) => Solid[];
  frame?: Solid[];
  say: [string, string];
  cue: string;
  tips: string[];
  breathe: string;
}

const pulldown = ({ up, down, elbow = [-0.2, -1, 0.3], lean = [-6, -13], view, grab, frame = station(), say, cue, tips, breathe }: Pulldown): Move => ({
  view,
  steps: [
    { say: say[0], hips: [0, SEAT + 10], lean: lean[0], shrug: 3, arms: { to: up, bend: elbow }, legs: LEGS_SEATED },
    { say: say[1], hips: [0, SEAT + 10], lean: lean[1], curl: -11, nod: 8, arms: { to: down, bend: elbow }, legs: LEGS_SEATED },
  ],
  kit: b => [...frame, ...grab(b)],
  cue,
  tips,
  breathe,
});

/** As high as straight arms go from the seat, for hands this far out. */
const topHand = (out: number, x = 2): V3 => [x, 104.5 + Math.sqrt(57 ** 2 - (out - 17.5) ** 2 - (x + 5) ** 2), out];

const PULLDOWNS: Record<string, Move> = {
  'lat-pulldown': pulldown({
    up: topHand(37), down: [1, 97, 37], view: [-40, 10],
    grab: b => [...latBar(b.grip), cable([b.grip[0], b.grip[1] + 6, 0])],
    say: [
      'Set the pad to press on your thighs, feet flat. Stand to take the bar, palms away, a hand\'s length wider than each shoulder. Sit with straight arms.',
      'Lean back a little, chest up, and pull your elbows down until the bar reaches your upper chest. Let it rise slowly to straight arms.',
    ],
    cue: 'Lead with your elbows, not your hands. If you have to rock backwards, move the pin up to a lighter weight.',
    tips: ['Lift your chest up to meet the bar', 'You should feel it down the sides of your back', 'To finish, stand up with the bar until the weight is down'],
    breathe: 'Breathe out as you pull the bar down, in as you let it rise.',
  }),
  'close-grip-pulldown': pulldown({
    up: [2, 160, 6.5], down: [5, 90, 6.5], elbow: [-0.2, -1, 0.12], lean: [-6, -13], view: [16, 10],
    grab: b => {
      const top: V3 = [b.grip[0], b.grip[1] + 12, 0];
      return [
        ...[b.armR.c, b.armL.c].flatMap(h => [rod([h[0] - 7, h[1], h[2]], [h[0] + 7, h[1], h[2]], 1.5), wire([[h[0] + 6, h[1], h[2]], top, [h[0] - 6, h[1], h[2]]], 1)]),
        cable(top),
      ];
    },
    say: [
      'Clip the narrow V handle to the cable. Stand to take it, palms facing each other, then sit with your thighs snug under the pad, arms straight.',
      'Lean back a little and pull your elbows down past your ribs until the handle reaches the top of your chest. Then let it rise slowly.',
    ],
    cue: 'Your elbows stay close enough to brush your sides. If you have to rock backwards, use less weight.',
    tips: ['Chest up, as if showing someone your shirt', 'You should feel it low down the sides of your back', 'To finish, stand up with the handle until the weight is down'],
    breathe: 'Breathe out as you pull the handle down, in as you let it rise.',
  }),
  'wide-grip-pulldown': pulldown({
    up: topHand(45), down: [1, 97, 45], elbow: [-0.1, -1, 0.1], view: [-62, 10],
    grab: b => [...latBar([b.grip[0], b.grip[1] + 4, 0], 66, 47), cable([b.grip[0], b.grip[1] + 10, 0])],
    say: [
      'Stand to take the bar wide, hands just inside the bends, palms facing away. Sit with the pad pressing on your thighs, feet flat, arms straight.',
      'Lean back a little and pull your elbows down and in until the bar reaches the top of your chest. Then let it rise slowly.',
    ],
    cue: 'Stop at your chest; lower only rolls your shoulders forward. Keep your bottom on the seat as the bar goes up.',
    tips: ['Push your elbows down towards your back pockets', 'You should feel it high on the sides of your back', 'To finish, stand up with the bar until the weight is down'],
    breathe: 'Breathe out as you pull the bar down, in as you let it rise.',
  }),
  'reverse-grip-pulldown': pulldown({
    up: topHand(18), down: [3, 93, 18], elbow: [0.35, -1, 0.1], lean: [-6, -11], view: [30, 12],
    grab: b => [...handleBar(b.grip, 34), rod(b.grip, [b.grip[0], b.grip[1] + 6, 0], 1), cable([b.grip[0], b.grip[1] + 6, 0])],
    say: [
      'Stand to take the bar with your palms facing you, hands at shoulder width. Sit with the pad pressing on your thighs, feet flat, arms straight.',
      'Lean back slightly and pull your elbows down in front of you to your sides until the bar reaches your upper chest. Then let it rise.',
    ],
    cue: 'Keep your wrists straight and your chest lifted. Pull with your elbows rather than curling the bar in.',
    tips: ['Keep your elbows close to your sides', 'You should feel it in your back and the fronts of your arms', 'To finish, stand up with the bar until the weight is down'],
    breathe: 'Breathe out as you pull the bar down, in as you let it rise.',
  }),
  'single-arm-pulldown': {
    view: [-30, 10],
    steps: [
      {
        say: 'Clip on a single handle. Take it in one hand, palm turned in, and sit with your thighs snug under the pad. Arm straight, other hand on your thigh.',
        hips: [0, SEAT + 10], lean: -5,
        arms: { r: { to: [3, 160.5, 13], bend: [0.3, -1, 0.4] }, l: { to: [11, 66, 14], bend: [-1, 0, 0.5] } }, legs: LEGS_SEATED,
      },
      {
        say: 'Pull your elbow down to your side until the handle is beside your shoulder. Let it rise to a straight arm. Finish that side, then swap.',
        hips: [0, SEAT + 10], lean: -7, curl: -8,
        arms: { r: { to: [4, 98, 23], bend: [0.1, -1, 0.3] }, l: { to: [11, 66, 14], bend: [-1, 0, 0.5] } }, legs: LEGS_SEATED,
      },
    ],
    kit: b => {
      const h = b.armR.c;
      const from: V3 = [4, 207, 0];
      return [...station(), ...stirrup(h, from), wire([from, at(h, [unit(sub(from, h)), 9])], 0.7)];
    },
    cue: 'Keep both shoulders square to the machine. Don\'t lean over to the side that is pulling.',
    tips: ['Tuck your elbow towards your hip', 'You should feel it down one side of your back', 'To finish, stand up with the handle until the weight is down'],
    breathe: 'Breathe out as you pull the handle down, in as you let it rise.',
  },
  'neutral-grip-pulldown': pulldown({
    up: topHand(23), down: [3, 95, 23], elbow: [0.25, -1, 0.15], lean: [-6, -12], view: [-34, 16],
    grab: b => {
      const y = b.grip[1] + 11;
      const x = b.grip[0];
      return [
        rod([x, y, -23], [x, y, 0], 1.4), rod([x, y, 0], [x, y, 23], 1.4), rod([x, y, 0], [x, y + 6, 0], 1), cable([x, y + 6, 0]),
        ...[b.armR.c, b.armL.c].flatMap(h => [rod([h[0] - 8, h[1], h[2]], [h[0] + 8, h[1], h[2]], 1.5), wire([[h[0] + 7, h[1], h[2]], [x, y, h[2]], [h[0] - 7, h[1], h[2]]], 1)]),
      ];
    },
    say: [
      'Clip on the bar with two handles that point forwards. Take it, palms facing each other, and sit with your thighs snug under the pad, arms straight.',
      'Lean back a little and pull your elbows down past your ribs until your hands are level with your upper chest. Then let it rise.',
    ],
    cue: 'Hands stay shoulder width and elbows point down the whole way, not out.',
    tips: ['Lift your chest as the handles come down', 'You should feel it down the sides of your back', 'To finish, stand up with the bar until the weight is down'],
    breathe: 'Breathe out as you pull the handles down, in as you let them rise.',
  }),
  'behind-neck-pulldown': {
    view: [-56, 12],
    steps: [
      {
        say: 'Stand to take the bar wide, palms facing forward. Sit well forward with your thighs snug under the pad, back upright, arms straight.',
        hips: [0, SEAT + 10], lean: 5, shrug: 3, nod: 8, arms: { to: [-9, 154, 45], bend: [-0.1, -1, 0.1] }, legs: LEGS_SEATED,
      },
      {
        say: 'Lean forward a little from your hips, neck long, and pull the bar down behind your head to ear level. Let it rise slowly. Stand up with it to finish.',
        hips: [0, SEAT + 10], lean: 13, curl: -3, nod: 5, arms: { to: [-9, 114, 45], bend: [-0.1, -1, 0.1] }, legs: LEGS_SEATED,
      },
    ],
    kit: b => [...station({ drop: -9 }), ...latBar([b.grip[0], b.grip[1] + 1, 0], 66, 47), cable([b.grip[0], b.grip[1] + 7, 0], -9)],
    cue: 'Needs loose shoulders and a light weight. If the bar won\'t clear your head easily, pull to your chest instead.',
    tips: ['Stop at ear level, not down on your neck', 'Keep your back tall; only your arms move', 'You should feel it high on the sides of your back'],
    breathe: 'Breathe out as you pull the bar down, in as you let it rise.',
  },
  'machine-pulldown': pulldown({
    up: [4, 159, 30], down: [4, 101, 30], view: [-34, 10], lean: [-6, -10],
    frame: [], elbow: [-0.1, -1, 0.3],
    grab: b => [
      pad([-19, SEAT - 3, 0], [15, SEAT - 3, 0], 6, 34), post([-2, SEAT - 6, 0], [-2, 4, 0], 2.4), post([-18, 2.4, 0], [66, 2.4, 0], 2.2),
      post([66, 2.4, -36], [66, 2.4, 36], 2.2), ...[1, -1].map(s => post([66, 0, 34 * s], [66, 176, 34 * s], 2.6, -4)), post([66, 176, -34], [66, 176, 34], 2.4),
      post([66, 68, -34], [66, 68, 34], 2), post([66, 68, 0], [25, 68, 0], 2), rod([25, 68, -21], [25, 68, 21], 1.4),
      disc([25, 68, 13], [0, 0, 1], 6.8, 15), disc([25, 68, -13], [0, 0, 1], 6.8, 15),
      ...[b.armR.c, b.armL.c].flatMap(h => {
        const s = Math.sign(h[2]);
        const hinge: V3 = [66, 130, 41 * s];
        const end: V3 = [h[0], h[1], 41 * s];
        const horn = at(hinge, [unit(sub(hinge, end)), 16]);
        return [
          post(end, hinge, 2.2), post(hinge, horn, 2.2), disc([66, 130, 39 * s], [0, 0, 1], 5, 3, 2),
          rod([h[0], h[1], 21 * s], end, 1.6), disc([horn[0], horn[1], 45 * s], [0, 0, 1], 14, 5),
        ];
      }),
    ],
    say: [
      'Set the weight, the same on both sides. Set the seat so you just reach the handles with straight arms, palms away, thighs snug under the pads.',
      'Pull both handles down until your hands are level with your shoulders and your elbows are by your ribs. Then let them rise slowly.',
    ],
    cue: 'Keep your chest up and your bottom on the seat. The arms of the machine set the path for you.',
    tips: ['Pull evenly with both arms', 'You should feel it down the sides of your back', 'Don\'t let the weights bang down between goes'],
    breathe: 'Breathe out as you pull the handles down, in as you let them rise.',
  }),
  'band-lat-pulldown': {
    view: [-34, 10],
    steps: [
      {
        say: 'Loop a band over a high, solid bar. Kneel tall, facing it, a step back so the band is tight. Hold a side in each hand, arms straight, palms forward.',
        hips: [-2, 49], lean: 2, shrug: 2, arms: { to: [16, 152.5, 22], bend: [0, -1, 0.5] },
        legs: { upper: [-2, 3], lower: [-88, 3], toes: [-78, 0] },
      },
      {
        say: 'Pull your elbows down to your ribs until your hands are beside your shoulders. Then let the band draw your arms up slowly.',
        hips: [-2, 49], lean: -2, curl: -9, arms: { to: [8, 94, 30], bend: [0, -1, 0.5] },
        legs: { upper: [-2, 3], lower: [-88, 3], toes: [-78, 0] },
      },
    ],
    kit: b => [
      ...pullUpBar(205, 24, 58), disc([24, 205, 0], [0, 0, 1], 3.6, 7, 6),
      ...[b.armR.c, b.armL.c].map(h => band([[24, 204, Math.sign(h[2]) * 2], h, [h[0] + 1, h[1] - 9, h[2] + Math.sign(h[2])]])),
    ],
    cue: 'Lead with your elbows, not your hands. Tug the band hard before you start, to check it can\'t slip off.',
    tips: ['Stay tall from knees to head; don\'t sit back', 'You should feel it down the sides of your back', 'Hold for a second at the bottom'],
    breathe: 'Breathe out as you pull the band down, in as your arms go back up.',
  },
  'straight-arm-pulldown': {
    view: [-20, 8],
    steps: [
      {
        say: 'Set the pulley to the top with a straight bar. Hold it palms down, arms almost straight. Take a step back, feet hip width, and bow forward a little.',
        hips: [-12, 90], lean: 30, curl: -6, nod: -8, shrug: 2, arms: { upper: [132, 3], lower: [140, 3] }, legs: { to: foot(0, 11), bend: [1, 0, 0.1] },
      },
      {
        say: 'Without bending your elbows, sweep the bar down in an arc until it touches your thighs. Then let it rise until your hands are just above your head.',
        hips: [-12, 90], lean: 25, curl: -8, nod: -4, arms: { upper: [-6, 3], lower: [4, 3] }, legs: { to: foot(0, 11), bend: [1, 0, 0.1] },
      },
    ],
    kit: b => {
      const p = pulley(92, 198, 0, b.grip);
      return [...tower(92, 198, 0, 212), ...handleBar(b.grip, 32), wire([p, b.grip])];
    },
    cue: 'Only your shoulders move. If your elbows bend, your arms are doing the work instead of your back.',
    tips: ['Keep your chest proud and your back flat', 'You should feel it down the sides of your back', 'Squeeze for a second with the bar on your thighs'],
    breathe: 'Breathe out as you sweep the bar down, in as you let it rise.',
  },
  'machine-pullover': {
    view: [26, 10],
    steps: [
      {
        say: 'Set the seat so your shoulders are level with the joints the machine turns on. Elbows on the pads, hands light on the bar, let your arms go up overhead.',
        hips: [0, SEAT + 10], lean: -14, arms: { upper: [158, 4], lower: [218, -8] }, legs: LEGS_SEATED,
      },
      {
        say: 'Push down with your elbows, not your hands, until the bar reaches your stomach. Then let it rise slowly overhead.',
        hips: [0, SEAT + 10], lean: -14, arms: { upper: [-2, 4], lower: [58, -8] }, legs: LEGS_SEATED,
      },
    ],
    kit: b => {
      const [u, f] = b.top;
      const hubR = b.armR.a;
      return [
        pad([-19, SEAT - 3, 0], [17, SEAT - 3, 0], 6, 34), post([-2, SEAT - 6, 0], [-2, 4, 0], 2.4), post([-52, 2.4, 0], [30, 2.4, 0], 2.2),
        pad(at(b.hips, [f, -14], [u, 2]), at(b.hips, [f, -14], [u, 58]), 6, 26, f), post([-48, 2.4, -39], [-48, 2.4, 39], 2.2),
        ...[1, -1].flatMap(s => {
          const hub: V3 = [hubR[0], hubR[1], 37 * s];
          const arm = s > 0 ? b.armR : b.armL;
          const end: V3 = [arm.c[0], arm.c[1], 37 * s];
          const el: V3 = [arm.b[0], arm.b[1], 37 * s];
          return [
            post([-48, 2.4, 37 * s], hub, 2.2, -3), disc(hub, [0, 0, 1], 6, 4, 2), post(hub, el, 1.6, 1), post(el, end, 1.6, 1),
            rod(end, [end[0], end[1], 0], 1.5),
          ];
        }),
        ...[b.armR, b.armL].map(arm => {
          const along = unit(sub(arm.b, arm.a));
          const behind = square(sub(arm.b, arm.c), along, [-1, 0, 0]);
          return pad(at(arm.b, [along, -9], [behind, 6.5]), at(arm.b, [along, 2], [behind, 6.5]), 3.5, 12, mul(behind, -1));
        }),
      ];
    },
    cue: 'Keep your lower back against the pad as your arms go up. Stop before it lifts off.',
    tips: ['Hold the bar loosely; your elbows do the pushing', 'You should feel it down the sides of your back', 'If there is a foot bar, press it to bring the pads to you'],
    breathe: 'Breathe out as you push the bar down, in as your arms go back up.',
  },
  'cable-pullover': {
    view: [24, 14],
    steps: [
      {
        say: 'Put a bench end-on to a pulley set at bench height. Lie with your head towards it and reach back for the bar, palms up, arms almost straight.',
        hips: [0, 53], lean: -90, arms: { upper: [252, 2], lower: [258, 2] }, legs: { to: foot(44, 18), bend: [0.4, 1, 0.3] },
      },
      {
        say: 'Keep your arms long and sweep the bar up and over in a big arc until it is above your hips. Then let it back slowly.',
        hips: [0, 53], lean: -90, arms: { upper: [122, 2], lower: [130, 2] }, legs: { to: foot(44, 18), bend: [0.4, 1, 0.3] },
      },
    ],
    kit: b => {
      const p = pulley(-142, 48, 0, b.grip);
      return [...bench(), ...tower(-142, 48, 0, 120), ...handleBar(b.grip, 28), wire([p, b.grip])];
    },
    cue: 'Your lower back stays on the bench. Only reach as far back as you can without it lifting.',
    tips: ['Keep the same slight bend in your elbows throughout', 'You should feel it down the sides of your back and in your chest', 'Let the weight touch down before you let go of the bar'],
    breathe: 'Breathe out as you sweep the bar over, in as you let it back.',
  },
};

// ─── Hanging ────────────────────────────────────────────────────────────────

type Trunk = Omit<Pose, 'hips' | 'arms'>;

/** Sets the hips so the right shoulder comes to [forward, up]. */
function shoulderAt<T extends Omit<Pose, 'hips'>>(p: T, x: number, y: number): T & { hips: [number, number] } {
  const a = solve({ ...p, hips: [0, 0] }).armR.a;
  return { ...p, hips: [x - a[0], y - a[1]] };
}

/** Hanging from the bar on straight arms, with the shoulders `x` ahead of it (minus: behind). */
function hung(p: Trunk & { say?: string }, out = 26, x = -1, bar = BAR): Step {
  const q = { ...p, arms: { to: [0, bar, out] as V3, bend: [0.45, -1, 0.45] as V3 } };
  const b = solve({ ...q, hips: [0, 0] });
  const hx = x - (b.armR.a[0] + b.armL.a[0]) / 2;
  const up = [b.armR.a, b.armL.a].map(a => bar - Math.sqrt(57.6 ** 2 - (a[0] + hx) ** 2 - (out - Math.abs(a[2])) ** 2) - a[1]);
  return { ...q, hips: [hx, Math.max(...up)] };
}

const ON_BOX = { lean: 5, shrug: 2, nod: -8, legs: { to: foot(-34, 10, 24), bend: [1, 0.1, 0] as V3 } };

/** Forearm pads, a back pad and upright grips: the hanging chair. */
const chair = (elbowY: number): Solid[] => [
  ...[1, -1].flatMap(s => [
    post([-26, 0, 27 * s], [-26, 172, 27 * s], 2.4), post([-34, 2.4, 27 * s], [34, 2.4, 27 * s], 2.2),
    pad([-16, elbowY - 7, 24 * s], [24, elbowY - 7, 24 * s], 5, 12), post([-26, elbowY - 11, 27 * s], [24, elbowY - 11, 27 * s], 1.8),
    rod([31, elbowY - 12, 24 * s], [31, elbowY + 11, 24 * s], 1.6), block([-14, 26, 27 * s], [3, 24, 11]),
  ]),
  post([-34, 2.4, -27], [-34, 2.4, 27], 2.2), pad([-19, 104, 0], [-19, 168, 0], 7, 30, [1, 0, 0]),
];

const HANGS: Record<string, Move> = {
  'dead-hang': {
    view: 52,
    steps: [
      { say: 'Step onto a box so you can reach the bar without jumping. Hold it at shoulder width, palms away, thumbs wrapped round.', ...hung(ON_BOX, 21, -8) },
      {
        say: 'Take your feet off the box and hang with straight arms and loose legs. Hold still, then step back up to finish.',
        ...hung({ lean: -1, shrug: 4, legs: LEGS_STRAIGHT }, 21, -1),
      },
    ],
    kit: () => [...pullUpBar(BAR), mount()],
    cue: 'Squeeze the bar hard. Step back up before your grip gives way, not after.',
    tips: ['Let your shoulders rise, but keep a little pull in them', 'You should feel it in your hands and forearms', 'Ten seconds is a good start; add a little each time'],
    breathe: 'Keep breathing slowly all the way through. Don\'t hold your breath.',
  },
  'weighted-dead-hang': {
    view: 46,
    steps: [
      { say: 'Buckle on a hip belt with a weight plate on its chain. Step onto a box and hold the bar at shoulder width, palms away, thumbs wrapped round.', ...hung(ON_BOX, 21, -8) },
      {
        say: 'Ease your feet off the box and hang with straight arms, the plate still. Hold, then step back up to finish.',
        ...hung({ lean: -1, shrug: 4, legs: LEGS_STRAIGHT }, 21, -1),
      },
    ],
    kit: b => [...pullUpBar(BAR), mount(), ...beltAndPlate(b)],
    cue: 'Add weight only when a plain hang feels easy for a full minute.',
    tips: ['Never drop off the bar with the plate on', 'You should feel it in your hands and forearms', 'Keep a little pull in your shoulders'],
    breathe: 'Keep breathing slowly all the way through. Don\'t hold your breath.',
  },
  'hanging-knee-raise': {
    view: 28,
    steps: [
      { say: 'Step onto a box to reach the bar. Hold it just wider than your shoulders, palms away. Step off and hang still, arms straight, legs together.', ...hung({ lean: -1, shrug: 1, legs: LEGS_STRAIGHT }) },
      {
        say: 'Bend your knees and draw them up past your hips towards your chest, letting your hips curl under you. Then lower your legs slowly.',
        ...hung({ lean: -36, curl: 32, nod: 6, shrug: 1, legs: { upper: [128, 0], lower: [14, 0], toes: [80, 0] } }, 26, -7),
      },
    ],
    kit: () => [...ceilingBar(), mount()],
    cue: 'Tuck your tailbone under at the top. Lifting your thighs alone leaves your stomach out of it.',
    tips: ['Stop any swing before the next one', 'You should feel it low down in your stomach', 'Step back onto the box to finish'],
    breathe: 'Breathe out as your knees come up, in as you lower them.',
  },
  'hanging-leg-raise': {
    view: 28,
    steps: [
      { say: 'Step onto a box to reach the bar. Hold it just wider than your shoulders, palms away. Step off and hang still, arms and legs straight.', ...hung({ lean: -1, shrug: 1, legs: LEGS_STRAIGHT }) },
      {
        say: 'Lift both legs in front of you, knees straight, until they are at least level, hips curling under. Then lower them slowly.',
        ...hung({ lean: -32, curl: 28, nod: 4, shrug: 1, legs: { upper: [102, 0], lower: [100, 0], toes: [130, 0] } }, 26, -9),
      },
    ],
    kit: () => [...ceilingBar(), mount()],
    cue: 'No swinging. If you can\'t keep your legs straight, bend your knees a little.',
    tips: ['Can\'t get them level? Do the Hanging Knee Raise first', 'You should feel it in your stomach, not your lower back', 'Step back onto the box to finish'],
    breathe: 'Breathe out as your legs come up, in as you lower them.',
  },
  'toes-to-bar': {
    view: 14,
    steps: [
      { say: 'Step onto a box to reach the bar. Hold it just wider than your shoulders, palms away. Step off and hang, arms and legs straight, feet together.', ...hung({ lean: -1, shrug: 1, legs: LEGS_STRAIGHT }) },
      {
        say: 'Push down on the bar with straight arms so you lean back, and bring your legs up in front of you.',
        ...hung({ lean: -42, curl: 22, nod: 8, legs: { upper: [112, -3], lower: [108, -3], toes: [140, 0] } }, 26, -18),
      },
      {
        say: 'Keep going until your toes touch the bar between your hands. Then lower your legs slowly to a still hang. Step back onto the box to finish.',
        ...hung({ lean: -50, curl: 34, nod: 12, legs: { to: [14, 208, 5], bend: [1, 0.2, 0], toes: [224, 0] } }, 26, -24),
      },
    ],
    kit: () => [...ceilingBar(), mount()],
    cue: 'Your legs fold up to the bar while your arms stay straight. A small bend in your knees is fine.',
    tips: ['Learn the Hanging Leg Raise first', 'Control the way down, or you will start to swing', 'You should feel it in your stomach and the sides of your back'],
    breathe: 'Breathe out as your legs go up, in as you lower them.',
  },
  'captains-chair-leg-raise': (() => {
    const arms: Limb = { upper: [4, 13], lower: [91, 0] };
    return {
      view: 32,
      steps: [
        {
          say: 'Climb onto the foot rests, back against the pad. Rest your forearms on the pads and hold the grips. Step off so your legs hang straight.',
          ...shoulderAt({ lean: 0, arms, legs: { upper: [3, 2], lower: [1, 2], toes: [45, 4] } }, -2, 153),
        },
        {
          say: 'Lift both legs in front of you, knees almost straight, until they are level, hips curling off the pad. Then lower slowly.',
          ...shoulderAt({ lean: -26, curl: 24, nod: 4, arms, legs: { upper: [102, 0], lower: [96, 0], toes: [125, 0] } }, -2, 153),
        },
      ],
      kit: () => chair(125),
      cue: 'Push down through your forearms to keep your shoulders away from your ears. Step back onto the foot rests to finish.',
      tips: ['Keep your upper back against the pad', 'You should feel it low down in your stomach', 'Bend your knees if your back starts to arch'],
      breathe: 'Breathe out as your legs come up, in as you lower them.',
    } satisfies Move;
  })(),
  'garhammer-raise': {
    view: 24,
    steps: [
      {
        say: 'Step onto a box and hold the bar, palms away, just wider than your shoulders. Step off, arms straight, and lift your bent knees until your thighs are level.',
        ...hung({ lean: -14, curl: 12, shrug: 1, legs: { upper: [92, 0], lower: [2, 0], toes: [70, 0] } }, 26, -4, 205),
      },
      {
        say: 'Curl your hips up and forwards until your knees come close to your chest. Lower only until your thighs are level again.',
        ...hung({ lean: -62, curl: 52, nod: 10, shrug: 1, legs: { upper: [148, 0], lower: [34, 0], toes: [100, 0] } }, 26, -14, 205),
      },
    ],
    kit: () => [...ceilingBar(205), mount()],
    arrows: ['knees'],
    cue: 'Legs never drop below level until you step back onto the box. Roll your hips up, don\'t swing your legs.',
    tips: ['Think of lifting your tailbone, not your knees', 'You should feel it low down in your stomach', 'Too hard? Do the Reverse Crunch on the floor instead'],
    breathe: 'Breathe out as you curl your hips up, in as you lower them.',
  },
  'windshield-wiper': (() => {
    const lean = -62;
    const u: V3 = [Math.sin((lean * Math.PI) / 180), Math.cos((lean * Math.PI) / 180), 0];
    const f: V3 = [-u[1] * -1, -u[0], 0];
    /** Legs tipped to the right by `deg`, hips rolling with them, shoulders staying square. */
    const tipped = (deg: number, say?: string): Step => {
      const roll = (deg * 0.55 * Math.PI) / 180;
      const legs = (side: 1 | -1): Limb => ({ upper: [186, side * deg - 4], lower: [182, side * deg - 4], toes: [165, side * deg] });
      return {
        ...(say ? { say } : {}),
        ...hung({ spine: u, front: [f[0] * Math.cos(roll), f[1] * Math.cos(roll), Math.sin(roll)], curl: 22, twist: deg * 0.55, nod: 6, legs: { r: legs(1), l: legs(-1) } }, 28, -28, 185),
      };
    };
    return {
      view: [56, 8],
      loop: 'round',
      steps: [
        tipped(0, 'Hold the bar just wider than your shoulders, palms away, arms straight. Lean back and lift your straight legs until your feet are up at the bar.'),
        tipped(62, 'Keep your arms straight and tip both legs over to one side, feet together, as far as you can control.'),
        tipped(0),
        tipped(-62, 'Bring them back up through the middle and over to the other side. Keep going side to side, then lower your legs to finish.'),
      ],
      kit: () => ceilingBar(185),
      cue: 'Your shoulders stay facing the bar. Only your hips and legs turn. Go slowly; a fast swing is hard to stop.',
      tips: ['Learn Toes to Bar first; this one is much harder', 'Bend your knees to make it easier', 'You should feel it down the sides of your stomach'],
      breathe: 'Breathe out as your legs tip over, in as they come back to the middle.',
    } satisfies Move;
  })(),
};

// ─── Rows under a bar, and climbing ─────────────────────────────────────────

/** A body straight as a board on its heels, ankles at `x`, sloping up at `deg`. */
const board = (x: number, deg: number): Pick<Pose, 'hips' | 'lean' | 'legs'> => {
  const a = (deg * Math.PI) / 180;
  return {
    hips: [x - 84.9 * Math.cos(a), 7 + 84.9 * Math.sin(a)],
    lean: deg - 90,
    legs: { to: [x, 7, 9.5], bend: [0, 1, 0], toes: [172 - deg, 4] },
  };
};

/** A gym ring held at `h`, on a strap from `from`. */
function ring(h: V3, from: V3): Solid[] {
  const up = unit(sub(from, h));
  const over = square([1, 0, 0], up, [0, 0, 1]);
  const c = at(h, [up, 9]);
  const pts = Array.from({ length: 19 }, (_, i): V3 => at(c, [up, -9 * Math.cos((i / 9) * Math.PI)], [over, 9 * Math.sin((i / 9) * Math.PI)]));
  return [wire(pts, 1.4), wire([at(c, [up, 9]), from], 1)];
}

/** Holds on the climbing wall: [height, out to the right]. */
const HANDHOLDS: [number, number][] = [[186, 20], [178, -20], [214, 14], [222, -18]];
const FOOTHOLDS: [number, number][] = [[34, 14], [30, -18], [58, -20], [72, 16]];

const ROWS: Record<string, Move> = {
  'inverted-row': {
    view: [54, 9],
    line: 'body',
    arrows: ['chest'],
    steps: [
      {
        say: 'Set a bar at waist height in a rack, the tall frame with hooks. Hang under it, arms straight, hands wider than your shoulders, palms facing your feet.',
        ...board(94, 13.4), reach: 4, shrug: 1, arms: { to: [0, 84.7, 27], bend: [0, -1, 0.5] },
      },
      {
        say: 'With only your heels on the floor and your body straight, pull your chest up to the bar, elbows down and back. Then lower to straight arms.',
        ...board(94, 34), reach: -2, arms: { to: [0, 84.7, 27], bend: [0, -1, 0.5] },
      },
    ],
    kit: () => [
      rod([0, 84.7, -64], [0, 84.7, -24], 1.7), rod([0, 84.7, -24], [0, 84.7, 0], 1.7, 30), rod([0, 84.7, 0], [0, 84.7, 24], 1.7, 30), rod([0, 84.7, 24], [0, 84.7, 64], 1.7),
      ...[1, -1].flatMap(s => [post([3, 0, 60 * s], [3, 118, 60 * s], 2.4), post([-18, 2.4, 60 * s], [24, 2.4, 60 * s], 2.2)]),
    ],
    cue: 'Squeeze your bottom so your hips don\'t sag. Your body moves as one straight board.',
    tips: ['Squeeze your shoulder blades together at the top', 'You should feel it between your shoulder blades', 'Too hard? Raise the bar or bend your knees'],
    breathe: 'Breathe out as you pull your chest up, in as you lower.',
  },
  'ring-row': {
    view: [22, 8],
    line: 'body',
    arrows: ['chest'],
    steps: [
      {
        say: 'Set the rings at waist height. Hold one in each hand, palms facing your feet, and walk your feet forward until you lean back, arms and body straight.',
        ...board(17, 28), reach: 4, shrug: 1, arms: { to: [-70, 123, 17], bend: [0, -1, 0.4] },
      },
      {
        say: 'Pull your chest up to the rings, turning your palms to face each other, elbows close. Then lower until your arms are straight.',
        ...board(17, 57), reach: -2, arms: { to: [-42.4, 109.5, 22], bend: [-0.3, -1, 0.2] },
      },
    ],
    kit: b => [
      ...ring(b.armR.c, [0, 235, 20]), ...ring(b.armL.c, [0, 235, -20]),
      rod([0, 236, -34], [0, 236, 0], 1.7), rod([0, 236, 0], [0, 236, 34], 1.7),
    ],
    cue: 'Hold your body in one straight line. Don\'t let your hips drop or push up first.',
    tips: ['Squeeze your shoulder blades together at the top', 'You should feel it between your shoulder blades', 'Walk your feet back to make it easier, and to stand up again'],
    breathe: 'Breathe out as you pull your chest up, in as you lower.',
  },
  climbing: {
    view: [-58, 8],
    steps: [
      {
        say: 'Pick an easy route on a low wall with thick mats under it. Hang close on nearly straight arms, toes on two low holds, knees turned out.',
        hips: [9, 98], lean: 4, nod: 6,
        arms: { r: { to: [36, 186, 20], bend: [-0.3, -1, 0.6] }, l: { to: [36, 178, 20], bend: [-0.3, -1, 0.6] } },
        legs: { r: { to: [22, 37, 14], bend: [0.5, 0.3, 1], toes: [86, 14] }, l: { to: [22, 33, 18], bend: [0.5, 0.3, 1], toes: [86, 14] } },
      },
      {
        say: 'Look down and move one foot up to a higher hold. Stand on your toes and keep your hips close to the wall.',
        hips: [10, 100], lean: 4, nod: 8,
        arms: { r: { to: [36, 186, 20], bend: [-0.3, -1, 0.6] }, l: { to: [36, 178, 20], bend: [-0.3, -1, 0.6] } },
        legs: { r: { to: [22, 37, 14], bend: [0.5, 0.3, 1], toes: [86, 14] }, l: { to: [22, 61, 20], bend: [0.5, 0.5, 1], toes: [86, 14] } },
      },
      {
        say: 'Push up with that leg, as if climbing a stair, and reach the opposite hand to the next hold.',
        hips: [13, 128], lean: 3, nod: -14,
        arms: { r: { to: [36, 214, 14], bend: [-0.3, -1, 0.6] }, l: { to: [36, 178, 20], bend: [-0.5, -1, 0.5] } },
        legs: { r: { to: [21, 48, 13], bend: [0.5, 0.3, 1], toes: [60, 10] }, l: { to: [22, 61, 20], bend: [0.5, 0.3, 1], toes: [86, 14] } },
      },
      {
        say: 'Bring the other foot and hand up to join them, and go again. Every wall is different. Climb back down at the end; don\'t jump.',
        hips: [11, 134], lean: 4, nod: -6,
        arms: { r: { to: [36, 214, 14], bend: [-0.3, -1, 0.6] }, l: { to: [36, 222, 18], bend: [-0.3, -1, 0.6] } },
        legs: { r: { to: [22, 75, 16], bend: [0.5, 0.5, 1], toes: [86, 14] }, l: { to: [22, 61, 20], bend: [0.5, 0.3, 1], toes: [86, 14] } },
      },
    ],
    kit: () => [
      block([44, 122, 0], [244, 6, 124], 0, -60),
      ...HANDHOLDS.map(([y, z]) => disc([38, y, z], [1, 0, 0], 5, 6, -8)),
      ...FOOTHOLDS.map(([y, z]) => disc([38, y - 1, z], [1, 0, 0], 5, 6, -8)),
      ...([[100, 40], [130, -42], [150, 44], [90, -30], [120, 6]] as [number, number][]).map(([y, z]) => disc([39.5, y, z], [1, 0, 0], 3.5, 4, -30)),
    ],
    arrows: ['hands', 'feet'],
    cue: 'Climb with your legs. Your arms hold you to the wall; your feet push you up it.',
    tips: ['For a high wall, go on a rope with trained staff', 'Keep your arms long whenever you can, to save your grip', 'You should feel it in your legs as much as your forearms'],
    breathe: 'Keep breathing steadily. Breathe out as you push up to each new hold.',
  },
};

// ─── Stomach work on the floor ──────────────────────────────────────────────

type Lying = Omit<Pose, 'arms'>;

/** A direction as the two angles a hand or foot is given in, for one side. */
const anglesOf = (v: V3, side: 1 | -1): [number, number] => {
  const n = unit(v);
  return [(Math.atan2(n[0], -n[1]) * 180) / Math.PI, (Math.asin(n[2] * side) * 180) / Math.PI];
};

/** A place for each hand worked out from the trunk: `where` gives grip, elbow direction and fingers. */
function handsBy(p: Lying, where: (b: Body, side: 1 | -1) => { at: V3; elbow: V3; fingers?: V3 }): Pair {
  const b = solve({ ...p, arms: { upper: [0] } });
  const one = (side: 1 | -1): Limb => {
    const w = where(b, side);
    return {
      to: [w.at[0], w.at[1], w.at[2] * side],
      bend: [w.elbow[0], w.elbow[1], w.elbow[2] * side],
      ...(w.fingers ? { open: true, fingers: anglesOf(w.fingers, side) } : {}),
    };
  };
  return { r: one(1), l: one(-1) };
}

const NONE: V3 = [0, 0, 0];

/** Fingertips at the temples, elbows wide. */
const temples = (p: Lying): Pair => handsBy(p, (b, side) => {
  const [u, f, r] = b.crown;
  const [tu, tf, tr] = b.top;
  return {
    at: at(b.head, [r, 12 * side], [u, -4], [f, 0.5]),
    elbow: at(NONE, [tr, side], [tf, 0.35], [tu, 0.25]),
    fingers: at(NONE, [u, 1], [r, -0.35 * side], [f, -0.2]),
  };
});

/** Arms folded, each hand on the other shoulder. */
const folded = (p: Lying): Pair => handsBy(p, (b, side) => {
  const [u, f, r] = b.top;
  return { at: at(b.neck, [u, -9], [f, side > 0 ? 14 : 12], [r, -9 * side]), elbow: at(NONE, [u, -1], [f, 0.5], [r, 0.5 * side]) };
});

/** Lying back flat, neck and hips just resting. */
const FLAT = { hips: [0, 10] as [number, number], lean: -90 };
/** Knees bent, feet flat. */
const KNEES_UP: Limb = { to: foot(44, 10), bend: [0, 1, 0.1] };
/** Arms flat on the floor beside the body, palms down. */
const ARMS_DOWN: Limb = { to: [6, 4.2, 23], bend: [0, 0.3, 1], open: true, fingers: [90, 0] };

const lying = (say: string, p: Lying, arms: Pair | ((q: Lying) => Pair)): Step => ({ say, ...p, arms: typeof arms === 'function' ? arms(p) : arms });

/** The sign that bends the body to its own right, whichever way the engine counts it. */
const RIGHT = solve({ hips: [0, 93], side: 20, arms: {}, legs: {} }).head[2] > 0 ? 1 : -1;

const FLOOR: Record<string, Move> = {
  crunch: {
    view: [38, 14],
    steps: [
      lying('Lie on your back with your knees bent and feet flat. Rest your fingertips by your ears, elbows wide.', { ...FLAT, legs: KNEES_UP }, temples),
      lying('Curl your head and shoulders up, bringing your ribs towards your hips. Your lower back stays down. Then roll back down slowly.', { ...FLAT, curl: 29, nod: 8, legs: KNEES_UP }, temples),
    ],
    arrows: ['shoulders'],
    cue: 'It is a small curl, not a sit-up. Stop when your shoulder blades are off the floor.',
    tips: ['Don\'t pull on your head; keep a fist of space under your chin', 'Press your lower back into the floor', 'You should feel it high up in your stomach'],
    breathe: 'Breathe out as you curl up, in as you roll back down.',
  },
  'weighted-crunch': {
    view: [16, 12],
    steps: ([
      ['Lie on your back, knees bent, feet flat. Hug a weight plate, a flat round weight, to your chest with both hands.', { ...FLAT, legs: KNEES_UP }],
      ['Curl your head and shoulders up, ribs towards your hips, the plate staying on your chest. Then roll back down slowly.', { ...FLAT, curl: 29, nod: 4, legs: KNEES_UP }],
    ] as [string, Lying][]).map(([say, p]) => lying(say, p, q => handsBy(q, (b, side) => ({
      at: at(b.neck, [b.top[0], -15], [b.top[1], 14], [b.top[2], 14 * side]), elbow: at(NONE, [b.top[2], side], [b.top[0], -0.6]),
    })))),
    kit: b => [disc(at(b.neck, [b.top[0], -15], [b.top[1], 14]), b.top[1], 14, 4, 3)],
    arrows: ['shoulders'],
    cue: 'Move the plate by curling your ribs, not by pushing it away with your arms.',
    tips: ['Keep your lower back pressed into the floor', 'You should feel it high up in your stomach', 'Look at the ceiling, not at your knees'],
    breathe: 'Breathe out as you curl up, in as you roll back down.',
  },
  'bicycle-crunch': {
    view: [24, 16],
    loop: 'round',
    steps: ([
      ['Lie back, fingertips by your ears, shoulders and feet off the floor. Bring one knee in and turn the opposite elbow towards it.', 1],
      ['Swap over: stretch that leg out long and low as the other knee comes in and you turn the other way. Keep going, slowly.', -1],
    ] as [string, 1 | -1][]).map(([say, side]) => {
      const near: Limb = { upper: [202, 0], lower: [98, 0], toes: [130, 0] };
      const far: Limb = { upper: [104, 0], lower: [102, 0], toes: [125, 0] };
      return lying(say, { ...FLAT, lean: -92, curl: 32, nod: 8, twist: 34 * side, legs: side > 0 ? { l: near, r: far } : { r: near, l: far } }, temples);
    }),
    arrows: ['knees'],
    cue: 'Turn your ribs, not just your elbows. Slow pedalling works better than fast.',
    tips: ['Keep your lower back pressed into the floor', 'You should feel it down the sides of your stomach', 'Keep your elbows wide, not folded round your head'],
    breathe: 'Breathe out each time you turn, in as you pass through the middle.',
  },
  'leg-raise': {
    view: [16, 12],
    steps: [
      lying('Lie on your back, arms by your sides, palms down. Hold your straight legs just off the floor, lower back pressed down.', { ...FLAT, legs: { upper: [96, 0], lower: [95, 0], toes: [125, 0] } }, ARMS_DOWN),
      lying('Lift both legs, knees straight, until your feet are over your hips. Then lower them slowly to just above the floor.', { ...FLAT, hips: [0, 10.5], lean: -96, curl: 6, legs: { upper: [176, 0], lower: [175, 0], toes: [205, 0] } }, ARMS_DOWN),
    ],
    cue: 'Only lower your legs as far as your back stays flat on the floor. If it lifts, stop higher.',
    tips: ['Press your palms into the floor to steady yourself', 'You should feel it low down in your stomach', 'Bend your knees a little if your legs feel too heavy'],
    breathe: 'Breathe out as you lift your legs, in as you lower them.',
  },
  'reverse-crunch': {
    view: [16, 12],
    steps: [
      lying('Lie on your back, arms by your sides, palms down. Lift your bent knees so they are over your hips, shins level.', { ...FLAT, legs: { upper: [180, 0], lower: [92, 0], toes: [130, 0] } }, ARMS_DOWN),
      lying('Curl your hips off the floor and bring your knees towards your chest. Then roll your back down slowly, bone by bone.', { hips: [-3, 21], lean: -134, curl: 44, legs: { upper: [226, 0], lower: [140, 0], toes: [170, 0] } }, ARMS_DOWN),
    ],
    arrows: ['hips', 'knees'],
    cue: 'Your bottom has to leave the floor. If only your knees move, it is just swinging your legs.',
    tips: ['Keep your knees bent the same amount all the way', 'You should feel it low down in your stomach', 'Head and shoulders stay resting on the floor'],
    breathe: 'Breathe out as you curl your hips up, in as you roll back down.',
  },
  'toe-touch-crunch': {
    view: [16, 12],
    steps: [
      lying('Lie on your back with your legs straight up over your hips. Point your arms straight up at the ceiling.', { ...FLAT, legs: { upper: [178, 0], lower: [178, 0], toes: [235, 0] } }, { upper: [172, -4], lower: [172, -4], open: true }),
      lying('Curl your head and shoulders off the floor and reach your fingers up towards your toes. Then roll back down slowly.', { ...FLAT, curl: 40, nod: 4, reach: 5, legs: { upper: [178, 0], lower: [178, 0], toes: [235, 0] } }, { upper: [150, -5], lower: [150, -5], open: true }),
    ],
    arrows: ['hands'],
    cue: 'Your legs stay still, pointing up. Go as near to your toes as you can; you don\'t have to touch them.',
    tips: ['Lift your shoulder blades, not just your arms', 'You should feel it high up in your stomach', 'Bend your knees a little if your legs are tight'],
    breathe: 'Breathe out as you reach up, in as you roll back down.',
  },
  'heel-tap': {
    view: [78, 46],
    loop: 'round',
    steps: ([
      ['Lie on your back, knees bent, heels close to your bottom. Lift your head and shoulders a little, arms long by your sides.', 0],
      ['Bend sideways and slide one hand down to tap the heel on that side.', 1],
      [undefined, 0],
      ['Come back through the middle and tap the other heel. Keep swapping, shoulders off the floor all the time.', -1],
    ] as [string | undefined, number][]).map(([say, side]) => ({
      ...(say ? { say } : {}), ...FLAT, curl: 22, nod: 6, side: RIGHT * 25 * side, reach: 3,
      arms: {
        r: { to: [side > 0 ? 20 : side < 0 ? 1 : 4, side < 0 ? 11 : 8, side > 0 ? 21 : 24] as V3, bend: [0, 0.4, 1] as V3, open: true, fingers: [90, side > 0 ? -12 : 0] as [number, number] },
        l: { to: [side < 0 ? 20 : side > 0 ? 1 : 4, side > 0 ? 11 : 8, side < 0 ? 21 : 24] as V3, bend: [0, 0.4, 1] as V3, open: true, fingers: [90, side < 0 ? -12 : 0] as [number, number] },
      },
      legs: { to: foot(31, 12), bend: [0, 1, 0.02] as V3 },
    })),
    arrows: ['hands'],
    cue: 'Bend from your waist, sliding along the floor. Don\'t just reach with your arm.',
    tips: ['Keep your lower back on the floor', 'You should feel it down the sides of your stomach', 'Look up at the ceiling, chin off your chest'],
    breathe: 'Breathe out as you tap each heel, in as you come back to the middle.',
  },
  'flutter-kick': {
    view: [14, 12],
    loop: 'round',
    steps: ([
      ['Lie on your back with your hands flat under your bottom and lift your head. Raise one straight leg a little higher than the other.', 1],
      ['Swap them over with small, quick kicks up and down. Neither foot touches the floor.', -1],
    ] as [string, 1 | -1][]).map(([say, side]) => {
      const up: Limb = { upper: [118, -2], lower: [116, -2], toes: [135, 0] };
      const down: Limb = { upper: [97, -2], lower: [97, -2], toes: [116, 0] };
      return lying(say, { ...FLAT, lean: -92, curl: 20, nod: 6, legs: side > 0 ? { r: up, l: down } : { l: up, r: down } }, { to: [2, 4.4, 15], bend: [0, 0.2, 1], open: true, fingers: [90, -20] });
    }),
    arrows: ['feet'],
    cue: 'Press your lower back into the floor. If it lifts, hold your legs higher.',
    tips: ['Kick from your hips with your knees straight', 'You should feel it low down in your stomach', 'Rest your head on the floor if your neck gets tired'],
    breathe: 'Keep breathing, slow and steady, while your legs kick.',
  },
  'scissor-kick': {
    view: [18, 50],
    loop: 'round',
    steps: ([
      ['Lie on your back, hands flat under your bottom, head up. Hold your straight legs off the floor and open them wide.', 'open'],
      ['Cross one leg over the other.', 'right'],
      ['Open them wide again.', 'open'],
      ['Cross with the other leg on top. Keep opening and crossing, changing the top leg each time.', 'left'],
    ] as [string, string][]).map(([say, how]) => {
      const leg = (top: boolean): Limb => (how === 'open'
        ? { upper: [106, 24], lower: [106, 24], toes: [130, 24] }
        : { upper: [top ? 113 : 101, -15], lower: [top ? 113 : 101, -15], toes: [top ? 135 : 122, -15] });
      return lying(say, { ...FLAT, lean: -92, curl: 20, nod: 6, legs: { r: leg(how === 'right'), l: leg(how === 'left') } }, { to: [2, 4.4, 15], bend: [0, 0.2, 1], open: true, fingers: [90, -20] });
    }),
    arrows: ['feet'],
    cue: 'Your legs go side to side, not up and down, and your lower back stays pressed to the floor.',
    tips: ['Keep your knees straight and toes pointed', 'You should feel it low down in your stomach and inner thighs', 'Hold your legs higher if your back lifts'],
    breathe: 'Keep breathing, slow and steady, as your legs open and cross.',
  },
  'hollow-hold': {
    view: [14, 12],
    steps: [
      lying('Lie on your back and hug your knees over your hips. Press your lower back flat to the floor and lift your head and shoulders.', { ...FLAT, lean: -94, curl: 30, nod: 4, legs: { upper: [186, 0], lower: [96, 0], toes: [130, 0] } }, { to: [2, 40, 13], bend: [0, 0.2, 1] }),
      lying('Stretch your legs out low and your arms back by your ears, so you are curved like a dish. Hold it there, then bend your knees in to rest.', { ...FLAT, lean: -94, curl: 26, nod: 8, legs: { upper: [107, -5], lower: [105, -5], toes: [118, 0] } }, { upper: [240, -3], lower: [246, -3], open: true }),
    ],
    cue: 'No gap under your lower back, ever. If one appears, lift your legs higher or bend your knees.',
    tips: ['Only your lower back and bottom touch the floor', 'You should feel it all down the front of your stomach', 'Ten good seconds is a fine start'],
    breathe: 'Take small, steady breaths while you hold. Don\'t hold your breath.',
  },
  'hollow-rock': {
    view: [14, 12],
    loop: 'round',
    steps: ([
      ['Make the dish shape: lower back pressed down, arms by your ears, legs straight and low, shoulders and feet off the floor.', 0],
      ['Rock back so your feet go up and your shoulders come down, without changing your shape.', 15],
      [undefined, 0],
      ['Rock forward so your feet dip and your shoulders lift. Keep rocking, small and smooth.', -11],
    ] as [string | undefined, number][]).map(([say, tilt]) => ({
      ...(say ? { say } : {}),
      hips: [-tilt * 0.35, tilt > 0 ? 10 + tilt * 0.5 : 10 - tilt * 0.08] as [number, number], lean: -94 - tilt, curl: 26, nod: 8,
      arms: { upper: [240 - tilt, -3] as [number, number], lower: [246 - tilt, -3] as [number, number], open: true },
      legs: { upper: [109 + tilt, -5] as [number, number], lower: [107 + tilt, -5] as [number, number], toes: [120 + tilt, 0] as [number, number] },
    })),
    arrows: ['feet', 'hands'],
    cue: 'Your body moves as one piece, like a rocking chair. Don\'t kick your legs to get going.',
    tips: ['Learn the Hollow Body Hold first', 'You should feel it all down the front of your stomach', 'Bend your knees if your lower back starts to lift'],
    breathe: 'Take small, steady breaths in time with the rocking.',
  },
  'v-up': {
    view: [16, 10],
    steps: [
      lying('Lie flat on your back with your legs straight and your arms stretched out past your head.', { ...FLAT, legs: { upper: [92, 0], lower: [92, 0], toes: [120, 0] } }, { upper: [264, 0], lower: [267, 0], open: true }),
      lying('Lift your straight legs and your upper body at the same time, and reach for your toes. Then lower both slowly together.', { hips: [0, 10.5], lean: -42, curl: 24, nod: 6, reach: 5, legs: { upper: [140, -2], lower: [140, -2], toes: [168, 0] } }, { upper: [113, -4], lower: [113, -4], open: true }),
    ],
    arrows: ['hands', 'feet'],
    cue: 'Fold in half at your hips, with your arms and legs meeting over the middle.',
    tips: ['Start your arms and legs at the same moment', 'You should feel it all down the front of your stomach', 'Bend your knees if you can\'t get up smoothly'],
    breathe: 'Breathe out as you fold up, in as you lower.',
  },
  'sit-up': {
    view: [16, 10],
    steps: [
      lying('Lie on your back with your knees bent, feet flat, and arms folded across your chest.', { ...FLAT, legs: KNEES_UP }, folded),
      lying('Tuck your chin and curl your shoulders up off the floor first.', { ...FLAT, lean: -84, curl: 34, nod: 10, legs: KNEES_UP }, folded),
      lying('Then fold at your hips and come all the way up until your chest is near your thighs. Roll back down slowly.', { hips: [0, 10], lean: -6, curl: 18, nod: 2, legs: KNEES_UP }, folded),
    ],
    arrows: ['chest'],
    cue: 'Go up smoothly. If your feet lift or you have to throw yourself up, hook them under something heavy.',
    tips: ['Lower your back one part at a time', 'You should feel it in your stomach and the front of your hips', 'Keep your heels on the floor'],
    breathe: 'Breathe out as you come up, in as you roll back down.',
  },
};

// ─── Stomach work on equipment ──────────────────────────────────────────────

const slope = (deg: number, k: number): V3 => [Math.cos((deg * Math.PI) / 180) * k, Math.sin((deg * Math.PI) / 180) * k, 0];

/** A body straight from the shoulders to the toes, tipped up by `deg`, with only the upper back on the bench. */
function flag(deg: number): Lying {
  const p: Lying = {
    hips: [0, 0], lean: -90 - deg + 5, curl: -5, nod: deg * 1.15,
    legs: { upper: [90 + deg, -4], lower: [90 + deg, -4], toes: [118 + deg, 0] },
  };
  const b = solve({ ...p, arms: { upper: [0] } });
  // The base of the neck stays where it is on the bench; the body turns about it.
  return { ...p, hips: [-56 - b.neck[0], 52.4 - b.neck[1]] };
}

const APPARATUS: Record<string, Move> = {
  'decline-situp': (() => {
    const tilt = 22;
    const top: V3 = [44, 74, 0];
    const along = slope(tilt, 1);
    const out: V3 = [-along[1], along[0], 0];
    const hip = at(top, [along, -41], [out, 10]);
    const legs: Limb = { to: [61, 47, 10], bend: [0.3, 1, 0.1], toes: [80, 0] };
    const on = { hips: [hip[0], hip[1]] as [number, number], legs };
    return {
      view: [20, 10],
      steps: [
        lying('Sit at the high end of a sloping bench and hook your ankles under the rollers. Fold your arms across your chest and lie back slowly.', { ...on, lean: -90 - tilt }, folded),
        lying('Tuck your chin, curl your shoulders off the bench and keep folding until you are sitting up. Lower slowly, one part of your back at a time.', { ...on, lean: -14, curl: 20, nod: 4 }, folded),
      ],
      kit: () => {
        const seat = at(top, [out, -3]);
        return [
          pad(at(seat, [along, 2]), at(seat, [along, -122]), 6, 30, out),
          post(at(seat, [along, -8], [out, -3]), [40, 3, 0], 2.4), post([40, 2.4, -22], [40, 2.4, 22], 2.2), post([40, 2.4, 0], [-62, 2.4, 0], 2.2),
          post(at(seat, [along, -108], [out, -3]), [-60, 3, 0], 2.4), post([-62, 2.4, -20], [-62, 2.4, 20], 2.2),
          post(at(seat, [along, 0], [out, -2]), [72, 46, 0], 2), rod([70.5, 49, -21], [70.5, 49, 21], 1.4),
          disc([70.5, 49, 11], [0, 0, 1], 5.5, 14), disc([70.5, 49, -11], [0, 0, 1], 5.5, 14),
        ];
      },
      arrows: ['chest'],
      cue: 'Let your stomach do the lifting. Don\'t yank with your feet or throw your arms.',
      tips: ['Start with a gentle slope; steeper is harder', 'You should feel it all down the front of your stomach', 'To finish, sit up, hold the bench and unhook your feet'],
      breathe: 'Breathe out as you sit up, in as you lie back.',
    } satisfies Move;
  })(),
  'dragon-flag': {
    view: [14, 10],
    steps: ([
      ['Lie on a bench and hold its edge behind your head. Tuck your knees in, then push your feet up until only your upper back is on the bench.', 64],
      ['Keep your body one straight line and lower it slowly until it is just above the bench. Then lift back up, still straight.', 8],
    ] as [string, number][]).map(([say, deg]) => lying(say, flag(deg), { to: [-77, 40, 13], bend: [-0.1, 1, 0.45] })),
    kit: () => bench({ from: 34, to: -80 }),
    line: 'body',
    arrows: ['feet'],
    cue: 'No bend at your hips. If they fold or your back arches, you went too low. Tuck your knees in to finish.',
    tips: ['Your weight rests on your shoulder blades, never your neck', 'You should feel it all down the front of your stomach', 'Too hard? Bend your knees, or only do the way down'],
    breathe: 'Breathe in as you lower your body, out as you lift it back up.',
  },
  'ghd-sit-up': {
    view: [20, 10],
    steps: (() => {
      const on = { hips: [0, 104] as [number, number], legs: { to: [84, 101, 10] as V3, bend: [0, 1, 0.1] as V3, toes: [172, 0] as [number, number] } };
      return [
        lying('A GHD is a tall bench with a thick pad and foot rollers. Lock your feet in, bottom just off the back of the pad. Sit tall, arms folded.', { ...on, lean: -4, curl: -4 }, folded),
        lying('Lean back slowly, stomach tight, until your body is level with the floor. Then straighten your knees hard and sit back up tall.', { ...on, lean: -88, curl: -6, nod: 4 }, folded),
      ];
    })(),
    kit: () => [
      pad([6, 90, 0], [36, 90, 0], 9, 44), post([21, 85, 0], [21, 3, 0], 2.6), post([-30, 2.4, 0], [104, 2.4, 0], 2.4),
      post([-30, 2.4, -26], [-30, 2.4, 26], 2.2), post([104, 2.4, -26], [104, 2.4, 26], 2.2), post([88, 2.4, 0], [88, 88, 0], 2.6),
      rod([81, 90.5, -22], [81, 90.5, 22], 1.4), disc([81, 90.5, 11], [0, 0, 1], 6, 15), disc([81, 90.5, -11], [0, 0, 1], 6, 15),
      rod([79, 111, -22], [79, 111, 22], 1.4), disc([79, 111, 11], [0, 0, 1], 6, 15), disc([79, 111, -11], [0, 0, 1], 6, 15),
      post([88, 88, 0], [100, 100, 0], 2.2), block([101, 104, 0], [26, 3, 36], 0, -2),
    ],
    arrows: ['chest'],
    cue: 'Stop level with the floor; lower is for people who have built up to it. Hold the pad to climb on and off.',
    tips: ['Slide the foot rollers until only your thighs rest on the pad', 'You should feel it in your stomach and the fronts of your thighs', 'Start with only a few; this leaves you very sore'],
    breathe: 'Breathe in as you lean back, out as you come up.',
  },
  'swiss-ball-crunch': {
    view: [38, 14],
    steps: [
      lying('Sit on the ball and walk your feet out until it is under your lower back. Knees bent, feet flat, fingertips by your ears.', { hips: [18, 58], lean: -50, curl: -35, legs: { to: foot(62, 15), bend: [0.3, 1, 0.1] } }, temples),
      lying('Curl your ribs towards your hips until your shoulders are well off the ball. Then roll back until your stomach is stretched.', { hips: [18, 58], lean: -51, curl: -7, nod: 14, legs: { to: foot(62, 15), bend: [0.3, 1, 0.1] } }, temples),
    ],
    kit: () => [ball([-13.5, 32, 0], 32, -14)],
    arrows: ['shoulders'],
    cue: 'The ball stays still. If it rolls, you are pushing with your legs. Walk your feet back in to sit up at the end.',
    tips: ['Set your feet wide so you don\'t wobble', 'You should feel it high up in your stomach', 'Don\'t pull on your head'],
    breathe: 'Breathe out as you curl up, in as you roll back.',
  },
  'l-sit': {
    view: [24, 10],
    steps: (() => {
      const arms: Limb = { to: [0, 30, 23], bend: [-1, 0, 0.3] };
      const at0 = { lean: -3, curl: 2, shrug: -3 };
      return [
        { say: 'Sit between two low bars and hold them beside your hips. Push down until your arms are straight and tuck your knees up.', ...shoulderAt({ ...at0, arms, legs: { upper: [116, 0], lower: [8, 0], toes: [66, 0] } }, 3, 87) },
        { say: 'Straighten your legs out in front of you until they are level, toes pointed. Hold for a few seconds, then bend your knees to come down.', ...shoulderAt({ ...at0, arms, legs: { upper: [91, 0], lower: [91, 0], toes: [118, 0] } }, 3, 87) },
      ];
    })(),
    kit: () => [23, -23].flatMap(z => [
      rod([-19, 30, z], [19, 30, z], 1.7), ...[-15, 15].flatMap(x => [post([x, 29, z], [x, 2, z], 1.8), post([x, 2, z - 8], [x, 2, z + 8], 1.8)]),
    ]),
    arrows: ['feet'],
    cue: 'Push the bars down hard so your shoulders stay away from your ears.',
    tips: ['Keep your elbows straight and your chest up', 'You should feel it in your stomach and the fronts of your thighs', 'Stretch out one leg at a time to make it easier'],
    breathe: 'Take small, steady breaths while you hold. Don\'t hold your breath.',
  },
};

export const PULLS: Record<string, Move> = {
  ...PULL_UPS, ...PULLDOWNS, ...HANGS, ...ROWS, ...FLOOR, ...APPARATUS,
};
