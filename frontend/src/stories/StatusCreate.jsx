import { useEffect, useMemo, useRef, useState } from 'react';
import { AudioLines, Camera, Check, ChevronDown, ChevronUp, Folder, Image as ImageIcon, LayoutGrid, Mic, Music, Palette, Pause, Pencil, Play, Send, Square, SwitchCamera, Video, WandSparkles, X, Zap, ZapOff } from 'lucide-react';
import { useAuth, useUI } from '../store';
import { errMsg } from '../services/api';
import { drawTall } from '../media/camera';
import { TRACKS, renderTrack, startRecording } from './audio';
import { FILTERS, filterCss } from './StoryMedia';
import { recents } from './recents';
import { STATUS_FONTS, makeLayout, makeTextStatus, makeVoiceCard } from './collage';
import './status.css';

// "Add story": the sheet with Text / Music / Layout / Voice and Recents, plus the full-screen camera, text and voice pages.
// Whatever is made here goes to onMedia(file, extras), which opens the story editor (caption, audience, send).

const BACKGROUNDS = ['#c79e22', '#00ccff', '#7a5af0', '#ff3b5c', '#16a085', '#e8710a', '#2f6bff', '#d63384', '#3c4a3e', '#111827'];
const TABS = [['video', 'Video'], ['photo', 'Photo'], ['text', 'Text'], ['voice', 'Voice']];
const MAX_SEC = 60; const MAX_LAYOUT = 6;
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const isMedia = (f) => /^(image|video)\//.test(f.type);

function ModeTabs({ mode, onMode, children }) {
  return (
    <nav className="sx-tabs" aria-label="Story type">
      <div role="tablist">{TABS.filter(([id]) => !(mode === 'voice' && id === 'video')).map(([id, label]) => <button key={id} role="tab" aria-selected={mode === id} className={mode === id ? 'on' : ''} onClick={() => onMode(id)}>{label}</button>)}</div>
      {children}
    </nav>
  );
}

