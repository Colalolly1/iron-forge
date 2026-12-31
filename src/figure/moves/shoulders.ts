// Overhead presses, raises, shoulder rotations, and standing, kneeling and cable work for the waist.

import { Body, Chain, Limb, Pose, solve } from '../body';
import {
  ball, band, barbell, BarOptions, bench, block, disc, dumbbell, kettlebell, pad, post, pulley, rod, ropeTo,
  smithRails, Solid, stirrup, tiltBench, tower, wire,
} from '../kit';
import { foot, heelUp, Move, Step } from '../move';
import { arc, at, cross, mix3, mul, rad, square, sub, unit, V3 } from '../vec';

// ─── Putting hands in the right place ───────────────────────────────────────

const X: V3 = [1, 0, 0];
const Y: V3 = [0, 1, 0];
const Z: V3 = [0, 0, 1];

type Base = Omit<Step, 'arms'>;

const bare = (p: Base): Body => solve({ ...p, arms: {} } as Pose);

/** Both hands placed from the shoulders: forward, up and out of each shoulder joint. */
function hold(p: Base, [f, u, o]: V3, bend: V3 = [0.3, -1, 0.3]): Step {
  const s = bare(p).armR.a;
  return { ...p, arms: { to: [s[0] + f, s[1] + u, s[2] + o], bend } };
}

/** Both hands at a place in the room, the same distance out each side. */
const hands = (p: Base, to: V3, bend: V3): Step => ({ ...p, arms: { to, bend } });

/** One hand at a place in the room, for either side. `to` in a limb is mirrored for the left; this isn't. */
const spot = (p: V3, side: 1 | -1, bend: V3, more: Limb = {}): Limb => ({ ...more, to: [p[0], p[1], p[2] * side], bend });

/** Both hands on one thing at p, `gap` either way along `across`. */
const both = (p: V3, gap: number, bendR: V3, bendL: V3 = bendR, across: V3 = Z) => ({
  r: spot(at(p, [across, gap]), 1, bendR), l: spot(at(p, [across, -gap]), -1, bendL),
});

/** An arm lifted `up` from hanging, `fwd` degrees in front of straight out to the side. */
function lift(up: number, fwd = 0): [number, number] {
  const v: V3 = [Math.sin(rad(up)) * Math.sin(rad(fwd)), -Math.cos(rad(up)), Math.sin(rad(up)) * Math.cos(rad(fwd))];
  return [(Math.atan2(v[0], -v[1]) * 180) / Math.PI, (Math.asin(Math.max(-1, Math.min(1, v[2]))) * 180) / Math.PI];
}

/** A hand resting on the hip, elbow out. */
const ON_HIP: Limb = { to: [1, 98, 20], bend: [-0.5, 0, 1] };
/** The free arm held a little out from the side for balance. */
const FREE: Limb = { upper: [2, 20], lower: [6, 24] };

const forearm = (a: Chain): V3 => unit(sub(a.c, a.b));
const mirror = (v: V3): V3 => [v[0], v[1], -v[2]];

// ─── Equipment held in the hands ────────────────────────────────────────────

/** Something that turns as the lift goes: its direction at each step, and between them. */
const turning = (ways: V3[], phase: number): V3 => {
  const i = Math.floor(phase + 1e-6);
  return arc(unit(ways[i % ways.length]), unit(ways[(i + 1) % ways.length]), phase - i);
};

/** One dumbbell, handle square to the forearm. `way`: Z for palms front or back, X for palms in or down. */
const oneBell = (a: Chain, way: V3, size = 6.5) => dumbbell(a.c, square(way, forearm(a), X), size);
const bells = (b: Body, way: V3, size = 6.5): Solid[] => [...oneBell(b.armR, way, size), ...oneBell(b.armL, mirror(way), size)];

/** Which sign of `side` bends the figure to its right, asked of the engine itself. */
const RIGHT = bare({ hips: [0, 92], side: 20, legs: {} }).neck[2] > 0 ? 1 : -1;

/** Thumbs up: the handle runs forward when the arm hangs and upright when it is level. */
const THUMBS_UP: V3 = [0.12, 1, 0];

// ─── Overhead presses ───────────────────────────────────────────────────────

/** Bar on the front of the shoulders, forearms upright, seen from the shoulder joint. */
const RACK: V3 = [10.2, 6, 8];
const RACK_BEND: V3 = [0.4, -0.9, 0.14];
const STRAIGHT: V3 = [0.1, -0.2, 1];

/** Tall, ribs over hips, a proud chest. */
const TALL: Base = { hips: [0, 92.5], lean: 1, curl: -4, nod: 3, legs: { to: foot(0, 11) } };
/** The same with the hips a touch forward, so the face is out of the bar's way. */
const READY: Base = { hips: [2, 92.2], lean: -3, curl: -5, nod: 4, legs: { to: foot(0, 11) } };

/** An upright bench, and sitting on it. */
const UPRIGHT = () => tiltBench(82, { hinge: [-10, 45, 0], back: 62 });
const SEATED: Base = { hips: [1, 54.5], lean: -7, curl: -3, nod: 5, legs: { to: foot(40, 17), bend: [0.5, 1, 0.2] } };


/** Kettlebell lying on the outside of the forearm at the shoulder, on the back of it overhead. */
const RACKED: V3 = [0.15, -0.5, 0.85];
const LOCKED: V3 = [-0.6, -0.5, 0.65];

// ─── Getting the weight up to the shoulders, once, before the first rep ─────

/** How far the figure walks back from the rack. */
const AWAY = 60;

/** The two posts of a rack, with hooks just under a bar resting at `bar`. */
const hooks = ([x, y]: V3): Solid[] => [1, -1].flatMap(s => [
  post([x + 9, 0, 50 * s], [x + 9, 172, 50 * s], 2.4, -2), post([x - 12, 2.4, 50 * s], [x + 26, 2.4, 50 * s], 2.2, -4),
  rod([x + 9, y - 3, 50 * s], [x - 3, y - 3, 50 * s], 1.6), rod([x - 3, y - 3.6, 50 * s], [x - 3, y + 3, 50 * s], 1.6),
]);

/** Under the bar at the rack with bent knees, then stood up with it. Feet are `out` from the middle. */
const fromRack = (say: string, stand: Omit<Base, 'legs'>, out: number, place: V3, bend: V3): Step[] => {
  const [x, y] = stand.hips;
  return [
    { say, ...hold({ ...stand, hips: [x + AWAY - 1, 81], legs: { to: foot(AWAY, out), bend: [1, 0.2, 0.35] } }, place, bend) },
    hold({ ...stand, hips: [x + AWAY, y], legs: { to: foot(AWAY, out) } }, place, bend),
  ];
};

/** The rack the first step takes its bar from, and the bar. */
const rackAndBar = (first: Step, bar: BarOptions) => {
  const posts = hooks(solve(first).grip);
  return (b: Body): Solid[] => [...posts, ...barbell(b.grip, { half: 86, ...bar })];
};

/** Feet either side of something on the floor, back flat, knees bent. */
const OVER_IT: Base = { hips: [-25, 44], lean: 57, curl: -6, nod: -16, legs: { to: foot(0, 20), bend: [1, 0.5, 0.5] } };

/** One bell brought up in both hands: off the floor, then to the right shoulder. */
const inBothHands = (say: string, held: Limb): Step[] => [
  { say, ...OVER_IT, arms: { to: [8, 23, 3], bend: [-0.4, 0.2, 1] } },
  { ...TALL, arms: { r: held, l: { to: [20, 130, -13], bend: [0.2, -1, 0.5] } } },
];

/** Sat with a dumbbell on end on each thigh, then the first one helped up by its knee. */
const kickUp = (say: string, top: Step): Step[] => {
  const thigh: Limb = { to: [25, 75, 20], bend: [-1, -0.4, 0.6] };
  return [
    { say, ...SEATED, lean: -2, arms: thigh },
    { ...SEATED, legs: { r: { upper: [118, 8], lower: [24, 6] }, l: SEATED.legs as Limb }, arms: { r: top.arms as Limb, l: thigh } },
  ];
};
/** Their dumbbells: `ways` from the start of the first rep, on end before that. */
const kicked = (ways: V3[]) => (b: Body, phase: number): Solid[] => [
  ...UPRIGHT(),
  ...oneBell(b.armR, turning([Y, ways[0], ...ways], phase)),
  ...oneBell(b.armL, mirror(turning([Y, Y, ...ways], phase))),
];

/** Up from the shoulders with a push from the legs, and caught again on soft knees. */
function pushPress(o: Pick<Move, 'kit' | 'cue' | 'tips' | 'breathe'> & {
  before: (stand: Omit<Base, 'legs'>, at: V3, bend: V3) => Step[];
  at: V3; bend: V3; top: V3; says: [string, string, string, string, string]; view: Move['view'];
}): Move {
  const up: Omit<Base, 'legs'> = { hips: [1.5, 92], lean: -2, curl: -5, nod: 4 };
  const flat = { to: foot(0, 11) };
  const soft = { ...flat, bend: [1, 0.2, 0.35] as V3 };
  const before = o.before(up, o.at, o.bend);
  return {
    view: o.view,
    loop: 'round',
    rep: before.length,
    steps: [
      ...before,
      { say: o.says[0], ...hold({ ...up, legs: flat }, o.at, o.bend) },
      { say: o.says[1], ...hold({ ...up, hips: [0.5, 80], legs: soft }, o.at, o.bend) },
      {
        say: o.says[2],
        ...hold({ ...up, hips: [2.5, 98], nod: -4, legs: { r: heelUp(0, 11, 22), l: heelUp(0, 11, 22) } }, [o.at[0], 26, o.at[2]], [0.3, -0.8, 0.4]),
      },
      { say: o.says[3], ...hold(TALL, o.top, STRAIGHT) },
      hold({ ...up, nod: -8, legs: flat }, [o.at[0], 28, o.at[2]], [0.3, -0.8, 0.4]),
      { say: o.says[4], ...hold({ ...up, hips: [0.8, 86], legs: soft }, o.at, o.bend) },
    ],
    kit: o.kit,
    cue: o.cue,
    tips: o.tips,
    breathe: o.breathe,
  };
}

