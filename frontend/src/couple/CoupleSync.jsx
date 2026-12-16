import { useEffect } from 'react';
import { api } from '../services/api';
import { subscribeCouple } from '../services/socket';
import { useAuth, useUI } from '../store';
import { PUSH_EVERY_MS } from './location';
import { ms } from './scheduling';
import { usable } from './fix';
import { watchPosition } from '../services/position';

// Mounted once for signed-in users. It (1) shows a toast for each couple notification and
// (2) while MY sharing session is active, sends my position every 15 s. It never starts a session by itself:
// with no active session it does not even ask the browser for location.
export default function CoupleSync() {
  const user = useAuth((s) => s.user);
  const notify = useUI((s) => s.notify);

  useEffect(() => subscribeCouple((name, p) => { if (name === 'notification:new' && p?.text) notify(p.text); }), [notify]);

  useEffect(() => {
    if (!user) return undefined;
    let alive = true, unwatch = null, timer = null, expTimer = null, last = null, lastAt = 0;
    const stop = () => {
      unwatch?.();
      unwatch = null; last = null; clearInterval(timer); clearTimeout(expTimer); timer = null; expTimer = null;
    };
    const push = async () => {
      if (!last || Date.now() - lastAt > 60000) return;
      try { await api.pushLocation(last); } catch (e) { if (e?.response?.data?.code === 'not_sharing') { stop(); } }
    };
    const sync = async () => {
      let s = null;
      try { s = (await api.locationState()).session; } catch { return; }
      if (!alive) return;
      stop();
      if (!s) return;
      // Rough readings are skipped, so the partner keeps the last good spot instead of jumping somewhere wrong.
      unwatch = watchPosition((fix) => { if (!usable(fix)) return; const first = !last; last = fix; lastAt = Date.now(); if (first) push(); });
      timer = setInterval(push, PUSH_EVERY_MS);
      if (s.expires_at) expTimer = setTimeout(sync, Math.max(1000, ms(s.expires_at) - Date.now() + 1000)); // stop sending the moment it expires
    };
    sync();
    const off = subscribeCouple((name) => { if (name === 'location:started' || name === 'location:stopped' || name === 'socket:reconnected') sync(); });
    return () => { alive = false; stop(); off(); };
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}
