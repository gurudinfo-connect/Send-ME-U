import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, EyeOff, X, Camera, Pencil, ArrowRight, Image as Img, Link2, CircleHelp, Search } from 'lucide-react';
import { BrandBar, DropMenu, PageTitle, ListSkeleton, ErrorState, useAsync } from '../components/ui';
import { api } from '../services/api';
import { useAuth, useUI } from '../store';
import { getHidden, setHidden, ownerOf } from '../stories/hidden';
import Channel3DIcon from '../components/Channel3DIcons';
import { timeAgo } from '../profile/relations';

const PV = { image: Img, link: Link2, poll: CircleHelp };

// Only the four official default channels appear first. User-created channels remain accessible.
const FEATURED_CHANNELS = ['Kids Only', 'Dance', 'Singing', 'Movies', 'Cooking', 'Science', 'Life Skills', 'International Politics', 'Hiring', 'Explore'];
const REMOVED_DEFAULTS = new Set(['Action', 'Drama', 'Direction', 'Daily Smiles']);
const shownChannelName = (name) => ({ 'Campus Hiring Alerts': 'Hiring', 'Classical Dance': 'Dance' })[name] || name;
// The API sends an ISO timestamp (lastPostAt); show it as "2d ago". Non-ISO demo strings are shown as they are.
const channelTime = (t) => (t && /^\d{4}-\d{2}-\d{2}T/.test(String(t)) && !Number.isNaN(new Date(t).getTime())) ? timeAgo(t) : (t || '');


