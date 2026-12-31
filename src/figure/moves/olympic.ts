// Cleans, snatches, jerks, kettlebell lifts, sleds, stones, carries and stretches.

import { Angles, Body, Chain, Limb, Pair, Pose, solve } from '../body';
import { ball, barbell, block, disc, dumbbell, kettlebell, post, rod, Solid, trapBar, wire } from '../kit';
import { foot, heelUp, Move, Step } from '../move';
import { arc, at, cross, dot, mix3, sub, unit, V3 } from '../vec';

/** A position without its arms or its words. */
type Trunk = Omit<Pose, 'arms'>;

const shoulderOf = (p: Trunk) => solve({ ...p, arms: {} });
/** A position with the words that go with it. One without words is passed through on the way. */
const say = (words: string, p: Step): Step => ({ ...p, say: words });

const DEG = 180 / Math.PI;
const angles = (from: V3, to: V3, side: 1 | -1): Angles => {
  const d = unit(sub(to, from));
  return [Math.atan2(d[0], -d[1]) * DEG, Math.asin(d[2] * side) * DEG];
};
/** Hands put in a place, but given as angles, so the arms swing round the shoulders like ropes and stay straight on the way. */
function swung(p: Step): Step {
  const b = solve(p);
  const one = (c: Chain, side: 1 | -1): Limb => ({ upper: angles(c.a, c.b, side), lower: angles(c.b, c.c, side) });
  return { ...p, arms: { r: one(b.armR, 1), l: one(b.armL, -1) } };
}

// ─── Barbell off the floor and up to the shoulders or overhead ──────────────

/** Half the distance between the hands. */
const CLEAN = 29.5;
const SNATCH = 44;
/** An arm held straight, not quite locked. */
const REACH = 57.7;

/** Arms hanging straight to a bar x forward: its height follows from the shoulders. */
function hang(p: Trunk, x: number, g: number): Step {
  const s = shoulderOf(p).armR.a;
  const drop = Math.sqrt(REACH * REACH - (g - s[2]) ** 2 - (x - s[0]) ** 2);
  return { ...p, arms: { to: [x, s[1] - drop, g], bend: [-0.5, 0, 1] } };
}

/** The same, with the hips raised or lowered until the bar is at the height wanted. */
function hangAt(p: Trunk, x: number, y: number, g: number): Step {
  const now = (hang(p, x, g).arms as Limb).to!;
  return hang({ ...p, hips: [p.hips[0], p.hips[1] + y - now[1]] }, x, g);
}

/** Bar on the front of the shoulders, against the throat, elbows high. */
function racked(p: Trunk, bend: V3 = [1, -0.75, -0.38]): Step {
  const b = shoulderOf(p);
  const s = at(b.armR.a, [b.top[0], 5.4], [b.top[1], 6]);
  return { ...p, arms: { to: [s[0], s[1], CLEAN], bend } };
}
/** The same, with the elbows brought down to just in front of the bar, ready to push it overhead. */
const ready = (p: Trunk): Step => racked(p, [0.4, -1, -0.15]);

/** Bar straight overhead, arms locked, x forward. */
function overhead(p: Trunk, x: number, g: number): Step {
  const q = { shrug: 3, ...p };
  const s = shoulderOf(q).armR.a;
  const rise = Math.sqrt(REACH * REACH - (g - s[2]) ** 2 - (x - s[0]) ** 2);
  return { ...q, arms: { to: [x, s[1] + rise, g], bend: g > 35 ? [0.2, 0, 1] : [0.7, 0, 1] } };
}

const KNEES: V3 = [1, 0.5, 0.35];
const narrow: Limb = { to: foot(0, 11), bend: KNEES };
const wider: Limb = { to: foot(0, 15), bend: [1, 0.5, 0.5] };
const toes: Limb = { ...heelUp(0, 11, 34), bend: KNEES };

/** How far forward a bar at height y is when it touches the fronts of the legs, or the hips. */
function against(p: Trunk, y: number): number {
  const { hips, legR: { a, b, c } } = shoulderOf(p);
  // Half the thickness of each part, from one end to the other, and of the bar.
  const parts: [V3, V3, number, number][] = [[a, b, 8.6, 5.9], [b, c, 5.8, 3.3], [hips, hips, 9.2, 9.2]];
  const touch = parts.flatMap(([from, to, r0, r1]) => Array.from({ length: 41 }, (_, i) => {
    const [x, h] = mix3(from, to, i / 40);
    const r = r0 + ((r1 - r0) * i) / 40 + 1.6;
    return Math.abs(y - h) < r ? x + Math.sqrt(r * r - (y - h) ** 2) : -99;
  }));
  return Math.max(...touch);
}
/**
 * Bent over a bar that touches the legs at height y, arms straight. The shins
 * and thighs lean by so much (+ forward) and the back by whatever lets the hands
 * reach, so the bar can't drift off the legs or go through them.
 */
function dragged(shin: number, thigh: number, y: number, g: number, room = 0): Step {
  const [s, t] = [shin / DEG, thigh / DEG];
  const hips: [number, number] = [42 * Math.sin(s) + 42.6 * Math.sin(t), 8 + 42 * Math.cos(s) + 42.6 * Math.cos(t)];
  const p = (lean: number): Trunk => ({ hips, lean, curl: -5, nod: -lean * 0.42, legs: narrow });
  const x = against(p(0), y) + room;
  let lean = 0;
  while (lean < 80 && (hang(p(lean), x, g).arms as Limb).to![1] > y) lean += 0.25;
  return swung(hang(p(lean), x, g));
}

const wide = (g: number) => g > 35;
/** Bar on the floor over the balls of the feet, shoulders just ahead of it. */
const floor = (g: number): Step => dragged(14, wide(g) ? -85 : -81, 22, g, 1.6);
/** Just past the knees: the same slant of the back, shins upright. */
const knees = (g: number): Step => dragged(-3, wide(g) ? -48 : -45, 53, g, 1.4);
/** Bar at the thighs, body nearly upright, knees slipped forward under it. */
const thighs = (g: number): Step => dragged(13, -28, wide(g) ? 82 : 77, g);
/** Bar just above the knees with the body tipped over it: where a hang lift starts. */
const above = (g: number): Step => dragged(2, -38, 63, g);
/** Standing with the bar against the thighs. */
const held = (g: number): Step => {
  const p: Trunk = { hips: [-1, 92], lean: 3, curl: -5, legs: narrow };
  return hang(p, against(p, wide(g) ? 91 : 85), g);
};
/** On the toes, everything straight, shoulders lifted. */
const tall = (g: number): Step => hang({ hips: [3, 99.5], lean: -6, curl: -4, nod: 2, shrug: 5, legs: toes }, 13.5, g);

/** Dropping under the bar: elbows up and out, bar close. */
const under = (g: number, low: boolean): Step => ({
  hips: [-3, low ? 81 : 87], lean: -4, curl: -4, nod: -6, shrug: 3, legs: wider,
  arms: { to: g > 35 ? [13, low ? 122 : 130, g] : [9.5, low ? 115 : 118, g], bend: g > 35 ? [-0.3, 0.6, 1] : [-0.5, 0.25, 1] },
});

const STAND: Trunk = { hips: [0, 92], lean: 2, curl: -5, legs: wider };
const HIGH: Trunk = { hips: [-9, 74], lean: 13, curl: -5, nod: -7, legs: wider };
const LOW: Trunk = { hips: [-15, 37], lean: 17, curl: -6, nod: -10, legs: { to: foot(0, 16), bend: [1, 0.5, 0.75] } };

/** The bar on its way down in front of the face and chest, on the way back to the floor. */
const lowered = (g: number): Step => ({
  hips: [-3, 90], lean: 1, curl: -4, nod: -6, legs: wider,
  arms: { to: [g > 35 ? 22 : 18, g > 35 ? 128 : 146, g], bend: g > 35 ? [-0.3, 0.3, 1] : [0.2, -1, 0.5] },
});
/** The bar let down off the shoulders and past the chest, elbows dropping back behind it. */
const letDown: Step = {
  hips: [-2, 90], lean: 0, curl: -4, nod: -4, legs: wider, arms: { to: [13.5, 118, CLEAN], bend: [-0.4, -0.5, 1] },
};
/** The bar passing the face, which leans back out of its way. */
const passing: Step = { hips: [1, 92], lean: -2, curl: -4, nod: -10, legs: wider, arms: { to: [13, 166, CLEAN], bend: [0.5, -1, 0.3] } };

const dip = (legs: Limb): Step => ready({ hips: [-2, 79], lean: 1, curl: -4, legs });
/** The end of a jerk's drive: legs straight, on the toes, bar just leaving the shoulders. */
const drive: Step = {
  hips: [2, 99], lean: -1, curl: -4, nod: -10, shrug: 3, legs: toes, arms: { to: [13, 171, CLEAN], bend: [0.5, -1, 0.3] },
};
/** Split jerk: near foot in front with its shin upright, far foot back on its toes. */
const split: Step = overhead({
  hips: [-2, 77], lean: 2, curl: -4,
  legs: { r: { to: foot(31, 12), toes: [90, 0], bend: [1, 0.6, 0.1] }, l: { ...heelUp(-60, 12, 48), bend: [1, 0.2, 0.1] } },
}, 0, CLEAN);

const bar = (plate = 22): Move['kit'] => b => barbell(b.grip, { plate });
const LIFT = { view: 30, kit: bar(), loop: 'round' } as const;
const HANG = { view: 30, kit: bar(18), loop: 'round' } as const;

/** How far in front of the working spot the rack stands. */
const RACK_X = 74;
/** Bent under a bar resting on its hooks, stood up with it, then three steps back: what comes before every jerk. */
const fromRack = (words: string, back: string): Step[] => {
  const at = (hips: [number, number], lean: number): Step =>
    ready({ hips: [RACK_X + hips[0], hips[1]], lean, curl: -5, legs: { to: foot(RACK_X, 11), bend: KNEES } });
  return [say(words, at([-6, 82], 6)), at([0, 92], 2), say(back, ready({ ...STAND, legs: narrow }))];
};
const HOOKS: V3 = solve(fromRack('', '')[0]).grip;
/** The rack: two uprights, each with a hook just under the bar. Painted behind the figure, so a post never hides a leg. */
const rack: Solid[] = [50, -50].flatMap(k => {
  const [x, y] = HOOKS;
  return [
    post([x + 9, 0, k], [x + 9, 172, k], 2.4, -200), post([x - 12, 2.4, k], [x + 26, 2.4, k], 2.2, -200),
    rod([x + 9, y - 3, k], [x - 3, y - 3, k], 1.6, -200), rod([x - 3, y - 3.6, k], [x - 3, y + 3, k], 1.6, -200),
  ];
});
const JERK: Pick<Move, 'view' | 'kit' | 'loop' | 'rep'> = {
  view: 40, kit: b => [...rack, ...barbell(b.grip, { half: 86, plate: 16 })], loop: 'round', rep: 2,
};

