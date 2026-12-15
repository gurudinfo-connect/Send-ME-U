// One-to-one voice / video calls.
//
// The server (backend/src/modules/calls.ts + sockets/index.ts) already did everything except carry the media: it creates the call,
// rings the other person (socket event + push), tracks answered / rejected / missed, and relays WebRTC signalling.
// This file is the missing client half:
//
//   caller                                         callee
//   POST /calls ───────────────────────────────►   socket "call:incoming" (+ push if the app is closed)
//   (shows "Calling…", plays ring-back)             (shows the ringing screen)
//                                                   Accept → mic/camera → emit "call:answer"
//   socket "call:answered" ◄──────────────────────  server → both
//   createOffer → "call:signal" offer ───────────►  setRemoteDescription, createAnswer
//   setRemoteDescription ◄───── "call:signal" answer
//   ICE candidates both ways via "call:signal" ... → connected → timer starts
//
// Media goes peer-to-peer. Behind strict mobile NATs it needs the server's TURN settings (TURN_URLS / TURN_SECRET).
import { create } from 'zustand';
import { api, errMsg, USE_MOCK } from '../services/api';
import { connectSocket, getSocket } from '../services/socket';
import { useAuth, useUI } from '../store';

const IDLE = { phase: 'idle', callId: null, video: false, peer: null, dir: null, muted: false, camOff: false, secs: 0, status: '', local: null, remote: null, hasRemoteVideo: false };
export const useCall = create(() => ({ ...IDLE }));
const set = (p) => useCall.setState(p);
const get = () => useCall.getState();

let pc = null; let localStream = null; let ice = [];
let pendingSignals = []; let queuedCandidates = []; let remoteSet = false; let offered = false; let answeredEarly = false; let wantCancel = false;
let clock = null; let liveSince = 0; let ringTimer = null; let endTimer = null;
let wiredSocket = null; let wiredHandlers = null;
const myId = () => useAuth.getState().user?.id;
const toast = (m) => useUI.getState().notify(m);
const fmtDur = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// ---- ring tones (generated, so no audio files are needed) ----
const sounds = (() => {
  let ctx = null; let iv = null;
  const beep = (freq, dur, vol) => {
    try {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = freq; g.gain.value = vol; o.connect(g); g.connect(ctx.destination);
      o.start(); g.gain.setTargetAtTime(0, ctx.currentTime + dur - 0.06, 0.02); o.stop(ctx.currentTime + dur);
    } catch { /* audio blocked: the screen still shows the call */ }
  };
  const stop = () => { clearInterval(iv); iv = null; try { navigator.vibrate?.(0); } catch { /* ignore */ } };
  const start = (kind) => {
    stop();
    try { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); ctx.resume?.(); } catch { return; }
    const ring = () => {
      if (kind === 'in') { beep(880, 0.35, 0.18); setTimeout(() => beep(660, 0.35, 0.18), 430); try { navigator.vibrate?.([350, 150, 350]); } catch { /* ignore */ } }
      else beep(425, 1.1, 0.08);
    };
    ring(); iv = setInterval(ring, kind === 'in' ? 2300 : 3200);
  };
  return { start, stop };
})();

const emit = (event, payload, cb) => { const s = getSocket(); if (s) s.emit(event, payload, cb); };
const signal = (callId, type, data) => emit('call:signal', { callId, type, data });

async function getMedia(video) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('This device cannot use the microphone');
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: video ? { facingMode: 'user' } : false });
  } catch (e) {
    throw new Error(e?.name === 'NotAllowedError' ? `Allow microphone${video ? ' and camera' : ''} access to make calls` : e?.name === 'NotFoundError' ? 'No microphone was found' : (e?.message || 'Could not start the microphone'));
  }
}

function cleanup() {
  sounds.stop(); clearInterval(clock); clock = null; clearTimeout(ringTimer); ringTimer = null;
  try { pc?.close(); } catch { /* ignore */ }
  pc = null; localStream?.getTracks().forEach((t) => t.stop()); localStream = null;
  pendingSignals = []; queuedCandidates = []; remoteSet = false; offered = false; answeredEarly = false; wantCancel = false; ice = [];
}

/** Show a short "Call ended" note, then go back to idle. */
function finish(note) {
  cleanup(); clearTimeout(endTimer);
  if (!note) { set({ ...IDLE }); return; }
  set({ ...IDLE, phase: 'ended', status: note, peer: get().peer, video: false });
  endTimer = setTimeout(() => set({ ...IDLE }), 1800);
}

