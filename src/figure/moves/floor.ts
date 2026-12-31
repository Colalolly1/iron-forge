// Push-ups, dips, handstands, planks, crawls and work on hands and knees.
//
// Most of these are one stiff line pivoting on the toes, so the pose is worked
// out from where the toes and hands are rather than typed in: that is what keeps
// the hips in line at the top, at the bottom and on the way.

import { BONE, Body, Limb, Pair, solve } from '../body';
import {
  Solid, ball, band, barbell, block, disc, dumbbell, pad, post, rod, step, tower, wall, wire,
} from '../kit';
import { foot, heelUp, Move, Step } from '../move';
import { at, cross, mix3, square, sub, unit, V3 } from '../vec';

type P2 = [number, number];

const LEG = BONE.thigh + BONE.shin;
/** Hips to the line of the shoulders. */
const BACK = BONE.spine - 2.5;
const sin = (deg: number) => Math.sin((deg * Math.PI) / 180);
const cos = (deg: number) => Math.cos((deg * Math.PI) / 180);
const deg = (r: number) => (r * 180) / Math.PI;

/** A hand flat on something `high`, fingers forward. */
const palm = (x: number, out: number, high = 0): Limb => ({ to: [x, 4 + high, out], open: true, fingers: [90] });

/** How high the ankle is when the toes are on the floor and point `t` forward of straight down. */
const toeHeight = (t: number) => 19.5 * cos(t) + 5 * sin(t) + 2.2;

// ─── One straight line from heels to head ───────────────────────────────────

interface Line {
  /** Forward place of the ankles, and what the toes stand on. */
  x?: number;
  feet?: number;
  /** Feet apart: degrees each leg goes out. */
  apart?: number;
  /** Toes: degrees forward of straight down. */
  toe?: number;
}

const ankleOf = ({ x = 0, feet = 0, toe = 14 }: Line): P2 => [x, feet + toeHeight(toe)];

/** Hips, lean and legs for a body in one line from the ankles, tipped `lean` from upright. */
function straight(l: Line, lean: number): Pick<Step, 'hips' | 'lean' | 'legs'> {
  const [ax, ay] = ankleOf(l);
  const reach = LEG * cos(l.apart ?? 0);
  return {
    hips: [ax + reach * sin(lean), ay + reach * cos(lean)],
    lean,
    legs: { upper: [-lean, l.apart ?? 0], lower: [-lean, l.apart ?? 0], toes: [l.toe ?? 14] },
  };
}

/** The same legs, as feet put on the floor: for moves where they jump or walk to somewhere else. */
function onFeet<P extends Pick<Step, 'hips' | 'lean' | 'legs'>>(l: Line, pose: P): P {
  const [ax, ay] = ankleOf(l);
  return { ...pose, legs: { to: [ax, ay, BONE.hip + LEG * sin(l.apart ?? 0)], toes: [l.toe ?? 14], bend: [0.4, 0.5, 1] } };
}

const total = (l: Line) => LEG * cos(l.apart ?? 0) + BACK;
/** Where the shoulders are on that line. */
const shoulderAt = (l: Line, lean: number): P2 => {
  const [ax, ay] = ankleOf(l);
  return [ax + total(l) * sin(lean), ay + total(l) * cos(lean)];
};
/** The lean that puts the shoulders at a height. */
const leanFor = (l: Line, high: number) => deg(Math.acos((high - ankleOf(l)[1]) / total(l)));

/** The lean at which the arms are straight to hands planted at `hand`: rise from the bottom until they are. */
function leanUp(l: Line, hand: V3, from: number, arm = 57.5): number {
  for (let lean = from; lean > 0; lean -= 0.1) {
    const [sx, sy] = shoulderAt(l, lean);
    if (Math.hypot(sx - hand[0], sy - hand[1], BONE.shoulder - hand[2]) >= arm) return lean;
  }
  return from;
}

// ─── Push-ups ───────────────────────────────────────────────────────────────

interface PushUp extends Line {
  view?: Move['view'];
  /** Hands: how far out from the middle, and what they are on. */
  out?: number;
  hands?: number;
  /** Shoulders at the bottom, off the floor. */
  low?: number;
  /** How far the hands are behind the shoulders at the bottom. */
  behind?: number;
  /** Elbows, top and bottom. */
  bend?: V3;
  bendLow?: V3;
  nod?: number;
  grip?: Partial<Limb>;
  gripLow?: Partial<Limb>;
  /** Hands further out at the bottom (rings). */
  outLow?: number;
}

function pushUpSteps(o: PushUp): [Step, Step] {
  const { out = 27, hands = 0, low = 16, behind = 6, nod = -6 } = o;
  const down = leanFor(o, low);
  const x = shoulderAt(o, down)[0] - behind;
  const hand: V3 = [x, 4 + hands, out];
  const up = leanUp(o, hand, down);
  return [
    { ...straight(o, up), nod, arms: { ...palm(x, out, hands), bend: o.bend ?? [-1, 0, 0.7], ...o.grip } },
    { ...straight(o, down), nod, arms: { ...palm(x, o.outLow ?? out, hands), bend: o.bendLow ?? [-1, 0.6, 0.8], ...o.grip, ...o.gripLow } },
  ];
}

type Words = [set: string, go: string];

function pushUp(o: PushUp, say: Words, cue: string, tips: string[], kit?: Move['kit']): Move {
  const [a, b] = pushUpSteps(o);
  return {
    view: o.view ?? [22, 8], line: 'body', arrows: ['hips'],
    steps: [{ ...a, say: say[0] }, { ...b, say: say[1] }], cue, tips, kit,
    breathe: 'Breathe in on the way down and out as you push up.',
  };
}

/** A gymnastic ring in a hand, and its strap up to `top`. */
function ring(c: V3, top: number, along: V3 = [1, 0, 0], lean: V3 = [0, 1, 0]): Solid[] {
  const d = unit(along);
  const u = square(lean, d, [0, 1, 0]);
  const mid = at(c, [u, 9]);
  const pts: V3[] = Array.from({ length: 25 }, (_, i) => at(mid, [d, 10 * sin(i * 15)], [u, 10 * cos(i * 15)]));
  const tip = at(c, [u, 19]);
  return [wire(pts, 1.3), wire([tip, [tip[0], top, tip[2]]], 1)];
}

/** Flat on the upper back of someone face down. */
const onBack = (b: Body, r = 17, down = 17): Solid[] =>
  [disc(at(b.neck, [b.top[0], -down], [b.top[1], -11.5]), b.top[1], r, 4, 30)];

/** A band from palm to palm round the upper back. */
function bandRound(b: Body): Solid[] {
  const [u, f, r] = b.top;
  const back = (s: number): V3 => at(b.neck, [u, -11], [f, s ? -8 : -10.5], [r, 15 * s]);
  return [
    band([back(1), back(0), back(-1)], 14),
    band([[b.armR.c[0], 3, b.armR.c[2] + 1], back(1)], 5),
    band([[b.armL.c[0], 3, b.armL.c[2] - 1], back(-1)], -5),
  ];
}

const RINGS = 24;

/** Archer: down over one hand while the other arm stays straight. */
function archer(): Move {
  const l: Line = { apart: 5 };
  const out = 47;
  const x = 123;
  const hands = (bend: V3): Limb => ({ to: [x, 4, out], open: true, fingers: [90, 35], bend });
  const top: Step = { ...straight(l, leanUp(l, [x, 4, out], 92, 57.4)), nod: -6, arms: hands([-1, 0, 0]) };
  const low = (s: 1 | -1): Step => {
    // The whole line swings round on the toes until the chest is over one hand.
    const [ax, ay] = ankleOf(l);
    const lean = leanFor(l, 18);
    const yaw = 10;
    const reach = LEG * cos(5) * sin(lean);
    const over: Limb = hands([-1, 0.7, 0.5]);
    const long: Limb = hands([-1, 0.3, 0]);
    return {
      ...straight(l, lean),
      hips: [ax + reach * cos(yaw), ay + LEG * cos(5) * cos(lean), s * reach * sin(yaw)],
      turn: -yaw * s, nod: -6,
      arms: s > 0 ? { r: over, l: long } : { r: long, l: over },
    };
  };
  return {
    view: [62, 14],
    loop: 'round',
    steps: [
      { ...top, say: 'Set your hands about twice as wide as your shoulders, fingers turned out, feet a little apart. One line from head to heels.' },
      { ...low(1), say: 'Bend one arm and take your chest down over that hand. The other arm stays straight and only steadies you.' },
      { ...top, say: 'Push hard with the bent arm to come back up to the middle, hips level the whole way.' },
      { ...low(-1), say: 'Then go down over the other hand. Middle, side, middle, other side.' },
    ],
    cue: 'The arm you move away from stays straight. If it bends, bring your hands in a little.',
    breathe: 'Breathe in as you go down to one side, out as you push back to the middle.',
    tips: ['Keep your hips square to the floor, not twisting', 'Feel it in the chest on the side you go down to', 'Not ready? Get to fifteen ordinary push-ups first'],
  };
}

function clap(): Move {
  const l: Line = {};
  const [top, low] = pushUpSteps({ behind: 6 });
  const hand = (top.arms as Limb).to as V3;
  // Off the floor: the body has carried on up past where straight arms would stop it.
  const off = straight(l, leanUp(l, hand, 92, 57.8) - 2);
  const [sx, sy] = shoulderAt(l, 64);
  return {
    view: [44, 8],
    line: 'body',
    loop: 'round',
    steps: [
      { ...top, say: 'Start like a normal push-up: hands a little wider than your shoulders, body in one straight line.' },
      { ...low, say: 'Lower your chest close to the floor under control, elbows back at about 45 degrees.' },
      { ...off, nod: -6, arms: { to: [hand[0], 10, 25], bend: [-1, 0, 0.7], open: true, fingers: [60] } },
      {
        ...straight(l, 64), nod: -6,
        arms: { to: [sx + 6, sy - 40, 2.6], bend: [-0.4, 0, 1], open: true, fingers: [70, -10] },
        say: 'Push so hard that your hands leave the floor, and clap once under your chest. Your toes stay down.',
      },
    ],
    cue: 'Land with your hands back where they were and your elbows soft, then sink straight into the next one.',
    breathe: 'Breathe in on the way down and out hard as you push off the floor.',
    tips: ['Your whole body rises in one piece, hips and chest together', 'Stop when you can no longer get your hands back in time', 'Not ready? Skip the clap. Just let your hands leave the floor'],
  };
}

const boxes = (x: number, out: number, high: number, wide = 20, deep = 28): Solid[] =>
  [block([x, high / 2, out], [high, deep, wide]), block([x, high / 2, -out], [high, deep, wide])];

/** A bench seen end on to the body: its long side runs across. */
const crossBench = (x: number, top = 43, half = 48): Solid[] => [
  pad([x, top - 3, -half], [x, top - 3, half], 6, 28, [0, 1, 0]),
  ...[1, -1].flatMap(s => [
    post([x, top - 6, (half - 14) * s], [x, 3, (half - 14) * s], 2.2),
    post([x - 14, 2.4, (half - 14) * s], [x + 14, 2.4, (half - 14) * s], 2),
  ]),
];

