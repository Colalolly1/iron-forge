// Pressing and flying for the chest, and the lying triceps work.

import { Angles, Body, Limb, Pose, solve } from '../body';
import {
  band, barbell, BarOptions, bench, block, disc, dumbbell, ezBar, kettlebell, pad, post, pulley, rod, smithRails, Solid, stirrup,
  tiltBench, tower, wire,
} from '../kit';
import { foot, heelUp, Move, Step } from '../move';
import { add, arc, at, cross, mix3, spin, sub, unit, V3 } from '../vec';

const X: V3 = [1, 0, 0];
const Y: V3 = [0, 1, 0];
const Z: V3 = [0, 0, 1];
const cos = (d: number) => Math.cos((d * Math.PI) / 180);
const sin = (d: number) => Math.sin((d * Math.PI) / 180);

/** A direction, on the right-hand side, as the two angles a limb takes. */
function angles(v: V3): Angles {
  const [x, y, z] = unit(v);
  return [(Math.atan2(x, -y) * 180) / Math.PI, (Math.asin(z) * 180) / Math.PI];
}

/** An arm by the way its two bones point. It swings round its joints. */
const swing = (upper: V3, lower: V3): Limb => ({ upper: angles(upper), lower: angles(lower) });

/** Painted behind the body: whoever lies on it always covers it. */
const under = (kit: Solid[], bias = -40): Solid[] => kit.map(k => ({ ...k, bias: (k.bias ?? 0) + bias }));

/** The stretch of bar between the hands goes over the body it is held above. */
const over = (kit: Solid[], bias = 30): Solid[] =>
  kit.map(k => (k.t === 'wire' || (k.t === 'rod' && Math.max(Math.abs(k.a[2]), Math.abs(k.b[2])) < 30) ? { ...k, bias } : k));

const bar = (c: V3, o: BarOptions = {}) => over(barbell(c, { plate: 16, ...o }));

/** What every exercise says: the steps, the breathing, the one thing that matters, and the checks. */
interface Words { say: string[]; breathe: string; cue: string; tips: string[] }
const words = (say: string[], breathe: string, cue: string, ...tips: string[]): Words => ({ say, breathe, cue, tips });

/** Views. Lying flat is seen from behind the head, where the elbows, the bar and the chest all show. */
const LYING: [number, number] = [-58, 36];
/** The same from further round, so the near upright of a rack stands clear of the arm. */
const SPOTTER: [number, number] = [-75, 38];
/** On a raised bench, from in front. */
const RAISED: [number, number] = [50, 18];
const STANDING: [number, number] = [62, 10];
/** For arms that work in the side view: from the feet end, so the near plate hangs clear of the head. */
const SIDE: [number, number] = [18, 12];

// ─── Lying down ─────────────────────────────────────────────────────────────

type Rest = Omit<Pose, 'arms'>;

/** Somewhere to lie: the body on it, and where its shoulder and chest are. */
interface Lie {
  pose: Rest;
  /** Right shoulder. */
  s: V3;
  /** In front of the breastbone: `down` from the neck, `off` clear of the skin. */
  chest: (down: number, off?: number) => V3;
  kit: Solid[];
}

/** Shoulder blades pinched and chest up, as for every press on a bench. */
function lie(pose: Rest, kit: Solid[]): Lie {
  const full = { reach: -2, ...pose };
  const b = solve({ ...full, arms: {} });
  return {
    pose: full, kit: under(kit), s: b.armR.a,
    chest: (down, off = 0) => at(b.neck, [b.top[0], -down], [b.top[1], 10.4 + off]),
  };
}

const PLANTED: Limb = { to: foot(46, 22), bend: [0.4, 1, 0.3] };

const FLAT = lie({ hips: [0, 53], lean: -90, curl: -8, legs: PLANTED }, bench());

const FLOOR = lie({ hips: [0, 10], lean: -90, reach: 0, legs: { to: foot(48, 17), bend: [0, 1, 0.1] } }, []);

/** Back raised to 30 degrees, sitting in the angle of the bench. */
const INCLINE = lie(
  { hips: [-8, 55.5], lean: -60, curl: -5, legs: { to: foot(38, 21), bend: [0.6, 1, 0.3] } },
  tiltBench(30, { hinge: [-10, 45, 0], seat: 28 }),
);

/** Head lower than the hips, shins hooked behind a roller. */
const DECLINE = (() => {
  const t = 15;
  const hips: V3 = [0, 62, 0];
  const up: V3 = [cos(t), sin(t), 0];
  const face: V3 = [-sin(t), cos(t), 0];
  const mid = at(hips, [face, -13]);
  const top = at(mid, [up, 30]);
  const low = at(mid, [up, -76]);
  const ankle: V3 = [58, 34, 11];
  return lie({ hips: [0, 62], lean: -90 - t, curl: -6, legs: { to: ankle, bend: [0, 1, 0.1], toes: [104, 6] } }, [
    post([low[0] + 12, low[1] - 1, 0], [low[0] + 12, 2.4, 0], 2.2), post([low[0] + 12, 2.4, -17], [low[0] + 12, 2.4, 17], 2),
    post([44, 2.4, 0], [44, 60, 0], 2.4), post([44, 2.4, -17], [44, 2.4, 17], 2),
    post([44, 42, 0], [64, 42, 0], 2),
    pad(top, low, 6, 28, face),
    disc([42, 61, 0], Z, 5, 40), disc([65, 42, 0], Z, 4.5, 40),
  ]);
})();

/** The hand above the shoulder, arm all but straight, `out` from the middle and `on` further towards the feet. */
function above(l: Lie, out: number, on = 0, reach = 57.4): V3 {
  return [l.s[0] + on, l.s[1] + Math.sqrt(reach ** 2 - (out - l.s[2]) ** 2 - on ** 2), out];
}

/** A pressing arm: the elbow sits straight under the hand, or as near as it can. */
const press = (l: Lie, hand: V3): Limb => ({ to: hand, bend: sub(at(hand, [Y, -30]), l.s) });
/** The same arm at the top. */
const locked = (hand: V3, bend: V3 = [0.6, -0.6, 1]): Limb => ({ to: hand, bend });

/** The bar on its hooks, over the eyes, near enough to lift off by straightening the arms. */
const hooked = (l: Lie, out: number): V3 => above(l, out, -18, 52);

/** Uprights with a hook each for the bar, and a safety bar each side just under the lowest it comes. */
function uprights(hook: V3, safe?: number): Solid[] {
  const x = hook[0] - 5;
  const y = hook[1] - 2.8;
  return [54, -54].flatMap(z => [
    post([x, 0, z], [x, hook[1] + 10, z], 2.2, -2), post([x - 16, 2.4, z], [x + 24, 2.4, z], 2, -2),
    rod([x, y, z], [x + 8, y, z], 1.3), rod([x + 8, y - 0.8, z], [x + 8, y + 4, z], 1.3),
    ...(safe ? [post([x, safe, z], [x + 62, safe, z], 1.7, -2)] : []),
  ]);
}

interface PressOptions extends Words {
  view?: [number, number];
  /** Half the grip. */
  out: number;
  /** Where the bar comes to: down from the neck, and clear of the skin. */
  down: number;
  off?: number;
  /** Legs held another way once the bar is up. That is a step of its own, with its own words. */
  legs?: Limb;
  kit?: Solid[];
}

/** Off the hooks, over the shoulders, down and up. */
const barPress = (l: Lie, { say, breathe, cue, tips, view = SPOTTER, ...o }: PressOptions): Move => {
  const low = l.chest(o.down, o.off ?? 1.6);
  const pose: Rest = o.legs ? { ...l.pose, legs: o.legs } : l.pose;
  const raised: Step[] = o.legs ? [{ say: say[2], ...pose, arms: locked(above(l, o.out)) }] : [];
  const rack = uprights(hooked(l, o.out), low[1] - 5);
  return {
    view, breathe, cue, tips,
    rep: 1 + raised.length,
    steps: [
      { say: say[0], ...l.pose, arms: locked(hooked(l, o.out)) },
      { say: say[1], ...l.pose, arms: locked(above(l, o.out)) },
      ...raised,
      { say: say[say.length - 1], ...pose, arms: press(l, [low[0], low[1], o.out]) },
    ],
    kit: b => [...l.kit, ...rack, ...(o.kit ?? []), ...bar(b.grip)],
  };
};