// object URLs for a list of files, released when the list changes
function useUrls(items) {
  const urls = useMemo(() => new Map(items.map((x) => [x.id, URL.createObjectURL(x.file)])), [items]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  return urls;
}

function Tile({ item, url, onClick, mark }) {
  const [secs, setSecs] = useState(0);
  const video = item.file.type.startsWith('video');
  return (
    <button type="button" className={`sx-tile ${mark ? 'on' : ''}`} onClick={onClick} aria-pressed={mark === undefined ? undefined : !!mark} aria-label={video ? 'Video' : 'Photo'}>
      {video
        ? <video src={`${url}#t=0.1`} muted playsInline preload="metadata" onLoadedMetadata={(e) => setSecs(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)} />
        : <img src={url} alt="" />}
      {video && <span className="sx-dur"><Video size={15} fill="currentColor" /> {secs ? fmt(secs) : ''}</span>}
      {mark !== undefined && <span className="sx-mark">{mark || ''}</span>}
    </button>
  );
}

// ───────────────────────────── camera ─────────────────────────────
function CameraPage({ mode, onMode, onShot, onClose, onSheet, onPick }) {
  const notify = useUI((s) => s.notify);
  const video = useRef(null); const stream = useRef(null); const recorder = useRef(null); const fallback = useRef(null);
  const [facing, setFacing] = useState('environment');
  const [ready, setReady] = useState(false); const [failed, setFailed] = useState(false);
  const [torch, setTorch] = useState(false); const [canTorch, setCanTorch] = useState(false);
  const [filter, setFilter] = useState('none'); const [recording, setRecording] = useState(false); const [secs, setSecs] = useState(0);

  useEffect(() => {
    let dead = false;
    setReady(false); setFailed(false); setTorch(false); setCanTorch(false);
    (async () => {
      try {
        const size = { width: { ideal: 1920 }, height: { ideal: 1080 } };
        let st;
        try { st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, ...size }, audio: mode === 'video' }); }
        catch (e) { if (mode !== 'video') throw e; st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, ...size } }); notify('Microphone is off, so the video will have no sound'); }
        if (dead) { st.getTracks().forEach((t) => t.stop()); return; }
        stream.current = st;
        video.current.srcObject = st; video.current.play?.().catch(() => {});
        setCanTorch(!!st.getVideoTracks()[0]?.getCapabilities?.().torch);
        setReady(true);
      } catch { if (!dead) setFailed(true); }
    })();
    return () => {
      dead = true;
      const r = recorder.current; if (r && r.state !== 'inactive') { r.onstop = null; r.stop(); }
      recorder.current = null; setRecording(false);
      stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null;
    };
  }, [facing, mode, notify]);

  useEffect(() => {
    if (!recording) return undefined;
    const t0 = Date.now();
    const id = setInterval(() => { const s = (Date.now() - t0) / 1000; setSecs(Math.min(MAX_SEC, s)); if (s >= MAX_SEC) recorder.current?.state === 'recording' && recorder.current.stop(); }, 200);
    return () => clearInterval(id);
  }, [recording]);

  const flash = async () => {
    try { await stream.current.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: !torch }] }); setTorch(!torch); }
    catch { notify('The flash is not available on this camera'); }
  };
  const mirrored = facing === 'user';
  const photo = () => {
    const v = video.current; if (!v?.videoWidth) return;
    let canvas = drawTall(v);
    if (mirrored) { const m = document.createElement('canvas'); m.width = canvas.width; m.height = canvas.height; const g = m.getContext('2d'); g.translate(m.width, 0); g.scale(-1, 1); g.drawImage(canvas, 0, 0); canvas = m; }
    canvas.toBlob((b) => b && onShot(new File([b], `story-${Date.now()}.jpg`, { type: 'image/jpeg' }), { filter }), 'image/jpeg', 0.92);
  };
  const film = () => {
    if (recording) { recorder.current?.stop(); return; }
    if (!stream.current || typeof MediaRecorder === 'undefined') return notify('Video recording is not supported on this device');
    try {
      const mimeType = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((t) => MediaRecorder.isTypeSupported(t));
      const r = new MediaRecorder(stream.current, mimeType ? { mimeType, videoBitsPerSecond: 2_500_000 } : undefined);
      const chunks = [];
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      r.onstop = () => {
        setRecording(false);
        const type = (r.mimeType || 'video/webm').split(';')[0]; const blob = new Blob(chunks, { type });
        if (blob.size) onShot(new File([blob], `story-${Date.now()}.${type.includes('mp4') ? 'mp4' : 'webm'}`, { type }), { filter, flip: mirrored });
      };
      recorder.current = r; setSecs(0); r.start(250); setRecording(true);
    } catch { notify('Could not start recording'); }
  };
  const wand = () => { const i = FILTERS.findIndex((f) => f.id === filter); const next = FILTERS[(i + 1) % FILTERS.length]; setFilter(next.id); notify(next.name); };

  return (
    <div className="sx sx-cam">
      <input ref={fallback} type="file" hidden accept={mode === 'video' ? 'video/*' : 'image/*'} capture="environment" onChange={onPick} />
      <div className="sx-view-box">
        <div className="sx-view">
          {failed
            ? <div className="sx-nocam"><p>The camera could not start. Allow camera access, or use the phone’s camera.</p><button onClick={() => fallback.current.click()}>Open phone camera</button></div>
            : <video ref={video} playsInline muted autoPlay style={{ filter: filterCss(filter), transform: mirrored ? 'scaleX(-1)' : undefined }} />}
          <button className="sx-round sx-tl" aria-label="Close camera" onClick={onClose}><X size={24} /></button>
          <button className="sx-round sx-tr" aria-label={torch ? 'Turn flash off' : 'Turn flash on'} onClick={flash} disabled={!canTorch}>{torch ? <Zap size={22} /> : <ZapOff size={22} />}</button>
          <div className="sx-shoot">
            {recording ? <span className="sx-timer">● {fmt(secs)}</span> : <button className="sx-up" aria-label="Show recents" onClick={onSheet}><ChevronUp size={24} /></button>}
            <div className="sx-row">
              <button className="sx-round big" aria-label="Choose from gallery" onClick={onSheet} disabled={recording}><ImageIcon size={24} /></button>
              <button className="sx-round" aria-label="Filters" onClick={wand}><WandSparkles size={21} /></button>
              <button className={`sx-shutter ${mode === 'video' ? 'video' : ''} ${recording ? 'rec' : ''}`} disabled={!ready} onClick={mode === 'video' ? film : photo}
                aria-label={mode === 'photo' ? 'Take photo' : recording ? 'Stop recording' : 'Record video'}><i /></button>
              <span className="sx-gap" />
              <button className="sx-round big" aria-label="Flip camera" onClick={() => setFacing(mirrored ? 'environment' : 'user')} disabled={recording}><SwitchCamera size={24} /></button>
            </div>
          </div>
        </div>
      </div>
      <ModeTabs mode={mode} onMode={(m) => !recording && onMode(m)} />
    </div>
  );
}

