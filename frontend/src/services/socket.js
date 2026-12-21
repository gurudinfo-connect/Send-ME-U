import { io } from 'socket.io-client';
import { api, tokenStore, USE_MOCK } from './api';
import { coupleBus } from './coupleService';
import { callEventBus } from '../callEvents/eventService';

const URL = import.meta.env.VITE_SOCKET_URL ?? 'http://localhost:5000';
let socket = null;

// ── "the app came back" signal ────────────────────────────────────────────────────────────────────────
// A phone freezes the WebView (and its socket) as soon as the app is closed or the screen locks, so anything that happened meanwhile
// is never pushed. Whenever the app returns to the foreground, the network comes back, or the socket reconnects, we fire ONE
// `smu:resume` event (max once per 2 s). Every screen that shows server data refetches on it (see useAsync and Chat).
let lastResume = 0;
export function announceResume(reason = 'resume') {
  const now = Date.now(); if (now - lastResume < 2000) return; lastResume = now;
  try { window.dispatchEvent(new CustomEvent('smu:resume', { detail: { reason } })); } catch { /* no DOM */ }
}
// Ask every mounted screen to refetch right now (used when the server tells us something changed).
export const announceDataChanged = (what = 'any') => { try { window.dispatchEvent(new CustomEvent('smu:data-changed', { detail: { what } })); } catch { /* no DOM */ } };

let everConnected = false;
export function connectSocket() {
  // Reuse the existing socket even while it is still connecting. (It used to open a second connection every time this was called
  // before the first one finished, so events arrived twice or on a socket nobody was listening to.)
  if (USE_MOCK || socket) return socket;
  // websocket first, long-polling as a fallback: some mobile networks / proxies block pure websockets, which left the app with no live updates at all
  socket = io(URL || undefined, {
    auth: (cb) => cb({ token: tokenStore.get() }), transports: ['websocket', 'polling'], reconnection: true,
    reconnectionDelay: 500, reconnectionDelayMax: 5000, timeout: 10000,
  });
  // Access tokens last 15 minutes. If the phone was asleep, the reconnect is refused as "unauthorized" and socket.io gives up for good.
  // Any API call refreshes the token for us, then we connect again.
  socket.on('connect_error', async (err) => {
    if (err?.message !== 'unauthorized' || !tokenStore.get()) return;
    try { await api.me(); } catch { /* the HTTP layer signs the user out if the session is really over */ }
    if (tokenStore.get() && socket && !socket.connected) setTimeout(() => socket?.connect(), 800);
  });
  // The server closed the connection on purpose (e.g. its session check): socket.io does NOT retry in that case, so we do.
  socket.on('disconnect', (reason) => { if (reason === 'io server disconnect' && tokenStore.get()) setTimeout(() => socket?.connect(), 1000); });
  // Every (re)connect: whatever was missed while we were offline is fetched again
  socket.on('connect', () => { if (everConnected) announceResume('reconnect'); everConnected = true; });
  socket.on('session:revoked', () => window.dispatchEvent(new Event('smu:unauthorized')));
  return socket;
}
// coming back to the app (unlock the phone, switch apps, network back): reconnect if needed, then refresh the screens
if (typeof document !== 'undefined') {
  const back = (reason) => {
    if (document.hidden || !tokenStore.get()) return;
    if (socket && !socket.connected) socket.connect();
    announceResume(reason);
  };
  document.addEventListener('visibilitychange', () => back('visible'));
  window.addEventListener('focus', () => back('focus'));
  window.addEventListener('online', () => back('online'));
  window.addEventListener('pageshow', (e) => { if (e.persisted) back('pageshow'); });
}
export const getSocket = () => socket;
export function disconnectSocket() { socket?.disconnect(); socket = null; everConnected = false; }

// Events: message:new, message:status, typing:start, typing:stop, message:reaction
export const emitTyping = (cid, on) => socket?.emit(on ? 'typing:start' : 'typing:stop', { conversationId: cid });
export const joinRoom = (cid) => socket?.emit('conversation:join', { conversationId: cid });
export const leaveRoom = (cid) => socket?.emit('conversation:leave', { conversationId: cid });

// Couple events. Demo mode listens to the local bus; a real server emits the same names into the couple's private room.
export const COUPLE_EVENTS = ['appointment:created', 'appointment:updated', 'appointment:cancelled', 'availability:updated',
  'location:started', 'location:update', 'location:stopped', 'location:request', 'notification:new'];
export function subscribeCouple(handler) {
  if (USE_MOCK) {
    const f = (e) => handler(e.detail.name, e.detail.payload);
    coupleBus.addEventListener('couple:event', f);
    return () => coupleBus.removeEventListener('couple:event', f);
  }
  const s = connectSocket(); if (!s) return () => {};
  const subs = COUPLE_EVENTS.map((n) => { const h = (p) => handler(n, p); s.on(n, h); return [n, h]; });
  const onConnect = () => handler('socket:reconnected', {}); // refetch after a dropped connection
  s.io.on('reconnect', onConnect);
  return () => { subs.forEach(([n, h]) => s.off(n, h)); s.io.off('reconnect', onConnect); };
}

// Scheduled-call events. Handler names: notification:new {text,kind,event_id} | events:changed | join:approved {event_id}.
// Demo mode listens to the local bus; the real server emits notification:new, callevent:changed and callevent:join_approved to the user's room.
export function subscribeCallEvents(handler) {
  if (USE_MOCK) {
    const f = (e) => handler(e.detail.name, e.detail.payload);
    callEventBus.addEventListener('callevent', f);
    return () => callEventBus.removeEventListener('callevent', f);
  }
  const s = connectSocket(); if (!s) return () => {};
  const map = { 'notification:new': 'notification:new', 'callevent:changed': 'events:changed', 'callevent:join_approved': 'join:approved' };
  const subs = Object.entries(map).map(([n, out]) => { const h = (p) => handler(out, p); s.on(n, h); return [n, h]; });
  return () => subs.forEach(([n, h]) => s.off(n, h));
}