const PUSH_UPS: Record<string, Move> = {
  'push-up': pushUp({}, [
    'Hands flat, a little wider than your shoulders. Legs straight back on your toes, one straight line from head to heels.',
    'Lower your chest until it is just off the floor, elbows back at about 45 degrees. Then push the floor away until your arms are straight.',
  ], 'Your hips and chest move together. If your belly sags first, squeeze your backside and stop the set there.', [
    'Elbows point back and out, not straight out to the sides',
    'You should feel it across your chest and the backs of your arms',
    'Too hard? Put your hands on a bench or a table instead',
  ]),

  'wide-push-up': pushUp({
    view: [38, 10], out: 44, low: 17, behind: 3, bend: [-0.6, 0, 1], bendLow: [-0.5, 1, 0.7], grip: { fingers: [90, 20] },
  }, [
    'Set your hands well outside your shoulders, about half as wide again as usual, fingers turned out slightly. Body in one line.',
    'Lower your chest between your hands, elbows pointing out over them. Just off the floor, press up and squeeze your chest.',
  ], 'Wide, but not so wide that your shoulders pinch. At the bottom your forearms should be close to upright.', [
    'You should feel it across the outside of your chest',
    'Bring your hands in a little if your shoulders ache',
    'Too hard? Put your knees on the floor and stay straight above them',
  ]),

  'decline-push-up': pushUp({ feet: 34, low: 19, behind: 8, nod: -14 }, [
    'Hands on the floor, a little wider than your shoulders. Lift your feet onto a low bench or box until you are straight from head to heels.',
    'Lower until your chest is just off the floor, elbows back at about 45 degrees. Then push up until your arms are straight.',
  ], 'Do not let your hips drop below the line between your shoulders and your heels.', [
    'Not ready? Get to ten good ordinary push-ups first',
    'You should feel it in your upper chest and front of the shoulders',
    'Higher feet make it harder: start with a low step',
  ], b => [step(b.legR.c[0] - 14, 34, 44, 56)]),

  'incline-push-up': pushUp({ hands: 43, low: 57, behind: 15, out: 25 }, [
    'Hands on the edge of a bench, a little wider than your shoulders. Walk your feet back until you are straight from head to heels.',
    'Bend your elbows back at about 45 degrees until your lower chest touches the edge. Then push away until your arms are straight.',
  ], 'Bring your chest to the bench, not your chin, with your hips in line the whole way.', [
    'Make sure the bench cannot slide',
    'You should feel it across your chest',
    'The lower the surface, the harder it is: work your way down',
  ], b => crossBench(b.armR.c[0] + 8)),

  'band-push-up': pushUp({}, [
    'Put a band across your shoulder blades and trap an end under each palm. Hands a little wider than your shoulders, body straight.',
    'Lower your chest until it is just off the floor, then press up against the band. It pulls hardest as your arms straighten.',
  ], 'Finish every one with your arms fully straight: the last part is what the band is for.', [
    'Keep the band high on your back, clear of your neck',
    'Too hard? Use a thinner band, or no band',
    'You should feel it in your chest and the backs of your arms',
  ], bandRound),

  'weighted-push-up': pushUp({}, [
    'Have someone lay a plate flat across your shoulder blades. Hands a little wider than your shoulders, body in one straight line.',
    'Lower slowly until your chest is just off the floor, back level so the plate stays put. Press up. Have the plate lifted off at the end.',
  ], 'The plate sits high, between your shoulder blades, never on your lower back.', [
    'Squeeze your backside so your hips cannot sag under the weight',
    'On your own? Wear a loaded rucksack instead of a plate',
    'Not ready? Get to fifteen good push-ups without weight first',
  ], b => onBack(b)),

  'deficit-push-up': pushUp({
    view: [32, 9], hands: 9, low: 17.5, out: 35, behind: 3, bend: [-1, 0, 0.7], bendLow: [-0.6, 1, 0.8],
  }, [
    'Put each hand on a low block or a pair of handles, a little wider than your shoulders. Body in one line from head to heels.',
    'Let your chest sink between the blocks until it is lower than your hands. Then press up until your arms are straight.',
  ], 'Deficit means your chest can sink lower than your hands. Stop at a good stretch, not at a pain.', [
    'Too hard? Take the blocks away until you can do ten',
    'You should feel your chest stretch at the bottom',
    'Check the blocks cannot slide or tip',
  ], b => boxes(b.armR.c[0] + 2, 36, 9)),

  'ring-push-up': pushUp({
    view: [32, 8], hands: RINGS - 4, low: 34, out: 22, outLow: 29, behind: 9,
    grip: { open: false, fingers: undefined }, bendLow: [-1, 0.6, 0.6],
  }, [
    'Hang two rings just above the floor. Hold one in each hand under your shoulders, arms straight, body in one line.',
    'Lower slowly until your chest is level with your hands, letting the rings drift out a little. Then press them back together.',
  ], 'Stop the rings wobbling before you go down: arms straight, shoulders pushed away from your ears.', [
    'Keep the rings close to your body the whole way',
    'You should feel your chest squeeze as the rings come together',
    'Too hard? Raise the rings so your body is more upright',
  ], b => [...ring(b.armR.c, 135, [1, 0, 0], [0, 1, 0.18]), ...ring(b.armL.c, 135, [1, 0, 0], [0, 1, -0.18])]),

  'archer-push-up': archer(),
  'clap-push-up': clap(),

  'diamond-pushup': pushUp({
    view: [32, 11], out: 5.5, low: 19, behind: 16, bend: [-1, 0, 0.5], bendLow: [-1, 0.5, 0.75], grip: { fingers: [90, -38] },
  }, [
    'Put your hands together under your chest so your thumbs and first fingers touch and make a diamond. Body in one straight line.',
    'Lower your chest to the backs of your hands, elbows brushing back past your ribs. Then push up until your arms are straight.',
  ], 'Keep your elbows close to your sides. If they swing out wide, your shoulders take over from your arms.', [
    'Hands under your chest, not under your face',
    'You should feel it in the backs of your upper arms',
    'Too hard? Put your knees down, or your hands on a bench',
  ]),

  'close-grip-push-up': pushUp({
    out: 17.5, low: 17, behind: 14, bend: [-1, 0, 0.1], bendLow: [-1, 0.5, 0.12],
  }, [
    'Set your hands right under your shoulders, no wider, fingers forward. Legs straight back, one line from head to heels.',
    'Lower with your elbows sliding back along your ribs until your chest is just off the floor. Then push up to straight arms.',
  ], 'Your upper arms stay against your sides all the way down and all the way up.', [
    'You should feel it in the backs of your upper arms',
    'Hips stay in line: no sagging as you tire',
    'Too hard? Put your hands on a bench instead',
  ]),
};

// ─── Dips ───────────────────────────────────────────────────────────────────

/** Height of the dip bars, and how far each is from the middle. */
const BARS = 118;
const GRIP = 27;

const dipBars = (out = GRIP): Solid[] => [1, -1].flatMap(s => [
  rod([-40, BARS, out * s], [0, BARS, out * s], 1.7), rod([0, BARS, out * s], [34, BARS, out * s], 1.7),
  post([-40, BARS + 1.5, out * s], [-40, 2, out * s], 2.4),
  post([-62, 2.4, out * s], [-16, 2.4, out * s], 2.2),
]);
const dipFrame = (out = GRIP): Solid[] => [...dipBars(out), post([-40, 40, -out], [-40, 40, out], 2.2)];

interface Dip {
  view: Move['view'];
  /** Trunk tipped forward, top and bottom. */
  lean: P2;
  /** Shoulders ahead of the hands, top and bottom. */
  ahead: P2;
  /** Shoulders above the hands at the bottom. */
  low?: number;
  bend: V3;
  bendLow: V3;
  out?: number;
  outLow?: number;
  /** Legs: [thigh, shin] angles. */
  legs?: Pair;
  hands?: number;
  curl?: number;
  nod?: number;
}

/** Shoulders over a hand, and the hips hung from them. */
function hung(sx: number, sy: number, lean: number, curl = 0): P2 {
  // The upper back carries the curl, so the shoulders sit a little off the straight line.
  const mid = lean + curl / 2;
  const top = lean + curl;
  return [
    sx - 13 * sin(lean) - 14 * sin(mid) - (BACK - 27) * sin(top),
    sy - 13 * cos(lean) - 14 * cos(mid) - (BACK - 27) * cos(top),
  ];
}

function dip(d: Dip, say: Words, cue: string, tips: string[], kit: Move['kit']): Move {
  const { out = GRIP, hands = BARS, curl = -5, nod = 0 } = d;
  const y = hands + 2;
  const one = (i: 0 | 1, o: number, bend: V3): Step => {
    const dx = d.ahead[i];
    const up = i ? d.low ?? 29 : Math.sqrt(57.4 ** 2 - dx ** 2 - (o - BONE.shoulder) ** 2);
    return {
      hips: hung(dx, y + up, d.lean[i], curl), lean: d.lean[i], curl, nod,
      arms: { to: [0, y, o], bend }, legs: d.legs ?? { upper: [6, 0], lower: [-50, 0] },
    };
  };
  return {
    view: d.view, cue, tips, kit, arrows: ['hips'],
    breathe: 'Breathe in on the way down and out as you press up.',
    steps: [{ ...one(0, out, d.bend), say: say[0] }, { ...one(1, d.outLow ?? out, d.bendLow), say: say[1] }],
  };
}

const BENT_BEHIND: Pair = { r: { upper: [-8, 0], lower: [-82, -4] }, l: { upper: [-8, 0], lower: [-74, -4] } };

/** Belt round the hips with a plate hanging from it. */
function hungPlate(b: Body): Solid[] {
  const [u, f, r] = b.low;
  const side = (s: number): V3 => at(b.hips, [u, 1], [f, 7], [r, 13 * s]);
  const ring: V3 = [b.hips[0] + 15, b.hips[1] - 26, 0];
  const c: V3 = [ring[0], ring[1] - 15, 0];
  return [
    wire([side(1), at(b.hips, [u, 3], [f, 11.5]), side(-1)], 1.6, 30),
    wire([side(1), ring], 0.9, 30), wire([side(-1), ring], 0.9, 10),
    disc(c, [1, 0, 0.25], 15, 4, 40),
  ];
}

