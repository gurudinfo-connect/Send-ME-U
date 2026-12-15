import { useEffect, useState } from 'react';
import { Hourglass, Check, Share2, X, MessageCircle, Camera } from 'lucide-react';
import { fmtLeft } from '../services/streakService';

export const BADGES = {
  3: ['Spark', '✨'], 7: ['Flame', '🔥'], 14: ['Bonfire', '🪵'], 30: ['Blaze', '☄️'], 50: ['Inferno', '🌋'], 100: ['Legend', '👑'], 365: ['Eternal', '💫'],
};

// Flame drawn as SVG so its colour is exact: orange = chat streak alive, blue = the streak ended and nobody has talked since.
export function Flame({ cold = false, size = 16 }) {
  const id = cold ? 'flc' : 'flw';
  const [a, b, c] = cold ? ['#7dd3ff', '#2f7bff', '#1b3fd1'] : ['#ffd23d', '#ff8a1f', '#ff3d2e'];
  return (
    <svg className="fire" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <defs><linearGradient id={id} x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor={c} /><stop offset=".55" stopColor={b} /><stop offset="1" stopColor={a} /></linearGradient></defs>
      <path fill={`url(#${id})`} d="M12.6 2.2c.4 2.7-.8 4.4-2.2 6-1.3 1.5-2.7 3.1-2.7 5.5 0 1.3.5 2.4 1.3 3.2-.2-1.9.8-3.1 1.9-4.2.9 1.8 3.6 3.3 3.6 6.1 0 1.2-.4 2.1-1 2.8 2.6-.7 4.5-3 4.5-5.9 0-3.2-1.6-5.2-3-7.1-1-1.4-1.9-2.8-2.4-4.4z" />
      <path fill={cold ? '#d9f1ff' : '#fff3b0'} opacity=".9" d="M12 21.3c-1.7 0-3-1.2-3-2.8 0-1.6 1.1-2.4 2-3.4.3 1.2 1.9 1.7 1.9 3.3 0 .6-.2 1.1-.5 1.5.5-.1.8-.1 1.2-.4-.1 1.1-.7 1.8-1.6 1.8z" />
    </svg>
  );
}

// Round camera badge for the photo streak: the ring + count fade out as the streak is about to be lost / has been lost.
export function PhotoStreakBadge({ p, size = 'sm', friendName = 'your friend' }) {
  if (!p || !p.visible) return null;
  const label = p.fade === 2 ? `Photo streak of ${p.count} days lost` : `${p.count} day photo streak${p.fade === 1 ? ', fading, send a photo to keep it' : ''} with ${friendName}`;
  return (
    <span className={`ph-badge ${size} fade-${p.fade}`} role="img" aria-label={label} title={label}>
      <span className="ph-ring" aria-hidden><Camera size={size === 'sm' ? 10 : 14} strokeWidth={2.4} /></span><b>{p.count}</b>
    </span>
  );
}

// Badges beside a friend: chat streak flame (orange, or blue with "days without talk") + photo streak camera.
export function StreakBadge({ s, size = 'sm' }) {
  if (!s || s.blocked) return null;
  const chatLive = s.count >= 1;
  const showCold = !chatLive && s.cold && s.coldDays >= 1;
  const photo = s.photo?.visible ? <PhotoStreakBadge p={s.photo} size={size} friendName={s.friend?.name} /> : null;
  if (!chatLive && !showCold && !photo) return null;
  let chat = null;
  if (chatLive) {
    const risk = s.status === 'at_risk';
    const waiting = !s.doneToday && !s.them;
    const label = `${s.count} day streak${risk ? ', at risk' : ''}${waiting ? `, waiting for ${s.friend.name} today` : ''}`;
    chat = (
      <span className={`st-badge ${size} ${risk ? 'risk' : ''}`} role="img" aria-label={label}>
        <Flame size={size === 'sm' ? 16 : 22} /><b>{s.count}</b>
        {risk && <Hourglass size={size === 'sm' ? 12 : 15} aria-hidden />}
        {waiting && !risk && <i className="wait" aria-hidden />}
      </span>
    );
  } else if (showCold) {
    const label = `Streak ended. ${s.coldDays} ${s.coldDays === 1 ? 'day' : 'days'} without talking to ${s.friend?.name || 'your friend'}`;
    chat = (
      <span className={`st-badge cold ${size}`} role="img" aria-label={label} title={label}>
        <Flame cold size={size === 'sm' ? 16 : 22} /><b>{s.coldDays}</b>
      </span>
    );
  }
  return <span className="st-badges">{chat}{photo}</span>;
}

const Who = ({ name, done }) => (
  <span className={`st-who ${done ? 'done' : ''}`} aria-label={`${name}: ${done ? 'done for today' : 'not yet today'}`}>
    <span className="tick">{done ? <Check size={12} strokeWidth={3} /> : null}</span>{name}
  </span>
);

