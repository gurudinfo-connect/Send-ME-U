// @mention search and on-media tag labels, shared by the post/reel composer, the post viewers and the story editor.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import { api } from '../services/api';

export const userName = (p) => String(p?.username || p?.handle || p?.name || '').replace(/^@/, '').replace(/\s+/g, '').toLowerCase();

// lower = better match
const rank = (p, q) => (userName(p).startsWith(q) ? 0 : String(p.name || '').toLowerCase().split(/\s+/).some((w) => w.startsWith(q)) ? 1 : userName(p).includes(q) || String(p.name || '').toLowerCase().includes(q) ? 2 : -1);

// People matching the letters typed so far. With nothing typed: my friends / following / followers.
// With letters: everyone on the app, my own people first.
export function usePeopleSearch(term, active = true) {
  const q = String(term || '').trim().replace(/^@/, '').toLowerCase();
  const [mine, setMine] = useState([]);
  const [found, setFound] = useState({ q: '', rows: [] });
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (active) api.people({ connected: true, limit: 100 }).then((r) => setMine(Array.isArray(r) ? r : [])).catch(() => {}); }, [active]);
  useEffect(() => {
    if (!active || !q) { setBusy(false); return undefined; }
    let live = true; setBusy(true);
    const t = setTimeout(() => {
      api.people({ q, limit: 30 }).then((r) => { if (live) setFound({ q, rows: Array.isArray(r) ? r : [] }); }).catch(() => {}).finally(() => { if (live) setBusy(false); });
    }, 200);
    return () => { live = false; clearTimeout(t); };
  }, [q, active]);
  if (!q) return { people: mine.filter((p) => p.friend || p.isFollowing || p.follower), busy: false };
  const all = new Map([...mine, ...(found.q === q ? found.rows : [])].map((p) => [p.id, p]));
  const close = (p) => (p.friend ? 0 : p.isFollowing ? 1 : p.follower ? 2 : 3);
  return { people: [...all.values()].filter((p) => rank(p, q) >= 0).sort((a, b) => rank(a, q) - rank(b, q) || close(a) - close(b) || userName(a).localeCompare(userName(b))).slice(0, 30), busy };
}

// the horizontal row of round photos with usernames
export function MentionStrip({ term, selected = [], onPick }) {
  const { people, busy } = usePeopleSearch(term);
  return (
    <div className="mn-strip" role="listbox" aria-label="People suggestions">
      {people.map((p) => (
        <button type="button" role="option" aria-selected={selected.includes(p.id)} className={selected.includes(p.id) ? 'on' : ''} key={p.id}
          onPointerDown={(e) => e.preventDefault()} onClick={() => onPick(p)}>
          <img src={p.avatar} alt="" />
          <span>{userName(p)}</span>
        </button>
      ))}
      {!people.length && <p>{busy ? 'Searching…' : String(term || '').trim() ? 'No matching people' : 'Type a name to search'}</p>}
    </div>
  );
}

// search box + suggestions + the people already picked
export function MentionPicker({ chosen, onToggle, max = 10, autoFocus = false }) {
  const [term, setTerm] = useState('');
  const pick = (p) => {
    if (!chosen.some((c) => c.id === p.id) && chosen.length >= max) return;
    onToggle(p); setTerm('');
  };
  return (
    <div className="mn-picker">
      <input type="search" className="mn-input" aria-label="Search people to mention" placeholder="@ type a name" autoFocus={autoFocus} autoCapitalize="none" value={term} onChange={(e) => setTerm(e.target.value)} />
      <MentionStrip term={term} selected={chosen.map((c) => c.id)} onPick={pick} />
      {chosen.length > 0 && (
        <div className="mn-chips">
          {chosen.map((p) => <button type="button" key={p.id} onClick={() => onToggle(p)} aria-label={`Remove ${userName(p)}`}>@{userName(p)} <X size={13} /></button>)}
        </div>
      )}
    </div>
  );
}

// where the picture itself sits inside its element (object-fit: contain leaves bars, cover crops)
function mediaRect(el) {
  const w = el.clientWidth, h = el.clientHeight, nw = el.videoWidth || el.naturalWidth, nh = el.videoHeight || el.naturalHeight;
  if (!nw || !nh) return { left: el.offsetLeft, top: el.offsetTop, width: w, height: h };
  const fit = getComputedStyle(el).objectFit;
  if (fit !== 'contain') return { left: el.offsetLeft, top: el.offsetTop, width: w, height: h };
  const s = Math.min(w / nw, h / nh);
  return { left: el.offsetLeft + (w - nw * s) / 2, top: el.offsetTop + (h - nh * s) / 2, width: nw * s, height: nh * s };
}

const clamp = (n) => Math.min(0.92, Math.max(0.08, n));
export const tagSpot = (p, i) => ({ x: p.x ?? 0.5, y: p.y ?? Math.min(0.92, 0.45 + i * 0.1) });

// @username labels on top of a photo or video. Must be a sibling of the <img>/<video> inside a positioned box.
// With onMove they can be dragged (composer); without it a tap opens the profile (viewer).
export function TagLayer({ people, onMove }) {
  const nav = useNavigate();
  const ref = useRef(null);
  const drag = useRef(null);
  const [rect, setRect] = useState(null);
  const shown = (people || []).filter((p) => onMove || p.x != null);
  useLayoutEffect(() => {
    const el = ref.current?.parentElement?.querySelector(':scope > video, :scope > img:not(.wm)');
    if (!el) return undefined;
    const measure = () => { const n = mediaRect(el); setRect((o) => (o && ['left', 'top', 'width', 'height'].every((k) => o[k] === n[k]) ? o : n)); };
    measure();
    const ro = new ResizeObserver(measure); ro.observe(el);
    el.addEventListener('load', measure); el.addEventListener('loadedmetadata', measure);
    return () => { ro.disconnect(); el.removeEventListener('load', measure); el.removeEventListener('loadedmetadata', measure); };
  });
  const box = rect || { left: 0, top: 0, width: 0, height: 0 };
  const move = (e) => {
    if (!drag.current) return;
    const r = ref.current.getBoundingClientRect();
    onMove(drag.current, clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height));
  };
  return (
    <div className="tl-layer" ref={ref} style={box}>
      {shown.map((p, i) => {
        const at = tagSpot(p, i);
        return (
          <button type="button" key={p.id} className={'tl-tag' + (onMove ? ' drag' : '')} style={{ left: `${at.x * 100}%`, top: `${at.y * 100}%` }}
            onPointerDown={(e) => { e.stopPropagation(); if (onMove) { drag.current = p.id; e.currentTarget.setPointerCapture(e.pointerId); } }}
            onPointerMove={onMove ? move : undefined}
            onPointerUp={() => { drag.current = null; }}
            onPointerCancel={() => { drag.current = null; }}
            onClick={(e) => { e.stopPropagation(); if (!onMove) nav(`/people/${p.id}`); }}>
            @{userName(p)}
          </button>
        );
      })}
    </div>
  );
}
