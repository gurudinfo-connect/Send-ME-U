import { useEffect, useState } from 'react';
import { Hourglass, Check, Share2, X, MessageCircle, Camera } from 'lucide-react';
import { fmtLeft } from '../services/streakService';

export const BADGES = {
  3: ['Spark', '✨'], 7: ['Flame', '🔥'], 14: ['Bonfire', '🪵'], 30: ['Blaze', '☄️'], 50: ['Inferno', '🌋'], 100: ['Legend', '👑'], 365: ['Eternal', '💫'],
};

// Real 🔥 emoji for the chat streak. Cold (the streak ended and nobody has talked since) is the same flame tinted blue.
export function Flame({ cold = false, size = 16 }) {
  return <span className={`fire emo ${cold ? 'cold-fire' : ''}`} style={{ fontSize: size, width: size, height: size }} aria-hidden="true">🔥</span>;
}

// Photo streak badge: a filled circle with a black outlined camera. Orange = active (both keep sending photos),
// blue = inactive (the streak is fading / lost, or only the chat streak is going). Same rule as the flame: orange / blue.
export function PhotoStreakBadge({ p, size = 'sm', friendName = 'your friend' }) {
  if (!p || !p.visible) return null;
  const active = p.fade === 0 && p.count > 0;
  const label = p.count === 0 ? `No photo streak with ${friendName}. Send a photo to start one`
    : p.fade === 2 ? `Photo streak of ${p.count} days lost`
    : `${p.count} day photo streak${p.fade === 1 ? ', inactive, send a photo to keep it' : ''} with ${friendName}`;
  return (
    <span className={`ph-badge ${size} ${active ? 'active' : 'inactive'} fade-${p.fade}`} role="img" aria-label={label} title={label}>
      <span className="ph-circle" aria-hidden><Camera size={size === 'sm' ? 12 : 17} strokeWidth={2.2} color="#111" /></span>
      {p.count > 0 && <b>{p.count}</b>}
    </span>
  );
}

// Badges beside a friend: chat streak flame (orange, or blue with "days without talk") + photo streak camera.
export function StreakBadge({ s, size = 'sm' }) {
  if (!s || s.blocked) return null;
  const chatLive = s.count >= 1;
  const showCold = !chatLive && s.cold && s.coldDays >= 1;
  const photoLive = !!s.photo?.visible && s.photo.fade === 0 && s.photo.count > 0;
  // the two streaks are shown as a pair: when one is going and the other is not, the other shows in blue (inactive)
  const photo = s.photo?.visible
    ? <PhotoStreakBadge p={s.photo} size={size} friendName={s.friend?.name} />
    : chatLive ? <PhotoStreakBadge p={{ visible: true, count: 0, fade: 1 }} size={size} friendName={s.friend?.name} /> : null;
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
  } else if (photoLive) {
    chat = (
      <span className={`st-badge cold ${size}`} role="img" aria-label="No chat streak right now" title="No chat streak right now">
        <Flame cold size={size === 'sm' ? 16 : 22} />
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

// The streak banner is not a permanent bar: it pops in when a streak strikes (started / +1 / milestone / recovered),
// stays a few seconds, then bursts into pieces and is gone. `strike` is any new object each time a streak happens.
const SHARD_COLORS = ['#ff8a3d', '#ff4d6d', '#ffc23d', '#ff6a00', '#ffd76a'];
export function StreakToast({ s, strike, onMessage, onPhoto, showMs = 5000 }) {
  const [phase, setPhase] = useState('off'); // off | in | out
  const [shards] = useState(() => Array.from({ length: 22 }, (_, i) => {
    const a = (i / 22) * Math.PI * 2 + Math.random() * 0.5; const r = 80 + Math.random() * 130;
    return { i, dx: Math.round(Math.cos(a) * r * 1.5), dy: Math.round(Math.sin(a) * r * 0.9), rot: Math.round(Math.random() * 600 - 300), size: 7 + Math.round(Math.random() * 11), c: SHARD_COLORS[i % SHARD_COLORS.length], spark: i % 6 === 0 };
  }));
  useEffect(() => {
    if (!strike) return undefined;
    setPhase('in');
    const a = setTimeout(() => setPhase('out'), showMs);
    const b = setTimeout(() => setPhase('off'), showMs + 1000);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [strike, showMs]);
  if (phase === 'off' || !s) return null;
  return (
    <div className={`st-toast ${phase}`} aria-live="polite">
      <div className="st-toast-body"><StreakBar s={s} onMessage={onMessage} onPhoto={onPhoto} /></div>
      {phase === 'out' && (
        <div className="st-shards" aria-hidden>
          <i className="st-ripple" />
          {shards.map((p) => (
            <span key={p.i} style={{ '--dx': `${p.dx}px`, '--dy': `${p.dy}px`, '--rot': `${p.rot}deg`, width: p.spark ? 'auto' : p.size, height: p.spark ? 'auto' : p.size * 0.7, background: p.spark ? 'none' : p.c, fontSize: 16 }}>{p.spark ? '🔥' : ''}</span>
          ))}
        </div>
      )}
    </div>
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
