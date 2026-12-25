// https://sendmeu.app/@username. In a browser: the person's information only. In the installed app: their profile.
import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { api, http, USE_MOCK } from '../services/api';
import { useAuth } from '../store';
import { profileCardUrl } from '../profile/shareCard';
import { profileLink } from '../profileCode';

const ANDROID_ID = 'app.sendmeu.mobile';

async function loadProfile(username) {
  if (!USE_MOCK) return (await http.get(`/public/profiles/${encodeURIComponent(username)}`)).data;
  const rows = await api.people({ q: username });
  const p = rows.find((r) => String(r.username || r.handle).replace(/^@/, '').toLowerCase() === username);
  if (!p) throw new Error('not found');
  return { ...p, username };
}

export default function PublicProfile() {
  const { atName = '' } = useParams();
  const nav = useNavigate();
  const { user, ready } = useAuth();
  const username = atName.slice(1).toLowerCase();
  const valid = /^@[a-z0-9._]{3,30}$/i.test(atName);
  const [state, setState] = useState({ person: null, card: null, error: '' });

  useEffect(() => {
    if (!valid || !ready) return undefined;
    let alive = true;
    (async () => {
      try {
        // signed in inside the app: go straight to the real profile
        if (user && Capacitor.isNativePlatform()) {
          if (String(user.handle || '').replace(/^@/, '').toLowerCase() === username) return nav('/profile', { replace: true });
          const rows = await api.people({ q: username, limit: 30 });
          const hit = rows.find((r) => String(r.username || '').toLowerCase() === username);
          if (hit) return nav(`/people/${hit.id}`, { replace: true });
        }
        const person = await loadProfile(username);
        const card = await profileCardUrl(person);
        if (alive) setState({ person, card, error: '' });
      } catch (e) {
        if (alive) setState({ person: null, card: null, error: e?.response?.status === 404 || e?.message === 'not found' ? 'This profile could not be found' : 'Could not load this profile. Check your connection and reload' });
      }
    })();
    return () => { alive = false; };
  }, [username, valid, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!valid) return <Navigate to="/" replace />;

  const android = !Capacitor.isNativePlatform() && /android/i.test(navigator.userAgent);
  // intent:// opens the installed app; without the app Chrome stays on this page
  const intent = `intent://sendmeu.app/@${username}#Intent;scheme=https;package=${ANDROID_ID};S.browser_fallback_url=${encodeURIComponent(profileLink(username))};end`;

  return (
    <div className="screen" style={{ overflowY: 'auto', background: '#fff', color: '#0b1030', textAlign: 'center', padding: 20 }}>
      {state.error && <p role="alert">{state.error}</p>}
      {!state.error && !state.card && <p>Loading profile…</p>}
      {state.card && (
        <>
          <img src={state.card} alt={`${state.person.name} (@${username}) with profile QR code`} style={{ width: '100%', maxWidth: 420 }} />
          {state.person.isPrivate && <p>This account is private</p>}
          {android && <p><a className="btn" href={intent}>Open in Send ME/U</a></p>}
        </>
      )}
    </div>
  );
}
