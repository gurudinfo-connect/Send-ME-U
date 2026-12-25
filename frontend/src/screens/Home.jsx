import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate, useNavigationType } from 'react-router-dom';

let homeScroll = 0; // remembered so Back from Private Space etc. returns to the same spot in the chat list
import { Search, X, Plus, ChevronRight, MessageSquareLock, BellOff, Camera, Users } from 'lucide-react';
import { BrandBar, DropMenu, GlassTabs, ListSkeleton, Empty, ErrorState, useAsync, clearAsyncCache, BrandLogo, ProfilePreview, Button } from '../components/ui';
import { api, USE_MOCK } from '../services/api';
import { useUI, usePrivate, useChatPrefs, isMuted } from '../store';
import { ChatSelectionToolbar, useChatLongPress } from '../chat/ChatActions';
import { useStreaks } from '../streaks/hooks';
import { StreakBadge } from '../streaks/components';
import { streakService } from '../services/streakService';
import ChatSnap from '../chat/ChatSnap';
import { useStoryRings } from '../media/StoryRing';
import Ticks from '../components/Ticks';
import { connectSocket } from '../services/socket';

// The server sends the last-message time as an ISO timestamp ("2026-12-14T11:43:12.792Z"); show it the way chat apps do.
const ISO = /^\d{4}-\d{2}-\d{2}T/;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function chatTime(t) {
  if (!t || !ISO.test(String(t))) return t || '';
  const d = new Date(t); if (Number.isNaN(d.getTime())) return '';
  const now = new Date(); const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  if (diff <= 0) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  if (diff === 1) return 'Yesterday';
  if (diff < 7) return d.toLocaleDateString([], { weekday: 'short' });
  return d.getFullYear() === now.getFullYear() ? `${MONTHS[d.getMonth()]} ${d.getDate()}` : `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

export function ChatRow({ c, onClick, onAvatar, onLongPress, selected = false, selectionMode = false, streak, story, onStory }) {
  const timeLabel = chatTime(c.time);
  const recent = /^\d/.test(timeLabel) && !/,\s\d{4}$/.test(timeLabel);
  const muted = !!c.muted || isMuted(useChatPrefs((s) => s.prefs[c.id]));
  const press = useChatLongPress(() => onLongPress?.(c), () => selectionMode ? onLongPress?.(c) : onClick?.());
  return (
    <button type="button" className={`chat-row ${selected ? 'chat-row-selected' : ''}`} aria-pressed={selected} {...press}>
      <span className="av-hit" role="button" tabIndex={0} aria-label={story ? `View ${c.name}'s story` : `View ${c.name} profile picture`}
        onPointerDown={(e) => { const r = e.currentTarget.closest('.chat-row'); r?.classList.add('av-press'); const off = () => { r?.classList.remove('av-press'); window.removeEventListener('pointerup', off); window.removeEventListener('pointercancel', off); }; window.addEventListener('pointerup', off); window.addEventListener('pointercancel', off); }}
        onClick={(e) => { e.stopPropagation(); if (story && onStory) onStory(story); else onAvatar(c, e.currentTarget.querySelector('img').getBoundingClientRect()); }}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); if (story && onStory) onStory(story); else onAvatar(c, e.currentTarget.querySelector('img').getBoundingClientRect()); } }}>
        <img className={`av ${story ? `story-ring ${story.seen ? 'seen' : ''}` : ''}`} src={c.avatar} alt="" decoding="async" />{selected && <span className="chat-selection-check">✓</span>}
      </span>
      <span className="meta">
        <span className="nm">{c.name}{c.heart && <span aria-label="heart">❤️</span>}{muted && <BellOff size={15} aria-label="Muted" style={{ opacity: .6 }} />}<StreakBadge s={streak} /></span>
        <span className="ls" style={{ display: 'block' }}>{c.lastFrom === 'me' && c.lastStatus && <Ticks status={c.lastStatus} />}{c.last}</span>
      </span>
      <span className={`rt ${recent ? '' : 'old'}`}>
        <span>{timeLabel}</span>
        {c.unread > 0 && <span className="ub">{c.unread}</span>}
      </span>
    </button>
  );
}

