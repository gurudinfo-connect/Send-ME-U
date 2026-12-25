import { useRef, useState } from 'react';
import { Check, Image as Img, Pipette, MessageSquare } from 'lucide-react';

const g = (a, b, c) => `linear-gradient(170deg, ${a}, ${b} 55%, ${c})`;
const sun = (sky, mid, land) => `radial-gradient(circle at 70% 38%, #ffd66b 0 9%, transparent 9.5%), linear-gradient(180deg, ${sky}, ${mid} 62%, ${land} 62.5%, ${land})`;
const solid = (k, l, light, dark) => ({ k, l, light, dark });
const art = (k, l, bg, bubble, live) => ({ k, l, light: bg, dark: bg, bubble, live });

export const THEME_GROUPS = [
  ['Featured', [
    art('ocean', 'Ocean blue', g('#2f6bff', '#8fc4ff', '#e4f3d0'), '#1236c9'),
    art('newyear', 'New Year 2027', 'radial-gradient(circle at 20% 20%, #fff 0 1%, transparent 1.5%) 0 0 / 70px 70px, linear-gradient(160deg, #061a55, #1236c9 60%, #22d3ee)', '#4b35a8'),
    art('candy', 'Candy', g('#c58bff', '#ffb8d9', '#e9ffd9'), '#7b2d8e'),
  ]],
  ['Nature', [
    art('dawn', 'Dawn', sun('#ff8f7a', '#ffc3a0', '#7a3b2e'), '#8d0b34'),
    art('sea', 'Sea', sun('#1565a8', '#7fd4e6', '#0b6b63'), '#0b6b63'),
    art('dusk', 'Dusk', sun('#1b2a6b', '#e98a6c', '#14101f'), '#1d4ed8'),
  ]],
  ['Live', [
    art('pearl', 'Pearl', 'linear-gradient(120deg, #ffd1e8, #c9f0ff, #e6d4ff, #d6ffe8, #ffd1e8)', '#7b2d8e', true),
    art('aurora', 'Aurora', 'linear-gradient(150deg, #03131f, #0d6b63, #07152e, #4a2475, #03131f)', '#0b6b63', true),
    art('tide', 'Tide', 'linear-gradient(160deg, #1236c9, #35b6ff, #cdeaff, #2f6bff, #1236c9)', '#0b2388', true),
  ]],
  ['Minimal', [
    { k: 'default', l: 'Default' },
    solid('sky', 'Sky', '#e8f2ff', '#08121f'), solid('blush', 'Blush', '#fdeef2', '#1d0b11'),
    solid('mint', 'Mint', '#e6f7ef', '#071a12'), solid('sand', 'Sand', '#f6efe0', '#1a1508'), solid('lilac', 'Lilac', '#f0eafd', '#120c20'),
  ]],
];
export const WALLS = THEME_GROUPS.flatMap(([, list]) => list);
export const BUBBLES = ['#1236c9', '#0b6b63', '#8d0b34', '#9a3412', '#7b2d8e', '#4b35a8', '#1f2937'];

// What the chat screen should look like for the saved preferences.
export function chatLook(pref, dark) {
  const w = WALLS.find((x) => x.k === pref.wall);
  let background;
  if (pref.wall === 'photo' && pref.wallImg) background = `url("${pref.wallImg}") center / cover`;
  else if (pref.wall === 'color') background = pref.wallColor;
  else if (w?.light) background = dark ? w.dark : w.light;
  const bubble = pref.bubble || w?.bubble;
  return {
    className: `${bubble ? 'own-bubble' : ''} ${w?.live ? 'wall-live' : ''}`,
    style: { ...(background ? { background, ...(w?.live ? { backgroundSize: '300% 300%' } : {}) } : {}), ...(bubble ? { '--bubble-out': bubble } : {}) },
    name: pref.wall === 'photo' ? 'Your photo' : pref.wall === 'color' ? 'Your colour' : w?.l || 'Default',
  };
}

// Shrinks a gallery photo so it fits in device storage.
const shrink = (file) => new Promise((done, fail) => {
  const url = URL.createObjectURL(file); const im = new window.Image();
  im.onload = () => {
    const s = Math.min(1, 1080 / Math.max(im.width, im.height)); const c = document.createElement('canvas');
    c.width = im.width * s; c.height = im.height * s; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url); done(c.toDataURL('image/jpeg', 0.7));
  };
  im.onerror = fail; im.src = url;
});

export function ThemePicker({ pref, dark, onChange, notify }) {
  const [panel, setPanel] = useState(null); // bubble | wall
  const file = useRef(null);
  const color = useRef(null);
  const pick = async (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    try { onChange({ wall: 'photo', wallImg: await shrink(f) }); notify('Wallpaper updated'); }
    catch { notify('Could not use that photo'); }
  };
  return (
    <div className="tp">
      <div className="tp-top">
        <button type="button" aria-expanded={panel === 'bubble'} onClick={() => setPanel(panel === 'bubble' ? null : 'bubble')}><i><MessageSquare size={24} /></i>Chat bubble</button>
        <button type="button" aria-expanded={panel === 'wall'} onClick={() => setPanel(panel === 'wall' ? null : 'wall')}><i><Img size={24} /></i>Wallpaper</button>
      </div>
      {panel === 'bubble' && <div className="tp-dots">{BUBBLES.map((b) => <button type="button" key={b} aria-label={`Bubble colour ${b}`} style={{ background: b }} onClick={() => onChange({ bubble: b })}>{pref.bubble === b && <Check size={16} />}</button>)}</div>}
      {panel === 'wall' && <div className="tp-top">
        <button type="button" onClick={() => file.current.click()}><i><Img size={24} /></i>Gallery</button>
        <button type="button" onClick={() => color.current.click()}><i><Pipette size={24} /></i>Colour</button>
        <input ref={file} type="file" accept="image/*" hidden onChange={pick} />
        <input ref={color} type="color" className="tp-color" value={pref.wallColor || '#1236c9'} onChange={(e) => onChange({ wall: 'color', wallColor: e.target.value })} />
      </div>}
      {THEME_GROUPS.map(([title, list]) => (
        <section key={title}>
          <h4>{title}</h4>
          <div className="tp-row">
            {list.map((w) => {
              const on = (pref.wall || 'default') === w.k;
              return (
                <button type="button" key={w.k} aria-pressed={on} aria-label={w.l} className={`${on ? 'on' : ''} ${w.live ? 'wall-live' : ''}`}
                  style={{ background: (dark ? w.dark : w.light) || 'var(--bg)', ...(w.live ? { backgroundSize: '300% 300%' } : {}) }}
                  onClick={() => { onChange({ wall: w.k, bubble: null }); notify(`${w.l} theme`); }}>
                  <i /><i style={{ background: w.bubble || '#1236c9' }} />{on && <Check size={20} />}
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
