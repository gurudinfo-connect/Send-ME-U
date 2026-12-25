import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import jsQR from 'jsqr';
import { X } from 'lucide-react';
import { api, errMsg } from '../services/api';
import { useAuth, useUI } from '../store';
import { clearAsyncCache } from '../components/ui';
import { parseProfileCode } from '../profileCode';

const IDLE_HINT = 'Point the camera at a Send ME/U profile QR code';

// Scans a profile QR code and starts following that person (a private profile gets a follow request, as usual)
export default function QrScan() {
  const nav = useNavigate();
  const me = useAuth((s) => s.user);
  const notify = useUI((s) => s.notify);
  const video = useRef(null);
  const canvas = useRef(null);
  const busy = useRef(false);
  const [hint, setHint] = useState('Starting the camera…');
  const [failed, setFailed] = useState(false);
  const [caught, setCaught] = useState(false); // a profile code was read: the scan line stops

  useEffect(() => {
    let alive = true; let stream = null; let timer = 0; let detector = null;
    const myName = String(me?.handle || '').replace(/^@/, '').toLowerCase();

    // one profile at a time: find the person, follow them, open their profile
    const found = async (text) => {
      const username = parseProfileCode(text);
      if (!username) { setHint('That is not a Send ME/U profile code. Try another'); busy.current = false; return; }
      if (username === myName) { notify('That is your own profile'); nav('/profile', { replace: true }); return; }
      setCaught(true);
      setHint(`Found @${username}. Opening profile…`);
      try {
        const rows = await api.people({ q: username, limit: 30 });
        const p = (Array.isArray(rows) ? rows : []).find((r) => String(r.username || '').toLowerCase() === username);
        if (!p) throw new Error('That profile could not be found');
        // the profile opens even if following fails
        try {
          const out = await api.follow(p.id);
          clearAsyncCache();
          notify(out?.requested ? `Follow request sent to ${p.name}` : `Following ${p.name}`);
        } catch (e) { notify(errMsg(e)); }
        if (!alive) return;
        nav(`/people/${p.id}`, { replace: true });
      } catch (e) {
        notify(errMsg(e));
        setCaught(false);
        setHint(IDLE_HINT);
        busy.current = false;
      }
    };

    const decodeFrame = async (ctx, w, h) => {
      if (detector) {
        const codes = await detector.detect(canvas.current).catch(() => []);
        return codes[0]?.rawValue || null;
      }
      const img = ctx.getImageData(0, 0, w, h);
      return jsQR(img.data, w, h, { inversionAttempts: 'dontInvert' })?.data || null;
    };

    const loop = async () => {
      if (!alive) return;
      const v = video.current; const c = canvas.current;
      if (!busy.current && v && c && v.readyState >= 2 && v.videoWidth) {
        const w = Math.min(640, v.videoWidth); const h = Math.round(v.videoHeight * w / v.videoWidth);
        c.width = w; c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(v, 0, 0, w, h);
        const text = await decodeFrame(ctx, w, h);
        if (text && alive && !busy.current) { busy.current = true; setHint('Code found'); found(text); }
      }
      if (alive) timer = window.setTimeout(loop, 120);
    };

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setFailed(true); setHint('This device has no camera access for scanning'); return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        if (!alive) { stream.getTracks().forEach((t) => t.stop()); return; }
        video.current.srcObject = stream;
        await video.current.play().catch(() => {});
        if ('BarcodeDetector' in window) { try { detector = new window.BarcodeDetector({ formats: ['qr_code'] }); } catch { detector = null; } }
        setHint(IDLE_HINT);
        loop();
      } catch {
        setFailed(true);
        setHint('Allow camera access to scan profile codes');
      }
    })();

    return () => { alive = false; window.clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="qrs" role="dialog" aria-modal="true" aria-label="Scan a profile QR code">
      <header className="qrs-top">
        <button type="button" aria-label="Close" onClick={() => nav(-1)}><X size={22} /></button>
        <b>Scan profile code</b>
        <span style={{ width: 42 }} />
      </header>
      <div className="qrs-view">
        <video ref={video} playsInline muted />
        {!failed && (
          <div className={'qrs-frame' + (caught ? ' caught' : '')} aria-hidden="true">
            <i className="qrs-line" />
          </div>
        )}
      </div>
      <canvas ref={canvas} style={{ display: 'none' }} />
      <p className="qrs-hint" role="status">{hint}</p>
      {failed && <button type="button" className="qrs-retry" onClick={() => nav(-1)}>Go back</button>}
    </div>
  );
}
