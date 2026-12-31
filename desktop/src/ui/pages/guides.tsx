import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { EXERCISES, EXERCISE_MAP, MUSCLE_GROUP_LABELS } from '../../../../src/data/exercises';
import { muscleOf } from '../../../../src/utils/bodyParts';
import { PART_LABELS, StrengthPart, strengthPartOf } from '../../../../src/utils/strength';
import { useForge } from '../data';
import { Empty } from '../bits';
import { Still } from '../figure';

let kept: { q: string; part: StrengthPart | null } = { q: '', part: null };

export function Guides() {
  const { guide, saved } = useForge();
  const [{ q, part }, setState] = useState(kept);
  const set = (c: Partial<typeof kept>) => { kept = { ...kept, ...c }; setState(kept); };
  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return EXERCISES.map(e => EXERCISE_MAP.get(e.id) ?? e).filter(e => (!part || strengthPartOf(e) === part) && words.every(w => e.name.toLowerCase().includes(w)));
  }, [q, part, saved.CUSTOM_EXERCISES]);
  return (
    <div className="page"><div className="wide">
      <div className="head"><h1>How to</h1><div className="search" style={{ width: 280 }}><Search size={16} /><input className="field find" placeholder="Exercise" aria-label="Search exercises" value={q} onChange={e => set({ q: e.target.value })} /></div></div>
      <div className="chips" style={{ marginBottom: 20 }}>
        <button className="chip" aria-pressed={!part} onClick={() => set({ part: null })}>All</button>
        {(Object.keys(PART_LABELS) as StrengthPart[]).map(p => <button key={p} className="chip" aria-pressed={part === p} onClick={() => set({ part: p })}>{PART_LABELS[p]}</button>)}
      </div>
      {shown.length === 0 && <Empty title="No exercise by that name" />}
      <div className="library">{shown.map(e => <button key={e.id} className="card" onClick={() => guide(e.id)}><Still id={e.id} exercise={e} /><b>{e.name}</b><span>{MUSCLE_GROUP_LABELS[muscleOf(e)]}</span></button>)}</div>
    </div></div>
  );
}