/** On rails the bar only goes straight up and down, and there are stops to set below it. */
const smithPress = (l: Lie, { say, breathe, cue, tips, view = LYING, ...o }: PressOptions): Move => {
  const low = l.chest(o.down, o.off ?? 1.6);
  const on = low[0] - l.s[0];
  const stops = [52, -52].map(z => block([low[0], low[1] - 5, z], [5, 9, 9]));
  return {
    view, breathe, cue, tips,
    rep: 1,
    steps: [
      { say: say[0], ...l.pose, arms: locked(above(l, o.out, on, 51)) },
      { say: say[1], ...l.pose, arms: locked(above(l, o.out, on)) },
      { say: say[2], ...l.pose, arms: press(l, [low[0], low[1], o.out]) },
    ],
    kit: b => [...l.kit, ...smithRails(low[0], 150), ...stops, ...bar(b.grip)],
  };
};

// ─── Dumbbells: up from the thighs and back to them ─────────────────────────

/**
 * An arm given by angles, put where it comes to instead, so that the hands come
 * straight up from the thighs. From there on it still swings round its joints.
 */
function put(l: Lie, arm: Limb): Limb {
  const { a, b, c } = solve({ ...l.pose, arms: arm }).armR;
  return { to: c, bend: sub(b, a) };
}

/** Sitting where the hips will stay, before lying back. */
const sitting = (l: Lie): Rest => ({ ...l.pose, lean: l === FLOOR ? -4 : 2, curl: -5, nod: 0 });

/** On top of a thigh, `far` of the way to the knee and `high` above it. */
const onThigh = (l: Lie, far: number, high: number): V3 => {
  const { a, b } = solve({ ...sitting(l), arms: {} }).legR;
  return add(mix3(a, b, far), [0, high, 0]);
};

/** A dumbbell stood on end on each thigh, close to the hips when the thighs slope. */
const withBells = (l: Lie, say: string): Step => ({
  say, ...sitting(l), arms: { to: l === FLOOR ? onThigh(l, 0.34, 19) : onThigh(l, 0.62, 21), bend: [-1, -0.4, 0.5] },
});

/** The handle turns from upright on the thigh to the way it is held above. */
const turning = (phase: number, along: V3, side: number): V3 => arc(Y, [along[0], along[1], along[2] * side], Math.min(1, phase));

/** A bar lying across the thighs, then brought back on the chest. */
const withBar = (l: Lie, out: number, say: string): Step[] => {
  const p = onThigh(l, 0.42, 10.5);
  const c = l.chest(21, 1.6);
  return [
    { say, ...sitting(l), arms: { to: [p[0], p[1], out], bend: [-1, -0.2, 0.5] } },
    { ...l.pose, arms: press(l, [c[0], c[1], out]) },
  ];
};

interface BellOptions extends Words {
  view?: [number, number];
  /** Elbow at the bottom: degrees out from the body's side, and below the shoulder. */
  tuck: number;
  drop: number;
  /** Which way the handles run. */
  along?: V3;
}

/** A dumbbell in each hand, once up from the thighs held the way `along` says. */
const bellsIn = (b: Body, phase: number, along: (a: Body['armR']) => V3, size = 6.5, bias = 0): Solid[] =>
  [b.armR, b.armL].flatMap((a, i) => dumbbell(a.c, turning(phase, along(a), i ? -1 : 1), size, phase >= 1 ? bias : 0));

/** An elbow `tuck` degrees out from the side of the body and `drop` below the shoulder. */
const elbowAt = (l: Lie, tuck: number, drop: number): V3 =>
  add(l.s, [28 * cos(tuck) * cos(drop), -28 * sin(drop), 28 * sin(tuck) * cos(drop)]);

const bellPress = (l: Lie, { say, breathe, cue, tips, view = LYING, ...o }: BellOptions): Move => ({
  view, breathe, cue, tips,
  rep: 1,
  steps: [
    withBells(l, say[0]),
    { say: say[1], ...l.pose, arms: locked(above(l, 18, 2)) },
    { say: say[2], ...l.pose, arms: press(l, at(elbowAt(l, o.tuck, o.drop), [Y, 30])) },
  ],
  kit: (b, phase) => [...l.kit, ...bellsIn(b, phase, () => o.along ?? Z)],
});

/** Lying flyes: the upper arm `open` degrees out from upright, the elbow with the same small bend all the way. */
const flyArm = (open: number, bend = 24, on = 0.12): Limb =>
  swing([on * sin(open), cos(open), sin(open)], [on * sin(open), cos(open - bend), sin(open - bend)]);

const fly = (l: Lie, { say, breathe, cue, tips, view = [-62, 34], kit, shut = 4 }: Words & {
  view?: [number, number];
  /** What is held in place of dumbbells. */
  kit?: (b: Body) => Solid[];
  /** How far the upper arms are from upright at the top: less brings the hands closer. */
  shut?: number;
}): Move => {
  const steps: Step[] = [
    { say: say[say.length - 2], ...l.pose, arms: put(l, flyArm(shut)) },
    { say: say[say.length - 1], ...l.pose, arms: flyArm(94) },
  ];
  return {
    view, breathe, cue, tips,
    ...(kit ? { steps } : { rep: 1, steps: [withBells(l, say[0]), ...steps] }),
    kit: (b, phase) => [...l.kit, ...(kit ? kit(b) : bellsIn(b, phase, () => X))],
  };
};

/** Upper arm tipped `back` from upright towards the head, forearm folded by `bend`, hands coming `inward`. */
const crush = (back: number, bend: number, inward = 0): Limb =>
  swing([-sin(back), cos(back), inward / 2], [-sin(back + bend), cos(back + bend), inward]);

/** The way a dumbbell's handle runs when the palms face each other and the arm swings in the side view. */
const across = (a: Body['armR']): V3 => cross(Z, unit(sub(a.c, a.b)));

const crusher = (l: Lie, { say, breathe, cue, tips, view = SIDE, back, bend, inward, start, kit }: Words & {
  view?: [number, number]; back: number; bend: number; inward?: number; start: Step[]; kit: (b: Body, phase: number) => Solid[];
}): Move => ({
  view, breathe, cue, tips,
  rep: start.length,
  steps: [
    ...start,
    { say: say[0], ...l.pose, arms: put(l, crush(back, 4, inward)) },
    { say: say[1], ...l.pose, arms: crush(back, bend, inward) },
  ],
  kit: (b, phase) => [...l.kit, ...kit(b, phase)],
});

// ─── Standing ───────────────────────────────────────────────────────────────

/** One foot ahead of the other, chest up, leaning in a touch against the pull. */
const stance = (lean = 8): Rest => ({
  hips: [0, 90], lean, curl: -5, nod: -3, reach: -1,
  legs: { l: { to: foot(24, 10) }, r: heelUp(-26, 10, 34) },
});

/**
 * An arm carried round from one direction to another with the elbow kept at the
 * same small bend: what a fly is, whichever way it runs.
 */
function sweep(from: V3, to: V3, bend = 24): [Limb, Limb] {
  const [a, b] = [unit(from), unit(to)];
  const axis = unit(cross(a, b));
  return [swing(a, spin(a, axis, bend)), swing(b, spin(b, axis, bend))];
}

/** The way a handle runs in a hand that a fly carries: square to the arm's swing. */
const upright = (a: Body['armR']): V3 => unit(cross(sub(a.b, a.a), sub(a.c, a.b)));

/** A cable from a column on each side to a handle in each hand. */
const cables = (x: number, high: number, z: number, tall = 205, hands: ('armR' | 'armL')[] = ['armR', 'armL']) => (b: Body): Solid[] =>
  hands.flatMap(k => {
    const side = k === 'armR' ? z : -z;
    const c = b[k].c;
    const from = pulley(x, high, side, c);
    return [...tower(x, high, side, tall), ...stirrup(c, from, upright(b[k])), wire([from, at(c, [unit(sub(from, c)), 9])])];
  });

const standFly = (o: Words & {
  /** The upper arms, open and closed. */
  from: V3; to: V3;
  /** Degrees one arm goes above and the other below, for hands that cross. */
  cross?: number;
  view?: [number, number]; lean?: number; kit: (b: Body) => Solid[];
}): Move => {
  const { say, breathe, cue, tips, view = STANDING } = o;
  const [open, shut] = sweep(o.from, o.to);
  const pose = stance(o.lean);
  const up = (l: Limb, k: number): Limb => ({ upper: [l.upper![0] + k, l.upper![1]], lower: [l.lower![0] + k, l.lower![1]] });
  return {
    view, breathe, cue, tips,
    steps: [
      { say: say[0], ...pose, arms: open },
      { say: say[1], ...pose, arms: o.cross ? { r: up(shut, o.cross), l: up(shut, -o.cross) } : shut },
    ],
    kit: o.kit,
  };
};

// ─── Machines ───────────────────────────────────────────────────────────────

/** Sitting back against an upright pad. */
const seated = (lean = -10): Rest => ({
  hips: [0, 54], lean, curl: -4, nod: 4, reach: -1.5, legs: { to: foot(40, 17), bend: [0.6, 1, 0.2] },
});

