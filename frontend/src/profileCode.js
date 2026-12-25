// Profile links and QR codes. The QR on your profile encodes https://sendmeu.app/@username, and the scanner reads the same link.
export const PROFILE_HOST = 'sendmeu.app';
export const profileLink = (handle) => `https://${PROFILE_HOST}/@${String(handle || '').replace(/^@/, '')}`;

// Returns the username from a Send ME/U profile link, or null for anything else
export function parseProfileCode(text) {
  const m = String(text || '').trim().match(/(?:^|\/\/)(?:www\.)?sendmeu\.app\/@([a-z0-9._]{3,30})(?:[/?#]|$)/i);
  return m ? m[1].toLowerCase() : null;
}

// Reserved usernames (mirrors the backend list). Only the username is checked, never the display name.
// Case and separators are ignored, so "Admin", "a.d.m.i.n" and "send_me_u" are all reserved.
const RESERVED = ['admin', 'administrator', 'support', 'help', 'sendmeu', 'send.me.u', 'root', 'system', 'moderator', 'official'];
const key = (u) => u.replace(/[._]/g, '');
export function isReservedUsername(u) {
  const n = String(u || '').replace(/^@/, '').trim().toLowerCase();
  return RESERVED.includes(n) || RESERVED.some((r) => key(r) === key(n));
}
