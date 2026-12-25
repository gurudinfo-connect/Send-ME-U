// Pictures made on the phone for the Add story screen: photo layouts, text stories and the voice-story background.
import { coverCrop } from '../streaks/filters';

const W = 1080;
// same shape as this screen, so the picture fills it without black bars
const height = () => Math.round(W * Math.min(2.3, Math.max(16 / 9, (window.innerHeight || 16) / (window.innerWidth || 9))));
const blank = (color, h) => {
  const c = document.createElement('canvas'); c.width = W; c.height = h;
  const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, W, h);
  return [c, g];
};
const toFile = (canvas, name) => new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(new File([b], `${name}-${Date.now()}.jpg`, { type: 'image/jpeg' })) : reject(new Error('Could not create the picture'))), 'image/jpeg', 0.92));

const load = (file) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file); const img = new Image();
  img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('One of the photos could not be opened')); };
  img.src = url;
});

// photos per row for 2..6 photos
const ROWS = { 2: [1, 1], 3: [1, 1, 1], 4: [2, 2], 5: [2, 2, 1], 6: [2, 2, 2] };
export async function makeLayout(files) {
  const rows = ROWS[files.length]; const imgs = await Promise.all(files.map(load));
  const gap = 8; const h = 1920; const [canvas, g] = blank('#000', h);
  const rh = (h - gap * (rows.length - 1)) / rows.length;
  let i = 0;
  rows.forEach((n, r) => {
    const cw = (W - gap * (n - 1)) / n;
    for (let k = 0; k < n; k += 1) {
      const img = imgs[i++]; const { sx, sy, sw, sh } = coverCrop(img.naturalWidth, img.naturalHeight, cw, rh);
      g.drawImage(img, sx, sy, sw, sh, k * (cw + gap), r * (rh + gap), cw, rh);
    }
  });
  return toFile(canvas, 'layout');
}

export const STATUS_FONTS = [
  { id: 'sans', css: "'Poppins', system-ui, sans-serif" },
  { id: 'serif', css: 'Georgia, serif' },
  { id: 'mono', css: "'Courier New', monospace" },
  { id: 'hand', css: "'Segoe Script', 'Dancing Script', cursive" },
];

function wrap(g, text, max) {
  const lines = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (g.measureText(next).width <= max) { line = next; continue; }
      if (line) lines.push(line);
      line = '';
      for (const ch of word) { // a single very long word is broken by letters
        if (g.measureText(line + ch).width > max) { lines.push(line); line = ''; }
        line += ch;
      }
    }
    lines.push(line);
  }
  return lines;
}

export async function makeTextStatus(text, color, font) {
  const h = height(); const [canvas, g] = blank(color, h);
  let size = 92; let lines = [];
  for (; size >= 26; size -= 4) {
    g.font = `${size}px ${font}`; lines = wrap(g, text.trim(), W * 0.82);
    if (lines.length * size * 1.35 <= h * 0.7) break;
  }
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l, W / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.35));
  return toFile(canvas, 'text-story');
}

export const makeVoiceCard = (color) => toFile(blank(color, height())[0], 'voice-story');