const PRESSES: Record<string, Move> = {
  ohp: (() => {
    const { legs: _, ...stand } = READY;
    const before = fromRack(
      'Set the bar on a rack’s hooks at upper chest height. Get under it with bent knees, bar on the front of your shoulders, hands just outside them, palms forward.',
      stand, 11, RACK, RACK_BEND);
    return {
      view: 32,
      rep: 2,
      steps: [
        ...before,
        {
          say: 'Stand up with it and take two small steps back. Feet hip width, forearms upright under the bar, backside squeezed tight.',
          ...hold(READY, RACK, RACK_BEND),
        },
        {
          say: 'Pull your chin back out of the way and push the bar straight up, close past your face.',
          ...hold({ ...READY, nod: -8 }, [10, 28, 7.5], [0.3, -0.9, 0.35]),
        },
        {
          say: 'Finish with straight arms, bar over the middle of your feet, head between your arms. Lower it the same way. After your last rep, walk it back on to the hooks.',
          ...hold(TALL, [4, 57, 7], STRAIGHT),
        },
      ],
      kit: rackAndBar(before[0], { plate: 18 }),
      cue: 'The bar goes in a straight line. Your head moves out of its way, not the bar round your head.',
      tips: ['Keep your ribs down, no leaning back', 'Knees straight, no push from your legs', 'You should feel it in your shoulders and the backs of your arms'],
      breathe: 'Breathe in with the bar at your shoulders, out as you push it up.',
    };
  })(),
  'behind-neck-press': (() => {
    const { legs: _, ...tall } = TALL;
    const stand = { ...tall, lean: 3, nod: 6 };
    const place: V3 = [-11, 5, 19];
    const bend: V3 = [0, -1, 0.25];
    const before = fromRack(
      'Set the bar on a rack’s hooks at shoulder height. Duck under with bent knees so it sits across the top of your back, not your neck. Hands wide, palms forward.',
      stand, 12, place, bend);
    return {
      view: 26,
      rep: 3,
      steps: [
        ...before,
        {
          say: 'Stand up with it and take two small steps back. Point your elbows straight down under the bar and look straight ahead.',
          ...hold({ ...stand, legs: { to: foot(0, 12) } }, place, bend),
        },
        {
          say: 'Push straight up behind your head until your arms are straight.',
          ...hold({ ...stand, legs: { to: foot(0, 12) } }, [-5, 54.5, 18], [0, -0.3, 1]),
        },
        {
          say: 'Lower slowly until the bar is level with your ears, then push up again. After your last rep, lower it to your upper back and walk it back on to the hooks.',
          ...hold({ ...stand, legs: { to: foot(0, 12) } }, [-12, 18, 19], [0, -1, 0.4]),
        },
      ],
      kit: rackAndBar(before[0], { plate: 14 }),
      cue: 'Go light, and only as low as your shoulders let you without pushing your head forward.',
      tips: ['Arms won’t go up by your ears? Do the Overhead Press instead', 'Stop if the front of your shoulder pinches', 'You should feel it in your shoulders, not your neck'],
      breathe: 'Breathe in as you lower the bar behind your head, out as you push it up.',
    };
  })(),
  'db-shoulder-press': (() => {
    const start = hold(SEATED, [11, 23, 24.5], [0.4, -1, 0.9]);
    return {
      view: 48,
      rep: 2,
      steps: [
        ...kickUp('Set the bench back nearly upright and sit right back against it, feet flat, with a dumbbell stood on end on each thigh.', start),
        {
          say: 'Lift one knee at a time to help each dumbbell up to the height of your ears. Palms face forward, wrists straight above your elbows.',
          ...start,
        },
        {
          say: 'Push up until your arms are straight and the dumbbells are over your shoulders. Lower them to your ears. After your last rep, bring them down to your thighs.',
          ...hold(SEATED, [2, 57.3, 5], STRAIGHT),
        },
      ],
      kit: kicked([Z, Z]),
      cue: 'Keep your elbows slightly in front of you, not pulled back in line with your ears.',
      tips: ['Keep your back on the pad and your feet flat', 'Keep your forearms upright the whole way', 'You should feel it in the front of your shoulders'],
      breathe: 'Breathe out as you push the dumbbells up, in as you lower them.',
    };
  })(),
  'single-arm-db-press': {
    view: 42,
    rep: 2,
    steps: [
      {
        say: 'Hold one dumbbell in front of your thighs with a hand round each end. Stand tall, feet hip width.',
        ...TALL, arms: both([15, 86, 0], 10, [-0.4, -0.2, 1]),
      },
      { ...TALL, arms: { r: { to: [12, 151, 24], bend: [0.4, -0.9, 0.3] }, l: { to: [22, 147, -16], bend: [0.3, -1, 0.4] } } },
      {
        say: 'Bring it up to one shoulder with both hands, then put your free hand on your hip. Palm faces your head, elbow just in front of you.',
        ...TALL,
        arms: { r: { to: [10, 151, 27], bend: [0.4, -0.9, 0.3] }, l: ON_HIP },
      },
      {
        say: 'Push it straight up until your arm is straight beside your ear. Lower it slowly to your shoulder. Do all your reps, then swap arms.',
        ...TALL,
        arms: { r: { to: [1, 198, 20], bend: [0.2, -0.2, 1] }, l: ON_HIP },
      },
    ],
    // Between both hands to begin with, then in the right.
    kit: (b, phase) => (phase < 0.3 ? dumbbell(b.grip, Z) : oneBell(b.armR, turning([Z, X, X, X], phase))),
    cue: 'Do not lean away from the weight. Your shoulders stay level over your hips.',
    tips: ['Squeeze your backside to hold yourself still', 'Finish with your arm close to your ear', 'You should feel your shoulder push and your waist hold'],
    breathe: 'Breathe out as you push up, in as the dumbbell comes back to your shoulder.',
  },
  'arnold-press': (() => {
    const start = hold(SEATED, [20, 9, -7], [0.7, -1, 0.1]);
    return {
      view: 46,
      rep: 2,
      steps: [
        ...kickUp('Set the bench back nearly upright and sit right back against it, feet flat, with a dumbbell stood on end on each thigh.', start),
        {
          say: 'Lift one knee at a time to help the dumbbells up in front of your chin, palms facing you, elbows in front of your ribs.',
          ...start,
        },
        {
          say: 'As you push up, open your elbows out to the sides and let your palms turn inwards.',
          ...hold(SEATED, [12, 25, 20], [0.3, -0.8, 1]),
        },
        {
          say: 'Keep turning so your palms face forward as your arms get straight. Turn back on the way down. After your last rep, bring them down to your thighs.',
          ...hold(SEATED, [2, 57.3, 5], STRAIGHT),
        },
      ],
      // The palms go from facing back, through facing each other, to facing front.
      kit: kicked([[0, 0, -1], X, Z]),
      cue: 'Turning and pushing happen together, all the way up. It is not a turn and then a press.',
      tips: ['Start with your little fingers side by side', 'Keep your back on the pad', 'You should feel it in the front of your shoulders'],
      breathe: 'Breathe out as you turn and push up, in as you turn back down.',
    };
  })(),
  'push-press': (() => {
    const say = 'Set the bar on a rack’s hooks at upper chest height. Get under it with bent knees, bar on the front of your shoulders, hands just outside them, palms forward.';
    const before = (stand: Omit<Base, 'legs'>, place: V3, bend: V3) => fromRack(say, stand, 11, place, bend);
    return pushPress({
      before, at: RACK, bend: RACK_BEND, top: [4, 57, 7], view: 32,
      says: [
        'Stand up with it and take two small steps back. Feet hip width, weight in the middle of your feet.',
        'Dip straight down a hand’s width by bending your knees. Chest stays up, heels stay down.',
        'Pull your chin back and drive your legs straight without a pause. That push throws the bar up off your shoulders, close past your face.',
        'Finish the push with your arms until they are straight, head through between them.',
        'Lower it back to your shoulders, bending your knees to soften the landing. After your last rep, walk it back on to the hooks.',
      ],
      kit: rackAndBar(before({ hips: [1.5, 92], lean: -2, curl: -5, nod: 4 }, RACK, RACK_BEND)[0], { plate: 18 }),
      cue: 'Dip straight down, like sliding down a wall. If your chest tips forward, so does the bar.',
      tips: ['Keep the bar on your shoulders until your legs are straight', 'Make the dip short and the drive fast', 'You should feel your legs start it and your shoulders finish'],
      breathe: 'Breathe in before you dip, out as you push the bar over your head.',
    });
  })(),
  'seated-bb-press': (() => {
    const racked: Step = {
      say: 'Put an upright bench in a rack, hooks at chin height. Sit right back, feet flat, and hold the bar just outside your shoulders, palms forward.',
      ...hold(SEATED, [26, 11, 8], [0.2, -1, 0.3]),
    };
    return {
      view: [66, 14],
      rep: 1,
      steps: [
        racked,
        {
          say: 'Lift the bar off the hooks and bring it to the top of your chest, forearms upright under it.',
          ...hold(SEATED, [11, 6, 8], RACK_BEND),
        },
        {
          say: 'Push it up close past your face until your arms are straight over your shoulders. Lower it to your upper chest. After your last rep, put it back on the hooks.',
          ...hold(SEATED, [5, 57, 7], STRAIGHT),
        },
      ],
      kit: b => [...UPRIGHT(), ...rackAndBar(racked, { plate: 17 })(b)],
      cue: 'Bring the bar right down to the top of your chest each time, not just to your forehead.',
      tips: ['Set the rack’s safety bars just below your collarbones', 'Keep your bottom and upper back on the bench', 'You should feel it in the front of your shoulders'],
      breathe: 'Breathe in as you lower the bar to your chest, out as you push it up.',
    };
  })(),
  'z-press': (() => {
    const sit: Base = { hips: [0, 10], lean: 0, curl: -4, nod: 2, legs: { to: [77, 6, 40], toes: [172, 12], bend: [0, 1, 0] } };
    const racked: Step = {
      say: 'Set a rack’s hooks at the height your shoulders are when you sit on the floor. Sit facing it, legs straight and apart, and hold the bar, palms forward.',
      ...hold({ ...sit, lean: 3 }, [27, 9, 8], [0.2, -1, 0.3]),
    };
    return {
      view: [70, 32],
      rep: 1,
      steps: [
        racked,
        { say: 'Lift the bar off and rest it on the front of your shoulders, forearms upright. Nothing behind you to lean on.', ...hold(sit, RACK, RACK_BEND) },
        {
          say: 'Sit tall and push the bar up until your arms are straight over your head. Lower it slowly without rocking back. After your last rep, put it back on the hooks.',
          ...hold({ ...sit, lean: 3, nod: 4 }, [3, 57, 7], STRAIGHT),
        },
      ],
      kit: rackAndBar(racked, { plate: 15 }),
      cue: 'Your legs cannot help and nothing holds your back up, so use far less than you would standing.',
      tips: ['Set the rack’s safety bars just below your collarbones', 'Back rounding? Bend your knees a little or sit on a low pad', 'You should feel your shoulders push and your belly hold'],
      breathe: 'Sit tall and breathe in at the bottom, then out as you push up.',
    };
  })(),
  'db-push-press': pushPress({
    before: stand => [
      { say: 'Stand with a dumbbell at each side, feet hip width, palms facing in.', ...TALL, arms: { upper: [2, 7], lower: [8, 5] } },
      { ...stand, hips: [0.5, 87], legs: { to: foot(0, 11), bend: [1, 0.2, 0.35] }, arms: { upper: [14, 6], lower: [92, 3] } },
    ],
    at: [10, 9, 8], bend: [0.4, -0.9, 0.3], top: [1, 57.4, 4], view: 44,
    says: [
      'Bend your knees a little and stand up as you curl them on to your shoulders. Palms face each other, elbows just in front of your ribs.',
      'Bend your knees and dip straight down a hand’s width. Keep your chest up and your heels on the floor.',
      'Push hard through the floor so your legs straighten and the dumbbells jump off your shoulders.',
      'Push them the rest of the way with your arms until they are straight over your shoulders.',
      'Bring them back to your shoulders, bending your knees to soften the landing. Stand up tall before the next one. After your last rep, lower them to your sides.',
    ],
    // Palms in all the way up to the shoulders, so the handles turn with the forearms.
    kit: (b, phase) => bells(b, phase < 2 ? turning([X, Y, [-1, 0, 0]], phase) : X),
    cue: 'Your legs start the lift and your arms finish it. The dip is short and quick.',
    tips: ['Dip with your knees, do not bend forward', 'Keep your ribs down as your arms get straight', 'You should feel it in your thighs, then your shoulders'],
    breathe: 'Breathe in before you bend your knees, out as the dumbbells go up.',
  }),
  'viking-press': {
    view: 34,
    rep: 1,
    steps: [
      {
        say: 'Stand close, facing the machine, feet shoulder width. Bend your knees to get under the handles and hold them, palms facing each other.',
        ...hold({ hips: [-1, 80], lean: 3, curl: -5, nod: 0, legs: { to: foot(0, 14), bend: [1, 0.2, 0.35] } }, [15, 3, 8], [0.3, -1, 0.2]),
      },
      {
        say: 'Stand up with them at your shoulders, elbows under your hands.',
        ...hold({ hips: [1, 91.5], lean: 0, curl: -5, nod: 4, legs: { to: foot(0, 14) } }, [14, 4, 8], [0.3, -1, 0.2]),
      },
      {
        say: 'Push up, and a little forward with the handles, until your arms are straight. Bring them back to your shoulders. After your last rep, bend your knees to set them down.',
        ...hold({ hips: [-1, 92], lean: 9, curl: -5, nod: 0, legs: { to: foot(0, 14) } }, [19, 52.5, 8], [0.4, -0.3, 1]),
      },
    ],
    kit: b => viking(b),
    cue: 'Squeeze your backside and keep your ribs down, so your lower back does not bend to help.',
    tips: ['The handles swing forward as they rise, so lean in with them', 'Push your head through at the top', 'You should feel it in your shoulders and backs of your arms'],
    breathe: 'Breathe out as you push the handles up, in as you bring them down.',
  },
  'landmine-shoulder-press': (() => {
    const legs = { r: { to: foot(-22, 10), toes: [90, 12] as [number, number] }, l: { to: foot(14, 10) } };
    return {
      view: 34,
      rep: 2,
      steps: [
        {
          say: 'Wedge one end of a bar in a corner or a floor holder, weight on the other end. Bend your knees, back flat, and hold that end in both hands.',
          hips: [-18, 45], lean: 58, curl: -6, nod: -16, legs: { to: foot(4, 16), bend: [1, 0.5, 0.5] },
          arms: both([37, 20, 0], 4, [-0.3, 0, 1]),
        },
        {
          hips: [-2, 90], lean: 6, curl: -5, nod: 2, legs,
          arms: { r: { to: [16, 143, 19], bend: [0.1, -1, 0.15] }, l: { to: [23, 137, -14], bend: [0.2, -1, 0.5] } },
        },
        {
          say: 'Stand up and bring it to one shoulder with both hands, then let go with the other. Step that side’s foot back.',
          hips: [-2, 90], lean: 6, curl: -5, nod: 2, legs,
          arms: { r: { to: [16, 143, 19], bend: [0.1, -1, 0.15] }, l: FREE },
        },
        {
          say: 'Push up and forward until your arm is straight, leaning into it a little. Bring it back to your shoulder. Do all your reps, then swap arms.',
          hips: [0.5, 90.5], lean: 14, curl: -5, nod: -2, legs,
          arms: { r: { to: [51, 178, 15], bend: [0.3, -0.7, 0.6] }, l: FREE },
        },
      ],
      kit: b => landmine(b.armR.c, [180, 6, 6]),
      cue: 'The bar moves up and away from you in an arc. Reach at the top so your shoulder goes with it.',
      tips: ['Do not let your chest turn as you push', 'Keep your elbow close to your side at the bottom', 'You should feel it in your front shoulder and upper chest'],
      breathe: 'Breathe out as you push the bar away, in as it comes back to your shoulder.',
    };
  })(),
  'kb-press': {
    view: 40,
    rep: 2,
    steps: [
      ...inBothHands('Stand over the kettlebell, feet a bit wider than your hips. Bend your knees, keep your back flat and take the handle in both hands.',
        { to: [14, 141, 12.5], bend: [0.1, -1, 0] }),
      {
        say: 'Stand up and bring it to one shoulder, then let go with the other hand. The bell rests on your forearm, fist under your chin, elbow on your ribs.',
        ...TALL,
        arms: { r: { to: [14, 141, 12.5], bend: [0.1, -1, 0] }, l: FREE },
      },
      {
        say: 'Push up, turning your palm forward as it rises, until your arm is straight by your ear. Lower it to your shoulder. Do all your reps, then swap arms.',
        ...TALL,
        arms: { r: { to: [0, 198, 20], bend: [0.2, -0.2, 1] }, l: FREE },
      },
    ],
    kit: (b, phase) => (phase < 0.3 ? kettlebell(b.grip) : kettlebell(b.armR.c, turning([[0, -1, 0], RACKED, RACKED, LOCKED], phase), 8.5, X)),
    cue: 'Keep your wrist straight. The bell sits on the back of your forearm, it does not pull your hand back.',
    tips: ['Squeeze your backside and do not lean sideways', 'Use both hands and bend your knees to set it down', 'You should feel it in your shoulder and back of your arm'],
    breathe: 'Breathe in with the bell at your shoulder, out as you push it up.',
  },
  'kb-double-press': {
    view: 46,
    rep: 1,
    steps: [
      {
        say: 'Stand over two kettlebells, feet a bit wider than your hips. Bend your knees, keep your back flat and hold one in each hand.',
        ...OVER_IT, arms: { to: [8, 23, 10], bend: [-0.4, 0.2, 1] },
      },
      {
        say: 'Stand up fast, guiding them close past your belly, and slip your hands round under them. They rest on your forearms, fists near your collarbones, elbows on your ribs.',
        ...hold(TALL, [14, 0, -5], [0.1, -1, 0]),
      },
      {
        say: 'Push both up together, palms turning forward, until your arms are straight by your ears. Lower them to your shoulders. After your last rep, squat to set them down.',
        ...hold(TALL, [0, 57.4, 4], STRAIGHT),
      },
    ],
    kit: (b, phase) => {
      const h = turning([[0, -1, 0], RACKED, LOCKED], phase);
      return [...kettlebell(b.armR.c, h, 8.5, X), ...kettlebell(b.armL.c, mirror(h), 8.5, X)];
    },
    cue: 'Two bells will try to bend you backwards. Squeeze your backside and keep your ribs down.',
    tips: ['Learn it with one kettlebell first', 'Keep both wrists straight', 'You should feel your shoulders push and your belly hold'],
    breathe: 'Breathe in with the bells at your shoulders, out as you push them up.',
  },
  'bottoms-up-press': {
    view: 76,
    arrows: [],
    rep: 1,
    steps: [
      {
        say: 'Turn a light kettlebell upside down, base to the ceiling, and hold the handle in front of your chest with both hands.',
        ...TALL, arms: both([22, 126, 4], 3, [0, -1, 0.7]),
      },
      {
        say: 'Take it in one hand, fist at shoulder height, forearm upright. Squeeze the handle hard until the bell stops wobbling.',
        ...TALL,
        arms: { r: { to: [15, 146, 31], bend: [0.3, -1, 0.3] }, l: FREE },
      },
      {
        say: 'Push up slowly, wrist straight and bell balanced, until your arm is straight. Lower just as slowly. Do all your reps, then swap arms.',
        ...TALL,
        arms: { r: { to: [2, 198, 21], bend: [0.2, -0.2, 1] }, l: FREE },
      },
    ],
    kit: (b, phase) => kettlebell(phase < 0.3 ? b.grip : b.armR.c, Y, 8.5, X),
    cue: 'Balancing the bell is the exercise. If it starts to tip, stop and bring it down.',
    tips: ['Keep the bell out to the side of your head, not over your face', 'Keep your forearm upright all the way', 'You should feel it in your grip and deep in your shoulder'],
    breathe: 'Breathe out slowly as you push up, in as you lower. Do not hold your breath.',
  },
  'bradford-press': (() => {
    const { legs: _, ...stand } = READY;
    const place: V3 = [12, 5, 14];
    const bend: V3 = [0.3, -1, 0.2];
    const before = fromRack(
      'Set a light bar on a rack’s hooks at upper chest height. Get under it with bent knees, bar on the top of your chest, hands a bit wider than your shoulders.',
      stand, 12, place, bend);
    return {
      view: 28,
      rep: 2,
      steps: [
        ...before,
        { say: 'Stand up with it and take two small steps back, feet hip width, forearms upright.', ...hold({ ...stand, legs: { to: foot(0, 12) } }, place, bend) },
        {
          say: 'Push it up only far enough to clear the top of your head. Do not straighten your arms.',
          ...hold({ ...TALL, legs: { to: foot(0, 12) } }, [0, 37, 15], [0, -0.7, 1]),
        },
        {
          say: 'Carry it over and lower it behind your head to ear height, then back over to the front. That is one rep. After your last, walk it back on to the hooks.',
          ...hold({ ...TALL, lean: 4, nod: 6, legs: { to: foot(0, 12) } }, [-15, 14, 16], [0, -1, 0.4]),
        },
      ],
      kit: rackAndBar(before[0], { plate: 14 }),
      cue: 'Your elbows never straighten, so your shoulders never get a rest.',
      tips: ['Just clear your head, no higher', 'Front of your shoulder pinching? Do the Overhead Press instead', 'You should feel a steady burn all over your shoulders'],
      breathe: 'Breathe in each time the bar comes down, out as you lift it over your head.',
    };
  })(),
  'machine-shoulder-press': {
    view: 34,
    steps: [
      {
        say: 'Set the seat so the handles are level with your shoulders. Sit with your back flat on the pad, feet flat, and hold the handles, palms forward.',
        ...hold({ ...SEATED, lean: -4 }, [10, 7, 14], [0.2, -1, 0.35]),
      },
      {
        say: 'Push the handles up until your arms are nearly straight. Lower them slowly to shoulder height without letting the weights touch down.',
        ...hold({ ...SEATED, lean: -4 }, [3, 56, 10], STRAIGHT),
      },
    ],
    kit: b => pressMachine(b),
    cue: 'Keep your elbows under your hands and a little in front of you, never pulled back behind your shoulders.',
    tips: ['Keep your back on the pad', 'Handles behind you? Try the pair that face each other, if it has one', 'You should feel it in the front of your shoulders'],
    breathe: 'Breathe out as you push the handles up, in as you lower them.',
  },
  'smith-shoulder-press': {
    view: 40,
    steps: [
      {
        say: 'The bar of a Smith machine slides on rails. Set an upright bench so it comes down just in front of your face, hands a little wider than your shoulders.',
        ...hold(SEATED, [11, 7, 11], [0.35, -1, 0.2]),
      },
      {
        say: 'Turn the bar off its hooks and push up until your arms are straight. Lower it to chin height and push again. When you are done, turn it back on to its hooks.',
        ...hold(SEATED, [11, 55.5, 10], STRAIGHT),
      },
    ],
    kit: b => [...UPRIGHT(), ...smithRails(b.grip[0], 178), ...barbell(b.grip, { plate: 15, half: 74 })],
    cue: 'You cannot steer this bar, so move the bench until your forearms are upright under it.',
    tips: ['Set the machine’s safety stops just below chin height', 'Keep your back on the pad and your feet flat', 'You should feel it in the front of your shoulders'],
    breathe: 'Breathe out as you push the bar up, in as you lower it to your chin.',
  },
  'band-shoulder-press': {
    view: 46,
    steps: [
      {
        say: 'Stand on the middle of a long band, feet hip width. Bring an end up to each shoulder, palms forward, elbows under your hands.',
        ...hold(TALL, [10, 7, 9], [0.3, -1, 0.3]),
      },
      {
        say: 'Push up until your arms are straight over your shoulders. The band pulls hardest here, so lower it slowly back to your shoulders.',
        ...hold(TALL, [2, 57.3, 5], STRAIGHT),
      },
    ],
    kit: b => bandUnderFeet(b),
    cue: 'Both sides of the band must be the same length, or one arm gets a harder pull than the other.',
    tips: ['Keep the band under the middle of your feet so it cannot slip', 'Keep your ribs down, do not lean back', 'You should feel it most near the top, in your shoulders'],
    breathe: 'Breathe out as you stretch the band up, in as you let it down.',
  },
  'log-press': {
    view: 34,
    rep: 2,
    steps: [
      {
        say: 'Stand over the log, feet shoulder width, and hold the handles inside it, palms facing each other. Bend your knees, back flat.',
        ...hands({ hips: [-24, 48], lean: 65, curl: -5, nod: -20, legs: { to: foot(0, 17), bend: [1, 0.5, 0.4] } }, [16, 17, 30], [-0.3, 0, 1]),
      },
      {
        say: 'Stand part way and pull the log into your lap. Sit back so it rests on your thighs, hugged to your belly.',
        ...hands({ hips: [-27, 51], lean: 32, curl: -4, nod: -8, legs: { to: foot(0, 17), bend: [1, 0.5, 0.4] } }, [14, 74, 30], [-0.6, -0.2, 1]),
      },
      {
        say: 'Drive your hips forward and roll the log up your body on to your chest. Lift your elbows and look up.',
        ...hold({ hips: [4, 92], lean: -7, curl: -8, nod: -6, legs: { to: foot(0, 15) } }, [22, 1, 12.5], [0.5, -0.8, 0.5]),
      },
      {
        say: 'Dip your knees a little, chest up, ready to push with your legs.',
        ...hold({ hips: [2, 81], lean: -6, curl: -8, nod: -6, legs: { to: foot(0, 15), bend: [1, 0.2, 0.35] } }, [22, 1, 12.5], [0.5, -0.8, 0.5]),
      },
      {
        say: 'Drive up and push the log overhead until your arms are straight. Lower it to your chest on soft knees. After your last rep, bring it to your lap, then the floor.',
        ...hold({ ...TALL, legs: { to: foot(0, 15) } }, [3, 56.2, 12.5], STRAIGHT),
      },
    ],
    kit: b => log(b.grip),
    cue: 'Keep the log touching you all the way up. The further it is from your body, the heavier it feels.',
    tips: ['Keep your back flat as it leaves the floor', 'Keep your elbows high when the log is on your chest', 'Losing it overhead? Push it away in front, let go, step back'],
    breathe: 'Take a big breath before each push. Let it out once the log is overhead.',
  },
  'axle-press': {
    view: 34,
    rep: 2,
    steps: [
      {
        say: 'An axle is a bar twice as thick as usual. Hold it just outside your legs, squeezing hard. Knees bent, back flat, bar over the middle of your feet.',
        ...hands({ hips: [-26, 53], lean: 63, curl: -5, nod: -18, legs: { to: foot(0, 13), bend: [1, 0.5, 0.35] } }, [9, 22, 27], [-0.5, 0, 0.8]),
      },
      {
        say: 'Stand up and pull the bar on to the top of your belly, where your belt would be. Let it rest there and reset your grip.',
        ...hands({ hips: [5, 91.5], lean: -8, curl: -5, nod: 6, legs: { to: foot(0, 13) } }, [18, 109, 27], [-0.4, -0.2, 1]),
      },
      {
        say: 'Bend your knees, then jump the bar up to the front of your shoulders, elbows quickly down and under it.',
        ...hold({ ...READY, legs: { to: foot(0, 13) } }, [11, 6, 9.5], RACK_BEND),
      },
      {
        say: 'Get your feet flat and hip width. Dip straight down a hand’s width with your chest up, ready to push with your legs.',
        ...hold({ ...READY, hips: [0.5, 81], legs: { to: foot(0, 13), bend: [1, 0.2, 0.35] } }, [11, 6, 9.5], RACK_BEND),
      },
      {
        say: 'Drive up and push the bar overhead until your arms are straight. Lower it to your shoulders on soft knees. After your last rep, bring it to your belly, then the floor.',
        ...hold({ ...TALL, legs: { to: foot(0, 13) } }, [4, 56.8, 9], STRAIGHT),
      },
    ],
    kit: b => axle(b.grip),
    cue: 'The bar is too thick to close your hand round. Keep your thumbs round it and squeeze all the way up.',
    tips: ['Losing it overhead? Push it away in front, let go, step back', 'Keep your back flat and your chest up', 'You should feel it in your forearms, legs and shoulders'],
    breathe: 'Take a big breath before each pull and push. Let it out with the bar overhead.',
  },
};