const DIPS: Record<string, Move> = {
  'dip-chest': dip({
    view: [34, 8], lean: [20, 38], ahead: [6, 17], bend: [-1, 0, 0.5], bendLow: [-1, 0.1, 0.62], legs: BENT_BEHIND, nod: -10,
  }, [
    'From a box, hold the bars and straighten your arms to take your weight. Bend your knees behind you and tip your chest forward.',
    'Lower with your elbows going back and slightly out, until your upper arms are level. Then press back up. Finish by stepping onto the box.',
  ], 'The forward tilt is what puts this on your chest. Go upright and your arms take over.', [
    'Too hard? Use the assisted dip machine, or only lower slowly',
    'You should feel a stretch across your lower chest at the bottom',
    'Stop where your upper arms are level: deeper can hurt the shoulder',
  ], () => dipFrame()),

  'dip-tricep': dip({
    view: [-38, 8], lean: [3, 9], ahead: [1, 13], low: 28, out: 23, bend: [-1, 0, 0], bendLow: [-1, 0.2, 0.02],
    legs: { upper: [6, 0], lower: [0, 0] },
  }, [
    'From a box, hold the bars by your hips and straighten your arms to take your weight. Body upright, legs hanging straight down.',
    'Bend your elbows straight back, close to your ribs, until your upper arms are level. Then press to straight arms. Step off onto the box.',
  ], 'Keep your chest up and your body upright. Leaning forward turns it into a chest exercise.', [
    'Elbows point behind you, not out to the sides',
    'You should feel it in the backs of your upper arms',
    'Too hard? Use the assisted dip machine, or only lower slowly',
  ], () => dipFrame(23)),

  'weighted-dip': dip({
    view: [34, 8], lean: [6, 14], ahead: [2, 14], low: 28.5, out: 25, bend: [-1, 0, 0.1], bendLow: [-1, 0.2, 0.2],
    legs: { upper: [10, 0], lower: [-46, -4] },
  }, [
    'Hang a plate from a dip belt (a belt with a chain) in front of your thighs. From a box, take your weight on straight arms.',
    'Lower slowly, elbows back, until your upper arms are level with the bars. Then press to straight arms and step back onto the box to finish.',
  ], 'Add weight only when you can do ten good dips without it.', [
    'Never jump up or drop down with the weight on',
    'Do not let the plate swing: go down slowly',
    'You should feel it in the backs of your arms and lower chest',
  ], b => [...dipFrame(25), ...hungPlate(b)]),

  'ring-dip': dip({
    view: [40, 8], hands: 112, lean: [4, 22], ahead: [2, 15], low: 27, out: 22, outLow: 25, bend: [-1, 0, 0.4], bendLow: [-1, 0.1, 0.4],
    legs: { upper: [4, 0], lower: [-48, -4] }, nod: -4,
  }, [
    'From a box, hold the rings by your hips and straighten your arms to take your weight. Turn your thumbs out a little and get steady.',
    'Lower slowly, tipping forward a little, until your shoulders are level with your elbows. Press up and turn your thumbs out again.',
  ], 'Hold the top position steady for ten seconds first. If you shake there, you are not ready to go down.', [
    'Keep the rings close to your sides the whole way',
    'Too hard? Keep your feet on a box and let your legs help',
    'You should feel it in your lower chest and the backs of your arms',
  ], b => [...ring(b.armR.c, 216, [1, 0, 0.35], [0, 1, 0]), ...ring(b.armL.c, 216, [1, 0, -0.35], [0, 1, 0])]),
  'assisted-dip': dip({
    view: [-34, 9], hands: 112, lean: [4, 10], ahead: [1, 13], low: 28, out: 25, bend: [-1, 0, 0], bendLow: [-1, 0.2, 0.1],
    legs: { upper: [2, 0], lower: [-90, 0] },
  }, [
    'Set the weight, which lifts you: more weight makes it easier. Hold the handles, kneel on the pad one knee at a time, arms straight.',
    'Let the pad sink with you as your elbows bend back, until your upper arms are level. Then press down to straight arms.',
  ], 'Go down as slowly as you come up. The pad is there to help you, not to bounce you.', [
    'Elbows point behind you, close to your ribs',
    'You should feel it in the backs of your upper arms',
    'Hold on tight until you have stepped off: the pad springs up',
  ], b => {
    const y = b.legR.b[1] - 6;
    const x = b.legR.b[0];
    return [
      block([66, 78, 0], [150, 26, 56], 0, -20),
      ...[1, -1].flatMap(s => [
        rod([-14, 112, 25 * s], [16, 112, 25 * s], 1.7), post([16, 112, 25 * s], [54, 112, 25 * s], 2.2),
        post([-44, 2.4, 25 * s], [80, 2.4, 25 * s], 2.2),
      ]),
      pad([x - 44, y - 3, 0], [x + 10, y - 3, 0], 6, 40),
      post([x + 8, y - 8, 0], [56, y - 8, 0], 2.4),
    ];
  }),

  'machine-dip': {
    view: [26, 9], arrows: ['hands'],
    steps: [
      {
        hips: [0, 54], lean: -3, curl: -4,
        arms: { to: [7, 71, 27], bend: [-1, 0, 0.12] }, legs: { to: foot(43, 13), bend: [0.5, 1, 0] },
        say: 'Set the seat so the handles are level with your lower ribs. Sit back against the pad, palms facing in, elbows bent behind you.',
      },
      {
        hips: [0, 54], lean: -3, curl: -4,
        arms: { to: [6, 46.5, 27], bend: [-1, 0, 0.12] }, legs: { to: foot(43, 13), bend: [0.5, 1, 0] },
        say: 'Push the handles straight down until your arms are straight. Then let them rise slowly to where you started.',
      },
    ],
    cue: 'Your back stays on the pad and your shoulders stay down. Only your arms move.',
    breathe: 'Breathe out as you push down, in as the handles come back up.',
    tips: ['Elbows point behind you, close to your sides', 'You should feel it in the backs of your upper arms', 'If you lift off the seat, the weight is too heavy'],
    kit: b => [
      pad([-10, 41, 0], [20, 41, 0], 6, 34), post([4, 38, 0], [4, 3, 0], 2.4), post([-46, 2.4, 0], [30, 2.4, 0], 2.4),
      pad([-15, 52, 0], [-18, 108, 0], 7, 28, [1, 0, 0]), post([-44, 3, 0], [-44, 84, 0], 3), post([-44, 80, 0], [-20, 80, 0], 2.2),
      rod([-44, 62, -29], [-44, 62, 29], 2),
      ...([b.armR.c, b.armL.c]).flatMap((c): Solid[] => {
        const z = Math.sign(c[2]) * 27;
        return [
          rod([c[0] - 9, c[1], z], [c[0] + 9, c[1], z], 1.7),
          post([-44, 62, Math.sign(z) * 29], [c[0] - 9, c[1], z], 2),
        ];
      }),
    ],
  },

  'bench-dip': (() => {
    const ankle: V3 = [92.4, 6.5, 9.5];
    const one = (sx: number, sy: number, lean: number, toe: number, bend: V3): Step => ({
      hips: hung(sx, sy, lean, -4), lean, curl: -4,
      arms: { to: [-3, 47, 21], bend, open: true, fingers: [62, 0] },
      legs: { to: ankle, toes: [toe, 4], bend: [0, 1, 0] },
    });
    return {
      view: [22, 8], arrows: ['hips'],
      steps: [
        {
          ...one(10.5, 102.2, -14, 146, [-1, 0, 0]),
          say: 'Hold the edge of a bench beside your hips, fingers pointing forward. Straighten your arms, slide your hips off the front, legs out on your heels.',
        },
        {
          ...one(12, 74, 3, 160, [-1, 0.2, 0]),
          say: 'Bend your elbows straight back and lower your hips close to the bench until your upper arms are level. Push back up.',
        },
      ],
      cue: 'Your back almost brushes the bench on the way down. If your hips drift forward, your shoulders pay for it.',
      breathe: 'Breathe in on the way down and out as you push up.',
      tips: [
        'Go no lower than level upper arms, to look after your shoulders', 'You should feel it in the backs of your upper arms',
        'Too hard? Bend your knees and put your feet flat',
      ],
      kit: () => crossBench(-14),
    } satisfies Move;
  })(),
};

// ─── Upside down ────────────────────────────────────────────────────────────

/** Hips and legs when the ankles and the shoulders are both fixed and the legs and back straight: bent at the hips, hips up. */
function folded(ankle: P2, shoulder: P2, leg = LEG): Pick<Step, 'hips' | 'lean'> & { raise: number } {
  const [dx, dy] = [shoulder[0] - ankle[0], shoulder[1] - ankle[1]];
  const d = Math.min(Math.hypot(dx, dy), leg + BACK - 0.01);
  const [ux, uy] = [dx / d, dy / d];
  const along = (leg * leg - BACK * BACK + d * d) / (2 * d);
  const off = Math.sqrt(Math.max(0, leg * leg - along * along));
  const hips: P2 = [ankle[0] + ux * along - uy * off, ankle[1] + uy * along + ux * off];
  return {
    hips,
    lean: deg(Math.atan2(shoulder[0] - hips[0], shoulder[1] - hips[1])),
    raise: deg(Math.atan2(ankle[0] - hips[0], hips[1] - ankle[1])),
  };
}

/** A wall whose near side is at `face`, behind (+1) or in front (-1) of it along x. */
const board = (face: number, way: 1 | -1, tall = 215, wide = 84): Solid => block([face + 2.5 * way, tall / 2, 0], [tall, 5, wide], 0, -60);

const PIKE: { ankle: P2; hand: number; toe: number } = { ankle: [0, toeHeight(30)], hand: 92, toe: 30 };

function pike(shoulder: P2, arms: Limb, nod: number): Step {
  const f = folded(PIKE.ankle, shoulder);
  const leg: P2 = [f.raise, 0];
  return { hips: f.hips, lean: f.lean, nod, arms, legs: { upper: leg, lower: leg, toes: [PIKE.toe] } };
}

const WALL = 23.5;

/** Upside down with the back to the wall and the heels on it, shoulders at (sx, sy), hands at x = 0. */
function onHeels(sx: number, sy: number, arms: Limb, toes = -140): Step {
  const ankle = WALL - 5.5;
  const tilt = deg(Math.asin((ankle - sx) / (LEG + BACK)));
  const lean = 180 + tilt;
  return {
    hips: [sx + BACK * sin(tilt), sy + BACK * cos(tilt)], lean,
    arms, legs: { upper: [-lean, 0], lower: [-lean, 0], toes: [toes, 0] },
  };
}

/** How far the ankle is from a wall the toes press on, toes `t` in from pointing down. */
const toeGap = (t: number) => 19.5 * sin(t) + 5 * cos(t) + 2.2;

/** Part-way up a wall walk: ankles up the wall, shoulders over the hands. */
function climbing(high: P2, toe: number, hands: P2, sx: number, sy = 60.5): Step {
  const mid: P2 = [toeGap(toe), (high[0] + high[1]) / 2];
  const f = folded(mid, [sx, sy], LEG - 1.5);
  const leg = (y: number): Limb => ({ to: [toeGap(toe), y, 9.5], toes: [-toe], bend: [1, -1, 0] });
  const arm = (x: number): Limb => ({ ...palm(x, 20), fingers: [90], bend: [1, 0, 0.4] });
  return { hips: f.hips, lean: f.lean, arms: { r: arm(hands[0]), l: arm(hands[1]) }, legs: { r: leg(high[0]), l: leg(high[1]) } };
}

/** Hands down and both feet still on the floor, the back leg straight: ready to kick up. */
const lunge = folded([-101, toeHeight(30)], [-9, 60.5]);