// Compact status under the chat header
export function StreakBar({ s, onMessage, onPhoto }) {
  if (!s || s.blocked) return null;
  const active = s.count > 0;
  if (!active && s.status !== 'expired' && !s.photo?.visible) return null; // nothing to show until a streak exists (no pressure)
  const risk = s.status === 'at_risk';
  return (
    <section className={`st-bar ${risk ? 'risk' : ''}`} aria-label="Streak status">
      <div className="st-top">
        <span className="st-flame" aria-hidden>{risk ? '⏳' : <Flame cold={!active && s.cold} size={30} />}</span>
        <div className="st-info">
          <b>{active ? `${s.count}-day streak` : s.cold ? `${s.coldDays} ${s.coldDays === 1 ? 'day' : 'days'} without talking` : 'Streak paused'}</b>
          <small>{risk && s.msLeft != null ? `${fmtLeft(s.msLeft)}. ${s.message}` : s.message}{s.photo?.visible ? ` · 📷 ${s.photo.count}-day photo streak${s.photo.fade ? ' is fading, send a photo' : ''}` : ''}</small>
        </div>
        <div className="st-who-row"><Who name="You" done={s.me || s.doneToday} /><Who name={s.friend.name} done={s.them || s.doneToday} /></div>
      </div>
      {active && !s.doneToday && (
        <div className="st-actions">
          {!s.me && <button onClick={onMessage}><MessageCircle size={15} />Send a message</button>}
          {!s.me && <button onClick={onPhoto}><Camera size={15} />Send a photo</button>}
          {s.me && !s.them && <small>Waiting for {s.friend.name} today. No rush.</small>}
        </div>
      )}
    </section>
  );
}

// Shareable milestone card, drawn locally (nothing is uploaded)
export async function shareMilestoneCard({ days, friendName }) {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 1350); g.addColorStop(0, '#ff8a3d'); g.addColorStop(1, '#ff3d6e'); x.fillStyle = g; x.fillRect(0, 0, 1080, 1350);
  x.textAlign = 'center'; x.fillStyle = '#fff';
  x.font = '300px serif'; x.fillText('🔥', 540, 470);
  x.font = '800 260px Poppins, system-ui, sans-serif'; x.fillText(String(days), 540, 780);
  x.font = '600 64px Poppins, system-ui, sans-serif'; x.fillText(`days with ${friendName}`, 540, 880);
  const [b, e] = BADGES[days] || ['Streak', '🔥'];
  x.font = '700 56px Poppins, system-ui, sans-serif'; x.fillText(`${e} ${b} badge`, 540, 1010);
  x.font = '500 40px Poppins, system-ui, sans-serif'; x.globalAlpha = .85; x.fillText('Send ME U', 540, 1250);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  const file = new File([blob], `streak-${days}.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: `${days}-day streak` }); return 'shared'; } catch { return 'cancelled'; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); return 'saved';
}

const CONFETTI = ['🔥', '✨', '💛', '🧡', '🎉', '⭐'];
// Full-screen celebration for a new streak or a milestone
export function Celebration({ event, friendName, onClose, onShare }) {
  useEffect(() => { const t = setTimeout(onClose, event.milestone ? 9000 : 3200); return () => clearTimeout(t); }, [event, onClose]);
  const [name, emoji] = event.milestone ? BADGES[event.count] || ['Streak', '🔥'] : [null, '🔥'];
  const [pieces] = useState(() => Array.from({ length: 18 }, (_, i) => ({ i, left: Math.random() * 100, delay: Math.random() * 0.8, dur: 2.2 + Math.random() * 1.6, e: CONFETTI[i % CONFETTI.length] })));
  return (
    <div className="st-celebrate" role="dialog" aria-modal="true" aria-label="Streak celebration" onClick={onClose}>
      {pieces.map((p) => <span key={p.i} className="st-conf" aria-hidden style={{ left: `${p.left}%`, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s` }}>{p.e}</span>)}
      <div className="st-card" onClick={(e) => e.stopPropagation()}>
        <button className="icon-btn st-x" aria-label="Close" onClick={onClose}><X size={20} /></button>
        <div className="st-bigfire" aria-hidden>{event.recovered ? '🔥' : emoji}</div>
        <h2>{event.recovered ? 'Streak recovered' : event.milestone ? `${event.count} days together` : event.count === 1 ? 'Streak started' : `${event.count}-day streak`}</h2>
        {event.milestone && <p className="st-badge-name"><span>{emoji}</span> {name} badge unlocked</p>}
        <p className="muted">{event.recovered ? `Back on track with ${friendName}.` : event.milestone ? `You and ${friendName} keep showing up for each other.` : `You and ${friendName} both showed up today.`}</p>
        {event.milestone && <button className="btn-sm st-share" onClick={onShare}><Share2 size={15} /> Share milestone card</button>}
      </div>
    </div>
  );
}
