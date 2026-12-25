import axios from 'axios';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import * as mock from '../data/mock';
import { canViewContent, selectTab } from '../profile/relations';
import { streakService } from './streakService';
import { coupleService } from './coupleService';
import { startsInPast, PAST_MESSAGE } from '../couple/scheduling';
import { callEventService } from '../callEvents/eventService';
import { randomId } from '../callEvents/logic';
import { withDefaultAvatars } from './defaultAvatar';
import { compressVideoForUpload } from './videoCompress';

export const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5000/api/v1';
// Demo mode is ON unless explicitly turned off (VITE_USE_MOCK=false) - so a deploy without env vars still works instead of calling localhost
export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';
if (import.meta.env.PROD && USE_MOCK) throw new Error('Production build must not enable mock mode');
// Kept only in memory: never persist the short-lived Private Space access token.
let privateAccessToken = null;
export const privateSession = {
  set: (token) => { privateAccessToken = token || null; },
  clear: () => { privateAccessToken = null; },
  has: () => !!privateAccessToken,
};
const TOKEN_KEY = 'smu_token';
const REFRESH_KEY = 'smu_refresh';
const USER_KEY = 'smu_user';

// A signed-in person stays signed in until they tap Log out, the session is revoked on the server, or the app is uninstalled.
// Tokens are therefore ALWAYS kept in persistent storage (never tab-only sessionStorage), and on the phone they are also mirrored
// into native storage (Android SharedPreferences / iOS UserDefaults), which survives the WebView cache being cleared or purged.
// Uninstalling the app deletes both copies, which is what logs the person out.
const isNative = () => { try { return Capacitor.isNativePlatform(); } catch { return false; } };
const mirror = (key, value) => {
  if (!isNative()) return;
  const job = value == null ? Preferences.remove({ key }) : Preferences.set({ key, value });
  Promise.resolve(job).catch(() => { /* best effort: localStorage is still the primary copy */ });
};

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY),
  // the second argument (old "remember me") is ignored on purpose: sessions are always persistent
  set: (t) => { if (!t) return; localStorage.setItem(TOKEN_KEY, t); sessionStorage.removeItem(TOKEN_KEY); mirror(TOKEN_KEY, t); },
  getRefresh: () => localStorage.getItem(REFRESH_KEY) || sessionStorage.getItem(REFRESH_KEY),
  setRefresh: (t) => { if (!t) return; localStorage.setItem(REFRESH_KEY, t); sessionStorage.removeItem(REFRESH_KEY); mirror(REFRESH_KEY, t); },
  // last known profile, so the app can open straight into the signed-in screens even when the phone is offline
  getUser: () => { try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch { return null; } },
  setUser: (u) => { if (!u) return; try { const v = JSON.stringify(u); localStorage.setItem(USER_KEY, v); mirror(USER_KEY, v); } catch { /* storage full */ } },
  clear: () => { for (const k of [TOKEN_KEY, REFRESH_KEY, USER_KEY]) { localStorage.removeItem(k); sessionStorage.removeItem(k); mirror(k, null); } },
};

// Called once at start-up (before the first request). If the WebView lost its localStorage but the native copy is still there,
// put the session back instead of signing the person out.
export async function restoreSession() {
  if (!isNative()) return;
  try {
    for (const k of [TOKEN_KEY, REFRESH_KEY, USER_KEY]) {
      if (localStorage.getItem(k)) continue;
      const { value } = await Preferences.get({ key: k });
      if (value) localStorage.setItem(k, value);
    }
    // keep the native copy current with what localStorage holds
    for (const k of [TOKEN_KEY, REFRESH_KEY, USER_KEY]) { const v = localStorage.getItem(k); if (v) mirror(k, v); }
  } catch { /* ignore: fall back to whatever localStorage has */ }
}

// Access tokens are short-lived (15 min). On a 401 we trade the refresh token for a new pair ONCE (shared by concurrent
// requests) and retry; only if that fails is the user signed out. Refresh tokens rotate, so the new one is stored right away.
let refreshing = null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function refreshSession() {
  const rt = tokenStore.getRefresh();
  if (!rt) return Promise.reject(new Error('no refresh token'));
  refreshing ||= axios.post(`${API_BASE}/auth/refresh`, { refreshToken: rt }, { timeout: 15000 }).then((r) => {
    tokenStore.set(r.data.accessToken || r.data.token); tokenStore.setRefresh(r.data.refreshToken);
    return r.data.accessToken || r.data.token;
  }).catch(async (e) => {
    // 409 = another request (or tab) refreshed at the same moment. Its new tokens are already stored, so just use them.
    if (e?.response?.status === 409) { await sleep(400); const t = tokenStore.get(); if (t && tokenStore.getRefresh() !== rt) return t; }
    throw e;
  }).finally(() => { refreshing = null; });
  return refreshing;
}

// A Render instance that went to sleep needs 30-60 s to wake up, so 15 s made every first request after a pause fail.
export const http = axios.create({ baseURL: API_BASE, timeout: 45000 });
// Wake the server as soon as the app opens or returns to the foreground (cheap, never throws).
export const wakeServer = () => { if (USE_MOCK) return; axios.get(API_BASE.replace(/\/api\/v1\/?$/, '') + '/health', { timeout: 60000 }).catch(() => {}); };
if (typeof document !== 'undefined') {
  wakeServer();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wakeServer(); });
}
// The access token lives 15 minutes. A normal call that hits an expired token gets a 401 and is retried after a refresh. A big upload cannot:
// the server answers 401 while the phone is still sending the file, the connection closes, and the app only sees "Network Error".
// So before any file upload we make sure the token is fresh.
const tokenExpiresInMs = (t) => { try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp * 1000 - Date.now(); } catch { return Infinity; } };
async function ensureFreshToken() {
  const t = tokenStore.get();
  if (t && tokenExpiresInMs(t) < 90_000 && tokenStore.getRefresh()) { try { await refreshSession(); } catch { /* the normal 401 path will handle a real logout */ } }
}
http.interceptors.request.use(async (cfg) => {
  if (typeof FormData !== 'undefined' && cfg.data instanceof FormData) await ensureFreshToken();
  const t = tokenStore.get();
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  if (privateAccessToken) cfg.headers['X-Private-Token'] = privateAccessToken;
  return cfg;
});
http.interceptors.response.use(
  (r) => r,
  async (err) => {
    const cfg = err.config;
    // Connection-level failure (no response: server waking up, signal blip). Safe to repeat a read, so retry up to 3 times with a pause.
    if (cfg && !err.response && String(cfg.method).toLowerCase() === 'get' && (cfg._netTry || 0) < 3) {
      cfg._netTry = (cfg._netTry || 0) + 1;
      await sleep(500 * cfg._netTry);
      return http(cfg);
    }
    const isAuthCall = /\/auth\/(login|register|refresh|google|firebase-phone)(?:$|[/?])/.test(cfg?.url || '');
    if (err.response?.status === 401 && tokenStore.get() && cfg && !cfg._retried && !isAuthCall && tokenStore.getRefresh()) {
      cfg._retried = true;
      let t = null;
      try { t = await refreshSession(); }
      catch (e2) {
        // No answer (phone offline, server restarting) or a server error: that is NOT a reason to sign the person out.
        // Keep the tokens and let this one request fail; the next one retries.
        const st = e2?.response?.status;
        if (!st || st >= 500) return Promise.reject(err);
        // otherwise the server really refused the refresh token -> fall through to sign-out
      }
      if (t) { cfg.headers.Authorization = `Bearer ${t}`; return http(cfg); }
    }
    if (err.response?.status === 401 && tokenStore.get() && !isAuthCall) {
      tokenStore.clear();
      window.dispatchEvent(new Event('smu:unauthorized')); // session really is over (revoked / expired on the server) -> logout
    }
    return Promise.reject(err);
  },
);

