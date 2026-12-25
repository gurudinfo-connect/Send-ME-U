import { useEffect, useRef, useState } from 'react';
import { X, Camera, Image as Img, SwitchCamera, Send, RotateCcw, Eye, Check, ArrowRight } from 'lucide-react';
import { api, errMsg, uploadErrMsg } from '../services/api';
import { StreakBadge } from '../streaks/components';
import { useUI } from '../store';
import { FILTERS, getFilter, paintOverlay, drawFiltered, canvasToBlob, renderFiltered, coverCrop } from '../streaks/filters';
import { FilterStrip } from '../streaks/SnapSheet';

// Chat camera ("snap"): TAP the shutter for a photo, HOLD it to record a video (up to MAX_SEC).
// What is taken is sent to this chat as a one-time-view snap: the other person can open it once,
// and can choose Save while viewing to keep it in the chat.
// Filters are for photos. A video is recorded straight from the camera, so the filter strip is hidden while holding.

const MAX_SEC = 15;
const HOLD_MS = 350;      // press longer than this = video
const MIN_VIDEO_MS = 700; // anything shorter is treated as an accidental hold
const MIMES = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
const pickMime = () => (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported ? '' : MIMES.find((m) => MediaRecorder.isTypeSupported(m)) || '');

// Two ways to use it:
//   - inside a chat:   <ChatSnap onSend={(file, type, ms) => ...} name="Riya" />  -> sends to that chat
//   - streak camera:   <ChatSnap chats={...} streaks={...} onSent={...} />        -> after shooting, pick who gets it (or tick "Select all")
export default function ChatSnap({ open, onClose, onSend, name, chats, streaks = {}, onSent }) {
  const people = !onSend;
  const notify = useUI((s) => s.notify);
  const [step, setStep] = useState('capture'); // capture | preview | people
  const [sel, setSel] = useState({});
  const [raw, setRaw] = useState(null);         // { blob, kind: 'image' | 'video', durationMs }
  const [filterId, setFilterId] = useState('normal');
  const [out, setOut] = useState(null);         // photo with the chosen filter: { blob, url }
  const [vurl, setVurl] = useState('');         // object URL of a recorded / chosen video
  const [live, setLive] = useState(false);
  const [facing, setFacing] = useState('environment');
  const [recMs, setRecMs] = useState(0);        // > 0 while recording
  const [sending, setSending] = useState(false);
  const video = useRef(null); const view = useRef(null); const ov = useRef(null); const stream = useRef(null);
  const upload = useRef(null); const native = useRef(null); const touch = useRef(null);
  const hold = useRef({ down: false, rec: false, timer: 0 });
  const rec = useRef({ mr: null, chunks: [], t0: 0, tick: 0, cancel: false });

  const stopStream = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; setLive(false); };
  const start = async (mode = facing) => {
    stopStream();
    if (!navigator.mediaDevices?.getUserMedia) return native.current?.click(); // no live camera: use the phone's camera app
    let st = null;
    try { st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: mode, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: true }); }
    catch {
      try { st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: mode, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false }); notify('Microphone is off, so videos will have no sound'); }
      catch { notify('Camera not available. Pick a photo instead'); native.current?.click(); return; }
    }
    stream.current = st; setLive(true);
    requestAnimationFrame(() => { if (video.current) { video.current.srcObject = st; video.current.play?.().catch(() => {}); } });
  };
  const reset = () => { setStep('capture'); setRaw(null); setFilterId('normal'); setSending(false); setRecMs(0); setSel({}); };
  useEffect(() => { if (open) { reset(); start(); } else { cancelRec(); stopStream(); } return () => { cancelRec(); stopStream(); }; }, [open]); // eslint-disable-line

  // photo + filter -> blob for the preview / send
  useEffect(() => {
    if (raw?.kind !== 'image') { setOut(null); return undefined; }
    let alive = true; let url = '';
    renderFiltered(raw.blob, filterId).then((blob) => { if (!alive) return; url = URL.createObjectURL(blob); setOut({ blob, url }); })
      .catch(() => { if (alive) { notify('Could not apply that filter'); setFilterId('normal'); } });
    return () => { alive = false; if (url) URL.revokeObjectURL(url); };
  }, [raw, filterId]); // eslint-disable-line
  // video -> object URL
  useEffect(() => {
    if (raw?.kind !== 'video') { setVurl(''); return undefined; }
    const u = URL.createObjectURL(raw.blob); setVurl(u);
    return () => URL.revokeObjectURL(u);
  }, [raw]);
  // live filter overlay on the viewfinder (same painter that is used for the saved photo)
  useEffect(() => {
    const c = ov.current; const v = view.current; if (!c || !v || step !== 'capture') return;
    const w = Math.max(2, Math.round(v.clientWidth)); const h = Math.max(2, Math.round(v.clientHeight));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    paintOverlay(c.getContext('2d'), w, h, recMs ? 'normal' : filterId);
  }, [filterId, step, live, open, recMs > 0]); // eslint-disable-line

  if (!open) return null;

  // ── photo ──
  const shoot = async () => {
    const v = video.current; const box = view.current; if (!v?.videoWidth || !box) return;
    try {
      const crop = coverCrop(v.videoWidth, v.videoHeight, box.clientWidth, box.clientHeight); // exactly what the viewfinder shows
      const c = drawFiltered(v, v.videoWidth, v.videoHeight, 'normal', { mirror: facing === 'user', crop });
      const blob = await canvasToBlob(c, 'image/jpeg', 0.92);
      setRaw({ blob, kind: 'image' }); stopStream(); setStep('preview');
    } catch { notify('Could not take the photo. Try again'); }
  };

  // ── video ──
  function cancelRec() {
    const r = rec.current; clearInterval(r.tick);
    if (r.mr && r.mr.state !== 'inactive') { r.cancel = true; try { r.mr.stop(); } catch { /* already stopped */ } }
    r.mr = null; setRecMs(0);
  }
  const startVideo = () => {
    const st = stream.current; if (!st) return;
    if (typeof MediaRecorder === 'undefined') { notify('Video is not supported in this browser. Tap for a photo'); hold.current.rec = false; return; }
    const mime = pickMime(); const r = rec.current;
    try {
      const mr = new MediaRecorder(st, mime ? { mimeType: mime, videoBitsPerSecond: 2_500_000 } : undefined);
      r.mr = mr; r.chunks = []; r.cancel = false; r.t0 = Date.now();
      mr.ondataavailable = (e) => { if (e.data?.size) r.chunks.push(e.data); };
      mr.onstop = () => {
        clearInterval(r.tick); const ms = Date.now() - r.t0; setRecMs(0);
        if (r.cancel) return;
        if (ms < MIN_VIDEO_MS || !r.chunks.length) return notify('Hold a little longer to record a video');
        const type = (mr.mimeType || mime || 'video/webm').split(';')[0];
        const file = new File(r.chunks, `snap-${Date.now()}.${type.includes('mp4') ? 'mp4' : 'webm'}`, { type });
        setRaw({ blob: file, kind: 'video', durationMs: Math.min(ms, MAX_SEC * 1000) }); stopStream(); setStep('preview');
      };
      mr.start(250); setRecMs(1);
      r.tick = setInterval(() => { const ms = Date.now() - r.t0; setRecMs(Math.max(1, ms)); if (ms >= MAX_SEC * 1000) { clearInterval(r.tick); stopVideo(); } }, 100);
      navigator.vibrate?.(15);
    } catch { notify('Could not record a video on this device. Tap for a photo'); hold.current.rec = false; }
  };
  function stopVideo() { const mr = rec.current.mr; if (mr && mr.state !== 'inactive') mr.stop(); }

  // ── shutter: tap = photo, hold = video ──
  const onDown = (e) => {
    if (!live || sending || hold.current.down) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    hold.current = { down: true, rec: false, timer: setTimeout(() => { hold.current.rec = true; startVideo(); }, HOLD_MS) };
  };
  const onUp = () => {
    const h = hold.current; if (!h.down) return;
    h.down = false; clearTimeout(h.timer);
    if (h.rec) stopVideo(); else shoot();
  };
  const onAbort = () => { const h = hold.current; if (!h.down) return; h.down = false; clearTimeout(h.timer); if (h.rec) stopVideo(); };

  // ── other controls ──
  const chosen = (e) => {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    const isVideo = f.type.startsWith('video');
    if (!isVideo && !f.type.startsWith('image')) return notify('Only photos and videos can be sent as Visions');
    stopStream(); setFilterId('normal'); setRaw({ blob: f, kind: isVideo ? 'video' : 'image', durationMs: undefined }); setStep('preview');
  };
  const retake = () => { reset(); start(); };
  const flip = () => { const m = facing === 'user' ? 'environment' : 'user'; setFacing(m); start(m); };
  const close = () => { cancelRec(); stopStream(); onClose(); };
  const pickFilter = (id) => setFilterId(id);
  const stepFilter = (d) => { const i = FILTERS.findIndex((f) => f.id === filterId); pickFilter(FILTERS[(i + d + FILTERS.length) % FILTERS.length].id); };
  const tStart = (e) => { const t = e.touches?.[0] || e; touch.current = { x: t.clientX, y: t.clientY }; };
  const tEnd = (e) => {
    const s = touch.current; touch.current = null; if (!s || recMs) return;
    const t = e.changedTouches?.[0] || e; const dx = t.clientX - s.x; const dy = t.clientY - s.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) stepFilter(dx < 0 ? 1 : -1);
  };

  const ready = raw && (raw.kind === 'video' || !!out);
  const send = async () => {
    if (!ready || sending) return;
    setSending(true);
    try {
      if (raw.kind === 'image') await onSend(new File([out.blob], `snap-${Date.now()}.jpg`, { type: out.blob.type || 'image/jpeg' }), 'image');
      else await onSend(raw.blob instanceof File ? raw.blob : new File([raw.blob], `snap-${Date.now()}.webm`, { type: raw.blob.type || 'video/webm' }), 'video', raw.durationMs);
      close();
    } catch (e) { setSending(false); notify(uploadErrMsg(e)); }
  };

  // streak mode: who gets it. Friends you owe a streak photo today come first.
  const rank = (c) => { const x = streaks[c.id]; return x?.count > 0 ? (x.doneToday || x.me ? 1 : 0) : 2; };
  const list = (chats || []).filter((c) => c.type === 'direct').sort((a, b) => rank(a) - rank(b) || (streaks[b.id]?.count || 0) - (streaks[a.id]?.count || 0) || a.name.localeCompare(b.name));
  const ids = list.filter((c) => sel[c.id]).map((c) => c.id);
  const allOn = list.length > 0 && ids.length === list.length;
  const toggle = (id) => setSel((v) => ({ ...v, [id]: !v[id] }));
  const toggleAll = () => setSel(allOn ? {} : Object.fromEntries(list.map((c) => [c.id, true])));
  const streakOnly = () => setSel(Object.fromEntries(list.filter((c) => streaks[c.id]?.count > 0).map((c) => [c.id, true])));
  const sendMany = async () => {
    if (!ready || !ids.length || sending) return;
    setSending(true);
    const file = raw.kind === 'image' ? new File([out.blob], `snap-${Date.now()}.jpg`, { type: out.blob.type || 'image/jpeg' }) : (raw.blob instanceof File ? raw.blob : new File([raw.blob], `snap-${Date.now()}.webm`, { type: raw.blob.type || 'video/webm' }));
    const res = await Promise.allSettled(ids.map((id) => api.sendSnap(id, file, raw.kind, raw.durationMs)));
    const ok = res.filter((r) => r.status === 'fulfilled').length;
    setSending(false);
    if (!ok) return notify(uploadErrMsg(res[0].reason) || errMsg(res[0].reason));
    notify(ok === ids.length ? `Vision sent to ${ok} ${ok === 1 ? 'person' : 'people'}` : `Sent to ${ok} of ${ids.length}. The rest failed`);
    onSent?.(); close();
  };

  const secs = Math.ceil(recMs / 1000);
  const C = 2 * Math.PI * 44; // ring length (r = 44)
  return (
    <div className="snap cs" role="dialog" aria-modal="true" aria-label="Send a Vision">
      <input ref={upload} type="file" accept="image/*,video/*" hidden onChange={chosen} />
      <input ref={native} type="file" accept="image/*,video/*" capture="environment" hidden onChange={chosen} />
      <header className="snap-top">
        <button className="icon-btn" aria-label="Close" onClick={close}><X size={24} /></button>
        <b>{step === 'capture' ? (recMs ? `● ${secs}s` : people ? 'Vision streak' : 'Vision') : step === 'people' ? 'Send to' : 'Send your vision'}</b>
        {step === 'capture' ? <button className="icon-btn" aria-label="Flip camera" onClick={flip} disabled={!live || !!recMs}><SwitchCamera size={22} /></button> : <button className="icon-btn" aria-label="Retake" onClick={retake} disabled={sending}><RotateCcw size={21} /></button>}
      </header>

      {step === 'capture' && (
        <div className="snap-cam">
          <div className="snap-view" ref={view} onTouchStart={tStart} onTouchEnd={tEnd} onMouseDown={tStart} onMouseUp={tEnd}>
            {live
              ? <video ref={video} playsInline muted style={{ filter: recMs || getFilter(filterId).css === 'none' ? undefined : getFilter(filterId).css, transform: facing === 'user' ? 'scaleX(-1)' : undefined }} />
              : <div className="snap-off"><Camera size={40} /><p>Tap for a photo, hold for a video. It is sent as a Vision each person can view once.</p></div>}
            <canvas ref={ov} className="snap-ov" aria-hidden />
          </div>
          {recMs ? <div className="cs-hint rec">Release to finish</div> : <FilterStrip value={filterId} onChange={pickFilter} />}
          <div className="snap-ctrl">
            <button className="snap-side" onClick={() => upload.current?.click()} aria-label="Upload a photo or video" disabled={!!recMs}><Img size={24} /><small>Upload</small></button>
            {live
              ? (
                <span className="cs-shutter-wrap">
                  <svg className="cs-ring" viewBox="0 0 100 100" aria-hidden><circle cx="50" cy="50" r="44" className="bg" /><circle cx="50" cy="50" r="44" className="fg" style={{ strokeDasharray: C, strokeDashoffset: C * (1 - Math.min(1, recMs / (MAX_SEC * 1000))) }} /></svg>
                  <button className={`snap-shutter cs-shutter ${recMs ? 'rec' : ''}`} aria-label="Shutter. Tap for photo, hold for video" onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={onAbort} onContextMenu={(e) => e.preventDefault()}><i /></button>
                </span>
              )
              : <button className="snap-shutter off" onClick={() => start()} aria-label="Open camera"><Camera size={28} /></button>}
            <span className="snap-side" aria-hidden />
          </div>
          <p className="cs-hint">Tap for photo · Hold for video</p>
        </div>
      )}

      {step === 'preview' && raw && (
        <div className="cs-pick">
          <div className="cs-prev">
            {raw.kind === 'image'
              ? (out ? <img src={out.url} alt="Your Vision" /> : <div className="snap-wait" />)
              : (vurl && <video src={vurl} autoPlay loop playsInline controls={false} onClick={(e) => (e.currentTarget.paused ? e.currentTarget.play() : e.currentTarget.pause())} />)}
          </div>
          {raw.kind === 'image' ? <FilterStrip value={filterId} onChange={pickFilter} label="Photo filters" /> : <div className="cs-hint">Videos are sent as recorded</div>}
          <div className="cs-bar">
            <span className="cs-once"><Eye size={16} /> View once</span>
            {people
              ? <button className="cs-send" disabled={!ready} onClick={() => setStep('people')} aria-label="Choose who gets it">Next <ArrowRight size={18} /></button>
              : <button className="cs-send" disabled={!ready || sending} onClick={send} aria-label={`Send to ${name || 'chat'}`}>{sending ? 'Sending…' : <>Send <Send size={18} /></>}</button>}
          </div>
        </div>
      )}

      {step === 'people' && (
        <div className="cs-people">
          <button type="button" className={`snap-row cs-all ${allOn ? 'on' : ''}`} role="checkbox" aria-checked={allOn} onClick={toggleAll} disabled={!list.length}>
            <span className="grow"><b>Select all</b><small>{ids.length ? `${ids.length} of ${list.length} selected` : `Send this Vision to all ${list.length} friends`}</small></span>
            <span className="snap-check">{allOn && <Check size={14} strokeWidth={3} />}</span>
          </button>
          <div className="snap-quick"><span>Each person can view it once</span><span className="snap-qa"><button onClick={streakOnly}>Streak friends only</button></span></div>
          <div className="snap-list" role="group" aria-label="Recipients">
            {list.length === 0 && <p className="st-empty">No friends to send to yet.</p>}
            {list.map((c) => {
              const x = streaks[c.id]; const on = !!sel[c.id];
              return (
                <button key={c.id} className={`snap-row ${on ? 'on' : ''}`} role="checkbox" aria-checked={on} onClick={() => toggle(c.id)}>
                  <img src={c.avatar} alt="" />
                  <span className="grow"><b>{c.name}</b><small>{x?.count > 0 ? (x.doneToday || x.me ? 'Streak safe for today' : x.status === 'at_risk' ? 'Streak at risk. A Vision keeps it going' : 'Waiting for you today') : 'No streak yet'}</small></span>
                  <StreakBadge s={x} />
                  <span className="snap-check">{on && <Check size={14} strokeWidth={3} />}</span>
                </button>
              );
            })}
          </div>
          <button className="snap-send" disabled={!ids.length || sending} onClick={sendMany}><Send size={18} />{sending ? 'Sending…' : ids.length ? `Send to ${ids.length}` : 'Select friends'}</button>
        </div>
      )}
    </div>
  );
}
