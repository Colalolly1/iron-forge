// From a move to the pictures the screen shows.

import { between, Body, solve } from './body';
import { arrow, Box, drawFrame, extent, Floor, guide, nearness, project, Stroke, View, Zone } from './draw';
import { Solid, spread } from './kit';
import { Move } from './move';
import { add, at, len, mul, sub, unit, V3 } from './vec';

/** Seen from this side when a move doesn't say. */
const VIEW: View = { yaw: 30, pitch: 10 };

export function viewOf(m: Move, turn = 0): View {
  const [yaw, pitch] = Array.isArray(m.view) ? m.view : [m.view ?? VIEW.yaw, VIEW.pitch];
  return { yaw: yaw + turn, pitch };
}

/** A still from the move: phase 1 is the second step, 0.5 half-way to it. After the last comes the start of a rep. */
export function bodyAt(m: Move, phase: number): Body {
  const n = m.steps.length;
  const i = Math.floor(phase + 1e-6);
  const t = phase - i;
  return t < 1e-3 ? solve(m.steps[i]) : between(m.steps[i], m.steps[i + 1 < n ? i + 1 : m.rep ?? 0], t);
}

export interface Picture {
  /** Drawn when first asked for, then kept. */
  readonly strokes: Stroke[];
  /** The step this is, or the one it is on the way to. */
  step: number;
  /** A step itself, not a picture between two. */
  key: boolean;
}

export interface Reel {
  /** Everything needed to show one rep, in order. */
  pictures: Picture[];
  /** Which picture comes after the last: the start of a rep, past any getting ready. */
  restart: number;
  /** One box that holds them all, so the figure never jumps about. */
  box: Box;
}

/** A ring of floor as wide as the figure and everything it uses, the same in every picture. */
function floorUnder(scenes: { body: Body; kit: Solid[] }[], view: View): Floor {
  const pts = scenes.flatMap(({ body: b, kit }) => [
    b.hips, b.head, ...[b.legR, b.legL].flatMap(l => [l.b, l.c, l.tip]), ...[b.armR, b.armL].map(a => a.c), ...kit.flatMap(spread),
  ]);
  const span = (of: (p: V3) => number) => {
    const n = pts.map(of);
    return [Math.min(...n), Math.max(...n)];
  };
  const [x0, x1] = span(p => p[0]);
  const [z0, z1] = span(p => p[2]);
  const [s0, s1] = span(p => project(view, p)[0]);
  return [(x0 + x1) / 2, (z0 + z1) / 2, Math.max(46, ((s1 - s0) / 2) * 1.06 + 6)];
}

type Part = NonNullable<Move['arrows']>[number];

/** The part an arrow follows, and the step to one side that keeps the arrow clear of the body. */
function partAt(b: Body, part: Part, right: boolean): { p: V3; clear: V3 } {
  const out = (cm: number): V3 => [0, 0, right ? cm : -cm];
  switch (part) {
    case 'hands': return { p: (right ? b.armR : b.armL).c, clear: out(7) };
    case 'shoulders': return { p: (right ? b.armR : b.armL).a, clear: at([0, 0, 0], [b.top[0], 9], [b.top[2], right ? 5 : -5]) };
    case 'hips': return { p: b.hips, clear: at([0, 0, 0], [b.low[1], -21], [b.low[0], -5]) };
    case 'knees': return { p: (right ? b.legR : b.legL).b, clear: out(9) };
    case 'feet': return { p: (right ? b.legR : b.legL).c, clear: out(8) };
    case 'heels':
    case 'toes': {
      const l = right ? b.legR : b.legL;
      const on = sub(l.tip, l.c);
      return part === 'toes'
        ? { p: l.tip, clear: at([0, 0, 0], [unit([on[0], 0, on[2]]), 9]) }
        : { p: at(l.c, [on, -0.25]), clear: at([0, 0, 0], [unit([on[0], 0, on[2]]), -15]) };
    }
    case 'chest': return { p: b.chest, clear: at([0, 0, 0], [b.top[1], 19]) };
  }
}

/** Arrows from one step to the next, for the parts that go furthest. */
function arrowsFrom(m: Move, view: View, from: number, to: number): { pts: V3[] }[] {
  const path = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1].map(t => from > to && m.loop === 'round' ? between(m.steps[from], m.steps[to], t) : bodyAt(m, from + (to - from) * t));
  const nearRight = Math.cos((view.yaw * Math.PI) / 180) >= 0;
  const run = (part: Part) => {
    const each = [nearRight, !nearRight].map(right => {
      // Stepped aside by the same amount all the way, so it points where the part really goes.
      const { clear } = partAt(path[0], part, right);
      let pts = path.map(b => add(partAt(b, part, right).p, clear));
      const far = len(sub(pts[pts.length - 1], pts[0]));
      // A short way to go is drawn longer, or the arrow would be lost.
      const longer = far > 15 ? 1 : part === 'heels' || part === 'toes' ? 2.2 : 1.7;
      pts = pts.map(p => add(pts[0], mul(sub(p, pts[0]), longer)));
      return { pts, far };
    });
    // The near side, unless the other is the one doing the work.
    return each[1].far > each[0].far * 1.5 + 4 ? each[1] : each[0];
  };
  if (m.arrows) return m.arrows.map(run).filter(r => r.far > 3.5);
  const all = (['hands', 'hips', 'feet'] as const).map(run);
  const most = Math.max(...all.map(r => r.far));
  return all.filter(r => r.far > 12 && r.far > most * 0.45).sort((a, b) => b.far - a.far).slice(0, 2);
}

