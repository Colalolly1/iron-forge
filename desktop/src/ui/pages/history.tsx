import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import type { Workout } from '../../../../src/types';
import { musclesText } from '../../../../src/utils/bodyParts';
import { bestSession, longDate, measured } from '../../../../src/utils/stats';
import { plural, setText, useForge } from '../data';
import { Empty } from '../bits';

const working = (w: Workout) => w.exercises.reduce((n, e) => n + e.sets.filter(s => s.completed && !s.isWarmup).length, 0);

export function History() {
  const { workouts, at, go } = useForge();
  const [q, setQ] = useState('');
  const newest = useMemo(() => [...workouts].reverse(), [workouts]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? newest.filter(w => `${w.name} ${w.notes ?? ''} ${w.exercises.map(e => e.exercise?.name).join(' ')}`.toLowerCase().includes(s)) : newest;
  }, [newest, q]);
  const open = shown.find(w => w.id === at.id) ?? shown[0];
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { list.current?.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest' }); }, [open?.id]);

  const months = useMemo(() => {
    const out: { label: string; ws: Workout[] }[] = [];
    for (const w of shown) {
      const label = new Date(w.startTime).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
      if (out[out.length - 1]?.label !== label) out.push({ label, ws: [] });
      out[out.length - 1].ws.push(w);
    }
    return out;
  }, [shown]);

  const i = open ? shown.indexOf(open) : -1;
  return (
    <div className="page fixed"><div className="wide split">
      <div className="side">
        <h1 style={{ minHeight: 36 }}>History</h1>
        <div className="search"><Search size={16} /><input className="field find" placeholder="Workout or exercise" aria-label="Search workouts" value={q} onChange={e => setQ(e.target.value)} /></div>
        <div className="scroll" ref={list}>
          {months.map(m => (
            <div key={m.label}>
              <div className="group">{m.label}</div>
              {m.ws.map(w => (
                <button key={w.id} className="row" aria-current={w === open} onClick={() => go('history', w.id)}>
                  <b>{w.name}</b><span className="num">{new Date(w.startTime).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })}</span>
                  <span>{plural(working(w), 'set')}, {Math.round(w.duration)} min</span>
                </button>
              ))}
            </div>
          ))}
          {shown.length === 0 && <Empty title="Nothing found" />}
        </div>
      </div>
      <div className="detail">
        {open && (
          <>
            <div className="title">
              <div><h1>{open.name}</h1><p className="soft" style={{ marginTop: 3 }}>{longDate(open.startTime)}, {new Date(open.startTime).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</p></div>
              <div style={{ display: 'flex', gap: 4 }}>
                <button className="btn icon" aria-label="Earlier workout" disabled={i >= shown.length - 1} onClick={() => go('history', shown[i + 1].id)}><ChevronLeft size={19} /></button>
                <button className="btn icon" aria-label="Later workout" disabled={i <= 0} onClick={() => go('history', shown[i - 1].id)}><ChevronRight size={19} /></button>
              </div>
            </div>
            <Session w={open} />
          </>
        )}
      </div>
    </div></div>
  );
}

function Session({ w }: { w: Workout }) {
  const { unit, lifts, go } = useForge();
  /** Exercises whose best ever was set here, and the set that did it. */
  const best = useMemo(() => new Map(lifts.flatMap(l => {
    const b = bestSession(l);
    return b && b.workoutId === w.id && b !== measured(l)[0] ? [[l.exerciseId, b] as const] : [];
  })), [lifts, w]);
  const volume = w.exercises.reduce((n, e) => n + e.sets.filter(s => s.completed && !s.isWarmup).reduce((m, s) => m + Math.abs(s.weight) * s.reps, 0), 0);
  return (
    <>
      <div className="facts">
        <div><b>{Math.round(w.duration)}</b><span>minutes</span></div>
        <div><b>{working(w)}</b><span>working sets</span></div>
        {volume > 0 && <div><b>{Math.round(volume).toLocaleString('en-GB')}</b><span>{unit} lifted in all</span></div>}
        {best.size > 0 && <div><b>{best.size}</b><span>{best.size === 1 ? 'new best' : 'new bests'}</span></div>}
      </div>
      {w.notes && <p className="note" style={{ marginBottom: 18 }}>{w.notes}</p>}
      {[...w.exercises].sort((a, b) => a.order - b.order).map(e => {
        const b = best.get(e.exerciseId);
        let marked = false;
        const sets = e.sets.filter(s => s.completed);
        if (sets.length === 0) return null;
        return (
          <div key={e.id} className="did">
            <div className="name"><button className="link" onClick={() => go('lifts', e.exerciseId)}>{e.exercise.name}</button>{b && <span className="soft">New best</span>}</div>
            <p className="muscles">{musclesText(e.exercise)}</p>
            <div className="sets">
              {sets.map(s => {
                const t = setText(s);
                const top = !!b && !marked && !s.isWarmup && s.reps === b.topReps && s.weight === b.topWeight;
                if (top) marked = true;
                return <span key={s.id} className={`set ${s.isWarmup ? 'warm' : ''} ${top ? 'top' : ''}`} title={[s.isWarmup && 'Warm-up', s.isDropset && 'Drop set', s.isFailure && 'To failure', s.rpe && `RPE ${s.rpe}`].filter(Boolean).join(', ') || undefined}>{t.main}<small>{s.weight ? `${unit} ` : ''}{t.rest}</small></span>;
              })}
            </div>
            {e.notes && <p className="note">{e.notes}</p>}
            {e.nextNote && <p className="note">Next time: {e.nextNote}</p>}
          </div>
        );
      })}
    </>
  );
}
