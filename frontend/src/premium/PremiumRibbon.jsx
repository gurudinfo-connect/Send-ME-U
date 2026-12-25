import { ribbonFor } from './ribbon';
import './premium.css';

const LABEL = { bowtie: 'Premium member', pink: 'Premium member', rainbow: 'Premium member' };

const ART = {
  bowtie: (
    <>
      <path d="M4 4 L27 13 L4 22 Z" fill="#1f6fff" />
      <path d="M54 4 L31 13 L54 22 Z" fill="#1f6fff" />
      <rect x="25" y="9" width="8" height="8" rx="2" fill="#0b3aa8" />
    </>
  ),
  pink: (
    <>
      <path d="M27 13 C20 1 3 2 5 11 C6 16 17 15 27 13 Z" fill="#ff5fa8" />
      <path d="M31 13 C38 1 55 2 53 11 C52 16 41 15 31 13 Z" fill="#ff5fa8" />
      <path d="M27 14 L19 25 L23 25 L28 16 Z" fill="#e0287a" />
      <path d="M31 14 L39 25 L35 25 L30 16 Z" fill="#e0287a" />
      <circle cx="29" cy="13" r="3.6" fill="#c2185b" />
    </>
  ),
  rainbow: (
    <>
      <defs>
        <linearGradient id="premium-rainbow" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#e40303" />
          <stop offset=".2" stopColor="#ff8c00" />
          <stop offset=".4" stopColor="#ffed00" />
          <stop offset=".6" stopColor="#008026" />
          <stop offset=".8" stopColor="#24408e" />
          <stop offset="1" stopColor="#732982" />
        </linearGradient>
      </defs>
      <path d="M27 13 C20 1 3 2 5 11 C6 16 17 15 27 13 Z" fill="url(#premium-rainbow)" />
      <path d="M31 13 C38 1 55 2 53 11 C52 16 41 15 31 13 Z" fill="url(#premium-rainbow)" />
      <path d="M27 14 L19 25 L23 25 L28 16 Z" fill="url(#premium-rainbow)" />
      <path d="M31 14 L39 25 L35 25 L30 16 Z" fill="url(#premium-rainbow)" />
      <circle cx="29" cy="13" r="3.6" fill="#3a2a55" />
    </>
  ),
};

/** Ribbon under a premium member's photo. Renders nothing unless the account is premium. */
export default function PremiumRibbon({ user, className = '' }) {
  if (!user?.isPremium) return null;
  const kind = ribbonFor(user.gender);
  return (
    <span className={`premium-ribbon ${kind} ${className}`} role="img" aria-label={LABEL[kind]} title={LABEL[kind]}>
      <svg viewBox="0 0 58 26" aria-hidden="true">{ART[kind]}</svg>
    </span>
  );
}