const INVERTED: Record<string, Move> = {
  'pike-push-up': {
    view: [24, 8],
    steps: [
      {
        ...pike([PIKE.hand - 4, 60.3], { ...palm(PIKE.hand, 25), bend: [-1, 0, 0.8] }, 8),
        say: 'From a push-up position, walk your feet in and push your hips high, so you make an upside-down V. Look back at your feet.',
      },
      {
        ...pike([PIKE.hand + 11, 29], { ...palm(PIKE.hand, 25), bend: [-1, 0.4, 0.75] }, 4),
        say: 'Bend your elbows until the top of your head lightly touches the floor, just in front of your hands. Then push back up and away.',
      },
    ],
    cue: 'Keep your hips high. If they drop, it turns into an ordinary push-up.',
    breathe: 'Breathe in as your head goes down, out as you push up.',
    tips: ['Elbows point back at about 45 degrees, not out sideways', 'You should feel it in your shoulders', 'Too hard? Go only halfway down to begin with'],
  },

  'handstand-push-up': {
    view: [-38, 7], arrows: ['hips'],
    steps: [
      {
        ...onHeels(1, 60.2, { ...palm(0, 27), bend: [-1, 0, 0.6] }),
        say: 'Lay folded mats by a wall. Put your hands either side, wider than your shoulders, 15 cm from the wall. Kick up so your heels rest on it, arms straight.',
      },
      {
        ...onHeels(9, 35.5, { ...palm(0, 27), bend: [-1, 0.3, 0.8] }),
        say: 'Lower slowly, elbows away from the wall and out, until your head lightly touches the mats. Push up to straight arms. To finish, bring one foot down at a time.',
      },
    ],
    cue: 'Go down slowly every time. Your head should touch like an egg, never drop.',
    breathe: 'Breathe in on the way down and out as you push up.',
    tips: ['First: hold a wall handstand for a minute, do ten pike push-ups', 'You should feel it in your shoulders and the backs of your arms', 'A thicker pile of mats makes it easier'],
    // Two mats under the head, between the hands.
    kit: () => [board(WALL, 1), ...[1.5, 4.5].map(y => pad([-14, y, 0], [22, y, 0], 2.6, 34, [0, 1, 0], -30))],
  },

  'handstand-hold': {
    view: [-38, 7],
    steps: [
      {
        ...lunge, arms: { ...palm(0, 20), bend: [-1, 0, 0.6] }, nod: 4,
        legs: { r: { upper: [lunge.raise, 0], lower: [lunge.raise, 0], toes: [30] }, l: { ...heelUp(-70, 9.5, 48), bend: [1, -0.2, 0] } },
        say: 'Face a wall. Hands flat, shoulder width, fingertips about 15 cm from it. One foot forward, one back, hips high, arms straight.',
      },
      {
        hips: [-36, 99], lean: 146, nod: 4,
        arms: { ...palm(0, 20), bend: [-1, 0, 0.6] },
        legs: { r: { upper: [-152, 0], lower: [-156, 0], toes: [-170] }, l: { ...heelUp(-70, 9.5, 48), bend: [1, -0.2, 0] } },
        say: 'Swing the back leg up towards the wall and push off the front foot. Keep your arms straight and look at the floor between your hands.',
      },
      {
        ...onHeels(1, 61.2, { ...palm(0, 20), bend: [-1, 0, 0.6] }, -165),
        say: 'Rest both heels on the wall, push the floor away and hold. Come down one foot at a time while you can still do it slowly.',
      },
    ],
    cue: 'Arms straight and shoulders pushed up by your ears. Bent arms are what tip you over.',
    breathe: 'Small, steady breaths. Do not hold your breath upside down.',
    tips: ['Squeeze your backside so your back does not bend like a banana', 'You should feel it in your shoulders', 'Too hard? Do the wall walk and hold halfway up'],
    kit: () => [board(WALL, 1)],
  },

  'wall-walk': {
    view: [24, 8], arrows: ['hands', 'feet'],
    steps: [
      {
        ...climbing([toeHeight(4), toeHeight(4)], 4, [134, 134], 137, 60.8),
        say: 'Start in a push-up position with the soles of your feet against the bottom of a wall. Arms straight, body in one line.',
      },
      {
        ...climbing([80, 92], 12, [137, 130], 138),
        say: 'Walk your feet up the wall in small steps and start walking your hands back towards it.',
      },
      {
        ...climbing([161, 154], 45, [98, 109], 106),
        say: 'Keep going, one hand and one foot at a time, pulling your belly in so your back does not sag.',
      },
      {
        ...climbing([193, 193], 82, [37, 37], 37.5, 61.4),
        say: 'Finish with your chest close to the wall and your arms straight. Then walk your hands out and your feet down the same way.',
      },
    ],
    cue: 'Come down as slowly as you went up. Most falls happen when people rush the way back.',
    breathe: 'A breath with every step or two. Do not hold it.',
    tips: ['Small steps: only one hand or foot moves at a time', 'Too hard? Go only halfway up, then walk back down', 'You should feel it in your shoulders and stomach'],
    kit: () => [board(0, -1)],
  },
};

// ─── Planks ─────────────────────────────────────────────────────────────────

/** Where the right (1) or left (-1) shoulder is, measured from the hips, for a trunk held a given way. */
function shoulderOff(t: Pick<Step, 'lean' | 'curl' | 'twist' | 'spine' | 'front' | 'side' | 'reach'>, s: 1 | -1 = 1): V3 {
  const b = solve({ ...t, hips: [0, 0, 0], arms: {}, legs: {} });
  return (s > 0 ? b.armR : b.armL).a;
}

/** Elbows under the shoulders, forearms flat and pointing forward. */
const FOREARM: Limb = { upper: [0, 0], lower: [90, 0] };
const ON_ELBOWS = 32;

const elbowPlank = (l: Line = {}, high = ON_ELBOWS): Step => ({ ...straight(l, leanFor(l, high)), nod: -4, arms: FOREARM });

/** The same with the knees still down. The toes and elbows are already where they will be. */
function kneelingPlank(back = -6.5, high = 31): Step {
  const [ax, ay] = ankleOf({});
  const s: P2 = [shoulderAt({}, leanFor({}, ON_ELBOWS))[0] + back, high];
  const knee: P2 = [ax + Math.sqrt(BONE.shin ** 2 - (ay - 6.2) ** 2), 6.2];
  const f = folded(knee, s, BONE.thigh);
  return { hips: f.hips, lean: f.lean, nod: -4, arms: { ...FOREARM, upper: [-back * 2.1, 0] }, legs: { to: [ax, ay, 9.5], toes: [14], bend: [1, -1, 0] } };
}

/** A plank on straight arms, the hands `out` from the middle. */
function handPlank(l: Line, out = 19, high = 0, ahead = 1): Step {
  const lean = leanFor(l, 61 + high);
  return { ...straight(l, lean), nod: -6, arms: { ...palm(shoulderAt(l, lean)[0] - ahead, out, high), bend: [-1, 0, 0.5] } };
}
const planted = (p: Step) => (p.arms as Limb).to as V3;

const plankUpDown = (): Move => {
  const l: Line = { apart: 4 };
  const low = elbowPlank(l);
  const ex = shoulderAt(l, low.lean as number)[0];
  const high = handPlank(l, 20);
  const x = planted(high)[0];
  const half = straight(l, leanFor(l, 37));
  const hand: Limb = { ...palm(x, 20), bend: [-1, 0.4, 0.6] };
  const down: Limb = { to: [ex + 30, 4, 19], bend: [0, -1, 0] };
  return {
    view: [24, 8], line: 'body', loop: 'round', arrows: ['hands'],
    steps: [
      { ...low, arms: down, say: 'Start on your forearms, elbows under your shoulders. Feet a little apart, body in one line from head to heels.' },
      { ...half, nod: -5, twist: -15, arms: { r: hand, l: down }, say: 'Put one hand flat on the floor where its elbow was and start to push up.' },
      { ...high, say: 'Plant the other hand and straighten both arms, so you finish at the top of a push-up.' },
      { ...half, nod: -5, twist: 15, arms: { r: down, l: hand }, say: 'Go back down one forearm at a time. Next time, lead with the other arm.' },
    ],
    cue: 'Your hips stay level and still. Imagine a glass of water balanced on your lower back.',
    breathe: 'Steady breaths: out as you push up, in as you go down.',
    tips: ['Set your feet wider if you rock from side to side', 'You should feel it in your stomach and the backs of your arms', 'Too hard? Do it with your knees on the floor'],
  };
};

const shoulderTap = (): Move => {
  const l: Line = { apart: 7 };
  const top = handPlank(l, 18);
  const [sx] = shoulderAt(l, top.lean as number);
  const tap: Limb = { to: [sx + 5, 52, -13], bend: [-0.3, -1, 0.6], open: true, fingers: [130, -50] };
  const stay = top.arms as Limb;
  return {
    view: [40, 8], line: 'body', loop: 'round', arrows: ['hands'],
    steps: [
      { ...top, say: 'Hold the top of a push-up, hands under your shoulders. Set your feet wide so you are steady.' },
      { ...top, arms: { r: tap, l: stay }, say: 'Lift one hand and touch the front of the other shoulder. Your hips do not move.' },
      { ...top, say: 'Put that hand back down under its shoulder and get steady again.' },
      { ...top, arms: { r: stay, l: tap }, say: 'Then lift the other hand and touch the other shoulder. Keep swapping, slowly.' },
    ],
    cue: 'If your hips swing from side to side, set your feet wider and slow down.',
    breathe: 'Breathe slowly and evenly, out as each hand lifts.',
    tips: ['Push the floor away hard with the hand that stays down', 'You should feel it in your stomach, holding you square', 'Too hard? Put your hands on a bench instead of the floor'],
  };
};

/** Lying or propped on the left side, chest to the eye. The head end points along x, `up` degrees above level. */
interface SideOn { up: number; side?: number }
const propped = ({ up, side = 0 }: SideOn) => ({ spine: [cos(up), sin(up), 0] as V3, front: [0, 0, 1] as V3, side });

/** Hips put so that the lower shoulder is over the elbow at x = 0. */
function onOneElbow(t: SideOn, sx = 0, sy = 32): Pick<Step, 'hips' | 'spine' | 'front' | 'side'> {
  const trunk = propped(t);
  const o = shoulderOff(trunk, -1);
  return { ...trunk, hips: [sx - o[0], sy - o[1], 0] };
}
const ELBOW_DOWN: Limb = { to: [0, 4, -29], bend: [0, -1, 0] };
const ARM_UP: Limb = { upper: [178, 0], lower: [180, 0], open: true };
/** Hand of the upper arm on the upper hip. */
const onHip = (p: Pick<Step, 'hips'>, up: number): Limb => ({ to: [p.hips[0] + 4 - 14 * sin(up), p.hips[1] + 17, 4], bend: [0.3, 1, -0.2] });

