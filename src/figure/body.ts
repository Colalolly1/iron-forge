// The figure itself: a pose goes in, the place of every joint comes out.
//
// Feet and hands are either put somewhere (`to`, and the knee or elbow bends to
// suit) or given as angles. Bones never change length, so a pose that can't be
// reached by a real body can't be drawn: `short` says by how much it missed.

import {
  add, arc, at, cross, dot, len, lerp, mix3, mul, rad, spin, square, sub, unit, V3,
} from './vec';

/**
 * A direction as two angles. `raise` turns in the side view: 0 hangs straight
 * down, 90 points forward, 180 straight up, -90 straight back. `out` then takes
 * it away from the middle of the body: 90 is straight out to the side.
 */
export type Angles = [raise: number, out?: number];

export interface Limb {
  /** Where the hand's grip or the ankle goes: [forward, up, out from the middle]. */
  to?: V3;
  /** Which way the elbow or knee points when `to` is used: [forward, up, out]. */
  bend?: V3;
  /** Upper arm or thigh. */
  upper?: Angles;
  /** Forearm or shin. */
  lower?: Angles;
  /** Legs: which way the toes point. [90] is flat and straight ahead; flat, turned out a touch, when `to` is used without it. */
  toes?: Angles;
  /** Arms: an open hand, not a fist. */
  open?: boolean;
  /** Arms: which way an open hand's fingers point. Along the forearm when not given. */
  fingers?: Angles;
}

/** Both sides alike, or each its own: r is the figure's right, the side nearest in a side view. */
export type Pair = Limb | { r: Limb; l: Limb };

export interface Pose {
  /** Middle of the hips: [forward, up] or [forward, up, right]. Standing is [0, 93]. */
  hips: [number, number] | V3;
  /** Body from upright: 90 is face down and level, -90 flat on the back. */
  lean?: number;
  /** Upper back beyond the hips: + rounds forward, - arches. */
  curl?: number;
  /** Whole body tipped to its left. */
  tip?: number;
  /** Upper body bent to its left, from the waist. */
  side?: number;
  /** Shoulders turned to the left of the hips. */
  twist?: number;
  /** Whole body turned to its left, on the spot. */
  turn?: number;
  /** In place of lean, tip and turn, for lying on one side: where the head end and the front point. */
  spine?: V3;
  front?: V3;
  /** Head: + chin to chest, - looking up. */
  nod?: number;
  /** Head turned to its left; minus is right. */
  look?: number;
  /** Shoulders lifted towards the ears, and pushed forward, in cm. */
  shrug?: number;
  reach?: number;
  arms: Pair;
  legs: Pair;
}

export const BONE = {
  upperArm: 28, forearm: 30, thigh: 43, shin: 42, foot: 15, sole: 8,
  shoulder: 17.5, hip: 9.5, spine: 51,
} as const;

export interface Chain {
  /** Shoulder or hip, elbow or knee, wrist grip or ankle. */
  a: V3;
  b: V3;
  c: V3;
  /** The side of the upper bone that is its front: biceps or quad. */
  face: V3;
  /** Legs: the ball of the foot. Arms: the finger tips of an open hand. */
  tip: V3;
  open: boolean;
  /** How far out of reach the target was, in cm. */
  short: number;
  spec: Limb;
  pole: V3;
}

export interface Body {
  hips: V3;
  /** Lower spine, middle and neck base. */
  waist: V3;
  chest: V3;
  neck: V3;
  head: V3;
  /** Pelvis: up, front, right. */
  low: [V3, V3, V3];
  /** Chest: up, front, right. */
  top: [V3, V3, V3];
  /** Head: up, front, right. */
  crown: [V3, V3, V3];
  armR: Chain;
  armL: Chain;
  legR: Chain;
  legL: Chain;
  /** Between the two hands. */
  grip: V3;
}

const sides = (p: Pair): { r: Limb; l: Limb } => ('r' in p ? p : { r: p as Limb, l: p as Limb });

/** An angle pair as a direction, for one side of the body. */
export function towards([raise, out = 0]: Angles, side: 1 | -1, turn = 0): V3 {
  const r = rad(raise);
  const o = rad(out);
  const v: V3 = [Math.sin(r) * Math.cos(o), -Math.cos(r) * Math.cos(o), Math.sin(o) * side];
  return turn ? spin(v, [0, 1, 0], turn) : v;
}

type Frame = [V3, V3, V3];
const turned = (f: Frame, axis: V3, deg: number): Frame => (deg ? [spin(f[0], axis, deg), spin(f[1], axis, deg), spin(f[2], axis, deg)] : f);