const BARBELL: Record<string, Move> = {
  clean: {
    ...LIFT,
    steps: [
      say('Bar on the floor, big rubber plates on, over the balls of your feet. Grip it just outside your legs, palms facing you. Hips down, back flat, chest up.', floor(CLEAN)),
      say('Push the floor away with your legs. The bar slides up close to your shins, arms straight, back at the same slant.', knees(CLEAN)),
      say('Once it is past your knees, bring your chest up and let your knees slip forward, until the bar touches your thighs.', thighs(CLEAN)),
      say('Jump up tall: hips forward, up on your toes, shoulders to your ears. Your arms are still straight.', tall(CLEAN)),
      say('As the bar floats up, bend your arms and pull yourself down under it, elbows out to the sides, bar close to your shirt.', under(CLEAN, false)),
      say('Whip your elbows round to the front and land on flat feet, knees a quarter bent, the bar resting on your shoulders.', racked(HIGH)),
      say('Stand up tall with your elbows still high. The bar sits on your shoulders, with your fingers just hooked round it.', racked(STAND)),
      say('To put it down, drop your elbows and let the bar slide to your thighs, knees soft. Then hips back and lower it to the floor.', letDown),
      held(CLEAN),
      above(CLEAN),
      knees(CLEAN),
    ],
    cue: 'Your legs throw the bar up, not your arms. Arms stay straight until you are up on your toes.',
    tips: [
      'Back flat and chest up before the bar leaves the floor',
      'Brush the bar up your thighs, never swing it out',
      'Rubber plates only. If you miss, push the bar away and step back',
    ],
    breathe: 'Big breath in before you pull. Hold it until you catch the bar, then breathe out.',
  },
  'squat-clean': {
    ...LIFT,
    steps: [
      say('Big rubber plates on, bar over the balls of your feet. Hands just outside your legs, palms facing you. Hips low, back flat, shoulders just ahead of the bar.', floor(CLEAN)),
      say('Push the floor away. Hips and shoulders rise together, and the bar brushes up past your knees.', knees(CLEAN)),
      say('Past the knees, bring your chest up and slide your knees forward until the bar is touching your thighs.', thighs(CLEAN)),
      say('Drive your hips to the bar and stretch up onto your toes, shoulders to your ears, arms straight.', tall(CLEAN)),
      say('Pull yourself down fast while the bar is still rising. Feet land flat and a little wider, elbows out to the sides.', under(CLEAN, true)),
      say('Snap your elbows to the front and catch the bar on your shoulders as you sink into a full squat, chest up.', racked(LOW)),
      say('Drive up through your whole foot, elbows leading, until you are standing tall.', racked(STAND)),
      say('To put it down, let the bar slide to your thighs with soft knees, then push your hips back and lower it to the floor.', letDown),
      held(CLEAN),
      above(CLEAN),
      knees(CLEAN),
    ],
    cue: 'You go down to meet the bar. It only has to rise to about your ribs before you drop under it.',
    tips: [
      'Elbows stay high at the bottom so the bar cannot roll off',
      'Heels stay flat on the floor in the squat',
      'Stuck at the bottom? Push the bar forward and jump your feet back',
    ],
    breathe: 'Big breath in before you pull and hold it. Let it out as you come up out of the squat.',
  },
  'hang-clean': {
    ...HANG,
    steps: [
      say('Lift the bar off the floor with a flat back and stand tall. Hands just outside your legs, palms facing you, bar on your thighs.', held(CLEAN)),
      say('Push your hips back and let the bar slide down to just above your knees. Back flat, arms straight.', above(CLEAN)),
      thighs(CLEAN),
      say('Drive your hips forward hard and stretch up onto your toes, lifting your shoulders. The bar stays close.', tall(CLEAN)),
      say('Pull yourself down under the bar, elbows out to the sides, feet landing flat and a little wider.', under(CLEAN, true)),
      say('Throw your elbows forward, catch the bar on your shoulders and ride it down into a full squat.', racked(LOW)),
      say('Stand up with your elbows high. Then lower the bar back to your thighs, not to the floor.', racked(STAND)),
      letDown,
    ],
    cue: 'It starts above the knees and never touches the floor, so the speed has to come from your hips.',
    tips: [
      'Feel the backs of your thighs pull tight before you drive up',
      'Arms stay loose and straight until you are on your toes',
      'Rubber plates only. To bail out, push the bar away and jump back',
    ],
    breathe: 'Breathe in standing tall, hold it down and up, then breathe out as you stand.',
  },
  'hang-power-clean': {
    ...HANG,
    steps: [
      say('Pick the bar up with a flat back and stand tall, bar against your thighs, hands just outside your legs, palms facing you.', held(CLEAN)),
      say('Push your hips back until the bar is just above your knees. Shoulders over the bar, back flat.', above(CLEAN)),
      thighs(CLEAN),
      say('Jump up tall: hips through, onto your toes, shoulders to your ears, arms still straight.', tall(CLEAN)),
      say('Bend your arms and drop under the bar, elbows out to the sides, bar close to your chest.', under(CLEAN, false)),
      say('Whip your elbows to the front and catch it high on your shoulders, with your thighs well above level.', racked(HIGH)),
      say('Straighten your legs to finish. Then lower the bar to your thighs for the next one.', racked(STAND)),
      letDown,
    ],
    cue: 'Catch it standing nearly tall. A deep squat means your hips did not drive the bar high enough.',
    tips: [
      'Back stays flat as the bar goes down your thighs',
      'Finish tall before you bend your arms',
      'Rubber plates only. If you miss, push the bar away and step back',
    ],
    breathe: 'Breathe in at the top, hold it as you dip and jump, breathe out once you have caught it.',
  },
  snatch: {
    ...LIFT,
    steps: [
      say('Big rubber plates on, bar over the balls of your feet. Grip very wide, so it sits in the crease of your hips when you stand. Palms facing you, hips low, back flat.', floor(SNATCH)),
      say('Push the floor away. Keep your back at the same slant and the bar close as it passes your knees.', knees(SNATCH)),
      say('Past the knees, bring your chest up and let the bar slide up to the very tops of your thighs.', thighs(SNATCH)),
      say('Drive your hips into the bar and stretch up onto your toes, shoulders to your ears, arms still straight.', tall(SNATCH)),
      say('Pull yourself down under the bar. Elbows go high and out to the sides, and the bar passes close to your chest.', under(SNATCH, true)),
      say('Drop into a full squat as you punch the bar overhead. Arms locked straight, bar over the back of your head.', overhead({ ...LOW, lean: 22, hips: [-17, 36] }, 2, SNATCH)),
      say('Get your balance, then stand up slowly, pushing up on the bar the whole way.', overhead(STAND, -2, SNATCH)),
      say('To put it down, bend your arms and guide the bar down close in front of you, to your hips and then the floor.', lowered(SNATCH)),
      held(SNATCH),
      above(SNATCH),
      knees(SNATCH),
    ],
    cue: 'Floor to overhead in one go. The bar never stops at your shoulders, and you squat under it to catch it.',
    tips: [
      'Learn it with an empty bar or a broomstick first',
      'Keep the bar close enough to brush your shirt',
      'Losing it? Push the bar away from you and jump the other way',
    ],
    breathe: 'Big breath in before you pull and hold it. Breathe out once you are standing up.',
  },
  'power-snatch': {
    ...LIFT,
    steps: [
      say('Big rubber plates on, bar over the balls of your feet. Grip it very wide, palms facing you, hips low, back flat, shoulders just ahead of the bar.', floor(SNATCH)),
      say('Push the floor away with your legs. The bar comes up past your knees, close to you, arms straight.', knees(SNATCH)),
      say('Bring your chest up and slide your knees forward until the bar meets the tops of your thighs.', thighs(SNATCH)),
      say('Hips into the bar, up onto your toes, shoulders to your ears. This jump is what sends the bar up.', tall(SNATCH)),
      say('Bend your arms and drop a little under the bar, elbows high and wide.', under(SNATCH, false)),
      say('Punch the bar overhead and catch it with straight arms and knees only a quarter bent, feet flat.', overhead({ ...HIGH, lean: 13 }, 0, SNATCH)),
      say('Stand up straight with the bar over the back of your head, and hold it still for a second.', overhead(STAND, -2, SNATCH)),
      say('Bend your arms to bring the bar down close to your chest and hips. Then push your hips back and lower it to the floor.', lowered(SNATCH)),
      held(SNATCH),
      above(SNATCH),
      knees(SNATCH),
    ],
    cue: 'Catch it high, thighs well above level, with your arms already straight. Do not press it out at the end.',
    tips: [
      'Start smoothly off the floor, then speed up past the knees',
      'Elbows go up and out, the bar stays close to your chest',
      'If you miss, push the bar in front of you and step back',
    ],
    breathe: 'Breathe in before the bar leaves the floor, hold it, and breathe out standing tall.',
  },
  'hang-snatch': {
    ...HANG,
    steps: [
      say('Big rubber plates on. Lift the bar off the floor with a flat back and a very wide grip. Stand tall with it resting in the crease of your hips.', held(SNATCH)),
      say('Push your hips back and tip forward, sliding the bar down your thighs until it is just above your knees.', above(SNATCH)),
      thighs(SNATCH),
      say('Drive your hips forward into the bar and stretch right up onto your toes, shoulders to your ears.', tall(SNATCH)),
      say('Pull yourself under the bar, elbows high and wide, feet landing flat and a little wider.', under(SNATCH, true)),
      say('Drop into a full squat and punch the bar straight up, arms locked, over the back of your head.', overhead({ ...LOW, lean: 22, hips: [-17, 36] }, 2, SNATCH)),
      say('Stand up with the bar still overhead. Then bend your arms and lower it to your hips, not to the floor.', overhead(STAND, -2, SNATCH)),
      lowered(SNATCH),
    ],
    cue: 'Start above the knees every time. All the speed comes from snapping your hips forward.',
    tips: [
      'Keep your back flat and arms straight on the way down',
      'Bar stays on your legs until your hips drive through',
      'Bar falling back? Let go of it and step forwards, clear of it',
    ],
    breathe: 'Breathe in standing tall, hold it through the lift, and out as you stand back up.',
  },
  'clean-pull': {
    view: [-20, 8], kit: bar(), line: 'back',
    steps: [
      say('Set up as for a clean: big rubber plates on, bar over the balls of your feet, hands just outside your legs, palms facing you, hips down, back flat.', floor(CLEAN)),
      say('Push the floor away. The bar rises close to your shins, and your back keeps the same slant.', knees(CLEAN)),
      thighs(CLEAN),
      say('Drive your hips forward and stretch up onto your toes, shoulders to your ears. Then lower the bar the way it came.', tall(CLEAN)),
    ],
    cue: 'Your arms stay straight the whole way. The bar stops at the top of your thighs and is never flipped to your shoulders.',
    tips: [
      'Smooth off the floor, fast once the bar is past your knees',
      'Hips and shoulders rise together',
      'Feel it in the backs of your thighs, then the top of your back',
    ],
    breathe: 'Big breath in before you pull, hold it to the top, and breathe out on the way down.',
  },
  'snatch-pull': {
    view: 30, kit: bar(), line: 'back',
    steps: [
      say('Big rubber plates on. Grip the bar very wide, hands near the plates, palms facing you. Hips lower than for a clean pull, back flat, chest up.', floor(SNATCH)),
      say('Push the floor away with your legs, bar close, until it is past your knees.', knees(SNATCH)),
      thighs(SNATCH),
      say('Drive your hips into the bar and stretch up onto your toes, shoulders to your ears. Then lower it under control.', tall(SNATCH)),
    ],
    cue: 'Arms like straps, straight from start to finish. The wide grip brings the bar up into the crease of your hips.',
    tips: [
      'Do not let your hips shoot up ahead of your shoulders',
      'Hold your chest up, the wide grip will try to pull it down',
      'Feel the finish across the top of your back',
    ],
    breathe: 'Fill your chest before the bar moves, hold it to the top, breathe out going down.',
  },
  'push-jerk': {
    ...JERK,
    steps: [
      ...fromRack('Set the bar on a rack at upper chest height. Bend your knees and step in, bar on the front of your shoulders, hands just outside them.',
        'Stand up to lift it off the hooks and take three steps back, well clear of the rack. Feet under your hips, elbows just in front of the bar and below it.'),
      say('Dip straight down by bending your knees a little. Heels stay down and your chest stays upright.', dip(narrow)),
      say('Drive up hard with your legs, onto your toes, so the bar leaps off your shoulders. Tuck your chin back out of its way.', drive),
      say('Bend your knees again and drop under the bar as you punch your arms straight. Feet land flat, a little wider.', overhead({ hips: [-7, 78], lean: 7, curl: -4, legs: wider }, 0, CLEAN)),
      say('Stand up with your arms still locked. Lower the bar to your shoulders, bending your knees to take the weight, then walk it back into the rack.', overhead(STAND, -1, CLEAN)),
      lowered(CLEAN),
    ],
    cue: 'Two dips: one to drive the bar up, one to get under it. In a push press the legs stay straight after the first.',
    tips: [
      'Dip like a lift in its shaft: straight down, no tipping',
      'Arms lock while your knees are still bent',
      'If you miss, push the bar forward, step back and let it drop',
    ],
    breathe: 'Breathe in before you dip and hold it. Breathe out when you are standing, arms locked.',
  },
  'split-jerk': {
    ...JERK,
    steps: [
      ...fromRack('Bar on a rack at upper chest height. Bend your knees under it so it sits on the front of your shoulders, hands just outside them.',
        'Stand up with it and take three steps back, well clear of the rack. Feet under your hips, elbows just in front of the bar and a little below it.'),
      say('Dip straight down, a small bend of the knees, with your chest upright and your heels on the floor.', dip(narrow)),
      say('Drive up hard onto your toes so the bar leaves your shoulders. Move your chin back out of its way.', drive),
      say('Jump your feet apart, one forward and one back, and lock your arms. Front shin upright, back knee soft, back heel up.', split),
      say('Front foot back a step, then your back foot up to meet it. Stand tall, lower the bar to your shoulders, then walk it back into the rack.', overhead({ ...STAND, legs: narrow }, -1, CLEAN)),
      lowered(CLEAN),
    ],
    cue: 'Push yourself down under the bar, so your arms lock at the moment your feet land.',
    tips: [
      'Hips stay halfway between your feet, body upright',
      'Feet land hip-width apart, as if on train tracks',
      'If you miss, push the bar forward and jump back from it',
    ],
    breathe: 'Breathe in before the dip, hold it as you land, breathe out as your feet come together.',
  },
  'clean-and-jerk': {
    ...LIFT,
    steps: [
      say('Bar over the balls of your feet, big rubber plates on, hands just outside your legs, palms facing you. Hips down, back flat, chest up.', floor(CLEAN)),
      say('Push the floor away with your legs, bar close, arms straight, until it is past your knees.', knees(CLEAN)),
      thighs(CLEAN),
      say('Stand up fast and stretch onto your toes, shoulders to your ears, with your arms still straight.', tall(CLEAN)),
      say('Pull yourself down under the bar as it rises, elbows out to the sides.', under(CLEAN, true)),
      say('Drop into a full squat, whip your elbows to the front and catch the bar on your shoulders.', racked(LOW)),
      say('Stand up and settle: feet under your hips, elbows down to just in front of the bar, hands right round it. Take a breath.', ready({ ...STAND, legs: narrow })),
      say('Dip a little at the knees, chest upright, heels down.', dip(narrow)),
      say('Drive up hard with your legs so the bar leaves your shoulders, chin back out of its way.', drive),
      say('Jump your feet apart, one forward and one back, and land with your arms locked overhead.', split),
      say('Front foot back, then back foot in, until you stand tall with the bar still overhead.', overhead({ ...STAND, legs: narrow }, -1, CLEAN)),
      say('Lower the bar to your shoulders with soft knees, then to your thighs, then push your hips back and put it on the floor.', lowered(CLEAN)),
      held(CLEAN),
      above(CLEAN),
      knees(CLEAN),
    ],
    cue: 'Two lifts with a rest between them: floor to shoulders, then shoulders to overhead.',
    tips: [
      'Learn the squat clean and the split jerk on their own first',
      'Big rubber plates only, so the bar can be dropped safely',
      'If you miss either half, push the bar forward and step back',
    ],
    breathe: 'One big breath for the clean, a fresh one at your shoulders for the jerk.',
  },
  'bb-clean-and-press': {
    ...LIFT,
    steps: [
      say('Big rubber plates on, bar over the balls of your feet, hands just outside your legs, palms facing you, hips down, back flat.', floor(CLEAN)),
      say('Push the floor away and keep the bar close to your legs as it comes up past your knees.', knees(CLEAN)),
      thighs(CLEAN),
      say('Stand up fast and stretch onto your toes, arms straight, so the bar keeps floating up.', tall(CLEAN)),
      under(CLEAN, false),
      say('Whip your elbows to the front and catch the bar on your shoulders with your knees a little bent.', racked(HIGH)),
      say('Stand up straight, elbows just in front of the bar, backside squeezed tight.', ready(STAND)),
      passing,
      say('Press the bar straight up past your face until your arms lock, with the bar over the back of your head.', overhead(STAND, -1, CLEAN)),
      say('Lower it to your shoulders, then to your thighs with soft knees, then push your hips back and put it on the floor.', lowered(CLEAN)),
      held(CLEAN),
      above(CLEAN),
      knees(CLEAN),
    ],
    cue: 'Legs for the first half, arms for the second. Once the bar is on your shoulders your knees stay straight.',
    tips: [
      'Back flat and chest up each time you go to the floor',
      'Do not lean back to press, squeeze your backside instead',
      'If you miss, push the bar forward, step back and let it drop',
    ],
    breathe: 'Breathe in before you lift, out at your shoulders. In again, and out as you press.',
  },
};

