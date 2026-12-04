import React from 'react';

// Self-contained, vector 3D-style channel artwork. No image hosting, font or extra package required.
const PALETTES = {
  'Daily Smiles': ['#fff2b8', '#ffb64b', '#e67831'],
  Hiring: ['#b4efff', '#5ba8fb', '#3458d3'],
  'Classical Dance': ['#ffd8e8', '#fb84b0', '#bc429d'],
  Singing: ['#e1d1ff', '#9c81fa', '#6445cd'],
};

export default function Channel3DIcon({ name }) {
  const palette = PALETTES[name] || PALETTES['Daily Smiles'];
  const id = name.toLowerCase().replace(/[^a-z]+/g, '-');

  return (
    <span
      aria-hidden="true"
      style={{
        width: 52,
        height: 52,
        minWidth: 52,
        flexShrink: 0,
        display: 'grid',
        placeItems: 'center',
        position: 'relative',
        overflow: 'hidden',
        borderRadius: 17,
        border: '1px solid rgba(255,255,255,.85)',
        background: `linear-gradient(145deg, ${palette[0]} 1%, ${palette[1]} 57%, ${palette[2]})`,
        boxShadow: 'inset 0 2px 3px rgba(255,255,255,.95), inset 0 -4px 9px rgba(21,26,73,.18), 0 5px 11px rgba(39,42,84,.18)',
      }}
    >
      <span style={{ position: 'absolute', top: 3, left: 5, width: 36, height: 14, borderRadius: '100%', background: 'rgba(255,255,255,.37)', filter: 'blur(5px)' }} />
      <svg width="49" height="49" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ position: 'relative', overflow: 'visible', filter: 'drop-shadow(0 3px 2px rgba(22,18,64,.25))' }}>
        <defs>
          <linearGradient id={`${id}-gold`} x1=".1" y1="0" x2=".9" y2="1" gradientUnits="objectBoundingBox">
            <stop stopColor="#FFF4AB" />
            <stop offset=".46" stopColor="#FFC83B" />
            <stop offset="1" stopColor="#F2881B" />
          </linearGradient>
          <linearGradient id={`${id}-blue`} x1=".1" y1="0" x2=".9" y2="1" gradientUnits="objectBoundingBox">
            <stop stopColor="#D5F7FF" />
            <stop offset=".44" stopColor="#62BFFF" />
            <stop offset="1" stopColor="#2859E6" />
          </linearGradient>
          <linearGradient id={`${id}-pink`} x1=".1" y1="0" x2=".9" y2="1" gradientUnits="objectBoundingBox">
            <stop stopColor="#FFE1F2" />
            <stop offset=".5" stopColor="#FC76B1" />
            <stop offset="1" stopColor="#BF3CA7" />
          </linearGradient>
          <linearGradient id={`${id}-metal`} x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#FFFFFF" />
            <stop offset=".35" stopColor="#D6E5FF" />
            <stop offset=".65" stopColor="#9FB8E5" />
            <stop offset="1" stopColor="#647DAB" />
          </linearGradient>
          <linearGradient id={`${id}-purple`} x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#E0D1FF" />
            <stop offset=".54" stopColor="#9A6DFA" />
            <stop offset="1" stopColor="#5631BB" />
          </linearGradient>
        </defs>
        {name === 'Daily Smiles' && (
          <>
            <ellipse cx="32" cy="52.5" rx="21" ry="5" fill="#82431D" opacity=".23" />
            <circle cx="32" cy="30" r="22" fill={`url(#${id}-gold)`} stroke="#FFEAB1" strokeWidth="1.5" />
            <path d="M15 23c2-8 8-12 17-13" stroke="white" opacity=".62" strokeWidth="4" strokeLinecap="round" />
            <ellipse cx="25" cy="27" rx="2.9" ry="3.6" fill="#663B3C" />
            <ellipse cx="40" cy="27" rx="2.9" ry="3.6" fill="#663B3C" />
            <path d="M21 35c4.4 9.5 17.4 10.4 22.5 0" stroke="#813E43" strokeWidth="4" strokeLinecap="round" />
            <ellipse cx="17.5" cy="34.5" rx="4" ry="2.5" fill="#F96F66" opacity=".55" />
            <ellipse cx="46.5" cy="34.5" rx="4" ry="2.5" fill="#F96F66" opacity=".55" />
          </>
        )}
        {name === 'Hiring' && (
          <>
            <ellipse cx="32" cy="53" rx="21" ry="4" fill="#193B9D" opacity=".2" />
            <path d="M22 20v-5a4 4 0 0 1 4-4h12a4 4 0 0 1 4 4v5" stroke="#E7F5FF" strokeWidth="5" strokeLinecap="round" />
            <path d="M22 20v-5a4 4 0 0 1 4-4h12a4 4 0 0 1 4 4v5" stroke="#4165C4" strokeWidth="2.5" strokeLinecap="round" />
            <rect x="10" y="20" width="44" height="32" rx="6.5" fill={`url(#${id}-blue)`} stroke="#DBEEFF" strokeWidth="1.7" />
            <path d="M10 30c13 9 31 9 44 0" stroke="#1E60C4" strokeWidth="2" opacity=".9" />
            <path d="M13 24c2-1.5 5-2 8-2" stroke="white" strokeWidth="3" opacity=".78" strokeLinecap="round" />
            <rect x="27.5" y="32" width="9" height="9" rx="2" fill={`url(#${id}-metal)`} stroke="#4467A4" />
            <rect x="13" y="43" width="38" height="5" rx="2" fill="#2855BA" opacity=".22" />
          </>
        )}
        {name === 'Classical Dance' && (
          <>
            <ellipse cx="32" cy="53" rx="21" ry="4" fill="#7C1D67" opacity=".18" />
            <circle cx="32" cy="13" r="6" fill={`url(#${id}-gold)`} />
            <path d="M27 11c4-6 9-4 12 0" stroke="#643451" strokeWidth="3" strokeLinecap="round" />
            <path d="M27 20L22 30 14 36" stroke="#D8488B" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M37 20L43 29 53 25" stroke="#D8488B" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M26 21Q32 16 38 21L41 35H23Z" fill={`url(#${id}-pink)`} stroke="#FFF0FB" strokeWidth="1.3" />
            <path d="M25 29L16 42Q32 51 48 42L39 29" fill={`url(#${id}-purple)`} stroke="#FFDCF5" strokeWidth="1.3" />
            <path d="M23 43L13 51M40 43L50 51" stroke="#D8488B" strokeWidth="5" strokeLinecap="round" />
            <path d="M32 33v12M27 33l-5 9M37 33l5 9" stroke="#FFD0F4" opacity=".7" strokeWidth="1.5" />
            <path d="M12 35l-3-3m7 4-1-4M52 25l4-2m-4 5 5 1" stroke="#FFE39C" strokeWidth="2.2" strokeLinecap="round" />
          </>
        )}
        {name === 'Singing' && (
          <>
            <ellipse cx="34" cy="53" rx="18" ry="4" fill="#301F7F" opacity=".23" />
            <g transform="rotate(-29 33 31)">
              <rect x="23.5" y="8" width="20" height="26" rx="10" fill={`url(#${id}-metal)`} stroke="#FFF" strokeWidth="1.2" />
              <path d="M25 17h17M25 22h17M25 27h17" stroke="#7D8CAD" strokeWidth="1.3" opacity=".7" />
              <rect x="29" y="33" width="9" height="21" rx="4" fill={`url(#${id}-purple)`} stroke="#D7C9FF" strokeWidth="1.1" />
              <rect x="28" y="49" width="11" height="6" rx="2" fill="#4926A7" />
              <path d="M27 12c1.2-2 3-3 5-3" stroke="white" strokeWidth="2" opacity=".95" strokeLinecap="round" />
            </g>
            <path d="M48 12v13m0-10 8-3v11" stroke="#FFF8BB" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            <ellipse cx="45.5" cy="26" rx="3.6" ry="2.5" transform="rotate(-25 45.5 26)" fill="#FFF8BB" />
            <ellipse cx="53.5" cy="23.5" rx="3.6" ry="2.5" transform="rotate(-25 53.5 23.5)" fill="#FFF8BB" />
          </>
        )}
      </svg>
    </span>
  );
}