function sidePlank(top: (p: Pick<Step, 'hips'>, up: number) => Limb) {
  const lineUp = 17.7;
  const feet = (x: number): Pair => ({
    r: { to: [x - 1.5, 12.2, 0], toes: [0, 90], bend: [0.2, 0, 1] },
    l: { to: [x + 1.2, 5.2, 0], toes: [0, -90], bend: [0.2, 0, -1] },
  });
  const up = onOneElbow({ up: lineUp });
  const x = up.hips[0] - LEG * cos(lineUp) + 0.3;
  const at = (t: SideOn, sx: number): Step => {
    const p = onOneElbow(t, sx, Math.sqrt(28 * 28 - sx * sx) + 4);
    return { ...p, arms: { r: top(p, t.up), l: ELBOW_DOWN }, legs: feet(x) };
  };
  return { line: at({ up: lineUp }, 0), at };
}

const sidePlankHold = (): Move => {
  const s = sidePlank(() => ARM_UP);
  return {
    view: [16, 9], line: 'body', arrows: ['hips'],
    steps: [
      { ...s.at({ up: 28, side: -12 }, 0), arms: { r: { to: [-15, 9.5, 14], bend: [-0.6, 0.6, 0.5], open: true, fingers: [10, 10] }, l: ELBOW_DOWN }, say: 'Lie on your side with your elbow right under your shoulder, forearm pointing forward. Legs straight, one foot on the other.' },
      { ...s.line, say: 'Lift your hips until you make one straight line from head to feet, top arm up. Hold, lower, then do the other side.' },
    ],
    cue: 'Hips forward and high. The first thing to go is the hips sinking back and down.',
    breathe: 'Slow, even breaths for the whole hold.',
    tips: ['Push the floor away so you do not sink into your shoulder', 'You should feel it down the side nearest the floor', 'Too hard? Bend your knees and hold from there'],
  };
};

const sidePlankDip = (): Move => {
  const s = sidePlank(onHip);
  return {
    view: [16, 9], arrows: ['hips'],
    steps: [
      { ...s.at({ up: 15, side: 4 }, -3), say: 'Lie on your side, elbow under your shoulder, one foot on the other. Lift your hips so your body makes one straight line.' },
      { ...s.at({ up: 20, side: -10 }, 0), say: 'Lower your hips until they almost touch the floor, then lift them a little higher than before. Do one side, then the other.' },
    ],
    cue: 'Only your hips go up and down. Your elbow and feet stay where they are and your chest faces forward.',
    breathe: 'Breathe in as your hips go down, out as you lift them.',
    tips: ['Slow and smooth, no bouncing off the floor', 'You should feel it in the side of your waist nearest the floor', 'Too hard? Bend your knees and lift from there'],
  };
};

const copenhagen = (): Move => {
  const top = 43;
  const make = (t: SideOn, sx: number, low: Limb): Step => {
    const p = onOneElbow(t, sx, Math.sqrt(28 * 28 - sx * sx) + 4);
    return { ...p, arms: { r: onHip(p, t.up), l: ELBOW_DOWN }, legs: { r: { to: [-132, top + 5, 0], toes: [0, 90], bend: [0.2, 0, 1] }, l: low } };
  };
  return {
    view: [18, 9], arrows: ['hips', 'feet'],
    steps: [
      {
        ...make({ up: 27, side: -12 }, 0, { to: [-126, 5.5, 0], toes: [0, -90], bend: [0.2, 0, -1] }),
        say: 'Lie on your side, elbow under your shoulder. Put the inside of your top foot on a bench. The other leg lies underneath.',
      },
      {
        ...make({ up: 2 }, 0, { to: [-131, 31, 0], toes: [0, -90], bend: [0.2, 0, -1] }),
        say: 'Press the top foot into the bench and lift your hips until you are straight, lower leg up under the bench. Hold, then swap sides.',
      },
    ],
    cue: 'The inside of the top thigh does the lifting. Press that foot down as if to crush the bench.',
    breathe: 'Breathe out as you lift, then slow breaths while you hold.',
    tips: ['Too hard? Rest your knee on the bench, not your foot', 'You should feel it high on the inside of your top thigh', 'Stop at any sharp pain near the groin'],
    kit: () => crossBench(-135),
  };
};

const PLANKS: Record<string, Move> = {
  plank: {
    view: [18, 6], line: 'body', arrows: ['hips'],
    steps: [
      { ...kneelingPlank(), say: 'Kneel with your forearms on the floor, elbows right under your shoulders, forearms side by side. Tuck your toes under.' },
      { ...elbowPlank(), say: 'Lift your knees until you make one straight line from head to heels. Hold it, then put your knees down to rest.' },
    ],
    cue: 'Squeeze your backside and pull your belly button up towards your ribs. Stop when your hips start to sag.',
    breathe: 'Slow breaths in through your nose and out through your mouth. Never hold it.',
    tips: ['You should feel it in your stomach, not your lower back', 'Push the floor away so your chest does not sink', 'Too hard? Keep your knees down, hips still in line'],
  },

  'weighted-plank': {
    view: [18, 9], line: 'body', arrows: [],
    steps: [
      { ...elbowPlank(), say: 'Get into a plank first: forearms down, elbows under your shoulders, one straight line from head to heels.' },
      { ...elbowPlank(), say: 'Have someone lay a plate flat across your upper back. Hold without letting it tip, and have it lifted off before you rest.' },
    ],
    cue: 'The plate goes on your upper back. On your lower back it would only push your hips down.',
    breathe: 'Slow, even breaths, even with the weight on.',
    tips: ['You should feel it in your stomach, not your lower back', 'On your own? Wear a loaded rucksack instead of a plate', 'Not ready? Hold a plain plank for a full minute first'],
    // Held over the back, then set down on it.
    kit: (b, phase) => (phase < 0.1 ? [] : [disc(at(b.neck, [b.top[0], -21], [b.top[1], -11.5 - 24 * (1 - Math.min(1, phase))]), b.top[1], 18, 4, 30)]),
  },

  'rkc-plank': (() => {
    const l: Line = {};
    const curl = 9;
    const arms: Limb = { upper: [22, -4], lower: [90, -25] };
    // Legs and hips in line, upper back gently rounded, elbows ahead of the shoulders.
    let lean = 60;
    const shoulder = () => straight(l, lean).hips[1] + shoulderOff({ lean: lean + 1, curl })[1];
    while (shoulder() > 4 + 28 * cos(22) && lean < 100) lean += 0.1;
    return {
      view: [22, 8], line: 'body', arrows: ['hips'],
      steps: [
        { ...kneelingPlank(-3, 30), arms, say: 'Kneel on your forearms with your elbows a little ahead of your shoulders and your fists together. Tuck your toes under.' },
        {
          ...straight(l, lean), lean: lean + 1, curl, nod: -4, arms,
          say: 'Lift up, straighten your legs, tuck your backside under and drag your elbows towards your toes. Squeeze it all for ten seconds.',
        },
      ],
      cue: 'RKC is a short, all-out plank. If you could hold it for a minute, you are not squeezing hard enough.',
      breathe: 'Short, sharp breaths out through tight lips while you squeeze.',
      tips: ['Squeeze your backside as if holding a coin', 'You should feel your whole middle shaking', 'Too hard? Get an ordinary plank steady first'],
    } satisfies Move;
  })(),

  'plank-up-down': plankUpDown(),
  'plank-shoulder-tap': shoulderTap(),
  'side-plank': sidePlankHold(),
  'side-plank-hip-dip': sidePlankDip(),
  'copenhagen-plank': copenhagen(),
};

// ─── On hands and feet ──────────────────────────────────────────────────────

/** Angles for a leg or arm from one place to another. */
const raiseTo = (from: P2, to: P2) => deg(Math.atan2(to[0] - from[0], from[1] - to[1]));

/** Hands and toes on the floor, knees under the hips and `off` the floor. Hips above x = 0. */
const KNEE_DOWN = 6;
function table(off: number, tucked: boolean): { pose: Pick<Step, 'hips' | 'lean' | 'nod'>; ankle: Limb; hand: number } {
  const hy = KNEE_DOWN + off + BONE.thigh;
  const lean = deg(Math.acos((60.8 - hy) / BACK));
  const ay = tucked ? toeHeight(14) : 6;
  const ax = -Math.sqrt(BONE.shin ** 2 - (ay - KNEE_DOWN) ** 2);
  return {
    pose: { hips: [0, hy], lean, nod: -4 },
    ankle: { to: [ax, ay, 9.5], toes: [tucked ? 14 : -66], bend: [1, -1, 0] },
    hand: BACK * sin(lean),
  };
}

type Pose2 = Omit<Step, 'say'>;
const STAND: Pose2 = { hips: [0, 92.5], lean: 0, curl: -4, arms: { upper: [2, 6], lower: [10, 4], open: true }, legs: { to: foot(0, 10) } };

const bearPlank = (): Move => {
  const down = table(0, true);
  const up = table(6, true);
  const arms: Limb = { ...palm(up.hand, 19), bend: [-1, 0, 0.4] };
  return {
    view: [20, 8], line: 'back', arrows: ['knees'],
    steps: [
      { ...down.pose, arms, legs: down.ankle, say: 'On hands and knees, hands under your shoulders, knees under your hips, toes tucked under. Back flat like a table.' },
      { ...up.pose, arms, legs: down.ankle, say: 'Lift both knees just off the floor, about the height of a fist. Hold there with your back still flat, then set them down.' },
    ],
    cue: 'Only just off the floor. If your hips climb higher than your shoulders, you have made it easier.',
    breathe: 'Breathe out as your knees lift, then slow, even breaths.',
    tips: ['Push the floor away with your hands', 'You should feel it in your stomach and the fronts of your thighs', 'Too hard? Lift for two breaths, rest, and go again'],
  };
};

/** Crawling: each step has one hand and the opposite foot on their way forward, the others pushing back. */
function crawl(pose: Pick<Step, 'hips' | 'lean' | 'nod' | 'curl'>, hand: (fore: number, up: number) => Limb, leg: (fore: number, up: number) => Limb, reach: P2): [Pose2, Pose2, Pose2] {
  const near = { fore: hand(reach[0], 7), back: hand(-reach[0], 0) };
  const far = { fore: leg(reach[1], 6), back: leg(-reach[1], 0) };
  return [
    { ...pose, arms: hand(0, 0), legs: leg(0, 0) },
    { ...pose, arms: { r: near.fore, l: near.back }, legs: { r: far.back, l: far.fore } },
    { ...pose, arms: { r: near.back, l: near.fore }, legs: { r: far.fore, l: far.back } },
  ];
}
const bearCrawl = (): Move => {
  const t = table(8, true);
  const [ax, ay] = (t.ankle.to as V3);
  const [ready, a, b] = crawl(
    t.pose,
    (f, up) => ({ ...palm(t.hand + f, 19, up), bend: [-1, 0, 0.4] }),
    (f, up) => ({ to: [ax + 5 + f, ay + up, 11], toes: [f > 0 ? 24 : 14], bend: [1, -1, 0.15] }),
    [12, 14],
  );
  return {
    view: [26, 9], loop: 'round', arrows: [],
    steps: [
      { ...ready, say: 'Start on hands and knees, hands under your shoulders. Tuck your toes under and lift your knees a fist off the floor.' },
      { ...a, say: 'Step one hand and the opposite foot forward together, a short step, back flat and knees still off the floor.' },
      { ...b, say: 'Then the other hand and the other foot. Keep going in small steps, back flat enough to carry a tray.' },
    ],
    cue: 'Opposite hand and foot move together. If you get muddled, stop, start again and go slower.',
    breathe: 'Easy breaths in time with your steps.',
    tips: ['Hips no higher than your shoulders', 'You should feel it in your shoulders, stomach and thighs', 'Too hard? Take four steps, rest your knees, and go again'],
  };
};

