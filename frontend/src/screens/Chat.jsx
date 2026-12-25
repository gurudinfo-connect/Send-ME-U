import { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Video, Phone, MoreVertical, Smile, Keyboard, Paperclip, Mic, Send, Play, Pause, Check, CheckCheck, Image as Img, Trash2, X, Users, Search, Forward, Lock, ArrowLeft, Heart, Star, BellOff, ChevronUp, ChevronDown, Camera, Eye, Bookmark, Share2, CornerUpLeft, Check as Tick } from 'lucide-react';
import { AppHeader, Avatar, Modal, Button, ErrorState, Empty, ListSkeleton, fmtTime, useAsync, TextField, DropMenu, GlassTabs, ProfilePreview, clearAsyncCache } from '../components/ui';
import { callEngine } from '../calls/callEngine';
import { api, errMsg } from '../services/api';
import { accuratePosition, LOCATION_HELP } from '../services/position';
import { usable } from '../couple/fix';
import { getSocket, connectSocket, emitTyping, joinRoom, leaveRoom, subscribeCouple } from '../services/socket';
import { useUI, useAuth, useMenu, useChatPrefs, usePrivate, isMuted } from '../store';
import { Capacitor } from '@capacitor/core';
import { contactsSupported, contactsWereSynced, markContactsSynced, readPhoneContacts } from '../services/contacts';
import { useStreak, useStreakEvents } from '../streaks/hooks';
import { StreakToast, Celebration, shareMilestoneCard } from '../streaks/components';
import { EmojiPanel, AttachSheet } from '../chat/ChatPanels';
import ChatSnap from '../chat/ChatSnap';
import SnapViewer from '../chat/SnapViewer';
import { lastSeenText } from '../services/lastSeen';
import { useStoryRings } from '../media/StoryRing';

const REACTIONS = ['❤️', '😂', '😮', '😢', '👍', '🔥'];
const BARS = [8, 16, 11, 20, 14, 22, 10, 18, 12, 20, 9, 15, 21, 11, 17, 8, 14, 19, 10, 13];

export const WALLS = [
  { k: 'default', l: 'Default' },
  { k: 'sky', l: 'Sky', light: '#e8f2ff', dark: '#08121f' }, { k: 'blush', l: 'Blush', light: '#fdeef2', dark: '#1d0b11' },
  { k: 'mint', l: 'Mint', light: '#e6f7ef', dark: '#071a12' }, { k: 'sand', l: 'Sand', light: '#f6efe0', dark: '#1a1508' },
  { k: 'lilac', l: 'Lilac', light: '#f0eafd', dark: '#120c20' },
];
export const MUTES = [['8 hours', 8 * 3600e3], ['1 week', 7 * 86400e3], ['Always', -1]];
export const REASONS = ['Spam', 'Harassment or bullying', 'Inappropriate content', 'Fake account or scam', 'Something else'];
const URL_RE = /https?:\/\/[^\s]+/gi;

// ✓ sent (the other person is offline)  ·  ✓✓ delivered (they were online / have come online)  ·  orange ✓✓ seen
const SEEN_TICK = '#ff8a00';
const Ticks = ({ status }) => {
  if (status === 'read') return <CheckCheck size={17} color={SEEN_TICK} strokeWidth={2.6} className="tick seen" aria-label="Seen" />;
  if (status === 'delivered') return <CheckCheck size={17} className="tick delivered" aria-label="Delivered" />;
  return <Check size={16} className="tick sent" aria-label="Sent" />;
};

function VoiceNote({ m, mine }) {
  const [playing, setPlaying] = useState(false);
  const ref = useRef(null);
  const toggle = () => {
    if (m.src) { const a = (ref.current ||= new Audio(m.src)); playing ? a.pause() : a.play(); a.onended = () => setPlaying(false); }
    else setTimeout(() => setPlaying(false), 3000);
    setPlaying(!playing);
  };
  return (
    <div className="voice">
      <button className="play" aria-label={playing ? 'Pause' : 'Play voice message'} onClick={toggle}>{playing ? <Pause size={14} /> : <Play size={14} fill="#fff" />}</button>
      <div className="wave">{BARS.map((h, i) => <i key={i} style={{ height: h, background: mine ? '#fff' : '#1236c9', opacity: playing && i % 2 ? 0.6 : 1 }} />)}</div>
      <span style={{ fontSize: 12 }}>{m.duration}</span>
    </div>
  );
}

// A reaction / reply to a story, shown in the chat with that person
function StoryRef({ m }) {
  const reaction = m.kind === 'reaction';
  const head = m.story?.owner === 'mine' ? (reaction ? 'Reacted to your story' : 'Replied to your story') : (reaction ? 'You reacted to their story' : 'You replied to their story');
  return (
    <div className="story-ref" aria-label={head}>
      <div className="story-ref-top">
        {m.story?.src && <img src={m.story.src} alt="Story" />}
        <span><Heart size={13} fill="currentColor" /> {head}</span>
      </div>
      {reaction ? <span className="story-ref-emoji">{m.emoji || '❤️'}</span> : <span>{m.text}</span>}
    </div>
  );
}