// ───────────────────────────── text ─────────────────────────────
function TextPage({ onMode, onDone, onClose }) {
  const notify = useUI((s) => s.notify);
  const [text, setText] = useState(''); const [color, setColor] = useState(0); const [font, setFont] = useState(0); const [busy, setBusy] = useState(false);
  const size = text.length > 200 ? 20 : text.length > 80 ? 26 : 34;
  const next = async () => {
    if (!text.trim() || busy) return; setBusy(true);
    try { onDone(await makeTextStatus(text, BACKGROUNDS[color], STATUS_FONTS[font].css)); }
    catch (e) { notify(errMsg(e)); setBusy(false); }
  };
  return (
    <div className="sx sx-color" style={{ background: BACKGROUNDS[color] }}>
      <header>
        <button className="sx-round" aria-label="Close" onClick={onClose}><X size={24} /></button>
        <span className="grow" />
        <button className="sx-round" aria-label="Change font" onClick={() => setFont((font + 1) % STATUS_FONTS.length)} style={{ fontFamily: STATUS_FONTS[font].css }}>Aa</button>
        <button className="sx-round" aria-label="Change colour" onClick={() => setColor((color + 1) % BACKGROUNDS.length)}><Palette size={23} /></button>
      </header>
      <div className="sx-type">
        <textarea autoFocus value={text} maxLength={700} placeholder="Type a status" aria-label="Status text" rows={Math.min(8, Math.max(1, text.split('\n').length, Math.ceil(text.length / (size > 30 ? 18 : 26))))}
          style={{ fontFamily: STATUS_FONTS[font].css, fontSize: size }} onChange={(e) => setText(e.target.value)} />
      </div>
      <ModeTabs mode="text" onMode={onMode}>
        {text.trim() && <button className="sx-fab" aria-label="Next" onClick={next} disabled={busy}><Send size={24} /></button>}
      </ModeTabs>
    </div>
  );
}