function goLive() {
  if (get().phase === 'live') return;
  sounds.stop(); clearTimeout(ringTimer); liveSince = Date.now();
  set({ phase: 'live', status: '', secs: 0 });
  clock = setInterval(() => set({ secs: Math.floor((Date.now() - liveSince) / 1000) }), 1000);
}

function makePc(callId) {
  pc = new RTCPeerConnection({ iceServers: ice });
  localStream?.getTracks().forEach((t) => pc.addTrack(t, localStream));
  const remote = new MediaStream();
  pc.ontrack = (e) => {
    (e.streams[0]?.getTracks() || [e.track]).forEach((t) => { if (!remote.getTracks().includes(t)) remote.addTrack(t); });
    set({ remote, hasRemoteVideo: remote.getVideoTracks().length > 0 });
  };
  pc.onicecandidate = (e) => { if (e.candidate) signal(callId, 'candidate', e.candidate.toJSON()); };
  pc.onconnectionstatechange = () => {
    const s = pc?.connectionState;
    if (s === 'connected') goLive();
    else if (s === 'failed') { emit('call:failed', { callId }); finish('Connection lost'); window.dispatchEvent(new Event('smu:calls-changed')); }
  };
}

async function flushCandidates() { for (const c of queuedCandidates.splice(0)) { try { await pc.addIceCandidate(c); } catch { /* stale candidate */ } } }

async function onSignal(m) {
  if (!pc) { pendingSignals.push(m); return; }
  try {
    if (m.type === 'offer') {
      await pc.setRemoteDescription(m.data); remoteSet = true; await flushCandidates();
      const answer = await pc.createAnswer(); await pc.setLocalDescription(answer);
      signal(m.callId, 'answer', { type: answer.type, sdp: answer.sdp });
    } else if (m.type === 'answer') {
      await pc.setRemoteDescription(m.data); remoteSet = true; await flushCandidates();
    } else if (m.type === 'candidate') {
      if (remoteSet) await pc.addIceCandidate(m.data); else queuedCandidates.push(m.data);
    }
  } catch (e) { console.warn('[call] signal failed', m.type, e?.message); }
}

async function sendOffer(callId) {
  if (offered) return;
  if (!pc) { answeredEarly = true; return; }
  offered = true; sounds.stop(); set({ phase: 'connecting', status: 'Connecting…' });
  const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
  signal(callId, 'offer', { type: offer.type, sdp: offer.sdp });
}

// ---- socket events ----
function onIncoming(p) {
  const st = get();
  if (st.phase !== 'idle') { if (p.callId !== st.callId) emit('call:busy', { callId: p.callId }); return; } // same call re-sent on reconnect: ignore
  clearTimeout(endTimer);
  set({ ...IDLE, phase: 'incoming', dir: 'in', callId: p.callId, video: !!p.video, camOff: !p.video, peer: { id: p.from?.id, name: p.from?.name || 'Someone', avatar: p.from?.avatar }, status: p.video ? 'Incoming video call…' : 'Incoming voice call…' });
  sounds.start('in');
  ringTimer = setTimeout(() => { if (get().phase === 'incoming') { finish('Missed call'); window.dispatchEvent(new Event('smu:calls-changed')); } }, (p.ringSeconds || 45) * 1000);
}
function onAnswered(p) {
  const st = get(); if (p.callId !== st.callId) return;
  if (st.dir === 'out' && p.by !== myId()) sendOffer(p.callId).catch((e) => { console.warn(e); finish('Could not connect'); });
  else if (st.dir === 'in') { sounds.stop(); set({ status: 'Connecting…' }); }
}
function onEnded(p) {
  const st = get(); if (p.callId !== st.callId || st.phase === 'idle') return;
  let note = 'Call ended';
  if (p.reason === 'rejected') note = st.dir === 'out' ? 'Call declined' : 'Call ended';
  else if (p.reason === 'busy') note = 'Busy on another call';
  else if (p.status === 'missed' || p.reason === 'no_answer') note = st.dir === 'out' ? 'No answer' : 'Missed call';
  else if (p.reason === 'canceled') note = st.dir === 'in' ? 'Missed call' : 'Call canceled';
  else if (p.reason === 'failed') note = 'Connection lost';
  else if (p.durationSec > 0) note = `Call ended · ${fmtDur(p.durationSec)}`;
  finish(note); window.dispatchEvent(new Event('smu:calls-changed'));
}
function onSignalEvent(m) {
  const st = get();
  if (m.callId !== st.callId) { if (st.phase === 'incoming' || st.phase === 'idle') pendingSignals.push(m); return; }
  onSignal(m);
}

