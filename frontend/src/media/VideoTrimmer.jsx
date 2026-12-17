import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import './media.css';

const FRAMES = 8;
const MIN_SEC = 1;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Small still pictures along the video for the strip.
function useFrames(src) {
  const [frames, setFrames] = useState([]);
  useEffect(() => {
    let off = false; setFrames([]);
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = src;
    const wait = (event) => new Promise((ok) => {
      const fin = () => { clearTimeout(t); v.removeEventListener(event, fin); ok(); };
      const t = setTimeout(fin, 3000); v.addEventListener(event, fin);
    });
    (async () => {
      await wait('loadeddata');
      if (v.duration === Infinity) { v.currentTime = 1e101; await wait('durationchange'); }
      const d = v.duration; if (!Number.isFinite(d) || !v.videoWidth) return;
      const c = document.createElement('canvas'); c.height = 96; c.width = Math.max(1, Math.round((96 * v.videoWidth) / v.videoHeight));
      const out = [];
      for (let i = 0; i < FRAMES && !off; i++) {
        const seeked = wait('seeked'); v.currentTime = (d * (i + 0.5)) / FRAMES; await seeked;
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        out.push(c.toDataURL('image/jpeg', 0.6));
        if (!off) setFrames([...out]);
      }
    })().catch(() => {});
    return () => { off = true; v.removeAttribute('src'); v.load(); };
  }, [src]);
  return frames;
}

/**
 * Trim strip with two round handles, sound on/off and "length • size".
 * value = { start, end } in seconds. The preview video loops inside the selection.
 */
export default function VideoTrimmer({ src, duration, size, maxSec, value, onChange, muted, onMute, videoRef }) {
  const frames = useFrames(src);
  const strip = useRef(null), drag = useRef(null), head = useRef(null);
  const { start, end } = value;

  // keep the preview playing only the chosen part
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const v = videoRef.current;
      if (v && v.readyState >= 1) {
        if (!v.seeking && (v.currentTime >= end || v.currentTime < start - 0.25)) { v.currentTime = start; v.play().catch(() => {}); }
        if (head.current) head.current.style.left = `${clamp(v.currentTime / duration, 0, 1) * 100}%`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [videoRef, start, end, duration]);

  // moving one handle past the length limit pulls the other one along
  const setStart = (s) => { const a = clamp(s, 0, end - MIN_SEC); onChange({ start: a, end: Math.min(end, a + maxSec) }); return a; };
  const setEnd = (s) => { const b = clamp(s, start + MIN_SEC, duration); onChange({ start: Math.max(start, b - maxSec), end: b }); return b; };
  const seek = (t) => { const v = videoRef.current; if (v) v.currentTime = t; };

  const down = (mode) => (e) => {
    e.preventDefault(); e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { mode, id: e.pointerId, px: e.clientX, start, end };
  };
  const move = (e) => {
    const d = drag.current; if (!d || d.id !== e.pointerId) return;
    const dt = ((e.clientX - d.px) / strip.current.clientWidth) * duration;
    if (d.mode === 'start') seek(setStart(d.start + dt));
    else if (d.mode === 'end') seek(Math.max(start, setEnd(d.end + dt) - 0.1));
    else { const len = d.end - d.start, a = clamp(d.start + dt, 0, duration - len); onChange({ start: a, end: a + len }); seek(a); }
  };
  const up = () => { drag.current = null; };
  const keys = (set, at) => (e) => {
    const step = e.key === 'ArrowLeft' ? -0.5 : e.key === 'ArrowRight' ? 0.5 : 0;
    if (step) { e.preventDefault(); seek(set(at + step)); }
  };
  const events = (mode) => ({ onPointerDown: down(mode), onPointerMove: move, onPointerUp: up, onPointerCancel: up });
  const left = (start / duration) * 100, width = ((end - start) / duration) * 100;
  const mb = (size * ((end - start) / duration)) / (1024 * 1024);

  return (
    <div className="trim">
      <div className="trim-strip" ref={strip}>
        <div className="trim-frames">{frames.map((f, i) => <img key={i} src={f} alt="" draggable={false} />)}</div>
        <div className="trim-dim" style={{ left: 0, width: `${left}%` }} />
        <div className="trim-dim" style={{ left: `${left + width}%`, right: 0 }} />
        <b className="trim-head" ref={head} />
        <div className="trim-win" style={{ left: `${left}%`, width: `${width}%` }} {...events('window')}>
          <span className="trim-h l" role="slider" tabIndex={0} aria-label="Trim start" aria-valuemin={0} aria-valuemax={Math.round(duration)} aria-valuenow={Math.round(start)} aria-valuetext={fmt(start)} onKeyDown={keys(setStart, start)} {...events('start')} />
          <span className="trim-h r" role="slider" tabIndex={0} aria-label="Trim end" aria-valuemin={0} aria-valuemax={Math.round(duration)} aria-valuenow={Math.round(end)} aria-valuetext={fmt(end)} onKeyDown={keys(setEnd, end)} {...events('end')} />
        </div>
      </div>
      <div className="trim-info">
        <button type="button" aria-label={muted ? 'Turn sound on' : 'Turn sound off'} aria-pressed={muted} onClick={onMute}>{muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>
        <span>{fmt(Math.round(end - start))} • {mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(mb * 1024))} KB`}</span>
      </div>
    </div>
  );
}
