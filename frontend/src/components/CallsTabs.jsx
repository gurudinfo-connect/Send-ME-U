import { useLocation, useNavigate } from 'react-router-dom';
import { Phone, CalendarDays } from 'lucide-react';

// The shared "Call | Schedule" header. Rendered identically by the Calls page and the Schedule page;
// switching between the two replaces the history entry so Back leaves the section instead of ping-ponging.
export default function CallsTabs({ onCall }) {
  const nav = useNavigate();
  const { pathname } = useLocation();
  const onSchedule = pathname === '/calls/schedule';
  // Schedule is pushed on top of Calls, so Back (button or device) returns to Calls.
  // The Call tab on Schedule just goes back when Calls is right behind us, otherwise it replaces (no duplicate history entries).
  const toSchedule = () => { if (!onSchedule) nav('/calls/schedule'); };
  const toCalls = () => { if (onSchedule) (window.history.state?.idx > 0 ? nav(-1) : nav('/calls', { replace: true })); else onCall?.(); };
  return (
    <div className="qa-row" role="tablist" aria-label="Calls and schedule">
      <button type="button" role="tab" aria-selected={!onSchedule} className={`qa ${!onSchedule ? 'on' : ''}`} onClick={toCalls}>
        <span className="qa-ic"><Phone size={22} strokeWidth={2.2} /></span>
        <span className="qa-lb">Call</span>
      </button>
      <button type="button" role="tab" aria-selected={onSchedule} className={`qa ${onSchedule ? 'on' : ''}`} onClick={toSchedule}>
        <span className="qa-ic"><CalendarDays size={22} strokeWidth={2.2} /></span>
        <span className="qa-lb">Schedule</span>
      </button>
    </div>
  );
}