// A one-time snap in the chat: "Tap to view" for the receiver, a status line for the sender. Once it is saved it becomes a normal photo/video.
function SnapCard({ m, mine, onView }) {
  const st = m.snap?.state || (mine ? 'sent' : 'new');
  const vid = m.type === 'video';
  const Icon = vid ? Video : Camera;
  const label = vid ? 'Video snap' : 'Snap';
  const sub = mine
    ? ({ sent: m.status === 'read' ? 'Opened' : m.status === 'delivered' ? 'Delivered' : 'Sent', opened: 'Opened', saved: 'Saved by them' }[st] || 'Sent')
    : ({ new: 'Tap to view', opened: 'Opened', saved: 'Saved' }[st] || 'Opened');
  const live = !mine && st === 'new';
  const body = (
    <>
      <span className={`snap-ic ${vid ? 'vid' : 'pic'} ${mine || !live ? 'off' : ''}`}>{live || mine ? <Icon size={20} fill={mine && st === 'sent' ? 'currentColor' : 'none'} /> : <Eye size={20} />}</span>
      <span className="snap-tx"><b>{label}</b><small>{sub}{m.duration && vid ? ` · ${m.duration}` : ''}</small></span>
    </>
  );
  return live
    ? <button type="button" className="snap-card new" aria-label={`Open ${label}. View once`} onClick={() => onView(m)}>{body}</button>
    : <div className={`snap-card ${st}`} aria-label={`${label}. ${sub}`}>{body}</div>;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const replyLabel = (m) => (m.type === 'text' ? m.text : m.type === 'image' ? 'Photo' : m.type === 'video' ? 'Video' : m.type === 'voice' ? 'Voice message' : m.type === 'story' ? 'Story' : 'Message');

function Bubble({ m, avatar, starred, mark, onLongPress, onOpen, onDouble, onViewSnap, selecting, selected, onToggle, onReply, peer }) {
  const mine = m.from === 'me';
  const timer = useRef();
  const drag = useRef(null); // swipe-to-reply state
  const [slide, setSlide] = useState(0);
  const down = () => { if (selecting) return; timer.current = setTimeout(() => onLongPress(m), 450); };
  const up = () => clearTimeout(timer.current);
  // swipe right on a message to reply to it (WhatsApp-style); a swipe past 56px opens the reply
  const press = (e) => { down(); if (!selecting) drag.current = { x: e.clientX, dx: 0 }; };
  const moveDrag = (e) => {
    const d = drag.current; if (!d) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 8) clearTimeout(timer.current);
    if (dx > 0) { d.dx = Math.min(dx, 84); setSlide(d.dx); }
  };
  const release = () => {
    up();
    const d = drag.current; drag.current = null; setSlide(0);
    if (d && d.dx >= 56 && !selecting) onReply?.(m);
  };
  const snapHidden = !!m.oneTime && !m.src; // a snap nobody can see in the chat (not opened yet, opened, or sent by me)
  const isMedia = !snapHidden && (m.type === 'video' || m.type === 'image');
  const short = m.type === 'text' && m.text.length < 34;
  const userVideo = m.type === 'video' && (m.src?.startsWith('blob:') || (!!m.oneTime && !!m.src)); // a video you picked yourself: show it uncropped too
  const pic = m.type === 'image' || userVideo;
  const cls = `bubble ${mine ? 'out' : 'in'} ${snapHidden ? 'snap-bub' : ''} ${isMedia ? 'media-card' : ''} ${pic ? 'pic' : ''} ${short ? 'inline-time' : ''}`;
  return (
    <div
      className={`mrow ${mine ? 'me' : ''} ${mark ? `mk-${mark}` : ''} ${selecting ? 'selecting' : ''} ${selected ? 'selected' : ''}`}
      data-mid={m.id}
      style={m.reaction ? { marginBottom: 10 } : undefined}
      onClickCapture={selecting ? (e) => { e.preventDefault(); e.stopPropagation(); onToggle?.(m); } : undefined}
    >
      {selecting && <span className={`msel ${selected ? 'on' : ''}`} aria-hidden>{selected && <Check size={14} strokeWidth={3} />}</span>}
      {slide > 8 && <span className="swipe-reply" style={{ opacity: Math.min(1, slide / 56) }} aria-hidden><CornerUpLeft size={18} /></span>}
      {!mine && <img className="mav" src={avatar} alt="" />}
      <div className={cls} style={slide ? { transform: `translateX(${slide}px)`, transition: 'none' } : { transition: 'transform .2s' }} onPointerDown={press} onPointerMove={moveDrag} onPointerUp={release} onPointerLeave={release} onPointerCancel={release} onContextMenu={(e) => { e.preventDefault(); if (!selecting) onLongPress(m); }} onDoubleClick={() => !selecting && onDouble?.(m)}>
        {m.replyTo && <div className="quote"><b>{m.replyTo.from === 'me' ? 'You' : peer || 'Them'}</b><span>{m.replyTo.text}</span></div>}
        {m.type === 'text' && <span>{m.text}</span>}
        {snapHidden && <SnapCard m={m} mine={mine} onView={onViewSnap} />}
        {m.type === 'story' && <StoryRef m={m} />}
        {m.type === 'voice' && <VoiceNote m={m} mine={mine} />}
        {!snapHidden && m.type === 'image' && <div className="pic-wrap"><img className="media full" src={m.src} alt="Shared" onClick={() => onOpen(m)} />{m.oneTime && <span className="snap-saved-tag"><Bookmark size={11} fill="currentColor" /> Saved</span>}<span className="pic-time">{fmtTime(m.at)}{mine && <Ticks status={m.status} />}</span></div>}
        {!snapHidden && m.type === 'video' && (
          <div style={{ position: 'relative' }} onClick={() => onOpen(m)}>
            {m.src?.startsWith('blob:') || m.oneTime ? <video className="media full" src={m.src} poster={m.poster || undefined} preload="metadata" playsInline muted /> : <img className="media" src={m.src} alt="Video" />}
            {!m.hasPlay && <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}><span style={{ width: 62, height: 62, borderRadius: '50%', background: 'rgba(255,255,255,.25)', display: 'grid', placeItems: 'center', border: '3px solid #fff' }}><Play size={26} color="#fff" fill="#fff" /></span></span>}
            <span className="media-meta"><span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Video size={18} fill="#fff" />{m.duration}</span><span>{fmtTime(m.at)}</span></span>
          </div>
        )}
        {!isMedia && <div className="time">{starred && <Star size={12} fill="currentColor" aria-label="Starred" />}{fmtTime(m.at)}{mine && <Ticks status={m.status} />}</div>}
        {m.reaction && <span className="react">{m.reaction}</span>}
      </div>
      {isMedia && !mine && !m.oneTime && <button className="fwd" aria-label="Forward" onClick={() => onOpen(m)}><Forward size={20} /></button>}
    </div>
  );
}

