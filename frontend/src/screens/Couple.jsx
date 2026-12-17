import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Image as Img, BookOpen, Target, Heart, ChevronRight, Plus, Trash2, Upload, Link2, Check, MapPin, X } from 'lucide-react';
import { Avatar, AppHeader, Button, TextField, Modal, Empty, ErrorState, ListSkeleton, Skeleton, useAsync, daysUntil, clearAsyncCache } from '../components/ui';
import { subscribeCouple } from '../services/socket';
import { api, errMsg } from '../services/api';
import { useAuth, useUI } from '../store';
import { sceneArt } from '../data/art';
import { CoupleCalendar } from './CoupleCalendar';

const dayDiff = (iso) => Math.max(0, Math.floor((Date.now() - new Date(iso)) / 86400000));

const CoupleArt = () => (
  <svg className="couple-art" viewBox="0 0 430 230" preserveAspectRatio="xMidYMax slice" aria-hidden>
    <defs>
      <linearGradient id="cs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9ddff" stopOpacity="0" /><stop offset=".55" stop-color="#c9b4ff" /><stop offset="1" stop-color="#ff9fcf" /></linearGradient>
      <linearGradient id="ch1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a5af0" /><stop offset="1" stop-color="#4b2fc0" /></linearGradient>
      <linearGradient id="ch2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a3fd6" /><stop offset="1" stop-color="#2d1b86" /></linearGradient>
    </defs>
    <rect width="430" height="230" fill="url(#cs)" />
    <circle cx="300" cy="86" r="30" fill="#fff" opacity=".55" />
    <path d="M0 150 L70 104 L130 142 L200 92 L280 148 L350 108 L430 150 V230 H0Z" fill="url(#ch1)" opacity=".75" />
    <path d="M0 184 C80 150 150 170 220 168 C300 166 360 150 430 178 V230 H0Z" fill="url(#ch2)" />
    <g fill="#1d1250">
      <circle cx="198" cy="148" r="11" /><path d="M180 186 c0-22 8-34 18-34 s18 12 18 34z" />
      <circle cx="226" cy="150" r="10" /><path d="M210 186 c0-20 7-31 16-31 s16 11 16 31z" />
    </g>
    <path d="M212 126c-4-6-12-2-9 5 2 4 9 8 9 8s7-4 9-8c3-7-5-11-9-5z" fill="#ff8a00" />
  </svg>
);

export function Couple() {
  const nav = useNavigate();
  const user = useAuth((s) => s.user);
  const c = useAsync(() => api.couple(), []);
  const notify = useUI((s) => s.notify);
  const rows = [
    ['Live Location', MapPin, '#e2ecff', '#2f6bff', '/private/couple/location'],
    ['Private Journal', BookOpen, '#e9e2ff', '#1236c9', '/private/couple/journal'],
    ['Shared Gallery', Img, '#e2ecff', '#2f6bff', '/private/couple/gallery'],
    ['Goals & Plans', Target, '#e9e2ff', '#1236c9', '/private/couple/goals'],
  ];
  return (
    <div className="screen" style={{ background: 'var(--grad-soft)' }}>
      <AppHeader back fallback="/private" title={<>Our Space <Heart size={18} color="#ff4d6d" fill="#ff4d6d" /></>} />
      <div className="scroll">
        {c.loading && <Skeleton h={220} />}
        {c.error && <ErrorState message={c.error} onRetry={c.reload} />}
        {c.data && (
          <>
            {c.data.partner && (<>
              <div className="couple-hero">
                <div className="center"><Avatar src={c.data.partner.avatar} size={92} /><div style={{ fontSize: 13.5, fontWeight: 400, marginTop: 6 }}>{c.data.partner.name}</div></div>
                <Heart size={30} color="#ff4d6d" fill="#ff4d6d" style={{ margin: '-24px -10px 0', zIndex: 2 }} />
                <div className="center"><Avatar src={user?.avatar} size={92} /><div style={{ fontSize: 13.5, fontWeight: 400, marginTop: 6 }}>{user?.name}</div></div>
              </div>
              <div className="together"><span className="muted" style={{ fontSize: 13 }}>Together for</span><b>{dayDiff(c.data.startDate)} Days</b>
                <span className="muted" style={{ fontSize: 12 }}>Anniversary in {daysUntil(c.data.anniversary)} days 🎉</span></div>
            </>)}
            <CoupleCalendar partner={c.data.partner} iAmHim={c.data.iAmHim !== false}
              onSwap={async () => { try { await api.setHim(c.data.iAmHim === false); c.reload(); } catch (e) { notify(errMsg(e)); } }} />
          </>
        )}
        {rows.map(([l, I, bg, fg, to]) => (
          <button key={l} className="menu-row" onClick={() => nav(to)}><span className="ic" style={{ background: bg, color: fg }}><I size={20} /></span><span className="grow">{l}</span><ChevronRight size={18} color="var(--muted)" /></button>
        ))}
        <button className="menu-row" onClick={() => nav('/private/couple/invite')}><span className="ic" style={{ background: '#ffe1ec', color: '#ff8a00' }}><Link2 size={20} /></span><span className="grow">{c.data?.partner ? 'Invitations & linking' : 'Invite a partner (optional)'}</span><ChevronRight size={18} color="var(--muted)" /></button>
        <CoupleArt />
      </div>
    </div>
  );
}