/** Two bones to a point, bending the way `pole` says. */
function reachTo(a: V3, target: V3, pole: V3, l1: number, l2: number): { b: V3; c: V3; short: number } {
  const d = sub(target, a);
  const far = len(d);
  const dir = unit(d);
  const most = l1 + l2 - 0.05;
  const least = Math.abs(l1 - l2) + 4;
  const n = Math.min(most, Math.max(least, far));
  const along = (l1 * l1 - l2 * l2 + n * n) / (2 * n);
  const off = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const p = square(pole, dir, [1, 0, 0]);
  return { b: at(a, [dir, along], [p, off]), c: at(a, [dir, n]), short: Math.max(0, far - most, least - far) };
}

/** The front of a bone: the frame's own front, carried round by the bone's swing from hanging down. */
function faceOf(bone: V3, next: V3, frame: Frame, back: boolean): V3 {
  const swing = Math.acos(Math.min(1, Math.max(-1, dot(bone, next))));
  // A bent knee or elbow says which side is which; a straight one takes it from the body.
  if (swing > 0.21) return mul(square(next, bone, frame[1]), back ? -1 : 1);
  const down = mul(frame[0], -1);
  const axis = cross(down, bone);
  const deg = (Math.acos(Math.min(1, Math.max(-1, dot(down, bone)))) * 180) / Math.PI;
  return square(len(axis) < 1e-3 ? frame[1] : spin(frame[1], unit(axis), deg), bone, frame[1]);
}

function limb(kind: 'arm' | 'leg', side: 1 | -1, a: V3, spec: Limb, frame: Frame, turn: number): Chain {
  const [l1, l2] = kind === 'arm' ? [BONE.upperArm, BONE.forearm] : [BONE.thigh, BONE.shin];
  const mirror = (v: V3): V3 => [v[0], v[1], v[2] * side];
  const pole = spec.bend ? unit(mirror(spec.bend))
    // Between the body's front and its head end: forward when standing, and still forward when bent right over.
    : kind === 'leg' ? unit(at([0, 0, 0], [frame[1], 1], [frame[0], 1], [frame[2], 0.12 * side]))
    : unit(at([0, 0, 0], [frame[1], -1], [frame[0], -0.4], [frame[2], 0.35 * side]));
  let b: V3;
  let c: V3;
  let short = 0;
  if (spec.to) {
    ({ b, c, short } = reachTo(a, mirror(spec.to), pole, l1, l2));
  } else {
    const upper = spec.upper ?? [0, 4];
    b = at(a, [towards(upper, side, turn), l1]);
    c = at(b, [towards(spec.lower ?? upper, side, turn), l2]);
  }
  return finish(kind, side, a, b, c, spec, frame, turn, short, pole);
}

function finish(
  kind: 'arm' | 'leg', side: 1 | -1, a: V3, b: V3, c: V3, spec: Limb, frame: Frame, turn: number, short: number, pole: V3,
): Chain {
  const bone = unit(sub(b, a));
  const next = unit(sub(c, b));
  const face = faceOf(bone, next, frame, kind === 'leg');
  let tip: V3;
  if (kind === 'leg') {
    // Toes follow the angle given. Without one, a foot put somewhere is flat on
    // the floor; a leg given by angles keeps its foot square to the shin.
    const shinFront = square(add(face, mul(bone, 0.6)), next, frame[1]);
    const dir = spec.toes ? towards(spec.toes, side, turn)
      : spec.to ? towards([90, 8], side, turn)
      : unit(at([0, 0, 0], [shinFront, 1], [next, 0.2]));
    tip = at(c, [dir, BONE.foot], [square(next, dir, [0, -1, 0]), BONE.sole - 3]);
  } else {
    const dir = spec.fingers ? towards(spec.fingers, side, turn) : next;
    tip = at(c, [dir, 11]);
  }
  return { a, b, c, face, tip, open: !!spec.open, short, spec, pole };
}

/** Everything but the limbs. */
interface Trunk { hips: V3; low: Frame; top: Frame; crown: Frame; shrug: number; reach: number; turn: number }

function trunkOf(p: Pose): Trunk {
  const [x, y, z = 0] = p.hips;
  let low: Frame;
  const turn = p.turn ?? 0;
  if (p.spine) {
    const u = unit(p.spine);
    const f = square(p.front ?? [1, 0, 0], u, [0, 0, 1]);
    low = [u, f, cross(f, u)];
  } else {
    low = [[0, 1, 0], [1, 0, 0], [0, 0, 1]];
    low = turned(low, [0, 0, 1], -(p.lean ?? 0));
    low = turned(low, low[1], -(p.tip ?? 0));
    low = turned(low, [0, 1, 0], turn);
  }
  // low[1] is the front; bending forward turns about the right-hand axis.
  let top = turned(low, low[2], -(p.curl ?? 0));
  top = turned(top, top[1], -(p.side ?? 0));
  top = turned(top, top[0], p.twist ?? 0);
  let crown = turned(top, top[2], -(p.nod ?? 0));
  crown = turned(crown, crown[0], p.look ?? 0);
  return { hips: [x, y, z], low, top, crown, shrug: p.shrug ?? 0, reach: p.reach ?? 0, turn };
}

