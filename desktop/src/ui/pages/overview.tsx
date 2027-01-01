import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import type { Zone } from '../../../../src/figure/draw';
import { planFor, weekDates, workoutsOn } from '../../../../src/utils/plan';
import { addDays, bestSession, longDate, measured, periodFor, sessionValue, shortDate, startOfDay } from '../../../../src/utils/stats';
import { bestsIn, isLevel, PART_LABELS, pctText, pickTarget, STATS_RANGES, StatsRange, StrengthPart, strengthReport, targetGap, targetText } from '../../../../src/utils/strength';
import { ago, neat, plural, setText, useForge } from '../data';
import { heatOf, loadOf, workedLately } from '../worked';
import { Seg } from '../bits';
import { DayCell, LineChart, YearMap } from '../charts';
import { Bodies } from '../figure';

const ZONE_NAMES: Record<Zone, string> = {
  chest: 'Chest', lats: 'Lats', upper_back: 'Upper back', lower_back: 'Lower back', traps: 'Traps', front_delts: 'Front shoulders', side_delts: 'Side shoulders', rear_delts: 'Rear shoulders',
  biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms', quads: 'Quads', hamstrings: 'Hamstrings', glutes: 'Glutes', adductors: 'Inner thighs', abductors: 'Outer hips', calves: 'Calves', shins: 'Shins', core: 'Core',
};
const ZONE_PART: Partial<Record<Zone, StrengthPart>> = {
  chest: 'chest', core: 'core', biceps: 'arms', triceps: 'arms', forearms: 'arms', lats: 'back', upper_back: 'back', lower_back: 'back', traps: 'back', front_delts: 'shoulders', side_delts: 'shoulders', rear_delts: 'shoulders',
};
const axisPct = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(Math.round(v * 10) / 10)}%`;
const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

let kept: StatsRange = 'quarter';

export function Overview() {
  const { workouts, lifts, bodyWeight, unit, now, startOfWeek, profile, templates, saved, go } = useForge();
  const [range, setRangeState] = useState<StatsRange>(kept);
  const setRange = (r: StatsRange) => { kept = r; setRangeState(r); };
  const [zone, setZone] = useState<Zone | null>(null);

  const report = useMemo(() => strengthReport(lifts, periodFor(range, workouts, now), bodyWeight), [lifts, range, workouts, now, bodyWeight]);
  const worked = useMemo(() => workedLately(workouts, now), [workouts, now]);
  const target = useMemo(() => pickTarget(lifts, unit, now), [lifts, unit, now]);
  const points = useMemo(() => report.line.map(p => ({ t: p.time, v: p.value, title: isLevel(p.value) ? 'Level' : axisPct(Math.round(p.value)), note: longDate(p.time) })), [report]);

  const last = workouts[workouts.length - 1];
  const newBests = last ? bestsIn(lifts, last.id) : 0;
  const week = weekDates(startOfWeek, now);
  const done = week.reduce((n, d) => n + workoutsOn(workouts, d).length, 0);
  const goal = profile.weeklyGoal ?? 3;
  const next = Array.from({ length: 8 }, (_, i) => addDays(startOfDay(now), i))
    .map(d => ({ d, t: workoutsOn(workouts, d).length ? null : planFor(d, templates, saved.PLAN ?? {}) })).find(x => x.t);

  const cells = useMemo(() => {
    const by = new Map<number, typeof workouts>();
    for (const w of workouts) { const k = startOfDay(new Date(w.startTime)).getTime(); by.set(k, [...(by.get(k) ?? []), w]); }
    // How big a day was, against your own usual day this year.
    const sets = (ws: typeof workouts) => ws.reduce((n, w) => n + w.exercises.reduce((m, e) => m + e.sets.filter(s => s.completed && !s.isWarmup).length, 0), 0);
    const from = addDays(startOfDay(now), -371);
    const start = addDays(from, -((from.getDay() - startOfWeek + 7) % 7));
    const days: Date[] = [];
    for (let d = start; d <= now; d = addDays(d, 1)) days.push(d);
    const all = days.map(d => sets(by.get(d.getTime()) ?? [])).filter(n => n > 0).sort((a, b) => a - b);
    const usual = all[Math.floor(all.length / 2)] ?? 1;
    const cut = [0.6, 0.9, 1.25].map(q => q * usual);
    return days.map((d): DayCell => {
      const ws = by.get(d.getTime()) ?? [];
      const n = sets(ws);
      return { t: d.getTime(), heat: ws.length ? 1 + cut.filter(c => n > c).length : 0, title: ws.length ? ws.map(w => w.name).join(', ') : 'Rest', note: `${longDate(d)}${n ? `, ${plural(n, 'set')}` : ''}`, id: ws[ws.length - 1]?.id };
    });
  }, [workouts, now, startOfWeek]);
  const inYear = cells.filter(c => c.id).length;

  const bests = useMemo(() => lifts
    .filter(l => (l.mode === 'weight' || l.mode === 'reps') && measured(l).length > 1)
    .map(l => ({ l, s: bestSession(l)! })).filter(x => x.s !== measured(x.l)[0])
    .sort((a, b) => b.s.time - a.s.time).slice(0, 6), [lifts]);
  const biggest = Math.max(4, ...report.parts.map(p => Math.abs(p.pct ?? 0)));

  const since = range === 'all' ? `since ${shortDate(workouts[0].startTime, true)}` : range === 'month' ? 'in the last 30 days' : 'in the last 3 months';
  const flat = report.pct !== null && isLevel(report.pct);
  const read = zone && worked.get(zone);
  const sets = [...worked].filter(([, w]) => loadOf(w) > 0).sort((a, b) => loadOf(b[1]) - loadOf(a[1]));
  const most = Math.max(1, ...sets.map(([, w]) => w.main + w.helped));

  return (
    <div className="page"><div className="wide">
      <div className="head">
        <h1>{now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</h1>
        <Seg label="How far back" options={STATS_RANGES} value={range} onChange={setRange} />
      </div>

      <div className="over">
        <section className="hero" aria-label="Strength">
          {report.pct === null ? (
            <><div className="big">{report.lifts.length === 0 ? 'Quiet' : 'Early days'}</div><p className="say">{report.lifts.length === 0 ? `Nothing trained ${since}.` : 'Do an exercise twice and your strength starts to show here.'}</p></>
          ) : (
            <>
              <div className="big">{flat ? 'Holding' : `${Math.abs(Math.round(report.pct))}%`}<small>{flat ? 'steady' : report.pct > 0 ? 'stronger' : 'down'}</small></div>
              <p className="say">Across {plural(report.compared, 'exercise')} {since}</p>
              <div className="chart">{points.length > 1 && <LineChart zero points={points} axis={axisPct} label={`Change in strength ${since}: ${pctText(report.pct)}`} />}</div>
            </>
          )}
        </section>

        <section className="panel map">
          <h2>Worked in the last 7 days</h2>
          <Bodies on={zone} heat={z => heatOf(loadOf(worked.get(z)))} onMuscle={setZone} onPick={z => go('lifts', `part:${ZONE_PART[z] ?? 'legs'}`)} />
          <div className="read" aria-live="polite">
            {zone ? <><b>{ZONE_NAMES[zone]}</b>{read?.main ? plural(read.main, 'set') : read?.helped ? '' : read?.last ? `Last trained ${ago(read.last, now)}` : 'Not trained yet'}{read && read.helped > 0 && <>{read.main > 0 ? ', and helped' : 'Helped'} in {plural(read.helped, 'set')}<span>{read.helpedIn.join(', ')}</span></>}</> : <span className="soft">Point at a muscle to see its sets</span>}
          </div>
          <div className="scale">None{[0, 1, 2, 3, 4].map(h => <i key={h} style={{ background: `var(--h${h})` }} />)}12 sets or more</div>
        </section>
      </div>

      {sets.length > 0 && (
        <section className="panel sets7" onPointerLeave={() => setZone(null)}>
          <div className="line">
            <h2>Sets by muscle in the last 7 days</h2>
            <div className="works"><span><i style={{ background: 'var(--heat)' }} />Main muscle</span><span><i style={{ background: 'var(--helps)' }} />Helping</span></div>
          </div>
          <div className="rows" style={{ gridTemplateRows: `repeat(${Math.ceil(sets.length / 2)}, auto)` }}>
            {sets.map(([z, w]) => (
              <button key={z} className="gain" title={w.helped ? `Helped in ${w.helpedIn.join(', ')}` : undefined} onPointerEnter={() => setZone(z)} onFocus={() => setZone(z)} onClick={() => go('lifts', `part:${ZONE_PART[z] ?? 'legs'}`)}>
                <span>{ZONE_NAMES[z]}</span>
                <span className="track"><i style={{ left: 0, width: `${(w.main / most) * 100}%` }} />{w.helped > 0 && <i className="helps" style={{ left: `${(w.main / most) * 100}%`, width: `${(w.helped / most) * 100}%` }} />}</span>
                <span className="num">{w.main}{w.helped > 0 && <small> + {w.helped}</small>}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="trio">
        <section className="panel">
          <h2>This week</h2>
          <div className="week">
            {week.map(d => {
              const did = workoutsOn(workouts, d).length > 0;
              const plan = !did && startOfDay(d) >= startOfDay(now) && planFor(d, templates, saved.PLAN ?? {});
              const today = startOfDay(d).getTime() === startOfDay(now).getTime();
              return <div key={d.getTime()} className={`${did ? 'done' : plan ? 'plan' : ''} ${today ? 'now' : ''}`} title={did ? workoutsOn(workouts, d).map(w => w.name).join(', ') : plan ? `Planned: ${plan.name}` : undefined}>{DAYS[d.getDay()]}<i>{did && <Check size={16} strokeWidth={3} aria-label="Trained" />}</i></div>;
            })}
          </div>
          <p className="foot">{done >= goal ? `${plural(done, 'session')}, goal of ${goal} met` : `${done} of ${goal} sessions`}{next && `. Next is ${next.t!.name}${startOfDay(next.d).getTime() === startOfDay(now).getTime() ? ' today' : ` on ${next.d.toLocaleDateString('en-GB', { weekday: 'long' })}`}`}</p>
        </section>

        <section className="panel">
          <h2>Next to beat</h2>
          {target ? (
            <>
              <div className="beat">{targetText(target, unit).split(' × ')[0]}{target.weight !== null && <small> × {target.reps}</small>}</div>
              <button className="link" style={{ marginTop: 6, justifySelf: 'start', alignSelf: 'flex-start' }} onClick={() => go('lifts', target.lift.exerciseId)}>{target.lift.name}</button>
              <p className="foot">{targetGap(target, unit)}</p>
            </>
          ) : <p className="soft">Do a weighted exercise twice and the next best to aim for shows here.</p>}
        </section>

        {last && (
          <section className="panel">
            <h2>Last workout</h2>
            <div className="last">
              {last.exercises.map(e => ({ e, top: e.sets.filter(s => s.completed && !s.isWarmup).sort((a, b) => b.weight - a.weight || b.reps - a.reps)[0] })).filter(x => x.top).slice(0, 4).map(({ e, top }) => {
                const t = setText(top);
                return <div key={e.id}><span>{e.exercise.name}</span><span className="num">{t.main}{top.weight ? ` ${unit}` : ''} {t.rest}</span></div>;
              })}
            </div>
            <p className="foot"><button className="link" onClick={() => go('history', last.id)}>{last.name}</button>, {ago(Date.parse(last.startTime), now)}, {plural(Math.round(last.duration), 'minute')}{newBests > 0 && `, ${plural(newBests, 'new best')}`}</p>
          </section>
        )}
      </div>

      <section className="panel year">
        <div className="line"><h2>{plural(inYear, 'training day')} in the last year</h2><div className="scale" style={{ margin: 0 }}>Fewer sets{[1, 2, 3, 4].map(h => <i key={h} style={{ background: `var(--h${h})` }} />)}More</div></div>
        <YearMap cells={cells} startOfWeek={startOfWeek} onPick={id => go('history', id)} />
      </section>

      <div className="duo">
        <section className="panel">
          <div className="line"><h2>Strength by body part</h2></div>
          {report.parts.map(p => {
            const share = p.pct === null || isLevel(p.pct) ? 0 : (Math.abs(p.pct) / biggest) * 100;
            return (
              <button key={p.part} className="gain" onClick={() => go('lifts', `part:${p.part}`)}>
                <span>{PART_LABELS[p.part]}</span>
                <span className={`track ${p.pct !== null && p.pct < 0 ? 'down' : ''}`}><i style={{ left: 0, width: `${share}%`, borderRadius: '0 4px 4px 0' }} /></span>
                <span className="num">{p.pct === null ? <span className="soft">soon</span> : pctText(p.pct)}</span>
              </button>
            );
          })}
        </section>
        <section className="panel">
          <div className="line"><h2>Latest bests</h2></div>
          {bests.length === 0 && <p className="soft">Beat a lift you've done before and it shows here.</p>}
          {bests.map(({ l, s }) => (
            <button key={l.exerciseId} className="best" onClick={() => go('lifts', l.exerciseId)}>
              <span>{l.name}</span>
              <span className="num">{l.mode === 'reps' ? plural(sessionValue(l, s)!, 'rep') : `${neat(s.topWeight)} ${unit} × ${s.topReps}`}</span>
              <span className="when">{shortDate(s.time)}</span>
            </button>
          ))}
        </section>
      </div>
    </div></div>
  );
}