// ─── One bell or dumbbell, or two ───────────────────────────────────────────

/**
 * How a kettlebell sits against the hand: hanging straight down, flung out in
 * line with the arm, resting on the outside of the forearm at the shoulder, or
 * on the back of the forearm overhead.
 */
type Sits = 'down' | 'fling' | 'rack' | 'over';
function sits(c: Chain, how: Sits, side: 1 | -1): V3 {
  switch (how) {
    case 'down': return [0, -1, 0];
    case 'fling': return unit(sub(c.c, c.b));
    case 'rack': return unit([0.38, -0.5, 0.8 * side]);
    case 'over': return unit([-0.86, -0.5, 0.12 * side]);
  }
}
/** A kettlebell held in one arm, `how` it sits at each step, turning from one to the next. One more than there are steps says where it goes round to. */
function bell(c: Chain, how: Sits[], phase: number, side: 1 | -1 = 1): Solid[] {
  const i = Math.floor(phase + 1e-6);
  const t = Math.max(0, phase - i);
  const [p, q] = [how[i % how.length], how[(i + 1) % how.length]];
  const h = t ? arc(sits(c, p, side), sits(c, q, side), t) : sits(c, p, side);
  const turned = (p === 'rack' || q === 'rack') && !(t && (p === 'down' || q === 'down'));
  return kettlebell(c.c, h, 8.5, turned ? cross(unit(sub(c.c, c.b)), h) : [0, 0, 1]);
}

const WIDE: Limb = { to: foot(0, 19), toes: [90, 14], bend: [1, 0.5, 0.6] };
/** The arm with nothing in it: out a little for balance. */
const FREE: Limb = { upper: [-6, 24], lower: [10, 20] };
const FREE_BACK: Limb = { upper: [-42, 26], lower: [-30, 24] };
const only = (r: Limb, l: Limb = FREE): Pair => ({ r, l });

/** Bell a step in front on the floor, hips back, back flat, hands on the handle. */
const reachFor = (two: boolean): Step => ({
  hips: [-31, 62], lean: 72, curl: -6, nod: -28, legs: WIDE,
  arms: two ? { to: [37, 22, 4], bend: [-0.5, 0, 1] } : only({ to: [36, 22, 4], bend: [-0.5, 0, 1] }, FREE_BACK),
});
/** Hips right back, the bell flung through between the thighs, above the knees. */
const hiked = (two: boolean): Step => ({
  hips: [-27, 80], lean: 64, curl: -6, nod: -24, legs: WIDE,
  arms: two ? { to: [-14, 58, 3.5], bend: [0.2, 0, 1] } : only({ to: [-14, 57, 1], bend: [0.2, 0, 1] }, FREE_BACK),
});
const UP: Trunk = { hips: [2, 92], lean: -1, curl: -5, legs: WIDE };

/** Fist under the chin, forearm upright, elbow on the ribs. */
const RACK: Limb = { to: [12, 145, 12.5], bend: [0.1, -1, -0.1] };
const PRESSED: Limb = { to: [0, 199.5, 18], bend: [0.6, 0, 1] };

const racking: Step = { ...UP, hips: [0, 92], arms: only(RACK) };
const pressing: Step = { ...UP, hips: [0, 92], shrug: 2, arms: only(PRESSED) };

/** Taken off the floor once, then every rep starts from the swing back. */
const ONE_BELL = { view: 30, rep: 1 } as const;

const KETTLEBELL: Record<string, Move> = {
  'kettlebell-swing': {
    view: [16, 8], rep: 1,
    steps: [
      say('Stand a small step behind the bell, feet wider than your hips. Push your hips back, back flat, and take it in both hands, palms towards you.', swung(reachFor(true))),
      say('Swing the bell back between your legs, high up near your groin. Hips go back, knees bend only a little.', swung(hiked(true))),
      say('Snap your hips forward and stand up tall, backside squeezed. The bell floats to chest height, then falls back between your legs.', swung({
        ...UP, arms: { to: [55, 128, 4], bend: [0, -0.6, 1] },
      })),
    ],
    kit: (b, i) => kettlebell(b.grip, i ? arc([0, -1, 0], sits(b.armR, 'fling', 1), Math.min(1, i)).map((n, k) => (k === 2 ? 0 : n)) as V3 : [0, -1, 0]),
    line: 'back',
    cue: 'It is a jump without leaving the floor, not a squat and not a front raise. Your arms are only ropes.',
    tips: [
      'Keep your back flat every time the bell goes back',
      'Feel it in your backside and thighs, never your lower back',
      'To stop, let it swing back once, then set it down in front',
    ],
    breathe: 'Sharp breath out as your hips snap forward. Breathe in as the bell swings back.',
  },
  'kb-single-arm-swing': {
    view: [18, 8], rep: 1,
    steps: [
      say('Stand a small step behind the bell, feet wider than your hips. Push your hips back and take the handle in one hand.', swung(reachFor(false))),
      say('Swing the bell back between your legs, high up. Keep both shoulders level and let the free arm swing back too.', swung(hiked(false))),
      say('Snap your hips forward and stand tall. The bell floats to chest height, then let it fall back between your legs.', swung({
        ...UP, arms: only({ to: [56, 128, 9], bend: [0, -0.6, 1] }, { upper: [14, 22], lower: [40, 14] }),
      })),
    ],
    kit: (b, i) => bell(b.armR, ['down', 'fling', 'fling'], i),
    line: 'back',
    cue: 'The bell will try to twist you round. Keep your chest square to the front from start to finish.',
    tips: [
      'Hips do the work, the arm hangs like a rope',
      'Feel it in your backside, and your middle fighting the twist',
      'Do all your reps on one arm, then set it down and swap',
    ],
    breathe: 'Breathe out hard as you snap up tall, and in as the bell drops back.',
  },
  'kb-clean': {
    ...ONE_BELL,
    steps: [
      say('Stand a small step behind the bell, feet wider than your hips. Push your hips back, back flat, and take the handle in one hand.', swung(reachFor(false))),
      say('Swing it back between your legs, just as you would for a swing.', swung(hiked(false))),
      say('Stand up fast. Keep your elbow by your ribs so the bell climbs close to you, like doing up a zip.', swung({
        ...UP, arms: only({ to: [22, 110, 16], bend: [-1, -0.4, 0.3] }),
      })),
      say('Slide your hand round the handle. The bell rolls softly onto your forearm, fist by your collarbone. Then let it drop back down.', racking),
    ],
    kit: (b, i) => bell(b.armR, ['down', 'fling', 'fling', 'rack'], i),
    cue: 'If it bangs your forearm, it swung out too wide. Keep it close and move your hand round the bell.',
    tips: [
      'Your hips lift it, your arm only steers',
      'Wrist straight, forearm upright, elbow on your ribs',
      'Do all your reps on one side, then swap hands',
    ],
    breathe: 'Breathe out as the bell comes up to your shoulder, in as it drops back.',
  },
  'kb-snatch': {
    ...ONE_BELL,
    steps: [
      say('Stand a small step behind the bell. Push your hips back with a flat back and take the handle in one hand.', swung(reachFor(false))),
      say('Swing it back between your legs, hips right back, arm long and loose.', swung(hiked(false))),
      say('Snap your hips forward. As the bell passes your chest, pull your elbow back so it stays close to you.', swung({
        ...UP, hips: [2, 93], arms: only({ to: [26, 146, 20], bend: [-1, 0.2, 0.7] }),
      })),
      say('Punch your hand up through the handle so the bell settles on the back of your forearm, arm straight. Then let it fall close in front of you and swing back through.', pressing),
    ],
    kit: (b, i) => bell(b.armR, ['down', 'fling', 'fling', 'over'], i),
    cue: 'One smooth move from between your legs to overhead. Do not stop at the shoulder and press.',
    tips: [
      'Punch up before the bell flips, so it does not hit your arm',
      'Finish with your arm by your ear and your wrist straight',
      'Learn the swing and the clean first, and swap arms each set',
    ],
    breathe: 'Breathe out as the bell flies up, in as it falls and swings back.',
  },
  'kb-clean-press': {
    ...ONE_BELL,
    steps: [
      say('Bell on the floor a small step in front of you, feet wide. Push your hips back, keep your back flat and take the handle in one hand.', swung(reachFor(false))),
      say('Swing it back between your legs, hips back, arm long.', swung(hiked(false))),
      swung({ ...UP, arms: only({ to: [22, 110, 16], bend: [-1, -0.4, 0.3] }) }),
      say('Stand up fast and guide the bell in close, so it lands on your forearm with your fist by your collarbone.', racking),
      say('Pause, squeeze your backside, then press straight up until your arm locks. Lower it to your shoulder, then back down.', pressing),
    ],
    kit: (b, i) => bell(b.armR, ['down', 'fling', 'fling', 'rack', 'over'], i),
    cue: 'Two separate parts: your hips bring it to the shoulder, then your arm presses it with your legs straight.',
    tips: [
      'Do not lean away from the bell as it goes up',
      'Feel the press in your shoulder and the back of your arm',
      'Finish all your reps on one arm before you swap',
    ],
    breathe: 'Out as the bell lands at your shoulder. Breathe in there, then out as you press.',
  },
  'kb-complex': {
    ...ONE_BELL, view: 30,
    steps: [
      say('A complex is several lifts in a row without a rest. In this example, start with one hand on the bell, hips back, back flat.', swung(reachFor(false))),
      say('Swing the bell back between your legs, high up, hips right back.', swung(hiked(false))),
      say('Swing: snap your hips forward and let the bell float to chest height, then fall back through your legs.', swung({
        ...UP, arms: only({ to: [56, 128, 9], bend: [0, -0.6, 1] }, { upper: [14, 22], lower: [40, 14] }),
      })),
      swung(hiked(false)),
      swung({ ...UP, arms: only({ to: [22, 110, 16], bend: [-1, -0.4, 0.3] }) }),
      say('Clean: on the next swing keep your elbow in, and bring the bell to rest on your forearm at your shoulder.', racking),
      say('Squat: sit down between your knees with your chest up and the bell held still at your shoulder.', squatRacked()),
      racking,
      say('Press: stand up, then push the bell overhead until your arm locks. Bring it down and start again.', pressing),
      racking,
    ],
    kit: (b, i) => bell(b.armR, ['down', 'fling', 'fling', 'fling', 'fling', 'rack', 'rack', 'rack', 'over', 'rack', 'fling'], i),
    loop: 'round',
    cue: 'The bell never touches the floor until the round is done. Pick a weight you can press, as that is the hardest part.',
    tips: [
      'Do all the reps on one side, then change hands',
      'Back flat on the swings, chest up in the squat',
      'Slow down or stop when your swings lose their snap',
    ],
    breathe: 'Out on every hard part: the snap up, standing up, the press. In on the way down.',
  },
  'sumo-deadlift-high-pull': {
    view: [46, 8],
    steps: [
      say('Stand very wide over the bell, toes turned out. Sit your hips back and down, back flat, both hands on the handle, palms facing you.', swung({
        hips: [-25, 44.5], lean: 50, curl: -6, nod: -20,
        legs: { to: foot(0, 33), toes: [90, 34], bend: [0.6, 0.4, 1] },
        arms: { to: [8, 22, 4], bend: [-0.4, 0, 1] },
      })),
      say('Drive through your heels and stand up hard, hips forward. Your arms stay straight until you are tall.', swung({
        hips: [1, 89], lean: -1, curl: -5,
        legs: { to: foot(0, 33), toes: [90, 34], bend: [0.6, 0.4, 1] },
        arms: { to: [11, 83.5, 4], bend: [-0.3, 0, 1] },
      })),
      say('Let that push carry the bell up to your lower chest, elbows out to the sides, no higher than your shoulders. Then lower it the same way.', {
        hips: [1, 89], lean: -1, curl: -5, shrug: 3,
        legs: { to: foot(0, 33), toes: [90, 34], bend: [0.6, 0.4, 1] },
        arms: { to: [14, 122, 6], bend: [-0.1, 0.12, 1] },
      }),
    ],
    kit: b => kettlebell(b.grip),
    line: 'back',
    cue: 'Legs first, then arms. If your elbows bend before you are standing, your shoulders are doing the lifting.',
    tips: [
      'Push your knees out over your toes on the way down',
      'Elbows stay higher than your hands at the top',
      'If the pull pinches your shoulders, stop lower or leave it out',
    ],
    breathe: 'Breathe in at the bottom, out as you drive up and pull. In again on the way down.',
  },
};

/** At the bottom of a squat with the bell still at the shoulder. */
function squatRacked(): Step {
  const p: Trunk = { hips: [-15, 40], lean: 15, curl: -5, nod: -8, legs: { to: foot(0, 19), toes: [90, 18], bend: [1, 0.5, 0.8] } };
  const s = at(shoulderOf(p).armR.a, [[1, 0, 0], 13.5], [[0, 1, 0], 4], [[0, 0, 1], -5]);
  return { ...p, arms: only({ to: s, bend: [0.1, -1, -0.1] }, { upper: [48, 20], lower: [66, 10] }) };
}

/** What lies between the values at each step, going round to the first after the last. */
function track(list: V3[], phase: number): V3 {
  const i = Math.floor(phase + 1e-6);
  return mix3(list[i % list.length], list[(i + 1) % list.length], Math.max(0, phase - i));
}

/** Two dumbbells, or the right hand's only, with the way the handles run at each step. */
const bells = (runs: V3[], one = false): Move['kit'] => (b, i) => {
  const d = track(runs, i);
  return [...dumbbell(b.armR.c, d, 7.5), ...(one ? [] : dumbbell(b.armL.c, d, 7.5))];
};
const ALONG: V3 = [1, 0, 0];
const ACROSS: V3 = [0, 0, 1];
const TILTED: V3 = [0.95, 0.3, 0];