// ─── Their machines and odd bars ────────────────────────────────────────────

/** A lever machine you stand at and press: it turns on a post in front. */
function viking(b: Body): Solid[] {
  const hub: V3 = [205, 116, 0];
  const z = b.armR.c[2];
  const out: Solid[] = [rod([hub[0], hub[1], -z - 3], [hub[0], hub[1], z + 3], 2)];
  const level: V3 = [b.grip[0], b.grip[1], 0];
  const way = unit(sub(hub, level));
  for (const [a, s] of [[b.armR, 1], [b.armL, -1]] as [Chain, 1 | -1][]) {
    const end: V3 = [hub[0], hub[1], z * s];
    out.push(
      rod(at(a.c, [way, -8]), at(a.c, [way, 9]), 1.7),
      post(at(a.c, [way, 9]), end, 2.2),
      post([hub[0], 0, z * s], [hub[0], hub[1] + 6, z * s], 2.6, -3),
      post([hub[0] - 34, 2.4, z * s], [hub[0] + 16, 2.4, z * s], 2.2, -3),
      disc(at(a.c, [way, 40], [Z, 8 * s]), Z, 14, 4),
    );
  }
  out.push(post(at(hub, [way, -75], [Z, -z]), at(hub, [way, -75], [Z, z]), 1.8));
  return out;
}

