import { useId } from 'react';
import { ribbonFor } from './ribbon';
import './premium.css';

// Satin colours, dark to light. Rainbow keeps its stripes and gets the same folds and shine on top.
const COLORS = {
  bowtie: { dark: '#062a7a', mid: '#1457e6', light: '#7db4ff' },
  pink: { dark: '#8f0f49', mid: '#ea2f83', light: '#ffa8d0' },
  rainbow: { dark: '#2b1b45', mid: '#6a4a8c', light: '#d9c8f0' },
};
const RAINBOW = ['#e40303', '#ff8c00', '#ffed00', '#008026', '#24408e', '#732982'];

const LOOP = 'M52 20 C41 8 25 0 12 3 C3 6 3 16 5 23 C7 32 13 37 23 35 C35 33 45 28 52 26 Z';
const FOLD = 'M50 22 C39 16 27 11 17 13 C11 15 12 23 19 26 C29 29 40 25 50 24 Z'; // inside of the loop
const SHINE = 'M10 9 C18 3 32 7 44 16 C32 11 19 9 11 14 Z';
const TAIL = 'M53 27 C46 36 38 44 30 50 L40 49 L42 56 C50 49 56 39 61 29 Z';

/** Ribbon under a premium member's photo. Renders nothing unless the account is premium. */
export default function PremiumRibbon({ user, className = '' }) {
  const id = useId().replace(/:/g, '');
  if (!user?.isPremium) return null;
  const kind = ribbonFor(user.gender);
  const c = COLORS[kind];
  const url = (name) => `url(#${name}${id})`;
  const fill = kind === 'rainbow' ? url('r') : url('s');
  const bow = kind === 'bowtie'; // a bow tie has no hanging tails

  const half = (mirror) => (
    <g transform={mirror ? 'matrix(-1 0 0 1 116 0)' : undefined}>
      {!bow && <><path d={TAIL} fill={fill} /><path d={TAIL} fill={url('t')} /></>}
      <path d={LOOP} fill={fill} />
      <path d={LOOP} fill={url('v')} />
      <path d={FOLD} fill={c.dark} opacity=".55" />
      <path d={SHINE} fill="#fff" opacity=".45" />
      <path d="M50 21 C43 20 36 20 28 17 M50 25 C42 27 34 31 26 31" fill="none" stroke={c.dark} strokeWidth="1" strokeLinecap="round" opacity=".5" />
    </g>
  );

  return (
    <span className={`premium-ribbon ${kind} ${className}`} role="img" aria-label="Premium member" title="Premium member">
      <svg viewBox="0 0 116 58" aria-hidden="true">
        <defs>
          <linearGradient id={`s${id}`} x1="0" y1="0" x2="0.35" y2="1">
            <stop offset="0" stopColor={c.light} />
            <stop offset=".35" stopColor={c.mid} />
            <stop offset=".7" stopColor={c.dark} />
            <stop offset="1" stopColor={c.mid} />
          </linearGradient>
          <linearGradient id={`r${id}`} x1="0" y1="0" x2="0" y2="1">
            {RAINBOW.map((color, i) => <stop key={color} offset={i / 5} stopColor={color} />)}
          </linearGradient>
          {/* light from above, shade underneath and beside the knot */}
          <linearGradient id={`v${id}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#000" stopOpacity=".18" />
            <stop offset=".3" stopColor="#fff" stopOpacity=".18" />
            <stop offset=".7" stopColor="#000" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity=".45" />
          </linearGradient>
          <linearGradient id={`t${id}`} x1="1" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#000" stopOpacity=".5" />
            <stop offset=".5" stopColor="#fff" stopOpacity=".2" />
            <stop offset="1" stopColor="#000" stopOpacity=".15" />
          </linearGradient>
          <radialGradient id={`k${id}`} cx=".35" cy=".28" r=".8">
            <stop offset="0" stopColor={c.light} />
            <stop offset=".45" stopColor={c.mid} />
            <stop offset="1" stopColor={c.dark} />
          </radialGradient>
        </defs>
        {half(false)}
        {half(true)}
        <rect x="47" y="13" width="22" height="21" rx="8" fill={url('k')} />
        <path d="M52 15 C50 20 50 27 52 32 M64 15 C66 20 66 27 64 32" fill="none" stroke={c.dark} strokeWidth="1.2" opacity=".6" />
        <ellipse cx="55" cy="18" rx="5" ry="2.6" fill="#fff" opacity=".5" />
      </svg>
    </span>
  );
}