/** Dumbbells at the shoulders, palms facing each other, back ends resting on the shoulders. */
function dbRacked(p: Trunk): Step {
  const b = shoulderOf(p);
  const s = at(b.armR.a, [b.top[0], 9], [b.top[1], 14.5]);
  return { ...p, arms: { to: [s[0], s[1], 20], bend: [0.35, -1, 0.05] } };
}
/** The right arm locked overhead, the left as given. */
function oneUp(p: Trunk, l: Limb): Step {
  const s = shoulderOf({ ...p, shrug: 3 }).armR.a;
  return { ...p, shrug: 3, arms: only({ to: [s[0] - 1, s[1] + 57.6, 18], bend: [0.6, 0, 1] }, l) };
}
const beside = (p: Trunk, x: number, out = 28): Step => hang(p, x, out);
/** The same position with only the right hand down, the left arm out for balance. */
const oneDown = (p: Step, l: Limb = { upper: [20, 26], lower: [40, 16] }): Step => ({ ...p, arms: only((p.arms as { r: Limb }).r, l) });
/** Half-way up from the floor: hips and shoulders have risen together and the shins are upright again, so the knees don't slide forward. */
const RISING: Trunk = { hips: [-28, 79], lean: 50, curl: -6, nod: -21, legs: narrow };
const DB_LOW: Trunk = { hips: [-35, 42], lean: 60, curl: -6, nod: -26, legs: narrow };
const DB_TALL: Trunk = { hips: [3, 99.5], lean: -5, curl: -5, nod: 2, shrug: 5, legs: toes };
const SPLAY: Limb = { to: foot(0, 17), toes: [90, 14], bend: [1, 0.5, 0.7] };

const DUMBBELL: Record<string, Move> = {
  'db-clean': {
    view: 28,
    steps: [
      say('Pick up a dumbbell in each hand with a flat back. Stand tall, arms at your sides, palms facing in, feet under your hips.', beside({ hips: [-1, 92], lean: 2, curl: -5, legs: narrow }, 1)),
      say('Push your hips back and lower the dumbbells beside your legs to just below your knees. Back flat, chest up.', swung(beside({
        hips: [-31, 77], lean: 59, curl: -6, nod: -24, legs: narrow,
      }, 5))),
      say('Jump up tall onto your toes and lift your shoulders to your ears, arms still straight.', beside(DB_TALL, 1)),
      say('Drop under the dumbbells and whip your elbows forward. Catch them on your shoulders, knees a quarter bent.', dbRacked(HIGH)),
      say('Stand up straight. Then lower the dumbbells to your sides under control, ready for the next one.', dbRacked(STAND)),
    ],
    kit: bells([ALONG, ALONG, ALONG, TILTED, TILTED]), loop: 'round',
    cue: 'It is a jump, not a curl. The dumbbells fly up because your legs and hips threw them.',
    tips: [
      'Keep the dumbbells close, brushing past your thighs',
      'Back flat and chest up on the way down',
      'Bend your knees as they land, so your shoulders do not take it all',
    ],
    breathe: 'Breathe in on the way down, out as you jump and catch. Breathe again standing tall.',
  },
  'db-clean-and-press': {
    view: 28,
    steps: [
      say('Dumbbells on the floor beside your feet. Bend your knees, push your hips back and grip them, palms facing in, back flat.', swung(hangAt(DB_LOW, 4, 9, 28))),
      swung(beside(RISING, 4)),
      say('Stand up fast onto your toes, dumbbells close to your legs, arms straight and shoulders lifted.', beside(DB_TALL, 1)),
      say('Whip your elbows forward and catch the dumbbells on your shoulders with soft knees.', dbRacked(HIGH)),
      say('Straighten your legs and stand still for a moment, backside squeezed.', dbRacked(STAND)),
      say('Press both dumbbells straight up until your arms lock. Then lower them to your shoulders, then hips back and down to the floor.', overhead(STAND, -1, 21)),
      dbRacked(STAND),
      beside({ ...STAND, legs: narrow }, 3),
      swung(beside(RISING, 4)),
    ],
    kit: bells([ALONG, ALONG, ALONG, TILTED, TILTED, ALONG, TILTED, ALONG, ALONG]), loop: 'round',
    cue: 'Legs and hips bring them to your shoulders. Only then do your arms take over and press.',
    tips: [
      'Set your back flat again every time you go to the floor',
      'Do not lean back as you press',
      'Finish with your arms beside your ears',
    ],
    breathe: 'Out as they land on your shoulders, a breath in there, and out as you press.',
  },
  'db-snatch': {
    view: 42,
    steps: [
      say('Stand over one dumbbell, feet shoulder-width apart. Hips back, back flat, and grip it in one hand, palm facing you.',
        oneDown(swung(hangAt({ hips: [-31, 44], lean: 60, curl: -6, nod: -26, legs: SPLAY }, 11, 9, 5)))),
      oneDown(swung(hang({ ...RISING, legs: SPLAY }, 9, 6))),
      say('Drive up tall onto your toes. The dumbbell comes up close to your body with your arm still straight.',
        oneDown(swung(hang({ ...DB_TALL, legs: { ...heelUp(0, 17, 34), bend: KNEES } }, 14, 12)), FREE)),
      say('Pull your elbow high so the dumbbell keeps climbing close to your chest, and start to drop under it.', {
        hips: [-2, 88], lean: -2, curl: -4, nod: -4, shrug: 3, legs: SPLAY,
        arms: only({ to: [17, 128, 17], bend: [-0.3, 0.7, 1] }),
      }),
      say('Punch your hand to the ceiling and land with your arm locked, knees a little bent, feet flat.', oneUp({ ...HIGH, legs: SPLAY }, { upper: [10, 40], lower: [22, 34] })),
      say('Stand up straight with the dumbbell over your shoulder. Then lower it to your shoulder, and to the floor.', oneUp({ ...STAND, legs: SPLAY }, FREE)),
      { ...STAND, legs: SPLAY, arms: only({ to: [16, 148, 21], bend: [0.3, -1, 0.1] }) },
      oneDown(swung(hang({ ...STAND, legs: SPLAY }, 13, 14)), FREE),
      oneDown(swung(hang({ ...RISING, legs: SPLAY }, 9, 6))),
    ],
    kit: bells([ACROSS], true), loop: 'round',
    cue: 'Floor to overhead in one move. The jump sends it up, then you punch under it. It is never a slow press.',
    tips: [
      'Back flat and chest up before every pull',
      'Keep it close to your body, never swing it out in front',
      'Do all the reps on one arm, then change over',
    ],
    breathe: 'Breathe in before you pull, out hard as you punch it overhead.',
  },
  'bb-complex': {
    view: 30,
    steps: [
      say('A complex is several lifts in a row without letting go. For this one, big rubber plates on, bar over your feet, hands just outside your legs.', floor(CLEAN)),
      knees(CLEAN),
      say('Deadlift: push the floor away and stand up tall with the bar against your thighs.', held(CLEAN)),
      above(CLEAN),
      say('Row: tip forward with a flat back and pull the bar to your belly, elbows brushing your sides.', {
        hips: [-26, 84], lean: 60, curl: -6, nod: -22, legs: narrow,
        arms: { to: [2.5, 86, CLEAN], bend: [-1, 0.6, 0.35] },
      }),
      above(CLEAN),
      tall(CLEAN),
      under(CLEAN, false),
      say('Clean: jump tall, drop under the bar and catch it on the front of your shoulders, elbows high.', racked(HIGH)),
      say('Front squat: sit down between your knees with your chest up and your elbows still high.', racked(LOW)),
      ready(STAND),
      passing,
      say('Press: stand up and push the bar overhead until your arms lock. Then lower it to the floor and start again.', overhead(STAND, -1, CLEAN)),
      lowered(CLEAN),
      held(CLEAN),
      above(CLEAN),
      knees(CLEAN),
    ],
    kit: bar(), loop: 'round',
    cue: 'The bar stays in your hands for the whole round. Choose a weight you can press, as that is the hardest part.',
    tips: [
      'Do all the reps of one lift before moving to the next',
      'Reset a flat back each time you bend over',
      'Stop the round if your form slips, not when you run out of breath',
    ],
    breathe: 'Breathe in on the way down and out on the way up, on every lift.',
  },
};

// ─── Stones, bags, tyres and sleds ──────────────────────────────────────────