/** A barbell with one end in a holder on the floor, the other in the hands at `h`. */
function landmine(h: V3, hub: V3, plate = 13): Solid[] {
  const way = unit(sub(hub, h));
  return [
    rod(at(h, [way, -5]), at(h, [way, 24]), 1.9),
    rod(at(h, [way, 24]), at(h, [way, 80]), 1.25),
    rod(at(h, [way, 80]), hub, 1.25),
    disc(at(h, [way, 14]), way, plate, 4),
    post(at(hub, [way, -8]), hub, 2.6),
    block([hub[0] + 2, 2.5, hub[2]], [5, 24, 24]),
  ];
}

/** Seat, back pad, and levers on a pivot behind that carry a handle to each hand. */
function pressMachine(b: Body): Solid[] {
  const hub = 128;
  const back = -62;
  const out: Solid[] = [
    pad([-9, 42, 0], [22, 43, 0], 6, 34),
    pad([-13, 50, 0], [-18, 112, 0], 6, 30, X),
    post([4, 38, 0], [4, 3, 0], 3), post([back, 2.4, 0], [40, 2.4, 0], 2.4), post([-19, 80, 0], [back, 80, 0], 2.4, -2),
    block([back - 12, 58, 0], [96, 14, 30], 0, -4),
    rod([back, hub, -36], [back, hub, 36], 2.2),
  ];
  for (const a of [b.armR, b.armL]) {
    const s = Math.sign(a.c[2]);
    const z = 36 * s;
    out.push(
      post([back, 0, z], [back, hub + 6, z], 2.4, -2),
      post([back, hub, z], [a.c[0], a.c[1], z], 2.2),
      rod([a.c[0], a.c[1], z], [a.c[0], a.c[1], z - 16 * s], 1.6),
    );
  }
  return out;
}

/** A strongman log: a fat drum with the handles set in two gaps. */
function log(c: V3): Solid[] {
  return [
    disc(c, Z, 13, 42), disc(at(c, [Z, 50]), Z, 13, 28), disc(at(c, [Z, -50]), Z, 13, 28),
    rod(at(c, [Z, 21]), at(c, [Z, 37]), 2.6), rod(at(c, [Z, -21]), at(c, [Z, -37]), 2.6),
    rod(at(c, [Z, 64]), at(c, [Z, 76]), 2), rod(at(c, [Z, -64]), at(c, [Z, -76]), 2),
    disc(at(c, [Z, 68]), Z, 16, 4), disc(at(c, [Z, -68]), Z, 16, 4),
  ];
}

/** A bar twice as thick as usual, full-size plates. */
function axle(c: V3): Solid[] {
  const cuts = [-72, -46, -27, -9, 9, 27, 46, 72];
  return [
    ...cuts.slice(1).map((z, i) => rod(at(c, [Z, cuts[i]]), at(c, [Z, z]), 2.6)),
    ...[1, -1].flatMap(s => [disc(at(c, [Z, 58 * s]), Z, 22, 4), disc(at(c, [Z, 63 * s]), Z, 14, 3)]),
  ];
}

/** A band under both feet with a hand through each end. */
const bandUnderFeet = (b: Body, handle: V3 = Z): Solid[] => [
  band([[5, 1.6, 14], [5, 1.6, -14]]),
  ...[b.armR, b.armL].flatMap((a, i) => {
    const s = i ? -1 : 1;
    const w = square(handle, forearm(a), X);
    return [band([[5, 1.6, 14 * s], [6, 5, 19 * s], a.c]), rod(at(a.c, [w, -6]), at(a.c, [w, 6]), 1.7)];
  }),
];

// ─── Raises ─────────────────────────────────────────────────────────────────

const SOFT: Base = { hips: [0, 92], lean: 3, curl: -4, nod: 2, legs: { to: foot(0, 11) } };

/** Sitting on the end of a flat bench with nothing behind. */
const PERCHED: Base = { hips: [0, 53], lean: 3, curl: -4, nod: 2, legs: { to: foot(38, 13), bend: [0.6, 1, 0.1] } };

/** A cable to one hand, from a pulley at x, z and `high`. */
const cableTo = (a: Chain, x: number, high: number, z: number, grip: V3 = Z, tall = 205): Solid[] => {
  const p = pulley(x, high, z, a.c);
  return [...tower(x, high, z, tall), wire([p, at(a.c, [unit(sub(p, a.c)), 9])]), ...stirrup(a.c, p, square(grip, unit(sub(p, a.c)), X))];
};

/** Tipped to the right in one line from the ankles, feet by a post on the left. */
const LEANING: Base = {
  hips: [0, 86, 0], spine: [0, Math.cos(rad(18)), Math.sin(rad(18))], front: X, curl: -4,
  legs: { r: { to: [0, 8, -25.5], toes: [90, 6], bend: [1, 0, 0] }, l: { to: [0, 8, 35.5], toes: [90, 6], bend: [1, 0, 0] } },
};

/** Chest down on a sloping bench. */
const PRONE: Base = {
  hips: [0, 68], lean: 54, curl: -4, nod: 4,
  legs: { to: [-42, 18, 16], toes: [32, 0], bend: [0.6, -1, 0.2] },
};
const SLOPE: V3 = [Math.sin(rad(54)), Math.cos(rad(54)), 0];
const UNDER: V3 = [Math.cos(rad(54)), -Math.sin(rad(54)), 0];

const LYING: Base = { hips: [0, 53], lean: -90, curl: -4, legs: { to: foot(44, 18), bend: [0.4, 1, 0.2] } };

