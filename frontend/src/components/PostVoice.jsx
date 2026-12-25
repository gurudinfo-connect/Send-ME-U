import { useEffect, useRef, useState } from 'react';
import { Mic, Square, Trash2, Pause, Volume2 } from 'lucide-react';
import { startRecording } from '../stories/audio';

const MAX = 60;

export function VoiceRecorder({ value, onChange, notify }) {
  const [rec, setRec] = useState(null);
  const [secs, setSecs] = useState(0);
  const [url, setUrl] = useState('');
  const live = useRef(null);
  const alive = useRef(true);
  const stop = async () => { const r = live.current; if (!r) return; live.current = null; setRec(null); const blob = await r.stop(); if (alive.current) onChange(blob); };
  const start = async () => {
    try { const r = await startRecording(); if (!alive.current) { r.stop(); return; } live.current = r; setSecs(0); setRec(r); }
    catch { notify('Allow the microphone to record your voice'); }
  };
  useEffect(() => { alive.current = true; return () => { alive.current = false; live.current?.stop(); }; }, []);
  useEffect(() => { if (!rec) return undefined; const t = setInterval(() => setSecs((s) => s + 1), 1000); return () => clearInterval(t); }, [rec]);
  useEffect(() => { if (secs >= MAX) stop(); }, [secs]); // eslint-disable-line
  useEffect(() => { if (!value) { setUrl(''); return undefined; } const u = URL.createObjectURL(value); setUrl(u); return () => URL.revokeObjectURL(u); }, [value]);
  return (
    <div className="pv-rec">
      <button type="button" className="pv-btn" onClick={rec ? stop : start}>{rec ? <><Square size={16} /> Stop ({secs}s)</> : <><Mic size={16} /> {value ? 'Record again' : 'Add your voice'}</>}</button>
      {url && !rec && <><audio src={url} controls /><button type="button" aria-label="Remove voice" onClick={() => onChange(null)}><Trash2 size={18} /></button></>}
    </div>
  );
}

// Plays a post's voice-over; videos on screen are muted meanwhile so the two sounds don't clash.
export function VoicePlay({ src }) {
  const [on, setOn] = useState(false);
  const audio = useRef(null);
  const muted = useRef([]);
  const stop = () => { audio.current?.pause(); audio.current = null; muted.current.forEach((v) => { v.muted = false; }); muted.current = []; setOn(false); };
  useEffect(() => stop, [src]); // eslint-disable-line
  const toggle = (e) => {
    e.stopPropagation();
    if (on) return stop();
    const a = new Audio(src); audio.current = a; a.onended = stop;
    muted.current = [...document.querySelectorAll('video')].filter((v) => !v.muted); muted.current.forEach((v) => { v.muted = true; });
    setOn(true); a.play().catch(stop);
  };
  return <button type="button" className="pv-btn pv-play" onPointerDown={(e) => e.stopPropagation()} onClick={toggle}>{on ? <><Pause size={16} /> Stop voice</> : <><Volume2 size={16} /> Play voice</>}</button>;
}