export function Journal() {
  const notify = useUI((s) => s.notify);
  const j = useAsync(() => api.journal(), []);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(''); const [body, setBody] = useState('');
  const save = async () => {
    if (!title.trim() || !body.trim()) return notify('Add a title and some words');
    try { const e = await api.addJournal({ title, body }); j.setData((d) => [e, ...d]); setOpen(false); setTitle(''); setBody(''); } catch (e) { notify(errMsg(e)); }
  };
  const del = async (id) => { try { await api.deleteJournal(id); j.setData((d) => d.filter((x) => x.id !== id)); } catch (e) { notify(errMsg(e)); } };
  return (
    <div className="screen">
      <AppHeader back fallback="/private/couple" title="Private Journal" right={<button className="icon-btn" aria-label="New entry" onClick={() => setOpen(true)}><Plus size={22} /></button>} />
      <div className="scroll">
        {j.loading && <ListSkeleton n={3} />}
        {j.error && <ErrorState message={j.error} onRetry={j.reload} />}
        {j.data?.length === 0 && <Empty icon={BookOpen} title="No entries yet" text="Write your first private note." />}
        {(j.data || []).map((e) => (
          <div key={e.id} className="card" style={{ padding: 14, marginBottom: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><b>{e.title}</b><button aria-label="Delete entry" onClick={() => del(e.id)}><Trash2 size={16} color="#ff4d6d" /></button></div>
            <p className="muted" style={{ margin: '4px 0 6px', fontSize: 13.5 }}>{e.body}</p><small className="muted">{e.date}</small>
          </div>
        ))}
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="New entry">
        <TextField placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
        <div className="field"><label className="input textarea-box"><textarea rows={5} placeholder="Write something…" value={body} onChange={(e) => setBody(e.target.value)} /></label></div>
        <Button onClick={save}>Save entry</Button>
      </Modal>
    </div>
  );
}

export function SharedGallery() {
  const notify = useUI((s) => s.notify);
  const me = useAuth((s) => s.user);
  const m = useAsync(() => api.media({ album: 'Couple' }), []);
  const f = useRef(null);
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState([]);     // ids chosen for deletion
  const [viewing, setViewing] = useState(null); // photo opened full-size
  const [confirm, setConfirm] = useState(null); // array of items waiting for "Delete?" confirmation
  const [busy, setBusy] = useState(false);

  const items = m.data || [];
  // only the person who uploaded a picture can delete it (the server enforces this too)
  const isMine = (x) => x.mine !== false && (x.ownerId == null || x.ownerId === me?.id || x.mine === true);

  const up = async (e) => { const file = e.target.files?.[0]; e.target.value = ''; if (!file) return; try { const r = await api.uploadMedia(file, 'Couple'); m.setData((d) => [r, ...d]); notify('Added to gallery'); } catch (er) { notify(errMsg(er)); } };

  const exitSelect = () => { setSelecting(false); setPicked([]); };
  const tapTile = (x) => {
    if (!selecting) return setViewing(x);
    if (!isMine(x)) return notify('Only the person who added this can delete it');
    setPicked((p) => (p.includes(x.id) ? p.filter((i) => i !== x.id) : [...p, x.id]));
  };

  const doDelete = async () => {
    const list = confirm || [];
    if (!list.length || busy) return;
    setBusy(true);
    const gone = [];
    for (const x of list) {
      try { await api.deleteMedia(x.id); gone.push(x.id); } catch (er) { notify(errMsg(er)); }
    }
    if (gone.length) {
      m.setData((d) => d.filter((x) => !gone.includes(x.id)));
      notify(gone.length === 1 ? 'Picture deleted' : `${gone.length} pictures deleted`);
    }
    setBusy(false); setConfirm(null); setViewing(null); exitSelect();
  };

  const right = items.length
    ? (selecting
      ? <button className="icon-btn" style={{ width: 'auto', padding: '0 10px', fontWeight: 600 }} onClick={exitSelect}>Cancel</button>
      : <><button className="icon-btn" style={{ width: 'auto', padding: '0 10px', fontWeight: 600 }} onClick={() => setSelecting(true)}>Select</button>
        <button className="icon-btn" aria-label="Upload" onClick={() => f.current.click()}><Upload size={22} /></button></>)
    : <button className="icon-btn" aria-label="Upload" onClick={() => f.current.click()}><Upload size={22} /></button>;

  return (
    <div className="screen">
      <AppHeader back fallback="/private/couple" title={selecting ? (picked.length ? `${picked.length} selected` : 'Select pictures') : 'Shared Gallery'} right={right} />
      <input ref={f} type="file" accept="image/*,video/*" hidden onChange={up} />
      <div className="scroll" style={selecting ? { paddingBottom: 96 } : undefined}>
        {m.loading && <ListSkeleton n={2} />}
        {m.error && <ErrorState message={m.error} onRetry={m.reload} />}
        {m.data?.length === 0 && <Empty icon={Img} title="Nothing shared yet" text="Upload photos for just the two of you." />}
        <div className="masonry">
          {items.map((x) => {
            const on = picked.includes(x.id);
            return (
              <button type="button" key={x.id} className="tile" onClick={() => tapTile(x)} aria-label={selecting ? (on ? 'Deselect picture' : 'Select picture') : 'Open picture'}
                style={{ padding: 0, border: 0, background: 'none', opacity: selecting && !isMine(x) ? 0.45 : 1, outline: on ? '3px solid var(--blue, #2f6bff)' : 'none', outlineOffset: -3 }}>
                {x.type === 'video' ? <img src={x.poster || x.thumb || x.src} alt="" /> : <img src={x.src} alt="" />}
                {x.type === 'video' && <span className="dur">{x.duration || 'Video'}</span>}
                {selecting && <span className="sel-mark" style={on ? undefined : { background: 'rgba(0,0,0,.35)', border: '2px solid #fff' }}>{on && <Check size={14} strokeWidth={3} />}</span>}
              </button>
            );
          })}
        </div>
      </div>

      {selecting && (
        <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 50, padding: '12px 16px calc(14px + env(safe-area-inset-bottom, 0px))', background: 'var(--card, #fff)', boxShadow: '0 -8px 24px rgba(0,0,0,.12)' }}>
          <Button disabled={!picked.length} onClick={() => setConfirm(items.filter((x) => picked.includes(x.id)))} style={{ background: picked.length ? '#ff4d6d' : undefined }}>
            <Trash2 size={18} /> Delete{picked.length ? ` (${picked.length})` : ''}
          </Button>
        </div>
      )}

      {viewing && (
        <div className="overlay" style={{ background: 'rgba(0,0,0,.94)', alignItems: 'center', zIndex: 9000 }} onClick={() => setViewing(null)}>
          <div style={{ position: 'absolute', top: 'calc(10px + env(safe-area-inset-top, 0px))', left: 12, right: 12, display: 'flex', justifyContent: 'space-between' }} onClick={(e) => e.stopPropagation()}>
            <button className="icon-btn" aria-label="Close" style={{ color: '#fff' }} onClick={() => setViewing(null)}><X size={26} /></button>
            {isMine(viewing) && <button className="icon-btn" aria-label="Delete picture" style={{ color: '#ff6b87' }} onClick={() => setConfirm([viewing])}><Trash2 size={24} /></button>}
          </div>
          <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', display: 'grid', placeItems: 'center' }}>
            {viewing.type === 'video'
              ? <video src={viewing.src} poster={viewing.poster} controls autoPlay playsInline style={{ maxWidth: '100%', maxHeight: '82vh' }} />
              : <img src={viewing.src} alt="" style={{ maxWidth: '100%', maxHeight: '82vh', objectFit: 'contain' }} />}
          </div>
          {!isMine(viewing) && <p style={{ position: 'absolute', bottom: 'calc(24px + env(safe-area-inset-bottom, 0px))', color: '#aab', fontSize: 13, margin: 0 }}>Added by your partner — only they can delete it</p>}
        </div>
      )}

      <div style={{ position: 'relative', zIndex: 9500 }}>
      <Modal open={!!confirm} onClose={() => !busy && setConfirm(null)} title={confirm?.length > 1 ? `Delete ${confirm.length} pictures?` : 'Delete this picture?'}>
        <p className="muted" style={{ margin: '0 0 14px', fontSize: 14 }}>It will be removed from the Shared Gallery for both of you. This can't be undone.</p>
        <Button onClick={doDelete} disabled={busy} style={{ background: '#ff4d6d' }}>{busy ? 'Deleting…' : 'Delete'}</Button>
        <button type="button" className="menu-row" style={{ justifyContent: 'center', marginTop: 8 }} disabled={busy} onClick={() => setConfirm(null)}>Cancel</button>
      </Modal>
      </div>
    </div>
  );
}