// Chats tab — conversation list (locked chats live in Private Space)
export default function Home() {
  const scrollRef = useRef(null);
  const navType = useNavigationType();
  const nav = useNavigate();
  useEffect(() => { usePrivate.getState().lock(); }, []); // Private Space asks for the password again next time
  const setUnread = useUI((s) => s.setUnread);
  const notify = useUI((s) => s.notify);
  const [menu, setMenu] = useState(false);
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [searching, setSearching] = useState(false);
  const streaks = useStreaks();
  const [snap, setSnap] = useState(false); // streak camera
  const rings = useStoryRings();
  const [pv, setPv] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [chatBusy, setChatBusy] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const convos = useAsync(() => api.conversations({ q, archived: showArchived ? 'true' : 'false' }), [q, showArchived]);
  // another screen read a chat / a message arrived / the socket reconnected: refetch the list so unread counts are always true
  useEffect(() => {
    const h = () => convos.reload();
    window.addEventListener('smu:chats-changed', h);
    return () => window.removeEventListener('smu:chats-changed', h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // ticks in the list change the moment the other person receives or sees the message
  useEffect(() => {
    if (USE_MOCK) return undefined;
    const s = connectSocket(); if (!s) return undefined;
    const h = () => convos.reload();
    s.on('message:status', h);
    return () => s.off('message:status', h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const streakCount = streaks.items.filter((s) => s.count > 0).length;
  useEffect(() => { // in-app reminders (a real server sends these as pushes/socket events)
    if (!USE_MOCK) return undefined;
    const tick = () => streakService.dueReminders().forEach((s) => notify(`${s.friend.name}: a quick hello keeps your ${s.count}-day streak going`));
    tick(); const t = setInterval(tick, 60000); return () => clearInterval(t);
  }, [notify]);
  const all = (convos.data || []).filter((c) => !c.locked && c.type !== 'couple'); // Our Space lives in Private Space
  const unread = all.reduce((a, c) => a + (c.unread || 0), 0);
  const groups = all.filter((c) => c.kind === 'groups').length;
  useEffect(() => { if (convos.data && !q) setUnread(unread); }, [convos.data, unread, q, setUnread]);

  const readAll = async () => {
    if (unread === 0) return notify('No unread chats');
    try { await api.markAllRead(); } catch (e) { /* server may not support it yet: still clear locally */ }
    convos.setData((d) => (d || []).map((c) => (c.locked || c.type === 'couple' ? c : { ...c, unread: 0 })));
    setUnread(0);
    notify('All chats marked as read');
  };
  const toggleSelected = (chat) => setSelectedIds(ids => ids.includes(chat.id) ? ids.filter(id => id !== chat.id) : [...ids, chat.id]);
  const selectedChats = (convos.data || []).filter(c => selectedIds.includes(c.id));
  const chatAction = async (action, chats) => {
    if (chatBusy) return false;
    setChatBusy(true);
    try {
      for (const chat of chats) {
        if (action === 'archive' || action === 'unarchive') await api.updateChat(chat.id, { archived: action === 'archive' });
        if (action === 'pin' || action === 'unpin') await api.updateChat(chat.id, { pinned: action === 'pin' });
        if (action === 'mute' || action === 'unmute') await api.updateChat(chat.id, { muted: action === 'mute' });
        if (action === 'delete') await api.deleteChat(chat.id);
        if (action === 'lock' || action === 'unlock') { await api.lockChat(chat.id, action === 'lock'); clearAsyncCache(); }
      }
      setSelectedIds([]);
      await convos.reload();
      notify(`${chats.length} ${chats.length === 1 ? 'chat' : 'chats'} updated`);
      return true;
    } catch (e) {
      notify(e?.response?.data?.message || e?.message || 'Chat action failed');
      await convos.reload();
      if (action === 'lock' && e?.response?.status === 409) nav('/private');
      return false;
    } finally { setChatBusy(false); }
  };
  const menuItems = [
    { key: 'group', label: 'New group', onSelect: () => nav('/groups/new') },
    { key: 'community', label: 'New community', onSelect: () => nav('/communities/new') },
    { key: 'broadcast', label: 'Broadcast lists', onSelect: () => nav('/broadcasts') },
    { key: 'devices', label: 'Linked devices', onSelect: () => nav('/devices') },
    { key: 'streaks', label: 'Vision streaks', onSelect: () => nav('/streaks') },
    { key: 'starred', label: 'Starred', onSelect: () => nav('/starred') },
    { key: 'payments', label: 'Payments', onSelect: () => nav('/payments') },
    { key: 'readall', label: 'Read all', onSelect: readAll },
    { key: 'archived', label: showArchived ? 'Show active chats' : 'Archived chats', onSelect: () => setShowArchived(v => !v) },
    { key: 'settings', label: 'Settings', onSelect: () => nav('/profile/settings') },
  ];

  const list = all.filter((c) => (filter === 'unread' ? c.unread > 0 : filter === 'favorites' ? c.favorite : filter === 'groups' ? c.kind === 'groups' : filter === 'streaks' ? (streaks.byId[c.id]?.count > 0) : true))
    .sort((a, b) => (filter === 'streaks' ? (streaks.byId[b.id]?.count || 0) - (streaks.byId[a.id]?.count || 0) : 0));
  useLayoutEffect(() => { if (navType === 'POP' && scrollRef.current) scrollRef.current.scrollTop = homeScroll; }, [list.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const chips = [['all', 'All'], ['unread', 'Unread', unread], ['favorites', 'Favorites'], ['groups', 'Groups', groups], ['streaks', '🔥 Streaks', streakCount]];

  return (
    <div className="screen">
      <div className="home-hero">
      {!searching && selectedIds.length === 0 && <BrandLogo className="hero-logo" />}
      {selectedIds.length > 0 ? <ChatSelectionToolbar chats={selectedChats} busy={chatBusy} onExit={() => setSelectedIds([])} onAction={chatAction} /> : searching ? (
        <div className="brand-bar">
          <label className="input" style={{ flex: 1, height: 46, borderRadius: 999, background: 'var(--glass)' }}>
            <Search size={18} />
            <input autoFocus placeholder={filter === 'groups' ? 'Search group chats' : 'Search chats'} value={q} onChange={(e) => setQ(e.target.value)} />
            <button aria-label="Close search" onClick={() => { setSearching(false); setQ(''); }}><X size={18} /></button>
          </label>
        </div>
      ) : (
        <BrandBar bell logo={false} onSearch={() => setSearching(true)} onMore={() => setMenu((m) => !m)} moreOpen={menu} moreMenu={<DropMenu open={menu} onClose={() => setMenu(false)} items={menuItems} label="Chats menu" />} />
      )}

      {selectedIds.length === 0 && <button className="private-row glass" onClick={() => nav('/private')}>
        <span className="pr-ic"><MessageSquareLock size={30} strokeWidth={1.8} /></span>
        <span className="grow">Private Space</span>
        <ChevronRight size={28} />
      </button>}
      </div>
      {selectedIds.length === 0 && <hr className="hr-soft" />}

      {selectedIds.length === 0 && <div className="filter-row">
        <GlassTabs label="Filter chats" items={chips} value={filter} onChange={setFilter} />
        <button className="fchip round plus-blue" aria-label="New chat" onClick={() => nav('/chats/new')}><Plus size={22} strokeWidth={2.6} /></button>
      </div>}

      {selectedIds.length === 0 && <div className="label-line">{showArchived ? 'Archived Chats' : 'Chats'}
        <button type="button" className="chat-archive-toggle" onClick={() => setShowArchived(v => !v)}>
          {showArchived ? 'Back to chats' : 'Archived'}
        </button>
      </div>}
      <div className="scroll" ref={scrollRef} onScroll={(e) => { homeScroll = e.currentTarget.scrollTop; }} style={{ padding: 0 }}>
        {convos.loading && <div style={{ padding: '0 18px' }}><ListSkeleton /></div>}
        {convos.error && <ErrorState message={convos.error} onRetry={convos.reload} />}
        {!convos.loading && !convos.error && list.length === 0 && (filter === 'groups' && !q
          ? <Empty icon={Users} title="No groups yet" text="Create a group to chat with many people at once." action={<Button className="btn-sm" onClick={() => nav('/groups/new')}>New group</Button>} />
          : <Empty title="Nothing here yet" text={q ? 'No results for your search.' : 'Start a conversation to see it here.'} />)}
        <div key={filter} className="swap">
        {filter === 'groups' && !q && list.length > 0 && <button className="ng-action ng-action-home" onClick={() => nav('/groups/new')}><span className="ng-ic"><Users size={22} strokeWidth={2.2} /></span><span className="ng-label">New group</span></button>}
        {filter === 'streaks' && <button className="st-item" style={{ margin: '4px 18px 8px', width: 'calc(100% - 36px)' }} onClick={() => nav('/streaks')}><span className="grow"><b>Streak dashboard</b><small>Pending today, badges and recovery</small></span><ChevronRight size={18} /></button>}
        {list.map((c) => <ChatRow key={c.id} c={c} story={rings[c.friendId]} onStory={selectedIds.length ? undefined : (g) => nav(`/stories?u=${encodeURIComponent(g.id)}`)} onAvatar={(ct, r) => selectedIds.length ? toggleSelected(ct) : setPv({ ...ct, rect: r })} streak={streaks.byId[c.id]} onClick={() => nav(c.type === 'couple' ? '/private/couple' : `/chats/${c.id}`)} onLongPress={toggleSelected} selected={selectedIds.includes(c.id)} selectionMode={selectedIds.length > 0} />)}
        </div>
      </div>
      {selectedIds.length === 0 && <button className="snap-fab" aria-label="Open streak camera" onClick={() => setSnap(true)}><Camera size={26} /></button>}
      <ChatSnap open={snap} onClose={() => setSnap(false)} chats={all} streaks={streaks.byId} onSent={() => { streaks.reload(); convos.reload(); }} />
      <ProfilePreview contact={pv} from={pv?.rect} onClose={() => setPv(null)} />
    </div>
  );
}
