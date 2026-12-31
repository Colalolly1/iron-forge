import { Angles, Body, Limb, Pair, solve } from '../body';
import {
  ball, band, barbell, BarOptions, bench, disc, dumbbell, handleBar, kettlebell, mul, pad, post, pulley, rod, ropeTo, smithRails, Solid, step, tower,
  trapBar, wire,
} from '../kit';
import { foot, heelUp, Move, Step } from '../move';
import { at, mix3 as mix, spin, sub, unit, V3 } from '../vec';

const D = Math.PI / 180;
const sin = (d: number) => Math.sin(d * D);
const cos = (d: number) => Math.cos(d * D);
type XY = [number, number];

// ─── Bending over with straight arms ────────────────────────────────────────
//
// Each leg bone is given by how far it leans (+ forward), and the rest is worked
// out from that: the hips over planted feet, straight arms, a bar that touches
// the leg. So the bar can't drift off the shins, nor an arm stretch.

interface Legs {
  shin: number;
  thigh: number;
  /** Height of what the feet stand on. */
  high?: number;
}

/** Middle of the hips, with the ankles at x = 0. */
const hipsOver = ({ shin, thigh, high = 0 }: Legs): XY =>
  [42 * sin(shin) + 43 * sin(thigh), 8 + high + 42 * cos(shin) + 43 * cos(thigh)];

/** Where a bar (or anything of radius r) is when it touches the front of the leg at height y. */
function touching({ shin, thigh, high = 0 }: Legs, y: number, r: number): number {
  const knee: XY = [42 * sin(shin), 8 + high + 42 * cos(shin)];
  const up = y - knee[1];
  const cap = 5.9 + r;
  const round = Math.abs(up) < cap ? knee[0] + Math.sqrt(cap * cap - up * up) : -99;
  const [tilt, thick] = up < 0 ? [shin, 5.7 + (up / 42) * 2.4] : [thigh, Math.min(9.4, 5.9 + (up / 29) * 3.3)];
  return Math.max(round, knee[0] + up * Math.tan(tilt * D) + (thick + r) / cos(tilt));
}

/** Chest held up: the upper back a touch more upright than the hips. */
const PROUD = -6;
const ARM = 57.95;

/** Where the shoulders are, seen from the side. */
function shoulderAt([x, y]: XY, lean: number, curl = PROUD): XY {
  const parts: [number, number][] = [[13, lean], [14, lean + curl / 2], [21.5, lean + curl]];
  return parts.reduce<XY>((p, [n, a]) => [p[0] + n * sin(a), p[1] + n * cos(a)], [x, y]);
}

/** One straight arm from the shoulder to a point. */
function straightTo(hips: XY, lean: number, x: number, y: number, out: number): Limb {
  const s = shoulderAt(hips, lean);
  const a: Angles = [Math.atan2(x - s[0], s[1] - y) / D, Math.asin((out - 17.5) / ARM) / D];
  return { upper: a, lower: a };
}

/** The trunk of a strong back at a lean: chest up, neck carrying on the same line. */
const strong = (lean: number) => ({ lean, curl: PROUD, nod: 6 - lean / 12 });

interface Bent extends Legs {
  /** Height of the hands: the body leans until straight arms reach it. */
  y?: number;
  /** Or the lean, and the hands are wherever that leaves them. */
  lean?: number;
  /** Hands and ankles from the middle. */
  hands?: number;
  stance?: number;
  /** How far forward the hands are, when that isn't against the leg. */
  x?: number;
  /** Half the thickness of what touches the leg. */
  r?: number;
  /** In place of two flat feet. */
  legs?: Pair;
}

function bent(o: Bent, say?: string): Step {
  const { hands = 24, stance = 10.5, r = 1.4 } = o;
  const hips = hipsOver(o);
  const far = Math.sqrt(ARM * ARM - (hands - 17.5) ** 2);
  const x = (y: number) => o.x ?? touching(o, y, r);
  const gap = (lean: number, y: number) => {
    const s = shoulderAt(hips, lean);
    return Math.hypot(s[0] - x(y), s[1] - y) - far;
  };
  let { y, lean = 3 } = o;
  if (y !== undefined) while (lean < 115 && gap(lean, y) > 0) lean += 0.1;
  else for (y = 10; y < 100 && gap(lean, y) > 0;) y += 0.1;
  return {
    say, hips, ...strong(lean),
    arms: straightTo(hips, lean, x(y), y, hands),
    legs: o.legs ?? { to: foot(0, stance, o.high) },
  };
}

/** Standing tall, knees just off locked. */
const TALL: Legs = { shin: 1, thigh: -2 };
/** The knee bend kept from top to bottom of a Romanian deadlift, half-way, and its lowest point. */
const SOFT: Legs = { shin: 5, thigh: -9 };
const HALF: Legs = { shin: 2, thigh: -21 };
const BACK: Legs = { shin: -2, thigh: -31 };
/**
 * Between the knees and the hips, on the way up from the floor or back to it.
 * The knees are nearly straight before the chest comes up: going straight from
 * the one to the other, they would slide back under the bar and push it off the thighs.
 */
const PAST = { shin: 0, thigh: -20, lean: 38 };

// Near side-on, so the back is one line, but far enough round that the near
// plate stays off the shins.
const PULL: [number, number] = [-27, 8];
/** Further round, for hands so far apart that the plate would cover them. */
const ROUND: [number, number] = [-38, 8];
const HINGE: [number, number] = [-20, 8];
/** For a bar on the back: far enough round that its plate stays off the face. */
const OVER: [number, number] = [-37, 9];

const bar = (size: number, more: BarOptions = {}) => (b: Body): Solid[] => barbell(b.grip, { plate: size, half: 82, ...more });
/** A dumbbell in each hand, handles running across the body. */
const twoDumbbells = (b: Body): Solid[] => [b.armR.c, b.armL.c].flatMap(c => dumbbell(c, [0, 0, 1], 7.5));

// ─── Taking a bar from a rack ───────────────────────────────────────────────

/** How far in front of the working spot the rack is: two small steps. */
const AWAY = 32;
/** The same pose a walk further forward. */
const walked = (s: Step, stance = 10.5, by = AWAY): Step => ({ ...s, hips: [s.hips[0] + by, s.hips[1]], legs: { to: foot(by, stance) } });
/** The posts and hooks a bar at [x, y] rests on, there only while the figure is at them: the first step and the way out of it. */
const hooks = ([x, y]: XY, phase: number, tall = 150): Solid[] => (phase < 1 ? both(s => [
  post([x + 8, 0, 50 * s], [x + 8, tall, 50 * s], 2.6, -80), post([x - 14, 2.4, 50 * s], [x + 26, 2.4, 50 * s], 2.2, -80),
  rod([x + 8, y - 3, 50 * s], [x - 3, y - 3, 50 * s], 1.6, -70), rod([x - 3, y - 3, 50 * s], [x - 3, y + 2, 50 * s], 1.6, -70),
]) : []);
/** The same rack there all the time, with a safety bar each side at `safe`, back as far as `to`, for a bar that can't be dropped. */
const cage = (hook: XY, safe: number, to: number, tall = 165): Solid[] => [
  ...hooks(hook, 0, tall), ...both(s => [post([hook[0] + 8, safe, 50 * s], [to, safe, 50 * s], 1.8)]),
];

// ─── A bar on the upper back ────────────────────────────────────────────────

const onBack = (b: Body): V3 => at(b.neck, [b.top[0], -3], [b.top[1], -9]);

/** Hands on a bar across the upper back, elbows down, whatever the lean. */
function backArms(lean: number, out = 36): Limb {
  const s: V3 = [0, -2.5, 17.5];
  const d = sub([-9, -3, out], s);
  const n = Math.hypot(...d);
  const dir = unit(d);
  const along = (28 * 28 - 30 * 30 + n * n) / (2 * n);
  const want: V3 = [-0.35, -1, 0.25];
  const dot = want[0] * dir[0] + want[1] * dir[1] + want[2] * dir[2];
  const elbow = at([0, 0, 0], [dir, along], [unit(at(want, [dir, -dot])), Math.sqrt(28 * 28 - along * along)]);
  const angles = (v: V3): Angles => {
    const u = spin(unit(v), [0, 0, 1], -lean - PROUD);
    return [Math.atan2(u[0], -u[1]) / D, Math.asin(u[2]) / D];
  };
  return { upper: angles(elbow), lower: angles(sub(d, elbow)) };
}

// ─── Sumo: wide feet, hands between the knees ───────────────────────────────

const WIDE: Limb = { to: foot(0, 40), toes: [90, 38], bend: [0.75, 0.35, 1] };

function sumo(hips: XY, x: number, y: number, hands: number, say?: string): Step {
  const far = Math.sqrt(ARM * ARM - (hands - 17.5) ** 2);
  let lean = 2;
  for (; lean < 90; lean += 0.1) {
    const s = shoulderAt(hips, lean);
    if (Math.hypot(s[0] - x, s[1] - y) <= far) break;
  }
  return { say, hips, ...strong(lean), arms: straightTo(hips, lean, x, y, hands), legs: WIDE };
}

// ─── Benches and machines ───────────────────────────────────────────────────

const Z: V3 = [0, 0, 1];
/** A direction in the side view, given like a limb's: 0 down, 90 forward. */
const way = (raise: number): V3 => [sin(raise), -cos(raise), 0];
/** A padded roller lying across the body. */
const roller = (c: V3, half = 20, r = 4.5, bias = 0): Solid => disc(c, Z, r, half * 2, bias);
/** The same on both sides of the machine. */
const both = (f: (z: number) => Solid[]): Solid[] => [...f(1), ...f(-1)];

/** Arms folded over the chest, hands on opposite shoulders, for a trunk at this lean. */
const folded = (lean: number): Pair => ({
  r: { upper: [24 - lean, 0], lower: [178 - lean, -56] },
  l: { upper: [32 - lean, 2], lower: [170 - lean, -50] },
});