export const errMsg = (e) => e?.response?.data?.message || e?.message || 'Something went wrong';
// For uploads: axios reports every connection-level failure as the bare words "Network Error", which tells the person nothing.
export const uploadErrMsg = (e) => {
  if (e?.response?.data?.message) return e.response.data.message;
  if (e?.code === 'ECONNABORTED' || /timeout/i.test(e?.message || '')) return 'The upload took too long. Check your connection and try again.';
  if (!e?.response && /network error/i.test(e?.message || '')) return 'Upload failed: the connection dropped before it finished. Check your internet and try again. If it keeps failing, choose a shorter or smaller video.';
  return e?.message || 'Upload failed. Please try again.';
};
export const MAX_UPLOAD_BYTES = 95 * 1024 * 1024; // hosting proxies reject request bodies of about 100 MB
const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const clone = (x) => JSON.parse(JSON.stringify(x));

// In-memory demo state used when VITE_USE_MOCK=true
// Server story item -> the shape the story viewer uses (settings from `meta`, music as {src,name,artist,start}).
const flattenStoryItem = (i) => {
  const m = i.meta && typeof i.meta === 'object' ? i.meta : {};
  const am = i.audioMeta || m.audioMeta || {};
  return { ...i, filter: i.filter ?? m.filter, transform: i.transform ?? m.transform, overlay: i.overlay ?? m.overlay, mentions: i.mentions ?? m.mentions,
    audio: typeof i.audio === 'string' && i.audio ? { src: i.audio, name: am.name || am.title || 'Music', artist: am.artist, start: am.start || 0, kind: am.kind } : (i.audio || null) };
};
const db = {
  conversations: clone(mock.conversations), events: clone(mock.events), media: clone(mock.media),
  journal: clone(mock.journal), goals: clone(mock.goals), stories: mock.stories, people: clone(mock.people),
  channels: clone(mock.channels), activity: clone(mock.activity), calls: clone(mock.calls), scheduled: clone(mock.scheduledCalls), places: clone(mock.savedPlaces),
  messages: {}, me: { ...mock.me }, notifications: clone(mock.notifications), couple: clone(mock.couple),
  storyViewers: clone(mock.storyViewers),
};
// Relationships survive a page reload in demo mode: follow overrides, dismissed suggestions, blocked people
const REL_KEY = 'smu.rel';
let rel = { follow: {}, requested: {}, removed: [], blocked: [] };
try { const saved = JSON.parse(localStorage.getItem(REL_KEY) || 'null'); if (saved) rel = { ...rel, ...saved }; } catch { /* ignore */ }
const keepRel = () => { try { localStorage.setItem(REL_KEY, JSON.stringify(rel)); } catch { /* ignore */ } };
// Posts: the demo feed is generated once; my likes, saves and comments survive a reload
const POST_KEY = 'smu.posts';
let postState = { liked: {}, saved: {}, comments: {} };
try { const saved = JSON.parse(localStorage.getItem(POST_KEY) || 'null'); if (saved) postState = { ...postState, ...saved }; } catch { /* ignore */ }
const keepPosts = () => { try { localStorage.setItem(POST_KEY, JSON.stringify(postState)); } catch { /* ignore */ } };
let allPosts = null;
const feed = () => (allPosts ||= mock.buildPosts());
const personOf = (id) => db.people.find((x) => x.id === id);
// may I see this person's posts? (public, or I follow them)
const canSeeOwner = (ownerId) => { const o = personOf(ownerId); return !o || canViewContent({ isPrivate: o.isPrivate, isFollowing: isFol(o) }); };
const postView = (p) => {
  const o = personOf(p.userId);
  const extra = postState.comments[p.id] || [];
  const liked = p.id in postState.liked ? postState.liked[p.id] : false;
  return { id: p.id, userId: p.userId, type: p.type, src: p.src, poster: p.poster, duration: p.duration, caption: p.caption, createdAt: p.createdAt,
    likes: p.likes + (liked ? 1 : 0), liked, saved: !!postState.saved[p.id], comments: p.comments.length + extra.length,
    owner: { id: o.id, name: o.name, handle: o.handle, avatar: o.avatar, verified: !!o.verified } };
};
const findPost = (id) => {
  const p = feed().find((x) => x.id === id);
  if (!p) throw { message: 'This post is no longer available' };
  if (rel.blocked.includes(p.userId)) throw { message: 'This post isn’t available' };
  if (!canSeeOwner(p.userId)) throw { message: 'This account is private' };
  return p;
};
// people in someone's followers / following list — derived from the demo people graph
const idxOf = (id) => db.people.findIndex((x) => x.id === id);
const graph = (id, mod) => db.people.filter((p) => p.id !== id && !rel.blocked.includes(p.id) && (idxOf(p.id) + idxOf(id)) % mod === 0);
const parseCnt = (v) => (/k$/i.test(String(v)) ? Math.round(parseFloat(v) * 1000) : parseInt(String(v).replace(/,/g, ''), 10) || 0);
const fmtCnt = (n) => (n >= 1000 ? `${(Math.round(n / 100) / 10).toString().replace(/\.0$/, '')}K` : String(n));
const isFol = (p) => (p.id in rel.follow ? rel.follow[p.id] : !!p.isFollowing);
// a person as the current user sees them: live follow state and follower count
const relView = (p) => ({ ...p, isFollowing: isFol(p), requested: !isFol(p) && !!rel.requested[p.id], followers: fmtCnt(parseCnt(p.followers) + (isFol(p) ? 1 : 0) - (p.isFollowing ? 1 : 0)) });
const findPerson = (id) => {
  if (id === db.me.id) throw { message: 'That is you' };
  const p = db.people.find((x) => x.id === id);
  if (!p) throw { message: 'User not found' };
  return p;
};
const uid = () => Math.random().toString(36).slice(2, 9);
// saved places survive a page reload in demo mode
const PLACES_KEY = 'smu.places';
try { const saved = JSON.parse(localStorage.getItem(PLACES_KEY) || 'null'); if (Array.isArray(saved)) db.places = saved; } catch { /* ignore */ }
const keepPlaces = () => { try { localStorage.setItem(PLACES_KEY, JSON.stringify(db.places)); } catch { /* ignore */ } };


