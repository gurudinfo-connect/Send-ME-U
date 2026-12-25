import { useState } from 'react';
import { AppHeader, Button, ListSkeleton, ErrorState, useAsync } from '../components/ui';
import { api, errMsg } from '../services/api';
import { useUI } from '../store';
import { timeAgo } from './relations';

export default function ParentalControls() {
  const notify = useUI((s) => s.notify);
  const links = useAsync(() => api.parental(), []);
  const [code, setCode] = useState('');
  const [entry, setEntry] = useState('');
  const [agree, setAgree] = useState(false);
  const [child, setChild] = useState(null);
  const [views, setViews] = useState(null);
  const run = async (job) => { try { await job(); } catch (e) { notify(errMsg(e)); } };
  const reload = async () => links.setData(await api.parental());
  const watch = (c) => run(async () => { setChild(c); setViews(null); setViews(await api.childViews(c.id)); });
  const remove = (p) => window.confirm(`Disconnect ${p.fullName}? They will be notified.`) && run(async () => { await api.parentRemove(p.id); setChild(null); await reload(); });
  const row = (p, extra) => (
    <div className="pc-row" key={p.id}><span><b>{p.fullName}</b><small>@{p.username}</small></span>{extra}<button type="button" onClick={() => remove(p)}>Disconnect</button></div>
  );
  return (
    <div className="screen">
      <AppHeader back title="Parental controls" />
      <div className="scroll pc">
        {links.loading && <ListSkeleton n={2} />}
        {links.error && <ErrorState message={links.error} onRetry={links.reload} />}
        {!!links.data?.parents.length && <section className="pc-card">
          <h3>Who can see your reels</h3>
          <p>These people can see the reels you watched in the last 7 days. They cannot see your chats.</p>
          {links.data.parents.map((p) => row(p))}
        </section>}
        <section className="pc-card">
          <h3>I’m a parent</h3>
          <p>Create a code, then enter it on your child’s phone within 10 minutes.</p>
          {code && <output className="pc-code">{code}</output>}
          <Button onClick={() => run(async () => setCode((await api.parentCode()).code))}>{code ? 'Create new code' : 'Create code'}</Button>
          {links.data?.children.map((c) => row(c, <button type="button" onClick={() => watch(c)}>View reels</button>))}
          <button type="button" className="pc-link" onClick={() => run(reload)}>Refresh connections</button>
        </section>
        {child && <section className="pc-card">
          <h3>Reels {child.fullName} watched</h3>
          {!views && <ListSkeleton n={3} />}
          {views && !views.length && <p>Nothing watched since you connected.</p>}
          {views?.map((v) => <div className="pc-row" key={v.id}>{v.thumb && <img src={v.thumb} alt="" />}<span><b>{v.title}</b><small>{v.by}{v.channel ? ` in ${v.channel}` : ''}, {timeAgo(v.viewedAt)}</small></span></div>)}
        </section>}
        <section className="pc-card">
          <h3>Connect to my parent</h3>
          <label className="pc-agree"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> I agree that my parent can see which reels I watch.</label>
          <input className="pc-input" aria-label="Parent code" placeholder="8-character code" maxLength={8} value={entry} onChange={(e) => setEntry(e.target.value.toUpperCase())} />
          <Button disabled={!agree || entry.length !== 8} onClick={() => run(async () => { await api.parentJoin(entry); setEntry(''); setAgree(false); await reload(); notify('Connected'); })}>Connect</Button>
        </section>
      </div>
    </div>
  );
}
