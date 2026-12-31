import { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { LIBRARY_MUSCLE, MUSCLE_GROUP_LABELS } from '../../../../src/data/exercises';
import { muscleOf } from '../../../../src/utils/bodyParts';
import { bestSession, Lift, LiftSession, longDate, measured, periodFor, sessionValue, shortDate } from '../../../../src/utils/stats';
import { gainText, liftGain, nextTarget, PART_LABELS, spanText, STATS_RANGES, StatsRange, StrengthPart, strengthPartOf, strengthReport, targetGap, targetText } from '../../../../src/utils/strength';
import { ago, neat, plural, setText, useForge } from '../data';
import { Empty, Seg } from '../bits';
import { LineChart, Spark } from '../charts';

let kept: StatsRange = 'all';

export function Lifts() {
  const { lifts, workouts, bodyWeight, unit, now, at, go } = useForge();
  const [q, setQ] = useState('');
  const part = at.id?.startsWith('part:') ? (at.id.slice(5) as StrengthPart) : null;
  const report = useMemo(() => strengthReport(lifts, periodFor('all', workouts, now), bodyWeight), [lifts, workouts, now, bodyWeight]);
  const groups = useMemo(() => {
    const s = q.trim().toLowerCase();
    const latest = (l: Lift) => l.sessions[l.sessions.length - 1].time;
    return (Object.keys(PART_LABELS) as StrengthPart[])
      .map(p => ({ p, lifts: lifts.filter(l => strengthPartOf(l.exercise) === p && l.name.toLowerCase().includes(s)).sort((a, b) => latest(b) - latest(a)) }))
      .filter(g => g.lifts.length > 0);
  }, [lifts, q]);
  const gains = useMemo(() => new Map(report.lifts.map(g => [g.lift.exerciseId, g])), [report]);
  const open = lifts.find(l => l.exerciseId === at.id) ?? (part ? groups.find(g => g.p === part)?.lifts[0] : undefined) ?? groups[0]?.lifts[0];
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (part) list.current?.querySelector(`[data-part=${part}]`)?.scrollIntoView({ block: 'start' });
    else list.current?.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest' });
  }, [at.id]);

  return (
    <div className="page fixed"><div className="wide split">
      <div className="side">
        <h1 style={{ minHeight: 36 }}>Lifts</h1>
        <div className="search"><Search size={16} /><input className="field find" placeholder="Exercise" aria-label="Search your lifts" value={q} onChange={e => setQ(e.target.value)} /></div>
        <div className="scroll" ref={list}>
          {groups.map(g => (
            <div key={g.p} data-part={g.p}>
              <div className="group">{PART_LABELS[g.p]}</div>
              {g.lifts.map(l => {
                const gain = gains.get(l.exerciseId);
                const text = gain ? gainText(gain, unit) : '';
                return (
                  <button key={l.exerciseId} className="row" aria-current={l === open} onClick={() => go('lifts', l.exerciseId)}>
                    <b>{l.name}</b><span className={`num ${text.startsWith('+') ? 'up' : ''}`}>{text}</span>
                    <span>{ago(l.sessions[l.sessions.length - 1].time, now)}</span><span className="num" style={{ marginTop: -3 }}><Spark values={measured(l).slice(-14).map(s => sessionValue(l, s)!)} width={64} height={20} /></span>
                  </button>
                );
              })}
            </div>
          ))}
          {groups.length === 0 && <Empty title="Nothing found" />}
        </div>
      </div>
      <div className="detail">{open && <One key={open.exerciseId} lift={open} />}</div>
    </div></div>
  );
}

