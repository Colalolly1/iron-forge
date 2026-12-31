import { useEffect, useMemo, useRef, useState } from 'react';
import { MONTHS, addDays, shortDate, startOfDay } from '../../../src/utils/stats';

/** The size a chart has to fill. */
function useSize<T extends HTMLElement>(): [React.RefObject<T | null>, number, number] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState<[number, number]>([0, 0]);
  useEffect(() => {
    const el = ref.current!;
    const see = new ResizeObserver(([e]) => setSize([Math.round(e.contentRect.width), Math.round(e.contentRect.height)]));
    see.observe(el);
    return () => see.disconnect();
  }, []);
  return [ref, ...size];
}

/** Clean numbers up an axis: 0, 5, 10 rather than 0, 4.7, 9.4. */
export function ticks(lo: number, hi: number, about = 4): number[] {
  const span = Math.max(hi - lo, 1e-9);
  const raw = span / about;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw)!;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-6; v += step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}

const DAY = 86400000;
/** Dates along the bottom that fall on the first of a month, or a week apart in a short stretch. */
function dateTicks(from: number, to: number, room: number): { t: number; label: string }[] {
  const days = (to - from) / DAY;
  const out: { t: number; label: string }[] = [];
  if (days <= 45) {
    const every = Math.max(1, Math.ceil(days / Math.max(2, Math.floor(room / 74))));
    for (let d = startOfDay(new Date(to)); d.getTime() >= from; d = addDays(d, -every)) out.unshift({ t: d.getTime(), label: shortDate(d) });
    return out;
  }
  const months = days / 30.4;
  const every = [1, 2, 3, 6, 12, 24].find(n => months / n <= room / 58) ?? 24;
  const d = new Date(from);
  for (let y = d.getFullYear(), m = d.getMonth() + 1; ; m++) {
    const x = new Date(y, m, 1);
    if (x.getTime() > to) break;
    const month = x.getMonth();
    if (month % every === 0) out.push({ t: x.getTime(), label: month === 0 ? String(x.getFullYear()) : MONTHS[month] });
  }
  return out;
}

export interface Point { t: number; v: number; title: string; note?: string; best?: boolean }

/**
 * One line over time. `zero` keeps nought on the scale and draws it, for a
 * change that can go either way; without it the scale fits the data.
 */
