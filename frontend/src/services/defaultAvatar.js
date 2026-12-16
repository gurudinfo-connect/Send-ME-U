// Default profile picture for people who have not uploaded one: the brand gradient with the person's registered name
// (initials) in white and the Send ME/U logo as a small badge. It is an SVG data URI, so it works in any <img src>,
// needs no network and is generated from the name, so it is always right for that person.
const cache = new Map();
const esc = (t) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const initialsOf = (name = '') => {
  const words = String(name).replace(/^@/, '').trim().split(/\s+/).filter(Boolean);
  // first letter or digit of each word (so punctuation and emoji are never used as an initial)
  const pick = (w) => (w.match(/[\p{L}\p{N}]/u) || [''])[0];
  const parts = words.map(pick).filter(Boolean);
  const s = parts.slice(0, 2).join('').toUpperCase();
  return s || '?';
};

// the logo mark (same artwork as /assets/me.svg), drawn in a 320x320 box
const LOGO = `<circle cx="160" cy="160" r="160" fill="url(#smuBg)"/><circle cx="160" cy="160" r="154" fill="none" stroke="url(#smuRim)" stroke-width="12"/>
<g transform="rotate(-6 170 160)" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round"><path d="M52 128h46M42 160h56M60 192h38" stroke-width="12"/><rect x="112" y="104" width="136" height="100" rx="16" fill="#2a1070" stroke-width="12" transform="skewX(-6)"/><path d="M128 124l52 38 52-38" stroke-width="12" transform="skewX(-6)"/></g>`;

export function defaultAvatar(name) {
  const key = String(name || '').trim();
  if (cache.has(key)) return cache.get(key);
  const ini = initialsOf(key);
  const fs = Array.from(ini).length > 1 ? 104 : 124;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320" width="320" height="320" data-smu-default="1">
<defs><linearGradient id="smuBg" x1="0" y1="0.35" x2="1" y2="0.65"><stop offset="0" stop-color="#0a78ff"/><stop offset=".38" stop-color="#2417a8"/><stop offset=".62" stop-color="#3a1478"/><stop offset=".85" stop-color="#ff4b12"/><stop offset="1" stop-color="#ff8a00"/></linearGradient>
<linearGradient id="smuRim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4de1ff"/><stop offset=".45" stop-color="#2d7bff" stop-opacity="0"/><stop offset=".7" stop-color="#ff6a00" stop-opacity="0"/><stop offset="1" stop-color="#ffd000"/></linearGradient>
<radialGradient id="smuShine" cx=".3" cy=".2" r=".6"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
<rect width="320" height="320" fill="url(#smuBg)"/><rect width="320" height="320" fill="url(#smuShine)"/>
<text x="160" y="140" text-anchor="middle" dominant-baseline="central" font-family="Poppins, 'Segoe UI', Roboto, Arial, sans-serif" font-weight="600" font-size="${fs}" fill="#fff">${esc(ini)}</text>
<circle cx="234" cy="234" r="52" fill="#fff"/><g transform="translate(186 186) scale(.3)">${LOGO}</g>
</svg>`;
  const uri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  cache.set(key, uri);
  return uri;
}

// Default picture for a group without one: the brand gradient with a people glyph
const gcache = new Map();
export function groupAvatar(name) {
  const key = String(name || '').trim(); if (gcache.has(key)) return gcache.get(key);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320" width="320" height="320" data-smu-default="1"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0a78ff"/><stop offset=".6" stop-color="#2417a8"/><stop offset="1" stop-color="#3a1478"/></linearGradient></defs><rect width="320" height="320" fill="url(#g)"/><g fill="#fff"><circle cx="160" cy="124" r="40"/><path d="M84 238c0-42 34-68 76-68s76 26 76 68z"/><circle cx="238" cy="140" r="26" opacity=".7"/><circle cx="82" cy="140" r="26" opacity=".7"/></g></svg>`;
  const uri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; gcache.set(key, uri); return uri;
}

export const isDefaultAvatar = (src) => typeof src === 'string' && src.startsWith('data:image/svg+xml') && src.includes('smu-default');

// Walks an API response and gives every person / chat that has a name but no picture the default avatar.
export function withDefaultAvatars(value, depth = 0) {
  if (!value || typeof value !== 'object' || depth > 6) return value;
  if (Array.isArray(value)) { for (const v of value) withDefaultAvatars(v, depth + 1); return value; }
  if ('avatar' in value && !value.avatar) {
    const nm = value.fullName || value.name;
    if (value.type === 'group' && typeof nm === 'string' && nm.trim()) value.avatar = groupAvatar(nm);
    else if (typeof nm === 'string' && nm.trim()) value.avatar = defaultAvatar(nm);
  }
  for (const k of Object.keys(value)) { const v = value[k]; if (v && typeof v === 'object' && k !== 'avatar') withDefaultAvatars(v, depth + 1); }
  return value;
}