// Last messages of each chat, kept in memory: reopening a chat shows them instantly while the fresh ones load
const msgCache = new Map();
export function Chat() {
  const { id } = useParams();
  const nav = useNavigate();
  const notify = useUI((s) => s.notify);
  const readReceipts = useUI((s) => s.settings.readReceipts);
  const convo = useAsync(() => api.conversation(id), [id]);
  const streak = useStreak(id);
  const [cel, setCel] = useState(null);
  const [strike, setStrike] = useState(null); // changes every time a streak strikes -> the banner pops in, then bursts away
  const inputRef = useRef(null);
  useStreakEvents((d) => { // real-time: both friends see counts, ticks and celebrations as they happen
    const ev = d.events || [];
    const m = ev.find((e) => e.type === 'milestone');
    const n = ev.find((e) => e.type === 'started' || e.type === 'incremented' || e.type === 'recovered');
    if (m || n) setStrike({ at: Date.now() });
    if (m) setCel({ count: m.days, milestone: true }); // the full-screen card is kept for milestones only
  }, id);
  const [msgs, setMsgs] = useState(() => msgCache.get(id) || []);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(() => !msgCache.has(id));
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [reply, setReply] = useState(null); // message being replied to
  const [menu, setMenu] = useState(false);
  const [emoji, setEmoji] = useState(false);
  const [typing, setTyping] = useState(false);
  const [rec, setRec] = useState(null); // {secs}
  const [react, setReact] = useState(null);
  const [preview, setPreview] = useState(null);
  const [snapCam, setSnapCam] = useState(false); // chat camera (tap = photo, hold = video, sent as a one-time snap)
  const [viewing, setViewing] = useState(null); // the one-time snap being opened
  const [dd, setDd] = useState(false);
  // multi-select of messages (share / forward / delete)
  const [selecting, setSelecting] = useState(false);
  const [selIds, setSelIds] = useState(() => new Set());
  const [fwd, setFwd] = useState(false);
  const [fwdChats, setFwdChats] = useState([]);
  const [fwdPick, setFwdPick] = useState([]);
  const [delAsk, setDelAsk] = useState(false);
  const [busySel, setBusySel] = useState(false);
  useEffect(() => { setSelecting(false); setSelIds(new Set()); }, [id]);
  const [pv, setPv] = useState(null); // rect of the tapped header avatar while the photo viewer is open
  const rings = useStoryRings();
  const [sub, setSub] = useState('main');
  const [sp, setSp] = useSearchParams();
  const [sheet, setSheet] = useState(sp.get('media') === '1' ? 'media' : null); // contact | report | block | mute | theme | media | clear
  const [searching, setSearching] = useState(sp.get('search') === '1');
  const [sq, setSq] = useState('');
  const [hit, setHit] = useState(0);
  const [mtab, setMtab] = useState('media');
  const [cName, setCName] = useState(''); const [cPhone, setCPhone] = useState('');
  const [reason, setReason] = useState(REASONS[0]); const [alsoBlock, setAlsoBlock] = useState(false);
  const theme = useUI((s) => s.theme);
  const pref = useChatPrefs((s) => s.prefs[id]) || {};
  const setPref = useChatPrefs((s) => s.setPref);
  const closeMenu = useCallback(() => { setDd(false); setSub('main'); }, []);
  const starred = useMenu((s) => s.starred);
  const toggleStar = useMenu((s) => s.toggleStar);
  const [starOnly, setStarOnly] = useState(false); // chat list shows only this chat's starred messages
  const [busyStar, setBusyStar] = useState(false);
  const enterSend = useUI((s) => s.settings.enterSend) !== false; // "Enter is send" (Settings → Chats)
  const defaultReaction = useUI((s) => s.settings.defaultReaction) || '❤️';
  const listRef = useRef(null);
  const fileRef = useRef(null);
  const fileKind = useRef('image');
  const typingTimer = useRef();
  const mediaRec = useRef(null);
  const chunks = useRef([]);
  const stick = useRef(true);

  // append a message once: the send call, a socket echo and a refetch can all deliver the same message
  const addMsg = useCallback((m) => setMsgs((c) => (c.some((x) => x.id === m.id) ? c : [...c, m])), []);

  // Tell the server this chat has been seen: clears the unread badge, and the other person gets their "read" ticks.
  // Runs when the chat opens, when a new message arrives while it is open, and when you come back to the app.
  const seenTimer = useRef();
  const markSeen = useCallback(() => {
    clearTimeout(seenTimer.current);
    seenTimer.current = setTimeout(() => {
      if (document.hidden) return;
      api.markRead(id).then(() => { clearAsyncCache(); window.dispatchEvent(new Event('smu:chats-changed')); }).catch(() => {});
    }, 250);
  }, [id]);
  useEffect(() => {
    const onVis = () => { if (!document.hidden) markSeen(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { document.removeEventListener('visibilitychange', onVis); clearTimeout(seenTimer.current); };
  }, [markSeen]);

  const load = useCallback(async (p) => {
    try {
      const r = await api.messages(id, p);
      const items = r.items || r;
      setMsgs((cur) => (p === 1 ? [...items] : [...items, ...cur.filter((x) => !items.some((i) => i.id === x.id))]));
      setHasMore(!!r.hasMore); setPage(p); setError('');
      if (p === 1) markSeen();
    } catch (e) {
      // a locked chat opened from a profile or notification: ask for the PIN, then open it from Locked Chats
      if (e?.response?.status === 423) { msgCache.delete(id); usePrivate.getState().lock(); nav('/private/locked', { replace: true, state: { open: id } }); return; }
      if (!msgCache.has(id)) setError(errMsg(e));
    } finally { setLoading(false); }
  }, [id, markSeen, nav]);
  // Open the chat: show what we remember at once (if anything), then fetch the real latest messages
  useEffect(() => { const c = msgCache.get(id); setMsgs(c || []); setLoading(!c); load(1); }, [load]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (msgs.length) msgCache.set(id, msgs.slice(-60)); }, [id, msgs]);

  // Fetch the newest messages and merge them in WITHOUT dropping older pages already loaded. Used when the app comes back to the
  // foreground or the socket reconnects: messages that arrived while the app was closed were never pushed through the socket.
  const refreshLatest = useCallback(async () => {
    try {
      const r = await api.messages(id, 1); const items = r.items || r;
      setMsgs((cur) => {
        if (!cur.length || !items.some((i) => cur.some((c) => c.id === i.id))) return [...items]; // nothing in common: the gap is big, start from the latest page
        const fresh = new Map(items.map((m) => [m.id, m])); const have = new Set(cur.map((m) => m.id));
        return [...cur.map((m) => (fresh.has(m.id) ? { ...m, ...fresh.get(m.id) } : m)), ...items.filter((m) => !have.has(m.id))];
      });
      setError('');
      if (items.some((m) => m.from === 'them')) markSeen();
    } catch { /* offline: the next resume tries again */ }
  }, [id, markSeen]);

  // real-time. The socket may not exist yet when a chat is opened straight from a notification or right after start-up, so we
  // connect here instead of giving up (that was why new messages only showed after leaving and re-entering the chat).
  useEffect(() => {
    const s = getSocket() || connectSocket(); if (!s) return undefined;
    const join = () => joinRoom(id); // rooms are per connection: after every reconnect the server has forgotten this one
    join(); s.on('connect', join);
    const onNew = (m) => { if (m.conversationId === id || !m.conversationId) { addMsg(m); stick.current = true; if (m.from === 'them') markSeen(); } };
    const onStatus = ({ id: mid, status }) => setMsgs((c) => c.map((m) => (m.id === mid ? { ...m, status } : m)));
    const onTyping = ({ conversationId, on, typing: t }) => conversationId === id && setTyping(!!(t ?? on)); // the server sends { typing }
    const onReact = ({ messageId, emoji: e }) => setMsgs((c) => c.map((m) => (m.id === messageId ? { ...m, reaction: e } : m)));
    const onSnap = (m) => { if (m?.id && (m.conversationId === id || !m.conversationId)) setMsgs((c) => c.map((x) => (x.id === m.id ? { ...x, ...m, src: m.src } : x))); };
    const onEdited = (m) => { if (m?.id && m.conversationId === id) setMsgs((c) => c.map((x) => (x.id === m.id ? { ...x, ...m } : x))); };
    const onDeleted = ({ id: mid, conversationId }) => { if (conversationId === id) setMsgs((c) => c.map((x) => (x.id === mid ? { ...x, deleted: true, text: '', src: undefined } : x))); };
    const onCleared = ({ conversationId, by }) => { if (conversationId === id) { setMsgs([]); msgCache.delete(id); if (by && by !== useAuth.getState().user?.id) notify('This chat was cleared by the other person'); } };
    const onResume = () => { join(); refreshLatest(); };
    s.on('conversation:cleared', onCleared);
    s.on('message:snap', onSnap); s.on('message:edited', onEdited); s.on('message:deleted', onDeleted);
    s.on('message:new', onNew); s.on('message:status', onStatus); s.on('typing', onTyping); s.on('message:reaction', onReact);
    window.addEventListener('smu:resume', onResume);
    return () => { leaveRoom(id); window.dispatchEvent(new Event('smu:chats-changed')); window.removeEventListener('smu:resume', onResume); s.off('connect', join); s.off('conversation:cleared', onCleared); s.off('message:snap', onSnap); s.off('message:edited', onEdited); s.off('message:deleted', onDeleted); s.off('message:new', onNew); s.off('message:status', onStatus); s.off('typing', onTyping); s.off('message:reaction', onReact); };
  }, [id, refreshLatest]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (stick.current) listRef.current?.scrollTo({ top: listRef.current.scrollHeight }); }, [msgs, typing]);
  const onScroll = (e) => {
    const el = e.currentTarget;
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (el.scrollTop < 40 && hasMore && !loading) { setLoading(true); load(page + 1); }
  };

  const send = async () => {
    const t = text.trim(); if (!t) return;
    const replyTo = reply;
    setText(''); setReply(null); setEmoji(false); emitTyping(id, false); stick.current = true;
    const body = { type: 'text', text: t, ...(replyTo && UUID_RE.test(replyTo.id) ? { replyToId: replyTo.id } : {}) };
    try { const m = await api.sendMessage(id, body); addMsg(m); simulateReply(); }
    catch (e) { setText(t); setReply(replyTo); notify(errMsg(e)); }
  };
  // demo-mode nicety so typing/real-time UI is visible without a backend
  const simulateReply = () => {
    if (getSocket()) return;
    setTimeout(() => setTyping(true), 600);
    setTimeout(() => { setTyping(false); const rid = Math.random().toString(36).slice(2); setMsgs((c) => [...c.map((m) => ({ ...m, status: m.from === 'me' ? 'read' : m.status })), { id: rid, from: 'them', type: 'text', text: 'Love that! 💜', at: new Date().toISOString() }]); if (convo.data?.friendId) api.recordStreakActivity(id, { id: rid, userId: convo.data.friendId, kind: 'text', text: 'Love that! 💜' }).catch(() => {}); }, 2400);
  };
  // Real calls: the buttons used to just show a "Calling…" toast and never contacted the server.
  const startCall = (video) => {
    const c = convo.data;
    if (!c) return notify('Loading chat… try again in a moment');
    if (c.type === 'group') return notify('Group calls are not supported yet. Open a member’s chat to call them.');
    callEngine.start({ conversationId: id, peerId: c.friendId, name: c.name, avatar: c.avatar, video });
  };
  const onType = (v) => {
    setText(v); emitTyping(id, true);
    clearTimeout(typingTimer.current); typingTimer.current = setTimeout(() => emitTyping(id, false), 1500);
  };

  const pick = (kind) => { fileKind.current = kind; setMenu(false); fileRef.current.accept = kind === 'video' ? 'video/*' : 'image/*'; if (kind === 'camera') fileRef.current.setAttribute('capture', 'environment'); else fileRef.current.removeAttribute('capture'); fileRef.current.click(); };
  const onFile = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    const type = f.type.startsWith('video') ? 'video' : 'image';
    try { const m = await api.sendMedia(id, f, type); addMsg(m); stick.current = true; } catch (er) { notify(errMsg(er)); }
  };

  // Called by the camera: throws on failure so the camera stays open and the person can retry
  const sendSnap = async (file, type, durationMs) => { const m = await api.sendSnap(id, file, type, durationMs); addMsg(m); stick.current = true; };
  const patchMsg = (mid, patch) => setMsgs((c) => c.map((x) => (x.id === mid ? { ...x, ...patch } : x)));
  const sendFiles = async (files) => {
    setMenu(false);
    for (const f of files) {
      const type = f.type.startsWith('video') ? 'video' : f.type.startsWith('image') ? 'image' : null;
      if (!type) { notify('Only photos and videos can be sent for now'); continue; }
      try { const m = await api.sendMedia(id, f, type); addMsg(m); stick.current = true; } catch (er) { notify(errMsg(er)); }
    }
  };
  const sendLocation = async () => {
    setMenu(false);
    notify('Getting your location…');
    try {
      const fix = await accuratePosition();
      if (!usable(fix)) return notify(LOCATION_HELP.inaccurate);
      const m = await api.sendMessage(id, { type: 'text', text: `📍 https://maps.google.com/?q=${fix.latitude},${fix.longitude}` }); addMsg(m); stick.current = true;
    } catch (er) { notify(LOCATION_HELP[er.kind] || errMsg(er)); }
  };
  const sendContact = async (name, phone) => {
    setMenu(false);
    try { const m = await api.sendMessage(id, { type: 'text', text: `👤 ${name}${phone ? `\n📞 ${phone}` : ''}` }); addMsg(m); stick.current = true; } catch (er) { notify(errMsg(er)); }
  };
  const backspace = () => setText((t) => {
    const parts = typeof Intl !== 'undefined' && Intl.Segmenter ? Array.from(new Intl.Segmenter().segment(t), (x) => x.segment) : Array.from(t);
    parts.pop(); return parts.join('');
  });
  const toggleEmoji = () => {
    if (emoji) { setEmoji(false); inputRef.current?.focus(); return; }
    setMenu(false); setEmoji(true); inputRef.current?.blur();
  };

  // voice recording
  useEffect(() => {
    if (!rec) return;
    const t = setInterval(() => setRec((r) => r && { ...r, secs: r.secs + 1 }), 1000);
    return () => clearInterval(t);
  }, [rec ? 1 : 0]); // eslint-disable-line
  const startRec = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream); chunks.current = [];
      mr.ondataavailable = (e) => chunks.current.push(e.data);
      mr.start(); mediaRec.current = mr; setRec({ secs: 0 });
    } catch { notify('Microphone permission is needed to record'); }
  };
  const stopRec = (cancel) => {
    const mr = mediaRec.current; const secs = rec?.secs || 0; setRec(null);
    if (!mr) return;
    mr.onstop = async () => {
      mr.stream.getTracks().forEach((t) => t.stop());
      if (cancel || secs < 1) return;
      const file = new File(chunks.current, 'voice.webm', { type: 'audio/webm' });
      try { const m = await api.sendMedia(id, file, 'voice'); m.duration = `0:${String(secs).padStart(2, '0')}`; addMsg(m); } catch (er) { notify(errMsg(er)); }
    };
    mr.stop();
  };

  const reactTo = async (m, emo) => {
    setMsgs((c) => c.map((x) => (x.id === m.id ? { ...x, reaction: emo } : x)));
    try { await api.react(id, m.id, emo); } catch (e) { notify(errMsg(e)); }
  };
  const doReact = (emo) => { const m = react; setReact(null); reactTo(m, emo); };

  const c = convo.data;
  const direct = c && c.type !== 'group' && c.type !== 'couple';
  const muted = isMuted(pref);
  const blocked = !!pref.blocked;
  // saved = added via the menu, or the chat is titled with a name (an unsaved number is titled with the number itself)
  const saved = !!pref.contact || (!!c?.name && !/^[+\d\s()-]{6,}$/.test(c.name.trim()));
  const wall = WALLS.find((w) => w.k === pref.wall && w.light);
  const needle = sq.trim().toLowerCase();
  const matches = needle ? msgs.filter((m) => m.type === 'text' && m.text.toLowerCase().includes(needle)).map((m) => m.id) : [];
  useEffect(() => { setHit(Math.max(0, matches.length - 1)); }, [needle, matches.length]); // eslint-disable-line
  useEffect(() => {
    if (!searching || !matches.length) return;
    stick.current = false;
    listRef.current?.querySelector(`[data-mid="${matches[hit]}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [hit, searching, matches.length]); // eslint-disable-line
  const step = (d) => matches.length && setHit((h) => (h + d + matches.length) % matches.length);
  useEffect(() => { if (sp.get('search') === '1' || sp.get('media') === '1') setSp({}, { replace: true }); }, []); // eslint-disable-line
  const closeSearch = () => { setSearching(false); setSq(''); };

  const openContact = () => { setCName(pref.contact?.name || c?.name || ''); setCPhone(pref.contact?.phone || ''); setSheet('contact'); };
  const saveContact = () => { if (!cName.trim()) return; setPref(id, { contact: { name: cName.trim(), phone: cPhone.trim() } }); setSheet(null); notify('Saved to contacts'); };
  const sendReport = () => { setPref(id, { reported: true, ...(alsoBlock ? { blocked: true } : {}) }); setSheet(null); notify(alsoBlock ? 'Reported and blocked' : 'Report sent'); };
  const exportChat = () => {
    if (!msgs.length) return notify('Nothing to export');
    const body = (m) => (m.type === 'text' ? m.text : m.oneTime && !m.src ? '<Snap omitted>' : m.type === 'image' ? '<Photo omitted>' : m.type === 'video' ? '<Video omitted>' : '<Voice message omitted>');
    const lines = msgs.map((m) => { const d = new Date(m.at); return `${isNaN(d) ? '' : `${d.toLocaleDateString()}, ${fmtTime(m.at)} - `}${m.from === 'me' ? 'You' : c?.name || 'Them'}: ${body(m)}`; });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain' }));
    a.download = `SendMeU chat with ${c?.name || 'chat'}.txt`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000); notify('Chat exported');
  };
  const addShortcut = async () => {
    try { await navigator.clipboard.writeText(`${window.location.origin}/chats/${id}`); notify('Chat link copied. Add it to your home screen from your browser menu'); } catch { notify('Could not copy the chat link'); }
  };

  const chatStars = starred.filter((x) => x.convoId === id);
  const starIds = new Set(chatStars.map((x) => x.id));

  const mainItems = [
    { key: 'select', label: 'Select messages', onSelect: () => startSelect() },
    { key: 'media', label: 'Media, links, and docs', onSelect: () => { setMtab('media'); setSheet('media'); } },
    { key: 'starred', label: chatStars.length ? `Starred (${chatStars.length})` : 'Starred', onSelect: () => setSheet('starred') },
    ...(direct ? [saved
      ? { key: 'contact', label: 'View contact', onSelect: () => nav(c?.friendId ? `/people/${c.friendId}` : `/chats/${id}/info`) }
      : { key: 'contact', label: 'Add to contacts', onSelect: openContact }] : []),
    { key: 'search', label: 'Search', onSelect: () => { setSearching(true); setSq(''); } },
    { key: 'report', label: 'Report', onSelect: () => { setReason(REASONS[0]); setAlsoBlock(false); setSheet('report'); } },
    ...(direct ? [{ key: 'block', label: blocked ? 'Unblock' : 'Block', onSelect: () => (blocked ? (setPref(id, { blocked: false }), notify('Contact unblocked')) : setSheet('block')) }] : []),
    { key: 'mute', label: muted ? 'Unmute notifications' : 'Mute notifications', onSelect: () => (muted ? (setPref(id, { mutedUntil: null }), notify('Notifications on')) : setSheet('mute')) },
    { key: 'theme', label: 'Chat theme', onSelect: () => setSheet('theme') },
    c?.locked
      ? { key: 'lock', label: 'Unlock chat', onSelect: async () => { try { await api.lockChat(id, false); clearAsyncCache(); notify('Chat moved back to Chats'); nav('/private/locked', { replace: true }); } catch (e) { notify(errMsg(e)); } } }
      : { key: 'lock', label: 'Lock chat', onSelect: async () => { try { await api.lockChat(id, true); msgCache.delete(id); clearAsyncCache(); notify('Chat moved to Private Space'); nav('/home', { replace: true }); } catch (e) { notify(errMsg(e)); } } },
    { key: 'more', label: 'More', keepOpen: true, arrow: true, onSelect: () => setSub('more') },
  ];
  const moreItems = [
    { key: 'starmsgs', label: 'Starred messages', onSelect: () => { setStarOnly(true); setSearching(false); } },
    { key: 'delstar', label: 'Delete starred', onSelect: () => (chatStars.length ? setSheet('delstar') : notify('No starred messages')) },
    { key: 'clear', label: 'Clear chat', onSelect: () => setSheet('clear') },
    { key: 'export', label: 'Export chat', onSelect: exportChat },
    { key: 'shortcut', label: 'Add shortcut', onSelect: addShortcut },
    { key: 'settings', label: 'Chat settings', onSelect: () => nav('/you/chats') },
  ];
  // starred messages that are not on screen yet (older pages) are rebuilt from what was saved when they were starred
  const starMsgs = [...msgs.filter((m) => starIds.has(m.id)), ...chatStars.filter((x) => !msgs.some((m) => m.id === x.id)).map((x) => ({ id: x.id, from: x.from, type: x.type, text: x.text, src: x.src, at: x.at || x.starredAt }))]
    .sort((a, b) => new Date(a.at) - new Date(b.at));
  const shownMsgs = starOnly ? starMsgs : msgs;
  const starLabel = (m) => (m.type === 'text' ? m.text : m.type === 'image' ? '📷 Photo' : m.type === 'video' ? '🎥 Video' : '🎤 Voice message');
  const unstarOne = (m) => { toggleStar({ id: m.id, convoId: id }); notify('Removed from starred'); };
  const deleteStarred = async () => {
    const ids = chatStars.map((x) => x.id);
    if (!ids.length) { setSheet(null); return notify('No starred messages'); }
    setBusyStar(true);
    let failed = 0;
    for (const mid of ids) { try { await api.deleteMessage(mid, 'me'); } catch (e) { failed += 1; } }
    useMenu.setState((st) => ({ starred: st.starred.filter((x) => x.convoId !== id) }));
    setMsgs((cur) => cur.filter((m) => !ids.includes(m.id)));
    setBusyStar(false); setSheet(null); setStarOnly(false);
    notify(failed ? `${ids.length - failed} starred deleted, ${failed} failed` : `${ids.length} starred ${ids.length === 1 ? 'message' : 'messages'} deleted`);
    window.dispatchEvent(new Event('smu:chats-changed'));
  };
  // ── message selection ──
  const selMsgs = msgs.filter((m) => selIds.has(m.id));
  const allMine = selMsgs.length > 0 && selMsgs.every((m) => m.from === 'me');
  const startSelect = (m) => { setSelecting(true); setSelIds(new Set(m ? [m.id] : [])); setReact(null); setDd(false); };
  const exitSelect = () => { setSelecting(false); setSelIds(new Set()); setFwd(false); setDelAsk(false); };
  const toggleSel = (m) => setSelIds((prev) => { const n = new Set(prev); if (n.has(m.id)) n.delete(m.id); else n.add(m.id); return n; });
  const openForward = async () => {
    setFwdPick([]); setFwd(true);
    try { const list = await api.conversations(); setFwdChats(Array.isArray(list) ? list : []); } catch (e) { notify(errMsg(e)); }
  };
  const doForward = async () => {
    if (!fwdPick.length || !selMsgs.length) return;
    setBusySel(true);
    let failed = 0;
    for (const m of selMsgs) { try { await api.forwardMessage(m.id, fwdPick); } catch { failed += 1; } }
    setBusySel(false);
    const n = selMsgs.length;
    exitSelect();
    notify(failed ? `${n - failed} forwarded, ${failed} failed` : `${n} ${n === 1 ? 'message' : 'messages'} forwarded`);
    window.dispatchEvent(new Event('smu:chats-changed'));
  };
  const shareSel = async () => {
    const text = selMsgs.filter((m) => m.type === 'text').map((m) => m.text).join('\n');
    if (!text) return notify('Only text can be shared outside the app. Use Forward for photos and videos');
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); notify('Copied'); }
    } catch { /* share cancelled */ }
  };
  const deleteSel = async (scope) => {
    setBusySel(true);
    const done = [];
    let failed = 0;
    for (const m of selMsgs) { try { await api.deleteMessage(m.id, scope); done.push(m.id); } catch { failed += 1; } }
    setMsgs((cur) => cur.filter((m) => !done.includes(m.id)));
    setBusySel(false);
    exitSelect();
    notify(failed ? `${done.length} deleted, ${failed} failed` : `${done.length} ${done.length === 1 ? 'message' : 'messages'} deleted`);
  };
  const mediaMsgs = msgs.filter((m) => (m.type === 'image' || m.type === 'video') && m.src);
  const linkMsgs = msgs.filter((m) => m.type === 'text' && (m.text.match(URL_RE) || []).length);
  return (
    <div className="screen chat-bg" style={wall ? { background: theme === 'dark' ? wall.dark : wall.light } : undefined}>
      {c && pv && <ProfilePreview contact={{ id, name: c.name, avatar: c.avatar }} from={pv} onClose={() => setPv(null)} />}
      {selecting && (
        <header className="sel-head" role="toolbar" aria-label={`${selIds.size} selected`}>
          <button type="button" className="cv-circle" aria-label="Exit selection" onClick={exitSelect}><X size={24} /></button>
          <span className="sel-count">{selIds.size} selected</span>
          <div className="sel-acts">
            <button type="button" aria-label="Forward" disabled={!selIds.size || busySel} onClick={openForward}><Forward size={22} /></button>
            <button type="button" aria-label="Share" disabled={!selIds.size} onClick={shareSel}><Share2 size={22} /></button>
            <button type="button" aria-label="Delete" disabled={!selIds.size || busySel} onClick={() => setDelAsk(true)}><Trash2 size={22} /></button>
          </div>
        </header>
      )}
      <header className="chat-head cv-head" style={selecting ? { display: 'none' } : undefined}>
        <button className="cv-circle" aria-label="Back" onClick={() => nav(-1)}><ArrowLeft size={28} /></button>
        <div className="head-open cv-headpill" role="group" aria-label={`${c?.name || 'contact'} header`}>
          {c && <button className="head-av" aria-label={rings[c.friendId] ? `View ${c.name}'s story` : `View ${c.name} profile picture`} onClick={(e) => { const g = rings[c.friendId]; if (g) nav(`/stories?u=${encodeURIComponent(g.id)}`); else setPv(e.currentTarget.querySelector('img').getBoundingClientRect()); }}><span style={{ position: 'relative', display: 'inline-flex' }}><img className={rings[c.friendId] ? `story-ring ${rings[c.friendId].seen ? 'seen' : ''}` : ''} src={c.avatar} alt="" style={{ width: 48, height: 48, borderRadius: '50%', objectFit: 'cover' }} />{c.online && <i className="dot-online" style={{ width: 13, height: 13, right: 0, bottom: 1 }} />}</span></button>}
          <button className="head-name" aria-label={`Open ${c?.name || 'contact'} info`} onClick={() => c && nav(`/chats/${id}/info`)}>
            <div className="who">
              <b>{c?.name}{c?.heart && ' ❤️'}{muted && <BellOff size={14} aria-label="Muted" style={{ marginLeft: 6, opacity: .7 }} />}</b>
              {typing
                ? <small className="cv-status on"><span className="cv-dots" aria-hidden><i /><i /><i /></span> typing</small>
                : <small className={`cv-status ${c?.online ? 'on' : ''}`}>{c?.type === 'group' ? 'Group · tap for info' : c?.online ? 'online' : lastSeenText(c?.lastSeen)}</small>}
            </div>
          </button>
        </div>
        <div className="cv-actions">
          <button className="cv-hbtn" aria-label="Video call" onClick={() => startCall(true)}><Video size={27} /></button>
          <button className="cv-hbtn" aria-label="Voice call" onClick={() => startCall(false)}><Phone size={27} /></button>
          <span className="more-wrap">
            <button className="cv-hbtn" aria-label="More" aria-haspopup="menu" aria-expanded={dd} onClick={() => { setSub('main'); setDd((v) => !v); }}><MoreVertical size={27} /></button>
            <DropMenu open={dd} onClose={closeMenu} items={sub === 'more' ? moreItems : mainItems} label="Chat menu" />
          </span>
        </div>
      </header>
      {direct && !blocked && <StreakToast s={streak.data} strike={strike} onMessage={() => inputRef.current?.focus()} onPhoto={() => pick('image')} />}
      {cel && <Celebration event={cel} friendName={c?.name || 'your friend'} onClose={() => setCel(null)} onShare={() => shareMilestoneCard({ days: cel.count, friendName: c?.name || 'a friend' }).then((r) => r === 'saved' && notify('Card saved'))} />}
      {searching && (
        <div className="chat-search">
          <label className="input"><Search size={16} /><input autoFocus placeholder="Search in chat" value={sq} onChange={(e) => setSq(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && step(e.shiftKey ? -1 : 1)} /></label>
          <small aria-live="polite">{needle ? `${matches.length ? hit + 1 : 0}/${matches.length}` : ''}</small>
          <button className="icon-btn" aria-label="Previous match" disabled={!matches.length} onClick={() => step(-1)}><ChevronUp size={22} /></button>
          <button className="icon-btn" aria-label="Next match" disabled={!matches.length} onClick={() => step(1)}><ChevronDown size={22} /></button>
          <button className="icon-btn" aria-label="Close search" onClick={closeSearch}><X size={22} /></button>
        </div>
      )}

      {starOnly && (
        <div className="star-banner" role="status">
          <Star size={16} fill="currentColor" /><span>Starred messages · {starMsgs.length}</span>
          <button type="button" onClick={() => setStarOnly(false)}>Show all</button>
        </div>
      )}
      <div className="msgs" ref={listRef} onScroll={onScroll}>
        {loading && msgs.length === 0 && <ListSkeleton n={3} />}
        {error && <ErrorState message={error} onRetry={() => load(1)} />}
        {hasMore && <button className="btn-ghost" onClick={() => load(page + 1)}>Load earlier messages</button>}
        {!loading && !error && starOnly && starMsgs.length === 0 && <Empty icon={Star} title="No starred messages" text="Tap and hold a message, then choose Star message." />}
        {!loading && !error && !starOnly && msgs.length === 0 && <Empty title="No messages yet" text="Say hello 👋" />}
        {needle && matches.length === 0 && <span className="day-chip">No messages found</span>}
        {shownMsgs.length > 0 && <span className="day-chip">{starOnly ? 'Starred' : 'Today'}</span>}
        {shownMsgs.map((m) => <Bubble key={m.id} m={m} avatar={c?.avatar} starred={starred.some((x) => x.id === m.id)} mark={matches.includes(m.id) ? (m.id === matches[hit] ? 'cur' : 'hit') : undefined} onLongPress={setReact} onOpen={setPreview} onDouble={(x) => reactTo(x, defaultReaction)} onViewSnap={setViewing} selecting={selecting} selected={selIds.has(m.id)} onToggle={toggleSel} onReply={setReply} peer={c?.name} />)}
        {typing && <div className="mrow"><img className="mav" src={c?.avatar} alt="" /><div className="typing" aria-label="Typing" style={{ alignSelf: 'auto' }}><i /><i /><i /></div></div>}
      </div>

      {menu && <AttachSheet onClose={() => setMenu(false)} onSend={sendFiles} onCamera={() => pick('camera')} onLocation={sendLocation} onContact={sendContact} notify={notify} />}
      <input ref={fileRef} type="file" hidden onChange={onFile} />

      {blocked ? (
        <div className="block-bar"><span>You blocked {c?.name}. Unblock to send messages.</span><Button className="btn-sm" onClick={() => { setPref(id, { blocked: false }); notify('Contact unblocked'); }}>Unblock</Button></div>
      ) : rec ? (
        <div className="composer cv">
          <div className="cv-pill">
            <button type="button" aria-label="Cancel recording" onClick={() => stopRec(true)}><Trash2 size={24} color="#ff3b5c" /></button>
            <span className="cv-rec">● Recording 0:{String(rec.secs).padStart(2, '0')}</span>
          </div>
          <button type="button" className="cv-mic rec" aria-label="Send voice message" onClick={() => stopRec(false)}><Send size={22} /></button>
        </div>
      ) : (
        <div className={`composer cv ${emoji ? 'with-panel' : ''}`}>
          {reply && (
            <div className="reply-bar" role="status">
              <CornerUpLeft size={18} />
              <div className="rb-text"><b>Replying to {reply.from === 'me' ? 'yourself' : c?.name || 'them'}</b><span>{replyLabel(reply)}</span></div>
              <button type="button" aria-label="Cancel reply" onClick={() => setReply(null)}><X size={18} /></button>
            </div>
          )}
          <div className="cv-pill">
            <button type="button" aria-label={emoji ? 'Show keyboard' : 'Emoji'} onClick={toggleEmoji}>{emoji ? <Keyboard size={30} strokeWidth={1.8} /> : <Smile size={30} strokeWidth={1.8} />}</button>
            <input ref={inputRef} placeholder="Message" aria-label="Message" value={text} onFocus={() => setEmoji(false)} onChange={(e) => onType(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && enterSend && send()} />
            {!text.trim() && <button type="button" aria-label="Attach" onClick={() => { setMenu(!menu); setEmoji(false); }}><Paperclip size={28} strokeWidth={1.8} /></button>}
            {!text.trim() && <button type="button" className="cv-cam" aria-label="Open camera" onClick={() => { setMenu(false); setEmoji(false); setSnapCam(true); }}><Camera size={28} strokeWidth={1.8} /></button>}
          </div>
          {text.trim() ? <button type="button" className="cv-mic" aria-label="Send" onClick={send}><Send size={24} /></button> : <button type="button" className="cv-mic" aria-label="Record voice message" onClick={startRec}><Mic size={28} /></button>}
        </div>
      )}
      {emoji && !blocked && !rec && <EmojiPanel onPick={(e) => setText((t) => t + e)} onBackspace={backspace} notify={notify} />}

      <Modal open={!!react} onClose={() => setReact(null)} title="React">
        <div style={{ display: 'flex', justifyContent: 'space-around', fontSize: 30 }}>{REACTIONS.map((e) => <button key={e} onClick={() => doReact(e)} aria-label={`React ${e}`}>{e}</button>)}</div>
        {react && (() => {
          const isStar = starred.some((x) => x.id === react.id);
          return <Button variant="outline" style={{ marginTop: 16 }} onClick={() => {
            toggleStar({ id: react.id, convoId: id, convoName: c?.name, avatar: c?.avatar, from: react.from, type: react.type, text: react.text, src: react.src && !react.src.startsWith('blob:') ? react.src : undefined, at: react.at });
            setReact(null); notify(isStar ? 'Removed from starred' : 'Message starred');
          }}><Star size={16} fill={isStar ? 'currentColor' : 'none'} style={{ marginRight: 8 }} />{isStar ? 'Unstar message' : 'Star message'}</Button>;
        })()}
        {react?.type === 'text' && <Button variant="outline" style={{ marginTop: 10 }} onClick={() => { navigator.clipboard?.writeText(react.text); setReact(null); notify('Copied'); }}>Copy text</Button>}
        {react && <Button variant="outline" style={{ marginTop: 10 }} onClick={() => startSelect(react)}>Select messages</Button>}
      </Modal>
      <Modal open={fwd} onClose={() => setFwd(false)} title={`Forward ${selMsgs.length} ${selMsgs.length === 1 ? 'message' : 'messages'}`}>
        <div role="group" aria-label="Choose chats">
          {fwdChats.length === 0 && <p className="muted">No chats to forward to</p>}
          {fwdChats.map((cv) => {
            const on = fwdPick.includes(cv.id);
            return (
              <button key={cv.id} type="button" role="checkbox" aria-checked={on} className="yp-chk" onClick={() => setFwdPick((p) => (p.includes(cv.id) ? p.filter((x) => x !== cv.id) : [...p, cv.id]))}>
                <span className={`box ${on ? 'on' : ''}`}>{on && <Check size={16} strokeWidth={3} />}</span>{cv.name}
              </button>
            );
          })}
        </div>
        <Button style={{ marginTop: 12 }} disabled={!fwdPick.length || busySel} onClick={doForward}>{busySel ? 'Forwarding…' : 'Forward'}</Button>
      </Modal>
      <Modal open={delAsk} onClose={() => setDelAsk(false)} title={`Delete ${selMsgs.length} ${selMsgs.length === 1 ? 'message' : 'messages'}?`}>
        <Button variant="outline" disabled={busySel} onClick={() => deleteSel('me')}>Delete for me</Button>
        {allMine && <Button variant="outline" style={{ marginTop: 10, color: '#ff4d6d' }} disabled={busySel} onClick={() => deleteSel('everyone')}>Delete for everyone</Button>}
        <p className="muted" style={{ marginTop: 10 }}>Delete for everyone works within 48 hours of sending. Other people keep their copies if you delete for me.</p>
      </Modal>
      <Modal open={sheet === 'contact'} onClose={() => setSheet(null)} title={pref.contact ? 'Edit contact' : 'Add to contacts'}>
        <TextField placeholder="Name" maxLength={40} value={cName} onChange={(e) => setCName(e.target.value)} />
        <TextField placeholder="Phone number (optional)" inputMode="tel" maxLength={20} value={cPhone} onChange={(e) => setCPhone(e.target.value.replace(/[^0-9+\- ]/g, ''))} />
        <Button disabled={!cName.trim()} onClick={saveContact}>Save</Button>
        {pref.contact && <Button variant="outline" style={{ marginTop: 10 }} onClick={() => { setPref(id, { contact: null }); setSheet(null); notify('Removed from contacts'); }}>Remove from contacts</Button>}
      </Modal>
      <Modal open={sheet === 'report'} onClose={() => setSheet(null)} title={`Report ${c?.name || ''}`}>
        <div className="mp-pick" role="radiogroup" aria-label="Reason">
          {REASONS.map((r) => <button key={r} type="button" role="radio" aria-checked={reason === r} className={`mp-pick-row ${reason === r ? 'on' : ''}`} onClick={() => setReason(r)}><span className="grow">{r}</span><span className="mp-check">{reason === r && <Tick size={16} strokeWidth={3} />}</span></button>)}
        </div>
        {direct && !blocked && <label className="check" style={{ margin: '12px 4px' }}><input type="checkbox" checked={alsoBlock} onChange={(e) => setAlsoBlock(e.target.checked)} /> Also block this contact</label>}
        <Button style={{ marginTop: 8 }} onClick={sendReport}>Send report</Button>
      </Modal>
      <Modal open={sheet === 'block'} onClose={() => setSheet(null)} title={`Block ${c?.name || ''}?`}>
        <p className="muted" style={{ marginBottom: 16 }}>You will not be able to send messages in this chat until you unblock.</p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <Button variant="outline" onClick={() => setSheet(null)}>Cancel</Button>
          <Button variant="danger" onClick={() => { setPref(id, { blocked: true }); setSheet(null); notify('Contact blocked'); }}>Block</Button>
        </div>
      </Modal>
      <Modal open={sheet === 'mute'} onClose={() => setSheet(null)} title="Mute notifications">
        <div className="mp-pick" role="radiogroup" aria-label="Duration">
          {MUTES.map(([l, ms]) => <button key={l} type="button" role="radio" aria-checked="false" className="mp-pick-row" onClick={() => { setPref(id, { mutedUntil: ms === -1 ? -1 : Date.now() + ms }); setSheet(null); notify(`Muted for ${l.toLowerCase()}`.replace('for always', 'always')); }}><span className="grow">{l}</span></button>)}
        </div>
      </Modal>
      <Modal open={sheet === 'theme'} onClose={() => setSheet(null)} title="Chat theme">
        <div className="wall-grid" role="radiogroup" aria-label="Wallpaper">
          {WALLS.map((w) => {
            const on = (pref.wall || 'default') === w.k;
            return <button key={w.k} type="button" role="radio" aria-checked={on} className={on ? 'on' : ''} onClick={() => { setPref(id, { wall: w.k }); notify(w.k === 'default' ? 'Default theme' : `${w.l} theme`); }}><i style={{ background: w.light ? (theme === 'dark' ? w.dark : w.light) : 'var(--bg)' }}>{on && <Tick size={18} strokeWidth={3} />}</i><span>{w.l}</span></button>;
          })}
        </div>
      </Modal>
      <Modal open={sheet === 'media'} onClose={() => setSheet(null)} title="Media, links, and docs">
        <GlassTabs label="Shared items" items={[['media', 'Media', mediaMsgs.length], ['links', 'Links', linkMsgs.length], ['docs', 'Docs']]} value={mtab} onChange={setMtab} />
        <div style={{ marginTop: 12, minHeight: 120 }}>
          {mtab === 'media' && (mediaMsgs.length ? <div className="media-grid">{mediaMsgs.map((m) => <button key={m.id} aria-label={`Open ${m.type}`} onClick={() => { setSheet(null); setPreview(m); }}>{m.src.startsWith('blob:') && m.type === 'video' ? <video src={m.src} /> : <img src={m.src} alt="" />}</button>)}</div> : <Empty icon={Img} title="No media" text="Photos and videos you share will appear here." />)}
          {mtab === 'links' && (linkMsgs.length ? linkMsgs.map((m) => (m.text.match(URL_RE) || []).map((u, i) => <a key={`${m.id}${i}`} className="menu-row" href={u} target="_blank" rel="noreferrer noopener" style={{ wordBreak: 'break-all' }}>{u}</a>)) : <Empty title="No links" text="Links shared in this chat will appear here." />)}
          {mtab === 'docs' && <Empty title="No documents" text="Documents shared in this chat will appear here." />}
        </div>
      </Modal>
      <Modal open={sheet === 'starred'} onClose={() => setSheet(null)} title="Starred messages">
        {chatStars.length === 0
          ? <Empty icon={Star} title="No starred messages" text="Tap and hold a message in this chat, then choose Star message." />
          : <div className="star-list">
            {starMsgs.map((m) => (
              <div key={m.id} className="star-item">
                <span className="star-txt"><b>{m.from === 'me' ? 'You' : c?.name || 'Them'}</b><span>{starLabel(m)}</span><small>{fmtTime(m.at)}</small></span>
                <button type="button" className="icon-btn" aria-label="Remove star" onClick={() => unstarOne(m)}><Star size={20} fill="currentColor" /></button>
              </div>
            ))}
            <Button variant="outline" style={{ marginTop: 12 }} onClick={() => { setSheet(null); setStarOnly(true); }}>Show only starred in chat</Button>
          </div>}
      </Modal>
      <Modal open={sheet === 'delstar'} onClose={() => setSheet(null)} title="Delete starred messages?">
        <p className="muted" style={{ marginBottom: 16 }}>Only the {chatStars.length} starred {chatStars.length === 1 ? 'message' : 'messages'} in this chat are deleted for you. Other messages stay, and the other person keeps their copy.</p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <Button variant="outline" onClick={() => setSheet(null)}>Cancel</Button>
          <Button variant="danger" loading={busyStar} onClick={deleteStarred}>Delete</Button>
        </div>
      </Modal>
      <Modal open={sheet === 'clear'} onClose={() => setSheet(null)} title="Clear this chat?">
        <p className="muted" style={{ marginBottom: 16 }}>{c?.partnerAllowsClear ? `${c.name} turned on Clear chat authentication, so the messages will be removed from their phone too.` : 'Messages are removed from your phone only.'}</p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <Button variant="outline" onClick={() => setSheet(null)}>Cancel</Button>
          <Button variant="danger" onClick={async () => { try { const r = await api.clearChat(id); setMsgs([]); setSheet(null); clearAsyncCache(); window.dispatchEvent(new Event('smu:chats-changed')); notify(r?.both ? 'Chat cleared for both of you' : 'Chat cleared on your phone'); } catch (e) { notify(errMsg(e)); } }}>Clear</Button>
        </div>
      </Modal>
      <ChatSnap open={snapCam} onClose={() => setSnapCam(false)} onSend={sendSnap} name={c?.name} />
      {viewing && <SnapViewer msg={viewing} convoId={id} name={c?.name} onChange={(patch) => patchMsg(viewing.id, patch)} onClose={() => setViewing(null)} />}
      {preview && (
        <div className="story-view" onClick={() => setPreview(null)} style={{ zIndex: 60 }}>
          <button className="icon-btn" style={{ position: 'absolute', top: 16, right: 12, color: '#fff', zIndex: 3 }} aria-label="Close preview"><X size={26} /></button>
          {preview.type === 'video' && (preview.src?.startsWith('blob:') || preview.oneTime) ? <video className="media" src={preview.src} poster={preview.poster || undefined} playsInline controls autoPlay style={{ objectFit: 'contain' }} /> : <img className="media" src={preview.src} alt="" style={{ objectFit: 'contain' }} />}
        </div>
      )}
    </div>
  );
}

// Where a notification should take the person when tapped (server types arrive lower-cased, ids are in x.data)
function notificationTarget(x) {
  const d = x.data || {}; const t = String(x.type || '').toLowerCase();
  if (x.event_id || d.eventId) return `/calls/events/${x.event_id || d.eventId}`;
  if (t === 'couple_update' && (d.coupleId || d.kind === 'plan_invite' || d.kind === 'plan_reply')) return '/private/couple';
  if (d.conversationId) return `/chats/${d.conversationId}`;
  if (t === 'follow' || t === 'follow_request') return d.userId ? `/people/${d.userId}` : null;
  if (t === 'call') return '/calls';
  if (t === 'calendar_reminder') return '/calls/schedule';
  if (t === 'story_reply' || t === 'story_reaction') return '/stories';
  if (t === 'couple_invite') return '/private/couple/invite';
  if (t === 'couple_update') return '/private/couple';
  if (d.postId) return '/timeline/profile';
  return null;
}

// Old couple notifications were stored with garbled emoji ("ðŸ’ž"). Undo that on display so they read correctly.
const CP1252 = { 0x20ac: 0x80, 0x201a: 0x82, 0x192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x2c6: 0x88, 0x2030: 0x89, 0x160: 0x8a, 0x2039: 0x8b, 0x152: 0x8c, 0x17d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x2dc: 0x98, 0x2122: 0x99, 0x161: 0x9a, 0x203a: 0x9b, 0x153: 0x9c, 0x17e: 0x9e, 0x178: 0x9f };
function unGarble(str) {
  if (typeof str !== 'string' || !/[ðâÃ]/.test(str)) return str;
  try {
    const bytes = Uint8Array.from(Array.from(str, (ch) => { const c = ch.codePointAt(0); const b = c < 256 ? c : CP1252[c]; if (b === undefined) throw new Error('no'); return b; }));
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch { return str; }
}

export function Notifications() {
  const nav = useNavigate(); const notify = useUI((s) => s.notify);
  const n = useAsync(() => api.notifications(), []);
  const cp = useAsync(() => api.couple().catch(() => null), []);   // tells us which couple invitations are still waiting for an answer
  const [busy, setBusy] = useState('');
  const plans = useAsync(() => api.planInvitations().catch(() => []), []);   // plan invitations still waiting for MY answer
  const openPlans = new Map((plans.data || []).filter((a) => a.incoming).map((a) => [a.id, a]));
  const answerPlan = async (x, action) => {
    const id = x.data?.appointmentId; if (!id || busy) return;
    setBusy(id);
    try { await api.respondPlan(id, action, x.data?.rev); clearAsyncCache(); notify(action === 'accept' ? 'Plan confirmed 🎉' : 'Invitation declined'); }
    catch (e) { notify(errMsg(e)); } finally { setBusy(''); plans.reload(); n.reload(); }
  };
  const pending = new Set((cp.data?.pendingIn || []).map((i) => i.id));
  useEffect(() => subscribeCouple((name) => { if (name === 'couple:updated') { cp.reload(); n.reload(); } if (name.startsWith('appointment:')) { plans.reload(); n.reload(); } }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const respond = async (x, status) => {
    try { await api.ceRespond(x.event_id, status); n.setData((d) => d.map((r) => (r.id === x.id ? { ...r, actionable: false, text: `${r.text} · ${status === 'accepted' ? 'Going' : 'Declined'}` } : r))); notify(status === 'accepted' ? 'You are going' : 'Declined'); }
    catch (e) { notify(errMsg(e)); n.reload(); }
  };
  const answerInvite = async (x, accept) => {
    const id = x.data?.inviteId; if (!id || busy) return;
    setBusy(id);
    try {
      if (accept) await api.acceptCouple(id); else await api.rejectCouple(id);
      clearAsyncCache();
      notify(accept ? 'You are connected ❤️ Your Our Space is ready' : 'Invitation declined');
      if (accept) { nav('/private/couple'); return; }
      cp.reload(); n.reload();
    } catch (e) { notify(errMsg(e)); cp.reload(); n.reload(); } finally { setBusy(''); }
  };
  const open = (x) => {
    const to = notificationTarget(x);
    if (!to) return;
    if (x.id && !x.read && !/^(ce-|couple-|demo-)/.test(String(x.id))) api.markNotificationRead?.(x.id).catch(() => {});
    nav(to);
  };
  return (
    <div className="screen">
      <AppHeader back title="Notifications" />
      <div className="scroll">
        {n.loading && <ListSkeleton n={3} />}
        {n.error && <ErrorState message={n.error} onRetry={n.reload} />}
        {n.data?.length === 0 && <Empty title="All caught up" text="No new notifications." />}
        {(n.data || []).map((x) => {
          const invite = String(x.type).toLowerCase() === 'couple_invite' && x.data?.inviteId;
          const waiting = invite && pending.has(x.data.inviteId);
          const planInvite = x.data?.kind === 'plan_invite' && x.data?.appointmentId;
          const planOpen = planInvite && openPlans.get(x.data.appointmentId);
          const planLive = planOpen && (x.data.rev == null || planOpen.rev === x.data.rev);   // an older version of the invitation is no longer answerable
          return (
            <div key={x.id} className="menu-row" role={notificationTarget(x) ? 'button' : undefined} style={notificationTarget(x) ? { cursor: 'pointer', flexWrap: 'wrap' } : { flexWrap: 'wrap' }} onClick={notificationTarget(x) ? () => open(x) : undefined}>
              <span className="grow">{unGarble(x.text)}{x.data?.kind === 'plan_invite' && x.data?.startTime && <small className="muted" style={{ display: 'block' }}>{new Date(x.data.startTime).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</small>}</span><span className="muted">{x.ago}</span>
              {x.actionable && <span style={{ display: 'flex', gap: 8, width: '100%', marginTop: 8 }} onClick={(e) => e.stopPropagation()}>
                <Button variant="outline" className="btn-sm" onClick={() => respond(x, 'declined')}>Decline</Button>
                <Button className="btn-sm" onClick={() => respond(x, 'accepted')}>Accept</Button>
              </span>}
              {waiting && <span style={{ display: 'flex', gap: 8, width: '100%', marginTop: 8 }} onClick={(e) => e.stopPropagation()}>
                <Button variant="outline" className="btn-sm" disabled={!!busy} onClick={() => answerInvite(x, false)}>Decline</Button>
                <Button className="btn-sm" loading={busy === x.data.inviteId} disabled={!!busy} onClick={() => answerInvite(x, true)}>Accept</Button>
              </span>}
              {planLive && <span style={{ display: 'flex', gap: 8, width: '100%', marginTop: 8 }} onClick={(e) => e.stopPropagation()}>
                <Button variant="outline" className="btn-sm" disabled={!!busy} onClick={() => answerPlan(x, 'decline')}>Decline</Button>
                <Button variant="outline" className="btn-sm" disabled={!!busy} onClick={() => nav(`/private/couple?plan=${x.data.appointmentId}`)}>Modify</Button>
                <Button className="btn-sm" loading={busy === x.data.appointmentId} disabled={!!busy} onClick={() => answerPlan(x, 'accept')}>Accept</Button>
              </span>}
              {planInvite && !planLive && plans.data && <span className="muted" style={{ width: '100%', fontSize: 12.5 }}>{planOpen ? 'Updated. See the newest message' : 'Answered or no longer open'}</span>}
              {invite && !waiting && cp.data && <span className="muted" style={{ width: '100%', fontSize: 12.5 }}>{cp.data.linked ? 'Answered' : 'No longer open'}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