// ---- story <-> chat bridge ------------------------------------------------
// Every like / reply on a story becomes a message in that person's chat (type 'story'),
// so it shows up in the right conversation with a thumbnail of the story.
const findStoryItem = (itemId) => { for (const s of db.stories) { const it = s.items.find((i) => i.id === itemId); if (it) return { story: s, item: it }; } return null; };
const chatFor = (userId, fallback = {}) => {
  let c = db.conversations.find((x) => x.type === 'direct' && x.friendId === userId);
  if (!c) {
    const p = db.people.find((x) => x.id === userId);
    c = { id: uid(), friendId: userId, type: 'direct', name: (p?.name || fallback.name || 'Friend').split(' ')[0], fullName: p?.name || fallback.name, avatar: p?.avatar || fallback.avatar, last: '', time: 'now', unread: 0, kind: 'messages' };
    db.conversations.unshift(c);
  }
  return c;
};
// from: 'me' (I reacted to their story) | 'them' (they reacted to mine)
function pushStoryMsg({ userId, name, avatar, from, kind, text, emoji, item, owner, at }) {
  const c = chatFor(userId, { name, avatar });
  const m = { id: uid(), from, type: 'story', kind, text, emoji, at: at || new Date().toISOString(), status: from === 'me' ? 'sent' : 'read',
    story: { itemId: item.id, src: item.src, owner } };
  (db.messages[c.id] ||= mock.messagesFor(c.id)).push(m);
  c.last = kind === 'reaction' ? `${from === 'me' ? 'You reacted' : 'Reacted'} ${emoji} to a story` : `${from === 'me' ? 'You: ' : ''}${text}`;
  c.time = 'now'; if (from === 'them') c.unread = (c.unread || 0) + 1;
  return m;
}
// demo: the people who already liked / replied to my story have their messages waiting in chat
function seedStoryChats() {
  const mine = db.stories[0];
  for (const item of mine.items) for (const v of (db.storyViewers[item.id] || [])) {
    if (v.liked) pushStoryMsg({ userId: v.userId, name: v.name, avatar: v.avatar, from: 'them', kind: 'reaction', emoji: v.reaction || '❤️', item, owner: 'mine' });
    if (v.reply) pushStoryMsg({ userId: v.userId, name: v.name, avatar: v.avatar, from: 'them', kind: 'reply', text: v.reply, item, owner: 'mine' });
  }
}
if (USE_MOCK) seedStoryChats();

const placeIn = (p) => ({ ...p, latitude: p.latitude ?? p.lat ?? null, longitude: p.longitude ?? p.lng ?? null });
// Every call hits the REST API; with VITE_USE_MOCK=true it resolves from demo data.
async function call(realFn, mockFn) {
  if (USE_MOCK) { await wait(); return mockFn(); }
  const { data } = await realFn();
  return withDefaultAvatars(data?.data ?? data); // people without a photo get the default (name + logo) picture
}
const form = (obj) => { const f = new FormData(); Object.entries(obj).forEach(([k, v]) => v != null && f.append(k, v)); return f; };
// Uploads (photos, videos, stories) can take minutes on a phone connection. The normal 15 s limit is only for small JSON calls;
// with it a story or clip upload failed with "timeout of 15000ms exceeded".
export const UPLOAD_TIMEOUT = 10 * 60 * 1000;
const multipart = { headers: { 'Content-Type': 'multipart/form-data' }, timeout: UPLOAD_TIMEOUT };

// demo-mode stand-in for the backup endpoints
const mockBackup = {
  b: null, e2: { enabled: false, salt: null, check: null },
  snapshot() { return { version: 1, chats: db.conversations.map((c) => ({ id: c.id, from: new Date().toISOString(), messages: [] })), chatCount: db.conversations.length, messageCount: 0, mediaBytes: 0 }; },
  run(enc) { this.b = { createdAt: new Date().toISOString(), sizeBytes: 12 * 1024 * db.conversations.length, mediaBytes: 0, totalBytes: 12 * 1024 * db.conversations.length, chatCount: db.conversations.length, messageCount: 0, includesVideos: false, encrypted: !!enc || this.e2.enabled }; return { backup: this.b }; },
  remove() { this.b = null; return { ok: true }; },
  e2e(b) { this.e2 = b.enabled ? { enabled: true, salt: b.salt, check: b.check } : { enabled: false, salt: null, check: null }; this.b = null; return { e2e: this.e2 }; },
  status() { return { backup: this.b, quotaBytes: 200 * 1048576, usedBytes: this.b?.sizeBytes || 0, videoBytes: 0, e2e: this.e2, due: false }; },
};

