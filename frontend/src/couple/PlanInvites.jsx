import { useCallback, useEffect, useState } from 'react';
import { Button } from '../components/ui';
import { api, errMsg } from '../services/api';
import { subscribeCouple } from '../services/socket';
import { useUI } from '../store';
import { apptLabel } from './scheduling';

const when = (s) => new Date(s).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

// Pending "Plan Together" invitations at the top of Our Space, answered the same way as in the notification centre:
// Decline / Modify / Accept. Modify hands the invitation to the calendar below (?plan=<id>), which opens it ready to change.
export default function PlanInvites({ partner, onModify }) {
  const notify = useUI((s) => s.notify);
  const [list, setList] = useState([]);
  const [busy, setBusy] = useState('');   // `${id}:${action}`
  const [err, setErr] = useState('');
  const first = (partner?.name || 'Your partner').split(' ')[0];
  const load = useCallback(() => { api.planInvitations().then(setList).catch(() => {}); }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => subscribeCouple((n) => { if (n.startsWith('appointment:') || n === 'socket:reconnected') load(); }), [load]);

  const answer = async (a, action) => {
    if (busy) return;
    setBusy(`${a.id}:${action}`); setErr('');
    try { await api.respondPlan(a.id, action, a.rev); notify(action === 'accept' ? 'Plan confirmed 🎉' : 'Invitation declined'); }
    catch (e) { setErr(errMsg(e)); }
    finally { setBusy(''); load(); }
  };

  if (!list.length) return null;
  return (
    <div role="region" aria-label="Plan invitations" style={{ marginBottom: 12 }}>
      {list.map((a) => (
        <div key={a.id} className="menu-row" style={{ flexWrap: 'wrap', cursor: 'default' }}>
          <span className="grow">
            {a.incoming ? `Plan invitation 💌: ${first} invited you to ${apptLabel(a)}` : `Invitation sent 💌: ${apptLabel(a)}`}
            <small className="muted" style={{ display: 'block' }}>{when(a.start_time)}{a.incoming ? '' : ` · waiting for ${first}`}</small>
          </span>
          <span style={{ display: 'flex', gap: 8, width: '100%', marginTop: 8 }}>
            {a.incoming ? (<>
              <Button variant="outline" className="btn-sm" disabled={!!busy} onClick={() => answer(a, 'decline')}>Decline</Button>
              <Button variant="outline" className="btn-sm" disabled={!!busy} onClick={() => onModify(a)}>Modify</Button>
              <Button className="btn-sm" loading={busy === `${a.id}:accept`} disabled={!!busy} onClick={() => answer(a, 'accept')}>Accept</Button>
            </>) : (
              <Button variant="outline" className="btn-sm" onClick={() => onModify(a)}>Edit &amp; resend</Button>
            )}
          </span>
        </div>
      ))}
      {err && <p className="err" role="alert">{err}</p>}
    </div>
  );
}