export function LineChart({ points, zero, axis, dots, label, onPick }: {
  points: Point[];
  zero?: boolean;
  axis: (v: number) => string;
  dots?: boolean;
  label: string;
  onPick?: (i: number) => void;
}) {
  const [ref, w, h] = useSize<HTMLDivElement>();
  const [at, setAt] = useState<number | null>(null);
  const g = useMemo(() => {
    if (!w || !h || points.length === 0) return null;
    const vs = points.map(p => p.v);
    let lo = Math.min(...vs, ...(zero ? [0] : []));
    let hi = Math.max(...vs, ...(zero ? [0] : []));
    const pad = Math.max((hi - lo) * (zero ? 0.06 : 0.16), Math.abs(hi) * 0.02, zero ? 1 : 0.5);
    hi += pad;
    if (!zero || lo < 0) lo -= pad;
    const marks = ticks(lo, hi, Math.max(2, Math.floor(h / 62)));
    const left = Math.max(...marks.map(m => axis(m).length)) * 7.2 + 12;
    const right = 16, top = 12, bottom = 28;
    const t0 = points[0].t, t1 = Math.max(points[points.length - 1].t, t0 + DAY);
    const x = (t: number) => left + ((t - t0) / (t1 - t0)) * (w - left - right);
    const y = (v: number) => top + ((hi - v) / (hi - lo)) * (h - top - bottom);
    const dates = dateTicks(t0, t1, w - left - right).filter(d => x(d.t) > left + 10 && x(d.t) < w - right - 4);
    const xy = points.map(p => [x(p.t), y(p.v)] as const);
    return { left, right, bottom, marks, y, dates, x, xy, d: xy.map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(1)} ${b.toFixed(1)}`).join('') };
  }, [points, w, h, zero, axis]);

  const move = (clientX: number) => {
    if (!g) return;
    const px = clientX - ref.current!.getBoundingClientRect().left;
    let best = 0;
    g.xy.forEach(([a], i) => { if (Math.abs(a - px) < Math.abs(g.xy[best][0] - px)) best = i; });
    setAt(best);
  };
  const last = points.length - 1;
  const floor = g ? g.y(zero ? 0 : g.marks[0]) : 0;
  const shown = at !== null && at <= last ? at : null;
  return (
    <div
      ref={ref} className="plot" role="img" aria-label={label} tabIndex={0}
      onPointerMove={e => move(e.clientX)} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
      onClick={() => { if (shown !== null) onPick?.(shown); }}
      onKeyDown={e => {
        if (e.key === 'ArrowLeft') setAt(i => Math.max(0, (i ?? last + 1) - 1));
        else if (e.key === 'ArrowRight') setAt(i => Math.min(last, (i ?? -1) + 1));
        else if (e.key === 'Enter' && shown !== null) onPick?.(shown);
        else return;
        e.preventDefault();
      }}
    >
      {g && (
        <svg width={w} height={h}>
          <defs>
            <linearGradient id="under" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--heat)" stopOpacity="0.2" /><stop offset="1" stopColor="var(--heat)" stopOpacity="0.02" /></linearGradient>
          </defs>
          {g.marks.map(m => (
            <g key={m}>
              <line x1={g.left} x2={w - g.right} y1={g.y(m)} y2={g.y(m)} stroke={zero && m === 0 ? 'var(--line-2)' : 'var(--line)'} />
              <text x={g.left - 10} y={g.y(m) + 4} textAnchor="end">{axis(m)}</text>
            </g>
          ))}
          {g.dates.map(d => <text key={d.t} x={g.x(d.t)} y={h - 6} textAnchor="middle">{d.label}</text>)}
          {points.length > 1 && <path d={`${g.d}L${g.xy[last][0].toFixed(1)} ${floor.toFixed(1)}L${g.xy[0][0].toFixed(1)} ${floor.toFixed(1)}Z`} fill="url(#under)" />}
          <path d={g.d} fill="none" stroke="var(--heat)" strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" />
          {dots && g.xy.length <= 90 && g.xy.map(([a, b], i) => <circle key={i} cx={a} cy={b} r={points[i].best ? 5.5 : 3} fill={points[i].best ? 'var(--h4)' : 'var(--heat)'} stroke="var(--panel)" strokeWidth={points[i].best ? 2 : 1} />)}
          {shown !== null && <line x1={g.xy[shown][0]} x2={g.xy[shown][0]} y1={8} y2={h - g.bottom} stroke="var(--line-2)" />}
          <circle cx={g.xy[shown ?? last][0]} cy={g.xy[shown ?? last][1]} r={5} fill="var(--heat)" stroke="var(--page)" strokeWidth={2} />
        </svg>
      )}
      {g && shown !== null && (
        <div className="tip" style={{ left: Math.min(Math.max(g.xy[shown][0], 80), w - 90), top: Math.max(0, g.xy[shown][1] - 16), translate: '-50% -100%' }}>
          <b>{points[shown].title}</b>{points[shown].note}
        </div>
      )}
    </div>
  );
}

export function Spark({ values, width = 84, height = 26 }: { values: number[]; width?: number; height?: number }) {
  if (values.length < 2) return <svg width={width} height={height} aria-hidden="true" />;
  const lo = Math.min(...values), hi = Math.max(...values);
  const y = (v: number) => 4 + (1 - (v - lo) / (hi - lo || 1)) * (height - 8);
  const x = (i: number) => 3 + (i / (values.length - 1)) * (width - 8);
  return (
    <svg width={width} height={height} aria-hidden="true">
      <path d={values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')} fill="none" stroke="var(--steel)" strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r={2.8} fill="var(--heat)" />
    </svg>
  );
}

export interface DayCell { t: number; heat: number; title: string; note: string; id?: string }

/** A year of days, a column for each week. */
export function YearMap({ cells, startOfWeek, onPick }: { cells: DayCell[]; startOfWeek: 0 | 1; onPick: (id: string) => void }) {
  const [ref, w] = useSize<HTMLDivElement>();
  const [at, setAt] = useState<{ c: DayCell; x: number; y: number } | null>(null);
  const left = 34, top = 20;
  const weeks = Math.ceil((((new Date(cells[0].t).getDay() - startOfWeek + 7) % 7) + cells.length) / 7);
  const step = w ? Math.max(8, Math.min(22, (w - left) / weeks)) : 0;
  const size = step - 3;
  const lead = (new Date(cells[0].t).getDay() - startOfWeek + 7) % 7;
  const names = startOfWeek ? ['Mon', '', 'Wed', '', 'Fri', '', ''] : ['', 'Mon', '', 'Wed', '', 'Fri', ''];
  const months: { x: number; label: string }[] = [];
  cells.forEach((c, i) => {
    const d = new Date(c.t);
    const x = left + Math.floor((i + lead) / 7) * step;
    if (d.getDate() === 1 && x < w - 24) months.push({ x: x + ((i + lead) % 7 ? step : 0), label: d.getMonth() === 0 ? String(d.getFullYear()) : MONTHS[d.getMonth()] });
  });
  return (
    <div ref={ref} className="plot heatmap" style={{ height: step ? top + step * 7 : 160 }} onPointerLeave={() => setAt(null)}>
      {step > 0 && (
        <svg width={w} height={top + step * 7}>
          {months.map(m => <text key={m.x} x={m.x} y={11}>{m.label}</text>)}
          {names.map((n, i) => n && <text key={n} x={0} y={top + i * step + size / 2 + 4}>{n}</text>)}
          {cells.map((c, i) => {
            const x = left + Math.floor((i + lead) / 7) * step, y = top + ((i + lead) % 7) * step;
            const show = () => setAt({ c, x: x + size / 2, y });
            return (
              <rect
                key={c.t} className={c.id ? 'day' : undefined} x={x} y={y} width={size} height={size} rx={Math.min(4, size / 4)} fill={`var(--h${c.heat})`}
                onPointerEnter={show} onFocus={show} onBlur={() => setAt(null)} tabIndex={c.id ? 0 : -1} role={c.id ? 'button' : undefined} aria-label={c.id ? `${c.title}, ${c.note}` : undefined}
                onClick={() => c.id && onPick(c.id)} onKeyDown={e => { if (e.key === 'Enter' && c.id) onPick(c.id); }}
              />
            );
          })}
        </svg>
      )}
      {at && <div className="tip" style={{ left: Math.min(Math.max(at.x, 80), w - 90), top: at.y - 6, translate: '-50% -100%' }}><b>{at.c.title}</b>{at.c.note}</div>}
    </div>
  );
}