export const callEngine = {
  /** Wire the socket listeners (safe to call many times; re-wires if the socket was replaced). */
  attach() {
    if (USE_MOCK) return;
    const s = connectSocket(); if (!s || s === wiredSocket) return;
    if (wiredSocket && wiredHandlers) Object.entries(wiredHandlers).forEach(([e, h]) => wiredSocket.off(e, h));
    wiredHandlers = { 'call:incoming': onIncoming, 'call:answered': onAnswered, 'call:ended': onEnded, 'call:signal': onSignalEvent };
    Object.entries(wiredHandlers).forEach(([e, h]) => s.on(e, h));
    wiredSocket = s;
  },

  /** Place a call. Give peerId (a user) or conversationId (a direct chat). */
  async start({ peerId, conversationId, name, avatar, video = false }) {
    if (USE_MOCK) return toast('Calls need the live server. Demo mode cannot place calls.');
    if (get().phase !== 'idle' && get().phase !== 'ended') return toast('You are already on a call');
    if (!peerId && !conversationId) return toast('Choose someone to call');
    clearTimeout(endTimer); cleanup(); callEngine.attach();
    set({ ...IDLE, phase: 'outgoing', dir: 'out', video, camOff: !video, peer: { id: peerId, name: name || 'Calling…', avatar }, status: 'Starting…' });
    try {
      localStream = await getMedia(video);
      set({ local: localStream });
      const r = await api.startCall({ peerId: peerId || undefined, conversationId: conversationId || undefined, video });
      if (wantCancel) { emit('call:end', { callId: r.id }); finish(''); return; }
      ice = r.ice?.iceServers || [{ urls: 'stun:stun.l.google.com:19302' }];
      set({ callId: r.id, status: r.calleeOnline ? 'Ringing…' : 'Calling…', peer: { id: r.userId || peerId, name: r.name || name, avatar: r.avatar || avatar } });
      makePc(r.id); sounds.start('out');
      if (answeredEarly) sendOffer(r.id);
      for (const m of pendingSignals.splice(0)) if (m.callId === r.id) await onSignal(m);
    } catch (e) {
      finish(''); toast(errMsg(e));
    }
  },

  async accept() {
    const st = get(); if (st.phase !== 'incoming') return;
    sounds.stop(); clearTimeout(ringTimer); set({ phase: 'connecting', status: 'Connecting…' });
    try {
      localStream = await getMedia(st.video); set({ local: localStream });
      const r = await api.iceServers().catch(() => null);
      ice = r?.iceServers?.length ? r.iceServers : [{ urls: 'stun:stun.l.google.com:19302' }];
      makePc(st.callId);
      await new Promise((res, rej) => {
        const s = getSocket(); if (!s) return rej(new Error('No connection to the call server'));
        s.timeout(8000).emit('call:answer', { callId: st.callId }, (err, a) => (err ? rej(new Error('The call server did not answer')) : a?.ok ? res() : rej(new Error(a?.error || 'Could not answer'))));
      });
      for (const m of pendingSignals.splice(0)) if (m.callId === st.callId) await onSignal(m);
    } catch (e) {
      emit('call:reject', { callId: st.callId }); finish(''); toast(errMsg(e)); window.dispatchEvent(new Event('smu:calls-changed'));
    }
  },

  decline() {
    const st = get(); if (st.phase !== 'incoming') return;
    emit('call:reject', { callId: st.callId }); finish(''); window.dispatchEvent(new Event('smu:calls-changed'));
  },

  /** Cancel while ringing / end while talking. */
  hangup() {
    const st = get();
    if (st.phase === 'idle' || st.phase === 'ended') return;
    if (st.callId) emit('call:end', { callId: st.callId }); else wantCancel = true; // still starting: cancel as soon as the server gives us the id
    const secs = st.phase === 'live' ? st.secs : 0;
    finish(secs ? `Call ended · ${fmtDur(secs)}` : (st.callId ? 'Call canceled' : '')); window.dispatchEvent(new Event('smu:calls-changed'));
  },

  toggleMute() { const m = !get().muted; localStream?.getAudioTracks().forEach((t) => { t.enabled = !m; }); set({ muted: m }); },
  toggleCamera() {
    const tr = localStream?.getVideoTracks() || []; if (!tr.length) return;
    const off = !get().camOff; tr.forEach((t) => { t.enabled = !off; }); set({ camOff: off });
  },
  reset() { clearTimeout(endTimer); finish(''); },
};

// signing out hangs up
if (typeof window !== 'undefined') window.addEventListener('smu:logout', () => callEngine.reset());