/** A filled bag: a fat tube with round ends. It has to know where it is seen from to close up without a seam. */
function sack(a: V3, b: V3, r: number, [yaw, pitch]: [number, number], bias = 0): Solid[] {
  const flat = Math.cos(pitch / DEG);
  const to: V3 = [Math.sin(yaw / DEG) * flat, Math.sin(pitch / DEG), Math.cos(yaw / DEG) * flat];
  const mid = mix3(a, b, 0.5);
  const end = (c: V3): Solid => ({ t: 'ball', c, r, bias: bias + dot(sub(mid, c), to) - 0.01 });
  const along = unit(sub(b, a));
  const u = unit(cross(along, Math.abs(along[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0]));
  const v = cross(along, u);
  // Two stitched seams, only where they face the eye.
  const seam = (t: number): Solid => {
    const c = mix3(a, b, t);
    const w0 = Math.atan2(dot(v, to), dot(u, to));
    return wire(Array.from({ length: 9 }, (_, i) => {
      const w = w0 + ((i - 4) / 4) * 1.35;
      return at(c, [u, Math.cos(w) * r * 0.97], [v, Math.sin(w) * r * 0.97]);
    }), 0.5, bias + dot(sub(mid, c), to) - r + 0.02);
  };
  return [end(a), end(b), { t: 'rod', a, b, r: r + 0.7, hollow: true, bias }, seam(0.12), seam(0.88)];
}

const ASTRIDE: Limb = { to: foot(0, 24), toes: [90, 18], bend: [1, 0.5, 0.7] };
/** Where the stone's middle is at each step. */
const STONE: V3[] = [[11, 18.5, 0], [12, 48, 0], [17, 63, 0], [17, 74, 0], [19, 131, 0]];

/** The sack pulled up to the knees, hips high, on its way to the lap. */
const SACK_UP: Step = {
  hips: [-33, 70], lean: 72, curl: -5, nod: -26, legs: { ...ASTRIDE, to: foot(0, 20) },
  arms: { to: [16, 33, 15], bend: [-0.2, 0.1, 1] },
};
/** The sack's middle and the way it lies at each step. */
const SACK: [V3, V3][] = [
  [[20, 12.5, 0], [0, 0, 1]], [[14, 41, 0], [0, 0, 1]], [[13, 66, 0], [0, 0, 1]], [[22, 120, -2], [0, 0, 1]], [[1, 158, -21], [0.97, -0.1, -0.2]],
];

const TYRE = { r: 52, far: 120, thick: 36 };
/** A big tyre lying flat, or tipped up by `deg` about its far bottom edge, which is `far` forward. */
function tyre(deg: number, r = TYRE.r, far = TYRE.far, thick = TYRE.thick): Solid[] {
  const u: V3 = [-Math.cos(deg / DEG), Math.sin(deg / DEG), 0];
  const n: V3 = [Math.sin(deg / DEG), Math.cos(deg / DEG), 0];
  // Past upright it stands on its other edge, a tyre's width further on.
  const edge: V3 = deg > 90 ? at([far + thick, 0, 0], [n, -thick]) : [far, 0, 0];
  const c = at(edge, [u, r], [n, thick / 2]);
  const side = cross(u, n);
  const tread: Solid[] = [];
  for (let k = 0; k < 18; k++) {
    const w = (k / 18) * Math.PI * 2;
    const out = at([0, 0, 0], [u, Math.cos(w)], [side, Math.sin(w)]);
    // The far side of the tread stays behind the tyre.
    if (dot(out, [0.42, 0.15, 0.9]) < 0.25) continue;
    const p = (h: number) => at(c, [out, r + 0.4], [n, h]);
    tread.push({ t: 'wire', pts: [p(4 - thick / 2), p(thick / 2 - 4)], r: 0.7, bias: -r * dot(out, [0.42, 0.15, 0.9]) - 9 });
  }
  return [disc(c, n, r, thick, -10), ...tread];
}

/** A sled: two runners, a stack of plates, and uprights to push on if wanted. */
function sled(x: number, uprights: boolean): Solid[] {
  const z = 23;
  return [
    ...[z, -z].map(k => rod([x - 6, 2.6, k], [x + 62, 2.6, k], 2.2, -6)),
    block([x + 30, 6.5, 0], [4, 50, 46], 0, -8),
    ...[0, 1, 2].map(k => disc([x + 32, 11.5 + k * 5.5, 0], [0, 1, 0], 19, 5, -4 + k)),
    ...(uprights ? [z, -z].map(k => post([x, 5, k], [x, 112, k], 2.4)) : []),
  ];
}

/** One leg at the four moments of a driving step: planted under the hips, half-way, pushed out behind, swinging through. */
const DRIVES: Limb[] = [
  { ...heelUp(-12, 10, 16), bend: [1, 0.6, 0.15] },
  { ...heelUp(-46, 10, 28), bend: [1, 0.4, 0.1] },
  { ...heelUp(-78.5, 10, 40), bend: [1, 0.2, 0.1] },
  { to: [-34, 30, 10], toes: [48, 0], bend: [1, 0.7, 0.1] },
];

/** The same going backwards: reaching behind on the ball of the foot, heel down, straightening, stepping back. */
const BACKWARD: Limb[] = [
  { ...heelUp(-32, 10, 30), bend: [1, 0.4, 0.2] },
  { to: foot(-10, 10), bend: [1, 0.4, 0.2] },
  { to: foot(16, 10), bend: [1, 0.5, 0.2] },
  { to: [-6, 15, 10], toes: [80, 0], bend: [1, 0.5, 0.2] },
];

/**
 * Hand over hand on a rope. `right` is the hand that pulls. First it is far out
 * in front with the body tipped after it; then the body has sat back, that hand
 * is at the hip, and the other has let go to reach past it.
 */
function pulling(right: boolean, back: boolean): Step {
  const pulls: Limb = back ? { to: [-6, 93, 20], bend: [-1, 0.1, 0.4] } : { to: [55, 97, 4], bend: [-0.3, -1, 0.5] };
  const other: Limb = back ? { to: [17, 112, 9], bend: [-0.5, -0.8, 0.6] } : { to: [2, 92, 17], bend: [-1, 0.1, 0.4] };
  return {
    ...(back ? { hips: [-22, 73], lean: -10, curl: -4, nod: 4 } : { hips: [-15, 76], lean: 25, curl: -5, nod: -10 }), twist: (right ? 1 : -1) * (back ? -8 : 9),
    legs: { r: { to: foot(-22, 14), bend: [1, 0.5, 0.4] }, l: { to: foot(16, 13), bend: [1, 0.5, 0.3] } },
    arms: right ? { r: pulls, l: other } : { r: other, l: pulls },
  };
}

/** Left foot a little ahead of the right. */
const STAGGER: { r: Limb; l: Limb } = {
  r: { to: foot(-42, 15), bend: [1, 0.5, 0.4] }, l: { to: foot(-22, 14), bend: [1, 0.5, 0.4] },
};

const STRONG: Record<string, Move> = {
  'atlas-stone': {
    view: [24, 8],
    steps: [
      say('Stand with a foot either side of the stone. Hips high, back flat, and wrap your arms round it with your fingers underneath.', {
        hips: [-32, 51.5], lean: 78, curl: -4, nod: -24, legs: ASTRIDE,
        arms: { to: [12, 5.5, 14], bend: [-0.2, 0.3, 1] },
      }),
      {
        hips: [-33, 71], lean: 74, curl: -4, nod: -26, legs: ASTRIDE,
        arms: { to: [14, 33, 14], bend: [-0.2, 0.3, 1] },
      },
      say('Squeeze it to you and pull it up past your knees, then sit back and rest the stone on your thighs.', {
        hips: [-25, 41], lean: 26, curl: -3, nod: -4, legs: ASTRIDE,
        arms: { to: [29, 52, 8], bend: [0.1, -0.5, 1] },
      }),
      say('Move your arms up over the top of the stone one at a time, and hug it hard to your chest.', {
        hips: [-24, 43], lean: 18, curl: -3, nod: -2, legs: ASTRIDE,
        arms: { to: [31, 82, 7], bend: [0.1, 0.1, 1] },
      }),
      say('Drive through your heels and push your hips forward until you stand tall. Then lower it to your lap, and to the floor.', {
        hips: [2, 90], lean: -11, curl: -4, legs: ASTRIDE,
        arms: { to: [33, 134, 7], bend: [0.1, 0, 1] },
      }),
    ],
    kit: (_, i) => [ball(track(STONE, i), 18, -4)],
    line: 'back',
    cue: 'Floor to lap, then lap to chest. Trying to lift it straight up in one go is what goes wrong.',
    tips: [
      'Keep squeezing the stone into you with your arms',
      'Feel it in your backside and thighs as you stand up',
      'Losing it? Open your arms, let it drop and keep your toes clear',
    ],
    breathe: 'Big breath in and hold it to your lap. Breathe there, then out as you stand up tall.',
  },
  'sandbag-to-shoulder': {
    view: [34, 8],
    steps: [
      say('Bag on the floor against your shins. Feet wide, hips back, back flat, and get your hands right underneath it.', {
        hips: [-29, 45], lean: 72, curl: -5, nod: -26, legs: { ...ASTRIDE, to: foot(0, 20) },
        arms: { to: [21, 4.5, 15], bend: [-0.2, 0.1, 1] },
      }),
      SACK_UP,
      say('Pull it up close and sit back so it rests on your thighs. Wrap your arms further round it.', {
        hips: [-25, 41], lean: 26, curl: -4, nod: -4, legs: { ...ASTRIDE, to: foot(0, 20) },
        arms: { to: [23, 57, 13], bend: [0, -0.4, 1] },
      }),
      say('Stand up hard, driving your hips forward, so the bag jumps up your chest. Go right up onto your toes.', {
        hips: [2, 98], lean: -4, curl: -5, shrug: 3, legs: { ...heelUp(0, 20, 30), bend: [1, 0.5, 0.5] },
        arms: { to: [32, 111, 14], bend: [-0.2, -0.4, 1] },
      }),
      say('Turn a little and roll the bag onto one shoulder. Stand tall and hold it there, then let it back down and swap sides.', {
        hips: [0, 91.5], lean: 0, curl: -5, legs: { ...ASTRIDE, to: foot(0, 20) },
        arms: { r: { to: [23, 145, -9], bend: [0.6, -1, 0.3] }, l: { to: [27, 148, 22], bend: [0.4, -1, 0.5] } },
      }),
    ],
    kit: (_, i) => {
      const j = Math.floor(i + 1e-6);
      const t = Math.max(0, i - j);
      const [p, q] = [SACK[j], SACK[Math.min(j + 1, 4)]];
      const c = mix3(p[0], q[0], t);
      const d = arc(p[1], q[1], t);
      return sack(at(c, [d, -19]), at(c, [d, 19]), 11.5, [34, 8], -3);
    },
    line: 'back',
    cue: 'Your hips throw the bag up to your shoulder. If your arms are curling it, it is not going to get there.',
    tips: [
      'Keep the bag touching your body all the way up',
      'Chest up and back flat before it leaves the floor',
      'To put it down, slide it off in front and bend your knees',
    ],
    breathe: 'Breathe in and hold as you lift, breathe once at your lap, out as you throw it up.',
  },
  'tire-flip': {
    view: [22, 9],
    steps: [
      say('Feet back, chest and shoulders leaning on the tyre, hips low, back flat. Fingers under the edge, palms up, arms straight and wider than your knees.', {
        hips: [-25, 43], lean: 78, curl: -5, nod: -34, legs: { ...heelUp(-42, 14, 20), bend: [1, 0.3, 0.6] },
        arms: { to: [19, 4, 43], bend: [-0.6, 0, 1] },
      }),
      say('Drive forward and up through your legs, pushing with your chest, as if to shove the tyre away. Arms stay long.', {
        hips: [0, 63.7], lean: 52, curl: -5, nod: -22,
        legs: { r: { ...heelUp(-52, 12, 38), bend: [1, 0.3, 0.2] }, l: { to: foot(-10, 12), bend: [1, 0.4, 0.2] } },
        arms: { to: [28, 43, 41], bend: [-0.6, -0.3, 1] },
      }),
      say('When it reaches your hips, step in and drive one knee into it. Turn your hands over so they push, not pull.', {
        hips: [48, 86], lean: 25, curl: -5, nod: -8,
        legs: { r: { to: [71, 29, 12], toes: [62, 0], bend: [1, 0.6, 0.1] }, l: { ...heelUp(16, 12, 24), bend: [1, 0.3, 0.2] } },
        arms: { to: [78, 85, 21], bend: [-0.5, -1, 0.5], open: true, fingers: [165] },
      }),
      say('Walk through and push hard with both hands until it tips over. Then step up to it and set yourself again.', {
        hips: [80, 86], lean: 25, curl: -5, nod: -8,
        legs: { r: { to: foot(92, 12), bend: [1, 0.4, 0.2] }, l: { ...heelUp(38, 12, 36), bend: [1, 0.2, 0.2] } },
        arms: { to: [130, 87, 19], bend: [-0.2, -1, 0.5], open: true, fingers: [175] },
      }),
      {
        hips: [84, 87], lean: 20, curl: -5, nod: -4,
        legs: { r: { to: foot(92, 12), bend: [1, 0.4, 0.2] }, l: { ...heelUp(38, 12, 36), bend: [1, 0.2, 0.2] } },
        arms: { to: [138, 104, 19], bend: [-0.2, -1, 0.5], open: true, fingers: [130] },
      },
    ],
    kit: (_, i) => tyre(i > 4 ? 142 : track([0, 25, 66, 99, 126].map((d): V3 => [d, 0, 0]), i)[0]),
    loop: 'again', arrows: ['hands'],
    cue: 'Push it forward and up like a rugby scrum. It is not a deadlift, and your arms must not curl it.',
    tips: [
      'Check nobody and nothing is on the far side before you start',
      'Feel your legs doing the work, chest pressed to the tyre',
      'If it starts to fall back, let go and step well away',
    ],
    breathe: 'Big breath before you push. Breathe out hard as you drive the tyre up and over.',
  },
  'sledgehammer-swing': {
    view: [30, 9],
    steps: [
      say('Stand a stride back from the tyre, one foot a little ahead. One hand at the end of the handle, the other up near the head.', {
        hips: [-32, 88], lean: 8, curl: -4, twist: -14, legs: STAGGER,
        arms: { r: { to: [-10, 86, 29], bend: [-0.6, -0.4, 1] }, l: { to: [-12, 112, 6], bend: [0.1, -0.6, 1] } },
      }),
      {
        hips: [-31, 90], lean: 2, curl: -5, twist: -16, legs: STAGGER,
        arms: { r: { to: [-2, 142, 34], bend: [-0.4, -0.6, 1] }, l: { to: [-6, 122, 2], bend: [0.3, -0.4, 1] } },
      },
      say('Lift the hammer up over your shoulder, stretching tall, with your top hand still near the head.', {
        hips: [-30, 92], lean: -5, curl: -5, twist: -16, nod: 4,
        legs: { ...STAGGER, r: { ...heelUp(-42, 15, 12), bend: [1, 0.5, 0.4] } },
        arms: { r: { to: [-47, 187, 22], bend: [0.3, 0.2, 1] }, l: { to: [-9, 160, 2], bend: [0.8, 0, 0.6] } },
      }),
      {
        hips: [-38, 82], lean: 16, curl: -5, twist: -4, nod: -4, legs: STAGGER,
        arms: { r: { to: [13, 157, 4], bend: [-0.2, -0.3, 1] }, l: { to: [17, 143, 0], bend: [-0.2, -0.5, 1] } },
      },
      say('Slide your top hand down to meet the other as you swing. Sink at your hips and knees and hit the tyre flat. Then lift again.', {
        hips: [-49, 66], lean: 52, curl: -5, nod: -18, legs: STAGGER,
        arms: { r: { to: [10.3, 47.9, 2.5], bend: [-0.2, -0.5, 1] }, l: { to: [0, 50, 0], bend: [-0.2, -0.5, 1] } },
      }),
    ],
    kit: b => {
      const u = unit(sub(b.armR.c, b.armL.c));
      const end = at(b.armL.c, [u, -7]);
      const head = at(end, [u, 84]);
      return [
        ...tyre(0, 42, 104, 26), rod(end, head, 1.5),
        // The head lies across the handle and lands face down.
        { t: 'disc', c: head, axis: unit(cross(u, ACROSS)), r: 5, thick: 17, bias: 2 },
      ];
    },
    loop: 'round', arrows: ['hands'],
    cue: 'Your top hand slides. It is near the head on the way up and meets the other hand on the way down.',
    tips: [
      'Sink your hips as it lands and keep your back flat',
      'Loose grip as it bounces, and check nobody is near you',
      'Swap which hand is on top every few hits',
    ],
    breathe: 'Breathe in as the hammer goes up, out hard as it hits.',
  },
  'sled-push': {
    view: [18, 8],
    steps: DRIVES.map((_, k): Step => ({
      ...(k === 0 ? { say: 'Hold the posts with straight arms and lean in until your body slopes from your heels to your head. Push off the ball of one foot.' } : {}),
      ...(k === 2 ? { say: 'Drive that leg out straight behind you as the other knee comes through. Short, hard steps, and stay low.' } : {}),
      hips: [-12, k % 2 ? 78 : 77], lean: 46, curl: -4, nod: -18,
      legs: { r: DRIVES[k], l: DRIVES[(k + 2) % 4] },
      arms: { to: [76.8, 97, 23], bend: [-0.2, -1, 0.3] },
    })),
    kit: () => sled(79, true),
    loop: 'round', arrows: ['feet'],
    cue: 'Push the floor away behind you. The sled moves because your legs straighten, not because your arms push.',
    tips: [
      'Arms stay locked, so your legs push straight into the sled',
      'Hips level with your body line, not up in the air',
      'Feel it in your thighs, backside and calves',
    ],
    breathe: 'Short, steady breaths, one out with every couple of steps. Do not hold it.',
  },
  'sled-drag': {
    view: [20, 8],
    steps: BACKWARD.map((_, k): Step => ({
      ...(k === 0 ? { say: 'Face the sled with a strap in each hand. Sit back against it, arms straight, knees bent, and reach one foot behind you.' } : {}),
      ...(k === 2 ? { say: 'Land on the ball of that foot, press the heel down and straighten the knee to pull the sled. Then the other foot.' } : {}),
      hips: [-6, k % 2 ? 79 : 78], lean: -10, curl: -5, nod: 4,
      legs: { r: BACKWARD[k], l: BACKWARD[(k + 2) % 4] },
      arms: { to: [34, 98.5, 17], bend: [-0.5, -0.5, 1] },
    })),
    kit: b => [
      ...sled(104, false),
      ...[b.armR.c, b.armL.c].map(h => wire([h, [98, 8, h[2] * 0.4]], 1.1)),
      ...[b.armR.c, b.armL.c].map(h => rod(at(h, [[0, 1, 0], -6]), at(h, [[0, 1, 0], 6]), 1.4)),
    ],
    loop: 'round', arrows: [],
    cue: 'Your arms are only straps. Every step is your thigh straightening your knee against the floor.',
    tips: [
      'Stay sat back with your knees bent, do not stand up',
      'Small steps, with the strap always tight',
      'You should feel it burning just above your knees',
    ],
    breathe: 'Keep a steady rhythm, breathing out as each leg straightens.',
  },
  'sled-pull': {
    view: [20, 8],
    steps: [
      say('Face the sled with the rope tight. One foot ahead, knees bent, hips back, back flat. Reach out with one hand.', pulling(true, false)),
      say('Lean back and pull that hand to your hip while the other reaches out to take the rope. Hand over hand until it arrives.', pulling(true, true)),
      pulling(false, false),
      pulling(false, true),
    ],
    kit: (b, i) => {
      const near = [b.armR.c, b.armL.c].sort((p, q) => p[0] - q[0]);
      // While a hand is off the rope reaching forward, the rope runs through the other one only.
      const free = i % 2 > 0.6 && i % 2 < 1.4;
      const on = free ? [[b.armR.c, b.armL.c].sort((p, q) => p[1] - q[1])[0]] : near;
      const back = on[0];
      return [
        ...sled(112, false),
        wire([[106, 8, 0], ...[...on].reverse()], 1.5),
        wire([back, [back[0] - 7, 60, back[2] * 0.8], [back[0] - 5, 20, 8], [-2, 2, 4], [14, 2, -10], [26, 2, 2], [12, 2, 10], [2, 2, 0]], 1.5, -6),
      ];
    },
    loop: 'round', arrows: ['hands'],
    cue: 'Pull with your back and your body weight, not just your arms. Sit back into every pull.',
    tips: [
      'Back stays flat and chest up, never bent over the rope',
      'Long reaches, pulling right back to your hip',
      'Keep the loose rope clear of your feet',
    ],
    breathe: 'Breathe out with each pull and take a quick breath in as you reach.',
  },
};

// ─── Carries ────────────────────────────────────────────────────────────────

/** Short, quick steps: how far a foot lands ahead of the hips. */
const PACE = 19;
/** One leg at the four moments of a step: landing in front, under the hips, leaving behind, swinging through. */
const paces = (out: number): Limb[] => [
  { to: [PACE, 8.6, out], toes: [97, 4], bend: [1, 0.4, 0.1] },
  { to: foot(0, out), toes: [90, 4], bend: [1, 0.4, 0.1] },
  { ...heelUp(-PACE, out, 32), bend: [1, 0.4, 0.1] },
  { to: [-6, 19, out], toes: [66, 4], bend: [1, 0.4, 0.1] },
];

interface Load {
  /** How the arms hold it, for a body in a given position. */
  arms: (p: Trunk) => Pair;
  /** Getting hold of it, before standing up. */
  pick: Step[];
  /** On the way up from the first of those. */
  rising?: Step;
  /** What to say for each of the first, then standing up, setting off, and stopping. */
  words: string[];
  out?: number;
  /** Hips this much lower than walking free. */
  low?: number;
  body?: Partial<Trunk>;
}
/** Picked up once, then walking on the spot under the load, body tall and level. */
function carry({ arms, pick, rising, words, out = 9, low = 0, body = {} }: Load): Pick<Move, 'steps' | 'loop' | 'rep' | 'arrows'> {
  const leg = paces(out);
  const still: Trunk = { hips: [0, 92 - low], lean: 1, curl: -5, ...body, legs: { to: foot(0, out + 2), bend: [1, 0.5, 0.2] } };
  const [up, go, stop] = words.slice(pick.length);
  return {
    steps: [
      ...pick.flatMap((p, k) => [say(words[k], p), ...(k === 0 && rising ? [rising] : [])]),
      say(up, { ...still, arms: arms(still) }),
      ...leg.map((_, k): Step => {
        const p: Trunk = {
          hips: [0, (k % 2 ? 91.8 : 89.8) - low], lean: 1, curl: -5, ...body,
          legs: { r: leg[k], l: leg[(k + 2) % 4] },
        };
        return { ...(k === 0 ? { say: go } : k === 2 ? { say: stop } : {}), ...p, arms: arms(p) };
      }),
    ],
    loop: 'round', rep: pick.length + (rising ? 2 : 1), arrows: [],
  };
}
/** Arms long at the sides. */
const long = (out: number) => (): Pair => ({ upper: [2, out], lower: [3, out] });
/** Bent down with a flat back, hands `y` off the floor and `out` to the sides. */
const down = (x: number, y: number, out: number, p: Partial<Trunk> = {}): Step => swung(hangAt({ ...DB_LOW, ...p }, x, y, out));

/** The yoke's bar, across the top of the back. */
const yokeAt = (b: Body): V3 => at(b.neck, [b.top[1], -10.5], [b.top[0], -4]);
const YOKE_POST = 128;
/** Where the hugged bag's middle is, and which way it stands. */
const hugged = (b: Body): [V3, V3] => [at(b.neck, [b.top[0], -32], [b.top[1], 23.5]), b.top[0]];

const CARRY: Record<string, Move> = {
  'farmers-walk': {
    view: 34,
    ...carry({
      arms: long(10), pick: [down(4, 9, 28)], rising: swung(beside(RISING, 4)),
      words: [
        'Put a heavy dumbbell on the floor beside each foot. Bend your knees, push your hips back and grip them, back flat, chest up.',
        'Push through your legs to stand up tall, arms long, a weight on each side. Never pick them up with a bent back.',
        'Set off with short, quick steps in a straight line, chest up, looking ahead of you.',
        'Keep going for 20 to 40 steps with the weights still by your sides. To stop, bend your knees and put them down.',
      ],
    }),
    kit: b => [b.armR, b.armL].flatMap(a => dumbbell(a.c, ALONG, 8.5)),
    cue: 'Stand as tall as you can the whole way. When your shoulders start to roll forward, put the weights down.',
    tips: [
      'Shoulders back and down, not up by your ears',
      'Squeeze the handles hard and do not let the weights swing',
      'Feel it in your grip and across the tops of your shoulders',
    ],
    breathe: 'Short, steady breaths all the way. Do not hold your breath as you walk.',
  },
  'kb-farmers-carry': {
    view: 50,
    ...carry({
      arms: long(12), pick: [down(3, 23, 29, { hips: [-30, 52], lean: 52 })], rising: swung(beside(RISING, 3, 29)),
      words: [
        'Stand between two kettlebells, one outside each foot. Push your hips back, back flat, and grip the middle of each handle.',
        'Stand up tall by pushing the floor away, and let the bells hang still for a second.',
        'Walk with short, even steps, the bells hanging just outside your thighs.',
        'Go 20 to 40 steps, chest up. To finish, stop first, then push your hips back and lower the bells with a flat back.',
      ],
    }),
    kit: b => [b.armR, b.armL].flatMap(a => kettlebell(a.c, [0, -1, 0], 9, ALONG)),
    cue: 'The bells hang lower than dumbbells and like to swing. Hold them just clear of your legs and keep your steps small.',
    tips: [
      'Eyes on a point straight ahead',
      'Arms long and loose, hands squeezing tight',
      'Your body should not rock from side to side',
    ],
    breathe: 'Breathe every few steps, in through your nose and out through your mouth.',
  },
  'trap-bar-carry': {
    view: [38, 12],
    ...carry({
      arms: p => {
        const a = shoulderOf(p).armR.a;
        return { to: [a[0] + 1, a[1] - Math.sqrt(REACH * REACH - 14.5 ** 2), 32], bend: [-0.5, 0, 1] };
      },
      pick: [down(2, 18.5, 32, { hips: [-30, 47], lean: 50 })], rising: swung(beside(RISING, 2, 32)),
      words: [
        'Stand in the middle of the frame, feet under your hips. Bend your knees and hips and grip the side handles, back flat.',
        'Push the floor away and stand up tall with your arms straight.',
        'Walk with short steps inside the frame, holding it level front to back.',
        'Go 20 to 40 steps. To stop, stand still, then bend your knees and set the frame down flat.',
      ],
    }),
    kit: b => trapBar(b.grip, 18),
    cue: 'Keep the frame level. If the front dips, put it down and grip nearer the middle of the handles.',
    tips: [
      'Short steps, so your shins do not hit the frame',
      'Shoulders back, chest up, arms straight',
      'Feel it in your grip, thighs and the tops of your shoulders',
    ],
    breathe: 'Take a big breath to pick it up, then small, steady breaths while you walk.',
  },
  'suitcase-carry': {
    view: 46,
    ...carry({
      arms: () => only({ upper: [2, 10], lower: [3, 10] }, { upper: [0, 20], lower: [6, 16] }),
      pick: [oneDown(down(4, 9, 28))], rising: oneDown(swung(beside(RISING, 4))),
      words: [
        'Put one heavy dumbbell on the floor beside one foot. Bend your knees, hips back, back flat, and grip it as you would a suitcase.',
        'Stand up straight, with your other hand empty. Bring your shoulders level before you move.',
        'Walk slowly in a straight line, not leaning towards the weight or away from it.',
        'After 20 to 40 steps, bend your knees and put it down. Change hands and walk back.',
      ],
    }),
    kit: b => dumbbell(b.armR.c, ALONG, 9),
    cue: 'Someone watching from the front should not be able to tell which hand is holding the weight.',
    tips: [
      'Feel it in your waist, on the side with the empty hand',
      'Both shoulders level, ribs over your hips',
      'Do not let the weight rest against your leg',
    ],
    breathe: 'Breathe steadily and keep your stomach firm, as if about to be prodded.',
  },
  'overhead-carry': {
    view: 40,
    ...carry({
      arms: p => overhead(p, -1, 20).arms!,
      body: { shrug: 3 },
      pick: [dbRacked({ ...STAND, legs: narrow })],
      words: [
        'Lift a light dumbbell up to each shoulder, palms facing in, and stand tall with your stomach tight.',
        'Press both straight up until your arms lock, upper arms by your ears, weights over the back of your head.',
        'Walk slowly with small steps, pushing up on the weights the whole way.',
        'Go 10 to 20 steps. To finish, stop, lower the weights to your shoulders, then to your sides.',
      ],
    }),
    kit: b => [b.armR, b.armL].flatMap(a => dumbbell(a.c, ALONG, 7)),
    cue: 'Ribs down and backside squeezed. If your lower back arches, the weight is too heavy.',
    tips: [
      'Elbows stay locked straight',
      'Feel it in your shoulders and all round your middle',
      'Losing it? Stop and drop the weights in front, not behind you',
    ],
    breathe: 'Small, regular breaths, keeping your ribs down each time you breathe in.',
  },
  'front-rack-carry': {
    view: 58,
    ...carry({
      arms: p => {
        const a = shoulderOf(p).armR.a;
        return { to: [a[0] + 12.5, a[1] + 4.5, 12.5], bend: [0.1, -1, -0.1] };
      },
      out: 11,
      pick: [swung({
        hips: [-27, 80], lean: 64, curl: -6, nod: -24, legs: { ...WIDE, to: foot(0, 24) },
        arms: { to: [-13, 59, 9.5], bend: [0.2, 0, 1] },
      })],
      rising: swung({ ...UP, legs: { ...WIDE, to: foot(0, 24) }, arms: { to: [22, 110, 14], bend: [-1, -0.4, 0.3] } }),
      words: [
        'Stand behind two light kettlebells, feet wide. Hips back, back flat, take one in each hand and swing them between your legs.',
        'Snap up tall and guide them to your shoulders. Fists under your chin, elbows by your ribs, bells resting on your forearms.',
        'Walk tall with small steps, keeping the bells still.',
        'Go 20 to 40 steps. To finish, stop, let the bells drop back between your legs, then set them down with a flat back.',
      ],
    }),
    kit: (b, i) => {
      const how: Sits[] = ['fling', 'fling', ...Array<Sits>(6).fill('rack')];
      return [...bell(b.armR, how, i), ...bell(b.armL, how, i, -1)];
    },
    cue: 'The weight wants to pull you forward. Stay upright and do not lean back to hold it up.',
    tips: [
      'Forearms upright, wrists straight',
      'Elbows down, not flared out to the sides',
      'Feel it in your stomach and upper back, not your lower back',
    ],
    breathe: 'Short breaths into your stomach. The bells press on your chest, so do not hold it.',
  },
  'yoke-walk': {
    view: [36, 10],
    ...carry({
      arms: p => {
        const n = shoulderOf(p).neck;
        return { to: [n[0] - 7, n[1] - 24, 58], bend: [-0.6, -1, 0.6] };
      },
      low: 3, body: { lean: 6, curl: -6, nod: -4 },
      pick: [underYoke()],
      words: [
        'Set the bar a little below shoulder height. Duck under it, bar across your upper back, hands on the side posts, feet under your hips.',
        'Take a big breath and push up with your legs until the whole frame is off the floor. Let it stop swinging.',
        'Take short, quick steps with your feet barely leaving the floor.',
        'Go 10 to 20 steps. To stop, stand still, then bend your knees until the frame lands.',
      ],
    }),
    kit: (b, i) => {
      const [x, y] = yokeAt(b);
      const foot0 = i < 1 ? Math.max(y - YOKE_POST, 2.9) : y - YOKE_POST;
      return [1, -1].flatMap(k => [
        post([x, foot0, 58 * k], [x, y + 26, 58 * k], 2.8),
        post([x - 34, foot0, 58 * k], [x + 34, foot0, 58 * k], 2.8, k * 2),
        disc([x - 25, foot0 + 14, 62 * k], ACROSS, 11, 5, k * 3), disc([x + 25, foot0 + 14, 62 * k], ACROSS, 11, 5, k * 3),
      ]).concat([rod([x, y, -58], [x, y, 0], 2.4), rod([x, y, 0], [x, y, 58], 2.4)]);
    },
    cue: 'Small, fast steps. Long strides set the frame swinging, and then it steers you.',
    tips: [
      'Pull down on the posts to pin the bar to your back',
      'Eyes ahead, not on your feet',
      'Too much? Bend your knees and the frame stands up by itself',
    ],
    breathe: 'Big breath before you lift, then quick, shallow breaths with your stomach tight.',
  },
  'sandbag-carry': {
    view: [32, 10],
    ...carry({
      arms: p => {
        const n = shoulderOf(p).neck;
        return { to: [n[0] + 38, n[1] - 34, 4], bend: [0.1, -0.3, 1] };
      },
      body: { lean: -5 },
      pick: [
        {
          hips: [-29, 45], lean: 72, curl: -5, nod: -26, legs: { ...ASTRIDE, to: foot(0, 20) },
          arms: { to: [21, 4.5, 15], bend: [-0.2, 0.1, 1] },
        },
        {
          hips: [-25, 41], lean: 26, curl: -4, nod: -4, legs: { ...ASTRIDE, to: foot(0, 20) },
          arms: { to: [23, 57, 13], bend: [0, -0.4, 1] },
        },
      ],
      rising: SACK_UP,
      words: [
        'Bag on the floor against your shins, feet wide. Push your hips back, back flat, and get your hands right underneath it.',
        'Pull it up close and sit back so it rests on your thighs. Get both arms right round it.',
        'Hug it to your chest, hands clasped at the front, and drive up with your legs until you are standing tall.',
        'Walk with short steps, squeezing the bag tight so it cannot slip.',
        'Go 20 to 40 steps. Then sit back, lower the bag to your thighs, and to the floor.',
      ],
    }),
    kit: (b, i) => {
      const j = Math.min(Math.floor(i + 1e-6), 3);
      const spot = (k: number) => (k < 3 ? SACK[k] : hugged(b));
      const [p, q] = [spot(j), spot(Math.min(j + 1, 3))];
      const t = j < 3 ? i - j : 0;
      const c = mix3(p[0], q[0], t);
      const d = arc(p[1], q[1], t);
      return sack(at(c, [d, -18]), at(c, [d, 18]), 12.3, [32, 10], j < 2 ? -3 : -6);
    },
    cue: 'Hold it high on your chest. The lower it slides, the more your back has to do.',
    tips: [
      'Stand tall behind the bag, do not curl over it',
      'Keep squeezing, as if to push the air out of it',
      'Feel it in your arms, upper back and legs',
    ],
    breathe: 'Short breaths into your stomach, as the bag stops your chest filling fully.',
  },
};

/** Knees bent under the yoke while it still stands on the floor. */
function underYoke(): Step {
  const p = (y: number): Trunk => ({ hips: [-5, y], lean: 9, curl: -6, nod: -5, legs: { to: foot(0, 11), bend: KNEES } });
  const high = yokeAt(shoulderOf(p(80)))[1];
  const q = p(80 + YOKE_POST + 2.9 - high);
  const n = shoulderOf(q).neck;
  return { ...q, arms: { to: [n[0] - 7, n[1] - 24, 58], bend: [-0.6, -1, 0.6] } };
}

// ─── Turkish get-up ─────────────────────────────────────────────────────────

/** The bell arm, on the far side: straight up from its shoulder whatever the body does. */
function aloft(p: Trunk, near: Limb): Step {
  return { ...p, arms: { r: near, l: { upper: [180, 0], lower: [180, 0] } } };
}
/** The hand that props you up, and the foot and heel that stay where they are for the first half. */
const PROP: Limb = { to: [-51, 4, 54], bend: [-0.6, 0.2, 1], open: true, fingers: [-90, 50] };
const PLANTED: Limb = { to: foot(38, 14), toes: [90, 4], bend: [0.3, 1, 0.1] };
const HEEL: Limb = { to: [76, 6.5, 38], toes: [165, 14], bend: [0, 1, 0] };

/** On the back with the bell at the far shoulder, both hands on it. */
function lyingWithBell(): Step {
  const p: Trunk = { hips: [0, 10.5, 0], lean: -90, legs: { r: HEEL, l: PLANTED } };
  const a = shoulderOf(p).armL.a;
  const fist: V3 = [a[0] + 14, a[1] + 26, a[2] + 2];
  return { ...p, arms: { l: { to: [fist[0], fist[1], -fist[2]], bend: [1, -0.6, 0.4] }, r: { to: [fist[0] + 3, fist[1] + 1, fist[2] + 6], bend: [0.6, 0, 1] } } };
}

const GET_UP: Move = {
  view: [28, 15], rep: 1,
  steps: [
    say('Lie on your side facing the bell and take the handle in both hands. Roll onto your back with it, so it rests on your forearm at your shoulder.', lyingWithBell()),
    say('Press the bell straight up with one arm. Knee on that side bent, foot flat. Other arm and leg flat on the floor, out at an angle.', aloft({
      hips: [0, 10.5, 0], lean: -90, legs: { r: HEEL, l: PLANTED },
    }, { upper: [84, 56], lower: [87, 58], open: true })),
    aloft({
      hips: [0, 11, 1], spine: [-0.85, 0.5, 0.16], front: [0.35, 0.85, 0.3], twist: -24, shrug: 1, nod: -8, look: 25, legs: { r: HEEL, l: PLANTED },
    }, { to: [-34, 4.5, 66], bend: [0.5, -1, 0.5], open: true }),
    say('Eyes on the bell. Push down through the bent leg and roll up onto your other elbow, keeping the bell over your shoulder.', aloft({
      hips: [0, 11, 2], spine: [-0.69, 0.7, 0.2], front: [0.5, 0.75, 0.4], twist: -28, shrug: 1, nod: -8, look: 30, legs: { r: HEEL, l: PLANTED },
    }, { to: [-50, 4.5, 58], bend: [0.5, -1, -0.5], open: true, fingers: [-90, 60] })),
    say('Push from that elbow up onto your hand until the arm is straight and you are sitting up with a long back.', aloft({
      hips: [0, 11, 2], spine: [-0.43, 0.88, 0.2], front: [0.85, 0.4, 0.25], twist: -15, shrug: 1, nod: -24, look: 20, legs: { r: HEEL, l: PLANTED },
    }, PROP)),
    say('Push your hips up off the floor until your weight is on one hand and the planted foot.', aloft({
      hips: [3, 40.5, 5], spine: [-0.69, 0.585, 0.425], front: [0.55, 0.35, 0.6], twist: -5, shrug: 1, nod: -20, look: 30, legs: { r: HEEL, l: PLANTED },
    }, PROP)),
    say('Sweep the straight leg back underneath you and put that knee on the floor below your hips, near your hand.', aloft({
      hips: [-6, 54, 9], spine: [-0.8, 0.4, 0.45], front: [0.8, 0.3, 0.55], shrug: 1, nod: -16, look: 30,
      legs: { r: { to: [-55, 9, 6], toes: [-80, 0], bend: [0.5, -0.8, 0.5] }, l: PLANTED },
    }, PROP)),
    say('Take your hand off the floor and lift your body upright, so you are kneeling on one knee with the bell overhead.', aloft({
      hips: [-9, 48.6, 2], lean: 0, curl: -4, shrug: 2, nod: -24,
      legs: { r: { to: [-51, 18, 12], toes: [14, 0], bend: [0.3, -1, 0] }, l: PLANTED },
    }, { upper: [4, 34], lower: [10, 26] })),
    aloft({
      hips: [16, 72, 1], lean: 12, curl: -5, shrug: 2, nod: -10,
      legs: { r: { to: [-20, 27, 13], toes: [38, 0], bend: [1, -0.1, 0.1] }, l: PLANTED },
    }, { upper: [-4, 28], lower: [16, 22] }),
    say('Look ahead, push through the front foot and stand up, feet together. Then go back down through the same steps, and swap arms.', aloft({
      hips: [37, 92, 0], lean: 1, curl: -4, shrug: 2,
      legs: { r: { to: foot(38, 14), toes: [90, 4], bend: [1, 0.5, 0.2] }, l: PLANTED },
    }, { upper: [2, 24], lower: [8, 18] })),
  ],
  kit: b => bell(b.armL, ['over'], 0, -1),
  arrows: ['hips'],
  cue: 'The arm holding the bell stays straight and points at the ceiling from the first moment to the last.',
  tips: [
    'Learn it with a shoe balanced on your fist before using a bell',
    'If it tips, let it fall away from you and roll the other way',
    'To finish, bell to your chest in both hands, roll onto your side',
  ],
  breathe: 'Breathe out as you move, then take a full breath in at each position before the next.',
};

// ─── Stretches ──────────────────────────────────────────────────────────────

/** A leg given by where its knee and ankle are, for legs folded on the floor. */
function folded(p: Trunk, side: 1 | -1, knee: V3, ankle: V3, toesTo: Angles): Limb {
  const b = shoulderOf(p);
  const hip = (side > 0 ? b.legR : b.legL).a;
  return { upper: angles(hip, knee, side), lower: angles(knee, ankle, side), toes: toesTo };
}
/** Both legs from their knees and ankles. */
function sat(p: Omit<Trunk, 'legs'>, r: [V3, V3, Angles], l: [V3, V3, Angles]): Trunk {
  const q: Trunk = { ...p, legs: {} };
  return { ...p, legs: { r: folded(q, 1, ...r), l: folded(q, -1, ...l) } };
}

/** On hands and knees, hands under the shoulders, knees under the hips. */
const FOURS_LEGS: Limb = { to: [-41, 7, 10], toes: [-84, 0], bend: [0.4, -1, 0] };
const fours = (p: Partial<Trunk>): Step => ({
  hips: [0, 48.6], lean: 77, curl: -4, nod: -6, legs: FOURS_LEGS, ...p,
  arms: { to: [44, 4, 18], bend: [-1, 0, 0.5], open: true, fingers: [90] },
});
/** The near hand behind the head, elbow out. */
function behindHead(p: Trunk): Limb {
  const b = shoulderOf(p);
  return { to: at(b.head, [b.crown[1], -10], [b.crown[2], 5], [b.crown[0], -2]), bend: at([0, 0, 0], [b.top[2], 1], [b.top[1], 0.35]) };
}

const LUNGE_BACK: Limb = { ...heelUp(-83, 10, 52), bend: [0.4, -0.3, 0.1] };
const LUNGE_FRONT: Limb = { to: foot(40, 13), toes: [90, 4], bend: [0.6, 1, 0.3] };

/** Sitting with the far leg folded in front and the near leg folded out to the side, body tipped forward by `lean`. */
function ninety(lean: number): Trunk {
  return sat({ hips: [0, 12, 0], lean, curl: -5, nod: -lean / 4 },
    [[-4, 6, 51], [-45, 6, 45], [-84, 0]], [[39, 6, -27], [48, 6, 14], [70, -50]]);
}
/** Far shin folded in front of the body, near leg straight out behind. */
function pigeon(lean: number, y: number): Trunk {
  return sat({ hips: [0, 15 + y / 4, 0], lean, curl: -5, nod: lean > 50 ? 8 : -4 },
    [[-42, 7, 10], [-84, 6, 10], [-86, 0]], [[36, 6, -28], [30, 5.5, 13], [60, -60]]);
}
/** Near knee down in front of the couch with the shin up against it, far foot flat ahead. */
const COUCH: { r: Limb; l: Limb } = {
  r: { to: [-29, 46.5, 10], toes: [-90, 0], bend: [0.6, -1, 0] },
  l: { to: foot(32, 12), toes: [90, 2], bend: [1, 0.6, 0.1] },
};
/** Near knee down with the shin along the floor, far foot flat ahead. */
const HALF_KNEEL: { r: Limb; l: Limb } = {
  r: { to: [-46, 7, 10], toes: [-84, 0], bend: [0.3, -1, 0] },
  l: { to: foot(38, 12), toes: [90, 2], bend: [1, 0.6, 0.1] },
};
/** Near foot a long way back, far foot under the chest, both flat and straight ahead. */
const CALF: { r: Limb; l: Limb } = {
  r: { to: foot(-41, 10), toes: [90, 0], bend: [1, 0.3, 0] },
  l: { to: foot(20, 10), toes: [90, 0], bend: [1, 0.3, 0.1] },
};
/** On hands and knees with the near hand behind the head, chest turned: + towards the floor, - open to the near side. */
function turning(twist: number): Step {
  const p: Trunk = { hips: [0, 48.6], lean: twist > 0 ? 84 : 65.5, curl: twist > 0 ? -4 : -10, nod: -4, twist, legs: FOURS_LEGS };
  return { ...p, arms: { r: behindHead(p), l: { to: [48, 4, 12], bend: [-1, 0, 0.5], open: true, fingers: [90] } } };
}

/** Both arms up, the far hand held at the wrist by the near one, and the whole body bent over to the near side. */
function sideways(k: number): Step {
  const p: Trunk = { hips: [0, 92 - k * 0.5, -7 * k], tip: -5 * k, side: -26 * k, curl: -4, shrug: 3, legs: { to: foot(0, 13) } };
  const b = shoulderOf(p);
  const hold = (up: number): V3 => at(b.neck, [b.top[0], up]);
  const [r, l] = [hold(49), hold(56)];
  return { ...p, arms: { r: { to: r, bend: [0.1, 0, 1] }, l: { to: [l[0], l[1], -l[2]], bend: [0.1, 0, 1] } } };
}
const FLAT_LEG: Limb = { to: [84, 7, 10], toes: [168, 6], bend: [0, 1, 0] };

const STRETCH: Record<string, Move> = {
  stretching: {
    view: [76, 8], rep: 1,
    steps: [
      say('One example of many, a standing side stretch. Feet hip-width apart, both arms straight up, your right hand holding your left wrist.', sideways(0)),
      say('Reach up long, then bend straight to the right until you feel a gentle pull from left hip to armpit. Hold 20 to 30 seconds, then swap hands and sides.', sideways(1)),
    ],
    cue: 'Ease in until you feel a mild pull, then stay there. No bouncing, and it should never hurt.',
    tips: [
      'Feel it down the side you are leaning away from',
      'Stretch when you are warm, best at the end of training',
      'Do not tip forward or back, as if standing between two walls',
    ],
    breathe: 'Breathe slowly the whole time, and lean a touch further each time you breathe out.',
  },
  'foam-rolling': {
    view: [24, 12],
    steps: [
      say('One example, your upper back. Lie with the roller across the middle of your back, hands behind your head, feet flat, hips up.', {
        hips: [-12, 25], lean: -88, curl: -2, nod: 16, legs: { to: foot(38, 13), bend: [0.4, 1, 0.2] },
        arms: { to: [-84, 32, 6], bend: [0.6, 0.8, 1] },
      }),
      say('Bend your knees to pull yourself towards your feet, so the roller travels up to the tops of your shoulders. Push with your feet to roll back. Keep going for a minute.', {
        hips: [10, 24], lean: -86, curl: -2, nod: 16, legs: { to: foot(38, 13), bend: [0.4, 1, 0.2] },
        arms: { to: [-62, 32.5, 6], bend: [0.6, 0.8, 1] },
      }),
    ],
    kit: (_, i) => [disc([-40 + 11 * Math.min(1, i > 1 ? 2 - i : i), 7.6, 0], ACROSS, 7.4, 64, -2)],
    arrows: ['hips'],
    cue: 'Go slowly. When you find a sore spot, stop on it for a few breaths until it eases.',
    tips: [
      'Stay between mid-back and shoulders, never on your lower back',
      'Lower your hips if it presses too hard',
      'For legs, roll the soft part of the muscle, never over a joint',
    ],
    breathe: 'Keep breathing slowly. Holding your breath makes the muscle tighten up.',
  },
  yoga: {
    view: [12, 9], rep: 1,
    steps: [
      say('One pose as an example, downward dog. Start on your hands and knees, hands a little ahead of your shoulders, toes tucked under.', {
        hips: [5, 48.4], lean: 81, curl: -4, nod: -6, legs: { to: [-37, 19, 10], toes: [14, 0], bend: [0.4, -1, 0] },
        arms: { to: [68, 4, 19], bend: [-1, 0, 0.5], open: true, fingers: [90] },
      }),
      say('Push the floor away and lift your hips up and back into an upside-down V. Hold for five slow breaths, then lower your knees.', {
        hips: [-3.6, 82.3], lean: 136, curl: -5, nod: -4, legs: { ...heelUp(-48, 10, 24), bend: [1, 0.2, 0] },
        arms: { to: [68, 4, 19], bend: [-0.4, 0.6, 1], open: true, fingers: [90] },
      }),
    ],
    arrows: ['hips'],
    cue: 'A long, straight back matters more than straight legs. Bend your knees if your back starts to round.',
    tips: [
      'Spread your fingers and press the whole hand down',
      'Let your head hang between your arms',
      'Feel it down the backs of your legs and in your shoulders',
    ],
    breathe: 'Breathe out as your hips go up, then slow, even breaths through your nose.',
  },
  pilates: {
    view: [18, 12], rep: 1,
    steps: [
      say('One example, the Hundred. Lie on your back, knees bent above your hips, shins level with the floor, arms long by your sides.', {
        hips: [0, 10.5], lean: -90, legs: { upper: [178, -4], lower: [92, -4], toes: [100, 0] },
        arms: { to: [6, 7, 24], bend: [-0.4, 0, 1], open: true, fingers: [90] },
      }),
      say('Breathe out, curl your head and shoulders off the floor and stretch your legs out long. Reach your hands past your hips.', {
        hips: [0, 10.5], lean: -84, curl: 34, nod: 20, legs: { upper: [128, -6], lower: [126, -5], toes: [112, 0] },
        arms: { to: [12, 17, 24], bend: [-0.4, -0.2, 1], open: true, fingers: [90] },
      }),
      say('Beat your arms up and down in small, quick pumps, a hundred in all. Then bend your knees and lower your head.', {
        hips: [0, 10.5], lean: -84, curl: 34, nod: 20, legs: { upper: [128, -6], lower: [126, -5], toes: [112, 0] },
        arms: { to: [10, 32, 24], bend: [-0.4, -0.2, 1], open: true, fingers: [98] },
      }),
    ],
    arrows: ['hands'],
    cue: 'Your lower back stays pressed to the floor. If it lifts, raise your legs higher or bend your knees.',
    tips: [
      'Only your arms move once you are up',
      'Look at your knees and keep your chin off your chest',
      'Feel it in your stomach. If your neck aches, rest your head down',
    ],
    breathe: 'Breathe in for five arm beats, out for five. Ten rounds of that makes the hundred.',
  },
  'hip-90-90': {
    view: [50, 24], rep: 1,
    steps: [
      say('Sit with one leg bent in front, shin across you, and the other bent out to the side. Both knees make a square corner.', {
        ...ninety(8), arms: { r: { to: [36, 12, 17], bend: [-0.6, 0, 1], open: true, fingers: [80, 0] }, l: { to: [12, 5, 34], bend: [-0.6, 0, 1], open: true, fingers: [80, 20] } },
      }),
      say('Keep your back long and lean your chest over the front shin until that hip pulls. Hold 30 to 60 seconds, then swap legs.', {
        ...ninety(46), arms: { r: { to: [66, 5, 16], bend: [-0.6, 0, 1], open: true, fingers: [90] }, l: { to: [64, 5, 36], bend: [-0.6, 0, 1], open: true, fingers: [90] } },
      }),
    ],
    arrows: ['chest'],
    cue: 'Tip forward from your hips with a long back. Rounding over takes the stretch away.',
    tips: [
      'You should feel it deep in the backside of the front leg',
      'Sit on a cushion if you cannot get both knees down',
      'Ease off if you feel it in your knee',
    ],
    breathe: 'Breathe slowly, and sink a little lower each time you breathe out.',
  },
  'couch-stretch': {
    view: [16, 9], rep: 1,
    steps: [
      say('Kneel with your back to a couch or bench, one knee at its foot and that shin up its front. Other foot flat ahead, hands on the floor.', {
        hips: [2, 41.5], lean: 70, curl: -5, nod: -20, legs: COUCH,
        arms: { to: [43, 4, 21], bend: [-0.6, 0, 1], open: true, fingers: [90] },
      }),
      say('Squeeze your backside and bring your chest up tall, hands on your front knee. Hold 30 to 60 seconds, then swap legs.', {
        hips: [-9, 48], lean: 2, curl: -3, legs: COUCH,
        arms: { to: [30, 60, 12], bend: [-0.8, -0.6, 0.6], open: true, fingers: [80] },
      }),
    ],
    kit: () => [block([-59, 21, 0], [42, 50, 74], 0, -40)],
    arrows: ['chest'],
    cue: 'Keep squeezing the backside of the kneeling leg. Without that, your lower back arches instead.',
    tips: [
      'Feel it down the front of the kneeling thigh and hip',
      'Too strong? Move the knee a little away from the couch',
      'Put a folded towel under your knee',
    ],
    breathe: 'Breathe out as you come up tall, then keep taking slow breaths into your stomach.',
  },
  'pigeon-pose': {
    view: [38, 18], rep: 1,
    steps: [
      say('From hands and knees, bring one knee forward and lay that shin across in front of you. Slide the other leg straight back.', {
        ...pigeon(24, 1), arms: { to: [28, 4, 23], bend: [-0.8, 0, 0.6], open: true, fingers: [90, 6] },
      }),
      say('Walk your hands forward and lower your chest over the shin until that hip pulls. Hold 30 to 60 seconds, then swap legs.', {
        ...pigeon(76, -2), arms: { to: [82, 4, 16], bend: [-0.4, -0.6, 1], open: true, fingers: [90] },
      }),
    ],
    arrows: ['chest'],
    cue: 'Keep your hips level, both facing the floor. If one side drops, put a cushion under the front hip.',
    tips: [
      'Feel it in the backside of the front leg, never in the knee',
      'Bring your front heel closer to you to make it easier',
      'To get out, push up with your hands and slide the leg back',
    ],
    breathe: 'Long, slow breaths. Let your chest sink a little on each breath out.',
  },
  'worlds-greatest-stretch': {
    view: [32, 12],
    steps: [
      say('Take a long step into a deep lunge, back leg straight. Put both hands on the floor on the inside of your front foot.', {
        hips: [8, 37], lean: 70, curl: -5, nod: -18, legs: { r: LUNGE_FRONT, l: LUNGE_BACK },
        arms: { r: { to: [54, 4, -2], bend: [-1, 0, 0.6], open: true, fingers: [90] }, l: { to: [54, 4, 20], bend: [-1, 0, 0.6], open: true, fingers: [90] } },
      }),
      say('Drop the elbow next to your front foot down towards the floor as far as it goes, and let your hips sink.', {
        hips: [8, 31], lean: 88, curl: -2, nod: -10, tip: -5, legs: { r: LUNGE_FRONT, l: LUNGE_BACK },
        arms: { r: { to: [76, 4, -4], bend: [-0.7, -1, -0.9], open: true, fingers: [90] }, l: { to: [54, 4, 20], bend: [-0.8, 0.4, 0.8], open: true, fingers: [90] } },
      }),
      say('Turn your chest towards your front leg and reach that same arm up to the ceiling. Follow your hand with your eyes.', {
        hips: [8, 38], lean: 68, curl: -5, twist: -72, nod: -6, legs: { r: LUNGE_FRONT, l: LUNGE_BACK },
        arms: { r: { upper: [172, 12], lower: [176, 8], open: true }, l: { to: [54, 4, 20], bend: [-0.8, 0.2, 0.8], open: true, fingers: [90] } },
      }),
      {
        hips: [2, 48], lean: 82, curl: -5, twist: -30, nod: -6, legs: { r: LUNGE_FRONT, l: LUNGE_BACK },
        arms: { r: { upper: [80, 62], lower: [70, 40], open: true }, l: { to: [52, 4, 19], bend: [-0.8, 0.2, 0.8], open: true, fingers: [90] } },
      },
      say('Hands down either side of the foot. Shift your hips back until the front leg is nearly straight. Then go again, and swap legs.', {
        hips: [-15, 69], lean: 106, curl: -4, nod: -4,
        legs: { r: { ...LUNGE_FRONT, bend: [1, 0.6, 0.2] }, l: LUNGE_BACK },
        arms: { r: { to: [44, 5, 26], bend: [-0.6, 0.4, 1], open: true, fingers: [90] }, l: { to: [44, 5, 16], bend: [-0.6, 0.4, 1], open: true, fingers: [90] } },
      }),
    ],
    loop: 'round', arrows: ['hands'],
    cue: 'The turn comes from your upper back. Your hips keep facing forward and your back leg stays long.',
    tips: [
      'Stay two or three breaths in each position, five rounds a side',
      'Keep your front heel on the floor in the lunge',
      'Feel it in your hips, then your upper back, then your thigh',
    ],
    breathe: 'Breathe in as you get into each position, out as you settle deeper into it.',
  },
  'cat-cow': {
    view: [10, 8],
    steps: [
      say('Kneel on your hands and knees, hands under your shoulders, knees under your hips, back flat.', fours({})),
      say('Cat: push your back up to the ceiling, tuck your tailbone under and let your head hang.', fours({ lean: 24, curl: 84, nod: 34 })),
      fours({}),
      say('Cow: let your belly sink, lift your chest and tailbone and look ahead. Flow back into the cat, eight to ten times.', fours({ lean: 113, curl: -66, nod: -22 })),
    ],
    loop: 'round', arrows: [],
    cue: 'Move your whole back, one bone at a time, from your tailbone up to your neck.',
    tips: [
      'Arms stay straight and hips stay over your knees',
      'Go slowly, taking one full breath for each half',
      'Feel it all along your back, with no pinching',
    ],
    breathe: 'Breathe out as your back rounds up, in as your belly sinks.',
  },
  'thoracic-rotation': {
    view: [38, 14],
    steps: [
      say('On your hands and knees, put one hand behind your head. Turn that elbow down towards the opposite arm.', turning(22)),
      say('Turn your chest open until the elbow points at the ceiling, or as far as it goes. Pause, turn back, eight times, then swap.', turning(-52)),
    ],
    arrows: ['chest'],
    cue: 'Only your upper back turns. Your hips stay still and level, as if a cup of tea were balanced on them.',
    tips: [
      'Push the floor away with the arm you are leaning on',
      'Follow the elbow with your eyes and turn your ribs with it',
      'Feel it between your shoulder blades, not in your lower back',
    ],
    breathe: 'Breathe in with the elbow down, out as you turn it up to the ceiling.',
  },
  'hip-flexor-stretch': {
    view: [18, 9], rep: 1,
    steps: [
      say('Kneel on one knee with the other foot flat in front, both knees at right angles. Body upright, hands on your front knee.', {
        hips: [-4, 48.4], lean: 0, curl: -4, legs: HALF_KNEEL,
        arms: { to: [32, 62, 12], bend: [-0.8, -0.6, 0.6], open: true, fingers: [80] },
      }),
      say('Tuck your tailbone under and slide your hips forward, staying tall, until the back hip pulls. Hold 30 seconds, then swap legs.', {
        hips: [12, 45.6], lean: -5, curl: -2, legs: HALF_KNEEL,
        arms: { to: [42, 60, 12], bend: [-0.8, -0.6, 0.6], open: true, fingers: [80] },
      }),
    ],
    arrows: ['hips'],
    cue: 'Tuck and squeeze first, then move. If you just lean forward, your lower back does the bending instead.',
    tips: [
      'Feel it at the front of the hip of the kneeling leg',
      'Keep your chest over your hips, not over your front knee',
      'Kneel on a folded towel if the floor is hard',
    ],
    breathe: 'Breathe out as you slide forward, then slow breaths while you hold.',
  },
  'hamstring-stretch': {
    view: [14, 10], rep: 1,
    steps: [
      say('Lie on your back with a towel or strap round one foot, that knee bent above your hip. Keep the other leg flat on the floor.', {
        hips: [0, 10.5], lean: -90, nod: 6, legs: { r: { upper: [172, 2], lower: [92, 2], toes: [182, 0] }, l: FLAT_LEG },
        arms: { to: [-10, 48, 9], bend: [-0.4, -0.8, 1] },
      }),
      say('Straighten the knee, then draw the leg towards you until the back of your thigh pulls. Hold 30 seconds, then swap legs.', {
        hips: [0, 10.5], lean: -90, nod: 6, legs: { r: { upper: [184, 2], lower: [178, 2], toes: [264, 0] }, l: FLAT_LEG },
        arms: { to: [-28, 56, 9], bend: [-0.4, -0.8, 1] },
      }),
    ],
    kit: b => {
      const sole = at(mix3(b.legR.c, b.legR.tip, 0.75), [unit(sub(b.legR.c, b.legR.b)), 4]);
      return [wire([b.armR.c, sole], 1.3, 2), wire([b.armL.c, sole], 1.3, -2)];
    },
    arrows: ['feet'],
    cue: 'Straighten the knee before you pull the leg closer. A bent knee lets the back of your thigh off.',
    tips: [
      'Feel it in the middle of the thigh, not behind the knee',
      'Lower back and other leg stay on the floor',
      'Leg not straight up yet? That is fine, stop where it pulls',
    ],
    breathe: 'Breathe slowly, and let the leg come a little closer on each breath out.',
  },
  'calf-stretch': {
    view: [14, 8], rep: 1,
    steps: [
      say('Face a wall with your hands on it at shoulder height. Take one foot a long step back, toes pointing straight ahead.', {
        hips: [-9, 86], lean: 19, curl: -4, nod: -8, legs: CALF,
        arms: { to: [58, 128, 17], bend: [-0.4, -1, 0.5], open: true, fingers: [172] },
      }),
      say('Back knee straight, back heel pressed down, bend the front knee and lean in until your calf pulls. Hold 30 seconds, then swap.', {
        hips: [6, 78], lean: 28, curl: -4, nod: -12, legs: CALF,
        arms: { to: [58, 128, 17], bend: [-0.4, -1, 0.5], open: true, fingers: [172] },
      }),
    ],
    kit: () => [block([64, 95, 0], [190, 5, 90], 0, -30)],
    arrows: ['hips'],
    cue: 'The back heel must stay down. If it lifts, bring that foot a little closer to the wall.',
    tips: [
      'Feel it high in the calf of the back leg',
      'Make one straight line from your back heel to your head',
      'Bend the back knee a little to feel it lower down',
    ],
    breathe: 'Breathe slowly and evenly, and lean in a touch more as you breathe out.',
  },
};

export const OLYMPIC: Record<string, Move> = {
  ...BARBELL,
  ...KETTLEBELL,
  ...DUMBBELL,
  ...STRONG,
  ...CARRY,
  'turkish-getup': GET_UP,
  ...STRETCH,
};