const RAISES: Record<string, Move> = {
  'db-lateral-raise': {
    view: [62, 18],
    steps: [
      {
        say: 'Stand tall, a dumbbell at each side, palms facing in. Bend your elbows a little and keep that bend.',
        ...SOFT, arms: { upper: lift(9, 20), lower: lift(13, 60) },
      },
      {
        say: 'Lift both arms out to the sides until your elbows are as high as your shoulders. Stop there, then lower slowly.',
        ...SOFT, arms: { upper: lift(85, 2), lower: lift(90, 30) },
      },
    ],
    kit: b => bells(b, X),
    cue: 'Lead with your elbows, not your hands. Think of pushing the weights out to the walls, not up.',
    tips: ['Palms face the floor at the top; never tip your thumbs down', 'Do not swing or shrug to get them up', 'You should feel it on the outside of your shoulders'],
    breathe: 'Breathe out as you lift your arms, in as you lower them.',
  },
  'cable-lateral-raise': {
    view: [62, 18],
    steps: [
      {
        say: 'Clip a single handle to a low pulley and stand side-on to it. Take the handle in the far hand, so the cable crosses in front of your legs.',
        ...SOFT, arms: { r: { upper: [8, 0], lower: [22, -14] }, l: ON_HIP },
      },
      {
        say: 'Lift your arm out to the side, away from the machine, until it is level with your shoulder. Lower slowly. Then swap sides.',
        ...SOFT, arms: { r: { upper: lift(85, 2), lower: lift(90, 28) }, l: ON_HIP },
      },
    ],
    kit: b => cableTo(b.armR, 8, 12, -72, X),
    cue: 'The hand furthest from the machine does the work, so the cable pulls all the way up.',
    tips: ['Stand tall, do not lean away to lift it', 'Keep the same small bend in your elbow', 'You should feel it on the outside of your shoulder'],
    breathe: 'Breathe out as your arm goes up, in as you let the cable draw it down.',
  },
  'machine-lateral-raise': {
    view: [40, 14],
    steps: [
      {
        say: 'Set the seat so your shoulders are level with the joints the machine turns on. Upper arms against the pads, elbows bent, hands on the handles.',
        ...SEATED, lean: -2, curl: -4, arms: { upper: lift(12, 0), lower: [90, 0] },
      },
      {
        say: 'Push the pads out and up with your upper arms until your elbows reach shoulder height. Lower them slowly.',
        ...SEATED, lean: -2, curl: -4, arms: { upper: lift(86, 0), lower: [90, 0] },
      },
    ],
    kit: b => raiseMachine(b),
    cue: 'Push with your elbows against the pads. Your hands only rest on the handles.',
    tips: ['Keep your back against the pad', 'Keep your shoulders down away from your ears', 'You should feel it on the outside of your shoulders'],
    breathe: 'Breathe out as you push the pads up, in as you lower them.',
  },
  'seated-lateral-raise': {
    view: [58, 18],
    steps: [
      {
        say: 'Sit tall on the end of a bench, feet flat, a dumbbell hanging at each side. Bend your elbows a little.',
        ...PERCHED, arms: { upper: lift(12, 10), lower: lift(12, 40) },
      },
      {
        say: 'Lift your arms out to the sides until your elbows are as high as your shoulders. Lower slowly, without letting them drop.',
        ...PERCHED, arms: { upper: lift(85, 2), lower: lift(90, 30) },
      },
    ],
    kit: b => [...bench({ from: 15, to: -70 }), ...bells(b, X)],
    cue: 'Sitting stops your legs and hips helping, so take lighter weights than you use standing.',
    tips: ['Sit still and tall, do not rock back', 'Keep the same small bend in your elbows', 'You should feel it on the outside of your shoulders'],
    breathe: 'Breathe out as your arms go up, in as they come down.',
  },
  'leaning-lateral-raise': {
    view: [68, 16],
    steps: [
      {
        say: 'Hold a solid post at chest height, feet close to its base, and lean away until that arm is straight. Hang a dumbbell from the other hand, palm in.',
        ...LEANING, arms: { l: { to: [0, 131, 58.4], bend: [0, -1, 0] }, r: { upper: [3, 1], lower: [8, 3] } },
      },
      {
        say: 'Keep leaning and lift your arm out to the side until it is level with the floor. Lower slowly. Then swap sides.',
        ...LEANING, arms: { l: { to: [0, 131, 58.4], bend: [0, -1, 0] }, r: { upper: lift(85, 0), lower: lift(90, 24) } },
      },
    ],
    kit: b => [post([0, 0, -61.5], [0, 190, -61.5], 3), post([-18, 2.4, -61.5], [18, 2.4, -61.5], 2.2), ...oneBell(b.armR, X)],
    cue: 'Lean from your ankles in one straight line, not by bending at the waist.',
    tips: ['Keep your body still, only one arm moves', 'Keep a small bend in the lifting elbow', 'You should feel it on the outside of your shoulder'],
    breathe: 'Breathe out as you lift the dumbbell, in as you lower it.',
  },
  'band-lateral-raise': {
    view: [62, 18],
    steps: [
      {
        say: 'Stand on the middle of a long band and hold an end in each hand by your sides, palms facing in, elbows just bent.',
        ...SOFT, arms: { upper: lift(12, 15), lower: lift(14, 40) },
      },
      {
        say: 'Lift your arms out to the sides until they are level with your shoulders. Hold a second, then resist the band on the way down.',
        ...SOFT, arms: { upper: lift(85, 2), lower: lift(90, 30) },
      },
    ],
    kit: b => bandUnderFeet(b, X),
    cue: 'The band is hardest at the top. If you cannot reach shoulder height, stand on less of it.',
    tips: ['Keep both sides of the band the same length', 'Lower for longer than you lift', 'You should feel it on the outside of your shoulders'],
    breathe: 'Breathe out as you stretch the band, in as you lower your arms.',
  },
  'lu-raise': {
    view: [60, 16],
    steps: [
      {
        say: 'Stand tall, a light dumbbell at each side, arms straight, thumbs facing forward.',
        ...SOFT, arms: { upper: lift(8, 30), lower: lift(8, 30) },
      },
      {
        say: 'Lift your straight arms out to the sides, thumbs turning up. Do not stop at your shoulders.',
        ...SOFT, arms: { upper: lift(92, 25), lower: lift(92, 25) },
      },
      {
        say: 'Carry on in one smooth sweep until your arms are overhead. Then lower them the same way, just as slowly.',
        ...SOFT, shrug: 4, arms: { upper: lift(168, 12), lower: lift(172, 10) },
      },
    ],
    kit: b => bells(b, THUMBS_UP, 5.5),
    cue: 'This is a side raise that keeps going, all the way overhead with straight arms. Use very light weights.',
    tips: ['Let your shoulders rise as your arms pass level', 'Keep your ribs down at the top', 'You should feel it on the sides and tops of your shoulders'],
    breathe: 'Breathe out as you sweep your arms up, in as you lower them.',
  },
  'db-y-raise': {
    view: [-32, 16],
    steps: [
      {
        say: 'Set a bench to a slope of 30 to 40 degrees and lie chest down on it, feet on the floor behind you. Let your arms hang, dumbbells in hand, thumbs facing forward.',
        ...PRONE, arms: { upper: [6, 2], lower: [8, 2] },
      },
      {
        say: 'Lift your straight arms up and out into a Y, thumbs to the ceiling, until they line up with your body. Lower slowly.',
        ...PRONE, arms: { upper: [127, 36], lower: [129, 36] },
      },
    ],
    kit: b => [...chestBench(), ...bells(b, Y, 5)],
    cue: 'Use tiny weights. If your chest comes up off the bench, they are too heavy.',
    tips: ['Keep your neck long and look at the floor', 'Keep your arms long, no bend at the elbow', 'You should feel it between and below your shoulder blades'],
    breathe: 'Breathe out as your arms lift into the Y, in as you lower them.',
  },
  'cable-y-raise': {
    view: [-38, 12],
    steps: [
      {
        say: 'Set two pulleys low, a handle on each, and face them. Hold the left one in your right hand and the right one in your left, hands by your thighs.',
        ...SOFT, hips: [-2, 92], lean: 5, arms: { upper: [16, 6], lower: [22, 2] },
      },
      {
        say: 'Sweep both arms up and out until they make a Y above your head. Lower them the same way, slowly.',
        ...SOFT, hips: [-2, 92], lean: 5, shrug: 2, arms: { upper: [150, 36], lower: [154, 34] },
      },
    ],
    kit: b => [
      ...cableTo(b.armR, 62, 24, -42, X, 190), ...cableTo(b.armL, 62, 24, 42, X, 190),
      post([62, 188, -42], [62, 188, 42], 2.4, -4),
    ],
    cue: 'The cables cross in front of you. Reach long, out towards the corners of the room.',
    tips: ['Keep your arms nearly straight', 'Do not lean back as your arms go up', 'You should feel it on the outside of your shoulders'],
    breathe: 'Breathe out as you sweep your arms up, in as you bring them down.',
  },
  scaption: {
    view: [50, 18],
    steps: [
      {
        say: 'Stand tall, a light dumbbell at each side, arms straight, thumbs facing forward.',
        ...SOFT, arms: { upper: lift(9, 30), lower: lift(10, 30) },
      },
      {
        say: 'Lift your arms up and slightly forward, between front and side, thumbs up. Stop at shoulder height, then lower slowly.',
        ...SOFT, arms: { upper: lift(88, 32), lower: lift(90, 32) },
      },
    ],
    kit: b => bells(b, THUMBS_UP),
    cue: 'Your arms go about a third of the way round from the side towards the front, not straight out.',
    tips: ['Keep your thumbs pointing at the ceiling', 'Keep your shoulders down away from your ears', 'You should feel it on the front and side of your shoulders'],
    breathe: 'Breathe out as you lift your arms, in as you lower them to your sides.',
  },
  'around-the-world': {
    view: [48, 42],
    steps: [
      {
        say: 'Lie on a flat bench, feet on the floor. Hold light dumbbells beside your thighs, palms up, elbows just bent.',
        ...LYING, arms: { upper: [84, 14], lower: [88, 4] },
      },
      {
        say: 'Sweep your arms out wide in a big circle, level with the bench, past your shoulders.',
        ...LYING, arms: { upper: [90, 86], lower: [90, 78] },
      },
      {
        say: 'Carry on until the dumbbells meet beyond your head. Then sweep back round to your thighs.',
        ...LYING, arms: { upper: [-92, 14], lower: [-92, -26] },
      },
    ],
    kit: (b, phase) => [...bench({ from: 14, to: -74 }).map(s => ({ ...s, bias: -30 })), ...bells(b, turning([Z, X, Z], phase), 5.5)],
    cue: 'Your arms stay level with the floor the whole way, as if sliding round the top of a table.',
    tips: ['Shoulder pinching? Make the circle smaller', 'Do not let the weights drop below the bench', 'You should feel it across your chest and the front of your shoulders'],
    breathe: 'Breathe in as you sweep out and past your head, out as you come back.',
  },
  'db-front-raise': {
    view: 28,
    steps: [
      {
        say: 'Stand tall, dumbbells in front of your thighs, palms facing your legs. Arms almost straight.',
        ...SOFT, arms: { upper: [9, 3], lower: [18, 0] },
      },
      {
        say: 'Lift both arms straight out in front until your hands are level with your shoulders. Lower them slowly to your thighs.',
        ...SOFT, arms: { upper: [86, 2], lower: [91, 0] },
      },
    ],
    kit: b => bells(b, Z),
    cue: 'If you have to rock back to lift them, the weights are too heavy.',
    tips: ['Stand still, only your arms move', 'Keep your wrists straight', 'You should feel it in the front of your shoulders'],
    breathe: 'Breathe out as you lift the dumbbells in front, in as you lower them.',
  },
  'plate-front-raise': {
    view: 34,
    steps: [
      {
        say: 'Hold a weight plate by its sides in front of your thighs, like a steering wheel. Arms almost straight.',
        ...SOFT, arms: { upper: [14, -2], lower: [24, -2] },
      },
      {
        say: 'Lift the plate straight out in front until it is level with your shoulders. Lower it slowly back to your thighs.',
        ...SOFT, arms: { upper: [85, -2], lower: [91, -2] },
      },
    ],
    kit: (b, phase) => {
      // Held at three and nine o'clock: it hangs flat to the thighs and stands up like a wheel at the top.
      const face = turning([[1, 0.62, 0], [1, 0.12, 0]], phase);
      return [disc(b.grip, face, Math.abs(b.armR.c[2]) + 1, 4)];
    },
    cue: 'Keep both arms the same, so the plate comes up level and does not tip to one side.',
    tips: ['Do not lean back as it comes up', 'Keep your elbows just short of straight', 'You should feel it in the front of your shoulders'],
    breathe: 'Breathe out as you lift the plate, in as you lower it to your thighs.',
  },
  'cable-front-raise': {
    view: 20,
    steps: [
      {
        say: 'Clip a single handle to a low pulley and stand with your back to it. Hold the handle in one hand by your thigh, palm facing back.',
        ...SOFT, hips: [2, 92], arms: { r: { upper: [-2, 4], lower: [8, 3] }, l: ON_HIP },
      },
      {
        say: 'Lift your arm straight out in front until your hand is level with your shoulder. Lower slowly. Then swap arms.',
        ...SOFT, hips: [2, 92], arms: { r: { upper: [86, 2], lower: [91, 0] }, l: ON_HIP },
      },
    ],
    kit: b => cableTo(b.armR, -62, 12, 24, Z, 190),
    cue: 'The cable runs past your hip and pulls backwards, so stand firm and do not let it rock you.',
    tips: ['Keep your chest still and square to the front', 'Keep your elbow just short of straight', 'You should feel it in the front of your shoulder'],
    breathe: 'Breathe out as you lift your arm, in as you let the cable draw it down.',
  },
  'cuban-press': {
    view: [58, 10],
    steps: [
      {
        say: 'Stand with light dumbbells in front of your thighs, palms facing your legs.',
        ...SOFT, arms: { upper: lift(12, 25), lower: [12, 0] },
      },
      {
        say: 'Lead with your elbows and pull them up and out to shoulder height. Your forearms hang straight down.',
        ...SOFT, arms: { upper: lift(87, 12), lower: [0, 0] },
      },
      {
        say: 'Keep your elbows where they are and turn your arms until your knuckles point at the ceiling.',
        ...SOFT, arms: { upper: lift(87, 12), lower: [180, 0] },
      },
      {
        say: 'Push straight up until your arms are straight. Then undo each part in reverse on the way down.',
        ...SOFT, arms: { upper: lift(168, 14), lower: lift(176, 10) },
      },
    ],
    kit: b => bells(b, Z, 5.5),
    cue: 'The turn in the middle is the point. Your elbows stay up at shoulder height while it happens.',
    tips: ['Go slowly and use very light weights', 'Elbows never above your shoulders; stop lower if it pinches', 'You should feel it deep in the back of your shoulders'],
    breathe: 'Breathe out as you lift, turn and push up, in on the way back down.',
  },
};

