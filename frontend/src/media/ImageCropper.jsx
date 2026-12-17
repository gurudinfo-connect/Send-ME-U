import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FlipHorizontal, RotateCcwSquare } from 'lucide-react';
import './media.css';

const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const MIN = 56; // smallest crop box, in screen pixels
const MAX_SIDE = 2048; // longest side of the exported picture
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Largest centred box of the wanted shape (no aspect = the whole picture).
const startBox = (W, H, aspect) => {
  if (!aspect) return { x: 0, y: 0, w: W, h: H };
  const w = Math.min(W, H * aspect), h = w / aspect;
  return { x: (W - w) / 2, y: (H - h) / 2, w, h };
};

// New box after dragging `handle` by (dx, dy) inside a W x H picture.
export function dragBox(b, handle, dx, dy, W, H, aspect) {
  if (handle === 'move') return { ...b, x: clamp(b.x + dx, 0, W - b.w), y: clamp(b.y + dy, 0, H - b.h) };
  const west = handle.includes('w'), east = handle.includes('e'), north = handle.includes('n'), south = handle.includes('s');
  const right = b.x + b.w, bottom = b.y + b.h, minW = Math.min(MIN, W), minH = Math.min(MIN, H);
  if (!aspect) {
    const l = west ? clamp(b.x + dx, 0, right - minW) : b.x;
    const r = east ? clamp(right + dx, b.x + minW, W) : right;
    const t = north ? clamp(b.y + dy, 0, bottom - minH) : b.y;
    const btm = south ? clamp(bottom + dy, b.y + minH, H) : bottom;
    return { x: l, y: t, w: r - l, h: btm - t };
  }
  // locked shape: the opposite side (or the centre, for an edge handle) stays where it is
  const byX = east ? dx : west ? -dx : null;
  const byY = south ? dy * aspect : north ? -dy * aspect : null;
  const grow = byX === null ? byY : byY === null ? byX : Math.abs(byX) > Math.abs(byY) ? byX : byY;
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  const maxW = west ? right : east ? W - b.x : 2 * Math.min(cx, W - cx);
  const maxH = north ? bottom : south ? H - b.y : 2 * Math.min(cy, H - cy);
  const max = Math.min(maxW, maxH * aspect);
  const w = clamp(b.w + grow, Math.min(MIN, max), max), h = w / aspect;
  return { x: west ? right - w : east ? b.x : cx - w / 2, y: north ? bottom - h : south ? b.y : cy - h / 2, w, h };
}

/**
 * Full-screen manual crop (drag the corners, edges or the box itself) with rotate and flip.
 * `aspect` = width / height to lock the shape (1 for profile photos), leave empty for free crop.
 * onDone(newFile) returns a JPEG of the selected part.
 */
export default function ImageCropper({ file, aspect, onCancel, onDone }) {
  const [img, setImg] = useState(null);
  const [failed, setFailed] = useState(false);
  const [rot, setRot] = useState(0);
  const [flip, setFlip] = useState(false);
  const [size, setSize] = useState(null); // on-screen size of the picture
  const [box, setBox] = useState(null);
  const [busy, setBusy] = useState(false);
  const area = useRef(null), canvas = useRef(null), drag = useRef(null);

  useEffect(() => {
    const url = URL.createObjectURL(file); const i = new Image();
    i.onload = () => setImg(i); i.onerror = () => setFailed(true); i.src = url;
    return () => { i.onload = null; i.onerror = null; URL.revokeObjectURL(url); };
  }, [file]);

  // Paint the rotated / flipped picture, fitted into the free area.
  useEffect(() => {
    if (!img) return undefined;
    const paint = () => {
      const c = canvas.current, a = area.current; if (!c || !a) return;
      const odd = rot % 180 !== 0;
      const nw = odd ? img.naturalHeight : img.naturalWidth, nh = odd ? img.naturalWidth : img.naturalHeight;
      const k = Math.min(a.clientWidth / nw, a.clientHeight / nh);
      const W = nw * k, H = nh * k; if (!(W > 0 && H > 0)) return;
      const src = Math.min(1, MAX_SIDE / Math.max(nw, nh));
      c.width = Math.round(nw * src); c.height = Math.round(nh * src);
      c.style.width = `${W}px`; c.style.height = `${H}px`;
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.translate(c.width / 2, c.height / 2);
      if (flip) g.scale(-1, 1);
      g.rotate((rot * Math.PI) / 180);
      const dw = img.naturalWidth * src, dh = img.naturalHeight * src;
      g.drawImage(img, -dw / 2, -dh / 2, dw, dh);
      setSize({ w: W, h: H }); setBox(startBox(W, H, aspect));
    };
    paint();
    window.addEventListener('resize', paint);
    return () => window.removeEventListener('resize', paint);
  }, [img, rot, flip, aspect]);

  const down = (handle) => (e) => {
    e.preventDefault(); e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { handle, id: e.pointerId, px: e.clientX, py: e.clientY, box };
  };
  const move = (e) => {
    const d = drag.current; if (!d || d.id !== e.pointerId) return;
    setBox(dragBox(d.box, d.handle, e.clientX - d.px, e.clientY - d.py, size.w, size.h, aspect));
  };
  const up = () => { drag.current = null; };

  const done = () => {
    if (!box || busy) return; setBusy(true);
    const c = canvas.current, k = c.width / size.w;
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(box.w * k)); out.height = Math.max(1, Math.round(box.h * k));
    out.getContext('2d').drawImage(c, box.x * k, box.y * k, box.w * k, box.h * k, 0, 0, out.width, out.height);
    out.toBlob((blob) => {
      if (!blob) { setBusy(false); setFailed(true); return; }
      onDone(new File([blob], `${(file.name || 'photo').replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' }));
    }, 'image/jpeg', 0.92);
  };

  return createPortal(
    <div className="crop" role="dialog" aria-modal="true" aria-label="Crop photo">
      <div className="crop-area" ref={area}>
        {failed ? <p role="alert">This picture could not be opened. Choose a JPG or PNG instead.</p> : (
          <div className="crop-pic" style={size ? { width: size.w, height: size.h } : undefined}>
            <canvas ref={canvas} />
            {box && (
              <div className="crop-box" style={{ left: box.x, top: box.y, width: box.w, height: box.h }} onPointerDown={down('move')} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
                {HANDLES.map((h) => <i key={h} className={`crop-h ${h}`} onPointerDown={down(h)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />)}
              </div>
            )}
          </div>
        )}
      </div>
      <div className="crop-bar">
        <button type="button" onClick={onCancel}>Cancel</button>
        <span>
          <button type="button" aria-label="Rotate" disabled={!box} onClick={() => setRot((r) => (r + 270) % 360)}><RotateCcwSquare size={26} /></button>
          <button type="button" aria-label="Flip" disabled={!box} onClick={() => setFlip((f) => !f)}><FlipHorizontal size={24} /></button>
        </span>
        <button type="button" disabled={!box || busy || failed} onClick={done}>Done</button>
      </div>
    </div>,
    document.body,
  );
}