const crabWalk = (): Move => {
  const lean = -50;
  const hips: P2 = [0, 29];
  const sx = hips[0] + BACK * sin(lean);
  const [ready, a, b] = crawl(
    { hips, lean, curl: -6, nod: 6 },
    (f, up) => ({ ...palm(sx - 1 + f, 24, up), bend: [-1, 0, 0.5] }),
    (f, up) => ({ to: [44 + f, 8 + up, 12], toes: [f > 0 ? 96 : 90, 6], bend: [0.4, 1, 0.1] }),
    [9, 11],
  );
  return {
    view: [26, 9], loop: 'round', arrows: [],
    steps: [
      { ...ready, say: 'Sit with your hands flat on the floor behind you, knees bent and feet flat. Push your hips up off the floor.' },
      { ...a, say: 'Step one hand and the opposite foot forward together, a short step, hips still off the floor.' },
      { ...b, say: 'Then the other hand and the other foot. Keep going in small, even steps, forwards and then backwards.' },
    ],
    cue: 'Do not let your backside sink. Hips up, chest up, and look where you are going.',
    breathe: 'Easy breaths in time with your steps.',
    tips: ['Push through your hands so your shoulders stay away from your ears', 'You should feel it in the backs of your arms and your backside', 'Too hard? Take four steps, sit down to rest, and go again'],
  };
};

const mountainClimber = (): Move => {
  const l: Line = {};
  const lean = leanFor(l, 61.5);
  const p = { ...straight(l, lean), nod: -6, arms: { ...palm(shoulderAt(l, lean)[0] - 1, 19), bend: [-1, 0, 0.5] as V3 } };
  const [ax, ay] = ankleOf(l);
  const [hx, hy] = p.hips;
  const back: Limb = { to: [ax, ay, 9.5], toes: [14], bend: [0.7, -1, 0.5] };
  const knee: P2 = [hx + 43 * sin(74), hy - 43 * cos(74)];
  const front: Limb = { to: [knee[0] - 39.5, knee[1] - 14, 9.5], toes: [-30], bend: [1, -0.4, 0.1] };
  return {
    view: [20, 8], loop: 'round', arrows: ['knees'],
    steps: [
      { ...p, legs: back, say: 'Start at the top of a push-up: hands under your shoulders, arms straight, one line from head to heels.' },
      { ...p, legs: { r: front, l: back }, say: 'Drive one knee up towards your chest, that foot off the floor. Your hips and hands stay where they are.' },
      { ...p, legs: { r: back, l: front }, say: 'Shoot that leg back as the other knee comes in. Keep swapping, only as fast as you can keep your hips level.' },
    ],
    cue: 'Your hips stay level with your shoulders. If they bounce or climb, slow down.',
    breathe: 'Quick, even breaths: out each time the same knee drives in.',
    tips: ['Shoulders stay over your hands', 'You should feel it in your stomach and the fronts of your thighs', 'Too hard? Step your feet in and out slowly instead'],
  };
};

/** Feet part-way up on the toes with the ball staying put, and the foot's lowest point on the floor. */
const onToes = (x: number, out: number, t: number): Limb => ({ to: [x + 15 - 15 * sin(t) + 5 * cos(t), toeHeight(t), out], toes: [t] });

const inchworm = (): Move => {
  const arm = (x: number, up = 0): Limb => ({ ...palm(x, 18, up), bend: [-1, 0, 0.5] });
  const fold = (x: number): Step => ({
    hips: [x - 15, 90.5], lean: 141, curl: 0, nod: 6,
    arms: arm(x + 33), legs: { to: foot(x, 9.5), bend: [1, 0, 0] },
  });
  const walk = (feet: number, t: number, sx: number, hands: P2, sy = 59): Step => {
    const leg = onToes(feet, 9.5, t);
    const a = leg.to as V3;
    const f = folded([a[0], a[1]], [sx, sy], LEG - 0.6);
    return { hips: f.hips, lean: f.lean, nod: 2, arms: { r: arm(hands[0]), l: arm(hands[1]) }, legs: { ...leg, bend: [1, -0.2, 0] } };
  };
  const l: Line = { x: (onToes(0, 9.5, 14).to as V3)[0] };
  const end = shoulderAt(l, leanFor(l, 61))[0] - 2;
  return {
    view: [20, 8], loop: 'round', arrows: ['hands', 'feet'],
    steps: [
      { ...STAND, legs: { to: foot(0, 9.5) }, say: 'Stand tall with your feet hip width apart and a clear stretch of floor in front of you.' },
      { ...fold(0), say: 'Fold forward from your hips and put your hands flat on the floor. Bend your knees a little if you need to.' },
      { ...walk(0, 42, 88, [94, 80]), say: 'Walk your hands forward in small steps, legs nearly straight.' },
      { ...onFeet(l, straight(l, leanFor(l, 61))), nod: -6, arms: arm(end), say: 'Stop at the top of a push-up, one line from head to heels. Do not let your hips sag.' },
      { ...walk(56, 46, end - 4, [end, end]), say: 'Leave your hands there and walk your feet up to them in tiny steps, hips rising.' },
      { ...fold(end - 33), say: 'Stop when your feet are close behind your hands, legs as straight as is comfortable.' },
      { ...STAND, hips: [end - 33, 92.5], legs: { to: foot(end - 33, 9.5) }, say: 'Stand up tall. Carry on in the same direction, or walk back to the start and go again.' },
    ],
    cue: 'Small steps. Go only as far out as you can without your lower back dipping.',
    breathe: 'Breathe out as you fold down, then steadily as you walk.',
    tips: ['Legs as straight as they will go without forcing', 'You should feel a stretch down the backs of your legs', 'Pull your stomach in hardest when you are stretched out long'],
  };
};

// ─── Burpees and their relatives ────────────────────────────────────────────

/** Hands down in front of the feet, hips low. */
const CROUCH = 42;
const crouch = (arms: Limb, out = 12, lean = 74): Pose2 => {
  const s: P2 = [CROUCH - 2, 60.8];
  return {
    hips: hung(s[0], s[1], lean, -4), lean, curl: -4, nod: -10,
    arms, legs: { ...heelUp(0, out, 28), bend: [1, 0.3, 0.35] },
  };
};
const burpeeLine: Line = { x: CROUCH - 124.5 };
const flat = (out: number, high = 0) => pushUpAt(CROUCH, out, high);
/** The top and bottom of a push-up with the hands at x. */
function pushUpAt(x: number, out: number, hands = 0, low = 15.5): [Pose2, Pose2] {
  const down = leanFor(burpeeLine, low);
  const up = leanUp(burpeeLine, [x, 4 + hands, out], down);
  const arm = palm(x, out, hands);
  return [
    { ...onFeet(burpeeLine, straight(burpeeLine, up)), nod: -6, arms: { ...arm, bend: [-1, 0, 0.7] } },
    { ...onFeet(burpeeLine, straight(burpeeLine, down)), nod: -6, arms: { ...arm, bend: [-1, 0.6, 0.8] } },
  ];
}

const burpee = (): Move => {
  const arms: Limb = { ...palm(CROUCH, 25), bend: [-1, 0, 0.6] };
  const [top, low] = flat(25);
  return {
    view: [24, 8], loop: 'round',
    steps: [
      { ...STAND, say: 'Stand with your feet about hip width apart and clear floor in front of and behind you.' },
      { ...crouch(arms), say: 'Squat down and put both hands flat on the floor just in front of your feet.' },
      { ...top, say: 'Jump both feet back so you land at the top of a push-up, body straight.' },
      { ...low, say: 'Lower your chest to the floor. Leave this out if you want an easier one.' },
      { ...crouch(arms), say: 'Push up and jump your feet back in, close behind your hands.' },
      {
        hips: [0, 106], lean: 0, curl: -6, arms: { upper: [172, 6], lower: [176, 2], open: true }, legs: { to: [0, 22, 11], toes: [36], bend: [1, 0, 0] },
        say: 'Jump straight up with your arms overhead, feet just off the floor.',
      },
      {
        hips: [-18, 72], lean: 32, curl: -6, nod: -10, arms: { upper: [62, 10], lower: [78, 2], open: true }, legs: { to: foot(0, 11), bend: [1, 0.3, 0.15] },
        say: 'Land on the balls of your feet, then your heels, knees bent. Go straight into the next one.',
      },
    ],
    cue: 'Find a pace you can keep. Steady ones beat five fast ones and a long rest.',
    breathe: 'Breathe out as you jump up, in as you go down. Keep it steady.',
    tips: ['Squeeze your stomach as your feet land, so your back does not sag', 'Knees point over your toes when you land, never inwards', 'Step back and forward instead of jumping to make it easier'],
  };
};

const burpeePullUp = (): Move => {
  const arms: Limb = { ...palm(CROUCH, 25), bend: [-1, 0, 0.6] };
  const [, low] = flat(25);
  const bar = 224;
  const bx = 8;
  const hold = (bend: V3): Limb => ({ to: [bx, bar, 25], bend });
  const hang: Pose2 = {
    hips: hung(0, bar - 57, 2, -4), lean: 2, curl: -4, nod: -10, arms: { upper: [172, 7.5], lower: [172, 7.5] }, legs: { to: [-8, bar - 188.5, 11], toes: [30], bend: [1, 0, 0] },
  };
  return {
    view: [32, 7], loop: 'round',
    steps: [
      { ...STAND, say: 'Stand just behind a pull-up bar that you can reach with a small jump.' },
      { ...crouch(arms), say: 'Squat down and put both hands flat on the floor in front of your feet.' },
      { ...low, say: 'Jump your feet back and lower your chest to the floor, body in one straight line.' },
      { ...crouch(arms), say: 'Push up and jump your feet back in, close behind your hands, under the bar.' },
      { ...hang, say: 'Jump up and catch the bar with your palms facing away, hands just wider than your shoulders.' },
      {
        hips: hung(-9, bar - 8, -9, -9), lean: -9, curl: -9, nod: -8, arms: hold([-0.2, -1, 0.5]), legs: { to: [-15, bar - 137, 11], toes: [22], bend: [1, 0, 0] },
        say: 'Use the jump to pull your chin over the bar. Then lower yourself slowly until your arms are straight.',
      },
      hang,
      {
        hips: [-24, 72], lean: 30, curl: -6, nod: -10, arms: { upper: [40, 12], lower: [70, 4], open: true }, legs: { to: foot(-6, 11), bend: [1, 0.3, 0.15] },
        say: 'Let go and land softly on bent knees. Steady yourself, then start the next one.',
      },
    ],
    cue: 'Let the jump do half the pull. Go straight from your legs into your arms without hanging still.',
    breathe: 'Breathe out as you jump and pull, in on the way down.',
    tips: ['Never let go from the top: straighten your arms first', 'You should feel the pull in the sides of your back', 'No pull-up yet? Jump from a box so your legs do more'],
    kit: () => [
      post([bx, 0, -78], [bx, bar + 1.5, -78], 2.4), post([bx, 0, 78], [bx, bar + 1.5, 78], 2.4),
      rod([bx, bar, -78], [bx, bar, 0], 1.7), rod([bx, bar, 0], [bx, bar, 78], 1.7),
    ],
  };
};

