import { useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CalendarDays, Dumbbell, History as Clock, LayoutDashboard, PersonStanding, Ruler, Settings as Cog, Smartphone, X } from 'lucide-react';
import { agoShort, forge, ForgeProvider, Page, Toast, useSaved, Where } from './data';
import { Close, Mark, Sheet } from './bits';
import { Guide, guideFor } from './figure';
import { Overview } from './pages/overview';
import { History } from './pages/history';
import { Lifts } from './pages/lifts';
import { PlanPage } from './pages/plan';
import { Body } from './pages/body';
import { Guides } from './pages/guides';
import { Settings, Welcome } from './pages/settings';
import './style.css';

const PAGES: { page: Page; label: string; icon: typeof Clock }[] = [
  { page: 'overview', label: 'Overview', icon: LayoutDashboard },
  { page: 'history', label: 'History', icon: Clock },
  { page: 'lifts', label: 'Lifts', icon: Dumbbell },
  { page: 'plan', label: 'Plan', icon: CalendarDays },
  { page: 'body', label: 'Body', icon: Ruler },
  { page: 'guides', label: 'How to', icon: PersonStanding },
];

function App() {
  const { saved, status } = useSaved();
  const [trail, setTrail] = useState<Where[]>([{ page: 'overview' }]);
  const [toast, setToast] = useState<Toast | null>(null);
  const [guideId, setGuide] = useState<string | null>(null);
  const at = trail[trail.length - 1];
  const go = useCallback((page: Page, id?: string) => setTrail(t => [...t.slice(-40), { page, id }]), []);
  const say = useCallback((t: Toast | null) => setToast(t), []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.undo ? 8000 : 5000);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    // The way back that Windows and mice have: Alt and left, or the side button.
    const back = () => setTrail(t => (t.length > 1 ? t.slice(0, -1) : t));
    const key = (e: KeyboardEvent) => { if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); back(); } };
    const mouse = (e: MouseEvent) => { if (e.button === 3) { e.preventDefault(); back(); } };
    addEventListener('keydown', key); addEventListener('mouseup', mouse);
    return () => { removeEventListener('keydown', key); removeEventListener('mouseup', mouse); };
  }, []);
  const theme = status?.settings.theme ?? 'system';
  useEffect(() => {
    const q = matchMedia('(prefers-color-scheme: dark)');
    const paint = () => { document.documentElement.dataset.theme = theme === 'system' ? (q.matches ? 'dark' : 'light') : theme; };
    paint();
    q.addEventListener('change', paint);
    return () => q.removeEventListener('change', paint);
  }, [theme]);
  const guide = useMemo(() => (guideId ? guideFor(guideId) : null), [guideId]);

  if (!saved || !status) return null;
  const phone = status.phones[0];
  const empty = (saved.WORKOUTS ?? []).length === 0;
  const page = empty && ['overview', 'history', 'lifts'].includes(at.page) ? 'welcome' : at.page;
  return (
    <ForgeProvider saved={saved} status={status} at={at} go={go} guide={setGuide} say={say}>
      <div className="app">
        <nav className="nav" aria-label="Pages">
          <div className="brand"><Mark />Iron Forge</div>
          {PAGES.map(p => <button key={p.page} className="go" aria-current={at.page === p.page ? 'page' : undefined} onClick={() => go(p.page)}><p.icon size={18} />{p.label}</button>)}
          <div className="grow" />
          {phone && <button className="phone" onClick={() => go('settings')}><Smartphone size={18} /><b>{phone.name}</b><span>{agoShort(phone.lastSync)}</span></button>}
          <button className="go" aria-current={at.page === 'settings' ? 'page' : undefined} onClick={() => go('settings')}><Cog size={18} />Settings</button>
        </nav>
        <main className="main">
          <div className="bar" />
          {status.notice && <div style={{ padding: '0 36px' }}><div className="notice"><span>{status.notice}</span><button className="btn icon" aria-label="Dismiss" onClick={() => forge.dismissNotice()}><X size={17} /></button></div></div>}
          {page === 'welcome' ? <Welcome status={status} />
            : page === 'overview' ? <Overview /> : page === 'history' ? <History /> : page === 'lifts' ? <Lifts />
            : page === 'plan' ? <PlanPage /> : page === 'body' ? <Body /> : page === 'guides' ? <Guides /> : <Settings />}
        </main>
      </div>
      {guide && (
        <Sheet label={`How to do ${guide.exercise.name}`} onClose={() => setGuide(null)}>
          <div className="top"><h1>{guide.exercise.name}</h1><Close onClick={() => setGuide(null)} /></div>
          <Guide key={guideId} {...guide} />
        </Sheet>
      )}
      {toast && <div className="toast" role="status">{toast.text}{toast.undo && <button onClick={toast.undo}>Undo</button>}</div>}
    </ForgeProvider>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
