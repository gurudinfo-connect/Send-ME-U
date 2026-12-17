import React from 'react';

// Self-contained vector 3D artwork for the Discover screen (glossy, layered, lit from the top-left).
// No image hosting, font or extra package is needed.

const TILES = {
  Travel: ['#fff0f5', '#ffc2d9', '#ff8fb8'],
  Music: ['#eaf7ff', '#a9dcff', '#5eb3ff'],
  Movies: ['#f1ebff', '#cdbcff', '#9a82ff'],
  Fitness: ['#fff0f5', '#ffc2d9', '#ff8fb8'],
  Food: ['#fff6e0', '#ffd98a', '#ffb23d'],
  Books: ['#e9f0ff', '#b9cdff', '#7b9dff'],
};

const Grads = ({ p }) => (
  <defs>
    <linearGradient id={`${p}o`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#FFE2A0" /><stop offset=".45" stopColor="#FF9A1F" /><stop offset="1" stopColor="#E4580A" /></linearGradient>
    <linearGradient id={`${p}od`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#FF9A1F" /><stop offset="1" stopColor="#C23F00" /></linearGradient>
    <linearGradient id={`${p}b`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#B8E2FF" /><stop offset=".45" stopColor="#3C8DFF" /><stop offset="1" stopColor="#1636C9" /></linearGradient>
    <linearGradient id={`${p}bd`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#3C8DFF" /><stop offset="1" stopColor="#0F1F8C" /></linearGradient>
    <linearGradient id={`${p}p`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#E3D6FF" /><stop offset=".45" stopColor="#8E63FF" /><stop offset="1" stopColor="#4420B5" /></linearGradient>
    <linearGradient id={`${p}pk`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#FFD3E6" /><stop offset=".45" stopColor="#FF5C9A" /><stop offset="1" stopColor="#C0206C" /></linearGradient>
    <linearGradient id={`${p}pkd`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#FF5C9A" /><stop offset="1" stopColor="#9E1456" /></linearGradient>
    <linearGradient id={`${p}w`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#FFFFFF" /><stop offset=".6" stopColor="#E3EAFB" /><stop offset="1" stopColor="#B3C0E4" /></linearGradient>
    <linearGradient id={`${p}g`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#B6F0B0" /><stop offset="1" stopColor="#2DAF4C" /></linearGradient>
    <linearGradient id={`${p}m`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#FFFFFF" /><stop offset=".4" stopColor="#CFDAF3" /><stop offset="1" stopColor="#6E82B5" /></linearGradient>
    <linearGradient id={`${p}br`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#8A4B2A" /><stop offset="1" stopColor="#4A230F" /></linearGradient>
    <linearGradient id={`${p}y`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#FFF3B0" /><stop offset=".5" stopColor="#FFC93C" /><stop offset="1" stopColor="#F29210" /></linearGradient>
  </defs>
);

function Glyph({ name, p }) {
  const u = (k) => `url(#${p}${k})`;
  switch (name) {
    case 'Travel': // 3D folded paper plane
      return (
        <g>
          <path d="M8 30 L56 10 L30 54 L26 38 Z" fill={u('od')} opacity=".28" transform="translate(2 4)" />
          <path d="M8 30 L56 10 L26 38 Z" fill={u('o')} />
          <path d="M26 38 L56 10 L30 54 Z" fill={u('od')} />
          <path d="M26 38 L30 54 L36 43 Z" fill="#B53B00" />
          <path d="M8 30 L56 10 L30 25" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="1.4" strokeLinejoin="round" />
        </g>
      );
    case 'Music': // glossy beamed notes
      return (
        <g>
          <ellipse cx="25" cy="53" rx="12" ry="9" fill="#0F1F8C" opacity=".25" transform="translate(2 3)" />
          <path d="M22 18 L50 11 V19 L22 26 Z" fill={u('b')} />
          <rect x="19" y="18" width="5" height="33" rx="2.5" fill={u('bd')} />
          <rect x="45" y="11" width="5" height="33" rx="2.5" fill={u('bd')} />
          <ellipse cx="15" cy="50" rx="10" ry="8" fill={u('b')} transform="rotate(-18 15 50)" />
          <ellipse cx="41" cy="44" rx="10" ry="8" fill={u('b')} transform="rotate(-18 41 44)" />
          <ellipse cx="12" cy="47" rx="4" ry="2.4" fill="#fff" opacity=".7" transform="rotate(-30 12 47)" />
          <ellipse cx="38" cy="41" rx="4" ry="2.4" fill="#fff" opacity=".7" transform="rotate(-30 38 41)" />
        </g>
      );
    case 'Movies': // clapperboard
      return (
        <g>
          <rect x="9" y="27" width="46" height="29" rx="6" fill="#2A1470" opacity=".3" transform="translate(2 3)" />
          <rect x="9" y="27" width="46" height="29" rx="6" fill={u('p')} />
          <rect x="9" y="27" width="46" height="6" fill="#fff" opacity=".18" />
          <circle cx="32" cy="44" r="8" fill="#fff" opacity=".92" />
          <path d="M29.5 39.5 L38 44 L29.5 48.5 Z" fill={u('pk')} />
          <g transform="rotate(-14 10 27)">
            <rect x="8" y="14" width="46" height="12" rx="3.5" fill={u('w')} />
            <path d="M16 14 h8 l-7 12 h-8 z M32 14 h8 l-7 12 h-8 z M48 14 h6 v12 h-13 z" fill={u('pk')} />
            <rect x="8" y="14" width="46" height="3" rx="1.5" fill="#fff" opacity=".5" />
          </g>
        </g>
      );
    case 'Fitness': // dumbbell
      return (
        <g transform="rotate(-38 32 32)">
          <rect x="6" y="20" width="52" height="30" rx="10" fill="#8A1456" opacity=".25" transform="translate(0 4)" />
          <rect x="16" y="29" width="32" height="8" rx="4" fill={u('m')} />
          <rect x="5" y="17" width="11" height="30" rx="5" fill={u('pk')} />
          <rect x="11" y="12" width="9" height="40" rx="4.5" fill={u('pkd')} />
          <rect x="44" y="12" width="9" height="40" rx="4.5" fill={u('pkd')} />
          <rect x="48" y="17" width="11" height="30" rx="5" fill={u('pk')} />
          <rect x="7" y="20" width="3" height="20" rx="1.5" fill="#fff" opacity=".55" />
          <rect x="12.5" y="16" width="2.4" height="28" rx="1.2" fill="#fff" opacity=".4" />
          <rect x="18" y="30" width="26" height="2.4" rx="1.2" fill="#fff" opacity=".8" />
        </g>
      );
    case 'Food': // burger
      return (
        <g>
          <ellipse cx="32" cy="56" rx="22" ry="4.5" fill="#B24A00" opacity=".25" />
          <path d="M9 30 C9 14 55 14 55 30 Z" fill={u('y')} />
          <ellipse cx="24" cy="21" rx="6" ry="2.6" fill="#fff" opacity=".55" transform="rotate(-18 24 21)" />
          <g fill="#FFF6D6"><ellipse cx="34" cy="21" rx="1.8" ry=".9" /><ellipse cx="42" cy="25" rx="1.8" ry=".9" /><ellipse cx="28" cy="26" rx="1.8" ry=".9" /></g>
          <path d="M7 32 Q13 28 19 32 T31 32 T43 32 T57 32 V35 H7 Z" fill={u('g')} />
          <path d="M10 35 H54 L52 41 H12 Z" fill="#FF5A3C" />
          <rect x="9" y="40" width="46" height="9" rx="4.5" fill={u('br')} />
          <rect x="12" y="41" width="20" height="2" rx="1" fill="#fff" opacity=".25" />
          <path d="M10 48 H54 C54 56 50 57 46 57 H18 C14 57 10 56 10 48 Z" fill={u('y')} />
        </g>
      );
    case 'Books': // open book
      return (
        <g>
          <path d="M5 21 L32 27 L59 21 V51 L32 57 L5 51 Z" fill="#1A2F9C" opacity=".35" transform="translate(0 3)" />
          <path d="M5 19 L32 25 L59 19 V49 L32 55 L5 49 Z" fill={u('bd')} />
          <path d="M9 14 C18 12 26 14 32 19 V51 C26 46 18 44 9 46 Z" fill={u('w')} />
          <path d="M55 14 C46 12 38 14 32 19 V51 C38 46 46 44 55 46 Z" fill="#E3EAFB" />
          <path d="M32 19 V51" stroke="#8FA3D6" strokeWidth="1.6" />
          <g stroke="#6B83D6" strokeWidth="1.8" strokeLinecap="round" opacity=".75"><path d="M13 23 C18 22 22 23 27 26 M13 30 C18 29 22 30 27 33 M13 37 C18 36 22 37 27 40" /><path d="M51 23 C46 22 42 23 37 26 M51 30 C46 29 42 30 37 33 M51 37 C46 36 42 37 37 40" /></g>
          <path d="M44 12 V26 L48 22 L52 26 V13 Z" fill={u('pk')} />
        </g>
      );
    default:
      return null;
  }
}

export function CategoryIcon3D({ name, size = 72 }) {
  const t = TILES[name] || TILES.Travel;
  const p = `d3-${name.toLowerCase()}-`;
  return (
    <span
      aria-hidden="true"
      className="d3-tile"
      style={{ width: size, height: size, background: `linear-gradient(150deg, ${t[0]} 0%, ${t[1]} 55%, ${t[2]} 120%)` }}
    >
      <i className="d3-gloss" />
      <svg viewBox="0 0 64 64" width={size * 0.72} height={size * 0.72} className="d3-glyph">
        <Grads p={p} />
        <Glyph name={name} p={p} />
      </svg>
    </span>
  );
}

export function Heart3D({ size = 92 }) {
  const p = 'd3-heart-';
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" className="d3-heart">
      <defs>
        <radialGradient id={`${p}a`} cx=".32" cy=".25" r=".95"><stop offset="0" stopColor="#FFC2DB" /><stop offset=".35" stopColor="#FF5C9A" /><stop offset="1" stopColor="#B3125E" /></radialGradient>
        <linearGradient id={`${p}s`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff" stopOpacity=".95" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
      </defs>
      <ellipse cx="52" cy="92" rx="26" ry="5" fill="#2A0A5C" opacity=".3" />
      <path d="M50 88 C14 62 6 40 12 26 C18 12 40 10 50 28 C60 10 82 12 88 26 C94 40 86 62 50 88 Z" fill={`url(#${p}a)`} />
      <path d="M50 88 C14 62 6 40 12 26 C14 22 17 19 21 17 C12 34 24 58 50 78 Z" fill="#7A0A44" opacity=".25" />
      <path d="M20 30 C20 22 28 18 35 21 C27 21 24 26 24 33 C22 33 20 32 20 30 Z" fill={`url(#${p}s)`} />
      <ellipse cx="72" cy="28" rx="6" ry="3" fill="#fff" opacity=".45" transform="rotate(30 72 28)" />
    </svg>
  );
}