function chestBench(): Solid[] {
  const p = (along: number, off: number): V3 => at([0, 68, 0], [SLOPE, along], [UNDER, off]);
  const top = p(30, 16);
  return [
    pad(p(-6, 13.5), p(46, 13.5), 6, 24, mul(UNDER, -1)),
    post([top[0], top[1], 0], [top[0] - 4, 3, 0], 2.4), post(p(0, 16), [top[0] - 4, 30, 0], 2),
    post([-4, 2.4, 0], [48, 2.4, 0], 2), post([48, 2.4, -17], [48, 2.4, 17], 2), post([-4, 2.4, -17], [-4, 2.4, 17], 2),
  ];
}

/** Seat, back pad, and a padded lever each side that turns about the shoulder. */
function raiseMachine(b: Body): Solid[] {
  const back = -34;
  const out: Solid[] = [
    pad([-9, 42, 0], [20, 43, 0], 6, 32), pad([-12, 50, 0], [-15, 104, 0], 6, 26, X),
    post([4, 38, 0], [4, 3, 0], 3), post([back, 2.4, 0], [34, 2.4, 0], 2.4), post([-16, 80, 0], [back, 80, 0], 2.4, -2),
    block([back - 10, 62, 0], [118, 14, 30], 0, -6), post([back, b.armR.a[1], -26], [back, b.armR.a[1], 26], 2.4, -3),
  ];
  for (const [a, s] of [[b.armR, 1], [b.armL, -1]] as [Chain, 1 | -1][]) {
    const arm = unit(sub(a.b, a.a));
    const outer = mul(cross(arm, X), s);
    const behind = (k: number, o = 0): V3 => at(a.a, [arm, k], [outer, o], [X, back - a.a[0]]);
    const mid = at(a.a, [arm, 19], [outer, 9]);
    out.push(
      disc(behind(0), X, 5, 5),
      post(behind(0), behind(19, 9), 2.2),
      post(behind(19, 9), at(mid, [X, -2]), 2.2),
      pad(at(mid, [arm, -8]), at(mid, [arm, 9]), 6, 13, outer, 14),
      rod(at(a.c, [outer, -7]), at(a.c, [outer, 7]), 1.6),
    );
  }
  return out;
}

// ─── Shoulder rotations ─────────────────────────────────────────────────────

/** Elbow at the side; the forearm level and turned `out` from straight ahead. */
const pinned = (out: number): Limb => ({ upper: [1, 4], lower: [90, out] });

/** Lying on the left side, facing the front, knees bent. */
const ON_SIDE: Base = {
  hips: [-10, 18.5, 0], spine: [1, 0.11, 0], front: [0, 0, 1],
  legs: { r: { upper: [-80, 50], lower: [-88, -38] }, l: { upper: [-88, -46], lower: [-90, 42] } },
};
const HEADREST: Limb = { to: [64, 14, 10], bend: [0.5, -0.12, -1], open: true };

const SPINS: Record<string, Move> = {
  'cable-external-rotation': {
    view: [78, 30],
    steps: [
      {
        say: 'Clip a handle to a pulley at elbow height and stand side-on. Hold it in the far hand, elbow bent square, forearm across your belly.',
        ...SOFT, arms: { r: pinned(-52), l: ON_HIP },
      },
      {
        say: 'Keep your elbow on your side and swing your hand out like a door, as far as it goes without your chest turning. Come back slowly. Then swap sides.',
        ...SOFT, arms: { r: pinned(44), l: ON_HIP },
      },
    ],
    kit: b => cableTo(b.armR, 14, 113, -70, Y),
    cue: 'Your elbow never leaves your ribs. Hold a folded towel there and do not drop it.',
    tips: ['Use a light weight, this is a small muscle', 'Do not turn your chest to help', 'You should feel it at the back of your shoulder'],
    breathe: 'Breathe out as you swing your hand out, in as you bring it back.',
  },
  'cable-internal-rotation': {
    view: [78, 30],
    steps: [
      {
        say: 'Clip a handle to a pulley at elbow height and stand side-on. Hold it in the near hand, elbow bent square, hand out towards the machine.',
        ...SOFT, arms: { r: pinned(44), l: ON_HIP },
      },
      {
        say: 'Keep your elbow against your side and pull your hand in across your belly. Let it back slowly, only as far out as feels easy in your shoulder. Then swap sides.',
        ...SOFT, arms: { r: pinned(-52), l: ON_HIP },
      },
    ],
    kit: b => cableTo(b.armR, 20, 113, 78, Y),
    cue: 'Your forearm swings like a gate and your elbow is the gatepost. Nothing else moves.',
    tips: ['Use a light weight and keep your wrist straight', 'Do not turn your chest towards the machine', 'You should feel it in the front of your shoulder'],
    breathe: 'Breathe out as you pull your hand in, in as you let it back out.',
  },
  'db-external-rotation': {
    view: [28, 16],
    steps: [
      {
        say: 'Lie on your side, head on your lower arm. Top elbow bent square and resting on your ribs, dumbbell in front of your belly.',
        ...ON_SIDE, arms: { r: { upper: [-86, 6], lower: [6, 62] }, l: HEADREST },
      },
      {
        say: 'Keep your elbow on your ribs and turn your forearm up, past level, until it is about half-way to pointing at the ceiling. Lower slowly. Then change sides.',
        ...ON_SIDE, arms: { r: { upper: [-86, 6], lower: [174, 42] }, l: HEADREST },
      },
    ],
    kit: b => oneBell(b.armR, X, 5.5),
    cue: 'Only your forearm moves. Put a folded towel under your elbow to keep it in place.',
    tips: ['Use a very light dumbbell', 'Do not roll your body back to help', 'You should feel it at the back of your shoulder'],
    breathe: 'Breathe out as you turn the dumbbell up, in as you lower it.',
  },
  'band-external-rotation': {
    view: [74, 30],
    steps: [
      {
        say: 'Hold a band in front of you, palms up, hands a little apart. Elbows bent square and tucked against your sides.',
        ...SOFT, arms: pinned(-16),
      },
      {
        say: 'Keep your elbows tucked and pull your hands apart as far as they will go. Let the band bring them back slowly.',
        ...SOFT, arms: pinned(48),
      },
    ],
    kit: b => [
      band([at(b.armR.c, [Z, 5]), b.armR.c, b.armL.c, at(b.armL.c, [Z, -5])]),
    ],
    cue: 'If your elbows drift away from your sides, use a lighter band.',
    tips: ['Squeeze your shoulder blades together at the end', 'Keep your wrists straight', 'You should feel it at the back of your shoulders'],
    breathe: 'Breathe out as you pull your hands apart, in as they come back.',
  },
  'shoulder-dislocate': {
    view: [38, 12],
    steps: [
      { say: 'Hold a band or a stick in front of your thighs, hands much wider than your shoulders, arms straight.', ...SOFT, arms: { upper: [14, 40], lower: [14, 40] } },
      { ...SOFT, arms: { upper: [92, 40], lower: [92, 40] } },
      { say: 'Raise it up and over your head, keeping your elbows straight.', ...SOFT, shrug: 3, arms: { upper: [180, 40], lower: [180, 40] } },
      { ...SOFT, arms: { upper: [262, 44], lower: [262, 44] } },
      {
        say: 'Carry on over until it touches your backside. Then come back the same way. If your elbows bend, hold it wider.',
        ...SOFT, arms: { upper: [-24, 40], lower: [-24, 40] },
      },
    ],
    kit: b => [band([at(b.armR.c, [Z, 8]), b.armR.c, b.armL.c, at(b.armL.c, [Z, -8])])],
    cue: 'Slow and smooth. Nothing should pinch or click, and nothing pops out despite the name.',
    tips: ['Keep your ribs down as it goes over', 'Move your hands wider if it feels stuck', 'You should feel a stretch across your chest and shoulders'],
    breathe: 'Breathe in as you raise it overhead, out as it goes down behind you.',
  },
};


// ─── Kneeling and seated work for the belly ─────────────────────────────────

/** Tall on both knees, hips a little behind them. */
const KNEEL = { hips: [-14, 47.2] as [number, number], legs: { upper: [19, 5], lower: [-90, 0], toes: [-98, 0] } as Limb };

/** Hands placed from the head, which they then travel with: forward, up and out of its middle. */
function byHead(p: Base, [f, u, o]: V3): Step {
  const b = bare(p);
  const [cu, cf, cr] = b.crown;
  const [tu, tf, tr] = b.top;
  const hand = (s: 1 | -1) => spot(at(b.head, [cf, f], [cu, u], [cr, o * s]), s, mirrorIf(s, at([0, 0, 0], [tf, 0.8], [tu, -1], [tr, 0.2 * s])));
  return { ...p, arms: { r: hand(1), l: hand(-1) } };
}
/** `bend` in a limb is mirrored for the left, so a direction in the room has to be turned back first. */
const mirrorIf = (s: 1 | -1, v: V3): V3 => (s === 1 ? v : mirror(v));

/** Kneeling in front of a high pulley with the ends of a rope beside the head. */
const ropeKit = (b: Body): Solid[] => {
  const p = pulley(80, 190, 0, b.grip);
  const clip = at(b.grip, [unit(sub(p, b.grip)), 21]);
  return [...tower(80, 190, 0, 205), wire([p, clip]), ...ropeTo(clip, b.armR.c, b.armL.c)];
};

const ROPE_HOLD: V3 = [5, -3, 11];

// ─── Turning and chopping ───────────────────────────────────────────────────

/** Feet apart, each turning half as far as the hips do. */
const turnedFeet = (turn: number, out = 20, x = 0) => ({
  r: { to: foot(x, out), toes: [90, 10 + turn / 2] as [number, number] },
  l: { to: foot(x, out), toes: [90, 10 - turn / 2] as [number, number] },
});

/** Both hands on one handle, the cable coming from a pulley to the left. */
const sideCable = (high: number, x = 18, z = -95) => (b: Body): Solid[] => {
  const p = pulley(x, high, z, b.grip);
  return [...tower(x, high, z), wire([p, at(b.grip, [unit(sub(p, b.grip)), 9])]), ...stirrup(b.grip, p, square(Y, unit(sub(p, b.grip)), X))];
};

const CHOP_HIGH = (s: 1 | -1): Base => ({
  hips: [0, 91, -5 * s], turn: 28 * s, twist: 32 * s, curl: -4, nod: -4, legs: turnedFeet(28 * s),
});
const CHOP_LOW = (s: 1 | -1): Base => ({
  hips: [-8, 75, 4 * s], turn: -28 * s, twist: -34 * s, lean: 27, curl: -4, legs: turnedFeet(-28 * s),
});

/** Half-way: facing the front with the handle at arm's length, not pulled in to the chest. */
const CHOP_THROUGH: Step = {
  hips: [-4, 86, 0], lean: 12, curl: -4, legs: turnedFeet(0), arms: both([55, 124, 0], 3, [0, -0.6, 1], [0, -0.6, 1], X),
};

const SITS: Base = { hips: [0, 11], lean: -40, curl: -2, nod: 14, legs: { to: [54, 8, 9], bend: [0.3, 1, 0.1] } };

/**
 * Part-way down a windmill: folded `tilt` degrees over the front leg at the hip,
 * the hip under the bell `hike` degrees higher, the chest opened to the side.
 */
