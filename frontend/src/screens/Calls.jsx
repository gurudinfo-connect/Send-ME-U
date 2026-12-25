import { useEffect, useState } from 'react';
import CallsTabs from '../components/CallsTabs';
import { useNavigate, useLocation } from 'react-router-dom';
import { Phone, Video, ArrowUpRight, ArrowDownLeft, Delete, CalendarPlus } from 'lucide-react';
import { BrandBar, DropMenu, PageTitle, Modal, Button, Empty, ListSkeleton, ErrorState, useAsync } from '../components/ui';
import { api, errMsg } from '../services/api';
import { useUI } from '../store';
import { callEngine } from '../calls/callEngine';
import SchedulePanel from './Schedule';

// the server sends ISO timestamps; show "Today, 3:20 PM" like a phone's call log
const callWhen = (t) => {
  if (!t || !/^\d{4}-\d{2}-\d{2}T/.test(String(t))) return t || '';
  const d = new Date(t); if (Number.isNaN(d.getTime())) return '';
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(new Date()) - day(d)) / 86400000);
  const clock = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return diff <= 0 ? `Today, ${clock}` : diff === 1 ? `Yesterday, ${clock}` : `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${clock}`;
};

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];

// Calls page — split into two in-page tabs (like Swiggy's Food | Instamart):
//   Calls    -> recent call log
//   Schedule -> upcoming scheduled calls
// The tab is mirrored in the URL (/calls, /calls/schedule) with `replace`, so deep links and
// "back from an event" land on the right tab without piling up history entries.
export default function Calls({ initialTab = 'calls' }) {
  const nav = useNavigate();
  const { pathname } = useLocation();
  const tab = pathname === '/calls/schedule' ? 'schedule' : pathname === '/calls' ? 'calls' : initialTab;
  const setTab = (k) => { setMenu(false); nav(k === 'schedule' ? '/calls/schedule' : '/calls', { replace: true }); };
  const notify = useUI((s) => s.notify);
  const calls = useAsync(() => api.calls(), []);
  const [sheet, setSheet] = useState(null); // 'call' | 'keypad'
  const [digits, setDigits] = useState('');
  const [menu, setMenu] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const menuItems = tab === 'schedule'
    ? [{ key: 'all', label: 'All scheduled calls', onSelect: () => nav('/calls/events') }, { key: 'new', label: 'Create new event', onSelect: () => nav('/calls/events/new?fresh=1') }]
    : [{ key: 'clear', label: 'Clear call log', onSelect: () => setConfirmClear(true) }];
  const list = (calls.data || []);

  // the call log changes when a call starts, ends or is missed
  useEffect(() => {
    const h = () => calls.reload();
    window.addEventListener('smu:calls-changed', h);
    return () => window.removeEventListener('smu:calls-changed', h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // people you can call: your direct chats first, then anyone from the call log
  const chats = useAsync(() => api.conversations({ archived: 'false' }), []);
  const place = (c, video) => {
    const peerId = c.userId || c.friendId;
    if (!peerId) return notify('Open a chat with this person and tap the call button there');
    setSheet(null);
    callEngine.start({ peerId, name: c.name, avatar: c.avatar, video: !!video });
  };
  const clear = async () => { try { await api.clearCalls(); calls.setData([]); setConfirmClear(false); notify('Call log cleared'); } catch (e) { notify(errMsg(e)); } };
  const direct = (chats.data || []).filter((c) => c.type === 'direct' && c.friendId && !c.locked).map((c) => ({ id: `chat-${c.id}`, userId: c.friendId, name: c.name, avatar: c.avatar }));
  const fromLog = [...new Map((calls.data || []).filter((c) => c.userId).map((c) => [c.userId, c])).values()];
  const unique = [...new Map([...direct, ...fromLog].map((c) => [c.userId, c])).values()];
  const dialNow = () => { notify('Calling phone numbers isn’t supported. Choose a contact to call.'); setDigits(''); };

  const Dir = ({ d }) => d === 'missed' ? <span className="miss"><ArrowDownLeft size={20} strokeWidth={2.6} /></span> : d === 'in' ? <span className="inn"><ArrowDownLeft size={20} strokeWidth={2.6} /></span> : <span className="out"><ArrowUpRight size={20} strokeWidth={2.6} /></span>;

  return (
    <div className="screen">
      <BrandBar onSearch={() => setSheet('call')} onMore={() => setMenu((m) => !m)} moreOpen={menu} moreMenu={<DropMenu open={menu} onClose={() => setMenu(false)} items={menuItems} label={tab === 'schedule' ? 'Schedule menu' : 'Calls menu'} />} />
      <div className="scroll" style={{ padding: '0 0 120px' }}>
        <PageTitle title="Calls" sub="Make, schedule and manage your calls" />
        <CallsTabs value={tab} onChange={setTab} />
        {tab === 'schedule' ? <SchedulePanel /> : (
          <div role="tabpanel" id="ct-panel-calls" aria-labelledby="ct-calls" className="ct-panel">
          <div className="sec-head" style={{ margin: '14px 0 6px' }}>
            <h2>Recent</h2>
          </div>
          {calls.loading && <div style={{ padding: '0 18px' }}><ListSkeleton n={4} /></div>}
          {calls.error && <ErrorState message={calls.error} onRetry={calls.reload} />}
          {!calls.loading && !calls.error && list.length === 0 && <Empty icon={Phone} title="No recent calls" text="Calls you make or receive will show up here." />}
          {list.map((c) => (
            <div key={c.id} className={`call-row ${c.dir === 'missed' ? 'missed' : ''}`}>
              <span className="avr noring"><img src={c.avatar} alt="" /></span>
              <span className="meta">
                <span className="nm" style={{ display: 'block' }}>{c.name}</span>
                <span className="sub"><Dir d={c.dir} />{callWhen(c.when)}</span>
              </span>
              <span className="acts">
                {c.video
                  ? <button aria-label={`Video call ${c.name}`} onClick={() => place(c, true)}><Video size={27} /></button>
                  : <button aria-label={`Call ${c.name}`} onClick={() => place(c, false)}><Phone size={25} /></button>}
              </span>
            </div>
          ))}
          </div>
        )}
      </div>
      <button type="button" className="ev-fab above-nav" aria-label="Schedule a call" onClick={() => nav('/calls/events/new?fresh=1')}><CalendarPlus size={26} /></button>

      <Modal open={confirmClear} onClose={() => setConfirmClear(false)} title="Clear call log?">
        <p className="muted" style={{ marginBottom: 14 }}>This removes every call from your Recent list. Scheduled calls are not affected.</p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <Button variant="outline" onClick={() => setConfirmClear(false)}>Cancel</Button>
          <Button onClick={clear}>Clear</Button>
        </div>
      </Modal>

      <Modal open={sheet === 'call'} onClose={() => setSheet(null)} title="Who do you want to call?">
        {unique.length === 0 && <p className="muted">No contacts yet.</p>}
        {unique.map((c) => (
          <div key={c.id} className="call-row" style={{ padding: '8px 0' }}>
            <span className="avr noring"><img src={c.avatar} alt="" /></span>
            <span className="meta"><span className="nm" style={{ display: 'block' }}>{c.name}</span></span>
            <span className="acts">
              <button aria-label={`Call ${c.name}`} onClick={() => place(c, false)}><Phone size={24} /></button>
              <button aria-label={`Video call ${c.name}`} onClick={() => place(c, true)}><Video size={26} /></button>
            </span>
          </div>
        ))}
      </Modal>
      <Modal open={sheet === 'keypad'} onClose={() => setSheet(null)} title="Keypad">
        <div className="dial-out" aria-live="polite">{digits || '\u00A0'}</div>
        <div className="dial">
          {KEYS.map((k) => <button key={k} onClick={() => setDigits((d) => (d + k).slice(0, 15))}>{k}</button>)}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 64px', gap: 10 }}>
          <Button onClick={dialNow}><Phone size={18} /> Call</Button>
          <Button variant="outline" aria-label="Delete digit" onClick={() => setDigits((d) => d.slice(0, -1))}><Delete size={20} /></Button>
        </div>
      </Modal>
    </div>
  );
}