// ───────────────────────────── voice ─────────────────────────────
function VoicePage({ onMode, onDone, onClose }) {
  const notify = useUI((s) => s.notify);
  const avatar = useAuth((s) => s.user?.avatar);
  const [color, setColor] = useState(1); const [rec, setRec] = useState(null); const [secs, setSecs] = useState(0);
  const [take, setTake] = useState(null); const [playing, setPlaying] = useState(false); const [busy, setBusy] = useState(false);
  const recRef = useRef(null); const player = useRef(null); const starting = useRef(false); const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; recRef.current?.stop().catch(() => {}); player.current?.pause(); }; }, []);

  const stop = async () => {
    const r = recRef.current; if (!r) return; recRef.current = null;
    const length = Math.max(1, Math.round((Date.now() - r.t0) / 1000));
    const blob = await r.stop(); setRec(null);
    setTake({ blob, src: URL.createObjectURL(blob), secs: Math.min(MAX_SEC, length) });
  };
  useEffect(() => {
    if (!rec) return undefined;
    const id = setInterval(() => { const s = (Date.now() - rec.t0) / 1000; setSecs(s); if (s >= MAX_SEC) stop(); }, 200);
    return () => clearInterval(id);
  }, [rec]); // eslint-disable-line react-hooks/exhaustive-deps
  const mic = async () => {
    if (recRef.current) return stop();
    if (starting.current) return undefined;
    starting.current = true; player.current?.pause(); setPlaying(false);
    try {
      const r = await startRecording(); r.t0 = Date.now();
      if (!alive.current) { r.stop().catch(() => {}); return undefined; }
      recRef.current = r; setTake(null); setSecs(0); setRec(r);
    } catch { notify('Microphone permission is needed to record'); }
    finally { starting.current = false; }
    return undefined;
  };
  const play = () => {
    if (!take) return;
    if (playing) { player.current?.pause(); setPlaying(false); return; }
    const a = new Audio(take.src); a.onended = () => setPlaying(false); a.play().catch(() => setPlaying(false)); player.current = a; setPlaying(true);
  };
  const next = async () => {
    if (!take || busy) return; setBusy(true); player.current?.pause();
    try { onDone(await makeVoiceCard(BACKGROUNDS[color]), { audio: { src: take.src, name: 'Voice note', artist: 'Voice note', start: 0, blob: take.blob, kind: 'voice', duration: take.secs } }); }
    catch (e) { notify(errMsg(e)); setBusy(false); }
  };
  return (
    <div className="sx sx-color" style={{ background: BACKGROUNDS[color] }}>
      <header>
        <button className="sx-round" aria-label="Close" onClick={onClose}><X size={24} /></button>
        <span className="grow" />
        <button className="sx-round" aria-label="Change colour" onClick={() => setColor((color + 1) % BACKGROUNDS.length)}><Palette size={23} /></button>
      </header>
      <div className="sx-voice">
        <div className="sx-bubble">
          <span className="sx-ava">{avatar && <img src={avatar} alt="" />}<Mic size={22} /></span>
          {take && <button className="sx-play" aria-label={playing ? 'Pause' : 'Play recording'} onClick={play}>{playing ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />}</button>}
          <span className={`sx-wave ${rec || playing ? 'live' : ''}`} aria-hidden>{Array.from({ length: 28 }, (_, i) => <i key={i} style={{ animationDelay: `${(i % 7) * 0.09}s` }} />)}</span>
          {(rec || take) && <small>{fmt(rec ? secs : take.secs)}</small>}
        </div>
      </div>
      <ModeTabs mode="voice" onMode={onMode}>
        <button className={`sx-mic ${rec ? 'on' : ''}`} aria-label={rec ? 'Stop recording' : 'Start recording'} onClick={mic}>{rec ? <Square size={22} fill="currentColor" /> : <Mic size={26} />}</button>
        {take && !rec && <button className="sx-fab" aria-label="Next" onClick={next} disabled={busy}><Send size={24} /></button>}
      </ModeTabs>
    </div>
  );
}

