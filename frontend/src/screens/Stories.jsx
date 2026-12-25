import { useAuth } from '../store';
import { useEffect, useRef, useState } from 'react';
import { TaggedButton } from '../components/Tagged';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { MoreVertical, Trash2, Archive, EyeOff, UsersRound, Plus, ChevronUp, Eye, Heart, Music, Send, Volume2, VolumeX, X } from 'lucide-react';
import { Avatar, AppHeader, Button, ErrorState, ListSkeleton, useAsync, clearAsyncCache } from '../components/ui';
import { api, errMsg } from '../services/api';
import { useUI } from '../store';
import { getHidden, setHidden, ownerOf } from '../stories/hidden';
import { StoryMedia, StoryOverlay } from '../stories/StoryMedia';

const DURATION = 5000;
const HEART_COLORS = ['#ff3b5c', '#ff8a00', '#ff86b8', '#ff5d8f', '#ffd166', '#ffffff'];
const HEART_PATH = 'M12 21s-7.5-4.6-9.6-9.3C.9 8.2 3 4.5 6.6 4.5c2 0 3.5 1 5.4 3 1.9-2 3.4-3 5.4-3 3.6 0 5.7 3.7 4.2 7.2C19.500 16.400 12 21 12 21z';

// Floating hearts that rise from the like button; each one removes itself when its animation ends.
function HeartBurst({ bursts, onDone }) {
  return (
    <div className="love-burst" aria-hidden>
      {bursts.map((b) => (
        <span key={b.id} className={b.big ? 'lh big' : 'lh'} onAnimationEnd={() => onDone(b.id)}
          style={{ '--x': `${b.x}px`, '--s': `${b.size}px`, '--d': `${b.dur}ms`, '--r': `${b.rot}deg`, '--sway': `${b.sway}px`, animationDelay: `${b.delay}ms` }}>
          <svg viewBox="0 0 24 24" width="100%" height="100%"><path d={HEART_PATH} fill={b.color} /></svg>
        </span>
      ))}
    </div>
  );
}
const rnd = (a, b) => a + Math.random() * (b - a);
const makeBurst = (n = 16) => [
  { id: `${Date.now()}-big`, big: true, x: 0, size: 120, dur: 900, rot: 0, sway: 0, delay: 0, color: '#ff3b5c' },
  ...Array.from({ length: n }, (_, k) => ({ id: `${Date.now()}-${k}-${Math.random()}`, x: rnd(-70, 20), size: rnd(18, 42), dur: rnd(1500, 2600), rot: rnd(-35, 35), sway: rnd(-60, 60), delay: k * 55, color: HEART_COLORS[Math.floor(Math.random() * HEART_COLORS.length)] })),
];

