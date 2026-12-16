import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Phone, Video, CalendarDays, CalendarPlus } from 'lucide-react';
import { Empty, ListSkeleton, ErrorState, useAsync, clearAsyncCache } from '../components/ui';
import { api } from '../services/api';
import { useUI, useAuth } from '../store';
import { subscribeCallEvents } from '../services/socket';
import { upcomingFor, whenLabel } from '../callEvents/logic';

// Schedule tab content: upcoming scheduled calls (fetched from /call-events?scope=upcoming) + Create new event.
// Rendered inside the Calls page when the Schedule tab is selected.
export default function SchedulePanel() {
  const nav = useNavigate();
  const notify = useUI((s) => s.notify);
  const me = useAuth((x) => x.user);
  const sched = useAsync(() => api.ceList('upcoming'), []);
  const [, tick] = useState(0);
  useEffect(() => subscribeCallEvents((n) => { if (n === 'events:changed' || n === 'notification:new') { clearAsyncCache(); sched.reload(); } }), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 15000); return () => clearInterval(t); }, []); // Join unlocks by itself
  const upcoming = upcomingFor(sched.data || [], me?.id, Date.now(), 20);
  const joinEvent = (e) => (e.join?.ok ? nav(`/calls/room/${e.id}`) : notify(e.join?.reason || 'You cannot join this call'));
  const create = () => nav('/calls/events/new?fresh=1');

  return (
    <div role="tabpanel" id="ct-panel-schedule" aria-labelledby="ct-schedule" className="ct-panel">
        <section aria-label="Upcoming calls">
          <div className="sec-head" style={{ margin: '14px 0 6px' }}>
            <h2>Upcoming</h2>
            <button type="button" className="up-more" onClick={() => nav('/calls/events')}>More</button>
          </div>
          {sched.loading && !sched.data && <div style={{ padding: '0 18px' }}><ListSkeleton n={2} /></div>}
          {sched.error && <ErrorState message={sched.error} onRetry={sched.reload} />}
          {!sched.loading && !sched.error && upcoming.length === 0 && <Empty icon={CalendarDays} title="No upcoming calls" text="Plan a call for later and it will show up here." />}
          {upcoming.map((e) => (
            <div key={e.id} className="call-row up-row up-card" role="button" tabIndex={0} onClick={() => nav(`/calls/events/${e.id}`)} onKeyDown={(x) => x.key === 'Enter' && nav(`/calls/events/${e.id}`)}>
              <span className="avr up-av"><img src={e.host.avatar} alt="" /><i className="up-badge"><CalendarDays size={14} /></i></span>
              <span className="meta">
                <span className="nm" style={{ display: 'block' }}>{e.title}</span>
                <span className="sub up-who">{e.host.name}</span>
                <span className="sub">{whenLabel(e)}</span>
                <button type="button" className={`up-join ${e.join?.ok ? '' : 'off'}`} aria-disabled={!e.join?.ok} onClick={(ev) => { ev.stopPropagation(); joinEvent(e); }}>
                  {e.call_type === 'video' ? <Video size={18} /> : <Phone size={17} />} Join
                </button>
              </span>
            </div>
          ))}
        </section>
        <button type="button" className="ev-new" onClick={create}><span className="ev-new-ic"><CalendarPlus size={26} /></span><span>Create new event</span></button>
    </div>
  );
}
