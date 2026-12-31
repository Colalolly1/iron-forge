import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { BodyMeasurement } from '../../../../src/types';
import { generateId } from '../../../../src/utils/helpers';
import { dateKey } from '../../../../src/utils/plan';
import { longDate, periodFor, shortDate, weightSeries } from '../../../../src/utils/stats';
import { STATS_RANGES, StatsRange } from '../../../../src/utils/strength';
import { neat, useForge } from '../data';
import { Close, Empty, Seg, Sheet } from '../bits';
import { LineChart } from '../charts';
import { NumberBox } from './plan';

type Size = Exclude<keyof BodyMeasurement, 'id' | 'date' | 'notes'>;
const SIZES: [Size, string][] = [['weight', 'Weight'], ['bodyFat', 'Body fat'], ['waist', 'Waist'], ['chest', 'Chest'], ['hips', 'Hips'], ['neck', 'Neck'], ['bicepLeft', 'Left arm'], ['bicepRight', 'Right arm'], ['thighLeft', 'Left thigh'], ['thighRight', 'Right thigh'], ['calfLeft', 'Left calf'], ['calfRight', 'Right calf']];

export function Body() {
  const { saved, workouts, unit, profile, now } = useForge();
  const [range, setRange] = useState<StatsRange>('all');
  const [edit, setEdit] = useState<BodyMeasurement | 'new' | null>(null);
  const tape = profile.measurementUnit ?? 'cm';
  const all = useMemo(() => [...(saved.MEASUREMENTS ?? [])].filter(m => !isNaN(Date.parse(m.date))).sort((a, b) => Date.parse(b.date) - Date.parse(a.date)), [saved.MEASUREMENTS]);
  const weights = useMemo(() => {
    const p = periodFor(range, workouts, now);
    return weightSeries(saved.MEASUREMENTS ?? []).filter(w => range === 'all' || w.time >= p.start.getTime());
  }, [saved.MEASUREMENTS, range, workouts, now]);
  const points = useMemo(() => weights.map(w => ({ t: w.time, v: w.weight, title: `${neat(w.weight)} ${unit}`, note: longDate(w.time) })), [weights, unit]);
  const change = weights.length > 1 ? weights[weights.length - 1].weight - weights[0].weight : null;
  const used = SIZES.filter(([k]) => all.some(m => typeof m[k] === 'number'));
  const inUnit = (k: Size) => (k === 'weight' ? unit : k === 'bodyFat' ? '%' : tape);
  return (
    <div className="page"><div className="wide" style={{ maxWidth: 1080 }}>
      <div className="head"><h1>Body</h1><button className="btn hot" onClick={() => setEdit('new')}><Plus size={17} />Add a measurement</button></div>
      {all.length === 0 ? <Empty title="No measurements yet">Weigh in here or on your phone and it shows on both.</Empty> : (
        <>
          <section className="panel" style={{ marginBottom: 26 }}>
            <div className="title" style={{ alignItems: 'center', marginBottom: 12 }}>
              <div><h2>Body weight</h2><p className="soft">{weights.length === 0 ? 'No weigh-ins in this stretch' : `${neat(weights[weights.length - 1].weight)} ${unit}${change !== null ? `, ${Math.abs(change) < 0.05 ? 'no change' : `${change > 0 ? 'up' : 'down'} ${neat(Math.abs(Math.round(change * 10) / 10))}`} since ${shortDate(weights[0].time, true)}` : ''}`}</p></div>
              <Seg label="How far back" options={STATS_RANGES} value={range} onChange={setRange} />
            </div>
            <div style={{ height: 280 }}>{points.length > 0 && <LineChart dots points={points} axis={neat} label="Body weight" />}</div>
          </section>
          <table>
            <thead><tr><th>Date</th>{used.map(([k, l]) => <th key={k} className="r">{l}, {inUnit(k)}</th>)}</tr></thead>
            <tbody>{all.map(m => <tr key={m.id}><td className="num"><button className="link" onClick={() => setEdit(m)}>{shortDate(m.date, true)}</button></td>{used.map(([k]) => <td key={k} className="num r">{typeof m[k] === 'number' ? neat(m[k] as number) : ''}</td>)}</tr>)}</tbody>
          </table>
        </>
      )}
      {edit && <EditSizes m={edit === 'new' ? null : edit} inUnit={inUnit} onClose={() => setEdit(null)} />}
    </div></div>
  );
}

function EditSizes({ m, inUnit, onClose }: { m: BodyMeasurement | null; inUnit: (k: Size) => string; onClose: () => void }) {
  const { save } = useForge();
  const [day, setDay] = useState(dateKey(m ? new Date(m.date) : new Date()));
  const [v, setV] = useState<Partial<Record<Size, number>>>(() => Object.fromEntries(SIZES.flatMap(([k]) => (typeof m?.[k] === 'number' ? [[k, m[k]]] : []))));
  const some = Object.values(v).some(n => typeof n === 'number' && n > 0);
  const keep = async () => {
    const was = m ? new Date(m.date) : new Date();
    const [y, mo, d] = day.split('-').map(Number);
    const at = new Date(y, mo - 1, d, was.getHours(), was.getMinutes(), was.getSeconds());
    const next: BodyMeasurement = { id: m?.id ?? generateId(), date: at.toISOString(), ...(m?.notes ? { notes: m.notes } : {}), ...Object.fromEntries(Object.entries(v).filter(([, n]) => typeof n === 'number' && n > 0)) };
    await save([[`measurement/${next.id}`, next]], 'Measurement saved');
    onClose();
  };
  return (
    <Sheet label="Measurement" className="edit" onClose={onClose}>
      <div className="title" style={{ marginBottom: 16 }}><h1>{m ? 'Edit measurement' : 'New measurement'}</h1><Close onClick={onClose} /></div>
      <label style={{ width: 170 }}>Date<input className="field" type="date" value={day} max={dateKey(new Date())} onChange={e => e.target.value && setDay(e.target.value)} /></label>
      <div className="tape">{SIZES.map(([k, l]) => <label key={k}>{l}, {inUnit(k)}<NumberBox label={l} value={v[k]} onChange={n => setV(x => ({ ...x, [k]: n }))} /></label>)}</div>
      <div className="end">
        {m && <button className="btn plain" style={{ marginRight: 'auto', marginLeft: -10 }} onClick={() => { save([[`measurement/${m.id}`, null]], 'Measurement deleted'); onClose(); }}><Trash2 size={16} />Delete</button>}
        <button className="btn" onClick={onClose}>Cancel</button><button className="btn hot" disabled={!some} onClick={keep}>Save</button>
      </div>
    </Sheet>
  );
}
