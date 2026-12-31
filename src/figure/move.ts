// What an exercise is made of here: the positions it goes through, what to say
// at each, and the equipment. Everything else is worked out.

import { Body, Pose } from './body';
import type { Zone } from './draw';
import { Solid } from './kit';
import { V3 } from './vec';

export interface Step extends Pose {
  /** What to do to get here, in plain words. A step without words is passed through. */
  say?: string;
}

export interface Move {
  /**
   * Where it is seen from: degrees round from the side (0) towards the front
   * (90), or [round, above]. 30 when not given. Minus is from behind.
   */
  view?: number | [number, number];
  steps: Step[];
  /** The equipment for a body in a given position. `phase` runs 0, 1, 2 along the steps. */
  kit?: (b: Body, phase: number) => Solid[];
  /** 'back': out and back the same way (a rep). 'round': on to the first step again (walking, a clean). 'again': the same, but the way back there isn't shown (a flipped tyre). */
  loop?: 'back' | 'round' | 'again';
  /**
   * Where each rep starts, counting steps from 0, when the ones before it are
   * only for getting ready (lifting the bar off a rack). Those play once.
   */
  rep?: number;
  /** No floor ring: for water, or where it would only confuse. */
  floor?: false;
  /** The one thing that makes it right, or the usual mistake. */
  cue?: string;
  /** Two or three short checks to follow while doing it, most useful first. Under 70 characters each. */
  tips?: string[];
  /** When to breathe in and out, in one short line. Under 90 characters. */
  breathe?: string;
  /** Seen close up: the hands or feet with this many cm around them. For work that is all in the wrist, grip or ankle. */
  close?: { on: 'hands' | 'feet'; within: number };
  /** What it works, where the library has no name for it. */
  works?: { zone: Zone; name: string };
  /** A dashed line beside the figure to copy: 'back' along a back that has to stay flat, 'body' from head to heels. */
  line?: 'back' | 'body';
  /** Which parts get an arrow to where they go next. Worked out when not given; [] for none. */
  arrows?: ('hands' | 'shoulders' | 'hips' | 'knees' | 'feet' | 'heels' | 'toes' | 'chest')[];
}

/** Standing height of the ankle. */
export const SOLE = 8;

/** An ankle over the floor, or over something `high` tall. */
export const foot = (x: number, out = 10, high = 0): V3 => [x, SOLE + high, out];

/**
 * An ankle and toes with the heel raised by `deg`, the ball of the foot staying
 * where it would be with the foot flat at x. Spread it into a leg.
 */
export function heelUp(x: number, out: number, deg: number, high = 0): { to: V3; toes: [number, number] } {
  const a = (deg * Math.PI) / 180;
  // Ankle to ball: 15 forward and 5 down when flat.
  return {
    to: [x + 15 - (15 * Math.cos(a) - 5 * Math.sin(a)), high + 3 + 15 * Math.sin(a) + 5 * Math.cos(a), out],
    toes: [90 - deg, 0],
  };
}