/** Hands holding dumbbells that stand on the floor, handles pointing forward. */
const DB = 8;
const onBells = (x: number, out: number, bend: V3 = [-1, 0, 0.5]): Limb => ({ to: [x, DB, out], bend });
const bells = (b: Body, along: (hand: V3, arm: 'armR' | 'armL') => V3): Solid[] =>
  (['armR', 'armL'] as const).flatMap(k => dumbbell(b[k].c, along(b[k].c, k), 7));
const FORE: V3 = [1, 0, 0];

function bellPlank(x: number, out: number, l: Line, low: number): [Pose2, Pose2] {
  const down = leanFor(l, low);
  const up = leanUp(l, [x, DB, out], down);
  return [
    { ...onFeet(l, straight(l, up)), nod: -6, arms: onBells(x, out, [-1, 0, 0.6]) },
    { ...onFeet(l, straight(l, down)), nod: -6, arms: onBells(x, out, [-1, 0.6, 0.7]) },
  ];
}
/** One arm pulling its dumbbell to the ribs, the other still holding the floor. */
const rowing = (p: Pose2, x: number, side: 1 | -1, twist = 0): Pose2 => {
  const sy = p.hips[1] + BACK * cos(p.lean as number);
  const pull: Limb = { to: [x - 15, sy - 14, 21], bend: [-0.5, 1, 0.12] };
  const hold = p.arms as Limb;
  return { ...p, twist: twist * side, arms: side > 0 ? { r: pull, l: hold } : { r: hold, l: pull } };
};

const renegade = (): Move => {
  const l: Line = { apart: 9 };
  const x = 124;
  const [top] = bellPlank(x, 17.5, l, 24);
  return {
    view: [28, 13], line: 'body', loop: 'round', arrows: ['hands'],
    steps: [
      { ...top, say: 'Hold the top of a push-up with a hand on each dumbbell, under your shoulders. Feet wide apart so you do not tip.' },
      { ...rowing(top, x, 1), say: 'Press one dumbbell into the floor and pull the other up to your ribs, elbow close to your side.' },
      { ...top, say: 'Lower it quietly back to the floor and get steady again.' },
      { ...rowing(top, x, -1), say: 'Then pull with the other arm. Your hips and chest face the floor the whole time.' },
    ],
    cue: 'If your hips twist open as you pull, use lighter dumbbells or set your feet wider.',
    breathe: 'Breathe out as you pull, in as you lower.',
    tips: ['Use dumbbells with flat sides so they cannot roll', 'You should feel it between your shoulder blades and in your stomach', 'Too hard? Learn it with no weight: just lift each hand'],
    kit: b => bells(b, () => FORE),
  };
};

/** Stood up with a dumbbell on the front of each shoulder: on the way down from overhead. */
const racked = (legs: Limb, hy: number): Pose2 => ({
  hips: [-1, hy], lean: 0, curl: -5, arms: { to: [15, hy + 53, 19], bend: [0.5, -1, 0.3] }, legs,
});

const manMaker = (): Move => {
  const out = 22;
  const l: Line = { x: CROUCH - 124.5, apart: 7 };
  const [top, low] = bellPlank(CROUCH, out, l, 20);
  const squat = crouch(onBells(CROUCH, out), 12, 72);
  const rack = (h: number): Limb => ({ to: [21, h, 19], bend: [0.7, -1, 0.3] });
  return {
    view: [28, 9], loop: 'round',
    steps: [
      { ...top, say: 'Start at the top of a push-up with a hand on each dumbbell, feet a little wider than your hips.' },
      { ...low, say: 'Do one push-up: chest down between the dumbbells, then back to straight arms.' },
      { ...rowing(top, CROUCH, 1), say: 'Pull one dumbbell up to your ribs and lower it, hips square to the floor.' },
      { ...rowing(top, CROUCH, -1), say: 'Do the same with the other dumbbell, hips still square to the floor.' },
      { ...squat, say: 'Jump your feet in between the dumbbells and lift your chest.' },
      {
        hips: [-14, 50], lean: 24, curl: -6, nod: -4, arms: rack(98), legs: { to: foot(0, 14), bend: [1, 0.2, 0.45] },
        say: 'Pull the dumbbells up close to your body and catch them on your shoulders as you drop into a squat.',
      },
      {
        hips: [0, 92.5], lean: 0, curl: -5, arms: { to: [1, 198, 20], bend: [0.6, 0, 1] }, legs: { to: foot(0, 14) },
        say: 'Stand up hard and press them overhead in one go, until your arms are straight.',
      },
      racked({ to: foot(0, 14), bend: [1, 0.2, 0.3] }, 90.5),
      { ...squat, say: 'Lower them to your shoulders, then to the floor with your knees bent and back flat. Jump your feet back and start again.' },
    ],
    cue: 'It is a long one, so go light. Pick dumbbells you could press ten times when you are tired.',
    breathe: 'Out as you push, pull and press. Take a breath between each part.',
    tips: ['Use dumbbells with flat sides so they cannot roll', 'Too hard? Leave out the push-up', 'Back flat every time you lift them off the floor'],
    kit: b => bells(b, () => FORE),
  };
};

const devilPress = (): Move => {
  const out = 24;
  const l: Line = { x: CROUCH - 124.5, apart: 5 };
  const [, low] = bellPlank(CROUCH, out, l, 19);
  const wide = 30;
  const legs: Limb = { to: foot(0, wide), toes: [90, 14], bend: [1, 0.2, 0.6] };
  const bent = (sx: number, sy: number, lean: number) => ({ hips: hung(sx, sy, lean, -5), lean, curl: -5, nod: -12 });
  return {
    view: [28, 9], loop: 'round',
    steps: [
      { ...bent(CROUCH - 2, 64.5, 66), arms: onBells(CROUCH, out), legs, say: 'Put two dumbbells on the floor in front of you, feet wide. Bend your knees, back flat, and hold one in each hand.' },
      { ...low, say: 'Leave the dumbbells there, jump your feet back and lower your chest to the floor between them.' },
      { ...bent(CROUCH - 2, 64.5, 66), arms: onBells(CROUCH, out), legs, say: 'Push up and jump your feet in, landing wide and flat outside the dumbbells. Back flat, chest up.' },
      { ...bent(20, 100, 62), arms: { to: [-14, 55, 8], bend: [-0.4, 0, 1] }, legs, say: 'Swing both dumbbells back between your legs, hips pushed back, arms long.' },
      {
        hips: [-5, 88], lean: 9, curl: -5, nod: -4, arms: { to: [27, 133, 20], bend: [-0.5, 0.2, 1] }, legs,
        say: 'Snap your hips forward so the dumbbells fly up, close in front of your body.',
      },
      {
        hips: [0, 90.5], lean: 0, curl: -5, arms: { to: [2, 196, 19], bend: [0.6, 0, 1] }, legs,
        say: 'Keep them moving until your arms are straight overhead. Then lower them to your shoulders, then to the floor, and start again.',
      },
      racked(legs, 88.5),
    ],
    cue: 'Your hips throw the weight up. If your arms and back are doing the lifting, go lighter.',
    breathe: 'Breathe in at the floor, out as you drive the dumbbells overhead.',
    tips: ['Back flat when the dumbbells leave the floor', 'You should feel it in your backside, shoulders and lungs', 'Too hard? Step your feet back and in instead of jumping'],
    kit: b => bells(b, () => FORE),
  };
};

const CRAWLS: Record<string, Move> = {
  'bear-plank': bearPlank(),
  'mountain-climber': mountainClimber(),
  'bear-crawl': bearCrawl(),
  'crab-walk': crabWalk(),
  inchworm: inchworm(),
  burpee: burpee(),
  'burpee-pull-up': burpeePullUp(),
  'man-maker': manMaker(),
  'devil-press': devilPress(),
  'renegade-row': renegade(),
};

// ─── Rolling out, and work lying down or on hands and knees ─────────────────

const SHINS: Limb = { to: [-41.9, 6.3, 9.5], toes: [-66], bend: [1, -1, 0] };

/** Kneeling and rolling something forward: thighs tipped `thigh`, trunk tipped `lean`, hands `high` off the floor. */
function rolled(thigh: number, lean: number, high: number, out: number, curl = 3): Pose2 {
  // A touch over the thigh's length, so that the knees stay on the floor on the way as well.
  const hips: P2 = [43.4 * sin(thigh), 7 + 43.4 * cos(thigh)];
  const o = shoulderOff({ lean, curl });
  const s: P2 = [hips[0] + o[0], hips[1] + o[1]];
  const far = Math.sqrt(Math.max(0, 57.3 ** 2 - (s[1] - high) ** 2 - (out - BONE.shoulder) ** 2));
  return { hips, lean, curl, nod: -2, arms: { to: [s[0] + Math.max(0, far), high, out], bend: [0, -0.3, 1] }, legs: SHINS };
}

const abWheel: Move = {
  view: [20, 8], arrows: ['hands', 'hips'],
  steps: [
    { ...rolled(0, 69, 10, 11), say: 'Kneel on something soft and hold the wheel under your shoulders, arms straight. Tuck your backside under.' },
    { ...rolled(42, 74, 10, 11), say: 'Roll forward slowly, letting your hips and hands travel together. Keep your stomach pulled in hard.' },
    { ...rolled(75, 79, 10, 11), say: 'Go as far as you can with your lower back still flat, nose close to the floor. Then pull the wheel back under you.' },
  ],
  cue: 'The moment your lower back starts to dip, you have gone too far. Come back and go a little less next time.',
  breathe: 'Breathe in as you roll out, out as you pull back.',
  tips: ['Move your hips with the wheel: do not leave them behind', 'You should feel it in your stomach, never your lower back', 'Start with short rolls towards a wall that stops you'],
  kit: b => [
    disc(b.grip, [0, 0, 1], 10, 4),
    rod([b.grip[0], b.grip[1], -17], [b.grip[0], b.grip[1], 0], 1.7), rod([b.grip[0], b.grip[1], 0], [b.grip[0], b.grip[1], 17], 1.7),
  ],
};

const rollPlate = 17;
const bbRollout: Move = {
  view: [36, 10], arrows: ['hands', 'hips'],
  steps: [
    { ...rolled(0, 63, rollPlate, 24), say: 'Load a bar with round plates so it rolls. Kneel on a mat behind it, hands just wider than your shoulders, arms straight.' },
    { ...rolled(40, 71, rollPlate, 24), say: 'Roll the bar away slowly, hips and hands moving together, arms straight.' },
    { ...rolled(71, 77, rollPlate, 24), say: 'Stop when your body is stretched out and your back is still flat. Then pull the bar back until it is under your shoulders.' },
  ],
  cue: 'Keep your backside tucked under. If your lower back dips, you have rolled too far.',
  breathe: 'Breathe in as you roll out, out as you pull back.',
  tips: ['You should feel it in your stomach and the sides of your back', 'Too hard? Roll only halfway out to begin with'],
  kit: b => barbell(b.grip, { plate: rollPlate, half: 66 }),
};

