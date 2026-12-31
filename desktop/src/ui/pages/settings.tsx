import { useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';
import type { Status } from '../../api';
import { agoShort, forge, plural, useForge } from '../data';
import { Close, Mark, Seg, Sheet, Switch } from '../bits';

/** The code, and what to do with it. Shown for as long as it is open, and shut when a phone is linked. */
export function LinkSteps({ status }: { status: Status }) {
  useEffect(() => { forge.openLinking(); return () => { forge.closeLinking(); }; }, []);
  const c = status.code?.code;
  return (
    <>
      {status.trouble ? <p style={{ margin: '18px 0' }}>{status.trouble}</p> : <div className="code" aria-label={c ? `Code ${c}` : undefined}><span>{c?.slice(0, 3) ?? '···'}</span><span>{c?.slice(3) ?? '···'}</span></div>}
      <p className="soft" style={{ marginBottom: 22 }}>Waiting for your phone. You only do this once.</p>
      <ol className="how">
        <li><span>If Windows asks about letting Iron Forge through, choose <b>Allow</b>. Without that your phone can't reach it.</span></li>
        <li><span>Put your phone on the same Wi-Fi as this PC.</span></li>
        <li><span>On the phone, open <b>Profile</b>, scroll down to <b>Link to your PC</b> and type the code.</span></li>
      </ol>
      <p className="soft copy" style={{ marginTop: 20, fontSize: 13, maxWidth: '58ch' }}>Phone can't find this PC? Check that your home Wi-Fi is set to Private network in Windows Settings{status.addresses[0] && `, or type this address on the phone: ${status.addresses.slice(0, 2).join(' or ')}`}.</p>
    </>
  );
}

export function Welcome({ status }: { status: Status }) {
  const [link, setLink] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  return (
    <div className="page"><div className="setup">
      <div>
        {link ? <><h1>Type this into your phone</h1><LinkSteps status={status} /></> : (
          <>
            <h1>Everything you've lifted, on a bigger screen</h1>
            <p className="lead">Link your phone and your workouts fill this up by themselves. From then on, whatever you do on one shows on the other.</p>
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn hot" onClick={() => setLink(true)}><Smartphone size={17} />Link phone</button>
              <button className="btn" onClick={() => forge.importBackup().catch((e: Error) => setSaid(e.message.replace(/^.*Error: /, '')))}>Open a backup file</button>
            </div>
            {said && <p style={{ marginTop: 14 }}>{said}</p>}
          </>
        )}
      </div>
      <div style={{ display: 'grid', placeItems: 'center' }}><div style={{ width: 280 }}><Mark /></div></div>
    </div></div>
  );
}

export function Settings() {
  const { status, saved, profile, save, say, at } = useForge();
  const [link, setLink] = useState(at.id === 'link');
  const phone = status.phones[0];
  useEffect(() => { if (link && phone && Date.now() - phone.linkedAt < 60000) { setLink(false); say({ text: `Linked to ${phone.name}` }); } }, [status]);
  const s = status.settings;
  const tryIt = async (job: () => Promise<string | null | undefined>) => { try { const t = await job(); if (t) say({ text: t }); } catch (e: any) { say({ text: String(e.message).replace(/^.*Error: /, '') }); } };
  return (
    <div className="page"><div className="wide" style={{ maxWidth: 760 }}>
      <div className="head"><h1>Settings</h1></div>
      <div className="set-list">
        <section className="panel">
          <h2>Phone</h2>
          {status.phones.map(p => (
            <div key={p.id} className="opt"><div><b>{p.name}</b><p>{agoShort(p.lastSync)}</p></div><button className="btn small" onClick={() => tryIt(async () => { await forge.forgetPhone(p.id); return `${p.name} is unlinked. Your workouts stay on both.`; })}>Unlink</button></div>
          ))}
          {status.trouble && <p style={{ padding: '4px 0 12px' }}>{status.trouble}</p>}
          <div className="opt"><div><b>{phone ? 'Link another phone' : 'Link your phone'}</b><p>They sync by themselves whenever both are on your home Wi-Fi.</p></div><button className={`btn small ${phone ? '' : 'hot'}`} onClick={() => setLink(true)}>Show the code</button></div>
          <div className="opt"><div><b>Keep syncing with the window closed</b><p>Iron Forge starts with Windows and runs quietly, so your phone always finds it.</p></div><Switch label="Keep syncing with the window closed" on={s.background} onChange={v => forge.saveSettings({ background: v })} /></div>
        </section>

        <section className="panel">
          <h2>Claude</h2>
          <div className="opt"><div><b>Let Claude see your training</b><p>Adds Iron Forge to the Claude app on this PC, so you can ask about your workouts there. It can look but not change anything. What it looks up is sent to Claude to answer you.</p></div>
            <button className="btn small" disabled={status.claude === 'missing'} onClick={() => tryIt(async () => { const r = await forge.addToClaude(); return r.ok ? 'Opened in Claude. Choose Install there.' : r.why; })}>Add to Claude</button></div>
        </section>

        <section className="panel">
          <h2>Look and goals</h2>
          <div className="opt"><div><b>Colours</b></div><Seg label="Colours" options={[{ key: 'system', label: 'Like Windows' }, { key: 'dark', label: 'Dark' }, { key: 'light', label: 'Light' }]} value={s.theme} onChange={theme => forge.saveSettings({ theme })} /></div>
          <div className="opt"><div><b>Sessions a week</b><p>Changes it on your phone too.</p></div><Seg label="Sessions a week" options={['1', '2', '3', '4', '5', '6', '7'].map(k => ({ key: k, label: k }))} value={String(profile.weeklyGoal ?? 3)} onChange={k => save([['setting/weeklyGoal', Number(k)]])} /></div>
        </section>

        <section className="panel">
          <h2>Your data</h2>
          <div className="opt"><div><b>Backups</b><p>A copy is kept here for each day you train, for 30 days. {plural((saved.WORKOUTS ?? []).length, 'workout')} saved.</p></div><button className="btn small" onClick={() => forge.showFiles()}>Show the files</button></div>
          <div className="opt"><div><b>Save a backup somewhere else</b><p>One file with everything. Your phone can read it too.</p></div><button className="btn small" onClick={() => tryIt(async () => ((await forge.saveBackup()) ? 'Backup saved' : null))}>Save</button></div>
          <div className="opt"><div><b>Bring in a backup from your phone</b><p>Adds what's in the file. Nothing here is removed.</p></div><button className="btn small" onClick={() => tryIt(async () => { const r = await forge.importBackup(); return r && `Added ${plural(r.workouts, 'workout')}`; })}>Open</button></div>
        </section>
        <p className="soft" style={{ fontSize: 13 }}>Iron Forge {status.version} on {status.pcName}</p>
      </div>
      {link && <Sheet label="Link phone" className="edit" onClose={() => setLink(false)}><div className="title"><h1>Type this into your phone</h1><Close onClick={() => setLink(false)} /></div><LinkSteps status={status} /></Sheet>}
    </div></div>
  );
}
