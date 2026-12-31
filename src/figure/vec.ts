// Small 3D maths for the exercise figures. Lengths are centimetres, angles degrees.
//
// The figure faces +x. y is up. +z is its right-hand side.

export type V3 = [number, number, number];
export type V2 = [number, number];

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a: V3) => Math.sqrt(dot(a, a));
export const unit = (a: V3): V3 => {
  const n = len(a);
  return n < 1e-9 ? [0, 1, 0] : mul(a, 1 / n);
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const mix3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
/** A point worked out from others: at(p, [dir, amount], ...). */
export const at = (p: V3, ...steps: [V3, number][]): V3 => steps.reduce((q, [d, k]) => add(q, mul(d, k)), p);
export const rad = (deg: number) => (deg * Math.PI) / 180;

/** Turn v about a unit axis. */
export function spin(v: V3, axis: V3, deg: number): V3 {
  const c = Math.cos(rad(deg));
  const s = Math.sin(rad(deg));
  return add(add(mul(v, c), mul(cross(axis, v), s)), mul(axis, dot(axis, v) * (1 - c)));
}

/** The part of v at right angles to a unit axis, as a unit vector; `spare` when there is none. */
export function square(v: V3, axis: V3, spare: V3): V3 {
  const p = sub(v, mul(axis, dot(v, axis)));
  if (len(p) > 1e-3) return unit(p);
  const q = sub(spare, mul(axis, dot(spare, axis)));
  return len(q) > 1e-3 ? unit(q) : unit(cross(axis, Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
}

/** Between two directions along the arc, not through the middle. */
export function arc(a: V3, b: V3, t: number): V3 {
  const c = Math.min(1, Math.max(-1, dot(a, b)));
  const w = Math.acos(c);
  if (w < 1e-3) return b;
  if (Math.PI - w < 1e-2) return spin(a, square([0, 0, 1], a, [1, 0, 0]), (w * t * 180) / Math.PI);
  return unit(add(mul(a, Math.sin((1 - t) * w) / Math.sin(w)), mul(b, Math.sin(t * w) / Math.sin(w))));
}

/** The outline round a set of flat points. */
export function hull(points: V2[]): V2[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o: V2, a: V2, b: V2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: V2[]) => {
    const out: V2[] = [];
    for (const q of list) {
      while (out.length > 1 && turn(out[out.length - 2], out[out.length - 1], q) <= 1e-9) out.pop();
      out.push(q);
    }
    out.pop();
    return out;
  };
  return [...half(p), ...half(p.reverse())];
}