/** A roller just above the heels, on the back of the shin, and its lever from the knee. */
function shinRoller(b: Body, legs: ('legR' | 'legL')[] = ['legR', 'legL']): Solid[] {
  const { b: knee, c: ankle } = b[legs[0]];
  const down = unit(sub(ankle, knee));
  const behind: V3 = [down[1], -down[0], 0];
  const out = Math.abs(ankle[2]);
  const mid = (legs.length > 1 ? 0 : ankle[2]);
  const c = at([ankle[0], ankle[1], mid], [down, -4], [behind, 8.2]);
  const half = legs.length > 1 ? out + 7 : 9;
  const side = mid + half + 3;
  const pivot: V3 = [knee[0], knee[1], side];
  return [
    roller(c, half, 4.6, 6),
    post(pivot, [c[0], c[1], side], 2, 14),
    disc(pivot, Z, 4.6, 3, 16),
  ];
}
export const HINGES: Record<string, Move> = {
  deadlift: ((): Move => {
    const set = { shin: 12, thigh: -72, y: 22 };
    const pull = { shin: 0, thigh: -40, y: 52 };
    const rest: V3 = [touching(set, 22, 1.4), 22, 0];
    return {
      view: PULL, line: 'back', arrows: ['hips', 'hands'], loop: 'round', rep: 3,
      steps: [
        { ...bent({ shin: 0, thigh: -1 }), arms: { upper: [4, 3], lower: [8, 2] }, say: 'Stand with your feet hip-width apart, the bar over the middle of them. Full-size plates hold it halfway up your shins. Smaller plates? Rest them on blocks.' },
        bent({ ...PAST, thigh: -26, x: 10 }),
        bent(set, 'Push your hips back and bend down. Grip just outside your legs, palms facing you. Bring your shins to the bar. Chest up, back flat, arms straight.'),
        bent(pull, 'Push the floor away. Your hips and shoulders rise at the same speed and the bar slides up your shins.'),
        bent(PAST),
        bent(TALL, 'Once it passes your knees, push your hips forward and stand tall, without leaning back.'),
        bent(PAST, 'To lower it, push your hips back first and let the bar slide down your thighs to your knees.'),
        bent(pull),
        bent(set, 'Then bend your knees and set the bar on the floor. Get your back flat again before the next one.'),
      ],
      kit: (b, phase) => barbell(phase < 2 ? rest : b.grip, { plate: 22, half: 82 }),
      cue: 'Set your back flat before the bar moves, and keep it exactly like that until it is back on the floor.',
      tips: ['Keep the bar touching your legs, up and down', 'Lower back curving or chest dropping? Stop and take weight off', 'Your legs and backside do the lifting. Your back holds firm and still'],
      breathe: 'Big breath in before you lift, and hold it. Let it out once you are standing.',
    };
  })(),
  'trap-bar-deadlift': {
    view: ROUND, line: 'back', arrows: ['hips', 'hands'],
    steps: [
      bent({ shin: 20, thigh: -82, x: 5, y: 22, hands: 32 }, 'Stand in the middle of the frame, feet hip-width apart. Sit down to the handles at your sides, chest up, arms straight, back flat.'),
      bent({ shin: 7, thigh: -44, x: 6, y: 50, hands: 32 }, 'Push the floor away with your whole foot. Your hips and chest come up at the same speed.'),
      bent({ ...PAST, shin: 6, thigh: -24, x: 5, hands: 32 }),
      bent({ ...TALL, x: 3, hands: 32 }, 'Stand tall with the handles by your thighs. Then push your hips back, bend your knees and set it down flat.'),
    ],
    kit: b => trapBar(b.grip, 22),
    cue: 'If your hips shoot up before your chest does, it is too heavy. Both should rise together.',
    tips: ['Hold the handles in the middle so the frame stays level', 'Lower back curving? Stop and take weight off', 'You should feel your legs and backside push first'],
    breathe: 'Breathe in at the bottom and hold it. Breathe out as you finish standing up.',
  },
  'deficit-deadlift': {
    view: PULL, line: 'back', arrows: ['hips', 'hands'],
    steps: [
      bent({ shin: 17, thigh: -78, high: 8, y: 22 }, 'Stand on a low, solid platform, bar on the floor over your feet. Sink your hips lower than usual to reach it, back flat.'),
      bent({ shin: 0, thigh: -42, high: 8, y: 60 }, 'Push down through the platform and drag the bar up your shins. Hips and shoulders rise together.'),
      bent({ ...PAST, high: 8 }),
      bent({ ...TALL, high: 8 }, 'Stand tall on the platform. Then hips back, bar down your legs, all the way to the floor.'),
    ],
    kit: b => [step(6, 8, 46, 62), ...bar(22)(b)],
    cue: 'If your back rounds to reach the bar, use a lower platform.',
    tips: ['Bend your knees more, not your back, to get down to the bar', 'Learn the ordinary deadlift from the floor first', 'You should feel your legs work hard off the floor'],
    breathe: 'Big breath in before the bar leaves the floor. Hold it, and let it out at the top.',
  },
  'rack-pull': {
    view: PULL, line: 'back', arrows: ['hips', 'hands'],
    steps: [
      bent({ shin: 3, thigh: -50, y: 46 }, 'Set the pins, the steel bars across the rack, so the bar rests just below your knees. Stand close, grip outside your legs. Knees bent, hips back, back flat.'),
      bent(PAST, 'Push your feet into the floor and start to bring your hips forward. The bar slides up your thighs.'),
      bent(TALL, 'Push your hips right through and stand tall. Then hips back and lower it quietly onto the pins.'),
    ],
    kit: b => [
      ...[1, -1].flatMap(s => [
        post([36, 0, 41 * s], [36, 165, 41 * s], 2.4, -2), post([16, 2.4, 41 * s], [48, 2.4, 41 * s], 2.2, -2),
        post([36, 42, 41 * s], [-12, 42, 41 * s], 2.2, -3),
      ]),
      ...bar(22)(b),
    ],
    cue: 'Finish by squeezing your backside, not by leaning back.',
    tips: ['Arms straight and tight before you lift, so nothing jerks', 'Let it come to rest on the pins every time', 'You should feel it in your whole back and your backside'],
    breathe: 'Breathe in before the bar leaves the pins, out once you are standing.',
  },
  'snatch-grip-deadlift': {
    view: ROUND, line: 'back', arrows: ['hips', 'hands'],
    steps: [
      bent({ shin: 16, thigh: -78, y: 22, hands: 42 }, 'Hold the bar very wide, hands near the plates, palms facing you. Hips lower than for a normal deadlift, shins to the bar, back flat.'),
      bent({ shin: 1, thigh: -48, y: 52, hands: 42 }, 'Push the floor away and drag the bar up your shins. Your chest and hips rise together.'),
      bent({ ...PAST, hands: 42 }),
      bent({ ...TALL, hands: 42 }, 'Stand tall: with hands this wide the bar ends up at the crease of your hips. Then hips back and lower it to the floor.'),
    ],
    kit: bar(22),
    cue: 'The wide grip makes your upper back work harder. Keep your shoulders pulled down and back.',
    tips: ['Learn the ordinary deadlift first, and go lighter here', 'The bar brushes your legs all the way', 'You should feel it across your upper back as well as your legs'],
    breathe: 'Big breath in at the floor, hold it on the way up, breathe out at the top.',
  },
  'paused-deadlift': {
    view: PULL, line: 'back', arrows: ['hips', 'hands'],
    steps: [
      bent({ shin: 12, thigh: -72, y: 22 }, 'Set up as for a normal deadlift: bar over the middle of your feet, shins touching it, hips above your knees, back flat.'),
      bent({ shin: 3, thigh: -56, y: 39 }, 'Pull the bar to just below your knees and stop dead. Hold it still for two seconds, shoulders over the bar.'),
      bent(PAST, 'Without dropping or jerking, carry on up. Push your hips forward and keep the bar against your thighs.'),
      bent(TALL, 'Stand tall, without leaning back. Then lower it to the floor in one go.'),
    ],
    kit: bar(22),
    cue: 'Nothing moves in the pause. If your hips rise or your back rounds while you wait, it is too heavy.',
    tips: ['Go lighter than your normal deadlift, and count the pause', 'Keep the bar pressed against your shins while you hold', 'You should feel your back holding you flat'],
    breathe: 'Breathe in at the floor and hold it through the pause. Breathe out at the top.',
  },
  'block-pull': {
    view: PULL, line: 'back', arrows: ['hips', 'hands'],
    steps: [
      bent({ shin: 6, thigh: -62, y: 36 }, 'Rest the plates on two equal, solid blocks so the bar starts a hand\'s width below your knees. Grip just outside your legs, back flat, arms straight.'),
      bent({ ...PAST, lean: 33 }, 'Push the floor away. Your legs straighten and your hips start to come forward, the bar brushing your thighs.'),
      bent(TALL, 'Stand tall. Then hips back, let the bar slide down your legs and set it down on the blocks.'),
    ],
    kit: b => [...[1, -1].map(s => step(8, 14, 44, 24, 70 * s, -6)), ...bar(22)(b)],
    cue: 'Start from a dead stop each time. Don\'t bounce the plates off the blocks.',
    tips: ['Chest up and arms straight before the bar moves', 'Push your hips forward to finish, without leaning back', 'You should feel it in your back and your backside'],
    breathe: 'Breathe in before the bar leaves the blocks, out once you are standing.',
  },
  'sumo-deadlift': {
    view: [66, 11], arrows: ['hands'],
    steps: [
      sumo([-28, 54], 6, 22, 16, 'Feet very wide under the bar, toes turned out. Hands inside your knees, shins upright against the bar, chest up, back flat.'),
      sumo([-20, 71], 7, 49, 16, 'Push your knees out over your toes and push the floor apart. The bar slides straight up your legs.'),
      sumo([-1, 87], 10.5, 77.6, 16, 'Push your hips forward to the bar and stand tall. Then hips back, knees out, and lower it to the floor.'),
    ],
    kit: bar(22),
    cue: 'Keep your knees pushed out over your toes the whole way. They should never fall inwards.',
    tips: ['Lower back curving? Stop and take weight off', 'Arms hang straight down between your knees', 'You should feel it in your backside and inner thighs'],
    breathe: 'Big breath in before you lift, and hold it. Let it out once you are standing.',
  },
  'kb-sumo-deadlift': {
    view: [60, 11], arrows: ['hands'],
    steps: [
      sumo([-26, 53], 4, 24, 4.5, 'Feet wide, toes turned out, kettlebell on the floor between your ankles. Grip it with both hands inside your knees, back flat.'),
      sumo([-18, 74], 8, 54, 4.5, 'Push the floor away with your knees out over your toes. Your arms just hang and the kettlebell comes straight up.'),
      sumo([-1, 87], 13, 78, 4.5, 'Push your hips forward and stand tall. Then hips back and down until it touches the floor.'),
    ],
    kit: b => kettlebell(b.grip, [0, -1, 0], 9.5),
    cue: 'Your arms are just ropes. The lift comes from your legs and your backside.',
    tips: ['Knees point the same way as your toes', 'Chest stays up, back stays flat', 'You should feel it in your backside and inner thighs'],
    breathe: 'Breathe in as you go down to the floor, out as you stand up.',
  },
  'kb-deadlift': {
    view: [34, 9], line: 'back', arrows: ['hips'],
    steps: [
      bent({ shin: 8, thigh: -76, x: 5, y: 24, hands: 4.5, stance: 14 }, 'Stand with the kettlebell on the floor between your feet. Push your hips back and take the handle in both hands, back flat.'),
      bent({ ...PAST, thigh: -24, x: 12, hands: 4.5, stance: 14 }, 'Push your feet into the floor. Your legs straighten and your hips start to come forward, back still flat.'),
      bent({ ...TALL, x: 14, hands: 4.5, stance: 14 }, 'Push your hips forward to stand tall. Then hips back again until it touches the floor between your feet.'),
    ],
    kit: b => kettlebell(b.grip, [0, -1, 0], 9.5),
    cue: 'Push your hips back towards the wall behind you, rather than squatting straight down.',
    tips: ['Keep your chest up and your shoulders down', 'The kettlebell goes straight up and straight down', 'You should feel it in the backs of your thighs and your backside'],
    breathe: 'Breathe in as you lower the kettlebell, out as you stand up.',
  },

  // Romanian deadlifts: start standing, hips straight back, shins upright, back flat.
  rdl: ((): Move => {
    const half = { ...HALF, lean: 42 };
    const from: XY = [touching(SOFT, 79, 1.4) + AWAY, 79];
    return {
      view: HINGE, line: 'back', arrows: ['hips', 'hands'], loop: 'round', rep: 2,
      steps: [
        walked(bent({ ...SOFT, y: 79 }, 'Set the hooks of a rack, the tall frame that holds the bar, level with the middle of your thighs. Stand close and grip just outside your legs, palms facing you.')),
        bent(SOFT, 'Stand up with it and take two small steps back. Feet hip-width apart, chest up. Bend your knees a little and keep that small bend.'),
        bent(half, 'Push your hips straight back, as if shutting a car door with your backside. Arms stay straight and the bar slides down your thighs.'),
        bent({ ...BACK, lean: 78 }, 'Stop just below your knees, eyes on the floor ahead. Stop sooner if the backs of your thighs pull tight or your lower back starts to curve.'),
        bent(half, 'Press your whole foot into the floor and push your hips forward to come up. Your back stays flat and the bar slides back up your legs.'),
        bent(SOFT, 'Stand tall, without leaning back. When the set is done, walk in until the bar meets the posts and lower it onto the hooks.'),
      ],
      kit: (b, phase) => [...hooks(from, phase, 128), ...bar(14, { half: 80 })(b)],
      cue: 'Your hips go back, not down. Your back stays as flat as a table and your shins stay upright.',
      tips: ['Film yourself from the side: your back should match the dashed line', 'Start with an empty bar. Stuck low? Bend your knees and put it down', 'You should feel a stretch in the backs of your thighs, not your back'],
      breathe: 'Big breath in at the top. Hold it on the way down, and let it out as you stand up.',
    };
  })(),
  'db-rdl': {
    view: HINGE, line: 'back', arrows: ['hips', 'hands'], rep: 3,
    steps: [
      bent({ shin: 20, thigh: -90, x: 20, y: 8, hands: 18 }, 'Take the dumbbells from a rack if you can. From the floor, stand close behind them, hips back, knees bent, chest up, back flat.'),
      bent({ shin: 0, thigh: -44, y: 46, hands: 18, r: 6 }),
      bent({ ...PAST, hands: 18, r: 6 }),
      bent({ ...SOFT, hands: 18, r: 6 }, 'Stand up tall with them in front of your thighs, palms facing your legs. From here on, keep only a small bend in your knees.'),
      bent({ ...HALF, lean: 42, hands: 18, r: 6 }, 'Push your hips straight back, shins upright. The dumbbells slide down your thighs and your back stays flat.'),
      bent({ ...BACK, lean: 77, hands: 18, r: 6 }, 'Stop with the dumbbells just below your knees, backs of your thighs tight. Then push your hips forward to stand up.'),
    ],
    kit: twoDumbbells,
    cue: 'Keep the dumbbells close enough to brush your legs. If they swing forward, your back takes the weight.',
    tips: ['If your lower back starts to curve, you have gone too low', 'To finish, bend your knees and put them down with a flat back', 'You should feel a stretch in the backs of your thighs'],
    breathe: 'Breathe in as the dumbbells go down, out as you stand up.',
  },
  'deficit-rdl': {
    view: HINGE, line: 'back', arrows: ['hips', 'hands'], rep: 3,
    steps: [
      bent({ shin: 17, thigh: -80, high: 12, y: 22 }, 'Stand on a low, solid platform, bar on the floor over your feet. Bend your knees and grip it as for a deadlift, chest up, back flat.'),
      bent({ shin: 0, thigh: -42, high: 12, y: 64 }),
      bent({ ...PAST, high: 12 }),
      bent({ ...SOFT, high: 12 }, 'Stand up tall with it, bar against your thighs. From here on, keep only a small bend in your knees.'),
      bent({ ...HALF, high: 12, lean: 46 }, 'Push your hips straight back and slide the bar down your thighs, back flat.'),
      bent({ shin: -1, thigh: -41, high: 12, y: 42 }, 'Carry on to the middle of your shins, where the platform gives the plates room. Then push your hips forward to stand up.'),
    ],
    kit: b => [step(6, 12, 46, 62), ...bar(22)(b)],
    cue: 'Only go as low as your back stays flat. The platform gives you room, it isn\'t a target.',
    tips: ['Learn the ordinary Romanian deadlift first', 'To finish, bend your knees and set the bar down with a flat back', 'You should feel a deep stretch in the backs of your thighs'],
    breathe: 'Breathe in at the top, hold it on the way down, breathe out as you stand up.',
  },
  'smith-rdl': {
    view: HINGE, line: 'back', arrows: ['hips', 'hands'],
    steps: [
      bent({ ...SOFT, x: 10 }, 'This bar runs on rails. Set it level with the middle of your thighs, feet under it. Turn it to unhook it and stand tall, knees slightly bent.'),
      bent({ ...HALF, x: 9.5, lean: 43 }, 'Push your hips straight back, shins upright. The bar can only go straight down, so let your hips move away from it.'),
      bent({ ...BACK, x: 9, lean: 78 }, 'Stop just below your knees, back flat, backs of your thighs tight. Then push your hips forward to stand up.'),
    ],
    kit: b => [...smithRails(b.grip[0], 178).map(s => ({ ...s, bias: -80 })), ...bar(15)(b)],
    cue: 'Set your feet so the bar brushes your legs. Stand too far away and it pulls on your lower back.',
    tips: ['Set the safety stops just below your lowest point', 'Turn the bar back onto its hooks when you finish', 'You should feel a stretch in the backs of your thighs'],
    breathe: 'Breathe in as you lower the bar, out as you stand up.',
  },
  'cable-rdl': {
    view: HINGE, line: 'back', arrows: ['hips', 'hands'],
    steps: [
      bent({ ...SOFT, hands: 20 }, 'Slide the pulley to the bottom and clip on a straight bar. Face it, bar at your thighs, and step back until the cable is tight. Knees slightly bent.'),
      bent({ ...HALF, lean: 42, hands: 20 }, 'Push your hips straight back. Let the bar slide down your thighs, keeping it against your legs.'),
      bent({ ...BACK, lean: 77, hands: 20 }, 'Stop just below your knees, back flat. Then push your hips forward and stand tall against the pull.'),
    ],
    kit: b => [...tower(82, 12, 0, 160), ...handleBar(b.grip, 27), wire([pulley(82, 12, 0, b.grip), b.grip])],
    cue: 'The cable tries to pull your arms forward. Hold the bar in against your legs all the way.',
    tips: ['Stand far enough back that the weight never touches down', 'If your lower back starts to curve, you have gone too low', 'You should feel it in the backs of your thighs and your backside'],
    breathe: 'Breathe in as your hips go back, out as you stand up.',
  },
  'trap-bar-rdl': {
    view: [-34, 8], line: 'back', arrows: ['hips', 'hands'], rep: 2,
    steps: [
      bent({ shin: 20, thigh: -84, x: 5, y: 20, hands: 32 }, 'Stand in the middle of the frame, feet hip-width apart. Bend your knees and take the handles at your sides, chest up, back flat.'),
      bent({ ...PAST, thigh: -28, x: 4, hands: 32 }),
      bent({ ...SOFT, x: 3, hands: 32 }, 'Stand up tall with it, handles by your thighs. From here on, keep only a small bend in your knees.'),
      bent({ ...HALF, x: 4, lean: 40, hands: 32 }, 'Push your hips straight back and let the handles travel straight down beside your legs.'),
      bent({ ...BACK, x: 5, lean: 76, hands: 32 }, 'Stop when the handles are just below your knees, back flat. Then push your hips forward to stand up.'),
    ],
    kit: b => trapBar(b.grip, 20),
    cue: 'Don\'t bend your knees more as you go down, or it turns into an ordinary deadlift.',
    tips: ['Keep the frame level, handles over the middle of your feet', 'If your lower back starts to curve, you have gone too low', 'You should feel a stretch in the backs of your thighs'],
    breathe: 'Breathe in as you lower the frame, out as you stand up.',
  },
  'kb-rdl': {
    view: [8, 8], line: 'back', arrows: ['hips', 'hands'], rep: 2,
    steps: [
      bent({ shin: 10, thigh: -78, x: 12, y: 24, hands: 4.5 }, 'Stand with the kettlebell on the floor between your feet. Bend your knees and take the handle in both hands, chest up, back flat.'),
      bent({ ...PAST, thigh: -32, x: 13, hands: 4.5 }),
      bent({ ...SOFT, x: 14, hands: 4.5 }, 'Stand up tall with it in front of your thighs, arms straight. From here on, keep only a small bend in your knees.'),
      bent({ ...HALF, x: 13, lean: 42, hands: 4.5 }, 'Push your hips straight back. The kettlebell travels down close to your thighs and your back stays flat.'),
      bent({ ...BACK, x: 12, lean: 75, hands: 4.5 }, 'Stop with the kettlebell in front of your shins, not on the floor. Then push your hips forward to stand up.'),
    ],
    kit: b => kettlebell(b.grip, [0, -1, 0], 9.5),
    cue: 'It never touches the floor. You stop when the backs of your thighs pull tight.',
    tips: ['Keep the kettlebell close to your legs', 'Hips go back, shins stay upright, back stays flat', 'The stretch is in your thighs, never in your lower back'],
    breathe: 'Breathe in as the kettlebell goes down, out as you stand up.',
  },
  'b-stance-rdl': {
    view: HINGE, line: 'back', arrows: ['hips', 'hands'],
    steps: ([[SOFT, 3, 'Stand with a dumbbell in each hand at your thighs. Slide one foot back, toes level with the other heel, resting on the ball of that foot.'],
      [HALF, 42, 'Keep nearly all your weight on the front foot. Push your hips straight back, both hips level.'],
      [BACK, 77, 'Stop with the dumbbells below your front knee, back flat. Push through the front foot to stand. Finish the set, then swap.'],
    ] as [Legs, number, string][]).map(([l, lean, say]) => bent({
      ...l, lean, hands: 18, r: 6, legs: { r: { to: foot(0, 9) }, l: { ...heelUp(-22, 10, 40), bend: [1, 0.2, 0.1] } },
    }, say)),
    kit: twoDumbbells,
    cue: 'The back foot is only a kickstand for balance. The front leg does the lifting.',
    tips: ['Keep your hips square to the front', 'If your lower back starts to curve, you have gone too low', 'You should feel it in the back of the front thigh'],
    breathe: 'Breathe in as your hips go back, out as you push up through the front foot.',
  },
  'single-leg-rdl': {
    view: HINGE, line: 'back', arrows: ['feet'],
    steps: ([[SOFT, 3, 8, 'Stand on one leg with its knee slightly bent. Hold one dumbbell in the opposite hand, in front of your thigh.'],
      [HALF, 42, 7, 'Tip forward from the hip like a seesaw: as your chest goes down, your free leg goes straight back.'],
      [{ shin: 2, thigh: -22 }, 82, 6, 'Stop when your back and leg are nearly level with the floor, or sooner if your thigh pulls tight. Push your hips forward to stand. Finish the set, then swap.'],
    ] as [Legs, number, number, string][]).map(([l, lean, x, say], i) => {
      const s = bent({ ...l, lean, x, hands: 16 });
      return {
        ...s, say,
        hips: [s.hips[0], s.hips[1], 4],
        arms: { r: s.arms as Limb, l: { upper: [2 - lean * 0.06, 16 + i * 14], lower: [6, 14 + i * 14] } },
        legs: { r: i ? { upper: [-lean - 3, 2], lower: [-lean - 8, 2], toes: [80 - lean, 0] } : { upper: [-6, 2], lower: [-34, 2], toes: [58, 0] }, l: { to: foot(0, 3) } },
      } as Step;
    }),
    kit: b => dumbbell(b.armR.c),
    cue: 'Keep both hips facing the floor. If the raised side rolls open, don\'t go as low.',
    tips: ['Back and raised leg move as one straight line', 'Wobbling? Rest your free hand on a rack or a wall', 'You should feel it in the back of the standing thigh'],
    breathe: 'Breathe in as you tip forward, out as you come back up.',
  },
  'stiff-leg-deadlift': ((): Move => {
    const top = { shin: 0, thigh: -2 };
    const half = { shin: -5, thigh: -11, x: 8.5, lean: 47 };
    const from: XY = [touching(top, 79, 1.4) + AWAY, 79];
    return {
      view: HINGE, line: 'back', arrows: ['hips', 'hands'], loop: 'round', rep: 2,
      steps: [
        walked(bent({ ...top, y: 79 }, 'Set the hooks of a rack so the bar waits level with the middle of your thighs. Stand close and grip just outside your legs, palms facing you.')),
        bent(top, 'Stand up with it and take two small steps back, feet hip-width apart. Legs nearly straight, knees just off locked, and they stay that way.'),
        bent(half, 'Bend forward from your hips with a flat back, backside moving back. The bar stays close to your legs.'),
        bent({ shin: -9, thigh: -16, x: 8.5, y: 41 }, 'Go down until your back is nearly level with the floor, bar just below your knees. Stop sooner if your legs pull tight or your lower back starts to curve.'),
        bent(half, 'Lift your chest and push your hips forward to come up, legs still nearly straight.'),
        bent(top, 'Stand tall. When the set is done, walk in until the bar meets the posts and lower it onto the hooks.'),
      ],
      kit: (b, phase) => [...hooks(from, phase, 128), ...bar(14, { half: 80 })(b)],
      cue: 'Legs stay almost straight, so it stretches more than a Romanian deadlift. Go lighter.',
      tips: ['Learn the Romanian deadlift first', 'Only your hips bend. Your knees and back keep their shape', 'You should feel a strong stretch in the backs of your thighs'],
      breathe: 'Breathe in at the top, hold it as you bend forward, breathe out as you stand up.',
    };
  })(),

  'good-morning': ((): Move => {
    const pose = (l: Legs, lean: number, say: string): Step => ({
      say, hips: hipsOver(l), ...strong(lean), arms: backArms(lean), legs: { to: foot(0, 15) },
    });
    const start = pose({ shin: 10, thigh: -14 }, 7, 'Set the hooks of a rack just below shoulder height, safety bars just below your lowest point. Duck under, bar across your upper back, not your neck. Hands wide.');
    const n = onBack(solve(walked(start, 15)));
    return {
      view: OVER, line: 'back', arrows: ['hips'], loop: 'round', rep: 2,
      steps: [
        walked(start, 15),
        pose(SOFT, 4, 'Stand up to lift it off and take two small steps back. Feet shoulder-width apart, knees slightly bent.'),
        pose(HALF, 42, 'Push your hips straight back and let your chest come down in front of you. Back flat, elbows down.'),
        pose({ shin: -2, thigh: -33 }, 76, 'Stop when your back is nearly level with the floor. Stop sooner if your thighs pull tight or your lower back starts to curve. Stuck? Rest the bar on the safety bars.'),
        pose(HALF, 42, 'Push your hips forward to come up, chest and hips rising together.'),
        pose(SOFT, 4, 'Stand tall. When the set is done, walk in until the bar meets the posts, then bend your knees to set it on the hooks.'),
      ],
      kit: b => [...cage([n[0], n[1]], 102, n[0] - 48), ...barbell(onBack(b), { plate: 13, half: 78 })],
      cue: 'It is a bow, not a squat. Your hips go back and your knees keep the same small bend.',
      tips: ['Bow without the bar first, to see how low the safety bars go', 'Start with an empty bar. Pull it into your back so it can\'t roll', 'You should feel it in the backs of your thighs, not your lower back'],
      breathe: 'Big breath in at the top. Hold it as you bow, and let it out as you stand up.',
    };
  })(),
  'seated-good-morning': ((): Move => {
    const wide: Limb = { to: foot(38, 34), toes: [90, 30], bend: [0.6, 1, 0.8] };
    const sit = (lean: number, say: string): Step => ({ say, hips: [0, 54], ...strong(lean), arms: backArms(lean), legs: wide });
    const under: Step = {
      say: 'Set a rack\'s hooks just below shoulder height, safety bars just below your lowest point, and a flat bench behind you. Take the bar on your upper back and step back.',
      hips: hipsOver({ shin: 10, thigh: -14 }), ...strong(7), arms: backArms(7), legs: {},
    };
    // Far enough in front that the bow, sitting, stays clear of the hooks.
    const start = walked(under, 15, 64);
    const n = onBack(solve(start));
    return {
      view: OVER, line: 'back', arrows: ['chest'], rep: 2,
      steps: [
        start,
        { hips: [34, 87], ...strong(8), arms: backArms(8), legs: wide },
        sit(4, 'Sit down at the front of the bench, feet wide and flat, bar across your upper back, not your neck. Chest up, back flat.'),
        sit(58, 'Bow forward from your hips with your back flat, chest coming down between your knees. Stop before your lower back curves, then sit back up tall.'),
      ],
      kit: b => [...cage([n[0], n[1]], 82, -18), ...bench({ from: 14, to: -70 }), ...barbell(onBack(b), { plate: 13, half: 78 })],
      cue: 'Bend at the hips, not the waist. Your backside stays put on the bench.',
      tips: ['Start with an empty bar, far lighter than standing', 'To finish, stand up, walk in and set the bar on the hooks', 'You should feel your lower back holding you flat'],
      breathe: 'Breathe in as you bow forward, out as you sit back up.',
    };
  })(),
  'jefferson-curl': {
    view: HINGE, arrows: ['hands'],
    steps: [
      { hips: hipsOver({ ...TALL, high: 34 }), lean: 0, nod: 4, arms: { upper: [8, 0], lower: [10, 0] }, legs: { to: foot(0, 9, 34) },
        say: 'Stand on a solid box, very light dumbbells in front of your thighs, legs straight. Tuck your chin to your chest to begin.' },
      { hips: hipsOver({ shin: -1, thigh: -3, high: 34 }), lean: 8, curl: 62, nod: 30, arms: { upper: [0, 0], lower: [0, 0] }, legs: { to: foot(0, 9, 34) },
        say: 'Roll down slowly, one bone of your spine at a time: neck, then upper back, then lower back. Arms just hang.' },
      { hips: hipsOver({ shin: -5, thigh: -12, high: 34 }), lean: 68, curl: 78, nod: 22, arms: { upper: [-2, 0], lower: [-2, 0] }, legs: { to: foot(0, 9, 34) },
        say: 'Let the weights hang towards your toes, only as low as feels easy, legs straight. Then unroll from the bottom of your back up, head last.' },
    ],
    kit: b => [step(0, 34, 50, 52), ...twoDumbbells(b)],
    cue: 'This is the one lift where you round your back on purpose, so keep it very light and very slow.',
    tips: ['Take about five seconds down and five up', 'Skip it if your back hurts, and learn it with no weight first', 'You should feel a gentle stretch all down your back and legs'],
    breathe: 'Breathe out slowly as you roll down, in at the bottom, and out again as you unroll.',
  },
  'cable-pull-through': {
    view: HINGE, line: 'back', arrows: ['hips', 'hands'],
    steps: [
      bent({ ...SOFT, x: 12, hands: 5, stance: 16 }, 'Slide the pulley to the bottom and clip on the rope. Face away, hold the rope between your legs and walk forward until the cable is tight.'),
      bent({ ...HALF, x: -4, lean: 42, hands: 5, stance: 16 }, 'Push your hips back towards the machine. The rope goes back between your thighs, arms straight, back flat.'),
      bent({ ...BACK, x: -16, lean: 72, hands: 5, stance: 16 }, 'Reach back until the backs of your thighs pull tight. Then push your hips forward and squeeze your backside to stand tall.'),
    ],
    kit: b => {
      const clip = at(b.grip, [unit(sub([-90, 12, 0], b.grip)), 13]);
      return [...tower(-90, 12, 0, 160), wire([pulley(-90, 12, 0, clip), clip]), ...ropeTo(clip, b.armR.c, b.armL.c)];
    },
    cue: 'Your arms only hold on. Your hips do the pulling.',
    tips: ['Knees keep the same small bend, so it isn\'t a squat', 'Finish standing straight, without leaning back', 'You should feel it in your backside'],
    breathe: 'Breathe in as your hips go back, out as you push them forward.',
  },

  // Folding and straightening at the hips, face down.
  ...((): Record<string, Move> => {
    /** Legs held still at an angle; only the trunk moves. */
    const chair = (tilt: number, hips: XY, say: [string, string]): Step[] => [tilt, tilt + 80].map((lean, i) => ({
      say: say[i], hips, lean, curl: -4, nod: 3, arms: folded(lean - 4),
      legs: { upper: [-tilt, 1], lower: [-tilt, 1], toes: [90 - tilt] },
    }));
    return {
      'back-extension': {
        view: [-24, 9], line: 'back', arrows: ['chest'],
        steps: chair(45, [0, 82], [
          'Set the height so the pad stops just below your hip bones. Heels under the rollers, arms crossed, body straight from head to heels.',
          'Fold forward from your hips, back flat, until your legs pull tight. Then squeeze your backside to come up until you are straight.',
        ]),
        kit: b => {
          const down = unit(sub(b.legR.c, b.legR.a));
          const front: V3 = [-down[1], down[0], 0];
          const mid = (p: V3): V3 => [p[0], p[1], 0];
          const p0 = at(mid(b.legR.a), [down, 6], [front, 12]);
          const p1 = at(p0, [down, 24]);
          const heel = mid(b.legR.c);
          const sole = at(heel, [down, 9]);
          return [
            pad(p0, p1, 6, 34, front),
            post(at(p1, [down, -12], [front, 4]), [20, 3, 0], 2.6, -8),
            post(at(p1, [down, -4], [front, 6]), at(sole, [front, 12]), 2.4, -8),
            pad(at(sole, [front, -5]), at(sole, [front, 20]), 3, 40, down),
            post([24, 2.4, 0], [-84, 2.4, 0], 2.4, -10), post([24, 2.4, -22], [24, 2.4, 22], 2.4, -8), post([-80, 2.4, -22], [-80, 2.4, 22], 2.4, -8),
            roller(at(heel, [down, -5], [front, -8]), 20, 4.4, 4),
            ...both(s => [post(at(heel, [down, -5], [front, -8], [Z, 22 * s]), at(sole, [front, 6], [Z, 22 * s]), 1.6, 2)]),
          ];
        },
        cue: 'The bend is at your hips, not your waist. The pad has to be low enough to let them fold.',
        tips: ['Stop when you are straight, don\'t arch back past it', 'Go down slowly, about three seconds', 'You should feel it in your backside and lower back'],
        breathe: 'Breathe in as you fold down, out as you come up.',
      },
      hyperextension: {
        view: [-24, 9], line: 'back', arrows: ['chest'],
        steps: chair(90, [0, 94], [
          'Lie face down with your hips just past the end of the pad and your ankles hooked under the rollers. Body level, arms crossed.',
          'Fold at the hips and lower your chest, back flat, until your legs pull tight. Then lift until your body is one level line again.',
        ]),
        kit: b => {
          const ankle = b.legR.c;
          return [
            pad([-10, 81.5, 0], [-46, 81.5, 0], 6, 38), post([-28, 78, 0], [-28, 3, 0], 2.8, -6), post([-28, 2.4, -24], [-28, 2.4, 24], 2.4, -6),
            post([-28, 40, 0], [-92, 40, 0], 2.4, -8), post([-92, 100, 0], [-92, 3, 0], 2.4, -10), post([-92, 2.4, -24], [-92, 2.4, 24], 2.4, -8),
            post([-28, 2.4, 0], [-92, 2.4, 0], 2.4, -8),
            roller([ankle[0] + 5, ankle[1] + 8.4, 0], 20, 4.4, 4), roller([ankle[0] + 5, ankle[1] - 8.4, 0], 20, 4.4, -4),
            post([-92, 98, 0], [ankle[0] + 5, 102, 0], 1.8, -6),
          ];
        },
        cue: 'Stop when your body is level. Going any higher only bends your lower back.',
        tips: ['Keep your chin gently tucked, eyes on the floor', 'Move slowly, without swinging', 'You should feel it in your lower back and backside'],
        breathe: 'Breathe in as you lower your chest, out as you lift it level.',
      },
      'reverse-hyper': {
        view: [-22, 9], arrows: ['feet'],
        steps: ([[12, 'Lie face down on the high pad with your hips at its back edge. Hold the handles and let your legs hang down, heels against the roller.'],
          [-86, 'Keep your legs nearly straight and lift them until they are level with your body. Squeeze, then lower them slowly.'],
        ] as [number, string][]).map(([leg, say]) => ({
          say, hips: [0, 108], lean: 90, curl: -2, nod: -4,
          arms: { to: [58, 86, 25], bend: [-0.3, -1, 0.6] },
          legs: { upper: [leg, 2], lower: [leg - 6, 2] },
        })),
        kit: b => {
          const foot0: V3 = [b.legR.c[0], b.legR.c[1], 0];
          const down = unit(sub(foot0, [0, 100, 0]));
          const behind: V3 = [down[1], -down[0], 0];
          const strap = at(foot0, [down, -5], [behind, 6]);
          return [
            pad([4, 95, 0], [66, 95, 0], 6, 36),
            ...both(s => [post([60, 91, 19 * s], [68, 3, 19 * s], 2.4, -3), post([14, 91, 19 * s], [22, 3, 19 * s], 2.4, -3), post([16, 2.4, 19 * s], [74, 2.4, 19 * s], 2.4, -3)]),
            ...both(s => [rod([58, 86, 18 * s], [58, 86, 31 * s], 1.6)]),
            post([20, 86, 0], strap, 2.2, -4), roller(strap, 18, 3.4), ...both(s => [disc([20, 84, 9 * s], Z, 5, 3, -3)]),
          ];
        },
        cue: 'Lift with your backside, not by arching your lower back. Level is high enough.',
        tips: ['Don\'t let your legs swing, stop them at the bottom', 'Your chest and stomach stay flat on the pad', 'You should feel it in your backside and the backs of your thighs'],
        breathe: 'Breathe out as you lift your legs, in as you lower them.',
      },
    };
  })(),

  // Leg curls: the thigh stays still and the heel comes to the backside.
  ...((): Record<string, Move> => {
    const TOP = 62;
    const couch = (b: Body): Solid[] => [
      pad([62, TOP - 3, 0], [-36, TOP - 3, 0], 6, 34),
      post([48, TOP - 6, 0], [48, 3, 0], 2.6, -8), post([-24, TOP - 6, 0], [-24, 3, 0], 2.6, -8), post([54, 2.4, 0], [-48, 2.4, 0], 2.4, -8),
      post([48, 2.4, -20], [48, 2.4, 20], 2.4, -6), post([-30, 2.4, -20], [-30, 2.4, 20], 2.4, -6),
      ...both(s => [rod([b.armR.c[0], TOP - 14, 24 * s], [b.armR.c[0], TOP - 14, 13 * s], 1.6), post([b.armR.c[0], TOP - 14, 13 * s], [48, TOP - 14, 0], 1.6, -4)]),
    ];
    const prone: Pick<Step, 'hips' | 'lean' | 'curl' | 'nod' | 'arms'> = {
      hips: [0, TOP + 9.5], lean: 90, curl: -3, nod: -8, arms: { to: [47, TOP - 14, 24], bend: [-0.6, -0.4, 1] },
    };
    return {
      'leg-curl': {
        view: [-24, 10], arrows: ['feet'],
        steps: ([[-94, 'Set the roller to sit just above your heels. Lie face down, knees just off the pad and level with the machine\'s round joint. Hold the handles.'],
          [-205, 'Curl your heels up towards your backside as far as they go, hips flat on the pad. Then lower slowly until nearly straight.'],
        ] as [number, string][]).map(([shin, say]) => ({ say, ...prone, legs: { upper: [-90, 2], lower: [shin, 2] } })),
        kit: b => [...couch(b), ...shinRoller(b)],
        cue: 'If your hips lift off the pad, the weight is too heavy.',
        tips: ['Squeeze for a second at the top', 'Take about three seconds to lower it', 'You should feel it in the backs of your thighs'],
        breathe: 'Breathe out as you curl your heels up, in as you lower them.',
      },
      'single-leg-curl': {
        view: [-24, 10], arrows: ['feet'],
        steps: ([[-94, 'Lie face down, knees just off the pad and level with the machine\'s round joint. Hook one ankle under the roller and leave the other leg straight.'],
          [-205, 'Curl that heel up to your backside, hips flat and square on the pad. Lower slowly, finish the set, then swap legs.'],
        ] as [number, string][]).map(([shin, say]) => ({
          say, ...prone, legs: { r: { upper: [-90, 3], lower: [shin, 3] }, l: { upper: [-90, 4], lower: [-91, 4] } },
        })),
        kit: b => [...couch(b), ...shinRoller(b, ['legR'])],
        cue: 'Don\'t let your hips twist towards the working leg.',
        tips: ['Start with your weaker leg and match it with the other', 'The resting leg stays relaxed and still', 'You should feel it in the back of one thigh'],
        breathe: 'Breathe out as your heel comes up, in as you lower it.',
      },
      'seated-leg-curl': {
        view: [-20, 10], arrows: ['feet'],
        steps: ([[80, 'Move the back pad until your knees line up with the machine\'s round joint. Roller just above your heels, thigh pad pressed down snug.'],
          [-22, 'Pull your heels down and back under the seat as far as they go. Squeeze, then let them up slowly until nearly straight.'],
        ] as [number, string][]).map(([shin, say]) => ({
          say, hips: [0, 62], lean: -16, curl: -3, nod: 8,
          arms: { to: [22, 78, 25], bend: [-1, -0.4, 0.6] }, legs: { upper: [92, 2], lower: [shin, 2] },
        })),
        kit: b => [
          pad([-14, 49.5, 0], [30, 49.5, 0], 6, 36), pad([-12, 56, 0], [-32, 124, 0], 7, 36, [1, 0.3, 0]),
          post([6, 46, 0], [6, 3, 0], 2.8, -8), post([-24, 88, 0], [-34, 3, 0], 2.4, -10), post([-38, 2.4, 0], [48, 2.4, 0], 2.4, -10), post([6, 2.4, -20], [6, 2.4, 20], 2.4, -6),
          post([-34, 2.4, -20], [-34, 2.4, 20], 2.4, -6),
          roller([27, 75.5, 0], 19, 4.6, 2), ...both(s => [rod([22, 78, 19 * s], [22, 78, 31 * s], 1.6), post([27, 75.5, 21 * s], [12, 46, 21 * s], 1.8, -2)]),
          ...shinRoller(b),
        ],
        cue: 'The thigh pad should pin your legs down so only your knees move.',
        tips: ['Keep your back and hips pressed into the seat', 'Don\'t let the weight snap your legs straight', 'You should feel it in the backs of your thighs'],
        breathe: 'Breathe out as you pull your heels under you, in as you let them up.',
      },
      'standing-leg-curl': {
        view: [-26, 9], arrows: ['feet'],
        steps: ([[-30, 78, 'Set the roller just above one heel. Stand with that thigh on the pad and that knee level with the machine\'s round joint. Hold the handles.'],
          [-112, -30, 'Curl your heel up towards your backside, knee staying where it is. Lower slowly, finish the set, then swap legs.'],
        ] as [number, number, string][]).map(([shin, toe, say]) => ({
          say, hips: [-1, 92], lean: 8, curl: -5, nod: 4, arms: { to: [38, 112, 18], bend: [-0.4, -1, 0.4] },
          legs: { r: { upper: [1, 1], lower: [shin, 1], toes: [toe] }, l: { to: foot(1, 10) } },
        })),
        kit: b => [
          post([44, 2, 0], [44, 126, 0], 3, -4), post([50, 2.4, 0], [-26, 2.4, -26], 2.2, -8), post([44, 2.4, -22], [44, 2.4, 22], 2.4, -4),
          pad([12.5, 58, 4], [12.5, 84, 4], 6, 30, [1, 0, 0]), post([15, 70, 4], [44, 70, 0], 2.2, -4),
          ...both(s => [rod([38, 105, 18 * s], [38, 119, 18 * s], 1.6), post([38, 112, 18 * s], [44, 112, 0], 1.8, -4)]),
          ...shinRoller(b, ['legR']),
        ],
        cue: 'Only the lower leg moves. If your thigh swings back, your backside is helping.',
        tips: ['Keep a small bend in the standing knee', 'Hips stay level and facing the machine', 'You should feel it in the back of the lifting thigh'],
        breathe: 'Breathe out as you curl your heel up, in as you lower it.',
      },
      'band-leg-curl': {
        view: [-22, 12], arrows: ['feet'],
        steps: ([[-91, -78, 'Loop a band round something solid near the floor. Lie face down with your feet towards it, hook the band round both ankles and shuffle away until it is tight.'],
          [-196, -112, 'Curl your heels up towards your backside, hips pressed into the floor. Then let the band pull them back down slowly.'],
        ] as [number, number, string][]).map(([shin, toe, say]) => ({
          say, hips: [0, 11], lean: 90, curl: -5, nod: -4, arms: { to: [66, 5, 7], bend: [0, 0.2, 1], open: true, fingers: [90, -60] },
          legs: { upper: [-90, 2], lower: [shin, 2], toes: [toe] },
        })),
        kit: b => {
          const hook: V3 = [-140, 12, 0];
          const loop = (c: V3): V3 => at(c, [unit(sub(hook, c)), 3.6]);
          return [
            post([-140, 0, 0], [-140, 70, 0], 3, -4), post([-156, 2.4, 0], [-124, 2.4, 0], 2.4, -4), post([-140, 2.4, -16], [-140, 2.4, 16], 2.4, -4),
            band([hook, loop(b.legR.c)]), band([hook, loop(b.legL.c)]),
          ];
        },
        cue: 'The slow way back down is half the exercise. Don\'t let the band snap your feet away.',
        tips: ['Knees stay on the floor, close together', 'Rest your forehead on your hands', 'You should feel it in the backs of your thighs'],
        breathe: 'Breathe out as you curl your heels up, in as the band draws them back down.',
      },
    };
  })(),

  'nordic-curl': {
    view: [-18, 9], line: 'back', arrows: ['chest'],
    steps: ([[2, 'Kneel on a pad with your ankles held down by something solid or a partner. Stand tall on your knees, hands in front of your chest.'],
      [38, 'Lean forward slowly from your knees, body straight from knees to head. Hold yourself back with the backs of your thighs.'],
      [73, 'When you can\'t hold any longer, catch yourself with your hands. Push off lightly and pull yourself back up to kneeling.'],
    ] as [number, string][]).map(([a, say], i) => ({
      say, hips: [43 * sin(a), 14 + 43 * cos(a)], lean: a, nod: -a / 14,
      arms: i < 2 ? { upper: [18 - a * 0.35, 6], lower: [112 - a * 0.7, -4], open: true, fingers: [112 - a * 0.5, 0] }
        : { to: [92, 4, 22], bend: [-1, 0.5, 0.7], open: true, fingers: [90] },
      legs: { to: [-42, 13, 10], bend: [0.4, -1, 0], toes: [-80] },
    })),
    kit: () => [
      step(-2, 6, 34, 46, 0, -20), roller([-38, 20.6, 0], 20, 4.4, 4),
      ...both(s => [post([-38, 20.6, 23 * s], [-38, 2, 23 * s], 2.2, 2), post([-52, 2.4, 23 * s], [-24, 2.4, 23 * s], 2.2, 2)]),
    ],
    cue: 'Don\'t fold at the hips. Your body stays one straight plank from knees to head.',
    tips: ['Squeeze your backside to keep your hips forward', 'Very hard at first. Do three, and lean only as far as you can hold', 'You should feel it in the backs of your thighs, near the knee'],
    breathe: 'Breathe in as you lean forward, out as you push off and come back up.',
  },
  'glute-ham-raise': {
    view: [-20, 9], line: 'back', arrows: ['chest'],
    steps: ([[2, 'Set the foot plate so your knees rest just behind the big round pad. Ankles between the rollers, feet flat on the plate. Kneel up tall, arms crossed.'],
      [45, 'Lower yourself forward slowly, straightening your knees. Your body stays straight from knees to head.'],
      [87, 'Stop when you are level with the floor. Press your toes into the plate and pull with the backs of your thighs to come up.'],
    ] as [number, string][]).map(([a, say]) => ({
      say, hips: [43 * sin(a), 80 + 43 * cos(a)], lean: a, curl: -2, nod: 2, arms: folded(a - 2),
      legs: { to: [-42, 80, 9], bend: [0.4, -1, 0], toes: [0] },
    })),
    kit: () => [
      roller([11, 61, 0], 21, 12, -3), post([11, 60, 0], [11, 3, 0], 2.8, -8), post([20, 2.4, 0], [-62, 2.4, 0], 2.4, -10),
      pad([-52, 58, 0], [-52, 92, 0], 3, 42, [1, 0, 0]), post([-54, 74, 0], [-54, 3, 0], 2.6, -10),
      roller([-37, 88, 0], 18, 4.2, 4), roller([-37, 71.6, 0], 18, 4.2, -2), post([-53, 88, 0], [-37, 88, 0], 1.6, -6), post([-53, 71.6, 0], [-37, 71.6, 0], 1.6, -6),
      post([11, 2.4, -24], [11, 2.4, 24], 2.4, -6), post([-56, 2.4, -24], [-56, 2.4, 24], 2.4, -6),
    ],
    cue: 'The bend is at your knees. If you fold at the hips, it turns into a back extension.',
    tips: ['Squeeze your backside the whole time', 'Go down slowly, and only as far as you can control', 'You should feel it in the backs of your thighs'],
    breathe: 'Breathe in as you lower yourself, out as you pull yourself up.',
  },
  'swiss-ball-leg-curl': {
    view: [18, 10], arrows: ['feet'],
    steps: ([[[0, 29], -109, [79, 60], 170, 'Lie on your back with your heels and calves on the ball, arms out on the floor. Lift your hips until your body is straight.'],
      [[-15, 47], -124, [45, 59], 116, 'Bend your knees and roll the ball in, hips rising until shoulders, hips and knees are in line. Then roll it slowly back out until your legs are straight.'],
    ] as [XY, number, XY, number, string][]).map(([hips, lean, ankle, toe, say]) => ({
      say, hips, lean, nod: -lean - 90, arms: { to: [-3, 5, 36], bend: [0, -0.3, 1], open: true, fingers: [90, 20] },
      legs: { to: [ankle[0], ankle[1], 8], bend: [-0.4, 1, 0], toes: [toe] },
    })),
    // The ball rolls half as far as the feet on top of it, and a little more as they come to its near side.
    kit: (_, phase) => [ball([76 - 22 * phase, 27, 0], 27, -8)],
    cue: 'Your hips stay up the whole time. If they sag as the ball rolls in, do fewer.',
    tips: ['Press your arms into the floor to stop you wobbling', 'Roll the ball in a straight line', 'You should feel it in the backs of your thighs and your backside'],
    breathe: 'Breathe out as you roll the ball towards you, in as you roll it away.',
  },
  'slider-leg-curl': {
    view: [18, 10], arrows: ['feet'],
    steps: ([[[-6, 34], -120, 32, 'Lie on your back, heels on sliders or a towel on a smooth floor. Bend your knees and lift your hips high.'],
      [[0, 19], -100, 83, 'Slide your heels away slowly until your legs are nearly straight, hips off the floor. Then drag them back in and hips up.'],
    ] as [XY, number, number, string][]).map(([hips, lean, ankle, say]) => ({
      say, hips, lean, nod: -lean - 90, arms: { to: [2, 5, 34], bend: [0, -0.3, 1], open: true, fingers: [90, 12] },
      legs: { to: [ankle, 9, 9], bend: [-0.4, 1, 0], toes: [112] },
    })),
    kit: b => [b.legR.c, b.legL.c].map(c => disc([c[0] + 1, 1.2, c[2]], [0, 1, 0], 9, 1.6, -6)),
    cue: 'Your backside never touches the floor until the set is over.',
    tips: ['Go out slowly, that is the hard part', 'Slide out less far if your hips drop', 'You should feel it in the backs of your thighs'],
    breathe: 'Breathe in as you slide your heels away, out as you drag them back.',
  },

  // Hip thrusts: shoulder blades on the edge of a bench, hips up until the body is level.
  ...((): Record<string, Move> => {
    const EDGE: V3 = [-33, 40, 0];
    /** The trunk tips over the bench's edge, so the hips come up in an arc round it. */
    const onEdge = (lean: number): XY => [EDGE[0] + 10 * cos(lean) - 34 * sin(lean), EDGE[1] - 10 * sin(lean) - 34 * cos(lean)];
    const UP = -90;
    const DOWN = -47;
    /** The crease of the hips, `off` out from the joint. */
    const crease = (b: Body, off = 13.5): V3 => at(b.hips, [b.low[1], off], [b.low[0], 1]);
    const creaseAt = (lean: number, off = 13.5): XY => {
      const h = onEdge(lean);
      return [h[0] + off * cos(lean) + sin(lean), h[1] - off * sin(lean) + cos(lean)];
    };
    const benchAcross = (): Solid[] => [
      pad([-33, 37, 0], [-62, 37, 0], 6, 128, [0, 1, 0], -20),
      ...both(s => [post([-47, 34, 44 * s], [-47, 3, 44 * s], 2.2, -22), post([-60, 2.4, 44 * s], [-34, 2.4, 44 * s], 2, -22)]),
    ];
    const FLAT: Limb = { to: foot(43, 12), bend: [0, 1, 0.12] };
    interface Thrust { say: [string, string]; hands?: number; off?: number; legs?: (up: boolean) => Pair; from?: number; to?: number; armsAt?: Pair; x?: number }
    const thrust = (o: Thrust): Step[] => [o.from ?? DOWN, o.to ?? UP].map((lean, i) => {
      const c = creaseAt(lean, o.off);
      return {
        say: o.say[i], hips: onEdge(lean), lean, nod: 14 - (lean + 47) * 0.46,
        arms: o.armsAt ?? { to: [o.x ?? c[0], c[1], o.hands ?? 30], bend: [-0.4, -0.5, 1] },
        legs: o.legs?.(lean < -80) ?? FLAT,
      };
    });
    /** Hands resting along the top of the bench, for when there is nothing to hold. */
    const ON_BENCH: Limb = { to: [-48, 44, 64], bend: [-1, -0.05, 0.1], open: true, fingers: [0, 88] };
    const padded = (b: Body): Solid => disc(crease(b), Z, 4.4, 30, 2);
    const loaded = (b: Body, size = 12): Solid[] => [...barbell(crease(b), { plate: size, half: 82 }), padded(b)];
    const VIEW: [number, number] = [-23, 13];
    return {
      'hip-thrust': ((): Move => {
        const lap: V3 = [13, 22, 0];
        const sat: Step = {
          say: 'Push a bench against a wall so it can\'t slide. Sit against it, legs out, and roll the padded bar over your legs into the crease of your hips.',
          hips: [-9, 10.5], lean: -25, nod: 26, arms: { to: [13, 22, 30], bend: [-0.4, -0.5, 1] },
          legs: { to: [74, 8, 12], bend: [0, 1, 0.12], toes: [165, 8] },
        };
        return {
          // From the feet's side, or the big plates hide the shins. From above, or the near one hides the body between the shoulders and the hips.
          view: [35, 30], arrows: ['hips'], rep: 1,
          steps: [sat, ...thrust({ say: [
            'Bend your knees, feet flat and hip-width apart. Rest your shoulder blades on the edge of the bench and hold the bar still with both hands.',
            'Push through your heels until shoulders, hips and knees are level, shins upright. Squeeze, then lower slowly until you are almost on the floor.',
          ] })],
          kit: (b, phase) => {
            // Rolled up the legs, from the lap to the crease, as the knees come up.
            const c = mix(lap, crease(b), Math.min(1, phase));
            return [...benchAcross(), ...barbell(c, { plate: 22, half: 82 }), disc(c, Z, 4.4, 30, 2)];
          },
          cue: 'Keep your chin tucked and your ribs down, so your backside does the work and not your lower back.',
          tips: ['Full-size plates let the bar roll over your legs, on and off', 'Feel it in the backs of your thighs? Move your feet closer', 'You should feel it in your backside, not your lower back'],
          breathe: 'Breathe out as you push your hips up, in as you lower them.',
        };
      })(),
      'db-hip-thrust': {
        view: VIEW, arrows: ['hips'],
        steps: thrust({ hands: 14, off: 17, say: [
          'Push a bench against a wall so it can\'t slide. Shoulder blades on its edge, feet flat, one dumbbell across the crease of your hips, a hand on each end.',
          'Push through your heels until shoulders, hips and knees are level. Squeeze your backside, then lower almost to the floor.',
        ] }),
        kit: b => [...benchAcross(), ...dumbbell(crease(b, 17), Z, 8)],
        cue: 'Stop when your body is level. Going higher only bends your lower back.',
        tips: ['Put a folded towel under the dumbbell', 'Chin tucked, eyes on your knees at the top', 'You should feel it in your backside, not your back'],
        breathe: 'Breathe out as you push your hips up, in as you lower them.',
      },
      'single-leg-hip-thrust': {
        view: VIEW, arrows: ['hips'],
        steps: thrust({
          armsAt: ON_BENCH,
          legs: up => ({ r: { to: foot(43, 7), bend: [0, 1, 0.05] }, l: up ? { upper: [152, 2], lower: [62, 2] } : { upper: [138, 2], lower: [48, 2] } }),
          say: [
            'Bench against a wall, shoulder blades on its edge, arms along the top. One foot flat on the floor, the other knee lifted and held there.',
            'Push through that one heel until your hips are level with your shoulders and knee. Lower slowly, finish the set, then swap.',
          ],
        }),
        kit: () => benchAcross(),
        cue: 'Keep both hips at the same height. The side with no foot down will try to drop.',
        tips: ['Shin upright at the top, foot under your knee', 'The lifted leg stays still, don\'t swing it', 'You should feel it in one side of your backside'],
        breathe: 'Breathe out as you push up through your heel, in as you lower.',
      },
      'band-hip-thrust': {
        view: VIEW, arrows: ['hips'],
        steps: thrust({ armsAt: ON_BENCH, say: [
          'Bench against a wall. Pin a band to the floor each side under heavy dumbbells. Shoulder blades on the bench, band across the crease of your hips.',
          'Push your hips up against the band until shoulders, hips and knees are level. Hold for a second, then lower slowly.',
        ] }),
        kit: b => {
          const c = (z: number): V3 => at(crease(b, 11), [Z, z]);
          return [
            ...benchAcross(), band([c(17), c(-17)], 6), band([[4, 5, 36], c(17.5)], 24), band([[4, 5, -36], c(-17.5)], -6),
            ...both(s => dumbbell([4, 9, 38 * s], [1, 0, 0], 9)),
          ];
        },
        cue: 'The band pulls hardest at the top, so that is where to squeeze and hold.',
        tips: ['Tug the band first to check it can\'t slip', 'Chin tucked, ribs down', 'You should feel it in your backside'],
        breathe: 'Breathe out as you push up against the band, in as you lower.',
      },
      'hip-thrust-machine': {
        view: VIEW, arrows: ['hips'],
        steps: thrust({ hands: 25, say: [
          'Start light. Sit with your shoulder blades on the back pad. Fasten the belt, or bring the padded bar down, across the crease of your hips. Feet flat, hip-width apart.',
          'Push through your heels until your hips are level with your shoulders and knees. Squeeze, then lower without letting it drop.',
        ] }),
        kit: b => {
          const c = crease(b, 14);
          return [
            pad([-33, 37, 0], [-52, 37, 0], 7, 52, [0, 1, 0], -20), post([-44, 33, 0], [-44, 3, 0], 3, -22),
            post([-62, 2.4, 0], [62, 2.4, 0], 2.4, -30), post([-58, 2.4, -34], [-58, 2.4, 34], 2.4, -24), post([60, 2.4, -26], [60, 2.4, 26], 2.4, -24),
            disc(c, Z, 5, 34, 2), rod(at(c, [Z, -34]), at(c, [Z, 34]), 1.5),
            ...both(s => [
              post([-44, 3, 33 * s], [-44, 22, 33 * s], 2.4, -6), post([-44, 22, 33 * s], at(c, [Z, 33 * s]), 2.2, 2),
              disc([-44, 22, 33 * s], Z, 4.6, 3, 2), disc(at(mix(c, [-44, 22, 0], 0.62), [Z, 40 * s]), Z, 11, 4, 3),
            ]),
          ];
        },
        cue: 'Move your feet until your shins are upright at the top. Too far out and the backs of your thighs take over.',
        tips: ['Chin tucked, back of your ribs on the pad', 'Safety levers? Push up to free them, and set them before you get out', 'You should feel it in your backside'],
        breathe: 'Breathe out as you push your hips up, in as you lower them.',
      },
      'smith-hip-thrust': {
        view: VIEW, arrows: ['hips'],
        steps: thrust({ x: 3, say: [
          'Put a bench behind the bar on rails. Shoulder blades on its edge, padded bar in the crease of your hips. Turn the bar to unhook it.',
          'Push through your heels until shoulders, hips and knees are level, shins upright. Lower slowly, and hook the bar when done.',
        ] }),
        kit: b => {
          const c: V3 = [3, crease(b)[1], 0];
          return [...benchAcross(), ...smithRails(3, 150).map(s => ({ ...s, bias: -80 })), ...barbell(c, { plate: 12, half: 82 }), disc(c, Z, 4.4, 30, 2)];
        },
        cue: 'Line the bench up so the bar sits in the crease of your hips, not on your stomach or thighs.',
        tips: ['Set the safety stops just below your lowest point', 'Stand the bench on a rubber mat so it can\'t slide back', 'You should feel it in your backside'],
        breathe: 'Breathe out as you push the bar up, in as you lower it.',
      },
      'b-stance-hip-thrust': {
        view: VIEW, arrows: ['hips'],
        steps: thrust({
          legs: () => ({ r: { to: foot(43, 9), bend: [0, 1, 0.05] }, l: { to: [68, 8, 13], toes: [118, 4], bend: [0, 1, 0.1] } }),
          say: [
            'Set up as for a hip thrust, bench against a wall. Slide one foot forward by a foot\'s length and rest it on its heel.',
            'Push through the flat foot until your hips are level with your shoulders and knee. Lower slowly, finish the set, then swap.',
          ],
        }),
        kit: b => [...benchAcross(), ...loaded(b)],
        cue: 'Nearly all the push comes from the foot that is flat. The other one only steadies you.',
        tips: ['Keep the bar level, both hips the same height', 'Shin of the working leg upright at the top', 'You should feel it on one side of your backside'],
        breathe: 'Breathe out as you push up through the flat foot, in as you lower.',
      },
      'kas-glute-bridge': {
        view: VIEW, arrows: ['hips'],
        steps: thrust({ from: UP, to: -73, say: [
          'Set up as for a hip thrust, bench against a wall, and push up to the top: shoulders, hips and knees level. Squeeze hard.',
          'Lower your hips only a hand\'s width, keeping the squeeze. Then push back up to level. When the set is done, lower all the way to the floor.',
        ] }),
        kit: b => [...benchAcross(), ...loaded(b)],
        cue: 'It is a much shorter movement than a hip thrust. If your hips get near the floor, you have gone too far.',
        tips: ['Your backside never relaxes until the set is over', 'Shins stay upright, chin stays tucked', 'You should feel a burn in your backside, not your thighs'],
        breathe: 'Short breaths: in as you dip down, out as you push back up.',
      },
    };
  })(),

  // Bridges: the same, with the shoulders on the floor.
  ...((): Record<string, Move> => {
    const bridge = (say: [string, string], up: number, legs: Limb, held?: number): Step[] => [-90, up].map((lean, i) => {
      const hips: XY = [-48.5 - 48.5 * sin(lean), 10.5 - 48.5 * cos(lean)];
      return {
        say: say[i], hips, lean, nod: -lean - 86,
        arms: held ? { to: [hips[0] + 13 * cos(lean), hips[1] - 13 * sin(lean), held], bend: [-0.6, -1, 0.6] }
          : { to: [6, 5, 31], bend: [0, -0.2, 1], open: true, fingers: [90, 8] },
        legs,
      };
    });
    const bent90: Limb = { to: foot(34, 11), bend: [0, 1, 0.08] };
    return {
      'glute-bridge': {
        view: [20, 12], arrows: ['hips'],
        steps: bridge([
          'Lie on your back, knees bent, feet flat and hip-width apart, heels near your backside. Arms by your sides, palms down.',
          'Push through your heels and lift your hips until you are straight from shoulders to knees. Squeeze, then lower slowly.',
        ], -116, bent90),
        cue: 'Lift with your backside. If your lower back arches, you have gone too high.',
        tips: ['Hold the top for a full second', 'Knees stay in line with your feet, not falling in or out', 'You should feel it in your backside'],
        breathe: 'Breathe out as you lift your hips, in as you lower them.',
      },
      'bb-glute-bridge': {
        view: [-32, 16], arrows: ['hips'],
        steps: bridge([
          'Sit down and roll a padded bar over your legs to the crease of your hips. Lie back, knees bent, feet flat, and hold it still.',
          'Push through your heels and lift the bar until you are straight from shoulders to knees. Squeeze, then lower slowly.',
        ], -116, bent90, 28),
        kit: b => {
          const c = at(b.hips, [b.low[1], 13]);
          return [...barbell(c, { plate: 22, half: 82 }), disc(c, Z, 4.4, 28, 2)];
        },
        cue: 'Your shoulders stay flat on the floor. That is what makes it a bridge and not a hip thrust.',
        tips: ['Full-size plates let the bar roll over your legs', 'Keep the bar level with both hands', 'You should feel it in your backside, not your back'],
        breathe: 'Breathe out as you lift the bar, in as you lower it.',
      },
      'frog-pump': {
        view: [72, 27], arrows: ['hips'],
        steps: bridge([
          'Lie on your back with the soles of your feet together, close to your backside. Let your knees fall out to the sides.',
          'Press the outsides of your feet into the floor and lift your hips. Squeeze, lower, and go again at a quick, steady pace.',
        ], -110, { to: [27, 6, 8.5], bend: [0.35, 0.5, 1], toes: [90, 0] }),
        cue: 'Keep your feet pressed together and your knees wide the whole time.',
        tips: ['Tuck your chin and keep your ribs down', 'Small lifts, high numbers', 'You should feel a burn in your backside'],
        breathe: 'Breathe out each time your hips lift, in as they come down.',
      },
    };
  })(),

  // Hip machines, cables and bands: the leg moves at the hip, the body stays still.
  ...((): Record<string, Move> => {
    /** Sitting with the knees `a` degrees apart and then `z`. */
    const seat = (a: number, z: number, say: [string, string]): Step[] => [a, z].map((o, i) => ({
      say: say[i], hips: [0, 56], lean: -14, curl: -2, nod: 8,
      arms: { to: [6, 58, 27], bend: [-1, -0.2, 0.5] },
      legs: { upper: [88, o], lower: [4, 2], toes: [90, o * 0.8] },
    }));
    /** Pads on one side of the thighs just above the knee: 1 outside, -1 inside. */
    const spread = (side: 1 | -1) => (b: Body): Solid[] => [
      pad([-14, 43.5, 0], [26, 43.5, 0], 6, 36), pad([-14, 50, 0], [-32, 116, 0], 7, 34, [1, 0.27, 0]),
      post([4, 40, 0], [4, 3, 0], 2.8, -8), post([-24, 84, 0], [-34, 3, 0], 2.4, -12), post([-40, 2.4, 0], [30, 2.4, 0], 2.4, -12),
      post([4, 2.4, -22], [4, 2.4, 22], 2.4, -8), post([-36, 2.4, -20], [-36, 2.4, 20], 2.4, -12),
      ...([[b.legR, 1], [b.legL, -1]] as const).flatMap(([l, s]) => {
        const along = unit(sub(l.b, l.a));
        const off: V3 = unit([-along[2] * s * side, 0, along[0] * s * side]);
        const p = at(l.b, [along, -9], [off, side > 0 ? 10.5 : 9]);
        return [
          pad(at(p, [along, -8]), at(p, [along, 9]), side > 0 ? 5 : 4.4, 15, off, side > 0 ? 4 : 0),
          post([6, 38, 14 * s], at(p, [[0, 1, 0], -7]), 1.8, -4),
          post([6, 53, 27 * s], [6, 40, 22 * s], 1.6, -2),
          pad([l.c[0] - 5, 5, l.c[2]], [l.c[0] + 17, 5, l.c[2]], 3, 12, [0, 1, 0], -6),
          post([l.c[0] + 4, 4, l.c[2]], [6, 14, 6 * s], 1.6, -10),
        ];
      }),
    ];
    /** A strap round the ankle. */
    const cuff = (b: Body, l: 'legR' | 'legL' = 'legR'): Solid => {
      const down = unit(sub(b[l].c, b[l].b));
      return disc(at(b[l].c, [down, -4]), down, 5, 4.5, 3);
    };
    /** A quarter squat with the feet anywhere: ankles as [forward, up, right]. */
    const low = (say: string | undefined, [x, y, z]: V3, r: V3, l: V3): Step => ({
      say, hips: [x, y, z], ...strong(24),
      arms: {
        r: { to: [x + 36, y + 32, z + 4], bend: [-0.3, -1, 0.8] },
        l: { to: [x + 35, y + 30, -(z - 5)], bend: [-0.3, -1, 0.8] },
      },
      legs: { r: { to: r, toes: [90, 4], bend: [1, 0.3, 0.25] }, l: { to: [l[0], l[1], -l[2]], toes: [90, 4], bend: [1, 0.3, 0.25] } },
    });
    /** A loop band round both legs just above the knees; `near` is the side of it seen, 1 the front. */
    const loopBand = (near: 1 | -1) => (b: Body): Solid[] => {
      const p = (l: Body['legR'], x: number, z: number): V3 => at(mix(l.b, l.a, 0.2), [[1, 0, 0], x], [Z, z]);
      return [
        band([p(b.legR, 0, 7), p(b.legR, 6.6, 3), p(b.legL, 6.6, -3), p(b.legL, 0, -7)], 16 * near),
        band([p(b.legR, 0, 7), p(b.legR, -6, 3), p(b.legL, -6, -3), p(b.legL, 0, -7)], -16 * near),
      ];
    };
    return {
      'hip-abduction': {
        view: [62, 26], arrows: ['knees'],
        steps: seat(4, 34, [
          'Use the lever by the seat to bring the pads close together. Sit right back, pads on the outsides of your thighs, just above your knees.',
          'Push your knees apart as wide as you comfortably can. Hold for a second, then let them come back slowly.',
        ]),
        kit: spread(1),
        cue: 'Don\'t let the weight slam your legs shut. Resist it all the way in.',
        tips: ['Push with your knees, not your feet', 'Keep your back against the pad', 'You should feel it on the outsides of your hips'],
        breathe: 'Breathe out as you push your knees apart, in as they come back.',
      },
      'hip-adduction': {
        view: [79, 15], arrows: ['knees'],
        steps: seat(36, 6, [
          'Use the lever by the seat to set how wide you start, only as far as feels easy. Sit right back, pads on the insides of your thighs.',
          'Squeeze your knees together until the pads nearly touch. Hold for a second, then let them open slowly.',
        ]),
        kit: spread(-1),
        cue: 'Open slowly. Don\'t let the weight throw your legs apart.',
        tips: ['Press evenly with both legs', 'Sit tall, back against the pad', 'You should feel it along your inner thighs'],
        breathe: 'Breathe out as you squeeze your knees together, in as they open.',
      },
      'cable-glute-kickback': {
        view: [-22, 9], arrows: ['feet'],
        steps: ([[22, -34, 'Slide the pulley to the bottom and strap one ankle to it. Face the machine, hold the frame and lean forward a little, knees slightly bent.'],
          [-36, -42, 'Sweep that leg straight back until you feel your backside squeeze. Bring it back slowly, finish the set, then swap.'],
        ] as [number, number, string][]).map(([thigh, shin, say]) => ({
          say, hips: [-5, 91.5], ...strong(28), arms: { to: [57, 112, 10], bend: [-0.2, -1, 0.5] },
          legs: { r: { upper: [thigh, 1], lower: [shin, 1], toes: [shin + 86] }, l: { to: foot(0, 8) } },
        })),
        kit: b => {
          const hand = at(b.legR.c, [unit(sub([62, 12, 6], b.legR.c)), 5]);
          return [...tower(62, 12, 6, 160), rod([57, 112, -14], [57, 112, 16], 1.6), post([57, 112, 6], [62, 112, 6], 1.8, -4), wire([pulley(62, 12, 6, hand), hand]), cuff(b)];
        },
        cue: 'Only the leg moves. If your lower back arches, you have kicked too far.',
        tips: ['Keep a small bend in the standing knee', 'Hips stay square to the machine', 'You should feel it in your backside, not your lower back'],
        breathe: 'Breathe out as you sweep the leg back, in as you bring it in again.',
      },
      'machine-glute-kickback': {
        view: [-22, 9], line: 'back', arrows: ['feet'],
        steps: ([[52, -34, 'Set the pad so your chest rests on it as you lean forward. Hold the handles, one foot on the step, the other flat on the plate, knee bent.'],
          [-26, -36, 'Push the plate back and up through your heel until your leg is nearly straight. Return slowly, then swap legs after the set.'],
        ] as [number, number, string][]).map(([thigh, shin, say]) => ({
          say, hips: [-14, 98], ...strong(52), arms: { to: [52, 108, 16], bend: [0.1, -1, 0.2] },
          legs: { r: { upper: [thigh, 1], lower: [shin, 1], toes: [shin + 90] }, l: { to: foot(0, 11, 10) } },
        })),
        kit: b => {
          const down = unit(sub(b.legR.c, b.legR.b));
          const fwd: V3 = [-down[1], down[0], 0];
          const sole = at(b.legR.c, [down, 9.5]);
          const hub: V3 = [-34, 106, 1];
          return [
            step(6, 10, 38, 20, -12, -10),
            // Chest pad and handles on their post.
            pad([14, 102, 0], [34, 122, 0], 6, 24, [-0.7, 0.7, 0], -6), post([28, 110, 0], [44, 90, 0], 2.4, -10), post([44, 2, 0], [44, 110, 0], 3, -10),
            post([44, 106, 0], [54, 106, 0], 2, -8), ...both(s => [rod([52, 101, 16 * s], [52, 115, 16 * s], 1.6), post([52, 106, 0], [52, 106, 16 * s], 1.6, -8)]),
            // The plate on its swinging arm.
            pad(at(sole, [fwd, -8]), at(sole, [fwd, 20]), 3, 17, mul(down, -1), -2),
            post(hub, at(sole, [fwd, 0], [Z, -9]), 2.2, -8), disc(hub, Z, 5, 4, -6), post([-34, 106, -8], [-46, 3, -26], 2.4, -20),
            post([-50, 2.4, -26], [54, 2.4, -26], 2.4, -20), post([44, 2.4, -26], [44, 2.4, 24], 2.4, -14),
          ];
        },
        cue: 'Stop before your lower back starts to arch. Going further is your back working, not your backside.',
        tips: ['Chest stays on the pad', 'Keep both hips facing down, don\'t twist open', 'You should feel it in your backside'],
        breathe: 'Breathe out as you push the plate back, in as you let it return.',
      },
      'cable-hip-abduction': {
        view: [62, 9], arrows: ['feet'],
        steps: ([[3, 0, 'Slide the pulley to the bottom. Stand side-on, strap on the ankle furthest from the machine, and hold the frame with your near hand.'],
          [35, 33, 'Lift the strapped leg straight out to the side, toes facing forward. Lower it slowly, finish the set, then turn round and swap.'],
        ] as [number, number, string][]).map(([thigh, shin, say]) => ({
          say, hips: [-1, 92, -4], lean: 3, curl: -5, nod: 3,
          arms: { r: { to: [4, 105, 17], bend: [-0.6, 0.1, 1] }, l: { to: [6, 112, 66], bend: [-0.3, -1, 0.4] } },
          legs: { r: { upper: [4, thigh], lower: [3, shin], toes: [90, 4] }, l: { to: foot(0, 9), bend: [1, 0, 0] } },
        })),
        kit: b => {
          const from: V3 = [10, 13, -72];
          const clip = at(b.legR.c, [unit(sub(from, b.legR.c)), 5]);
          return [
            post([6, 2, -74], [6, 160, -74], 3, -8), post([-14, 2.4, -74], [26, 2.4, -74], 2.2, -8), post([6, 2.4, -88], [6, 2.4, -60], 2.2, -8),
            disc(from, [1, 0, 0], 4.5, 3, 1), wire([at(from, [unit(sub(clip, from)), 4.5]), clip]), rod([6, 102, -68], [6, 122, -68], 1.6), cuff(b),
          ];
        },
        cue: 'Stay upright. If you lean away to get the leg higher, your side does the work instead.',
        tips: ['Lead with your heel, toes don\'t turn up', 'Small and controlled beats high and swinging', 'You should feel it on the outside of your hip'],
        breathe: 'Breathe out as you lift the leg to the side, in as you lower it.',
      },
      'band-lateral-walk': {
        view: [-64, 10], arrows: ['feet'],
        steps: [
          low('Loop a band round both legs just above your knees. Bend your knees a little, hips back, feet hip-width so the band is tight.', [-10, 80, 0], [0, 8, 13], [0, 8, -13]),
          low(undefined, [-10, 80, 6], [0, 13, 28], [0, 8, -13]),
          low('Stay low and take a wide step out to the side, pushing your knee out against the band.', [-10, 80, 15], [0, 8, 42], [0, 8, -13]),
          low(undefined, [-10, 80, 24], [0, 8, 42], [0, 13, 4]),
          low('Bring the other foot in slowly, but only to hip width. Keep stepping that way, then come back the other way.', [-10, 80, 29], [0, 8, 42], [0, 8, 16]),
        ],
        kit: loopBand(-1),
        cue: 'The band never goes slack. Your feet never come right together.',
        tips: ['Stay at the same height, don\'t bob up and down', 'Toes point forward, knees out over them', 'You should feel it on the outsides of your hips'],
        breathe: 'Breathe out on each step to the side, in as the other foot follows.',
      },
      'monster-walk': {
        view: [42, 12], arrows: ['feet'],
        steps: [
          low('Loop a band round both legs just above your knees. Feet wider than your hips, knees a little bent, chest up.', [-10, 80, 0], [0, 8, 21], [0, 8, -21]),
          low(undefined, [0, 80, -3], [18, 14, 22], [0, 8, -21]),
          low('Step one foot forward and out, keeping your feet wide so the band stays tight.', [8, 79, 0], [36, 8, 23], [0, 8, -21]),
          low(undefined, [26, 80, 3], [36, 8, 23], [36, 14, -22]),
          low('Step the other foot past it, just as wide. Carry on forwards, then walk back the same way.', [44, 79, 0], [36, 8, 23], [72, 8, -23]),
        ],
        kit: loopBand(1),
        cue: 'Walk as if you are straddling a wide line on the floor. Knees push out the whole time.',
        tips: ['Stay low, with your weight in the middle of your feet', 'Don\'t rock from side to side', 'You should feel it on the outsides of your hips'],
        breathe: 'Breathe steadily all the way. Don\'t hold your breath as you step.',
      },
    };
  })(),
};
