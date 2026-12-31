import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Pause, Play, RotateCw } from 'lucide-react';
import type { Stroke, Zone } from '../../../src/figure/draw';
import type { Move } from '../../../src/figure/move';
import { reelOf } from '../../../src/figure/play';
import { zonesFor } from '../../../src/figure/zones';
import { moveFor } from '../../../src/figure';
import { EXERCISE_MAP, MUSCLE_GROUP_LABELS } from '../../../src/data/exercises';
import { muscleOf } from '../../../src/utils/bodyParts';
import type { Exercise } from '../../../src/types';
import { BOX, SIDES } from './anatomy';

const INK = { ink: 'var(--steel)', paper: 'var(--steel-edge)', none: 'none' } as const;

/** The same drawing the phone shows in stripes, with the muscles filled in. */
const Drawing = memo(function Drawing({ strokes, fill }: { strokes: Stroke[]; fill: (z: Zone, strong: boolean) => string }) {
  return (
    <>
      {strokes.map((s, i) => {
        if (s.muscle) {
          const { zone, strong, area } = s.muscle;
          const f = fill(zone, strong);
          return <path key={i} d={area} fill={f} stroke={f} strokeWidth={1.2} strokeLinejoin="round" />;
        }
        return <path key={i} d={s.d} fill={INK[s.fill]} stroke={INK[s.line]} strokeWidth={s.width} strokeLinejoin="round" strokeLinecap={s.butt ? 'butt' : 'round'} strokeDasharray={s.dash} />;
      })}
    </>
  );
});

// ─── The body, front and back ───────────────────────────────────────────────

export function Bodies({ heat, on, onMuscle, onPick }: { heat: (z: Zone) => number; on: Zone | null; onMuscle: (z: Zone | null) => void; onPick: (z: Zone) => void }) {
  return (
    <div className="bodies" onPointerLeave={() => onMuscle(null)}>
      {SIDES.map(s => (
        <svg key={s.name} className="body" viewBox={BOX} role="img" aria-label={`${s.name} of the body, coloured by how much each muscle was worked`} onPointerMove={e => onMuscle(((e.target as Element).getAttribute('data-zone') as Zone) ?? null)}>
          {s.base.map(d => <path key={d} d={d} className="skin" />)}
          {s.muscles.map(m => <path key={m.d} d={m.d} data-zone={m.zone} className={on === m.zone ? 'on' : undefined} fill={`var(--h${heat(m.zone)})`} onClick={() => onPick(m.zone)} />)}
          {s.lines.map(d => <path key={d} d={d} className="crease" />)}
        </svg>
      ))}
    </div>
  );
}

// ─── How an exercise is done ────────────────────────────────────────────────

const worked = (_: Zone, strong: boolean) => (strong ? 'var(--h3)' : 'color-mix(in oklab, var(--h2) 42%, var(--steel))');

/** One still, for the list. */
export const Still = memo(function Still({ id, exercise }: { id: string; exercise: Exercise }) {
  const [ref, setRef] = useState<SVGSVGElement | null>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!ref || near) return;
    const see = new IntersectionObserver(([e]) => { if (e.isIntersecting) setNear(true); }, { rootMargin: '400px' });
    see.observe(ref);
    return () => see.disconnect();
  }, [ref, near]);
  const still = useMemo(() => {
    const m = near ? moveFor(id) : null;
    if (!m) return null;
    const reel = reelOf({ ...m, arrows: [], line: undefined }, zonesFor({ primaryMuscle: muscleOf(exercise), secondaryMuscles: exercise.secondaryMuscles }, m));
    // Half-way through the rep says more than standing at the start of it.
    const keys = reel.pictures.filter(p => p.key);
    const rep = keys.slice(m.rep ?? 0);
    return { strokes: (rep[1] ?? rep[0] ?? keys[0]).strokes, box: reel.box };
  }, [near, id, exercise]);
  const [x0, y0, x1, y1] = still?.box ?? [0, 0, 100, 100];
  return <svg ref={setRef} viewBox={`${x0 - 3} ${y0 - 3} ${x1 - x0 + 6} ${y1 - y0 + 6}`} aria-hidden="true">{still && <Drawing strokes={still.strokes} fill={worked} />}</svg>;
});

/** Pictures between one step and the next, and how long that takes to play. */
const PASSING = 23;
const TRAVEL = 850;
const HOLD = 950;
const BRIEF = 180;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