const halfway = (a: Frame, b: Frame, t: number): Frame => {
  const u = arc(a[0], b[0], t);
  const f = square(arc(a[1], b[1], t), u, a[1]);
  return [u, f, cross(f, u)];
};

function joints(t: Trunk) {
  const mid = halfway(t.low, t.top, 0.5);
  const waist = at(t.hips, [t.low[0], 13]);
  const chest = at(waist, [mid[0], 14]);
  const neck = at(chest, [t.top[0], BONE.spine - 27]);
  const head = at(neck, [t.top[0], 4], [t.crown[0], 13], [t.crown[1], 1.5]);
  const shoulder = (s: 1 | -1) => at(neck, [t.top[0], t.shrug - 2.5], [t.top[1], t.reach], [t.top[2], BONE.shoulder * s]);
  const hip = (s: 1 | -1) => at(t.hips, [t.low[2], BONE.hip * s]);
  return { waist, chest, neck, head, shoulder, hip };
}

export function solve(p: Pose): Body {
  const t = trunkOf(p);
  const j = joints(t);
  const arms = sides(p.arms);
  const legs = sides(p.legs);
  return bodyOf(t, j, {
    armR: limb('arm', 1, j.shoulder(1), arms.r, t.top, t.turn),
    armL: limb('arm', -1, j.shoulder(-1), arms.l, t.top, t.turn),
    legR: limb('leg', 1, j.hip(1), legs.r, t.low, t.turn),
    legL: limb('leg', -1, j.hip(-1), legs.l, t.low, t.turn),
  });
}

type Limbs = Pick<Body, 'armR' | 'armL' | 'legR' | 'legL'>;
const bodyOf = (t: Trunk, j: ReturnType<typeof joints>, l: Limbs): Body => ({
  hips: t.hips, waist: j.waist, chest: j.chest, neck: j.neck, head: j.head,
  low: t.low, top: t.top, crown: t.crown, ...l, grip: mix3(l.armR.c, l.armL.c, 0.5),
});

/**
 * Part-way between two poses. A hand or foot that was put somewhere in both
 * travels in a straight line, or stays put; one given by angles swings round
 * its joint. That is what keeps a planted foot planted and a curl round.
 */
export function between(p: Pose, q: Pose, t: number): Body {
  const A = solve(p);
  const B = solve(q);
  const ta = trunkOf(p);
  const tb = trunkOf(q);
  const trunk: Trunk = {
    hips: mix3(ta.hips, tb.hips, t),
    low: halfway(ta.low, tb.low, t),
    top: halfway(ta.top, tb.top, t),
    crown: halfway(ta.crown, tb.crown, t),
    shrug: lerp(ta.shrug, tb.shrug, t),
    reach: lerp(ta.reach, tb.reach, t),
    turn: lerp(ta.turn, tb.turn, t),
  };
  const j = joints(trunk);
  const go = (kind: 'arm' | 'leg', side: 1 | -1, a: V3, x: Chain, y: Chain): Chain => {
    const frame = kind === 'arm' ? trunk.top : trunk.low;
    const [l1, l2] = kind === 'arm' ? [BONE.upperArm, BONE.forearm] : [BONE.thigh, BONE.shin];
    let b: V3;
    let c: V3;
    let short = 0;
    if (x.spec.to && y.spec.to) {
      ({ b, c, short } = reachTo(a, mix3(x.c, y.c, t), arc(x.pole, y.pole, t), l1, l2));
    } else {
      b = at(a, [arc(unit(sub(x.b, x.a)), unit(sub(y.b, y.a)), t), l1]);
      c = at(b, [arc(unit(sub(x.c, x.b)), unit(sub(y.c, y.b)), t), l2]);
    }
    const out = finish(kind, side, a, b, c, { open: x.spec.open && y.spec.open }, frame, trunk.turn, short, x.pole);
    // The foot or hand turns along with the rest.
    const tipDir = arc(unit(sub(x.tip, x.c)), unit(sub(y.tip, y.c)), t);
    return { ...out, tip: at(c, [tipDir, lerp(len(sub(x.tip, x.c)), len(sub(y.tip, y.c)), t)]), spec: x.spec };
  };
  return bodyOf(trunk, j, {
    armR: go('arm', 1, j.shoulder(1), A.armR, B.armR),
    armL: go('arm', -1, j.shoulder(-1), A.armL, B.armL),
    legR: go('leg', 1, j.hip(1), A.legR, B.legR),
    legL: go('leg', -1, j.hip(-1), A.legL, B.legL),
  });
}