// ───────────────────────────── music ─────────────────────────────
function MusicList({ onPick, onClose }) {
  const notify = useUI((s) => s.notify);
  const [playing, setPlaying] = useState(null); const [busy, setBusy] = useState(null);
  const player = useRef(null); const file = useRef(null); const alive = useRef(true);
  const stop = () => { player.current?.pause(); player.current = null; setPlaying(null); };
  useEffect(() => { alive.current = true; return () => { alive.current = false; player.current?.pause(); }; }, []);
  const preview = async (t) => {
    if (playing === t.id) return stop();
    stop(); setBusy(t.id);
    try { const src = await renderTrack(t.id); if (!alive.current) return undefined; const a = new Audio(src); a.onended = () => setPlaying(null); await a.play(); player.current = a; setPlaying(t.id); }
    catch (e) { notify(errMsg(e)); } finally { setBusy(null); }
    return undefined;
  };
  const use = async (t) => {
    stop(); setBusy(t.id);
    try { const src = await renderTrack(t.id); onPick({ src, name: t.name, artist: 'Send ME/U Originals', start: 0, blob: await fetch(src).then((r) => r.blob()) }); }
    catch (e) { notify(errMsg(e)); } finally { setBusy(null); }
  };
  const own = (e) => {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    const src = URL.createObjectURL(f); const a = new Audio(src);
    a.onloadedmetadata = () => onPick({ src, name: f.name.replace(/\.[^.]+$/, ''), artist: 'From your device', start: 0, duration: a.duration, blob: f });
    a.onerror = () => notify('That audio file could not be played');
  };
  return (
    <div className="sx-scrim" onClick={onClose}>
      <div className="sx-music" role="dialog" aria-label="Choose music" onClick={(e) => e.stopPropagation()}>
        <div className="sx-head"><b>Music</b><button aria-label="Close" onClick={onClose}><X size={22} /></button></div>
        {TRACKS.map((t) => (
          <div key={t.id} className="sx-track">
            <button aria-label={`Preview ${t.name}`} onClick={() => preview(t)}>{playing === t.id ? <Pause size={18} /> : <Play size={18} />}</button>
            <span><b>{t.name}</b><small>{busy === t.id ? 'Preparing…' : `${t.mood} · 15s`}</small></span>
            <button className="use" onClick={() => use(t)} disabled={!!busy}>Use</button>
          </div>
        ))}
        <input ref={file} type="file" accept="audio/*" hidden onChange={own} />
        <button className="sx-own" onClick={() => file.current.click()}>Choose audio from phone</button>
      </div>
    </div>
  );
}

