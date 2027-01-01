import { ReactNode, useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export function Seg<T extends string>({ options, value, onChange, label }: { options: { key: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(o => <button key={o.key} aria-pressed={o.key === value} onClick={() => onChange(o.key)}>{o.label}</button>)}
    </div>
  );
}

/** A page over the page. Escape, the cross and a click outside all close it. */
export function Sheet({ onClose, className = 'sheet', label, children }: { onClose: () => void; className?: string; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} aria-label={label} onClose={onClose} onMouseDown={e => { if (e.target === ref.current) ref.current?.close(); }}>
      <div className={className}>{children}</div>
    </dialog>
  );
}

export const Close = ({ onClick }: { onClick: () => void }) => <button className="btn icon" aria-label="Close" onClick={onClick}><X size={18} /></button>;

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button role="switch" aria-checked={on} aria-label={label} className="switch" onClick={() => onChange(!on)} />;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="empty"><b>{title}</b>{children}</div>;
}

/** A weight plate, heating up from one side. */
export function Mark() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id="mark-heat" x1="4" y1="28" x2="27" y2="5" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#59666d" /><stop offset=".42" stopColor="#8c3322" /><stop offset=".72" stopColor="#ee6a24" /><stop offset="1" stopColor="#ffc56b" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="11.2" fill="none" stroke="url(#mark-heat)" strokeWidth="7.2" />
      <circle cx="16" cy="16" r="2.7" fill="url(#mark-heat)" />
    </svg>
  );
}