// Bottom sheet for my own story: who saw it, who liked it, who replied
function ViewersSheet({ item, onClose }) {
  const viewers = useAsync(() => api.storyViewers(item.id), [item.id]);
  const nav = useNavigate();
  const [tab, setTab] = useState('likes');
  const all = viewers.data || [];
  const likes = all.filter((v) => v.liked);
  const rows = tab === 'likes' ? likes : tab === 'replies' ? all.filter((v) => v.reply) : all;
  return (
    <div className="sv-scrim" onPointerDown={(e) => e.stopPropagation()} onClick={onClose}>
      <div className="sv-sheet" role="dialog" aria-label="Story viewers" onClick={(e) => e.stopPropagation()}>
        <div className="sv-grab" />
        <div className="sv-head">
          <b>Story activity</b>
          <button className="icon-btn" aria-label="Close" onClick={onClose}><X size={20} /></button>
        </div>
        <div className="sv-tabs" role="tablist">
          {[['likes', `Likes ${likes.length}`], ['replies', `Replies ${all.filter((v) => v.reply).length}`], ['views', `Views ${all.length}`]].map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
          ))}
        </div>
        <div className="sv-list">
          {viewers.loading && <ListSkeleton n={3} />}
          {!viewers.loading && !rows.length && <p className="muted center" style={{ padding: 24 }}>{tab === 'likes' ? 'No likes yet' : tab === 'replies' ? 'No replies yet' : 'No views yet'}</p>}
          {rows.map((v) => (
            <div key={v.userId} className="sv-row">
              <Avatar src={v.avatar} size={44} />
              <div className="sv-who">
                <b>{v.name}</b>
                <small>{tab === 'replies' && v.reply ? v.reply : v.ago}</small>
              </div>
              {v.liked && <span className="sv-heart" aria-label="Liked"><Heart size={18} fill="#ff3b5c" color="#ff3b5c" /></span>}
              {v.reaction && !v.liked && <span>{v.reaction}</span>}
              {(v.reply || v.liked) && v.chatId && <button className="sv-msg" aria-label={`Open chat with ${v.name}`} onClick={() => nav(`/chats/${v.chatId}`)}><Send size={16} /></button>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Stories() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const notify = useUI((s) => s.notify);
  const myPhoto = useAuth((s) => s.user?.avatar);
  const stories = useAsync(() => api.stories(), []);
  const [si, setSi] = useState(0);
  const [ii, setIi] = useState(0);
  const [liked, setLiked] = useState({});
  const [reply, setReply] = useState('');
  const [replying, setReplying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [tick, setTick] = useState(0);
  const [muted, setMuted] = useState(false);
  const [bursts, setBursts] = useState([]);
  const [viewersOpen, setViewersOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [manageMode, setManageMode] = useState('actions');
  const [settings, setSettings] = useState({ hiddenIds: [], closeFriendsIds: [] });
  const [people, setPeople] = useState([]);
  const [archived, setArchived] = useState([]);
  const [manageBusy, setManageBusy] = useState(false);
  const swipe = useRef(null);
  const audioEl = useRef(null);
  const voiceEl = useRef(null); // voice note the viewer tapped to hear
  const initial = useRef(false);

  const [hiddenIds] = useState(getHidden);
  // Hidden people are skipped, unless I opened one of them from the Hidden list (then only theirs play).
  const all = stories.data || [];
  const picked = all.find((s) => s.id === params.get('u'));
  const viewingHidden = !!picked && hiddenIds.includes(ownerOf(picked));
  const myId = useAuth((s) => s.user?.id);
  const onlyMine = !!picked?.mine || params.get('u') === `s-${myId}`; // opened from My Story: nobody else's stories play or show
  const list = all.filter((s) => (onlyMine ? s.mine : viewingHidden ? s.id === picked.id : s.mine || !hiddenIds.includes(ownerOf(s))));
  useEffect(() => {
    if (initial.current || !list.length) return;
    const i = list.findIndex((s) => s.id === params.get('u')); if (i >= 0) { setSi(i); if (params.get('new')) setIi(list[i].items.length - 1); } initial.current = true;
  }, [list, params]);

  const story = list[si]; const item = story?.items?.[ii];
  useEffect(() => {
    if (!story) return;
    if (ii >= (story.items?.length || 0) && (story.items?.length || 0) > 0) setIi(story.items.length - 1);
    if (si >= list.length && list.length) { setSi(0); setIi(0); }
  }, [si, ii, list, story]);
  const openManagement = async () => {
    setManageOpen(true); setManageMode('actions'); setPaused(true);
    try {
      const [prefs, found] = await Promise.all([api.storySettings(), api.people({})]);
      setSettings({ hiddenIds: prefs.hiddenIds || [], closeFriendsIds: prefs.closeFriendsIds || [] });
      setPeople(Array.isArray(found) ? found : found?.items || []);
    } catch (e) { notify(errMsg(e)); }
  };
  const closeManagement = () => { setManageOpen(false); setPaused(false); };
  const changeStory = async (kind) => {
    if (!item || manageBusy) return;
    if (kind === 'delete' && !window.confirm('Permanently delete this story?')) return;
    setManageBusy(true);
    try {
      if (kind === 'archive') await api.archiveStory(item.id);
      else await api.deleteStory(item.id);
      clearAsyncCache();
      closeManagement();
      const updated = await api.stories();
      stories.setData(updated);
      setIi(0); setSi(0); setTick(t => t + 1);
      notify(kind === 'archive' ? 'Story archived' : 'Story deleted');
    } catch (e) { notify(errMsg(e)); } finally { setManageBusy(false); }
  };
  const saveAudience = async () => {
    setManageBusy(true);
    try { setSettings(await api.saveStorySettings(settings)); clearAsyncCache(); closeManagement(); notify('Story privacy updated'); }
    catch (e) { notify(errMsg(e)); } finally { setManageBusy(false); }
  };
  const openArchive = async () => {
    setManageMode('archive');
    try { setArchived(await api.archivedStories()); } catch (e) { notify(errMsg(e)); }
  };
  const [viewerCount, setViewerCount] = useState({});
  useEffect(() => {
    if (!story?.mine || !item) return;
    let on = true; api.storyViewers(item.id).then((v) => on && setViewerCount((c) => ({ ...c, [item.id]: v.length }))).catch(() => {});
    return () => { on = false; };
  }, [story?.mine, item?.id, viewersOpen]); // eslint-disable-line
  // watching someone's story marks it seen on the server; when the viewer closes, cached lists are dropped so the ring on chats/profile refreshes faded
  const watched = useRef(false);
  useEffect(() => {
    if (!item || story?.mine) return;
    watched.current = true;
    api.viewStory(item.id).catch(() => {});
  }, [item?.id, story?.mine]); // eslint-disable-line
  useEffect(() => () => { if (watched.current) clearAsyncCache(); }, []); // eslint-disable-line
  // music attached to the story plays while it is on screen
  useEffect(() => {
    const au = item?.audio; if (!au || au.kind === 'voice') return; // voice notes play only when tapped
    const a = new Audio(au.src); a.loop = true; a.currentTime = au.start || 0; a.muted = muted;
    a.play().catch(() => {}); audioEl.current = a;
    return () => { a.pause(); audioEl.current = null; };
  }, [item?.id]); // eslint-disable-line
  // tap a voice note sticker: play it, tap again to stop (one at a time, stopped when the story changes)
  useEffect(() => () => { voiceEl.current?.pause(); voiceEl.current = null; }, [item?.id]);
  const voicePlay = (it) => {
    const cur = voiceEl.current; const same = cur && cur.dataset.src === it.audio.src;
    if (cur) { cur.pause(); voiceEl.current = null; if (same) return; }
    const a = new Audio(it.audio.src); a.dataset.src = it.audio.src; a.onended = () => { if (voiceEl.current === a) voiceEl.current = null; };
    a.play().catch(() => {}); voiceEl.current = a;
  };
  useEffect(() => { const a = audioEl.current; if (!a) return; a.muted = muted; if (paused || replying || viewersOpen) a.pause(); else a.play().catch(() => {}); }, [muted, paused, replying, viewersOpen]);
  // a story whose file can no longer be loaded is removed from the list (the server retires it too) instead of showing a black screen
  const dropBroken = (id) => {
    const cleaned = list.map((g) => ({ ...g, items: g.items.filter((m) => m.id !== id) })).filter((g) => g.mine || g.items.length);
    stories.setData(cleaned); clearAsyncCache(); setTick((t) => t + 1);
    api.stories().then((fresh) => stories.setData(fresh)).catch(() => {});
  };
  const next = () => {
    if (!story) return;
    if (ii < story.items.length - 1) { setIi(ii + 1); setTick((t) => t + 1); }
    else if (si < list.length - 1) { setSi(si + 1); setIi(0); setTick((t) => t + 1); }
    else nav(-1);
  };
  const prev = () => { if (ii > 0) setIi(ii - 1); else if (si > 0) { setSi(si - 1); setIi(0); } setTick((t) => t + 1); };
  const jump = (k) => { setSi(k); setIi(0); setTick((t) => t + 1); setReplying(false); setViewersOpen(false); };
  useEffect(() => {
    if (!item || paused || replying || viewersOpen || manageOpen || tagsOpen) return;
    const t = setTimeout(next, DURATION); return () => clearTimeout(t);
  }, [si, ii, paused, replying, viewersOpen, manageOpen, tagsOpen, tick, item]); // eslint-disable-line

  const header = (
    <AppHeader back title="Stories" right={<button className="icon-btn" aria-label="Story options" onClick={openManagement}><MoreVertical size={23} /></button>} />
  );
  if (stories.loading) return <div className="screen">{header}<div className="scroll"><ListSkeleton /></div></div>;
  if (stories.error) return <div className="screen">{header}<ErrorState message={stories.error} onRetry={stories.reload} /></div>;
  if (!story || !item) return <div className="screen">{header}<div className="scroll" style={{ padding: 24, textAlign: 'center' }}><p>No active stories to show.</p><Button onClick={() => nav('/stories/new')}>Add Story</Button></div>{manageOpen && <div className="story-manage-mask" onClick={closeManagement}><div className="story-manage-sheet" onClick={e => e.stopPropagation()}><button onClick={() => nav('/stories/new')}>Add another story</button><button onClick={closeManagement}>Close</button></div></div>}</div>;

  const like = async () => {
    const on = !liked[item.id];
    setLiked((l) => ({ ...l, [item.id]: on }));
    if (!on) { try { await api.unreactStory(item.id); } catch (e) { notify(errMsg(e)); } return; }
    setBursts((b) => [...b, ...makeBurst()]);
    try { await api.reactStory(item.id, '❤️'); } catch (e) { notify(errMsg(e)); }
  };
  const doneBurst = (id) => setBursts((b) => b.filter((x) => x.id !== id));
  // swipe up on my own story = see who viewed / liked it
  const onDown = (e) => { setPaused(true); swipe.current = { y: e.clientY, x: e.clientX }; };
  const onUp = (e) => {
    setPaused(false);
    const st = swipe.current; swipe.current = null;
    if (story.mine && st && st.y - e.clientY > 50 && Math.abs(e.clientX - st.x) < 80) setViewersOpen(true);
  };
  const sendReply = async () => {
    if (!reply.trim()) return;
    try { await api.replyStory(item.id, reply); setReply(''); setReplying(false); notify('Reply sent'); } catch (e) { notify(errMsg(e)); }
  };

  return (
    <div className="screen">
      {header}
      {!onlyMine && (
        <div style={{ padding: '0 16px' }}>
          <div className="story-row" aria-label="Stories">
            {list.map((s, k) => (
              <button key={s.id} className="story-item" onClick={() => jump(k)} aria-label={`Open ${s.name}'s story`} style={{ opacity: k === si ? 1 : .75 }}>
                <Avatar src={s.avatar} size={54} ring />
                <span>{s.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="story-card" onPointerDown={onDown} onPointerUp={onUp} onPointerLeave={() => { setPaused(false); swipe.current = null; }}>
        <StoryMedia key={item.id} item={item} muted={(!!item.audio && item.audio.kind !== 'voice') || muted} alt={`${story.name}'s story`} onError={() => dropBroken(item.id)} />
        <StoryOverlay overlay={item.overlay} onVoice={() => item.audio?.kind === 'voice' && voicePlay(item)} />
        <div className="shade" />
        <div className="story-bars" aria-hidden>
          {story.items.map((m, k) => (
            <i key={m.id} className={k < ii ? 'done' : k === ii ? 'run' : ''}>
              <b
                key={`${si}-${ii}-${tick}`}
                style={k === ii && (paused || replying || viewersOpen) ? { animationPlayState: 'paused' } : undefined}
              />
            </i>
          ))}
        </div>
        {/* Add another story — visible only on your own story */}
          {story.mine && (
            <button
              type="button"
              className="story-add-another"
              aria-label="Add another story"
              title="Add another story"
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                nav('/stories/new');
              }}
            >
              <Plus size={25} strokeWidth={3} />
            </button>
          )}
        {liked[item.id] && <span className="story-love" aria-hidden><Heart size={24} color="#fff" fill="#fff" /></span>}
        <HeartBurst bursts={bursts} onDone={doneBurst} />
        {item.audio && item.audio.kind !== 'voice' && (
          <button className="story-music" onPointerDown={(e) => e.stopPropagation()} onClick={() => setMuted((m) => !m)} aria-label={muted ? 'Unmute music' : 'Mute music'}>
            <Music size={13} /> <span>{item.audio.name}</span> {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>
        )}
        <div className="tg-story"><TaggedButton key={item.id} people={item.tagged} onOpenChange={setTagsOpen} /></div>
        {item.caption && <p className="story-caption">{item.caption}</p>}
        <button className="story-tap" style={{ left: 0 }} aria-label="Previous" onClick={prev} />
        <button className="story-tap" style={{ right: 0 }} aria-label="Next" onClick={next} />

        {replying && (
          <div className="story-reply-bar" onPointerDown={(e) => e.stopPropagation()}>
            <label className="input"><input autoFocus placeholder={`Reply to ${story.name}…`} value={reply} onChange={(e) => setReply(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && sendReply()} /></label>
            <button className="icon-btn" aria-label="Send reply" onClick={sendReply} style={{ color: '#fff' }}><Send size={22} /></button>
          </div>
        )}

        <div className="story-foot" onPointerDown={(e) => e.stopPropagation()}>
          <div className="story-who">
            <Avatar src={(story.mine && myPhoto) || story.avatar} size={40} ring />
            <div><b style={{ fontSize: 15 }}>{story.name}{story.heart && <span style={{ color: '#ff8a00' }}> ❤</span>}</b><small>{item.ago}</small></div>
          </div>
          {story.mine ? (
            <button className="story-seen" aria-label="See who viewed your story" onClick={() => setViewersOpen(true)}>
              <ChevronUp size={18} /><Eye size={18} /> Seen by {(viewerCount[item.id] ?? '')}
            </button>
          ) : (
            <div className="story-acts">
              <button aria-label="Reply to story" onClick={() => setReplying(!replying)} style={{ color: '#fff' }}><Send size={24} /></button>
              <button aria-label="Like story" className={liked[item.id] ? 'like-on' : ''} onClick={like} style={{ color: liked[item.id] ? '#ff8a00' : '#fff' }}><Heart size={26} fill={liked[item.id] ? '#ff8a00' : 'none'} /></button>
            </div>
          )}
        </div>
        {viewersOpen && story.mine && <ViewersSheet item={item} onClose={() => setViewersOpen(false)} />}
      </div>
      {manageOpen && (
        <div className="story-manage-mask" onClick={closeManagement}>
          <section className="story-manage-sheet" role="dialog" aria-modal="true" aria-label="Story management" onClick={e => e.stopPropagation()}>
            <div className="story-manage-title"><strong>{manageMode === 'actions' ? 'Story options' : manageMode === 'archive' ? 'Your archived stories' : manageMode === 'hidden' ? 'Hide story from people' : 'Close Friends'}</strong><button type="button" aria-label="Close" onClick={closeManagement}><X size={22}/></button></div>
            {manageMode === 'actions' && <div className="story-manage-options">
              {story.mine && <>
                <button onClick={() => changeStory('delete')} disabled={manageBusy}><Trash2 size={20}/> Delete current story</button>
                <button onClick={() => changeStory('archive')} disabled={manageBusy}><Archive size={20}/> Archive current story</button>
              </>}
              {!story.mine && <button onClick={() => { setHidden(ownerOf(story), !viewingHidden); notify(viewingHidden ? 'Stories unhidden' : 'Stories hidden'); nav(-1); }}><EyeOff size={20}/> {viewingHidden ? 'Unhide' : 'Hide'} {story.name}'s stories</button>}
              <button onClick={openArchive}><Archive size={20}/> View Archive</button>
              <button onClick={() => setManageMode('hidden')}><EyeOff size={20}/> Hide my story from people</button>
              <button onClick={() => setManageMode('close')}><UsersRound size={20}/> Close Friends</button>
            </div>}
            {manageMode === 'archive' && <div className="story-manage-list">
              {!archived.length && <p>No archived stories yet.</p>}
              {archived.map(a => <div className="story-manage-person" key={a.id}>{a.thumb || a.src ? <img src={a.thumb || a.src} alt="Archived story" /> : <Archive size={20}/>}<span>{a.caption || a.text || a.createdAt?.slice(0, 10) || 'Story'}</span></div>)}
            </div>}
            {(manageMode === 'hidden' || manageMode === 'close') && <>
              <p className="story-manage-info">{manageMode === 'hidden' ? 'Selected people cannot see any of your stories.' : 'Only these people can view stories shared to Close Friends.'}</p>
              <div className="story-manage-list">{people.map(p => {
                const key = manageMode === 'hidden' ? 'hiddenIds' : 'closeFriendsIds';
                const checked = settings[key].includes(p.id);
                return <label className="story-manage-person" key={p.id}><input type="checkbox" checked={checked} onChange={() => setSettings(old => ({ ...old, [key]: checked ? old[key].filter(id => id !== p.id) : [...old[key], p.id] }))}/><span>{p.name || p.fullName || p.handle}</span></label>;
              })}</div>
              <button className="story-manage-primary" disabled={manageBusy} onClick={saveAudience}>Save changes</button>
            </>}
            {manageMode !== 'actions' && <button className="story-manage-back" onClick={() => setManageMode('actions')}>Back to options</button>}
          </section>
        </div>
      )}
    </div>
  );
}

export { StoryCreate } from '../stories/Editor';