// ───────────────────────────── the sheet ─────────────────────────────
export default function StatusCreate({ start = 'sheet', audio, onAudio, onMedia, onClose }) {
  const notify = useUI((s) => s.notify);
  const owner = useAuth((s) => String(s.user?.id ?? 'me'));
  const [page, setPage] = useState(start); // sheet | layout | video | photo | text | voice
  const [items, setItems] = useState([]); const [show, setShow] = useState('all'); const [menu, setMenu] = useState(false);
  const [music, setMusic] = useState(false); const [chosen, setChosen] = useState([]); const [busy, setBusy] = useState(false);
  const picker = useRef(null);
  const urls = useUrls(items);
  const refresh = () => recents.list(owner).then(setItems).catch(() => {});
  useEffect(() => { refresh(); }, [owner]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = (file, extra) => { recents.add(owner, extra?.audio || file.name.startsWith('text-story') ? [] : [file]).catch(() => {}); onMedia(file, extra); };
  const picked = async (e) => {
    const files = [...(e.target.files || [])].filter(isMedia); e.target.value = '';
    if (!files.length) return notify('Please choose a photo or video');
    if (page === 'layout') {
      const added = await recents.add(owner, files.filter((f) => f.type.startsWith('image')));
      await refresh(); setChosen((c) => [...new Set([...c, ...added.map((x) => x.id)])].slice(0, MAX_LAYOUT));
    } else if (files.length === 1) send(files[0]);
    else { await recents.add(owner, files); await refresh(); if (page !== 'sheet') setPage('sheet'); }
    return undefined;
  };
  const browse = () => picker.current?.click();
  const toggle = (id) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= MAX_LAYOUT ? (notify(`Choose up to ${MAX_LAYOUT} photos`), c) : [...c, id]));
  const build = async () => {
    const files = chosen.map((id) => items.find((x) => x.id === id)?.file).filter(Boolean);
    if (files.length < 2 || busy) return; setBusy(true);
    try { send(await makeLayout(files)); } catch (e) { notify(errMsg(e)); setBusy(false); }
  };

  const input = <input ref={picker} type="file" hidden multiple accept={page === 'layout' ? 'image/*' : 'image/*,video/*'} onChange={picked} />;
  if (page === 'photo' || page === 'video') return <>{input}<CameraPage mode={page} onMode={setPage} onShot={send} onPick={picked} onClose={() => setPage('sheet')} onSheet={() => setPage('sheet')} /></>;
  if (page === 'text') return <TextPage onMode={setPage} onDone={send} onClose={() => setPage('sheet')} />;
  if (page === 'voice') return <VoicePage onMode={setPage} onDone={send} onClose={() => setPage('sheet')} />;

  const layout = page === 'layout';
  const list = items.filter((x) => (layout ? x.file.type.startsWith('image') : show === 'all' || x.file.type.startsWith(show)));
  const label = { all: 'Recents', image: 'Photos', video: 'Videos' };
  return (
    <div className="sx sx-sheet">
      {input}
      <div className="sx-panel">
        <i className="sx-grab" />
        <div className="sx-head">
          <button aria-label="Close" onClick={() => (layout ? (setPage('sheet'), setChosen([])) : onClose())}><X size={26} /></button>
          <b>{layout ? 'Start layout' : 'Add story'}</b><span />
        </div>
        {layout ? <p className="sx-sub">Choose up to {MAX_LAYOUT} photos for your layout.</p> : (
          <div className="sx-tools">
            {[['text', 'Text', Pencil], ['music', 'Music', Music], ['layout', 'Layout', LayoutGrid], ['voice', 'Voice', AudioLines]].map(([id, name, Icon]) => (
              <button key={id} onClick={() => (id === 'music' ? setMusic(true) : setPage(id))}><span><Icon size={26} /></span>{name}</button>
            ))}
          </div>
        )}
        {!layout && audio && <div className="sx-chip"><Music size={15} /><span>{audio.name} added. Now choose a photo or video.</span><button aria-label="Remove music" onClick={() => onAudio(null)}><X size={15} /></button></div>}
        <div className="sx-filter">
          <button onClick={() => !layout && setMenu((m) => !m)} aria-expanded={menu}>{layout ? 'Recents' : label[show]} <ChevronDown size={18} /></button>
          {menu && !layout && <div className="sx-menu">{Object.entries(label).map(([k, l]) => <button key={k} onClick={() => { setShow(k); setMenu(false); }}>{l}{show === k && <Check size={16} />}</button>)}</div>}
        </div>
        <div className="sx-scroll">
          <div className="sx-grid">
            {!layout && <button className="sx-tile sx-camtile" onClick={() => setPage('photo')}><Camera size={32} />Camera</button>}
            {list.map((x) => <Tile key={x.id} item={x} url={urls.get(x.id)} mark={layout ? (chosen.indexOf(x.id) + 1 || 0) : undefined} onClick={() => (layout ? toggle(x.id) : send(x.file))} />)}
          </div>
          {!list.length && <p className="sx-empty">Photos you choose or take appear here. Tap the folder button to open your gallery.</p>}
        </div>
        <button className="sx-folder" aria-label="Open phone gallery" onClick={browse}><Folder size={26} /></button>
        {layout && chosen.length > 0 && <button className="sx-next" onClick={build} disabled={chosen.length < 2 || busy}>{chosen.length < 2 ? 'Choose one more' : busy ? 'Creating…' : `Next (${chosen.length})`}</button>}
      </div>
      {music && <MusicList onClose={() => setMusic(false)} onPick={(a) => { onAudio(a); setMusic(false); }} />}
    </div>
  );
}
