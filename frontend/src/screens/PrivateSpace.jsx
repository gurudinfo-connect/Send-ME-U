import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, MoreVertical, ArrowRight, Lock, Plus, Trash2, MapPin, LocateFixed, ImagePlus, X, MessagesSquare, CalendarDays, Heart } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BrandLogo, AppHeader, useGoBack, Button, TextField, Modal, Empty, ListSkeleton, ErrorState, useAsync } from '../components/ui';
import { api, errMsg } from '../services/api';
import { useUI, usePrivate } from '../store';
import { ChatSelectionToolbar, useChatLongPress } from '../chat/ChatActions';
import { LockSettings } from './PrivateLock';
import LiveLocation from './LiveLocation';
import { accuratePosition, LOCATION_HELP } from '../services/position';
import { usable } from '../couple/fix';

const CARDS = [
  { to: '/private/locked', title: 'Locked Chats', text: 'Keep private conversations secure', Icon: MessagesSquare, tone: 'violet' },
  { to: '/calendar', title: 'Calendar', text: 'Plan and manage your events', Icon: CalendarDays, tone: 'sky' },
  { to: '/private/couple', title: 'Our Space', text: 'Your journal, plans and memories', Icon: Heart, tone: 'rose' },
  { to: '/private/locations', title: 'Location', text: 'See where you are and share live location', Icon: MapPin, tone: 'teal' },
];

// Private Space hub (opened from the Chats tab)
export default function PrivateSpace() {
  const nav = useNavigate();
  const goBack = useGoBack('/home');
  const notify = useUI((s) => s.notify);
  const [lockOpen, setLockOpen] = useState(false);
  const convos = useAsync(() => api.conversations({}), []);
  const couple = (convos.data || []).find((c) => c.type === 'couple');
  return (
    <div className="screen ps">
      <div className="ps-bar">
        <button className="rbtn" aria-label="Back" onClick={goBack}><ArrowLeft size={24} /></button>
        <h1 className="ps-bar-title">Private Space</h1>
        <button className="rbtn" aria-label="Private Space lock settings" onClick={() => setLockOpen(true)}><MoreVertical size={22} /></button>
      </div>
      <div className="ps-grid">
        {CARDS.map((c) => (
          <button key={c.to} className="ps-card" onClick={() => nav(c.to)}>
            <span className="ps-ic" aria-hidden><c.Icon size={22} /></span>
            <b>{c.title}</b>
            <span className="d">{c.text}</span>
            <span className="go" aria-hidden><ArrowRight size={18} /></span>
          </button>
        ))}
      </div>
      {couple && (
        <button className="ps-couple" onClick={() => nav('/private/couple')}>
          <img className="av" src={couple.avatar} alt="" />
          <span className="meta">
            <span className="nm">{couple.name} <span aria-label="heart">❤️</span></span>
            <span className="ls">{couple.last}</span>
          </span>
          <span className="rt">{couple.time}</span>
        </button>
      )}
      <div className="ps-foot"><button aria-label="Lock Private Space" onClick={() => { usePrivate.getState().lock(); notify('Private Space locked'); nav('/home', { replace: true }); }}><Lock size={28} fill="currentColor" /></button></div>
      <LockSettings open={lockOpen} onClose={() => setLockOpen(false)} />
    </div>
  );
}