/** The dashed line beside a back, or a whole body, that has to stay straight. Left out when it would be seen end on, or through the body. */
function lineBeside(m: Move, b: Body, view: View): [V3, V3] | null {
  if (nearness(view, b.top[1]) > 0.6 || Math.abs(nearness(view, b.top[0])) > 0.75) return null;
  if (m.line === 'back') return [at(b.hips, [b.low[1], -17], [b.low[0], -3]), at(b.neck, [b.top[1], -15.5], [b.top[0], 4])];
  if (m.line === 'body') {
    const heel = at(b.legR.c, [sub(b.legL.c, b.legR.c), 0.5]);
    return [at(heel, [b.low[1], -13]), at(b.head, [b.top[1], -17])];
  }
  return null;
}

/** The part of the page round each hand or foot. */
function closeOn({ on, within }: NonNullable<Move['close']>, b: Body, view: View): Box[] {
  return (on === 'hands' ? [b.armR, b.armL] : [b.legR, b.legL]).map(l => {
    const [x, y] = project(view, l.c);
    return [x - within, y - within, x + within, y + within];
  });
}

/**
 * A walk ends further on than it began. It starts again from the first step;
 * sliding back there, with an arrow to match, would look like part of it.
 */
function startsAgain(m: Move): boolean {
  const a = bodyAt(m, m.steps.length - 1);
  const b = bodyAt(m, m.rep ?? 0);
  // Hips and both feet have gone the same way along the floor, not up in the air.
  const gone = [[a.hips, b.hips], [a.legR.c, b.legR.c], [a.legL.c, b.legL.c]].map(([p, q]): V3 => [q[0] - p[0], 0, q[2] - p[2]]);
  const down = [a.legR.c, a.legL.c].every((f, i) => Math.abs(f[1] - [b.legR.c, b.legL.c][i][1]) < 5);
  return down && gone.every(g => len(g) > 12 && len(sub(g, gone[0])) < 18);
}

/** One rep. `passing` is how many pictures there are on the way from one step to the next: one for e-ink, many for a screen that can show smooth movement. */
export function reelOf(m: Move, marks: { main: Zone[]; also: Zone[] }, turn = 0, passing = 1): Reel {
  const way = Array.from({ length: passing }, (_, k) => (k + 1) / (passing + 1));
  // There and back pass through the same places, so each is only drawn once.
  const spot = (n: number) => Math.round(n * 1e6) / 1e6;
  const view = viewOf(m, turn);
  const last = m.steps.length - 1;
  const rep = m.rep ?? 0;
  // Where each picture is along the steps, and the step it shows or leads to.
  const order: { phase: number; step: number; key: boolean }[] = [];
  for (let i = 0; i <= last; i++) {
    order.push({ phase: i, step: i, key: true });
    if (i < last) way.forEach(t => order.push({ phase: spot(i + t), step: i + 1, key: false }));
  }
  const again = last > 0 && (m.loop === 'again' || (m.loop === 'round' && startsAgain(m)));
  if (last > 0 && (again || m.loop === 'round')) {
    if (!again) way.forEach(t => order.push({ phase: spot(last + t), step: rep, key: false }));
  } else {
    // Back the way it came.
    for (let i = last; i > rep; i--) {
      way.forEach(t => order.push({ phase: spot(i - t), step: i - 1, key: false }));
      if (i > rep + 1) order.push({ phase: i - 1, step: i - 1, key: true });
    }
  }

  const scenes = new Map<number, { body: Body; kit: Solid[]; line: [V3, V3] | null; strokes?: Stroke[] }>();
  for (const { phase } of order) {
    if (scenes.has(phase)) continue;
    const body = bodyAt(m, phase);
    scenes.set(phase, { body, kit: m.kit ? m.kit(body, phase) : [], line: lineBeside(m, body, view) });
  }
  const keys = order.filter(o => o.key);
  /** From a step to the one that comes after it while it plays. */
  const ahead = order.map(o => {
    if (!o.key || last === 0 || (again && o.phase === last)) return [];
    const next = keys[keys.indexOf(o) + 1] ?? keys[rep];
    return arrowsFrom(m, view, o.phase, next.phase);
  });
  const all = Array.from(scenes.values());
  const floor = m.floor === false ? undefined : floorUnder(all, view);
  const extra = [...all.flatMap(s => s.line ?? []), ...ahead.flat().flatMap(a => a.pts)];
  const boxes = m.close
    ? all.flatMap(s => closeOn(m.close!, s.body, view))
    : all.map((s, i) => extent(s.body, s.kit, view, floor, i === 0 ? extra : []));
  const box: Box = [
    Math.min(...boxes.map(b => b[0])), Math.min(...boxes.map(b => b[1])),
    Math.max(...boxes.map(b => b[2])), Math.max(...boxes.map(b => b[3])),
  ];
  // Lines keep the weight they have at full size.
  const thin = m.close ? Math.min(1, Math.max(box[2] - box[0], box[3] - box[1]) / 200) : 1;
  const pictures = order.map(({ phase, step, key }, i): Picture => {
    const s = scenes.get(phase)!;
    let whole: Stroke[] | undefined;
    return {
      step,
      key,
      get strokes() {
        if (whole) return whole;
        s.strokes ??= [...drawFrame(s.body, s.kit, view, marks, floor), ...(s.line ? guide(view, ...s.line) : [])];
        whole = [...s.strokes, ...ahead[i].flatMap(a => arrow(view, a.pts))];
        if (thin < 1) whole = whole.map(k => ({ ...k, width: k.width * Math.sqrt(thin) }));
        return whole;
      },
    };
  });
  return { pictures, box, restart: rep * (passing + 1) };
}