/** The seat and back pad of a machine, on one column. */
function chair(lean = -10, tall = 150): Solid[] {
  const up: V3 = [sin(lean), cos(lean), 0];
  const face: V3 = [cos(lean), -sin(lean), 0];
  const low = at([0, 54, 0], [face, -13.5], [up, -6]);
  const top = at(low, [up, 66]);
  return under([
    pad([-10, 41, 0], [24, 41, 0], 6, 34), pad(low, top, 6, 30, face),
    post([6, 38, 0], [6, 3, 0], 2.4), post([-34, 2.4, 0], [30, 2.4, 0], 2.2), post([26, 2.4, -20], [26, 2.4, 20], 2),
    post([-34, 2.4, -24], [-34, 2.4, 24], 2), post([-30, 3, 0], [-30, tall, 0], 2.6), post([-30, 78, 0], at(low, [up, 36], [face, -3]), 2),
  ]);
}

/** A pressing machine: seat, and a lever each side from its pivot to the handle. */
const machinePress = (o: Words & {
  lean?: number; view?: [number, number];
  /** The way it is pushed, and where the elbow starts: back, down and out from the shoulder. */
  push: V3; elbow: V3; end: number; start?: number;
  /** From the middle of the handle's path to the lever's pivot. */
  pivot: V3; tall?: number; plates?: boolean;
}): Move => {
  const { say, breathe, cue, tips, view = [48, 14], lean = -10 } = o;
  const pose = seated(lean);
  const s = solve({ ...pose, arms: {} }).armR.a;
  const push = unit(o.push);
  const e = at(s, [unit(o.elbow), 28]);
  const from = at(e, [push, 29.8]);
  const first: V3 = [from[0], from[1], o.start ?? from[2]];
  // Straight along the push from there, until the arm is all but straight.
  const gap: V3 = [first[0] - s[0], first[1] - s[1], o.end - s[2]];
  const ahead = gap[0] * push[0] + gap[1] * push[1];
  const far = Math.sqrt(57 ** 2 - gap[0] ** 2 - gap[1] ** 2 - gap[2] ** 2 + ahead ** 2) - ahead;
  const last: V3 = [first[0] + push[0] * far, first[1] + push[1] * far, o.end];
  // Both ends of the path sit the same way from the pivot, as on a real lever.
  const mid = mix3(first, last, 0.5);
  const hub = add(mid, o.pivot);
  const bend = sub(e, s);
  return {
    view, breathe, cue, tips,
    steps: [
      { say: say[0], ...pose, arms: { to: first, bend } },
      { say: say[1], ...pose, arms: { to: last, bend } },
    ],
    kit: b => [
      ...chair(lean, o.tall),
      ...[1, -1].flatMap(k => {
        const c = k > 0 ? b.armR.c : b.armL.c;
        const out = 13 * k;
        const h: V3 = [hub[0], hub[1], (mid[2] + 13) * k];
        const elbow: V3 = [c[0], c[1], c[2] + out];
        return [
          rod(at(c, [Z, -7 * k]), elbow, 1.7), post(elbow, h, 2.4),
          disc(h, Z, 4.5, 5),
          post(h, [h[0], h[1], 0], 2, -60),
          ...(o.plates ? [disc(at(mix3(elbow, h, 0.82), [Z, 13 * k]), Z, 15, 5), rod(mix3(elbow, h, 0.82), at(mix3(elbow, h, 0.82), [Z, 20 * k]), 1.6)] : []),
        ];
      }),
    ],
  };
};

/** The top of a fly machine: a beam over the head with a hinge above each shoulder. */
const flyTop = (b: Body): Solid[] => {
  const x = b.armR.a[0];
  return [
    ...chair(-4, 158), post([-30, 156, 0], [x, 156, 0], 2.4),
    ...[b.armR, b.armL].flatMap(a => [post([x, 156, 0], [x, 156, a.a[2]], 2.4), disc([x, 156, a.a[2]], Y, 4.5, 5)]),
  ];
};

/** Both hands under one dumbbell, the whole arm `back` from upright with the elbows a little bent. */
const pull = (back: number): Limb =>
  swing([-sin(back), cos(back), -0.05], [-0.9 * sin(back + 20), 0.9 * cos(back + 20), -0.42]);