function windmillFold(tilt: number, hike: number, hips: V3, twist: number): Pick<Pose, 'hips' | 'spine' | 'front' | 'twist'> {
  const ahead = unit([1, 0, -1]);
  const u = at([0, 0, 0], [ahead, Math.sin(rad(tilt))], [Y, Math.cos(rad(tilt))]);
  const over = at([0, 0, 0], [ahead, -Math.cos(rad(tilt))], [Y, Math.sin(rad(tilt))]);
  const right = at([0, 0, 0], [unit([1, 0, 1]), Math.cos(rad(hike))], [over, Math.sin(rad(hike))]);
  return { hips, spine: u, front: cross(u, right), twist };
}

/** Feet of a windmill: wide, both pointing about 40 degrees away from the bell whatever the hips do. */
function WINDMILL_FEET(turn: number) {
  return {
    r: { to: [-4, 8, 25] as V3, bend: [1, 0.4, 0] as V3, toes: [90, turn - 38] as [number, number] },
    l: { to: [6, 8, 22] as V3, bend: [1, 0.4, 0] as V3, toes: [90, 42 - turn] as [number, number] },
  };
}

/** Standing with a bell overhead, and the arm that will slide down the leg. */
const WINDMILL_STAND = { hips: [0, 90, 3] as V3, turn: 30, twist: -22, curl: -4, legs: WINDMILL_FEET(30) };
const WINDMILL_FREE: Limb = { upper: [4, 14], lower: [6, 12] };

const CORE: Record<string, Move> = {
  'cable-crunch': {
    view: 14,
    steps: [
      {
        say: 'Clip a rope to a high pulley and kneel facing it, a step back. Hold the ends beside your ears and sit your hips slightly back.',
        ...byHead({ ...KNEEL, lean: 8, nod: 6 }, ROPE_HOLD),
      },
      byHead({ ...KNEEL, lean: 17, curl: 40, nod: 10 }, ROPE_HOLD),
      {
        say: 'Keep your hips still and curl your ribs down towards your belt, until your elbows near your thighs. Uncurl slowly.',
        ...byHead({ ...KNEEL, lean: 26, curl: 78, nod: 12 }, ROPE_HOLD),
      },
    ],
    kit: ropeKit,
    cue: 'Roll your back up like a carpet. If your hips move back and forth, your belly is not doing the work.',
    tips: ['Keep your hands fixed by your head', 'Let your back round, it is meant to here', 'You should feel it all down the front of your belly'],
    breathe: 'Breathe out hard as you curl down, in as you come back up.',
    arrows: ['hands'],
  },
  'cable-oblique-crunch': {
    view: 32,
    steps: [
      {
        say: 'Clip a rope to a high pulley and kneel facing it, a step back. Hold the ends beside your ears, hips slightly back.',
        ...byHead({ ...KNEEL, lean: 8, nod: 6 }, ROPE_HOLD),
      },
      byHead({ ...KNEEL, lean: 16, curl: 34, twist: -20, nod: 10 }, ROPE_HOLD),
      {
        say: 'Curl down and turn, taking one elbow towards the opposite knee. Uncurl slowly, then do the other side.',
        ...byHead({ ...KNEEL, lean: 24, curl: 66, twist: -42, nod: 12 }, ROPE_HOLD),
      },
    ],
    kit: ropeKit,
    cue: 'Turn your ribs, not just your arm. The whole shoulder travels across towards the other knee.',
    tips: ['Curl first, then turn', 'Keep your hips still', 'You should feel it down the sides of your waist'],
    breathe: 'Breathe out as you curl and turn, in as you uncurl.',
    arrows: ['hands'],
  },
  'wood-chop': {
    view: [82, 12],
    steps: [
      {
        say: 'Clip a handle to a high pulley and stand side-on, feet wide. Turn towards it and hold the handle in both hands, arms long.',
        ...CHOP_HIGH(1), arms: both([19, 173, -36], 3, [0, -0.6, 1], [0, -0.6, 1], X),
      },
      CHOP_THROUGH,
      {
        say: 'Turn your ribs and hips away and pull down across your body to outside the far hip, knees bending. Go back slowly. Then do the other side.',
        ...CHOP_LOW(1), arms: both([20, 77, 39], 3, [-0.6, 0, 1], [0, 0.2, 1], X),
      },
    ],
    kit: sideCable(196),
    cue: 'Your arms stay long and just carry the handle. The turn comes from your ribs and hips.',
    tips: ['Let your back heel turn with you', 'Keep your chest up as you come down', 'You should feel it across the sides of your waist'],
    breathe: 'Breathe out as you pull down across your body, in as you go back up.',
    arrows: ['hands'],
  },
  'low-to-high-woodchop': {
    view: [82, 12],
    steps: [
      {
        say: 'Clip a handle to a low pulley and stand side-on, feet wide. Bend your knees, turn towards it and hold the handle in both hands.',
        ...CHOP_LOW(-1), arms: both([20, 77, -39], 3, [0, 0.2, 1], [-0.6, 0, 1], X),
      },
      CHOP_THROUGH,
      {
        say: 'Stand up and turn away, sweeping the handle up across your body to above the far shoulder. Lower it the same way. Then do the other side.',
        ...CHOP_HIGH(-1), arms: both([19, 173, 36], 3, [0, -0.6, 1], [0, -0.6, 1], X),
      },
    ],
    kit: sideCable(14),
    cue: 'Start the lift from your legs and hips, then your ribs. Your arms only follow.',
    tips: ['Let the foot nearest the machine turn with you', 'Keep your arms long', 'You should feel it across the sides of your waist'],
    breathe: 'Breathe out as you sweep the handle up, in as you lower it.',
    arrows: ['hands'],
  },
  'pallof-press': {
    view: [46, 20],
    steps: [
      {
        say: 'Clip a handle to a pulley at chest height and stand side-on. Hold it to your chest in both hands and step away until the cable pulls.',
        hips: [-1, 91], lean: 2, curl: -4, legs: { to: foot(0, 15) }, arms: both([15, 126, 0], 3, [0, -0.5, 1], [0, -0.5, 1], Y),
      },
      {
        say: 'Push your hands straight out until your arms are long. Hold two seconds without turning, then bring them back.',
        hips: [-1, 91], lean: 2, curl: -4, legs: { to: foot(0, 15) }, arms: both([51.5, 126, 0], 3, [0, -0.5, 1], [0, -0.5, 1], Y),
      },
    ],
    kit: sideCable(126, 20, -92),
    cue: 'The cable tries to twist you round. The whole exercise is not letting it.',
    tips: ['Keep your chest and hips facing the front', 'Do both sides, turning round to swap', 'You should feel your whole waist hold tight'],
    breathe: 'Breathe out as you push your hands away, in as you bring them back.',
  },
  'band-pallof-press': {
    view: [46, 20],
    steps: [
      {
        say: 'Loop a band round a post at chest height. Stand side-on, hold it to your chest and step away until it is tight.',
        hips: [-1, 90], lean: 2, curl: -4, legs: { to: foot(0, 18) }, arms: both([15, 124, 0], 3, [0, -0.5, 1], [0, -0.5, 1], Y),
      },
      {
        say: 'Push your hands straight out until your arms are long. Hold two seconds without letting the band turn you, then bring them back slowly.',
        hips: [-1, 90], lean: 2, curl: -4, legs: { to: foot(0, 18) }, arms: both([51, 124, 0], 3, [0, -0.5, 1], [0, -0.5, 1], Y),
      },
    ],
    kit: b => [
      post([20, 0, -92], [20, 185, -92], 3.2, -4), post([0, 2.4, -92], [42, 2.4, -92], 2.2, -4),
      band([b.grip, [23.5, 124, -91]]), band([b.grip, [16.5, 124, -91]]), band([[23.5, 124, -91], [23.5, 124, -96], [16.5, 124, -96], [16.5, 124, -91]]),
    ],
    cue: 'The further your hands are from your chest, the harder the band twists you. Stay square.',
    tips: ['Step further away to make it harder', 'Turn round and do the other side too', 'You should feel your whole waist hold tight'],
    breathe: 'Breathe out as you push the band away, in as you bring it back.',
  },
  'landmine-rotation': {
    view: [38, 14],
    steps: [
      {
        say: 'Wedge one end of a bar in a corner or a floor holder. Bend your knees, back flat, and lift the other end to shoulder height in both hands, arms long, feet wide.',
        hips: [-4, 90], lean: 4, curl: -4, legs: turnedFeet(0), arms: both([50, 141, 0], 3, [0, -0.4, 1], [0, -0.4, 1]),
      },
      {
        say: 'Turn your hips and ribs together and swing the bar down to one hip, letting the other heel lift and turn.',
        hips: [-4, 88, 3], lean: 7, curl: -4, turn: -32, twist: -34, legs: turnedFeet(-32), arms: both([23, 103, 36], 3, [-0.6, 0, 1], [0, 0.2, 1]),
      },
      { hips: [-4, 90], lean: 4, curl: -4, legs: turnedFeet(0), arms: both([50, 141, 0], 3, [0, -0.4, 1], [0, -0.4, 1]) },
      {
        say: 'Drive it back up through the middle and down to the other hip. Keep going from side to side.',
        hips: [-4, 88, -3], lean: 7, curl: -4, turn: 32, twist: 34, legs: turnedFeet(32), arms: both([23, 103, -36], 3, [0, 0.2, 1], [-0.6, 0, 1]),
      },
    ],
    loop: 'round',
    kit: b => landmine(b.grip, [168, 6, 0]),
    cue: 'Your arms keep the same length. It is your hips and ribs that turn, not your shoulders swinging.',
    tips: ['Keep your back tall, do not bend over it', 'Slow the bar down before your hip', 'You should feel it round your whole waist'],
    breathe: 'Breathe out as you drive the bar up, in as it comes down to your hip.',
    arrows: ['hands'],
  },
  'ab-crunch-machine': {
    view: 24,
    steps: [
      {
        say: 'Set the seat so the handles are beside your ears. Sit with your back on the pad and your feet behind the rollers. Hold the handles, elbows bent.',
        ...byHead({ hips: [0, 54.5], lean: -4, legs: { to: [40, 14, 12], bend: [0.6, 1, 0.1] } }, [7, -6, 21]),
      },
      byHead({ hips: [0, 54.5], lean: 1, curl: 29, nod: 5, legs: { to: [40, 14, 12], bend: [0.6, 1, 0.1] } }, [7, -6, 21]),
      {
        say: 'Curl your chest down towards your hips, as if folding over your belly. Pause, then come back up slowly.',
        ...byHead({ hips: [0, 54.5], lean: 4, curl: 54, nod: 8, legs: { to: [40, 14, 12], bend: [0.6, 1, 0.1] } }, [7, -6, 21]),
      },
    ],
    kit: b => crunchMachine(b),
    cue: 'Pull with your belly, not your arms. Your hands only hold on.',
    tips: ['Keep your bottom on the seat', 'Start light and let your back round as you curl', 'You should feel it all down the front of your belly'],
    breathe: 'Breathe out as you curl down, in as you come back up.',
    arrows: ['hands'],
  },
  'russian-twist': {
    view: [55, 48],
    steps: [
      {
        say: 'Sit with your knees bent and heels on the floor. Lean back until your belly tightens, back straight, hands together.',
        ...SITS, arms: both([5, 57, 0], 3, [0, -0.6, 1]),
      },
      {
        say: 'Turn your ribs to one side and take your hands down towards the floor beside your hip.',
        ...SITS, twist: -48, arms: both([-6, 28, 34], 3, [-0.8, 0.3, 1], [0.3, 0.6, 0.6], X),
      },
      { ...SITS, arms: both([5, 57, 0], 3, [0, -0.6, 1]) },
      {
        say: 'Come back through the middle and turn to the other side. Lift your heels off the floor to make it harder.',
        ...SITS, twist: 48, arms: both([-6, 28, -34], 3, [0.3, 0.6, 0.6], [-0.8, 0.3, 1], X),
      },
    ],
    loop: 'round',
    cue: 'Your chest has to turn with your hands. Just waving your arms from side to side does nothing.',
    tips: ['Keep your knees still and together', 'Keep your back long, do not slump', 'You should feel it down the sides of your waist'],
    breathe: 'Breathe out as you turn to each side, in as you come through the middle.',
    arrows: ['hands'],
  },
  'medicine-ball-slam': {
    view: [24, 10],
    steps: [
      {
        say: 'Stand with your feet shoulder width, holding a soft heavy ball in both hands at your chest.',
        ...SOFT, legs: { to: foot(0, 16) }, arms: { to: [25, 122, 13], bend: [-0.2, -1, 0.6] },
      },
      {
        say: 'Reach the ball up over your head and stretch tall, coming up on to your toes.',
        hips: [2, 99], lean: 1, curl: -6, nod: -4, legs: { r: heelUp(0, 16, 26), l: heelUp(0, 16, 26) },
        arms: { upper: [177, -3], lower: [180, -6] },
      },
      {
        say: 'Throw the ball down hard just in front of your feet, pushing your hips back and pulling your ribs down with it.',
        hips: [-22, 72], lean: 58, nod: -8, legs: { to: foot(0, 16), bend: [1, 0.4, 0.35] },
        arms: { upper: [14, -2], lower: [18, -5] },
      },
      {
        say: 'Squat down with a flat back and pick the ball up in both hands. Stand and go straight into the next one.',
        hips: [-20, 41], lean: 58, curl: -5, nod: -18, legs: { to: foot(0, 16), bend: [1, 0.6, 0.6] },
        arms: { to: [33, 14, 13], bend: [-0.4, 0.2, 1] },
      },
    ],
    loop: 'round',
    kit: (b, phase) => [ball(phase >= 2 && phase <= 3 ? [33, 13, 0] : b.grip, 13)],
    cue: 'The power comes from your belly and hips folding fast, not just your arms.',
    tips: ['Use a ball that does not bounce back up', 'Keep your face out of the way of the ball', 'You should feel it in your belly and under your arms'],
    breathe: 'Breathe in as you reach up, out hard as you throw the ball down.',
  },
  'medicine-ball-twist': {
    view: [58, 12],
    steps: [
      {
        say: 'Stand side-on to a solid wall, about two steps away, feet wide, knees soft. Hold the ball in front of your belly.',
        hips: [-2, 89, 0], lean: 5, curl: -4, legs: turnedFeet(0), arms: both([27, 108, 0], 10, [-0.4, -0.6, 1]),
      },
      {
        say: 'Turn away from the wall and take the ball to your back hip, weight on your back leg.',
        hips: [-5, 85, 9], lean: 10, curl: -4, turn: -26, twist: -36, legs: turnedFeet(-26),
        arms: both([16, 95, 36], 9, [-0.8, 0, 1], [0.4, 0, 1], X),
      },
      {
        say: 'Push off that leg, turn your hips and then your ribs to the wall, and throw the ball into it.',
        hips: [0, 89, -9], lean: 5, curl: -4, turn: 48, twist: 34, legs: turnedFeet(56),
        arms: both([24, 128, -54], 9, [0, -0.4, 1], [-0.4, -0.4, 1], X),
      },
      {
        say: 'Catch it as it comes back, or pick it up, and turn straight into the next throw. Then swap sides.',
        hips: [-1, 88, -7], lean: 5, curl: -4, turn: 44, twist: 26, legs: turnedFeet(52),
        arms: both([16, 122, -44], 12, [0, -0.6, 1], [-0.4, -0.6, 1], X),
      },
    ],
    loop: 'round',
    kit: (b, phase) => {
      const flight: V3 = [16, 130, -120];
      const c = phase < 2.4 ? b.grip : phase < 2.9 ? mix3(b.grip, flight, 0.5) : phase < 3.4 ? flight : b.grip;
      return [ball(phase === 2 ? at(b.grip, [Z, -9]) : c, 10), sideWall(-133)];
    },
    cue: 'Throw with your hips first, then your ribs, then your arms. All arm and it goes nowhere.',
    tips: ['Let your back heel lift and turn', 'Keep your back tall as you turn', 'You should feel it across the sides of your waist'],
    breathe: 'Breathe in as you turn away from the wall, out hard as you throw.',
    arrows: ['hands'],
  },
  'db-side-bend': {
    view: [74, 10],
    steps: [
      {
        say: 'Stand tall with a dumbbell hanging at one side, palm facing your leg. Other hand on your hip.',
        ...SOFT, lean: 0, arms: { r: { upper: [2, 5], lower: [4, 4] }, l: ON_HIP },
      },
      {
        say: 'Bend straight sideways, towards the dumbbell, and let it slide down your leg. Stop when your other side feels stretched.',
        ...SOFT, hips: [0, 92, -4], lean: 0, side: RIGHT * 30, arms: { r: { upper: [2, 2], lower: [4, 2] }, l: { to: [1, 98, 25], bend: [-0.5, 0.6, 1] } },
      },
      {
        say: 'Pull yourself back up with the other side of your waist and stop when you are upright. Do all your reps, then swap sides.',
        ...SOFT, hips: [0, 92, -2], lean: 0, side: RIGHT * 14, arms: { r: { upper: [2, 3], lower: [4, 3] }, l: { to: [1, 98, 22.5], bend: [-0.5, 0.3, 1] } },
      },
    ],
    loop: 'round',
    kit: b => oneBell(b.armR, X, 7.5),
    cue: 'Bend only to the side, as if you were between two panes of glass. No leaning forward or back.',
    tips: ['Hold one dumbbell only, two cancel out', 'Keep your hips still', 'You should feel it on the side away from the weight'],
    breathe: 'Breathe in as you bend down, out as you pull yourself upright.',
    arrows: ['shoulders'],
  },
  'kb-windmill': {
    view: [62, 12],
    rep: 1,
    steps: [
      {
        say: 'Lift the kettlebell to one shoulder with both hands. Stand with your feet wide, toes of both turned diagonally away from it.',
        ...WINDMILL_STAND, nod: 3,
        arms: { r: { to: [16, 140, 18], bend: [0.1, -1, 0.1] }, l: { to: [22, 128, -14], bend: [0.2, -1, 0.5] } },
      },
      {
        say: 'Push it up until your arm is straight, palm forward. Look up at the bell and keep your eyes on it until you stand up again.',
        ...WINDMILL_STAND, nod: -38, look: -24,
        arms: { r: { to: [2, 195.5, 19], bend: [0.2, -0.2, 1] }, l: WINDMILL_FREE },
      },
      {
        say: 'Push your hip out to the side, under the bell, and fold over the other leg. Your free hand slides down the inside of it.',
        ...windmillFold(40, 30, [-8, 88.3, 16], -45), nod: -34, look: -76, legs: WINDMILL_FEET(0),
        arms: { r: { upper: [180, 0], lower: [180, 0] }, l: { to: [18, 69, 13], bend: [-1, 0, 0] } },
      },
      {
        say: 'Go down until your hand passes your knee, top arm still upright. Stand up the same way. After your last rep, lower the bell to your shoulder and swap sides.',
        ...windmillFold(66, 40, [-12.4, 86.4, 22], -46), nod: 0, look: -84, legs: WINDMILL_FEET(0),
        arms: { r: { upper: [180, 0], lower: [180, 0] }, l: { to: [9, 35, 12], bend: [-1, 0, 0] } },
      },
    ],
    kit: (b, phase) => kettlebell(b.armR.c, turning([RACKED, LOCKED, [-0.7, -0.5, 0.5], [-0.75, -0.5, 0.4]], phase), 8.5, X),
    cue: 'The bell stays straight above your shoulder all the time. If your arm tips, you have gone too far.',
    tips: ['Keep the leg under the bell straight', 'Fold at your hip with a long, flat back', 'Learn it with an empty hand first'],
    breathe: 'Breathe in as you fold down, out as you push back up to standing.',
    arrows: ['hands', 'hips'],
  },
  'kb-halo': {
    view: [72, 52],
    steps: [
      {
        say: 'Hold a light kettlebell upside down in front of your chest, a hand on each side of its handle. Stand tall, belly tight.',
        ...SOFT, lean: 0, arms: both([27, 133, 0], 5.5, [0, -1, 0.7]),
      },
      {
        say: 'Lift it past one ear, close to your head.',
        ...SOFT, lean: 0, arms: both([0, 160, 19], 5.5, [-0.4, -0.7, 1], [1, 0.3, -0.4], X),
      },
      {
        say: 'Take it round behind your head, letting the bell drop towards your neck, elbows up.',
        ...SOFT, lean: 0, arms: both([-15, 163, 0], 5.5, [0.2, 0.7, 0.8]),
      },
      // Round the back of the head, not through it.
      { ...SOFT, lean: 0, arms: both([-10, 165, -19], 5.5, [0.7, 0.7, 0.2], [-0.1, 0.2, 1], unit([1, 0, 1])) },
      {
        say: 'Carry on past the other ear and back to your chest. That is one circle. Then go round the other way.',
        ...SOFT, lean: 0, arms: both([0, 160, -19], 5.5, [1, 0.3, -0.4], [-0.4, -0.7, 1], X),
      },
    ],
    loop: 'round',
    kit: (b, phase) => {
      const h = turning([[0, 1, 0], [-0.5, 1, 0.45], [-0.5, -0.8, 0], [-0.6, 0.1, -0.6], [-0.5, 1, -0.45]], phase);
      return kettlebell(b.grip, h, 8, sub(b.armR.c, b.armL.c));
    },
    cue: 'The bell circles your head. Your head and ribs do not move out of its way.',
    tips: ['Keep it as close to your head as you can', 'Do not let your lower back arch', 'You should feel it all round your shoulders'],
    breathe: 'Breathe steadily, in and out once for each circle.',
    arrows: ['hands'],
  },
};

