import { useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Check, GripVertical, Plus, Trash2, X } from 'lucide-react';
import { getAllExercises, MUSCLE_GROUP_LABELS } from '../../../../src/data/exercises';
import type { BodyPart, BodyPartTarget, WorkoutTemplate } from '../../../../src/types';
import { BODY_PART_LABELS, BODY_PARTS, muscleOf, slotSets, templateMuscles } from '../../../../src/utils/bodyParts';
import { generateId } from '../../../../src/utils/helpers';
import { DAY_LETTERS, DAY_NAMES, dateKey, planFor, REST, sameDay, weekDates, workoutsOn } from '../../../../src/utils/plan';
import { addDays, shortDate, startOfDay } from '../../../../src/utils/stats';
import { templateLine } from '../../../../src/utils/startTemplate';
import type { RecordKey } from '../../api';
import { nameOf, useForge } from '../data';
import { Close, Empty, Seg, Sheet } from '../bits';

const line = (t: WorkoutTemplate) => templateLine(t).replace(/ · /g, ', ');

export function PlanPage() {
  const { templates, saved, workouts, now, startOfWeek, save, go } = useForge();
  const [shift, setShift] = useState(0);
  const [day, setDay] = useState<Date | null>(null);
  const [edit, setEdit] = useState<WorkoutTemplate | 'new' | null>(null);
  const plan = saved.PLAN ?? {};
  const week = weekDates(startOfWeek, addDays(now, shift * 7));
  const order = Array.from({ length: 7 }, (_, i) => (i + startOfWeek) % 7);
  const title = shift === 0 ? 'This week' : shift === 1 ? 'Next week' : shift === -1 ? 'Last week' : `${shortDate(week[0])} to ${shortDate(week[6])}`;

  const choose = async (d: Date, t: WorkoutTemplate | null, everyWeek: boolean) => {
    setDay(null);
    const said = `${everyWeek ? `Every ${DAY_NAMES[d.getDay()]}` : d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })}: ${t ? t.name : 'rest'}`;
    if (!everyWeek) return save([[`plan/${dateKey(d)}`, t ? t.id : REST]], said);
    // The same rule as the phone: one template to a weekday, and no one-off left in its way.
    const dow = d.getDay();
    const changes: [RecordKey, unknown][] = templates.flatMap((x): [RecordKey, unknown][] => {
      const has = (x.days ?? []).includes(dow), wants = x.id === t?.id;
      return has === wants ? [] : [[`template/${x.id}`, { ...x, days: wants ? [...(x.days ?? []), dow] : x.days!.filter(n => n !== dow) }]];
    });
    return save([...changes, [`plan/${dateKey(d)}`, null]], said);
  };

  return (
    <div className="page"><div className="wide">
      <div className="head">
        <h1>{title}</h1>
        <div style={{ display: 'flex', gap: 4 }}>
          {shift !== 0 && <button className="btn plain small" onClick={() => setShift(0)}>Back to this week</button>}
          <button className="btn icon" aria-label="Week before" onClick={() => setShift(s => s - 1)}><ChevronLeft size={19} /></button>
          <button className="btn icon" aria-label="Week after" onClick={() => setShift(s => s + 1)}><ChevronRight size={19} /></button>
        </div>
      </div>
      <div className="days">
        {week.map(d => {
          const did = workoutsOn(workouts, d);
          const past = startOfDay(d) < startOfDay(now);
          const t = planFor(d, templates, plan);
          const label = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' });
          return (
            <button key={d.getTime()} className={`day ${did.length || (t && !past) ? '' : 'rest'} ${sameDay(d, now) ? 'now' : ''}`} onClick={() => (did.length ? go('history', did[did.length - 1].id) : setDay(d))}>
              <span>{label}</span>
              <b>{did.length ? did.map(w => w.name).join(', ') : t ? t.name : ''}</b>
              <small>{did.length ? <><Check size={14} /> Done</> : t ? (past ? 'Planned, not done' : plan[dateKey(d)] ? 'This day only' : '') : past ? '' : 'Rest'}</small>
            </button>
          );
        })}
      </div>

      <div className="head" style={{ marginBottom: 14 }}>
        <h1>Templates</h1>
        <button className="btn hot" onClick={() => setEdit('new')}><Plus size={17} />New template</button>
      </div>
      {templates.length === 0 && <Empty title="No templates yet">Make one here and it's on your phone the next time they sync.</Empty>}
      <div className="plans">
        {templates.map(t => (
          <button key={t.id} className="tpl" onClick={() => setEdit(t)}>
            <b>{t.name}</b>
            <p>{line(t) || t.description}</p>
            <span className="on">{order.map(d => <span key={d} className="dot" data-on={(t.days ?? []).includes(d)} title={(t.days ?? []).includes(d) ? `Every ${DAY_NAMES[d]}` : undefined}>{DAY_LETTERS[d]}</span>)}</span>
          </button>
        ))}
      </div>

      {day && <PickDay day={day} onClose={() => setDay(null)} onChoose={choose} />}
      {edit && <Edit t={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </div></div>
  );
}

function PickDay({ day, onClose, onChoose }: { day: Date; onClose: () => void; onChoose: (d: Date, t: WorkoutTemplate | null, everyWeek: boolean) => void }) {
  const { templates, saved } = useForge();
  const [every, setEvery] = useState<'once' | 'every'>('once');
  const now = planFor(day, templates, saved.PLAN ?? {});
  return (
    <Sheet label="Plan this day" className="edit" onClose={onClose}>
      <div className="title" style={{ marginBottom: 16 }}><h1>{day.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</h1><Close onClick={onClose} /></div>
      <Seg label="How often" options={[{ key: 'once', label: 'Just this day' }, { key: 'every', label: `Every ${DAY_NAMES[day.getDay()]}` }]} value={every} onChange={setEvery} />
      <div style={{ display: 'grid', gap: 2, margin: '14px -10px 0' }}>
        {[...templates, null].map(t => (
          <button key={t?.id ?? 'rest'} className="row" aria-current={(now?.id ?? null) === (t?.id ?? null)} onClick={() => onChoose(day, t, every === 'every')}>
            <b>{t ? t.name : 'Rest'}</b><span className="num">{(now?.id ?? null) === (t?.id ?? null) && <Check size={16} />}</span>
            {t && <span>{line(t)}</span>}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

type Entry = WorkoutTemplate['exercises'][number] & { key: string };
const whole = (s: string, most: number): number | undefined => { const n = Math.round(Number(s)); return s.trim() && Number.isFinite(n) ? Math.min(most, Math.max(0, n)) : undefined; };
const amount = (s: string): number | undefined => { const n = Number(s.replace(',', '.')); return s.trim() && Number.isFinite(n) ? n : undefined; };

function Edit({ t, onClose }: { t: WorkoutTemplate | null; onClose: () => void }) {
  const { save, startOfWeek, templates, saved, unit } = useForge();
  const [name, setName] = useState(t?.name ?? '');
  const [kind, setKind] = useState<'fixed' | 'targets'>(t?.kind ?? 'fixed');
  const [days, setDays] = useState<number[]>(t?.days ?? []);
  const [list, setList] = useState<Entry[]>(() => [...(t?.exercises ?? [])].sort((a, b) => a.order - b.order).map(e => ({ ...e, key: generateId() })));
  const [targets, setTargets] = useState<BodyPartTarget[]>(t?.targets ?? []);
  const [q, setQ] = useState('');
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const order = Array.from({ length: 7 }, (_, i) => (i + startOfWeek) % 7);

  const found = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return getAllExercises().map(e => ({ e, n: e.name.toLowerCase() })).filter(x => words.every(w => x.n.includes(w)))
      .sort((a, b) => Number(!a.n.startsWith(words[0])) - Number(!b.n.startsWith(words[0])) || a.n.length - b.n.length).slice(0, 30).map(x => x.e);
  }, [q]);
  const set = (i: number, c: Partial<Entry>) => setList(l => l.map((e, k) => (k === i ? { ...e, ...c } : e)));
  const setT = (i: number, c: Partial<BodyPartTarget>) => setTargets(l => l.map((e, k) => (k === i ? { ...e, ...c } : e)));
  const add = (exerciseId: string) => { setList(l => [...l, { exerciseId, sets: 3, order: l.length, key: generateId() }]); setQ(''); search.current?.focus(); };
  const move = (from: number, to: number) => setList(l => { const c = [...l]; const [x] = c.splice(from, 1); c.splice(to > from ? to - 1 : to, 0, x); return c; });

  const ready = name.trim() && (kind === 'fixed' ? list.length > 0 : targets.length > 0);
  const keep = async () => {
    const exercises = kind === 'fixed' ? list.map(({ key, ...e }, i) => ({ ...e, sets: Math.max(1, e.sets || 1), order: i })) : [];
    const goals = kind === 'targets' ? targets.map(x => {
      const n = Math.max(1, x.exercises), sets = Math.max(1, x.sets);
      // Sets that differ from one exercise to the next are set on the phone; they stay as long as they still fit.
      const per = x.setsPer?.length === n && x.setsPer[0] === sets ? { setsPer: x.setsPer } : {};
      return { part: x.part, exercises: n, sets, ...per, ...(x.reps?.trim() ? { reps: x.reps.trim() } : {}) };
    }) : undefined;
    const next: WorkoutTemplate = {
      ...t, id: t?.id ?? generateId(), name: name.trim(), kind, exercises, targets: goals, days,
      muscleGroups: templateMuscles({ kind, exercises, targets: goals }),
      estimatedDuration: (kind === 'targets' ? goals!.reduce((n, x) => n + x.exercises, 0) : exercises.length) * 8,
      timesUsed: t?.timesUsed ?? 0, createdAt: t?.createdAt ?? new Date().toISOString(), isCustom: true,
    };
    // One template to a weekday, as on the phone.
    const others = templates.filter(x => x.id !== next.id && (x.days ?? []).some(d => days.includes(d))).map((x): [RecordKey, unknown] => [`template/${x.id}`, { ...x, days: x.days!.filter(d => !days.includes(d)) }]);
    await save([[`template/${next.id}`, next], ...others], t ? `Saved ${next.name}` : `Added ${next.name}`);
    onClose();
  };
  const remove = async () => {
    const booked = Object.entries(saved.PLAN ?? {}).filter(([, id]) => id === t!.id).map(([d]): [RecordKey, unknown] => [`plan/${d}`, null]);
    await save([[`template/${t!.id}`, null], ...booked], `Deleted ${t!.name}`);
    onClose();
  };

  return (
    <Sheet label={t ? `Edit ${t.name}` : 'New template'} className="edit" onClose={onClose}>
      <div className="title" style={{ marginBottom: 16 }}><h1>{t ? 'Edit template' : 'New template'}</h1><Close onClick={onClose} /></div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 18, alignItems: 'end' }}>
        <label>Name<input className="field" value={name} autoFocus={!t} placeholder="Push day" onChange={e => setName(e.target.value)} /></label>
        <Seg label="Kind of template" options={[{ key: 'fixed', label: 'Set exercises' }, { key: 'targets', label: 'Choose on the day' }]} value={kind} onChange={setKind} />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 14 }}>
        <span className="soft" style={{ marginRight: 8, fontSize: 13, fontWeight: 600 }}>Every</span>
        {order.map(d => <button key={d} className="dot" data-on={days.includes(d)} aria-pressed={days.includes(d)} aria-label={DAY_NAMES[d]} onClick={() => setDays(x => (x.includes(d) ? x.filter(n => n !== d) : [...x, d]))}>{DAY_LETTERS[d]}</button>)}
      </div>

      {kind === 'fixed' ? (
        <>
          <div className="lifts">
            {list.length > 0 && <div className="lift heads"><span /><span>Exercise</span><span>Sets</span><span>Reps</span><span>{unit}</span><span /></div>}
            {list.map((e, i) => (
              <div
                key={e.key} className={`lift ${drag?.over === i ? 'over' : ''}`}
                onDragOver={ev => { if (drag) { ev.preventDefault(); if (drag.over !== i) setDrag({ ...drag, over: i }); } }}
                onDrop={ev => { ev.preventDefault(); if (drag) move(drag.from, i); setDrag(null); }}
              >
                <span
                  className="grip" draggable role="button" tabIndex={0} aria-label={`Move ${nameOf(e.exerciseId)}. Use the up and down arrows.`}
                  onDragStart={ev => { ev.dataTransfer.effectAllowed = 'move'; setDrag({ from: i, over: i }); }} onDragEnd={() => setDrag(null)}
                  onKeyDown={ev => { if (ev.key === 'ArrowUp' && i > 0) move(i, i - 1); else if (ev.key === 'ArrowDown' && i < list.length - 1) move(i, i + 2); else return; ev.preventDefault(); }}
                ><GripVertical size={16} /></span>
                <span>{nameOf(e.exerciseId)}{e.supersetGroupId && <span className="soft">, superset</span>}</span>
                <input className="field" inputMode="numeric" aria-label="Sets" value={e.sets || ''} onChange={ev => set(i, { sets: whole(ev.target.value, 20) ?? 0 })} />
                <input className="field" inputMode="numeric" aria-label="Reps" value={e.targetReps ?? ''} onChange={ev => set(i, { targetReps: whole(ev.target.value, 999) })} />
                <NumberBox label="Weight" value={e.targetWeight} onChange={v => set(i, { targetWeight: v })} />
                <button className="btn icon" aria-label={`Take out ${nameOf(e.exerciseId)}`} onClick={() => setList(l => l.filter((_, k) => k !== i))}><X size={16} /></button>
              </div>
            ))}
          </div>
          <input ref={search} className="field" placeholder="Add an exercise" aria-label="Add an exercise" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && found[0]) { e.preventDefault(); add(found[0].id); } }} />
          {found.length > 0 && <div className="found">{found.map(e => <button key={e.id} onClick={() => add(e.id)}>{e.name}<span>{MUSCLE_GROUP_LABELS[muscleOf(e)]}</span></button>)}</div>}
        </>
      ) : (
        <>
          <p className="soft" style={{ marginTop: 14 }}>Say how much of each body part to do. You pick the exercises at the gym.</p>
          <div className="lifts">
            {targets.length > 0 && <div className="lift part heads"><span>Body part</span><span>Exercises</span><span>Sets each</span><span>Reps</span><span /></div>}
            {targets.map((x, i) => (
              <div key={i} className="lift part">
                <select className="field" aria-label="Body part" value={x.part} onChange={e => setT(i, { part: e.target.value as BodyPart })}>{BODY_PARTS.map(p => <option key={p} value={p}>{BODY_PART_LABELS[p]}</option>)}</select>
                <input className="field" inputMode="numeric" aria-label="Exercises" value={x.exercises || ''} onChange={e => setT(i, { exercises: whole(e.target.value, 10) ?? 0 })} />
                <input className="field" inputMode="numeric" aria-label="Sets each" value={x.sets || ''} title={x.setsPer ? `Now ${slotSets(x).join(' + ')}` : undefined} onChange={e => setT(i, { sets: whole(e.target.value, 20) ?? 0 })} />
                <input className="field" aria-label="Reps" placeholder="8-12" value={x.reps ?? ''} onChange={e => setT(i, { reps: e.target.value.slice(0, 9) })} />
                <button className="btn icon" aria-label={`Take out ${BODY_PART_LABELS[x.part]}`} onClick={() => setTargets(l => l.filter((_, k) => k !== i))}><X size={16} /></button>
              </div>
            ))}
          </div>
          <button className="btn small" onClick={() => setTargets(l => [...l, { part: BODY_PARTS.find(p => !l.some(x => x.part === p)) ?? 'chest', exercises: 1, sets: 3 }])}><Plus size={15} />Add a body part</button>
        </>
      )}
      <div className="end">
        {t && <button className="btn plain" style={{ marginRight: 'auto', marginLeft: -10 }} onClick={remove}><Trash2 size={16} />Delete</button>}
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn hot" disabled={!ready} onClick={keep}>Save</button>
      </div>
    </Sheet>
  );
}

/** Keeps "2." on the screen while 2.5 is being typed. */
export function NumberBox({ value, onChange, label, placeholder }: { value: number | undefined; onChange: (v: number | undefined) => void; label: string; placeholder?: string }) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  return <input className="field" inputMode="decimal" aria-label={label} placeholder={placeholder} value={text} onChange={e => { const s = e.target.value.replace(/[^\d.,-]/g, ''); setText(s); onChange(amount(s)); }} />;
}
