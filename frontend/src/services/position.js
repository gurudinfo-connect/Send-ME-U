// One place for reading the device location: asks for permission, then returns an accurate fix.
// Installed app: Capacitor's Geolocation plugin (real Android/iOS permission dialog). Browser: navigator.geolocation.
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { bestFix } from '../couple/fix';

const native = () => Capacitor.isNativePlatform();
const OPTIONS = { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 };
const fail = (kind) => Object.assign(new Error(kind), { kind });
const point = (pos) => ({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy });
const kindOf = (e) => e?.kind || (e?.code === 1 || /denied|permission/i.test(e?.message || '') ? 'denied' : e?.code === 3 || /time/i.test(e?.message || '') ? 'timeout' : 'unavailable');

const stateOf = (s) => (s.location === 'granted' ? 'granted' : s.coarseLocation === 'granted' ? 'approximate' : s.location === 'denied' ? 'denied' : 'prompt');

// 'granted' | 'approximate' | 'denied' | 'prompt' | 'unsupported'
export async function permissionState() {
  if (native()) { try { return stateOf(await Geolocation.checkPermissions()); } catch { return 'unavailable'; } }
  if (!navigator.geolocation) return 'unsupported';
  try { return (await navigator.permissions.query({ name: 'geolocation' })).state; } catch { return 'prompt'; }
}

// Shows the system permission dialog when needed. Throws { kind } if precise access is not given.
export async function ensurePermission() {
  if (!native()) { if (!navigator.geolocation) throw fail('unsupported'); return; } // the browser asks on first read
  let state;
  try {
    state = stateOf(await Geolocation.checkPermissions());
    if (state !== 'granted') state = stateOf(await Geolocation.requestPermissions({ permissions: ['location'] }));
  } catch { throw fail('unavailable'); } // thrown when the phone's location switch is off
  if (state !== 'granted') throw fail(state === 'approximate' ? 'approximate' : 'denied');
}

// Starts a watch and returns a stop function.
export function watchPosition(onFix, onError = () => {}) {
  if (native()) {
    const id = Geolocation.watchPosition(OPTIONS, (pos, err) => (pos ? onFix(point(pos)) : err && onError(fail(kindOf(err)))));
    id.catch((e) => onError(fail(kindOf(e))));
    return () => { id.then((watchId) => Geolocation.clearWatch({ id: watchId })).catch(() => {}); };
  }
  if (!navigator.geolocation) { onError(fail('unsupported')); return () => {}; }
  const id = navigator.geolocation.watchPosition((pos) => onFix(point(pos)), (e) => { if (e.code !== 3) onError(fail(kindOf(e))); }, OPTIONS);
  return () => navigator.geolocation.clearWatch(id);
}

export async function accuratePosition() {
  await ensurePermission();
  return bestFix(watchPosition);
}

export const LOCATION_HELP = {
  denied: 'Location access is blocked. Open your phone Settings > Apps > Send ME/U > Permissions > Location and allow it (in a browser, allow location for this site).',
  approximate: 'Only approximate location is allowed, which can be kilometres off. In Settings > Apps > Send ME/U > Permissions > Location, turn on "Use precise location".',
  inaccurate: 'Your location is still too rough to share. Turn on GPS and precise location, move near a window or outdoors, then try again.',
  unsupported: 'This device or browser cannot share location.',
  timeout: 'Your location took too long to load. Move somewhere with a better signal and try again.',
  unavailable: 'Your location is not available. Check that location (GPS) is switched on.',
};