export function Goals() {
  const notify = useUI((s) => s.notify);
  const g = useAsync(() => api.goals(), []);
  const [t, setT] = useState('');
  const add = async () => { if (!t.trim()) return; try { const r = await api.addGoal({ title: t }); g.setData((d) => [...d, r]); setT(''); } catch (e) { notify(errMsg(e)); } };
  const tog = async (id) => { g.setData((d) => d.map((x) => (x.id === id ? { ...x, done: !x.done } : x))); try { await api.toggleGoal(id); } catch (e) { notify(errMsg(e)); g.reload(); } };
  const del = async (id) => { g.setData((d) => d.filter((x) => x.id !== id)); try { await api.deleteGoal(id); } catch (e) { notify(errMsg(e)); g.reload(); } };
  const done = (g.data || []).filter((x) => x.done).length;
  return (
    <div className="screen">
      <AppHeader back fallback="/private/couple" title="Goals & Plans" />
      <div className="scroll">
        <div className="together"><b className="grad-text">{done}/{g.data?.length || 0}</b><span className="muted">goals achieved together</span></div>
        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <label className="input" style={{ flex: 1 }}><input placeholder="Add a new goal…" value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} /></label>
          <button className="mic" aria-label="Add goal" onClick={add} style={{ background: 'var(--grad-btn)' }}><Plus size={22} /></button>
        </div>
        {g.loading && <ListSkeleton n={3} />}
        {g.error && <ErrorState message={g.error} onRetry={g.reload} />}
        {(g.data || []).map((x) => (
          <div key={x.id} className="menu-row">
            <button aria-label={x.done ? 'Mark not done' : 'Mark done'} onClick={() => tog(x.id)} style={{ width: 26, height: 26, borderRadius: '50%', border: '2px solid var(--blue)', background: x.done ? 'var(--blue)' : 'transparent', display: 'grid', placeItems: 'center', color: '#fff' }}>{x.done && <Check size={14} />}</button>
            <span className="grow" style={{ textDecoration: x.done ? 'line-through' : 'none', opacity: x.done ? .6 : 1 }}>{x.title}</span>
            <button aria-label="Delete goal" onClick={() => del(x.id)}><Trash2 size={16} color="#ff4d6d" /></button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Invite() {
  const notify = useUI((s) => s.notify);
  const nav = useNavigate();
  const c = useAsync(() => api.couple().catch(() => null), []);
  const [acting, setActing] = useState('');
  useEffect(() => subscribeCouple((name) => { if (name === 'couple:updated') { clearAsyncCache(); c.reload(); } }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const incoming = c.data?.pendingIn || [], outgoing = c.data?.pendingOut || [];
  const answer = async (inv, accept) => {
    if (acting) return;
    setActing(inv.id);
    try {
      if (accept) await api.acceptCouple(inv.id); else await api.rejectCouple(inv.id);
      clearAsyncCache();
      if (accept) { notify('You are connected ❤️ Your Our Space is ready'); nav('/private/couple', { replace: true }); return; }
      notify('Invitation declined'); c.reload();
    } catch (e) { notify(errMsg(e)); c.reload(); } finally { setActing(''); }
  };
  const withdraw = async (inv) => { try { await api.withdrawCoupleInvite(inv.id); clearAsyncCache(); notify('Invitation withdrawn'); c.reload(); } catch (e) { notify(errMsg(e)); } };
  const [v, setV] = useState('');
  const [busy, setBusy] = useState(false);
  const code = 'SMU-' + (useAuth.getState().user?.id || 'u0').toUpperCase() + '-2026';
  const send = async () => {
    if (!v.trim()) return notify('Enter their email or phone');
    setBusy(true);
    try { await api.invitePartner({ identifier: v.trim() }); notify('Invitation sent ❤️'); setV(''); clearAsyncCache(); c.reload(); } catch (e) { notify(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <div className="screen soft-screen">
      <AppHeader back fallback="/private/couple" title="Invite partner" />
      <div className="scroll">
        <div className="center" style={{ margin: '10px 0 20px' }}><Heart size={64} color="#ff4d6d" fill="#ff4d6d" className="float" /></div>
        {incoming.map((inv) => (
          <div key={inv.id} className="card" style={{ padding: 14, marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Avatar src={inv.from?.avatar} size={48} />
              <div className="grow" style={{ minWidth: 0 }}><b>{inv.from?.name || 'Someone'}</b><div className="muted" style={{ fontSize: 13 }}>invited you to connect as a couple</div></div>
            </div>
            <p className="muted" style={{ fontSize: 12.5, margin: '10px 0 12px' }}>Only the two of you will be linked. Your other chats stay separate.</p>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button variant="outline" className="btn-sm" disabled={!!acting} onClick={() => answer(inv, false)}>Decline</Button>
              <Button className="btn-sm" loading={acting === inv.id} disabled={!!acting} onClick={() => answer(inv, true)}>Accept</Button>
            </div>
          </div>
        ))}
        {outgoing.map((inv) => (
          <div key={inv.id} className="card" style={{ padding: 12, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 12 }}>
            <Avatar src={inv.to?.avatar} size={40} />
            <div className="grow" style={{ minWidth: 0 }}><b>{inv.to?.name || 'Your invite'}</b><div className="muted" style={{ fontSize: 12.5 }}>Waiting for them to accept</div></div>
            <Button variant="outline" className="btn-sm" onClick={() => withdraw(inv)}>Withdraw</Button>
          </div>
        ))}
        <p className="muted center" style={{ marginBottom: 18 }}>Link accounts to unlock your private couple space: shared gallery, journal, goals and countdowns.</p>
        <TextField placeholder="Partner's email or phone" value={v} onChange={(e) => setV(e.target.value)} />
        <Button loading={busy} onClick={send}>Send invitation</Button>
        <div className="divider">or share your link code</div>
        <div className="card center" style={{ padding: 16 }}><b style={{ letterSpacing: 1 }}>{code}</b>
          <Button variant="outline" className="btn-sm" style={{ margin: '10px auto 0' }} onClick={() => { navigator.clipboard?.writeText(code); notify('Code copied'); }}>Copy code</Button></div>
      </div>
    </div>
  );
}