export const BENCH: Record<string, Move> = {
  // ─── Barbell on the bench and the floor ───
  'bb-bench-press': barPress(FLAT, {
    out: 36, down: 19,
    ...words([
      'Set the safety bars just below your chest to catch a stuck bar. None? Have someone stand by. Lie with your eyes under the bar, feet flat, shoulder blades pinched.',
      'Hold the bar a bit wider than your shoulders, palms facing your feet, thumbs right round. Straighten your arms to lift it off its hooks and over your shoulders.',
      'Lower it to your lower chest, elbows about halfway out from your sides. Touch lightly, then press up and back over your shoulders.',
    ], 'Breathe in as you lower the bar, out as you press it up.',
    'Stack your wrists over your elbows: at the bottom your forearms point straight up.',
    'To finish, straighten your arms and move it back onto the hooks', 'Chest up, feet flat, bum on the bench the whole time', 'You should feel it across your chest and the backs of your arms'),
  }),
  'close-grip-bench': barPress(FLAT, {
    out: 20, down: 26,
    ...words([
      'Set the safety bars just below your chest to catch a stuck bar. None? Have someone stand by. Lie with your eyes under the bar, feet flat, shoulder blades pinched.',
      'Hold the bar with your hands shoulder-width apart, thumbs right round. Straighten your arms to lift it off its hooks and over your shoulders.',
      'Lower it to the bottom of your chest, elbows close to your sides. Then press up until your arms are straight.',
    ], 'Breathe in as you lower the bar, out as you press it up.',
    'Shoulder width is close enough. Any narrower only bends your wrists.',
    'Slide your elbows down past your ribs, not out wide', 'To finish, straighten your arms and move it back onto the hooks', 'You should feel it in the backs of your arms'),
  }),
  'reverse-grip-bench': barPress(FLAT, {
    out: 28, down: 25,
    ...words([
      'Set the safety bars just below your chest, to catch the bar, and ask someone to help. Lie with your eyes under the bar, feet flat, shoulder blades pinched.',
      'Hold the bar just wider than your shoulders, palms facing your head, thumbs right round. Your helper lifts it off its hooks and over your shoulders.',
      'Lower it to the bottom of your chest, elbows close to your sides. Then press up and back over your shoulders.',
    ], 'Breathe in as you lower the bar, out as you press it up.',
    'Have your helper guide the bar back too. It is awkward to hook with your hands this way round.',
    'Keep your wrists straight, not folded back', 'Start with an empty bar until the grip feels steady', 'You should feel it in your upper chest and the backs of your arms'),
  }),
  'spoto-press': barPress(FLAT, {
    out: 36, down: 19, off: 5,
    ...words([
      'Set the safety bars just below your chest to catch a stuck bar. None? Have someone stand by. Lie with your eyes under the bar, feet flat, shoulder blades pinched.',
      'Hold the bar a bit wider than your shoulders, palms facing your feet, thumbs right round. Straighten your arms to lift it off its hooks and over your shoulders.',
      'Lower the bar and stop it dead two fingers above your lower chest. Hold it still for a second, then press up.',
    ], 'Breathe in on the way down, hold it while the bar is still, out as you press.',
    'The bar never touches you. Stop it in the same spot every time, without sinking.',
    'Forearms stay upright while you hold it', 'To finish, straighten your arms and move it back onto the hooks', 'You should feel your chest work hardest in the pause'),
  }),
  'board-press': barPress(FLAT, {
    out: 34, down: 19, off: 9.6,
    kit: [2, 6].map(h => pad(FLAT.chest(5, h), FLAT.chest(32, h), 4, 13, sub(FLAT.chest(0, 1), FLAT.chest(0)), 22)),
    ...words([
      'Set the safety bars just below the top of the boards. Lie with your eyes under the bar, feet flat. A partner holds two thick boards lengthways on your chest.',
      'Hold the bar a bit wider than your shoulders, palms facing your feet, thumbs right round. Straighten your arms to lift it off its hooks and over your shoulders.',
      'Lower the bar until it touches the boards and pause there, keeping hold of the weight. Then press up until your arms are straight.',
    ], 'Breathe in as you lower the bar to the boards, out as you press it up.',
    'Touch the boards softly. Don\'t drop onto them or let the bar sink in.',
    'Keep your elbows only halfway out from your sides', 'To finish, straighten your arms and move it back onto the hooks', 'You should feel it in the backs of your arms near the top'),
  }),
  'larsen-press': barPress(FLAT, {
    out: 36, down: 19, legs: { upper: [88, 5], lower: [88, 5] },
    ...words([
      'Set the safety bars just below your chest to catch a stuck bar. None? Have someone stand by. Lie with your eyes under the bar, feet flat, shoulder blades pinched.',
      'Hold the bar a bit wider than your shoulders, thumbs right round. Straighten your arms to lift it off its hooks and over your shoulders, feet still down.',
      'Now lift your legs and hold them out straight in front of you, level with the bench.',
      'With your legs still held out, lower the bar to your lower chest, elbows about halfway out. Touch, then press up.',
    ], 'Breathe in as you lower the bar, out as you press it up.',
    'Your legs stay up and still, so your chest and arms do it all with no push from your feet.',
    'Use less weight than on a normal bench press', 'To finish, put your feet down, then hook the bar', 'You should feel it across your chest, with your stomach tight'),
  }),
  'guillotine-press': barPress(FLAT, {
    // Further round still: hands this wide are close to the uprights.
    out: 43, down: 4, off: 0.5, view: [-88, 40],
    ...words([
      'Use a light bar and have someone stand by. Set the safety bars just higher than your neck, so the bar can\'t reach it. Lie with your eyes under the bar, feet flat.',
      'Take a wide grip, thumbs right round. Straighten your arms to lift the bar off its hooks, and hold it above your neck.',
      'Lower it slowly towards the base of your neck, elbows straight out to the sides. Stop two fingers above it, then press up.',
    ], 'Breathe in as you lower the bar slowly, out as you press it up.',
    'The bar never touches your neck. Keep it light and slow, and never do this one alone.',
    'Learn the ordinary bench first. Shoulder pinches? Stop', 'To finish, straighten your arms and move it back onto the hooks', 'You should feel it high across your chest'),
  }),
  'bb-floor-press': barPress(FLOOR, {
    out: 36, down: 19, off: 14,
    ...words([
      'Set the hooks of a rack, the frame that holds the bar, within reach lying down. Safety bars just below where the bar stops, or a helper. Eyes under the bar, knees bent.',
      'Hold the bar a bit wider than your shoulders, palms facing your feet, thumbs right round. Straighten your arms to lift it off its hooks and over your shoulders.',
      'Lower it until your upper arms rest on the floor, about halfway out from your sides. Pause there, then press up.',
    ], 'Breathe in as your arms come down to the floor, out as you press up.',
    'Set your arms down softly and stop before you press. No bounce off the floor.',
    'Keep your wrists straight over your elbows', 'To finish, straighten your arms and move it back onto the hooks', 'You should feel it in your chest and the backs of your arms'),
  }),
  'bb-incline-press': barPress(INCLINE, {
    out: 31, down: 10.5, view: RAISED,
    ...words([
      'Raise the back of the bench to about 30 degrees. Set the safety bars just below your upper chest. None? Have someone stand by. Sit right back, feet flat.',
      'Hold the bar just wider than your shoulders, palms forward, shoulder blades pinched. Straighten your arms to lift it off its hooks and over your shoulders.',
      'Lower it to your upper chest, just below your collarbones, elbows under the bar. Then press straight up.',
    ], 'Breathe in as you lower the bar, out as you press it up.',
    'The bar meets your upper chest, higher up than on a flat bench.',
    'Press towards the ceiling, not out in front of you', 'To finish, straighten your arms and move it back onto the hooks', 'You should feel it in your upper chest and front shoulders'),
  }),
  'bb-decline-press': barPress(DECLINE, {
    out: 35, down: 21,
    ...words([
      'Set the safety bars just below your chest and have someone stand by. Hook your feet behind the rollers, then lie back, head low, eyes under the bar.',
      'Hold the bar a bit wider than your shoulders, palms facing your feet, thumbs right round. Straighten your arms to lift it off its hooks and over your shoulders.',
      'Lower it to the bottom of your chest, elbows about halfway out from your sides. Touch, then press straight up.',
    ], 'Breathe in as you lower the bar, out as you press it up.',
    'Bring the bar to the bottom of your chest. If it lands higher, it is drifting towards your neck.',
    'Hook the bar back before you unhook your feet', 'Sit up slowly at the end: your head has been low', 'You should feel it in your lower chest'),
  }),

  // ─── Smith machine ───
  'smith-bench': smithPress(FLAT, {
    out: 36, down: 19,
    ...words([
      'Place the bench so the bar comes down to your lower chest, and set the stops on the rails just below your chest. Lie back, feet flat, shoulder blades pinched.',
      'Grip a bit wider than your shoulders. Push the bar up until your arms are straight, and turn it with your wrists to free its hooks.',
      'Lower it until it touches your lower chest, forearms upright. Then press up until your arms are straight.',
    ], 'Breathe in as you lower the bar, out as you press it up.',
    'The bar only goes straight up and down, so test the bench\'s place with no weight on first.',
    'To finish, straighten your arms and turn the bar until it hooks', 'Keep your shoulder blades pinched and your feet flat', 'You should feel it across your chest'),
  }),
  'smith-incline-bench': smithPress(INCLINE, {
    out: 31, down: 10.5, view: RAISED,
    ...words([
      'Raise the bench back about 30 degrees and place it so the bar meets your upper chest. Set the stops on the rails just below that. Sit right back.',
      'Grip just wider than your shoulders. Push the bar up until your arms are straight, and turn it with your wrists to free its hooks.',
      'Lower it to your upper chest, just below your collarbones. Then press up until your arms are straight.',
    ], 'Breathe in as you lower the bar, out as you press it up.',
    'If the bar heads for your neck or your stomach, move the bench, not your arms.',
    'To finish, straighten your arms and turn the bar until it hooks', 'Keep your chest up and your back against the bench', 'You should feel it in your upper chest'),
  }),
  'smith-decline-bench': smithPress(DECLINE, {
    out: 35, down: 21,
    ...words([
      'Place a decline bench so the bar meets the bottom of your chest. Set the stops on the rails just below that. Hook your feet, then lie back.',
      'Grip a bit wider than your shoulders. Push the bar up until your arms are straight, and turn it with your wrists to free its hooks.',
      'Lower it until it touches the bottom of your chest, elbows about halfway out. Then press up until your arms are straight.',
    ], 'Breathe in as you lower the bar, out as you press it up.',
    'Test where the bar lands with no weight on. It should never come down near your neck.',
    'To finish, straighten your arms and turn the bar until it hooks', 'Keep your legs hooked tight until the bar is back', 'You should feel it in your lower chest'),
  }),
  'smith-close-grip-bench': smithPress(FLAT, {
    out: 20, down: 26,
    ...words([
      'Place the bench so the bar comes down to the bottom of your chest, and set the stops on the rails just below that. Lie back, feet flat.',
      'Hold the bar with your hands shoulder-width apart. Push it up until your arms are straight, and turn it with your wrists to free its hooks.',
      'Lower it to the bottom of your chest, elbows close to your sides. Then press up until your arms are straight.',
    ], 'Breathe in as you lower the bar, out as you press it up.',
    'Your elbows travel down beside your ribs. If they swing out wide, your chest takes over.',
    'To finish, straighten your arms and turn the bar until it hooks', 'Keep your wrists straight', 'You should feel it in the backs of your arms'),
  }),

  // ─── Dumbbells and kettlebell ───
  'db-bench-press': bellPress(FLAT, {
    tuck: 55, drop: 24,
    ...words([
      'Sit near the end of a flat bench, feet flat, with a dumbbell stood on end on each thigh.',
      'Lie back, helping each one up with a nudge from your thigh. Press them up over your shoulders, palms facing your feet, shoulder blades pinched.',
      'Lower them to the sides of your chest, elbows about halfway out. Then press up and slightly in, without knocking them together.',
    ], 'Breathe in as you lower the dumbbells, out as you press them up.',
    'Each dumbbell stays right above its elbow, all the way down and up.',
    'Stop when the handles are level with your chest', 'To finish, lift your knees to meet the dumbbells and rock up', 'You should feel your chest stretch at the bottom'),
  }),
  'db-incline-press': bellPress(INCLINE, {
    tuck: 52, drop: 34, view: RAISED,
    ...words([
      'Raise the back of the bench a third of the way up, about 30 degrees. Sit down, feet flat, with a dumbbell stood on end on each thigh.',
      'Lean back, helping each one up with a nudge from your thigh. Press them up over your shoulders, palms facing forward, shoulder blades pinched.',
      'Lower them to the sides of your upper chest, elbows under your hands. Then press back up over your shoulders.',
    ], 'Breathe in as you lower the dumbbells, out as you press them up.',
    'Press towards the ceiling, not out in front of you.',
    'Your lower back stays where it is as you press', 'To finish, bring them down to your thighs before you stand', 'You should feel it in your upper chest'),
  }),
  'db-decline-press': bellPress(DECLINE, {
    tuck: 58, drop: 18,
    ...words([
      'Sit on the high end of a decline bench and hook your feet behind the rollers. Stand a dumbbell on end on each thigh.',
      'Lie back slowly with the dumbbells held close to your chest. Press them up over your shoulders, palms facing your feet.',
      'Lower them to the sides of your lower chest, forearms upright. Then press back up over your shoulders.',
    ], 'Breathe in as you lower the dumbbells, out as you press them up.',
    'Press straight up at the ceiling. If the dumbbells drift back, they end up over your face.',
    'Keep your legs hooked and your shoulder blades pinched', 'To finish, hold them to your chest and sit up, or hand them over', 'You should feel it in your lower chest'),
  }),
  'db-neutral-grip-press': bellPress(FLAT, {
    tuck: 28, drop: 24, along: X,
    ...words([
      'Sit near the end of a flat bench, feet flat, with a dumbbell stood on end on each thigh.',
      'Lie back, helping each one up with a nudge from your thigh. Press them up over your shoulders with your palms facing each other.',
      'Lower them beside your chest, elbows close to your sides. Then press straight up, palms still facing each other.',
    ], 'Breathe in as you lower the dumbbells, out as you press them up.',
    'Your elbows go down past your ribs, not out to the sides.',
    'Keep your forearms upright and your shoulder blades pinched', 'To finish, lift your knees to meet the dumbbells and rock up', 'You should feel it in your chest and the backs of your arms'),
  }),
  'db-floor-press': bellPress(FLOOR, {
    tuck: 48, drop: 11,
    ...words([
      'Sit on the floor, knees bent, feet flat, with a dumbbell stood on end on each thigh, close to your hips.',
      'Hold them to your chest and lie back. Press them up over your shoulders, arms straight, palms facing your feet.',
      'Lower them until your upper arms rest on the floor, about halfway out from your sides. Pause, then press up.',
    ], 'Breathe in as your arms come down to the floor, out as you press up.',
    'Let your upper arms settle on the floor for a moment before each press. No bounce.',
    'Keep each dumbbell right above its elbow', 'To finish, rest your arms down and roll each one off to the side', 'You should feel it in your chest and the backs of your arms'),
  }),
  'db-squeeze-press': {
    view: LYING,
    rep: 1,
    steps: [
      withBells(FLAT, 'Sit near the end of a flat bench, feet flat, with a dumbbell stood on end on each thigh.'),
      {
        say: 'Lie back and press them up over your chest, palms facing each other. Bring them side by side and push them hard into one another.',
        ...FLAT.pose, arms: locked(above(FLAT, 6.8, 4)),
      },
      {
        say: 'Still pushing them together, lower them until they touch the middle of your chest. Then press straight up.',
        ...FLAT.pose, arms: { to: [FLAT.chest(15)[0], FLAT.chest(15, 7)[1], 6.8], bend: [0.6, -0.5, 1] },
      },
    ],
    kit: (b, phase) => [...FLAT.kit, ...bellsIn(b, phase, () => X, 6.5, 25)],
    breathe: 'Breathe in as you lower the dumbbells, out as you press them up.',
    cue: 'Never let the dumbbells come apart. The squeeze is what works your chest.',
    tips: ['Keep your shoulder blades pinched on the bench', 'To finish, lift your knees to meet the dumbbells and rock up', 'You should feel it down the middle of your chest'],
  },
  'single-arm-db-bench': (() => {
    const l: Limb = { to: [-10, 65, 4], bend: [0.2, -0.4, 1], open: true, fingers: [90, -60] };
    const start = withBells(FLAT, 'Sit near the end of a flat bench, feet wide and flat, with one dumbbell stood on end on your thigh. Steady it with both hands.');
    const p = onThigh(FLAT, 0.62, 21);
    return {
      view: LYING,
      rep: 1,
      steps: [
        { ...start, arms: { r: start.arms as Limb, l: { to: [p[0] - 2, p[1] - 5, -p[2] + 7], bend: [-0.6, -0.8, 0.5], open: true } } },
        {
          say: 'Lie back, taking the dumbbell with you, and press it up over your shoulder, palm facing your feet. Rest your free hand on your stomach.',
          ...FLAT.pose, arms: { r: locked(above(FLAT, 18, 2)), l },
        },
        {
          say: 'Lower it to the side of your chest, forearm upright, without rolling towards it. Then press up. Swap arms after your reps.',
          ...FLAT.pose, arms: { r: press(FLAT, at(elbowAt(FLAT, 55, 24), [Y, 30])), l },
        },
      ],
      kit: (b: Body, phase: number) => [...FLAT.kit, ...bellsIn(b, phase, () => Z).slice(0, 3)],
      breathe: 'Breathe in as you lower the dumbbell, out as you press it up.',
      cue: 'The weight will try to tip you off the bench. Keep both shoulders and both hips flat on it.',
      tips: ['Press your feet into the floor to stay steady', 'Use both hands to bring it down to your thigh at the end', 'You should feel it in your chest, with your middle holding firm'],
    };
  })(),
  'kb-floor-press': (() => {
    const l: Limb = { ...swing([0.6, -0.19, 0.78], [0.6, -0.05, 0.8]), open: true };
    const c = FLOOR.chest(16, 9);
    const high = above(FLOOR, 19, 2);
    const hug = (out: number): Limb => ({ to: [c[0], c[1], out], bend: [0.6, -0.6, 1] });
    return {
      view: LYING,
      rep: 2,
      steps: [
        {
          say: 'Lie on your side facing the kettlebell. Take the handle in both hands, pull it to your chest and roll onto your back, knees bent.',
          ...FLOOR.pose, arms: { r: hug(6), l: hug(1) },
        },
        { ...FLOOR.pose, arms: { r: { to: [high[0], high[1] - 9, 14], bend: [0.6, -0.6, 1] }, l: { to: [high[0], high[1] - 9, -9], bend: [0.6, -0.6, 1] } } },
        {
          say: 'Press it up over one shoulder with both hands, then let go with the other. The ball rests on the back of your forearm, wrist straight.',
          ...FLOOR.pose, arms: { r: locked(high), l },
        },
        {
          say: 'Lower it until your upper arm rests on the floor, about halfway out from your side. Pause, then press up. Swap arms after your reps.',
          ...FLOOR.pose, arms: { r: press(FLOOR, at(elbowAt(FLOOR, 45, 11), [Y, 30])), l },
        },
      ],
      kit: (b: Body) => kettlebell(at(b.armR.c, [[0.1, -0.45, 0.9], 2.5]), [0.1, -0.45, 0.9], 8, X),
      breathe: 'Breathe in as your arm comes down to the floor, out as you press up.',
      cue: 'Keep your wrist straight and your forearm upright, so the kettlebell never drags your hand back.',
      tips: ['Keep both shoulders flat on the floor', 'To finish, take it in both hands and roll to that side', 'You should feel it in your chest and the back of your arm'],
    };
  })(),

  // ─── Flyes and the pullover ───
  'db-fly': fly(FLAT, words([
    'Sit near the end of a flat bench, feet flat, with a light dumbbell stood on end on each thigh.',
    'Lie back and press them up over your chest, close together, palms facing each other. Bend your elbows slightly.',
    'Open your arms wide until your hands are level with your chest. Then bring them up the same way, as if hugging a barrel.',
  ], 'Breathe in as your arms open, out as you bring them back together.',
  'Pick one small bend in your elbows and keep it. If they bend and straighten, it has turned into a press.',
  'Lower slowly and stop at a gentle stretch', 'To finish, bring them in to your chest, then sit up', 'You should feel it across your chest, not in your arms')),
  'db-incline-fly': fly(INCLINE, {
    view: [58, 18],
    ...words([
      'Raise the back of the bench a third of the way up, about 30 degrees. Sit down, feet flat, a light dumbbell stood on end on each thigh.',
      'Lean back and press them up over your shoulders, close together, palms facing each other. Bend your elbows slightly.',
      'Open your arms out to the sides until your hands are just above shoulder height. Then bring them up in the same wide curve.',
    ], 'Breathe in as your arms open, out as you bring them back together.',
    'Move only at the shoulders: the bend in your elbows is the same at the top and at the bottom.',
    'Use lighter weights than you press', 'To finish, bring them down to your thighs before you stand', 'You should feel it high on your chest'),
  }),
  'db-decline-fly': fly(DECLINE, words([
    'Sit on the high end of a decline bench and hook your feet behind the rollers. Stand a light dumbbell on end on each thigh.',
    'Lie back slowly with the dumbbells close to your chest. Press them up, close together, palms facing each other, elbows slightly bent.',
    'Open your arms until your hands are level with your chest. Then bring them up in the same wide curve.',
  ], 'Breathe in as your arms open, out as you bring them back together.',
  'Open your arms straight out from your shoulders, not up towards your head.',
  'Keep the same small bend in your elbows', 'To finish, hold them to your chest and sit up slowly', 'You should feel it in your lower chest')),
  'incline-cable-fly': fly(INCLINE, {
    view: [58, 18], shut: -2, kit: cables(-46, 14, 96, 150),
    ...words([
      'Put a bench at about 30 degrees midway between two low pulleys. Take one handle, then the other, and lie back. Hold them over your shoulders, palms facing each other.',
      'With your elbows slightly bent, let your arms open until your hands are just above shoulder height. Then bring them up in the same wide curve.',
    ], 'Breathe in as the cables open your arms, out as you bring your hands together.',
    'Keep one small bend in your elbows. Your arms swing from the shoulders, they don\'t push.',
    'Keep your back against the bench as your arms open', 'To finish, bring your hands to your chest, then sit up', 'You should feel your upper chest squeeze as your hands meet'),
  }),
  'db-pullover': {
    view: [-24, 14],
    rep: 1,
    steps: [
      { ...withBells(FLAT, 'Sit near the end of a flat bench, feet flat, with one dumbbell stood on end on your thighs. Cup both palms under its top end.'), arms: { to: [onThigh(FLAT, 0.62, 0)[0], onThigh(FLAT, 0.62, 25)[1], 4], bend: [-1, -0.4, 0.8] } },
      {
        say: 'Lie back with your head near the other end, and press the dumbbell up over your chest. It hangs from your palms, elbows slightly bent.',
        ...FLAT.pose, arms: put(FLAT, pull(-15)),
      },
      { ...FLAT.pose, arms: pull(34) },
      {
        say: 'Lower it in a curve behind your head until your upper arms are beside your ears. Then pull it back over your chest the same way.',
        ...FLAT.pose, arms: pull(83),
      },
    ],
    kit: b => [...FLAT.kit, ...dumbbell(at(b.grip, [Y, -8]), Y, 7.5)],
    breathe: 'Breathe in as the dumbbell goes back, out as you pull it over your chest.',
    cue: 'Keep your ribs down. If your lower back lifts off the bench, you have gone too far.',
    tips: ['First check that the ends of the dumbbell are screwed on tight', 'To finish, lower it to your chest and sit up holding it', 'You should feel a stretch down your chest and sides'],
  },

  // ─── Lying down for the backs of the arms ───
  'jm-press': (() => {
    const low: V3 = [-50, 70, 19];
    const hook = hooked(FLAT, 19);
    return {
      view: [24, 34],
      rep: 1,
      steps: [
        {
          say: 'Use a light bar, safety bars just higher than your throat. No safety bars? Skip this one. Lie with your eyes under the bar, feet flat, hands shoulder-width apart.',
          ...FLAT.pose, arms: locked(hook, [1, 0, 0.3]),
        },
        {
          say: 'Straighten your arms to lift the bar off its hooks. Bring it forward until it is over your upper chest.',
          ...FLAT.pose, arms: locked(above(FLAT, 19, 2), [1, 0, 0.3]),
        },
        {
          say: 'Bend your elbows towards your feet and lower the bar straight down. Stop a hand\'s width above your throat, then press up.',
          ...FLAT.pose, arms: { to: low, bend: [1, 0, 0.25] },
        },
      ],
      kit: (b: Body) => [...FLAT.kit, ...uprights(hook, low[1] - 5), ...bar(b.grip, { half: 66, plate: 11 })],
      breathe: 'Breathe in as you lower the bar, out as you press it up.',
      cue: 'Your elbows stay up and point at your feet, never out to the sides. That keeps the work in your arms.',
      tips: ['Stop when your forearms meet your upper arms', 'To finish, straighten your arms and move it back onto the hooks', 'You should feel it in the backs of your arms'],
    };
  })(),
  'skull-crusher': crusher(FLAT, {
    back: 0, bend: 124, kit: b => bar(b.grip, { half: 66, plate: 11 }),
    start: withBar(FLAT, 17.5, 'Sit near the end of a flat bench, feet flat, with a light bar across your thighs. Hold it with your hands shoulder-width apart, palms down.'),
    ...words([
      'Lie back, bringing the bar in to your chest. Press it up over your shoulders until your arms are straight.',
      'Bending only at the elbows, lower the bar slowly to just above your forehead. Then straighten your arms again.',
    ], 'Breathe in as the bar comes down to your forehead, out as you straighten your arms.',
    'Your upper arms stay upright and still. Only your forearms move.',
    'Keep your elbows shoulder-width apart, not drifting out', 'To finish, lower the bar to your chest and sit up with it', 'You should feel it in the backs of your arms'),
  }),
  'ez-skull-crusher': crusher(FLAT, {
    back: 20, bend: 100, inward: -0.1, kit: b => over(ezBar(b.grip, { half: 56, plate: 11 })),
    start: withBar(FLAT, 14, 'Sit near the end of a flat bench with an EZ bar, the zigzag one, across your thighs. Hold its inner slopes, palms turned slightly in.'),
    ...words([
      'Lie back, bringing the bar in to your chest. Press it up over your shoulders, then tip your straight arms a little towards your head.',
      'Bending only at the elbows, lower the bar slowly to just behind the top of your head. Then straighten your arms again.',
    ], 'Breathe in as the bar goes back behind your head, out as you straighten your arms.',
    'Set your upper arms at that slight tilt and leave them there. Only your forearms move.',
    'Keep your elbows pointing up, not out to the sides', 'To finish, lower the bar to your chest and sit up with it', 'You should feel it in the backs of your arms'),
  }),
  'incline-skull-crusher': crusher(INCLINE, {
    back: 22, bend: 110, inward: -0.1, kit: b => over(ezBar(b.grip, { half: 56, plate: 11 })),
    start: withBar(INCLINE, 14, 'Raise the back of the bench about 30 degrees. Sit with an EZ bar, the zigzag one, across your thighs, hands on its inner slopes.'),
    ...words([
      'Lean back, bringing the bar in to your chest. Press it up over your head until your arms are straight and tipped slightly back.',
      'Bending only at the elbows, lower the bar slowly behind the top of your head. Then straighten your arms again.',
    ], 'Breathe in as the bar goes back behind your head, out as you straighten your arms.',
    'Your upper arms don\'t move. If your elbows swing forward, it turns into a press.',
    'Keep your elbows close, pointing at the ceiling', 'To finish, bring the bar to your chest, then your thighs', 'You should feel a long stretch in the backs of your arms'),
  }),
  'db-skull-crusher': crusher(FLAT, {
    view: [-32, 20], back: 4, bend: 124, kit: (b, phase) => bellsIn(b, phase, across),
    start: [withBells(FLAT, 'Sit near the end of a flat bench, feet flat, with a light dumbbell stood on end on each thigh.')],
    ...words([
      'Lie back and press them up over your shoulders until your arms are straight, palms facing each other.',
      'Bending only at the elbows, lower the dumbbells slowly to either side of your head. Then straighten your arms again.',
    ], 'Breathe in as the dumbbells come down, out as you straighten your arms.',
    'Keep your upper arms pointing at the ceiling, as if set in concrete.',
    'Keep your elbows shoulder-width apart', 'To finish, bring them in to your chest, then sit up', 'You should feel it in the backs of your arms'),
  }),
  'rolling-tricep-ext': {
    view: [-32, 20],
    rep: 1,
    steps: [
      withBells(FLAT, 'Sit near the end of a flat bench, feet flat, with a light dumbbell stood on end on each thigh.'),
      { say: 'Lie back and press them up over your shoulders until your arms are straight, palms facing each other.', ...FLAT.pose, arms: put(FLAT, crush(2, 4, 0.06)) },
      { say: 'Bend your elbows and lower the dumbbells beside your ears, upper arms still pointing up.', ...FLAT.pose, arms: crush(2, 122, 0.06) },
      {
        say: 'Now roll your elbows back until they are over your face and you feel a stretch. Roll them forward again, then straighten your arms.',
        ...FLAT.pose, arms: crush(38, 124, 0.06),
      },
    ],
    kit: (b, phase) => [...FLAT.kit, ...bellsIn(b, phase, across)],
    breathe: 'Breathe in as the dumbbells go down and back, out as you straighten your arms.',
    cue: 'Going down: elbows bend, then roll back. Coming up: elbows roll forward, then straighten.',
    tips: ['Make it one smooth movement, with no jerk at the bottom', 'To finish, bring them in to your chest, then sit up', 'You should feel it in the backs of your arms'],
  },
  'tate-press': {
    view: [-62, 34],
    rep: 1,
    steps: [
      withBells(FLAT, 'Sit near the end of a flat bench, feet flat, with a light dumbbell stood on end on each thigh.'),
      {
        say: 'Lie back and press them up over your shoulders until your arms are straight, palms facing your feet.',
        ...FLAT.pose, arms: put(FLAT, swing([0.1, 1, 0.3], [0.02, 1, 0.05])),
      },
      {
        say: 'Point your elbows out and bend them, so the inner ends of the dumbbells come down to touch your chest. Then straighten your arms.',
        ...FLAT.pose, arms: swing([0.24, 0.7, 0.7], [0.1, 0.2, -0.93]),
      },
    ],
    kit: (b, phase) => [...FLAT.kit, ...bellsIn(b, phase, a => cross(X, unit(sub(a.c, a.b))), 5.5, 20)],
    breathe: 'Breathe in as the dumbbells fold down, out as you straighten your arms.',
    cue: 'Your elbows stay out wide and high. The dumbbells fold in towards each other, then unfold.',
    tips: ['Touch your chest lightly, don\'t rest on it', 'To finish, bring them in to your chest, then sit up', 'You should feel it in the backs of your arms, not your chest'],
  },

  // ─── Cables and bands, standing ───
  'cable-fly': standFly({
    from: [-0.05, -0.04, 1], to: [1, -0.1, 0], kit: cables(-14, 132, 96),
    ...words([
      'Set both pulleys at shoulder height, same light weight each side. Take one handle, then the other, step forward and open your arms wide, elbows slightly bent.',
      'Bring your hands together in front of your chest in a wide curve, as if hugging a tree. Then let them open until in line with your chest, no further back.',
    ], 'Breathe in as your arms open, out as you bring your hands together.',
    'Keep one small bend in your elbows. Your arms swing from the shoulders, they don\'t push.',
    'Keep your chest up and your body still', 'To finish, step back until the weights settle, then let go', 'You should feel your chest squeeze as your hands meet'),
  }),
  'cable-fly-low': standFly({
    from: [-0.12, -0.72, 0.7], to: [0.96, 0.2, -0.12], kit: cables(-14, 12, 96),
    ...words([
      'Set both pulleys at the bottom, same light weight each side. Take one handle, then the other, step forward and let your arms go out and down, palms forward.',
      'Sweep your hands up and together until they meet in front of your chin. Then lower them slowly until they are beside your hips.',
    ], 'Breathe in as your hands go down, out as you sweep them up together.',
    'Lift from the shoulders with your elbows barely bent. If they bend more, it turns into a curl.',
    'Keep your chest up and don\'t lean back', 'To finish, step back until the weights settle, then let go', 'You should feel it in your upper chest'),
  }),
  'cable-fly-high': standFly({
    from: [-0.1, 0.22, 1], to: [0.62, -0.78, 0], kit: cables(-14, 196, 96),
    ...words([
      'Set both pulleys above your head, same light weight each side. Take one handle, then the other, step forward and open your arms wide, elbows slightly bent.',
      'Sweep your hands down and together until they meet in front of your hips. Let them rise slowly until they are just above your shoulders.',
    ], 'Breathe in as your arms rise, out as you sweep them down together.',
    'Sweep with your whole arm. If your elbows bend and straighten, you are pushing down instead.',
    'Keep your chest up and your body still', 'To finish, step back until the weights settle, then let go', 'You should feel it in your lower chest'),
  }),
  'cable-crossover': standFly({
    from: [-0.1, 0.22, 1], to: [0.55, -0.8, -0.2], cross: 6, lean: 16, kit: cables(-14, 196, 96),
    ...words([
      'Set both pulleys above your head, same light weight each side. Take one handle, then the other, step forward, lean in a little and open your arms wide.',
      'Sweep your hands down and in until they cross in front of your hips. Let them rise to shoulder height, and swap which is on top each time.',
    ], 'Breathe in as your arms open, out as you sweep them down and across.',
    'Don\'t stop when your hands meet. Going past the middle gives your chest its last bit of squeeze.',
    'Keep your back flat and a small bend in your elbows throughout', 'To finish, step back until the weights settle, then let go', 'You should feel it in your lower chest'),
  }),
  'single-arm-cable-fly': (() => {
    const [open, shut] = sweep([-0.05, -0.04, 1], [1, -0.1, -0.08]);
    const l: Limb = { to: [2, 98, 17], bend: [-0.6, 0.1, 1] };
    return {
      view: STANDING,
      steps: [
        {
          say: 'Set one pulley at shoulder height and stand side-on to it. Hold the handle, arm out wide, elbow slightly bent, other hand on your hip.',
          ...stance(), arms: { r: open, l },
        },
        {
          say: 'Bring your hand round in a wide curve until it is in front of the middle of your chest. Let it go back slowly. Swap sides after your reps.',
          ...stance(), arms: { r: shut, l },
        },
      ],
      kit: cables(-14, 132, 96, 205, ['armR']),
      breathe: 'Breathe in as your arm opens, out as you bring it across.',
      cue: 'Don\'t turn your body to help. Your hips and shoulders face forward the whole time.',
      tips: ['Stand a step away from the pulley so the cable stays tight', 'Stop opening when your hand is in line with your chest', 'You should feel it across the working side of your chest'],
    };
  })(),
  'cable-chest-press': (() => {
    const s = solve({ ...stance(10), arms: {} }).armR.a;
    return {
      view: [44, 10],
      steps: [
        {
          say: 'Set both pulleys at chest height, same weight each side. Take one handle, then the other, face away and step forward. Hold them beside your chest, palms down.',
          ...stance(10), arms: { to: [s[0] + 14, s[1] - 10, 30], bend: [-0.7, -0.5, 1] },
        },
        {
          say: 'Press your hands forward and slightly together until your arms are straight. Then bring them back slowly to your chest.',
          ...stance(10), arms: { to: [s[0] + 55, s[1] - 8, 11], bend: [-0.3, -0.5, 1] },
        },
      ],
      kit: cables(-62, 122, 58),
      breathe: 'Breathe in as your hands come back, out as you press them forward.',
      cue: 'Lean in slightly and hold that. The cables shouldn\'t pull you back or make you sway.',
      tips: ['Your forearms follow the line of the cables', 'To finish, step back until the weights settle, then let go', 'You should feel it in your chest and the backs of your arms'],
    };
  })(),
  'band-chest-fly': standFly({
    from: [-0.05, -0.04, 1], to: [1, -0.1, 0], view: [32, 16],
    kit: b => [
      post([-72, 0, 0], [-72, 190, 0], 3), post([-90, 2.4, 0], [-54, 2.4, 0], 2.2),
      ...[b.armR, b.armL].map((a, i) => {
        const k = i ? -1 : 1;
        const from: V3 = [-69, 130, 0];
        // Round the outside of the shoulder once the arm is far enough forward.
        const x = a.a[0] - 3;
        const z = Math.abs((a.c[2] * (x - from[0])) / (a.c[0] - from[0]));
        return band(z < 23 ? [from, [x, a.a[1] - 6, 23 * k], a.c] : [from, a.c]);
      }),
    ],
    ...words([
      'Loop a band round a post at chest height. Face away with an end in each hand, step forward until it is tight, and open your arms wide.',
      'With your elbows slightly bent, bring your hands together in front of your chest in a wide curve. Then open slowly until they are in line with your chest.',
    ], 'Breathe in as your arms open, out as you bring your hands together.',
    'Keep one small bend in your elbows. Your arms swing round, they don\'t push forward.',
    'Loop it round something that can\'t move, and check it for tears', 'Step further forward if the band goes slack', 'You should feel your chest squeeze as your hands meet'),
  }),
  'band-crossover': standFly({
    from: [-0.1, 0.22, 1], to: [0.55, -0.8, -0.2], cross: 6, lean: 14,
    kit: b => [1, -1].flatMap(k => [
      post([-30, 0, 62 * k], [-30, 200, 62 * k], 2.6, -4), post([-50, 2.4, 62 * k], [-10, 2.4, 62 * k], 2.2, -4),
      band([[-28, 194, 62 * k], k > 0 ? b.armR.c : b.armL.c]),
    ]),
    ...words([
      'Fix a band above head height on each side of you. Hold one in each hand, step forward until both are tight, and let your arms go out wide.',
      'Lean in slightly and sweep your hands down until they cross in front of your hips. Then let them rise slowly to shoulder height.',
    ], 'Breathe in as your arms open, out as you sweep them down and across.',
    'Control the way back up. The band pulls hardest at the bottom, so don\'t let it fling your arms open.',
    'Fix them to something that can\'t move, and check them for tears', 'Swap which hand is on top each time', 'You should feel it in your lower chest'),
  }),

  // ─── Machines ───
  'pec-deck': (() => {
    const pose = seated(-4);
    const arm = (open: number): Limb => swing([cos(open), 0, sin(open)], [0.02, 1, 0]);
    return {
      view: [55, 20],
      steps: [
        {
          say: 'Set the pin to a light weight, and the seat so your elbows are level with your shoulders. Sit right back, one forearm on its pad, then the other, elbows bent square.',
          ...pose, arms: arm(88),
        },
        {
          say: 'Squeeze the pads together in front of your chest and hold for a second. Then let them open slowly until your elbows are in line with your chest.',
          ...pose, arms: arm(8),
        },
      ],
      kit: (b: Body) => [
        ...flyTop(b),
        ...[b.armR, b.armL].flatMap((a, i) => {
          const k = i ? -1 : 1;
          const u = unit(sub(a.b, a.a));
          // The pad is in front of the forearm, on the side it pushes towards.
          const push: V3 = [u[2] * k, 0, -u[0] * k];
          const hinge: V3 = [a.a[0], 156, a.a[2]];
          const end = at(hinge, [u, 28], [push, 7.5]);
          const mid = at(a.b, [Y, 11], [push, 7.5]);
          return [post(hinge, end, 2.4), post(end, at(mid, [Y, 12]), 2.2), pad(at(mid, [Y, -14]), at(mid, [Y, 13]), 5, 12, push)];
        }),
      ],
      breathe: 'Breathe in as the pads open, out as you squeeze them together.',
      cue: 'Push with your forearms and elbows, not your hands.',
      tips: ['Keep your back against the pad and your chest up', 'To finish, let the pads right back, then take your arms off', 'You should feel it across your chest'],
    };
  })(),
  'machine-fly': (() => {
    const pose = seated(-4);
    const [open, shut] = sweep([0.02, -0.08, 1], [1, -0.08, 0.04], 20);
    return {
      view: [55, 20],
      steps: [
        {
          say: 'Set the pin to a light weight, and the seat so the handles are level with your chest. Sit right back. Take one handle, then the other, arms wide, elbows slightly bent.',
          ...pose, arms: open,
        },
        {
          say: 'Bring the handles together in front of your chest in a wide curve. Squeeze for a second, then let them open until your hands are in line with your chest.',
          ...pose, arms: shut,
        },
      ],
      kit: (b: Body) => [
        ...flyTop(b),
        ...[b.armR, b.armL].flatMap(a => {
          const end: V3 = [a.c[0], 156, a.c[2]];
          return [post([a.a[0], 156, a.a[2]], end, 2.4), post(end, at(a.c, [Y, 9]), 2.2), rod(at(a.c, [Y, 9]), at(a.c, [Y, -8]), 1.7)];
        }),
      ],
      breathe: 'Breathe in as your arms open, out as you bring the handles together.',
      cue: 'Keep one small bend in your elbows from start to finish, as if hugging someone.',
      tips: ['If the handles start too far behind you, move their pin forward', 'Keep your back against the pad and your chest up', 'You should feel your chest squeeze as the handles meet'],
    };
  })(),
  'chest-press-machine': machinePress({
    push: [1, 0, 0], elbow: [-0.5, -0.44, 0.66], start: 31, end: 31, pivot: [0, -72, 0],
    ...words([
      'Set the pin to a light weight, and the seat so the handles line up with the middle of your chest. Sit right back, feet flat, and hold them with straight wrists.',
      'Push the handles straight out until your arms are nearly straight. Then let them come back slowly until your hands are beside your chest.',
    ], 'Breathe in as the handles come back, out as you push them away.',
    'Keep your shoulder blades back against the pad. Your shoulders shouldn\'t roll forward as you push.',
    'Keep your elbows a little below your shoulders', 'If there is a foot bar, use it to bring the handles forward', 'You should feel it in your chest and the backs of your arms'),
  }),
  'incline-chest-press-machine': machinePress({
    lean: -24, push: [0.72, 0.69, 0], elbow: [-0.2, -0.75, 0.6], start: 31, end: 31, pivot: [-46, 48, 0], tall: 170,
    ...words([
      'Set the pin to a light weight, and the seat so the handles start level with your upper chest. Sit right back, feet flat, elbows below your hands.',
      'Push up and away until your arms are nearly straight. Then let the handles come back slowly to your upper chest.',
    ], 'Breathe in as the handles come down, out as you push them up.',
    'Drive the handles up at a slope, not straight out. Your elbows stay behind your hands.',
    'Keep your back and head against the pad', 'Keep your shoulders down, away from your ears', 'You should feel it in your upper chest'),
  }),
  'decline-chest-press-machine': machinePress({
    push: [0.9, -0.43, 0], elbow: [-0.62, -0.18, 0.62], start: 31, end: 31, pivot: [-42, 72, 0], tall: 170,
    ...words([
      'Set the pin to a light weight, and the seat so the handles start beside your lower chest. Sit right back, feet flat, elbows behind you.',
      'Push down and away until your arms are nearly straight. Then let the handles come back slowly to your lower chest.',
    ], 'Breathe in as the handles come back, out as you push them down.',
    'Push down and forward, with your shoulders held down away from your ears.',
    'Keep your chest up and your back against the pad', 'Keep your wrists straight', 'You should feel it in your lower chest'),
  }),
  'hammer-strength-chest-press': machinePress({
    lean: -14, push: [1, 0, 0], elbow: [-0.45, -0.44, 0.7], start: 36, end: 15, pivot: [-8, 92, 0], tall: 186, plates: true,
    ...words([
      'Slide the same plates onto each arm of the machine. Set the seat so the handles are level with the middle of your chest, then sit right back, feet flat.',
      'Push both handles out and in towards each other until your arms are nearly straight. Then let them back slowly to the sides of your chest.',
    ], 'Breathe in as the handles come back, out as you push them away.',
    'Each side moves on its own, so keep your two arms level all the way.',
    'Keep your shoulder blades back against the pad', 'Keep your elbows a little below your shoulders', 'You should feel it in your chest and the backs of your arms'),
  }),

  // ─── Standing presses ───
  'landmine-press': (() => {
    const long = 185;
    const base: V3 = [165, 5, 0];
    const hold = (deg: number): Limb => ({ to: [base[0] - long * cos(deg), base[1] + long * sin(deg), 4], bend: [-0.4, -0.8, 0.7] });
    const legs: Limb = { to: foot(-4, 14) };
    return {
      view: [28, 10],
      steps: [
        {
          say: 'Put one end of a bar in a landmine, a swivel socket on the floor. Hold the other end at your chest in both hands, feet hip-width, leaning in.',
          hips: [-6, 91], lean: 8, curl: -5, nod: -4, arms: hold(39), legs,
        },
        {
          say: 'Press it up and away until your arms are straight and your hands are at eye height. Then lower it slowly back to your chest.',
          hips: [-4, 91], lean: 13, curl: -5, nod: -8, arms: hold(54.5), legs,
        },
      ],
      kit: (b: Body) => {
        const d = unit(sub(base, b.grip));
        const p = (k: number) => at(b.grip, [d, k]);
        return [
          rod(p(-5), p(34), 2.4), disc(p(24), d, 15, 5), rod(p(34), p(80), 1.3), rod(p(80), p(130), 1.3), rod(p(130), p(long), 1.3),
          block([base[0] + 4, 3, 0], [6, 30, 30]), rod(p(long), [base[0], 3, 0], 2.6),
        ];
      },
      breathe: 'Breathe in as the bar comes down, out as you press it up.',
      cue: 'Lean into the bar a little as you press, so your body stays in one straight line behind it.',
      tips: ['Bend your knees, back flat, to pick the end up and put it down', 'No landmine? Wedge the end in a corner, with a towel round it', 'You should feel it in your upper chest and front shoulders'],
    };
  })(),
  'svend-press': (() => {
    const pose: Rest = { hips: [0, 92], curl: -5, reach: -1, legs: { to: foot(0, 12) } };
    const hands = (x: number): Limb => ({ to: [x, 126, 5], bend: [-0.4, -0.6, 1], open: true, fingers: [90] });
    return {
      view: [48, 12],
      steps: [
        { say: 'Stand tall, feet hip-width. Squeeze two small plates flat between your palms in front of your chest, fingers pointing forward.', ...pose, arms: hands(24) },
        { say: 'Keep squeezing and push them straight out until your arms are nearly straight. Then bring them back to your chest, still squeezing.', ...pose, arms: hands(51) },
      ],
      kit: (b: Body) => [1, -1].map(k => disc(at(b.grip, [X, 5], [Z, 1.4 * k]), Z, 11, 2.6)),
      breathe: 'Breathe out as you push the plates away, in as you bring them back.',
      cue: 'The squeeze is the exercise. Push your palms together hard the whole time.',
      tips: ['Use small, light plates: they slip if you stop squeezing', 'Keep your shoulders down and don\'t lean back', 'You should feel it down the middle of your chest'],
    };
  })(),
};