function One({ lift }: { lift: Lift }) {
  const { workouts, unit, bodyWeight, now, go, guide } = useForge();
  const [range, setRangeState] = useState<StatsRange>(kept);
  const setRange = (r: StatsRange) => { kept = r; setRangeState(r); };
  const gain = useMemo(() => liftGain(lift, periodFor(range, workouts, now), bodyWeight), [lift, range, workouts, now, bodyWeight]);
  const best = bestSession(lift);
  const target = nextTarget(lift, unit);
  const amount = (v: number) => (lift.mode === 'reps' ? plural(v, 'rep') : lift.mode === 'assisted' && v === 0 ? 'No help' : `${neat(v)} ${unit}`);
  const setOf = (s: LiftSession) => (lift.mode === 'weight' ? `${neat(s.topWeight)} ${unit} × ${s.topReps}` : lift.mode === 'assisted' ? `${neat(s.topLoad!)} ${unit} × ${s.topLoadReps}` : '');
  const points = useMemo(() => (gain?.sessions ?? []).map(s => ({ t: s.time, v: sessionValue(lift, s)!, title: amount(sessionValue(lift, s)!), note: [setOf(s), longDate(s.time)].filter(Boolean).join(', '), best: s === best })), [gain]);
  const [all, setAll] = useState(false);
  const sessions = [...lift.sessions].reverse();
  const what = lift.mode === 'weight' ? 'Estimated one-rep max' : lift.mode === 'assisted' ? 'Help used' : 'Most reps in a set';
  return (
    <>
      <div className="title">
        <div><h1>{lift.name}</h1><p className="soft" style={{ marginTop: 3 }}>{lift.exercise ? MUSCLE_GROUP_LABELS[muscleOf(lift.exercise)] : ''}, {plural(lift.sessions.length, 'session')} since {shortDate(lift.sessions[0].time, true)}</p></div>
        {LIBRARY_MUSCLE.has(lift.exerciseId) && <button className="btn small" onClick={() => guide(lift.exerciseId)}>How to</button>}
      </div>
      <div className="facts">
        {best && <div><b>{lift.mode === 'weight' ? `${neat(best.topWeight)} ${unit} × ${best.topReps}` : amount(sessionValue(lift, best)!)}</b><span>best, {shortDate(best.time, new Date(best.time).getFullYear() !== now.getFullYear())}</span></div>}
        {target && <div><b>{targetText(target, unit)}</b><span>next to beat, {targetGap(target, unit).toLowerCase()}</span></div>}
      </div>
      {lift.mode !== 'none' && (
        <div className="panel" style={{ marginBottom: 26 }}>
          <div className="title" style={{ alignItems: 'center', marginBottom: 12 }}>
            <div><h2>{what}</h2><p className="soft">{gain ? `${spanText(gain, unit)}${gain.pct !== null ? `, ${gainText(gain, unit)}` : ''}` : 'Not done in this stretch'}</p></div>
            <Seg label="How far back" options={STATS_RANGES} value={range} onChange={setRange} />
          </div>
          <div style={{ height: 262 }}>{points.length > 0 && <LineChart dots points={points} axis={neat} label={`${what} for ${lift.name}`} onPick={i => go('history', gain!.sessions[i].workoutId)} />}</div>
        </div>
      )}
      <table>
        <thead><tr><th>Session</th><th>Sets</th>{lift.mode === 'weight' && <th className="r">Est. max</th>}</tr></thead>
        <tbody>
          {(all ? sessions : sessions.slice(0, 12)).map(s => (
            <tr key={s.workoutId}>
              <td className="num" style={{ width: 128 }}><button className="link" onClick={() => go('history', s.workoutId)}>{shortDate(s.time, new Date(s.time).getFullYear() !== now.getFullYear())}</button></td>
              <td className="num" style={{ whiteSpace: 'normal' }}>{s.sets.filter(x => !x.warmup).map(x => { const t = setText(x); return `${t.main} ${t.rest}`.trim(); }).join(',  ')}</td>
              {lift.mode === 'weight' && <td className="num r">{s === best ? <b>{neat(s.e1rm!)}</b> : s.e1rm !== null ? neat(s.e1rm) : ''}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {!all && sessions.length > 12 && <button className="btn small" style={{ marginTop: 14 }} onClick={() => setAll(true)}>Show all {sessions.length}</button>}
    </>
  );
}