// Daily tab — stories from your connections + channels you follow
export default function Daily() {
  const nav = useNavigate();
  const notify = useUI((s) => s.notify);
  const myPhoto = useAuth((s) => s.user?.avatar); // the same photo as the You tab, always current
  const stories = useAsync(() => api.stories(), []);
  const channels = useAsync(() => api.channels(), []);
  const [menu, setMenu] = useState(false);
  const menuItems = [
    { key: 'channel', label: 'Create channel', onSelect: () => nav('/channels/new') },
    { key: 'status', label: 'Status privacy', onSelect: () => nav('/settings/status-privacy') },
    { key: 'starred', label: 'Starred', onSelect: () => nav('/starred') },
    { key: 'ads', label: 'Ad preferences', onSelect: () => nav('/settings/ads') },
  ];
  const mine = (stories.data || []).find((s) => s.mine);
  const others = (stories.data || []).filter((s) => !s.mine);
  const [hiddenIds, setHiddenIds] = useState(getHidden);
  const [sheet, setSheet] = useState(false);
  const isSeen = (s) => !!s.seen || (s.items?.length > 0 && s.items.every((i) => i.seen));
  // unseen first, watched ones move to the end (the sort keeps newest-first order inside each group)
  const shown = others.filter((s) => !hiddenIds.includes(ownerOf(s))).sort((a, b) => isSeen(a) - isSeen(b));
  const tucked = others.filter((s) => hiddenIds.includes(ownerOf(s)));
  const open = (s) => nav(`/stories?u=${encodeURIComponent(s.id)}`);
  // my own uploaded stories (the built-in demo item doesn't count)
  const own = (mine?.items || []).filter((i) => !i.seed);
  const latest = own[own.length - 1];
  const openMine = () => nav(latest ? `/stories?u=${encodeURIComponent(mine.id)}&new=1` : '/stories/new');
  // Tolerate an older backend response until the database seed has run.
  const visibleChannels = (channels.data || [])
    .filter((c) => c.category !== 'Archived' && !REMOVED_DEFAULTS.has(c.name))
    .sort((a, b) => {
      const ai = FEATURED_CHANNELS.indexOf(shownChannelName(a.name));
      const bi = FEATURED_CHANNELS.indexOf(shownChannelName(b.name));
      return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
    });

  return (
    <div className="screen">
      <BrandBar onSearch={() => notify('Search is coming soon')} onMore={() => setMenu((m) => !m)} moreOpen={menu} moreMenu={<DropMenu open={menu} onClose={() => setMenu(false)} items={menuItems} label="Daily menu" />} />
      <div className="scroll" style={{ padding: '0 0 120px' }}>
        <PageTitle title="Daily" sub="Stories & Updates from your connections" />

        <div className="srow" aria-label="Stories">
          <div className={latest ? 'scard mine filled' : 'scard mine'} role="button" tabIndex={0} onClick={openMine} aria-label={latest ? 'View my story' : 'Add to my story'}
            onKeyDown={(e) => e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), openMine())}>
            {/* once something is posted, the latest Vision / Clip fills the whole card */}
            {latest && (latest.type === 'text'
              ? <span className="bg fill-text" style={{ background: latest.bg || '#1236c9' }}>{latest.text}</span>
              : latest.thumb || latest.type !== 'video'
                ? <img className="bg" src={latest.thumb || latest.src} alt="" />
                : <video className="bg" src={`${latest.src}#t=0.1`} preload="metadata" muted playsInline />)}
            {latest && <span className="shade" />}
            <span className="me">
              <span className={latest ? 'av ring' : 'av'}>{(myPhoto || mine?.avatar) && <img src={myPhoto || mine.avatar} alt="" />}</span>
              <button className="add" aria-label="Add to my story" onClick={(e) => { e.stopPropagation(); nav('/stories/new'); }}><Plus size={17} strokeWidth={3} /></button>
            </span>
            <span className="lb">My Story</span>
          </div>
          {stories.loading && <ListSkeleton n={1} />}
          {shown.map((s) => (
            <button key={s.id} className={isSeen(s) ? 'scard seen' : 'scard'} onClick={() => open(s)}
              onContextMenu={(e) => { e.preventDefault(); if (window.confirm(`Hide ${s.name}'s stories?`)) setHiddenIds(setHidden(ownerOf(s), true)); }}
              aria-label={`Open ${s.name}'s story${isSeen(s) ? ', seen' : ''}`}>
              {s.bg && <img className="bg" src={s.bg} alt="" />}
              <span className="shade" />
              <span className="av ring"><img src={s.avatar} alt="" /></span>
              <span className="lb">{s.name}</span>
            </button>
          ))}
          {tucked.length > 0 && (
            <button className="scard hid" onClick={() => setSheet(true)} aria-label={`Hidden stories, ${tucked.length}`}>
              <EyeOff size={28} />
              <span className="lb">Hidden ({tucked.length})</span>
            </button>
          )}
        </div>
        {sheet && tucked.length > 0 && (
          <div className="story-manage-mask" onClick={() => setSheet(false)}>
            <section className="story-manage-sheet" role="dialog" aria-label="Hidden stories" onClick={(e) => e.stopPropagation()}>
              <div className="story-manage-title"><strong>Hidden stories</strong><button aria-label="Close" onClick={() => setSheet(false)}><X size={22} /></button></div>
              <div className="story-manage-list">
                {tucked.map((s) => (
                  <div className="story-manage-person" key={s.id}>
                    <img src={s.avatar} alt="" /><span style={{ flex: 1 }}>{s.name}</span>
                    <button className="hid-btn" onClick={() => open(s)}>View</button>
                    <button className="hid-btn" onClick={() => setHiddenIds(setHidden(ownerOf(s), false))}>Unhide</button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
        {stories.error && <ErrorState message={stories.error} onRetry={stories.reload} />}

        <div className="sec-head">
          <div><h2>Channels</h2><p>Follow updates, news &amp; more</p></div>
          <button className="pill-cta" onClick={() => notify('Channel directory is coming soon')}>Explore <ArrowRight size={17} /></button>
        </div>
        {channels.loading && <div style={{ padding: '0 14px' }}><ListSkeleton n={3} /></div>}
        {channels.error && <ErrorState message={channels.error} onRetry={channels.reload} />}
        {visibleChannels.map((c) => {
          const displayName = shownChannelName(c.name);
          const isFeatured = FEATURED_CHANNELS.includes(displayName);
          const I = PV[c.icon];
          return (
            <button key={c.id} className="chan glass" onClick={() => nav(`/channels/${c.id}`)}>
              {isFeatured
                ? <Channel3DIcon name={displayName} />
                : c.logo ? <img className="logo" src={c.logo} alt="" />
                : <span className="logo" style={{ display: 'grid', placeItems: 'center', fontSize: 24 }}>🎬</span>}
              <span className="meta">
                <span className="nm" style={{ display: 'block' }}>{displayName}</span>
                <span className="cpv">{I && <I size={16} />}{c.last}</span>
              </span>
              <span className="rt"><span>{channelTime(c.time)}</span>{c.unread > 0 && <span className="ub">{c.unread}</span>}</span>
            </button>
          );
        })}
      </div>
      <div className="fab-stack">
        <button className="fab-mini glass" aria-label="Write a post" onClick={() => nav('/stories/new', { state: { mode: 'text' } })}><Pencil size={22} /></button>
        <button className="fab-main" aria-label="New story" onClick={() => nav('/stories/new', { state: { mode: 'photo' } })}><Camera size={28} /><i>+</i></button>
      </div>
    </div>
  );
}