/** A wall down the figure's left-hand side. */
const sideWall = (z: number): Solid => block([14, 88, z], [176, 110, 6], 0, -30);

/** Seat, foot rollers, and a lever that brings a back pad and handles round with the chest. */
function crunchMachine(b: Body): Solid[] {
  const hub: V3 = [-6, 74, 0];
  const [tu, tf] = b.top;
  const pt = (up: number, fwd: number, z = 0): V3 => at(b.neck, [tu, up], [tf, fwd], [Z, z]);
  const foot0 = b.legR.c;
  return [
    pad([-11, 42, 0], [22, 43, 0], 6, 34), post([4, 38, 0], [4, 3, 0], 3), post([-46, 2.4, 0], [46, 2.4, 0], 2.4),
    block([-52, 52, 0], [98, 14, 32], 0, -6), post([-46, hub[1], 0], [-24, hub[1], 0], 2.4, -4),
    pad(pt(-20, -14.5), pt(-1, -14.5), 6, 30, tf),
    ...[1, -1].flatMap(s => [
      disc([hub[0], hub[1], 27 * s], Z, 4.5, 4),
      post([hub[0], hub[1], 27 * s], pt(-6, -13, 27 * s), 2.2),
      post(pt(-6, -13, 27 * s), at([b.grip[0], b.grip[1], 0], [Z, 27 * s]), 2.2),
      rod(at([b.grip[0], b.grip[1], 0], [Z, 28 * s]), at([b.grip[0], b.grip[1], 0], [Z, 14 * s]), 1.7),
    ]),
    post([-24, hub[1], -27], [-24, hub[1], 27], 2.2, -4),
    ...[1, -1].map(s => disc([foot0[0] + 9.5, foot0[1] + 6, 12 * s], Z, 5, 14, 2)),
    rod([foot0[0] + 9.5, foot0[1] + 6, -22], [foot0[0] + 9.5, foot0[1] + 6, 22], 1.6), post([foot0[0] + 9.5, foot0[1] + 6, 0], [44, 3, 0], 2.2),
  ];
}

export const SHOULDERS: Record<string, Move> = {
  ...PRESSES,
  ...RAISES,
  ...SPINS,
  ...CORE,
};