export function Guide({ exercise, move }: { exercise: Exercise; move: Move }) {
  const calm = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const [turn, setTurn] = useState(0);
  const [playing, setPlaying] = useState(!calm);
  const [at, setAt] = useState(0);
  const main = muscleOf(exercise);
  const also = (exercise.secondaryMuscles ?? []).filter(m => m !== main);
  const reel = useMemo(() => reelOf(move, zonesFor({ primaryMuscle: main, secondaryMuscles: exercise.secondaryMuscles }, move), turn, PASSING), [move, main, exercise, turn]);
  const keys = useMemo(() => reel.pictures.flatMap((p, i) => (p.key ? [i] : [])), [reel]);
  const spot = useRef(0);
  spot.current = at;

  useEffect(() => {
    if (!playing || reel.pictures.length < 2) return;
    let raf = 0;
    /** The step last stood on, and when it was reached. */
    let from = keys.filter(k => k <= spot.current).pop() ?? 0;
    let since = performance.now() - (spot.current === from ? 0 : HOLD);
    const tick = (now: number) => {
      const hold = move.steps[reel.pictures[from].step].say ? HOLD : BRIEF;
      const next = keys.find(k => k > from) ?? reel.pictures.length;
      const t = (now - since - hold) / TRAVEL;
      if (next - from <= 1) {
        // Nothing drawn in between: the way back to the start isn't part of it.
        if (t > 0.35) { from = next >= reel.pictures.length ? reel.restart : next; since = now; setAt(from); }
      } else if (t >= 1) {
        from = next >= reel.pictures.length ? reel.restart : next;
        since = now;
        setAt(from);
      } else if (t > 0) {
        setAt(Math.min(next - 1, from + Math.round(ease(t) * (next - from))));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, reel, keys, move]);

  const picture = reel.pictures[Math.min(at, reel.pictures.length - 1)];
  const [x0, y0, x1, y1] = reel.box;
  const told = move.steps.map((s, i) => ({ say: s.say, i })).filter(s => s.say);
  const current = [...told].reverse().find(s => s.i <= picture.step)?.i ?? told[0]?.i;
  const moves = reel.pictures.length > 1;
  return (
    <div className="guide">
      <div>
        <div className="stage">
          <svg viewBox={`${x0 - 4} ${y0 - 4} ${x1 - x0 + 8} ${y1 - y0 + 8}`} role="img" aria-label={`${exercise.name}, shown by a moving figure`}>
            <Drawing strokes={picture.strokes} fill={worked} />
          </svg>
          <div className="ctl">
            {moves && <button className="btn small" onClick={() => setPlaying(p => !p)}>{playing ? <Pause size={15} /> : <Play size={15} />}{playing ? 'Pause' : 'Play'}</button>}
            <button className="btn small" onClick={() => setTurn(t => (t + 45) % 360)}><RotateCw size={15} />Turn</button>
          </div>
        </div>
        <div className="works">
          <span><i style={{ background: 'var(--h3)' }} />{move.works?.name ?? MUSCLE_GROUP_LABELS[main]}</span>
          {also.length > 0 && <span><i style={{ background: worked('chest', false) }} />{also.map(m => MUSCLE_GROUP_LABELS[m]).join(', ')}</span>}
        </div>
      </div>
      <div>
        <ol className="steps">
          {told.map((s, n) => (
            <li key={s.i}>
              <button aria-current={s.i === current ? 'step' : undefined} onClick={() => { setPlaying(false); setAt(Math.max(0, reel.pictures.findIndex(p => p.key && p.step === s.i))); }}>
                <em>{n + 1}</em><span>{s.say}</span>
              </button>
            </li>
          ))}
        </ol>
        {(move.cue || move.tips || move.breathe) && (
          <div className="right">
            <h2>Get it right</h2>
            {move.cue && <p><b>{move.cue}</b></p>}
            <ul>{(move.tips ?? []).map(t => <li key={t}><Check size={16} /><span>{t}</span></li>)}</ul>
            {move.breathe && <p className="soft">{move.breathe}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

export const guideFor = (id: string): { exercise: Exercise; move: Move } | null => {
  const [exercise, move] = [EXERCISE_MAP.get(id), moveFor(id)];
  return exercise && move ? { exercise, move } : null;
};
