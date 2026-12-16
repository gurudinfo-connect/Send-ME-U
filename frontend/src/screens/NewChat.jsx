import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Search, X, Users, UserPlus, CalendarPlus, Network } from 'lucide-react';
import { Avatar, Button, ListSkeleton, useAsync, clearAsyncCache } from '../components/ui';
import { api, errMsg } from '../services/api';
import { useUI, useAuth } from '../store';
import { Capacitor } from '@capacitor/core';
import { contactsSupported, contactsWereSynced, markContactsSynced, readPhoneContacts } from '../services/contacts';
import { groupAvatar } from '../services/defaultAvatar';

// People you can start a chat / add to a group: friends found from the phone book first, then everyone else.
function useContacts() {
  const notify = useUI((s) => s.notify);
  const me = useAuth((s) => s.user);
  const people = useAsync(() => api.people({}), []);
  const [found, setFound] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const sync = async () => {
    setSyncing(true);
    try {
      const book = await readPhoneContacts();
      if (!book.length) { notify('No contacts found on this phone'); setFound([]); return; }
      const cc = /^\+\d{1,4}/.exec(String(me?.phone || ''))?.[0];
      const matches = await api.matchContacts(book, cc);
      setFound(matches); markContactsSynced();
      notify(matches.length ? `${matches.length} of your contacts are on Send ME/U` : 'None of your contacts have joined yet');
    } catch (e) { if (e?.name !== 'AbortError') notify(errMsg(e)); }
    finally { setSyncing(false); }
  };
  useEffect(() => {
    if (!contactsSupported() || !Capacitor.isNativePlatform()) return;
    contactsWereSynced().then((was) => { if (was) sync(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const all = useMemo(() => {
    const seen = new Set(); const out = [];
    for (const p of [...(found || []).map((f) => ({ ...f, label: f.contactName || f.name, sub: f.contactName && f.contactName !== f.name ? `~ ${f.name}` : f.handle })),
      ...(people.data || []).map((p) => ({ ...p, label: p.name, sub: p.handle || p.distance }))]) {
      if (!p?.id || seen.has(p.id) || p.id === me?.id) continue;
      seen.add(p.id); out.push(p);
    }
    return out;
  }, [found, people.data, me?.id]);
  return { all, loading: people.loading, syncing, sync, found };
}

const Header = ({ title, sub, onBack, right }) => (
  <header className="app-header ng-head">
    <button className="icon-btn" aria-label="Back" onClick={onBack}><ArrowLeft size={22} /></button>
    <div className="title ng-title"><b>{title}</b>{sub && <small>{sub}</small>}</div>
    {right}
  </header>
);

const SearchBar = ({ q, setQ, onClose, placeholder }) => (
  <div className="ng-search">
    <label className="input" style={{ borderRadius: 999, height: 44 }}>
      <Search size={16} />
      <input autoFocus placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} />
      <button aria-label="Close search" onClick={onClose}><X size={16} /></button>
    </label>
  </div>
);

// "+" on the Chats page: Select contact (New group / New contact / New community / New event, then the contact list)
export function NewChat() {
  const nav = useNavigate();
  const notify = useUI((s) => s.notify);
  const [sp] = useSearchParams();
  const [q, setQ] = useState('');
  const [searching, setSearching] = useState(false);
  const { all, loading, syncing, sync, found } = useContacts();
  useEffect(() => { if (sp.get('group') === '1') nav('/groups/new', { replace: true }); }, [sp, nav]);
  const needle = q.trim().toLowerCase();
  const list = all.filter((p) => `${p.label} ${p.sub || ''}`.toLowerCase().includes(needle));
  const open = async (p) => {
    try { const c = await api.createConversation({ userId: p.id }); clearAsyncCache(); nav(`/chats/${c.id}`, { replace: true }); } catch (e) { notify(errMsg(e)); }
  };
  const actions = [
    { k: 'group', label: 'New group', icon: Users, to: '/groups/new' },
    { k: 'contact', label: 'New contact', icon: UserPlus, to: '/discover' },
    { k: 'community', label: 'New community', icon: Network, to: '/communities/new' },
    { k: 'event', label: 'New event', icon: CalendarPlus, to: '/calls/events/new' },
  ];
  return (
    <div className="screen">
      {searching
        ? <SearchBar q={q} setQ={setQ} placeholder="Search name or number" onClose={() => { setSearching(false); setQ(''); }} />
        : <Header title="Select contact" sub={`${all.length} ${all.length === 1 ? 'contact' : 'contacts'}`} onBack={() => nav(-1)}
          right={<button className="icon-btn" aria-label="Search" onClick={() => setSearching(true)}><Search size={22} /></button>} />}
      <div className="scroll">
        {!needle && actions.map((a) => (
          <button key={a.k} className="ng-action" onClick={() => nav(a.to)}>
            <span className="ng-ic"><a.icon size={24} strokeWidth={2.2} /></span><span className="ng-label">{a.label}</span>
          </button>
        ))}
        {!needle && contactsSupported() && (
          <div style={{ padding: '6px 16px 4px' }}>
            <Button variant="outline" disabled={syncing} onClick={sync}>{syncing ? 'Syncing contacts…' : found ? 'Sync contacts again' : 'Sync phone contacts'}</Button>
          </div>
        )}
        <div className="ng-section">Contacts on Send ME/U</div>
        {loading && <ListSkeleton />}
        {!loading && list.length === 0 && <p className="muted" style={{ padding: '4px 18px' }}>{needle ? 'No contacts found.' : 'None of your contacts have joined yet.'}</p>}
        {list.map((p) => (
          <button key={p.id} className="ng-row" onClick={() => open(p)}>
            <Avatar src={p.avatar} size={46} />
            <span className="meta"><span className="name">{p.label}</span>{p.sub && <span className="last">{p.sub}</span>}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// New group: pick people → name the group → it appears in Chats and in the Groups filter
export function NewGroup() {
  const nav = useNavigate();
  const notify = useUI((s) => s.notify);
  const [step, setStep] = useState('pick');
  const [sel, setSel] = useState([]);
  const [name, setName] = useState('');
  const [q, setQ] = useState('');
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const { all, loading } = useContacts();
  const needle = q.trim().toLowerCase();
  const list = all.filter((p) => `${p.label} ${p.sub || ''}`.toLowerCase().includes(needle));
  const isSel = (p) => sel.some((x) => x.id === p.id);
  const toggle = (p) => setSel((s) => (s.some((x) => x.id === p.id) ? s.filter((x) => x.id !== p.id) : [...s, p]));
  const create = async () => {
    const n = name.trim();
    if (!n) return notify('Give the group a name');
    if (!sel.length) return notify('Add at least 1 person');
    setBusy(true);
    try {
      const c = await api.createConversation({ group: true, name: n, userIds: sel.map((s) => s.id) });
      clearAsyncCache();
      window.dispatchEvent(new Event('smu:chats-changed'));
      notify(`Group “${n}” created`);
      nav(`/chats/${c.id}`, { replace: true });
    } catch (e) { notify(errMsg(e)); } finally { setBusy(false); }
  };

  if (step === 'name') return (
    <div className="screen">
      <Header title="New group" sub="Add group name" onBack={() => setStep('pick')} />
      <div className="scroll" style={{ padding: '10px 18px' }}>
        <div className="ng-groupic"><img src={groupAvatar(name || 'Group')} alt="" /></div>
        <label className="input ng-name">
          <input autoFocus maxLength={60} placeholder="Group name" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') create(); }} />
          <small className="muted">{name.length}/60</small>
        </label>
        <div className="ng-section" style={{ padding: '18px 0 8px' }}>Participants: {sel.length}</div>
        <div className="ng-grid">
          {sel.map((p) => <span key={p.id} className="ng-chip"><Avatar src={p.avatar} size={52} /><small>{(p.label || '').split(' ')[0]}</small></span>)}
        </div>
      </div>
      <button className="ng-fab" aria-label="Create group" disabled={busy || !name.trim()} onClick={create}><Check size={26} strokeWidth={2.8} /></button>
    </div>
  );

  return (
    <div className="screen">
      {searching
        ? <SearchBar q={q} setQ={setQ} placeholder="Search name or number" onClose={() => { setSearching(false); setQ(''); }} />
        : <Header title="New group" sub={sel.length ? `${sel.length} of ${all.length} selected` : 'Add participants'} onBack={() => nav(-1)}
          right={<button className="icon-btn" aria-label="Search" onClick={() => setSearching(true)}><Search size={22} /></button>} />}
      {sel.length > 0 && (
        <div className="ng-strip">
          {sel.map((p) => (
            <button key={p.id} className="ng-chip" aria-label={`Remove ${p.label}`} onClick={() => toggle(p)}>
              <span className="ng-chip-av"><Avatar src={p.avatar} size={52} /><i><X size={12} strokeWidth={3} /></i></span>
              <small>{(p.label || '').split(' ')[0]}</small>
            </button>
          ))}
        </div>
      )}
      <div className="scroll">
        {loading && <ListSkeleton />}
        {!loading && list.length === 0 && <p className="muted" style={{ padding: '10px 18px' }}>{needle ? 'No contacts found.' : 'No contacts to add yet.'}</p>}
        {list.map((p) => (
          <button key={p.id} className={`ng-row ${isSel(p) ? 'on' : ''}`} aria-pressed={isSel(p)} onClick={() => toggle(p)}>
            <span className="ng-av"><Avatar src={p.avatar} size={46} />{isSel(p) && <i className="ng-tick"><Check size={13} strokeWidth={3.4} /></i>}</span>
            <span className="meta"><span className="name">{p.label}</span>{p.sub && <span className="last">{p.sub}</span>}</span>
          </button>
        ))}
        <div style={{ height: 96 }} />
      </div>
      {sel.length > 0 && <button className="ng-fab" aria-label="Next" onClick={() => setStep('name')}><ArrowRight size={26} strokeWidth={2.6} /></button>}
    </div>
  );
}