function LockedChatRow({ c, onOpen, onHold, selected = false, selectionMode = false }) {
  const press = useChatLongPress(() => onHold(c), () => selectionMode ? onHold(c) : onOpen());
  return <button type="button" className={`chat-row ${selected ? 'chat-row-selected' : ''}`} aria-pressed={selected} {...press}>
    <span className="chat-selected-avatar"><img className="av" src={c.avatar} alt="" />{selected && <span className="chat-selection-check">✓</span>}</span>
    <span className="meta"><span className="nm">{c.name}</span><span className="ls">Locked chat</span></span>
  </button>;
}
export function LockedChats() {
  const nav = useNavigate();
  const notify = useUI((s) => s.notify);
  const [archived, setArchived] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [busy, setBusy] = useState(false);
  const convos = useAsync(() => api.conversations({ locked: 'true', archived: archived ? 'true' : 'false' }), [archived]);
  const list = convos.data || [];
  const openId = useLocation().state?.open; // the chat the person was trying to open before the PIN was asked
  useEffect(() => {
    if (!openId || !list.some((c) => c.id === openId)) return;
    nav('/private/locked', { replace: true, state: null }); // so Back returns to this list instead of reopening it
    nav(`/chats/${openId}`);
  }, [openId, list, nav]);
  const toggleSelected = (chat) => setSelectedIds(ids => ids.includes(chat.id) ? ids.filter(id => id !== chat.id) : [...ids, chat.id]);
  const selectedChats = list.filter(c => selectedIds.includes(c.id));
  const act = async (type, chats) => {
    if (busy) return false;
    setBusy(true);
    try {
      for (const chat of chats) {
        if (type === 'delete') await api.deleteChat(chat.id);
        if (type === 'archive' || type === 'unarchive') await api.updateChat(chat.id, { archived: type === 'archive' });
        if (type === 'pin' || type === 'unpin') await api.updateChat(chat.id, { pinned: type === 'pin' });
        if (type === 'mute' || type === 'unmute') await api.updateChat(chat.id, { muted: type === 'mute' });
        if (type === 'unlock') await api.lockChat(chat.id, false);
      }
      setSelectedIds([]);
      await convos.reload();
      notify(`${chats.length} ${chats.length === 1 ? 'chat' : 'chats'} updated`);
      return true;
    } catch (e) { notify(errMsg(e)); await convos.reload(); return false; }
    finally { setBusy(false); }
  };
  return (
    <div className="screen aurora">
      {selectedIds.length ? <ChatSelectionToolbar chats={selectedChats} locked busy={busy} onExit={() => setSelectedIds([])} onAction={act} /> : <AppHeader back="/private" title="Locked Chats" />}
      <div className="chat-lock-tabs"><button onClick={() => setArchived(false)} aria-pressed={!archived}>Active</button><button onClick={() => setArchived(true)} aria-pressed={archived}>Archived</button></div>
      <div className="scroll" style={{ padding: 0 }}>
        {convos.loading && <div style={{ padding: '0 18px' }}><ListSkeleton n={2} /></div>}
        {convos.error && <ErrorState message={convos.error} onRetry={convos.reload} />}
        {!convos.loading && !convos.error && list.length === 0 && <Empty icon={Lock} title={archived ? 'No archived locked chats' : 'No locked chats'} text="Long press a conversation to manage it." />}
        {list.map(c => <LockedChatRow key={c.id} c={c} onOpen={() => nav(`/chats/${c.id}`)} onHold={toggleSelected} selected={selectedIds.includes(c.id)} selectionMode={selectedIds.length > 0} />)}
      </div>
    </div>
  );
}

