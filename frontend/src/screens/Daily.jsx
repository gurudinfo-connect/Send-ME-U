import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Eye, Camera, Pencil, ArrowRight, Image as Img, Link2, CircleHelp, Search } from 'lucide-react';
import { BrandBar, DropMenu, PageTitle, ListSkeleton, ErrorState, useAsync } from '../components/ui';
import { api } from '../services/api';
import { useUI } from '../store';
import { StoryMedia } from '../stories/StoryMedia';
import Channel3DIcon from '../components/Channel3DIcons';

const PV = { image: Img, link: Link2, poll: CircleHelp };

// Only the four official default channels appear first. User-created channels remain accessible.
const FEATURED_CHANNELS = ['Daily Smiles', 'Hiring', 'Classical Dance', 'Singing'];
const REMOVED_DEFAULTS = new Set(['Action', 'Drama', 'Direction']);
const shownChannelName = (name) => name === 'Campus Hiring Alerts' ? 'Hiring' : name;


// Daily tab — stories from your connections + channels you follow
export default function Daily() {
  const nav = useNavigate();
  const notify = useUI((s) => s.notify);
  const stories = useAsync(() => api.stories(), []);
  const channels = useAsync(() => api.channels(), []);
  const [menu, setMenu] = useState(false);
  const [exploring, setExploring] = useState(false);
  const [channelQuery, setChannelQuery] = useState('');
  // Refresh on return from channel creation or upload; do not rely on the stale shared cache.
  useEffect(() => { channels.reload(); }, []);

  const menuItems = [
    { key: 'channel', label: 'Create channel', onSelect: () => nav('/channels/new') },
    { key: 'status', label: 'Status privacy', onSelect: () => nav('/settings/status-privacy') },
    { key: 'starred', label: 'Starred', onSelect: () => nav('/starred') },
    { key: 'ads', label: 'Ad preferences', onSelect: () => nav('/settings/ads') },
  ];
  const mine = (stories.data || []).find((s) => s.mine);
  const others = (stories.data || []).filter((s) => !s.mine);
  // Tolerate an older backend response until the database seed has run.
  const visibleChannels = (channels.data || [])
    .filter((c) => c.category !== 'Archived' && !REMOVED_DEFAULTS.has(c.name))
    .sort((a, b) => {
      const ai = FEATURED_CHANNELS.indexOf(shownChannelName(a.name));
      const bi = FEATURED_CHANNELS.indexOf(shownChannelName(b.name));
      return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
    });

  const displayedChannels = visibleChannels.filter((c) => !exploring || (c.name + ' ' + (c.about || '')).toLowerCase().includes(channelQuery.trim().toLowerCase()));

  return (
    <div className="screen">
      <BrandBar onSearch={() => notify('Search is coming soon')} onMore={() => setMenu((m) => !m)} moreOpen={menu} moreMenu={<DropMenu open={menu} onClose={() => setMenu(false)} items={menuItems} label="Daily menu" />} />
      <div className="scroll" style={{ padding: '0 0 120px' }}>
        <PageTitle title="Daily" sub="Stories & Updates from your connections" />

        {(() => {
          // my own uploaded stories (the built-in demo item doesn't count)
          const own = (mine?.items || []).filter((i) => !i.seed);
          const latest = own[own.length - 1];
          const open = () => nav(latest ? `/stories?u=${encodeURIComponent(mine.id)}&new=1` : '/stories/new');
          return (
            <div className={`my-story ${latest ? 'has' : ''}`} role="button" tabIndex={0} onClick={open} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), open())}
              aria-label={latest ? 'View my story' : 'Add to My Story'}>
              {latest
                ? <span className="ms-thumb"><StoryMedia item={{ ...latest, transform: { rot: latest.transform?.rot || 0, flip: latest.transform?.flip, fit: 'cover' } }} /></span>
                : mine?.cover && <img src={mine.cover} alt="" />}
              <span className="txt">
                <b>My Story</b>
                {latest
                  ? <span><Eye size={13} style={{ verticalAlign: '-2px' }} /> {own.length} {own.length === 1 ? 'update' : 'updates'} · {latest.ago}<br />Tap to view</span>
                  : <span>Add a story, share a moment with your connections</span>}
              </span>
              <button className="plus" aria-label="Add to my story" onClick={(e) => { e.stopPropagation(); nav('/stories/new'); }}><Plus size={30} /></button>
            </div>
          );
        })()}

        <div className="dstories" aria-label="Stories">
          {stories.loading && <ListSkeleton n={1} />}
          {others.map((s) => (
            <button key={s.id} className="dcard" onClick={() => nav(`/stories?u=${s.id}`)} aria-label={`Open ${s.name}'s story`}>
              <img className="bg" src={s.bg} alt="" />
              <span className="shade" />
              <span className="ring"><img src={s.avatar} alt="" /></span>
              <span className="lb">{s.name}</span>
            </button>
          ))}
        </div>
        {stories.error && <ErrorState message={stories.error} onRetry={stories.reload} />}

        <div className="sec-head">
          <div><h2>Channels</h2><p>Follow updates, news &amp; more</p></div>
          <button className="pill-cta" onClick={() => { setExploring((value) => !value); setChannelQuery(''); }} aria-expanded={exploring}>{exploring ? 'Close' : 'Explore'} <ArrowRight size={17} /></button>
        </div>
        {exploring && <div style={{padding:'0 15px 12px'}}><label className="input" style={{display:'flex',gap:8,alignItems:'center'}}><Search size={18}/><input aria-label="Search channels" placeholder="Find a channel" value={channelQuery} onChange={e => setChannelQuery(e.target.value)}/></label></div>}
        {channels.loading && <div style={{ padding: '0 14px' }}><ListSkeleton n={3} /></div>}
        {channels.error && <ErrorState message={channels.error} onRetry={channels.reload} />}
        {!channels.loading && !channels.error && visibleChannels.length === 0 && <div className="channel-empty-state"><p>No channels are available yet.</p><button type="button" onClick={() => channels.reload()}>Refresh channels</button><button type="button" onClick={() => nav('/channels/new')}>Create channel</button></div>}
        {!channels.loading && !channels.error && exploring && visibleChannels.length > 0 && displayedChannels.length === 0 && <p style={{padding:'0 18px'}}>No channels match your search.</p>}
        {displayedChannels.map((c) => {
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
              <span className="rt"><span>{c.time}</span>{c.unread > 0 && <span className="ub">{c.unread}</span>}</span>
            </button>
          );
        })}
      </div>
      <div className="fab-stack">
        <button className="fab-mini glass" aria-label="Write a post" onClick={() => nav('/stories/new')}><Pencil size={22} /></button>
        <button className="fab-main" aria-label="New story" onClick={() => nav('/stories/new')}><Camera size={28} /><i>+</i></button>
      </div>
    </div>
  );
}