export const api = {
  // auth
    googleLogin: (idToken, consent) => {
    if (USE_MOCK) {
      return Promise.reject(
        new Error('Disable demo mode to use Google sign-in')
      );
    }

    return http.post('/auth/google', { idToken, ...consent })
      .then((r) => withDefaultAvatars(r.data));
  },

  // Firebase Phone OTP login
  firebasePhoneLogin: (idToken, consent) => {
    if (USE_MOCK) {
      return Promise.reject(
        new Error('Disable demo mode for Firebase Phone login')
      );
    }

    return http.post('/auth/firebase-phone', { idToken, ...consent })
      .then((r) => withDefaultAvatars(r.data));
  },
  login: (b) => call(() => http.post('/auth/login', b), () => {
    if (b.password === 'wrong') throw { message: 'Invalid credentials' };
    return { token: 'demo-token', user: db.me };
  }),
  signup: (b) => call(() => http.post('/auth/register', b), () => ({ token: 'demo-token', user: { ...db.me, name: b.name } })),
  // is this email / phone already registered? ({ available: false } = it already has an account)
  identifierAvailable: (identifier) => call(() => http.post('/auth/identifier-available', { identifier }), () => ({ available: true })),
  forgot: (b) => call(() => http.post('/auth/forgot-password', b), () => ({ ok: true })),
  reset: (b) => call(() => http.post('/auth/reset-password', b), () => ({ ok: true })),
  me: () => call(() => http.get('/users/me'), () => db.me),
  createSupportTicket: (body) => call(() => http.post('/support/tickets', body), () => ({ id: `demo-${Date.now()}`, ...body, status: 'OPEN' })),
  supportTickets: () => call(() => http.get('/support/tickets'), () => ({ items: [] })),
  deleteMe: () => call(() => http.delete('/users/me'), () => ({ ok: true })),
  mySettings: () => call(() => http.get('/users/me/settings'), () => ({})),
  saveMySettings: (b) => call(() => http.put('/users/me/settings', b), () => b),
  highlights: (userId) => call(() => http.get(`/highlights/user/${userId}`), () => []),
  createHighlight: (title, storyIds) => call(() => http.post('/highlights', { title, storyIds }), () => ({})),
  deleteHighlight: (id) => call(() => http.delete(`/highlights/${id}`), () => ({ ok: true })),
  updateMe: (b) => call(() => http.put('/users/me', b), () => Object.assign(db.me, b)),
  removeAvatar: () => call(() => http.delete('/users/me/avatar'), () => { db.me.avatar = null; return db.me; }),
  uploadAvatar: (file) => call(() => http.post('/users/me/avatar', form({ avatar: file }), multipart), () => { db.me.avatar = URL.createObjectURL(file); return db.me; }),
  // chats
  conversations: (params) => call(() => http.get('/conversations', { params }), () => {
    const q = (params?.q || '').toLowerCase();
    return db.conversations.filter((c) => c.name.toLowerCase().includes(q)
      && (!!c.locked === (params?.locked === 'true'))
      && (params?.archived === undefined || !!c.archived === (params.archived === 'true')));
  }),
  updateChat: (id, data) => call(() => http.patch(`/conversations/${id}`, data), () => { const c = db.conversations.find(x => x.id === id); if (c) Object.assign(c, data); return c; }),
  deleteChat: (id) => call(() => http.delete(`/conversations/${id}`), () => { db.conversations = db.conversations.filter(c => c.id !== id); return { ok: true }; }),
  privateStatus: () => call(() => http.get('/private/status'), () => ({ pinSet: false })),
  privateSetup: (pin) => call(() => http.post('/private/setup', { pin }), () => ({ token: 'demo-private' })),
  privateUnlock: (pin) => call(() => http.post('/private/unlock', { pin }), () => ({ token: 'demo-private' })),
  privateUnlockBiometric: (biometricSecret) => call(() => http.post('/private/unlock', { biometricSecret }), () => ({ token: 'demo-private' })),
  privateBiometricEnable: () => call(() => http.post('/private/biometric/enable'), () => ({ biometricSecret: 'demo-biometric-secret-0000' })),
  privateBiometricDisable: () => call(() => http.post('/private/biometric/disable'), () => ({ ok: true })),
  createConversation: (b) => call(() => http.post('/conversations', b), () => {
    const who = !b.group && db.people.find((x) => x.id === b.userId); const c = { id: uid(), type: b.group ? 'group' : 'direct', friendId: b.userId, name: b.name || who?.name || 'Chat', avatar: b.avatar ?? who?.avatar, memberIds: b.userIds, last: b.group ? 'You created this group' : 'Say hi 👋', time: 'now', unread: 0, kind: b.group ? 'groups' : 'messages', ...(b.group ? { role: 'admin' } : {}) };
    db.conversations.unshift(c); return c;
  }),
  conversation: (id) => call(() => http.get(`/conversations/${id}`), () => db.conversations.find((c) => c.id === id)),
  // group picture (admins only on the server): upload a new one, or remove it to go back to the default icon
  setGroupAvatar: (id, file) => call(() => http.post(`/conversations/${id}/group/avatar`, form({ avatar: file }), multipart), () => { const c = db.conversations.find((x) => x.id === id); if (c) c.avatar = URL.createObjectURL(file); return c; }),
  removeGroupAvatar: (id) => call(() => http.delete(`/conversations/${id}/group/avatar`), () => { const c = db.conversations.find((x) => x.id === id); if (c) c.avatar = null; return c; }),
  messages: (id, page = 1) => call(() => http.get(`/conversations/${id}/messages`, { params: { page, limit: 20 } }), () => {
    db.messages[id] ||= mock.messagesFor(id);
    return { items: page === 1 ? db.messages[id] : [], hasMore: false };
  }),
  sendMessage: (id, b) => call(() => http.post(`/conversations/${id}/messages`, b), () => {
    const m = { id: uid(), from: 'me', at: new Date().toISOString(), status: 'sent', ...b };
    const list = (db.messages[id] ||= mock.messagesFor(id));
    const q = b.replyToId && list.find((x) => x.id === b.replyToId);
    if (q) m.replyTo = { id: q.id, from: q.from, text: q.text };
    list.push(m); streakService.record(id, { id: m.id, userId: 'u0', kind: b.type || 'text', text: b.text }); return m;
  }),
  sendMedia: (id, file, type) => call(() => http.post(`/conversations/${id}/media`, form({ file, type }), multipart), () => {
    const m = { id: uid(), from: 'me', at: new Date().toISOString(), status: 'sent', type, src: URL.createObjectURL(file), duration: type === 'voice' ? '0:05' : undefined };
    (db.messages[id] ||= mock.messagesFor(id)).push(m); streakService.record(id, { id: m.id, userId: 'u0', kind: type }); return m;
  }),
  // One-time snaps: a photo/video the other person can open once. The server withholds the file until /open, and keeps it only if they /save it.
  sendSnap: (id, file, type, durationMs) => call(() => http.post(`/conversations/${id}/media`, form({ file, type, oneTime: 'true', durationMs: durationMs ? Math.round(durationMs) : undefined }), multipart), () => {
    const m = { id: uid(), from: 'me', at: new Date().toISOString(), status: 'sent', type, oneTime: true, snap: { state: 'sent' }, duration: type === 'video' && durationMs ? `0:${String(Math.max(1, Math.round(durationMs / 1000))).padStart(2, '0')}` : undefined };
    (db.messages[id] ||= mock.messagesFor(id)).push({ ...m, _src: URL.createObjectURL(file) }); streakService.record(id, { id: m.id, userId: 'u0', kind: type }); return m;
  }),
  openSnap: (id, mid) => call(() => http.post(`/conversations/${id}/messages/${mid}/snap/open`), () => {
    const m = (db.messages[id] || []).find((x) => x.id === mid); if (!m?._src) throw Object.assign(new Error('This Vision is no longer available'), { status: 410 });
    if (m.snap?.state === 'opened') throw Object.assign(new Error('This Vision has already been opened'), { status: 410 });
    if (m.snap) m.snap = { state: m.snap.state === 'saved' ? 'saved' : 'opened' };
    return { id: mid, type: m.type, src: m._src };
  }),
  saveSnap: (id, mid) => call(() => http.post(`/conversations/${id}/messages/${mid}/snap/save`), () => {
    const m = (db.messages[id] || []).find((x) => x.id === mid); if (!m?._src) throw new Error('This Vision is no longer available');
    m.snap = { state: 'saved' }; m.src = m._src; return { ...m };
  }),
  closeSnap: (id, mid) => call(() => http.post(`/conversations/${id}/messages/${mid}/snap/close`), () => {
    const m = (db.messages[id] || []).find((x) => x.id === mid); if (m && m.snap?.state !== 'saved') { delete m._src; }
    return { ok: true };
  }),
  deleteMessage: (id, scope = 'me') => call(() => http.delete(`/messages/${id}`, { params: { scope } }), () => ({ ok: true, scope })),
  // share a message to one or more chats (server copies the content and marks it as forwarded)
  forwardMessage: (id, conversationIds) => call(() => http.post(`/messages/${id}/forward`, { conversationIds }), () => ({ ok: true, sent: conversationIds.map((cid) => ({ conversationId: cid })) })),
  // chat backup (the server keeps one backup per person; end-to-end backups are encrypted on the phone before upload)
  backupStatus: () => call(() => http.get('/backups'), () => mockBackup.status()),
  backupNow: (b) => call(() => http.post('/backups', b || {}), () => mockBackup.run()),
  backupE2E: (b) => call(() => http.put('/backups/e2e', b), () => mockBackup.e2e(b)),
  backupExport: async (includeVideos) => (USE_MOCK ? mockBackup.snapshot() : (await http.get('/backups/export', { params: { includeVideos }, timeout: UPLOAD_TIMEOUT })).data),
  backupUpload: async (bytes, q) => (USE_MOCK ? mockBackup.run(true) : (await http.put('/backups/encrypted', bytes, { params: q, headers: { 'Content-Type': 'application/octet-stream' }, timeout: UPLOAD_TIMEOUT })).data),
  backupData: async (binary) => (USE_MOCK ? mockBackup.snapshot() : (await http.get('/backups/data', { responseType: binary ? 'arraybuffer' : 'json', timeout: UPLOAD_TIMEOUT })).data),
  backupRestore: (b) => call(() => http.post('/backups/restore', b || {}), () => ({ restoredChats: 0, restoredMessages: 0 })),
  deleteBackup: () => call(() => http.delete('/backups'), () => mockBackup.remove()),
  clearChat: (id) => call(() => http.post(`/conversations/${id}/clear`), () => { const c = db.conversations.find((x) => x.id === id); if (c) c.last = ''; return { ok: true }; }),
  react: (cid, mid, emoji) => call(() => http.post(`/conversations/${cid}/messages/${mid}/reactions`, { emoji }), () => {
    const m = db.messages[cid]?.find((x) => x.id === mid); if (m) m.reaction = emoji; return m;
  }),
  // streaks (server derives them from sent messages; the demo service does the same locally)
  streaks: () => call(() => http.get('/streaks'), () => streakService.list()),
  streak: (id) => call(() => http.get(`/streaks/${id}`), () => streakService.get(id)),
  streakContribution: (id) => call(() => http.get(`/streaks/${id}/contribution`), () => streakService.contribution(id)),
  recordStreakActivity: (id, b) => call(() => http.post(`/streaks/${id}/activity`, b), () => streakService.record(id, b)), // demo only: a real server records on message send
  recoverStreak: (id) => call(() => http.post(`/streaks/${id}/recover`), () => { const r = streakService.recover(id); if (!r.ok) throw { message: 'This streak can no longer be recovered' }; return r.summary; }),
  streakPrefs: () => call(() => http.get('/streaks/preferences'), () => streakService.prefs()),
  setStreakPrefs: (b) => call(() => http.put('/streaks/preferences', b), () => streakService.setPrefs(b)),
  // discover
  // params.suggestions: the Timeline "People you know" list, which also hides people the user dismissed. Blocked people never show.
  // phone-book sync: send names / numbers / emails in batches, get back the ones who already use the app
  matchContacts: async (contacts, countryCode) => {
    if (USE_MOCK) { await wait(); return []; }
    const out = new Map();
    for (let i = 0; i < contacts.length; i += 300) {
      const { data } = await http.post('/discover/contacts/match', { contacts: contacts.slice(i, i + 300), ...(countryCode ? { countryCode } : {}) }, { timeout: 60000 });
      for (const r of withDefaultAvatars(data?.data ?? data)) out.set(r.id, r);
    }
    return [...out.values()];
  },
  people: (params) => call(() => http.get('/discover/people', { params }), () => {
    const c = params?.interest;
    return db.people.filter((p) => !rel.blocked.includes(p.id) && !(params?.suggestions && rel.removed.includes(p.id)) && (!c || p.interests.includes(c))).map(relView);
  }),
  userProfile: (id) => call(() => http.get(`/users/${id}/profile`), () => {
    const p = personOf(id);
    if (!p) throw { message: 'This profile could not be found' };
    // a profile I blocked shows only who it is, with a way to unblock; nothing else is exposed
    if (rel.blocked.includes(id)) return { id: p.id, name: p.name, handle: p.handle, avatar: p.avatar, blocked: true };
    const v = relView(p);
    return { ...v, posts: feed().filter((x) => x.userId === id).length, canView: canViewContent({ isPrivate: p.isPrivate, isFollowing: v.isFollowing }) };
  }),
  // tab: posts | reels | tagged. A private account's content is locked until the follow request is accepted.
  userPosts: (id, tab = 'posts') => call(() => http.get(`/users/${id}/posts`, { params: { tab } }), () => {
    const p = personOf(id);
    if (!p) throw { message: 'This profile could not be found' };
    if (rel.blocked.includes(id)) throw { message: 'This profile isn’t available' };
    if (!canSeeOwner(id)) return { locked: true, items: [] };
    return { locked: false, items: selectTab(feed(), tab, id, (o) => !rel.blocked.includes(o) && canSeeOwner(o)).map(postView) };
  }),
  userFollowers: (id) => call(() => http.get(`/users/${id}/followers`), () => {
    const p = personOf(id); if (!p) throw { message: 'This profile could not be found' };
    if (!canSeeOwner(id)) throw { message: 'This account is private' };
    const list = graph(id, 2).map(relView);
    return isFol(p) ? [{ ...db.me, isMe: true }, ...list] : list;
  }),
  userFollowing: (id) => call(() => http.get(`/users/${id}/following`), () => {
    const p = personOf(id); if (!p) throw { message: 'This profile could not be found' };
    if (!canSeeOwner(id)) throw { message: 'This account is private' };
    const list = graph(id, 3).map(relView);
    return p.follower ? [{ ...db.me, isMe: true }, ...list] : list;
  }),
  // idempotent: following someone twice never creates a second relationship. A private account gets a request instead.
  follow: (id) => call(() => http.post(`/users/${id}/follow`), () => {
    const p = findPerson(id);
    if (rel.blocked.includes(id)) throw { message: 'This profile isn’t available' };
    if (p.isPrivate && !isFol(p)) { rel.requested[id] = true; keepRel(); return { following: false, requested: true, followers: relView(p).followers }; }
    rel.follow[id] = true; delete rel.requested[id]; keepRel();
    return { following: true, requested: false, followers: relView(p).followers };
  }),
  // also cancels a pending request
  userFriends: (id) => call(() => http.get(`/users/${id}/friends`), () => []),
  myProfileLikes: () => call(() => http.get('/users/me/likes'), () => []),
  likeProfile: (id, on) => call(() => (on ? http.post(`/users/${id}/like`) : http.delete(`/users/${id}/like`)), () => ({ liked: on, likes: on ? 1 : 0 })),
  unfollow: (id) => call(() => http.delete(`/users/${id}/follow`), () => {
    const p = findPerson(id); rel.follow[id] = false; delete rel.requested[id]; keepRel();
    return { following: false, requested: false, followers: relView(p).followers };
  }),
  // hides one person from "People you know"; the account and any follow relationship are untouched
  dismissSuggestion: (id) => call(() => http.delete(`/suggestions/${id}`), () => {
    findPerson(id); if (!rel.removed.includes(id)) rel.removed.push(id); keepRel(); return { ok: true };
  }),
  blockUser: (id) => call(() => http.post(`/users/${id}/block`), () => {
    findPerson(id); if (!rel.blocked.includes(id)) rel.blocked.push(id);
    rel.follow[id] = false; delete rel.requested[id]; keepRel(); return { blocked: true };
  }),
  unblockUser: (id) => call(() => http.delete(`/users/${id}/block`), () => {
    findPerson(id); rel.blocked = rel.blocked.filter((x) => x !== id); keepRel(); return { blocked: false };
  }),
  // follow requests I have received (server only: the demo has no incoming requests)
  followRequests: () => call(() => http.get('/follow-requests'), () => []),
  respondFollowRequest: (id, accept) => call(() => (accept ? http.post(`/follow-requests/${id}/accept`) : http.delete(`/follow-requests/${id}`)), () => ({ ok: true })),
  createPost: async ({ file, poster = null, kind = 'post', caption = '', tags = [], tagPos = {}, commentsOff = false, hideLikes = false, altText = '', publishAt = '', onProgress, onStatus }) => {
  if (!file) throw new Error('Choose an image or video');
  // 1) shrink big phone videos on the device first (30-80 MB -> a few MB): this is what stops "connection dropped"
  let durationS = null;
  if (/^video\//.test(file.type || '')) {
    onStatus?.('Optimising video…');
    const r = await compressVideoForUpload(file, { onProgress: (p) => onProgress?.(0, p) });
    file = r.file; durationS = r.durationS;
  }
  if (file.size > MAX_UPLOAD_BYTES) throw new Error(`That file is ${Math.round(file.size / 1048576)} MB. Please choose one under ${Math.round(MAX_UPLOAD_BYTES / 1048576)} MB (a shorter video or lower quality).`);
  // 2) make sure the (possibly sleeping) server is awake before sending the body, otherwise the upload dies while it boots
  onStatus?.('Connecting…');
  await axios.get(API_BASE.replace(/\/api\/v1\/?$/, '') + '/health', { timeout: 70000 }).catch(() => {});

  const build = () => {
    const data = new FormData();
    data.append('media', file);
    if (poster) data.append('poster', poster);
    data.append('kind', kind); // 'reel' or 'post': decides which tab a video lands in
    data.append('caption', caption);
    if (durationS) data.append('durationS', String(durationS));
    tags.slice(0, 10).forEach((id) => data.append('tags', id));
    if (tags.length) data.append('tagPos', JSON.stringify(tagPos));
    if (commentsOff) data.append('commentsOff', '1');
    if (hideLikes) data.append('hideLikes', '1');
    if (altText.trim()) data.append('altText', altText.trim());
    if (publishAt) data.append('publishAt', publishAt);
    return data;
  };
  // 3) upload; if the connection drops BEFORE the file finished sending (so nothing was saved), retry automatically
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    let sentAll = false;
    try {
      onStatus?.(attempt ? `Retrying upload (${attempt + 1}/3)…` : 'Uploading…');
      const response = await http.post('/posts', build(), {
        timeout: UPLOAD_TIMEOUT,
        onUploadProgress: (e) => { if (e.total) { const pct = Math.min(100, Math.round((e.loaded / e.total) * 100)); if (pct >= 100) sentAll = true; onProgress?.(pct); } },
      });
      return response.data;
    } catch (e) {
      lastErr = e;
      const noReply = !e?.response;
      if (!noReply || sentAll || attempt === 2) throw e; // server answered, or the file already arrived: do not post twice
      await sleep(2000 * (attempt + 1));
    }
  }
  throw lastErr;
},
  // post interactions
  updatePost: (id, b) => call(() => http.patch(`/posts/${id}`, b), () => ({ ok: true, ...b })),
  likePost: (id) => call(() => http.post(`/posts/${id}/like`), () => { const p = findPost(id); postState.liked[id] = true; keepPosts(); return { liked: true, likes: postView(p).likes }; }),
  unlikePost: (id) => call(() => http.delete(`/posts/${id}/like`), () => { const p = findPost(id); postState.liked[id] = false; keepPosts(); return { liked: false, likes: postView(p).likes }; }),
  savePost: (id) => call(() => http.post(`/posts/${id}/save`), () => { findPost(id); postState.saved[id] = true; keepPosts(); return { saved: true }; }),
  unsavePost: (id) => call(() => http.delete(`/posts/${id}/save`), () => { findPost(id); delete postState.saved[id]; keepPosts(); return { saved: false }; }),
  // manage my own post / reel (owner only) + report someone else's
  addPostVoice: (id, blob) => call(() => { const f = new FormData(); f.append('voice', blob, blob.type.includes('mp4') ? 'voice.m4a' : 'voice.webm'); return http.post(`/posts/${id}/voice`, f, multipart); }, () => ({ ok: true })),
  deletePost: (id) => call(() => http.delete(`/posts/${id}`), () => ({ ok: true })),
  archivePost: (id) => call(() => http.post(`/posts/${id}/archive`), () => ({ ok: true, archived: true })),
  unarchivePost: (id) => call(() => http.delete(`/posts/${id}/archive`), () => ({ ok: true, archived: false })),
  lockPost: (id) => call(() => http.post(`/posts/${id}/lock`), () => ({ ok: true, locked: true })),
  unlockPost: (id) => call(() => http.delete(`/posts/${id}/lock`), () => ({ ok: true, locked: false })),
  reportPost: (id, reason, details = '') => call(() => http.post('/reports', { targetType: 'post', targetId: id, reason, details }), () => ({ ok: true })),
  postComments: (id) => call(() => http.get(`/posts/${id}/comments`), () => {
    const p = findPost(id);
    return [...p.comments, ...(postState.comments[id] || [])].sort((a, b) => new Date(a.at) - new Date(b.at));
  }),
  commentPost: (id, text) => call(() => http.post(`/posts/${id}/comments`, { text }), () => {
    findPost(id);
    const t = String(text || '').trim();
    if (!t) throw { message: 'Write a comment first' };
    if (t.length > 500) throw { message: 'Comments can be up to 500 characters' };
    const c = { id: uid(), userId: db.me.id, name: db.me.name, avatar: db.me.avatar, text: t, at: new Date().toISOString() };
    (postState.comments[id] ||= []).push(c); keepPosts(); return c;
  }),
  directChat: (id) => call(() => http.post('/conversations/direct', { userId: id }), () => { findPerson(id); return chatFor(id); }),
  addFriend: (id) => call(() => http.post(`/friends/${id}`), () => ({ requested: true })),
  // parental controls (needs the real server)
  parental: () => call(() => http.get('/parental'), () => ({ children: [], parents: [] })),
  parentCode: () => call(() => http.post('/parental/code'), () => ({ code: 'DEMO1234' })),
  parentJoin: (code) => call(() => http.post('/parental/join', { code }), () => ({ ok: true })),
  parentRemove: (id) => call(() => http.delete(`/parental/${id}`), () => ({ ok: true })),
  childViews: (id) => call(() => http.get(`/parental/children/${id}/views`), () => []),
  logReel: (kind, refId) => call(() => http.post('/parental/views', { kind, refId }), () => ({ ok: true })),
  // stories
  // The server keeps the editor settings (filter / crop-fit / drawings / music) inside `meta`; the viewer reads them straight off the item.
  stories: () => call(() => http.get('/stories'), () => db.stories).then((list) => (Array.isArray(list) ? list.map((g) => ({ ...g, items: (g.items || []).map(flattenStoryItem) })) : list)),
  // records that I watched this story item (the server then marks the ring as seen = faded)
  viewStory: (id) => call(() => http.post(`/stories/${id}/view`), () => {
    for (const g of db.stories || []) { const it = (g.items || []).find((m) => m.id === id); if (it) { it.seen = true; g.seen = g.items.every((m) => m.seen); } }
    return { ok: true };
  }),
  storySettings: () => call(() => http.get('/stories/settings'), () => ({ hiddenIds: [], closeFriendsIds: [] })),
  saveStorySettings: (values) => call(() => http.put('/stories/settings', values), () => values),
  archivedStories: () => call(() => http.get('/stories/archive'), () => []),
  archiveStory: (id) => call(() => http.post(`/stories/${id}/archive`), () => {
    const mine = db.stories.find(s => s.mine); if (mine) mine.items = mine.items.filter(i => i.id !== id);
    return { ok: true };
  }),
  deleteStory: (id) => call(() => http.delete(`/stories/${id}`), () => {
    const mine = db.stories.find(s => s.mine); if (mine) mine.items = mine.items.filter(i => i.id !== id);
    return { ok: true };
  }),
  // p = { file, caption, mentions, filter, transform, overlay:{strokes,items}, audio:{blob,name,artist,start}, audience:{id,ids} }
  // Media is uploaded untouched; edits (filter / crop / drawing / text / stickers) travel as JSON so the viewer renders them at any size.
  createStory: (p) => call(() => {
    const audience = p.audience || { id: 'contacts', ids: [] };
    const opts = audience.id === 'close'
      ? { privacy: 'selected', audienceIds: JSON.stringify(p.closeFriendsIds || []) }
      : audience.id === 'public' ? { privacy: 'everyone' }
      : audience.id === 'except' ? { privacy: 'followers', excludedIds: JSON.stringify(audience.ids || []) }
      : { privacy: 'followers' };
    const f = form({ ...opts, trimStart: p.trim?.start, trimEnd: p.trim?.end, media: p.file, caption: p.caption, mentionIds: JSON.stringify(p.mentions || []), audio: p.audio?.blob, meta: JSON.stringify({ mentions: p.mentions, filter: p.filter, transform: p.transform, overlay: p.overlay, audience: p.audience, audioMeta: p.audio && { name: p.audio.name, artist: p.audio.artist, start: p.audio.start, kind: p.audio.kind } }) });
    return http.post('/stories', f, multipart);
  }, () => {
    const mine = db.stories[0];
    const it = { id: uid(), src: URL.createObjectURL(p.file), type: p.file.type.startsWith('video') ? 'video' : 'image', ago: 'now', caption: p.caption, mentions: p.mentions, filter: p.filter, transform: p.transform, overlay: p.overlay,
      audio: p.audio ? { src: p.audio.src, name: p.audio.name, artist: p.audio.artist, start: p.audio.start } : null, audience: p.audience };
    mine.items.push(it); db.storyViewers[it.id] = []; return mine;
  }),
  // the server stores the reaction/reply AND drops a message into the conversation with the story's owner
  reactStory: (id, emoji) => call(() => http.post(`/stories/${id}/react`, { emoji }), () => {
    const f = findStoryItem(id); if (!f) return { ok: true };
    pushStoryMsg({ userId: f.story.userId, name: f.story.name.replace(/\s*🎤/, ''), avatar: f.story.avatar, from: 'me', kind: 'reaction', emoji, item: f.item, owner: 'theirs' });
    return { ok: true };
  }),
  unreactStory: (id) => call(() => http.delete(`/stories/${id}/react`), () => ({ ok: true })),
  replyStory: (id, text) => call(() => http.post(`/stories/${id}/reply`, { text }), () => {
    const f = findStoryItem(id); if (!f) return { ok: true };
    pushStoryMsg({ userId: f.story.userId, name: f.story.name.replace(/\s*🎤/, ''), avatar: f.story.avatar, from: 'me', kind: 'reply', text, item: f.item, owner: 'theirs' });
    return { ok: true };
  }),
  // who saw / liked / replied to one of my story items
  storyViewers: (id) => call(() => http.get(`/stories/${id}/viewers`), () => (db.storyViewers[id] || []).map((v) => ({ ...v, chatId: chatFor(v.userId, v).id })).sort((a, b) => Number(b.liked) - Number(a.liked))),
  // couple
  couple: () => call(() => http.get('/couple'), () => db.couple),
  invitePartner: (b) => call(() => http.post('/couple/invite', b), () => ({ sent: true })),
  acceptCouple: (inviteId) => call(() => http.post('/couple/accept', { inviteId }), () => ({ ok: true, status: 'active' })),
  rejectCouple: (inviteId) => call(() => http.post('/couple/reject', { inviteId }), () => ({ ok: true, status: 'rejected' })),
  removePartner: () => call(() => http.delete('/couple'), () => { db.couple.partner = null; return { ok: true }; }),
  withdrawCoupleInvite: (id) => call(() => http.delete(`/couple/invite/${id}`), () => ({ ok: true })),
  journal: () => call(() => http.get('/couple/journal'), () => db.journal),
  addJournal: (b) => call(() => http.post('/couple/journal', b), () => { const j = { id: uid(), date: new Date().toISOString().slice(0, 10), ...b }; db.journal.unshift(j); return j; }),
  deleteJournal: (id) => call(() => http.delete(`/couple/journal/${id}`), () => { db.journal = db.journal.filter((j) => j.id !== id); return { ok: true }; }),
  goals: () => call(() => http.get('/couple/goals'), () => db.goals),
  addGoal: (b) => call(() => http.post('/couple/goals', b), () => { const g = { id: uid(), done: false, ...b }; db.goals.push(g); return g; }),
  toggleGoal: (id) => call(() => http.patch(`/couple/goals/${id}/toggle`), () => { const g = db.goals.find((x) => x.id === id); g.done = !g.done; return g; }),
  deleteGoal: (id) => call(() => http.delete(`/couple/goals/${id}`), () => { db.goals = db.goals.filter((g) => g.id !== id); return { ok: true }; }),
  // couple calendar, shared availability, live location (server rules: backend/src/couple, shared logic: src/couple)
  coupleAppointments: (params) => call(() => http.get('/couple/appointments', { params }), () => coupleService.appointments(params)),
  createAppointment: (b) => call(() => http.post('/couple/appointments', b), () => coupleService.createAppointment(b)),
  updateAppointment: (id, b) => call(() => http.put(`/couple/appointments/${id}`, b), () => coupleService.updateAppointment(id, b)),
  planInvitations: () => call(() => http.get('/couple/appointments/invitations'), () => []),
  respondPlan: (id, action, rev) => call(() => http.post(`/couple/appointments/${id}/respond`, { action, rev }), () => ({ ok: true })),
  cancelAppointment: (id) => call(() => http.delete(`/couple/appointments/${id}`), () => coupleService.cancelAppointment(id)),
  availability: (params) => call(() => http.get('/couple/availability', { params }), () => coupleService.availability(params)),
  addAvailability: (b) => call(() => http.post('/couple/availability', b), () => coupleService.addAvailability(b)),
  updateAvailability: (id, b) => call(() => http.put(`/couple/availability/${id}`, b), () => coupleService.updateAvailability(id, b)),
  deleteAvailability: (id) => call(() => http.delete(`/couple/availability/${id}`), () => coupleService.deleteAvailability(id)),
  couplePlans: (params) => call(() => http.get('/couple/plans', { params }), () => coupleService.plans(params)),
  setHim: (iAmHim) => call(() => http.put('/couple', { iAmHim }), () => { db.couple.iAmHim = iAmHim; return db.couple; }),
  coupleSlots: (params) => call(() => http.get('/couple/slots', { params }), () => coupleService.slots(params)),
  locationState: () => call(() => http.get('/couple/location'), () => coupleService.locationState()),
  startLocation: (b) => call(() => http.post('/couple/location/session', b), () => coupleService.startLocation(b)),
  stopLocation: () => call(() => http.delete('/couple/location/session'), () => coupleService.stopLocation()),
  pushLocation: (b) => call(() => http.put('/couple/location', b), () => coupleService.pushLocation(b)),
  requestLocation: () => call(() => http.post('/couple/location/request'), () => coupleService.requestLocation()),
  // events
  events: () => call(() => http.get('/events'), () => db.events),
  saveEvent: (b) => call(() => (b.id ? http.put(`/events/${b.id}`, b) : http.post('/events', b)), () => {
    const old = b.id && db.events.find((e) => e.id === b.id);
    if ((!old || old.date !== b.date || old.time !== b.time) && startsInPast(`${b.date}T${b.time || '23:59'}`)) throw { message: PAST_MESSAGE };
    if (b.id) { Object.assign(db.events.find((e) => e.id === b.id), b); return b; }
    const e = { id: uid(), ...b }; db.events.push(e); return e;
  }),
  deleteEvent: (id) => call(() => http.delete(`/events/${id}`), () => { db.events = db.events.filter((e) => e.id !== id); return { ok: true }; }),
  // memories
  media: (params) => call(() => http.get('/memories', { params }), () => {
    const q = (params?.q || '').toLowerCase();
    return db.media.filter((m) => (!params?.type || m.type === params.type) && (!params?.album || m.album === params.album) && (m.album.toLowerCase().includes(q)));
  }),
  uploadMedia: (file, album) => call(() => http.post('/memories', form({ file, album }), multipart), () => {
    const isVideo = file.type.startsWith('video');
    const m = { id: uid(), type: isVideo ? 'video' : 'photo', album: album || 'Trips', src: URL.createObjectURL(file), duration: isVideo ? '0:10' : undefined, date: new Date().toISOString().slice(0, 10) };
    db.media.unshift(m); return m;
  }),
  deleteMedia: (id) => call(() => http.delete(`/memories/${id}`), () => { db.media = db.media.filter((m) => m.id !== id); return { ok: true }; }),
  // daily / timeline / calls / private space
  channels: () => call(() => http.get('/channels'), () => db.channels),
  channelClips: (id, before, mine) => call(
    () => http.get(`/channels/${encodeURIComponent(id)}/clips`, { params: { limit: 20, ...(before ? { before } : {}), ...(mine ? { mine: 1 } : {}) } }),
    () => ({ items: [], nextBefore: null })
  ),
  deleteChannelClip: (id, clipId) => call(() => http.delete(`/channels/${encodeURIComponent(id)}/clips/${encodeURIComponent(clipId)}`), () => ({ ok: true })),
  postChannelText: (id, caption) => call(
    () => http.post(`/channels/${encodeURIComponent(id)}/clips`, { kind: 'text', caption }),
    () => { throw new Error('Channel posts require the real backend (VITE_USE_MOCK=false)'); }
  ),
  uploadChannelVision: (id, file, { title = '', caption = '' } = {}) => call(
    () => http.post(`/channels/${encodeURIComponent(id)}/clips`, form({ media: file, kind: 'image', title, caption }), multipart),
    () => { throw new Error('Channel posts require the real backend (VITE_USE_MOCK=false)'); }
  ),
  uploadChannelClip: (id, file, { title = '', caption = '' } = {}) => call(
    async () => {
      // same safeguards as posts: shrink big phone videos first and wake a sleeping server before sending the body
      const r = await compressVideoForUpload(file);
      if (r.file.size > MAX_UPLOAD_BYTES) throw new Error(`That video is ${Math.round(r.file.size / 1048576)} MB. Please choose one under ${Math.round(MAX_UPLOAD_BYTES / 1048576)} MB.`);
      await axios.get(API_BASE.replace(/\/api\/v1\/?$/, '') + '/health', { timeout: 70000 }).catch(() => {});
      let lastErr;
      for (let attempt = 0; attempt < 3; attempt++) {
        try { return await http.post(`/channels/${encodeURIComponent(id)}/clips`, form({ media: r.file, title, caption }), multipart); }
        catch (e) { lastErr = e; if (e?.response || attempt === 2) throw e; await sleep(2000 * (attempt + 1)); }
      }
      throw lastErr;
    },
    () => { throw new Error('Channel clip uploads require the real backend (VITE_USE_MOCK=false)'); }
  ),
  likeChannelClip: (id, clipId, liked) => call(
    () => liked ? http.put(`/channels/${encodeURIComponent(id)}/clips/${encodeURIComponent(clipId)}/like`) : http.delete(`/channels/${encodeURIComponent(id)}/clips/${encodeURIComponent(clipId)}/like`),
    () => ({ liked, count: 0 })
  ),
  channelClipComments: (id, clipId) => call(
    () => http.get(`/channels/${encodeURIComponent(id)}/clips/${encodeURIComponent(clipId)}/comments`),
    () => ({ items: [] })
  ),
  commentChannelClip: (id, clipId, body) => call(
    () => http.post(`/channels/${encodeURIComponent(id)}/clips/${encodeURIComponent(clipId)}/comments`, { body }),
    () => { throw new Error('Channel clip comments require the backend'); }
  ),
  deleteChannelClipComment: (id, clipId, commentId) => call(
    () => http.delete(`/channels/${encodeURIComponent(id)}/clips/${encodeURIComponent(clipId)}/comments/${encodeURIComponent(commentId)}`),
    () => ({ ok: true })
  ),
  createChannel: (b) => call(() => http.post('/channels', b), () => {
    const c = { id: uid(), icon: null, last: 'Channel created', time: 'now', unread: 0, ...b }; db.channels.unshift(c); return c;
  }),
  activity: () => call(() => http.get('/timeline/activity'), () => db.activity),
  calls: () => call(() => http.get('/calls'), () => db.calls),
  scheduledCalls: () => call(() => http.get('/calls/scheduled'), () => [...db.scheduled].sort((a, b) => new Date(a.at) - new Date(b.at))),
  scheduleCall: (b) => call(() => http.post('/calls/scheduled', b), () => { const c = { id: uid(), ...b }; db.scheduled.push(c); return c; }),
  cancelScheduledCall: (id) => call(() => http.delete(`/calls/scheduled/${id}`), () => { db.scheduled = db.scheduled.filter((c) => c.id !== id); return { ok: true }; }),
  clearCalls: () => call(() => http.delete('/calls'), () => { db.calls = []; return { ok: true }; }),
  placeCall: (b) => call(() => http.post('/calls', b), () => {
    const c = { id: uid(), fav: false, dir: 'out', when: 'Today, ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), ...b };
    db.calls.unshift(c); return c;
  }),
  markRead: (id) => call(() => http.post(`/conversations/${id}/read`), () => { const c = db.conversations.find((x) => x.id === id); if (c) c.unread = 0; return { ok: true }; }),
  registerDevice: (b) => call(() => http.post('/users/me/devices', b), () => ({ ok: true })),
  iceServers: () => call(() => http.get('/calls/ice-servers'), () => ({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] })),
  startCall: (b) => call(() => http.post('/calls', b), () => { throw { message: 'Calls need the live server' }; }),
  markAllRead: () => call(() => http.patch('/conversations/read-all'), () => { db.conversations.forEach((c) => { if (!c.locked && c.type !== 'couple') c.unread = 0; }); return { ok: true }; }),
  lockChat: (id, locked) => call(() => http.patch(`/conversations/${id}/lock`, { locked }), () => { const c = db.conversations.find((x) => x.id === id); if (c) c.locked = locked; return c; }),
  places: () => call(() => http.get('/places'), () => db.places).then((list) => list.map(placeIn)),
  addPlace: (b) => call(() => http.post('/places', { ...b, lat: b.latitude, lng: b.longitude }), () => { const l = { id: uid(), ...b }; db.places.push(l); keepPlaces(); return l; }),
  deletePlace: (id) => call(() => http.delete(`/places/${id}`), () => { db.places = db.places.filter((l) => l.id !== id); keepPlaces(); return { ok: true }; }),
  markNotificationRead: (id) => call(() => http.put(`/notifications/${encodeURIComponent(id)}/read`), () => ({ ok: true })),
  notifications: () => call(() => http.get('/notifications'), () => [...callEventService.notifications(), ...coupleService.notifications(), ...db.notifications]),
  // scheduled calls ("call events"): /call-events, because /events is the couple calendar. Rules: src/callEvents/logic.js, server: backend/src/callEvents
  ceList: (scope) => call(() => http.get('/call-events', scope ? { params: { scope } } : undefined), () => callEventService.list()),
  ceGet: (id) => call(() => http.get(`/call-events/${id}`), () => callEventService.get(id)),
  ceByLink: (meetingId) => call(() => http.get(`/call-events/link/${meetingId}`), () => callEventService.byMeeting(meetingId)),
  ceDraftId: () => randomId(),
  ceCreate: (b) => call(() => http.post('/call-events', b), () => callEventService.create(b)),
  ceUpdate: (id, b) => call(() => http.put(`/call-events/${id}`, b), () => callEventService.update(id, b)),
  ceCancel: (id) => call(() => http.delete(`/call-events/${id}`), () => callEventService.cancel(id)),
  ceAddGuests: (id, guestIds) => call(() => http.post(`/call-events/${id}/guests`, { guestIds }), () => callEventService.addGuests(id, guestIds)),
  ceRemoveGuest: (id, userId) => call(() => http.delete(`/call-events/${id}/guests/${userId}`), () => callEventService.removeGuest(id, userId)),
  ceRespond: (id, status) => call(() => http.post(`/call-events/${id}/respond`, { status }), () => callEventService.respond(id, status)),
  ceParticipants: (id) => call(() => http.get(`/call-events/${id}/participants`), () => callEventService.participants(id)),
  ceJoin: (id) => call(() => http.post(`/call-events/${id}/join`), () => callEventService.join(id)),
  ceLeave: (id) => call(() => http.post(`/call-events/${id}/leave`), () => callEventService.leave(id)),
  ceDecide: (id, userId, approve) => call(() => http.post(`/call-events/${id}/requests/${userId}`, { approve }), () => callEventService.decideRequest(id, userId, approve)),
  albums: () => Promise.resolve(mock.albums),
};