const stirThePot = (): Move => {
  const r = 30;
  const l: Line = { apart: 8 };
  const lean = leanFor(l, 88.5);
  const [sx] = shoulderAt(l, lean);
  const body = straight(l, lean);
  /** The forearms, moved round from the middle by (x, z). The ball rolls most of the way with them. */
  const at4 = (x: number, z: number): Pose2 => {
    const arm = (s: 1 | -1): Limb => ({ to: [sx + 27 + x, 2 * r + 2.5, 11 + z * s], bend: [-0.5, -1, 0.35] });
    return { ...body, nod: -4, arms: { r: arm(1), l: arm(-1) } };
  };
  const spots: P2[] = [[-3, 0], [6, 13], [15, 0], [6, -13]];
  return {
    view: [32, 18], line: 'body', loop: 'round', arrows: ['hands'],
    steps: [
      { ...at4(...spots[0]), say: 'Kneel and put your forearms on a big gym ball. Step your feet back, wide apart, until you are one line from head to heels.' },
      { ...at4(...spots[1]), say: 'Now draw a slow circle on the ball with your elbows, out to one side first.' },
      { ...at4(...spots[2]), say: 'Carry on round to the front, as far as you can reach without your hips dropping.' },
      { ...at4(...spots[3]), say: 'Come round the other side and back to the start. Do half your circles each way.' },
    ],
    cue: 'Only your arms move, as if stirring a big pot. Your hips and back stay dead still.',
    breathe: 'Keep breathing slowly all the way round. Do not hold it.',
    tips: ['Small circles first: the size of a plate', 'You should feel it deep in your stomach', 'Too hard? Just hold still on the ball first'],
    kit: b => [ball([sx + 8 + (b.grip[0] - sx - 27) * 0.65, r, b.grip[2] * 0.65], r, -6)],
  };
};

const FOURS = table(0, false);
const fourHand: Limb = { ...palm(FOURS.hand, 17.5), bend: [-1, 0, 0.3] };
const LONG_ARM: Limb = { upper: [100, 0], lower: [101, 0], open: true };
const LONG_LEG: Limb = { upper: [-90, 0], lower: [-91, 0], toes: [-20] };

const birdDog: Move = {
  view: [20, 8], line: 'back', loop: 'round', arrows: ['hands', 'feet'],
  steps: [
    { ...FOURS.pose, arms: fourHand, legs: FOURS.ankle, say: 'On hands and knees, hands under your shoulders, knees under your hips. Back flat, eyes on the floor.' },
    { ...FOURS.pose, arms: { r: LONG_ARM, l: fourHand }, legs: { r: FOURS.ankle, l: LONG_LEG }, say: 'Reach one arm forward and the opposite leg straight back until both are level. Hold for two slow breaths.' },
    { ...FOURS.pose, arms: fourHand, legs: FOURS.ankle, say: 'Bring them back under you without shifting your weight.' },
    { ...FOURS.pose, arms: { r: fourHand, l: LONG_ARM }, legs: { r: LONG_LEG, l: FOURS.ankle }, say: 'Then the other arm and the other leg. Keep swapping sides.' },
  ],
  cue: 'Reach long, not high. If your lower back arches, drop the leg a little.',
  breathe: 'Breathe out as you reach, in as you come back.',
  tips: ['Hips stay level, as if carrying a drink on your back', 'You should feel it in your stomach and the backside of the lifted leg', 'Too hard? Move only the leg and keep both hands down'],
};

const deadBug = (): Move => {
  const up: Limb = { upper: [180, 0], lower: [180, 0], open: true };
  const over: Limb = { upper: [-101, 4], lower: [-99, 0], open: true };
  const knee: Limb = { upper: [180, 0], lower: [90, 0], toes: [165] };
  const long: Limb = { upper: [97, 0], lower: [97, 0], toes: [150] };
  const lie = { hips: [0, 10] as P2, lean: -90, nod: 4 };
  return {
    view: [20, 10], loop: 'round', arrows: ['hands', 'feet'],
    steps: [
      { ...lie, arms: up, legs: knee, say: 'Lie on your back, arms straight up, knees over your hips and bent square. Press your lower back into the floor.' },
      { ...lie, arms: { r: over, l: up }, legs: { r: knee, l: long }, say: 'Slowly lower one arm behind your head while the opposite leg stretches out, both just off the floor.' },
      { ...lie, arms: up, legs: knee, say: 'Bring them both back up to where they started, lower back still pressed down.' },
      { ...lie, arms: { r: up, l: over }, legs: { r: long, l: knee }, say: 'Then lower the other arm and the other leg. Keep swapping, one pair at a time.' },
    ],
    cue: 'Your lower back never leaves the floor. If it lifts, do not lower your leg so far.',
    breathe: 'Breathe out as the arm and leg go down, in as they come back.',
    tips: ['Slow: about three seconds each way', 'You should feel it in your stomach, not your back', 'Too hard? Lower only the leg, or only the arm'],
  };
};

const superman: Move = {
  view: [18, 9], arrows: ['hands', 'feet'],
  steps: [
    {
      hips: [0, 10.4], lean: 90, nod: -2, arms: { upper: [86.5, 0], lower: [86, 0], open: true, fingers: [88] }, legs: { upper: [-87, 1], lower: [-87, 1], toes: [-66] },
      say: 'Lie face down with your arms stretched out in front, legs straight, tops of your feet on the floor.',
    },
    {
      hips: [0, 10.4], lean: 86, curl: -14, nod: 10, arms: { upper: [106, 0], lower: [106, 0], open: true }, legs: { upper: [-98, 1], lower: [-99, 1], toes: [-86] },
      say: 'Squeeze your backside and lift your arms, chest and legs together, a hand off the floor. Hold two seconds, then lower slowly.',
    },
  ],
  cue: 'Think long, not high. Reach your fingers and toes away from each other.',
  breathe: 'Breathe out as you lift, keep breathing while you hold.',
  tips: ['Look at the floor so your neck stays long', 'You should feel it in your lower back and backside', 'Too hard? Lift just your arms and chest, legs down'],
};

const fireHydrant: Move = {
  view: [64, 12], arrows: ['knees'],
  steps: [
    { ...FOURS.pose, arms: fourHand, legs: FOURS.ankle, say: 'On hands and knees, hands under your shoulders, knees under your hips. Back flat.' },
    {
      ...FOURS.pose, arms: fourHand, legs: { r: { upper: [0, 72], lower: [-90, 2], toes: [-68, 0] }, l: FOURS.ankle },
      say: 'Keep the knee bent and lift that leg out to the side towards hip height. Lower it slowly. Do all of one side, then the other.',
    },
  ],
  cue: 'Do not tip your body over to the other side to get the knee higher.',
  breathe: 'Breathe out as the knee lifts, in as it comes down.',
  tips: ['Your knee stays bent square the whole time', 'Both hands push evenly into the floor', 'You should feel it on the outside of your hip'],
};

const donkeyKick: Move = {
  view: [18, 8], line: 'back', arrows: ['knees'],
  steps: [
    { ...FOURS.pose, arms: fourHand, legs: FOURS.ankle, say: 'On hands and knees, hands under your shoulders, knees under your hips. Back flat, stomach pulled in.' },
    {
      ...FOURS.pose, arms: fourHand, legs: { r: { upper: [-86, 0], lower: [-178, 0], toes: [-92] }, l: FOURS.ankle },
      say: 'Keep the knee bent and push that heel up to the ceiling until your thigh is level. Squeeze, then lower the knee slowly beside the other one.',
    },
  ],
  cue: 'Stop when your thigh is level with your back. Any higher and your lower back is doing it.',
  breathe: 'Breathe out as you push up, in as you lower.',
  tips: ['Your knee stays bent square, sole facing the ceiling', 'You should feel it in your backside, not your lower back', 'Do all of one side, then the other'],
};

/** A band round both thighs, `t` of the way from hip to knee. */
function thighBand(b: Body, t = 0.78): Solid[] {
  const r = mix3(b.legR.a, b.legR.b, t);
  const l = mix3(b.legL.a, b.legL.b, t);
  const d = unit(sub(r, l));
  const n = square(cross(unit(sub(b.legR.b, b.legR.a)), d), d, [0, 0, 1]);
  const near = [at(r, [n, 7]), at(l, [n, 7])];
  const far = [at(r, [n, -7]), at(l, [n, -7])];
  const top = at(r, [d, 8]);
  const low = at(l, [d, -7.5]);
  const front = n[2] >= 0;
  return [
    band([top, ...near, low], front ? 40 : -40),
    band([top, ...far, low], front ? -40 : 40),
  ];
}

const clamshell = (): Move => {
  const trunk = propped({ up: 7.6 });
  const low: Limb = { to: [-58, 6, 2], toes: [-90, -45], bend: [-0.05, 0, -1] };
  const arms = {
    r: { to: [30, 4, 30], bend: [-0.4, 0.5, 0.6], open: true, fingers: [90, 0] } as Limb,
    l: { to: [68, 11, -7], bend: [0.3, 0, -1] } as Limb,
  };
  const top = (bend: V3): Limb => ({ to: [-58, 14.5, 2], toes: [-90, 45], bend });
  return {
    view: [38, 22], arrows: ['knees'],
    steps: [
      {
        hips: [0, 17, 0], ...trunk, arms, legs: { r: top([-0.05, -0.1, 1]), l: low },
        say: 'Put a small band just above your knees. Lie on your side, knees bent in front of you, feet together, head on your arm.',
      },
      {
        hips: [0, 17, 0], ...trunk, arms, legs: { r: top([-0.05, 1, 0.75]), l: low },
        say: 'Keep your feet touching and lift the top knee as far as it goes, like a clam opening. Lower it slowly. Do one side, then the other.',
      },
    ],
    cue: 'Your hips stay stacked. If you roll backwards, the knee has gone too far.',
    breathe: 'Breathe out as the knee opens, in as it closes.',
    tips: ['Keep the heels pressed together', 'Two seconds up, two seconds down', 'You should feel it on the outside and back of your top hip'],
    kit: b => thighBand(b),
  };
};

const MAT: Record<string, Move> = {
  'ab-wheel': abWheel,
  'bb-rollout': bbRollout,
  'stir-the-pot': stirThePot(),
  'bird-dog': birdDog,
  'dead-bug': deadBug(),
  superman,
  'fire-hydrant': fireHydrant,
  'donkey-kick': donkeyKick,
  'band-clamshell': clamshell(),
};

export const FLOOR: Record<string, Move> = {
  ...PUSH_UPS,
  ...DIPS,
  ...INVERTED,
  ...PLANKS,
  ...CRAWLS,
  ...MAT,
};
