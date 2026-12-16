// End-to-end encrypted chat backup. The key is made on this phone from the person's own backup password (PBKDF2 → AES-GCM 256);
// the password and the key are never sent anywhere. The server stores only the salt, a small "check" text and the ciphertext.
const enc = new TextEncoder(); const dec = new TextDecoder();
const b64 = (u8) => { let s = ''; u8.forEach((c) => { s += String.fromCharCode(c); }); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const CHECK_TEXT = 'send-me-u-backup-ok';
const ITER = 250000;

let sessionKey = null; // kept in memory only, so closing the app asks for the password again
export const hasKey = () => !!sessionKey;
export const forgetKey = () => { sessionKey = null; };
export const cryptoSupported = () => typeof crypto !== 'undefined' && !!crypto.subtle;

export const newSalt = () => b64(crypto.getRandomValues(new Uint8Array(16)));

export async function deriveKey(password, saltB64) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: unb64(saltB64), iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

async function seal(key, bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return out;
}
async function open(key, bytes) {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12)));
}

export async function makeCheck(key) { return b64(await seal(key, enc.encode(CHECK_TEXT))); }
/** Derives the key from the password and proves it is the right one against the server's check text. */
export async function unlock(password, saltB64, checkB64) {
  const key = await deriveKey(password, saltB64);
  try { if (dec.decode(await open(key, unb64(checkB64))) !== CHECK_TEXT) throw new Error('bad'); }
  catch { throw new Error('That password is not right'); }
  sessionKey = key; return key;
}
export const setKey = (key) => { sessionKey = key; };

const pipe = async (bytes, Stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new Stream('gzip'))).arrayBuffer());

/** JSON → [1 byte: 1 = gzip, 0 = plain][12 byte iv][ciphertext] */
export async function encryptJson(obj, key = sessionKey) {
  if (!key) throw new Error('Enter your backup password first');
  let body = enc.encode(JSON.stringify(obj)); let flag = 0;
  if (typeof CompressionStream !== 'undefined') { body = await pipe(body, CompressionStream); flag = 1; }
  const sealed = await seal(key, body);
  const out = new Uint8Array(1 + sealed.length); out[0] = flag; out.set(sealed, 1); return out;
}
export async function decryptJson(buf, key = sessionKey) {
  if (!key) throw new Error('Enter your backup password first');
  const u8 = new Uint8Array(buf);
  let body;
  try { body = await open(key, u8.slice(1)); } catch { throw new Error('Could not open this backup with that password'); }
  if (u8[0] === 1) body = await pipe(body, DecompressionStream);
  return JSON.parse(dec.decode(body));
}