// Location page: a live map (current position + shared live locations) plus the places the person saved with "+".
const parseCoords = (t) => { const m = /^\s*(-?\d{1,3}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(t); if (!m) return null; const lat = +m[1], lng = +m[2]; return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { latitude: lat, longitude: lng } : null; };
async function geocode(q) {
  const c = parseCoords(q); if (c) return c;
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`, { signal: ctl.signal });
    const j = await r.json();
    return j?.[0] ? { latitude: +j[0].lat, longitude: +j[0].lon } : null;
  } catch { return null; } finally { clearTimeout(t); }
}

// shrink a picked photo so several fit in storage
const shrink = (file, max = 720) => new Promise((res, rej) => {
  const url = URL.createObjectURL(file); const img = new Image();
  img.onload = () => {
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    res(c.toDataURL('image/jpeg', 0.7));
  };
  img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('That file is not a picture')); };
  img.src = url;
});
const MAX_PHOTOS = 4;

export function SavedLocations() {
  const notify = useUI((s) => s.notify);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [addr, setAddr] = useState('');
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState([]);
  const [gone, setGone] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [view, setView] = useState(null); // place whose pictures are open
  const fileRef = useRef(null);
  const load = async () => { try { setList(await api.places()); } catch { /* keep what we have */ } };
  useEffect(() => { load(); }, []);
  const save = async (b) => {
    setBusy(true);
    try {
      const pos = await geocode(b.address);          // lets the place appear as a pin when it can be found
      await api.addPlace({ ...b, ...(pos || {}), photos });
      setOpen(false); setName(''); setAddr(''); setPhotos([]); await load();
      notify(pos ? 'Location saved' : 'Location saved (not found on the map, shown in the list)');
    } catch (e) { notify(errMsg(e)); } finally { setBusy(false); }
  };
  const pick = async (e) => {
    const files = [...(e.target.files || [])].slice(0, MAX_PHOTOS - photos.length); e.target.value = '';
    try { const out = await Promise.all(files.map((f) => shrink(f))); setPhotos((p) => [...p, ...out].slice(0, MAX_PHOTOS)); }
    catch (err) { notify(errMsg(err)); }
  };
  const remove = async (pl) => { try { await api.deletePlace(pl.id); setGone(null); await load(); notify('Place removed'); } catch (e) { notify(errMsg(e)); } };
  const here = async () => {
    notify('Getting your location…');
    try {
      const fix = await accuratePosition();
      if (!usable(fix)) return notify(LOCATION_HELP.inaccurate);
      setAddr(`${fix.latitude.toFixed(5)}, ${fix.longitude.toFixed(5)}`);
    } catch (e) { notify(LOCATION_HELP[e.kind] || 'Location unavailable'); }
  };
  const markers = useMemo(() => list.filter((l) => l.latitude != null && l.longitude != null).map((l) => ({ id: `place:${l.id}`, lat: l.latitude, lng: l.longitude, name: l.name, pin: true, live: false, dim: false })), [list]);
  const mapsUrl = (l) => `https://www.google.com/maps?q=${l.latitude != null ? `${l.latitude},${l.longitude}` : encodeURIComponent(l.address)}`;
  return (
    <>
      <LiveLocation title="Location" back="/private" fallback="/private" mapHeight="min(62vh, 520px)" extraMarkers={markers}
        onExtraMarker={(id) => { const l = list.find((x) => `place:${x.id}` === id); if (l) notify(`${l.name} · ${l.address}`); }}
        headerRight={<button className="icon-btn" aria-label="Add location" onClick={() => setOpen(true)}><Plus size={24} /></button>}>
        <div className="ll-card" aria-label="Saved places">
          <div className="ll-row"><span className="ll-ic"><MapPin size={20} /></span><span className="grow"><b>Saved places</b><small>{list.length ? `${list.length} saved` : 'Tap + to save a place'}</small></span></div>
          <ul className="sp-list">
            {list.map((l) => (
              <li key={l.id} className="sp-row">
                {l.photos?.length ? (
                  <button type="button" className="sp-thumb" aria-label={`View pictures of ${l.name}`} onClick={() => setView(l)}>
                    <img src={l.photos[0]} alt="" />{l.photos.length > 1 && <em>{l.photos.length}</em>}
                  </button>
                ) : <span className="sp-thumb empty" aria-hidden><MapPin size={20} /></span>}
                <span className="sp-meta"><b>{l.name}</b><small>{l.address}</small></span>
                <span className="sp-acts">
                  <a className="btn btn-outline btn-sm" href={mapsUrl(l)} target="_blank" rel="noopener noreferrer">Open</a>
                  <button className="icon-btn" aria-label={`Remove ${l.name}`} onClick={() => setGone(l)}><Trash2 size={18} /></button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </LiveLocation>
      <Modal open={open} onClose={() => { if (!busy) { setOpen(false); setPhotos([]); } }} title="Save a place">
        <TextField placeholder="Name (e.g. Home)" value={name} onChange={(e) => setName(e.target.value)} />
        <TextField placeholder="Address or coordinates" value={addr} onChange={(e) => setAddr(e.target.value)} />
        <div className="sp-pics">
          {photos.map((src, i) => (
            <span key={i} className="sp-pic"><img src={src} alt={`Picture ${i + 1}`} /><button type="button" aria-label={`Remove picture ${i + 1}`} onClick={() => setPhotos((p) => p.filter((_, j) => j !== i))}><X size={14} /></button></span>
          ))}
          {photos.length < MAX_PHOTOS && <button type="button" className="sp-add" onClick={() => fileRef.current?.click()}><ImagePlus size={22} /><span>{photos.length ? 'Add more' : 'Add pictures'}</span></button>}
        </div>
        <input ref={fileRef} hidden type="file" accept="image/*" multiple onChange={pick} />
        <div style={{ display: 'grid', gap: 10 }}>
          <Button variant="outline" onClick={here}><LocateFixed size={18} /> Use my location</Button>
          <Button loading={busy} onClick={() => (name.trim() && addr.trim() ? save({ name: name.trim(), address: addr.trim() }) : notify('Add a name and an address'))}>Save place</Button>
        </div>
      </Modal>
      <Modal open={!!view} onClose={() => setView(null)} title={view?.name || 'Pictures'}>
        <div className="sp-gallery">{(view?.photos || []).map((src, i) => <img key={i} src={src} alt={`${view.name} picture ${i + 1}`} />)}</div>
      </Modal>
      <Modal open={!!gone} onClose={() => setGone(null)} title="Remove this place?">
        <p className="muted" style={{ marginBottom: 14 }}>{gone?.name} will be removed from your saved places.</p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <Button variant="outline" onClick={() => setGone(null)}>Cancel</Button>
          <Button variant="danger" onClick={() => remove(gone)}>Remove</Button>
        </div>
      </Modal>
    </>
  );
}
