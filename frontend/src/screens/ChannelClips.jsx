import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Plus, Video, UploadCloud, Camera, Type, FolderOpen, X, Trash2, Heart, MessageCircle, Share2, Volume2, VolumeX, Play, Send, WifiOff, RefreshCw, MoreHorizontal, Link2 } from 'lucide-react';
import { api, errMsg, uploadErrMsg } from '../services/api';
import { useAuth, useUI } from '../store';
import { clearAsyncCache } from '../components/ui';

const MAX_VIDEO_MB = Number(import.meta.env.VITE_MAX_VIDEO_UPLOAD_MB || 200); // keep in step with the server's MAX_VIDEO_UPLOAD_MB
// A single active player: videos outside the viewport must never continue playing.
export default function ChannelClips() {
  const { id } = useParams();
  const nav = useNavigate();
  const notify = useUI(s => s.notify);
  const user = useAuth(s => s.user);
  const inputRef = useRef(null);
  const feedRef = useRef(null);
  const videoRefs = useRef(new Map());
  const pausedManually = useRef(false);
  const [channel, setChannel] = useState(null);
  const [clips, setClips] = useState([]);
  const [nextBefore, setNextBefore] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [active, setActive] = useState(null);
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(false);
  const [failed, setFailed] = useState({}); // clip id -> true when its video could not be loaded (expired link, missing file, unsupported format)
  const [ready, setReady] = useState({});   // clip id -> true once the first frame is available (hides the black screen / spinner)
  const [buffering, setBuffering] = useState({}); // clip id -> true while the video stalls mid-playback (slow network)
  const [slow, setSlow] = useState({});           // clip id -> true when loading is taking suspiciously long
  const [addOpen, setAddOpen] = useState(false); // dropdown under the Add button
  const [textDraft, setTextDraft] = useState(null); // string while the Text composer is open
  const visionRef = useRef(null);
  const [menu, setMenu] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [pull, setPull] = useState(0);            // pull-to-refresh distance in px
  const [progress, setProgress] = useState(0);    // 0..100 playback progress of the active clip
  const [pop, setPop] = useState(null);           // { id, key } -> double-tap heart animation
  const [moreClip, setMoreClip] = useState(null); // clip whose "..." sheet is open
  const tapTimer = useRef(null);
  const pullStart = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [selected, setSelected] = useState(null);
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [removing, setRemoving] = useState(null);
  const [liking, setLiking] = useState(null);
  const [commentClip, setCommentClip] = useState(null);
  const [comments, setComments] = useState([]);
  const [commentText, setCommentText] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);
  const [deletingComment, setDeletingComment] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [channels, feed] = await Promise.all([api.channels(), api.channelClips(id)]);
      const found = channels.find(c => String(c.id) === String(id));
      if (!found) throw new Error('Channel not found');
      setChannel(found);
      const items = feed.items || [];
      setClips(items);
      setFailed({}); setReady({});
      setNextBefore(feed.nextBefore || null);
      setActive(items[0]?.id || null);
      pausedManually.current = false;
      setPaused(false);
      feedRef.current?.scrollTo({ top: 0, behavior: 'instant' });
    } catch (e) { setLoadError(errMsg(e)); setClips([]); }
    finally { setLoading(false); }
  }, [id, notify]);
  useEffect(() => { load(); }, [load]);

  const more = useCallback(async () => {
    if (!nextBefore || loadingMore) return;
    setLoadingMore(true);
    try {
      const feed = await api.channelClips(id, nextBefore);
      setClips(current => [...current, ...(feed.items || []).filter(c => !current.some(o => o.id === c.id))]);
      setNextBefore(feed.nextBefore || null);
    } catch (e) { notify(errMsg(e)); }
    finally { setLoadingMore(false); }
  }, [id, nextBefore, loadingMore, notify]);

  // The closest mostly-visible clip is active. This works for touch, mouse wheel and keyboard scrolling.
  useEffect(() => {
    const root = feedRef.current;
    if (!root || !clips.length) return;
    const observer = new IntersectionObserver(entries => {
      const best = entries.filter(entry => entry.isIntersecting && entry.intersectionRatio >= 0.55)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (best) {
        const clipId = best.target.dataset.clipId;
        setActive(current => current === clipId ? current : clipId);
      }
    }, { root, threshold: [0, 0.55, 0.75, 1] });
    root.querySelectorAll('[data-clip-id]').forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, [clips]);

  // counted as watched after 2 seconds on screen (used by parental controls)
  useEffect(() => {
    if (!active) return undefined;
    const t = setTimeout(() => { api.logReel('clip', active).catch(() => {}); }, 2000);
    return () => clearTimeout(t);
  }, [active]);

  // Only the currently visible clip plays. Muted autoplay is the browser-safe default.
  useEffect(() => {
    videoRefs.current.forEach((video, clipId) => {
      if (clipId !== active || pausedManually.current || commentClip || menu || selected || moreClip || document.hidden) {
        video.pause();
      } else {
        video.muted = muted;
        const attempt = video.play();
        attempt?.catch?.(() => setPaused(true)); // Some browsers require user interaction.
      }
    });
  }, [active, muted, commentClip, menu, selected, moreClip, clips]);
  useEffect(() => {
    const onVisibility = () => {
      videoRefs.current.forEach((video, clipId) => {
        if (document.hidden || clipId !== active || pausedManually.current || commentClip || menu || selected) video.pause();
        else video.play()?.catch?.(() => {});
      });
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [active, commentClip, menu, selected]);
  useEffect(() => { pausedManually.current = false; setPaused(false); setProgress(0); }, [active]);
  useEffect(() => {
    if (nextBefore && clips.length && active === clips[Math.max(0, clips.length - 3)]?.id) more();
  }, [active, clips, more, nextBefore]);

  // Video links are time-limited. If one stopped working, ask the server for the clip list again (fresh links) and retry.
  // Retry only the clip that failed: fetch fresh links, swap the URL in place (no jump back to the first clip) and reload that one video.
  const retryVideo = async (clipId = active) => {
    setFailed(f => ({ ...f, [clipId]: false })); setSlow(s => ({ ...s, [clipId]: false })); setReady(r => ({ ...r, [clipId]: false }));
    try {
      const feed = await api.channelClips(id);
      const fresh = (feed.items || []).find(c => c.id === clipId);
      if (!fresh) { setClips(rows => rows.filter(c => c.id !== clipId)); notify('This clip is no longer available'); return; }
      setClips(rows => rows.map(c => c.id === clipId ? { ...c, mediaUrl: fresh.mediaUrl, thumbnailUrl: fresh.thumbnailUrl } : c));
      setTimeout(() => { const v = videoRefs.current.get(clipId); if (v) { v.load(); if (clipId === active && !pausedManually.current) v.play()?.catch?.(() => {}); } }, 50);
    } catch (e) { setFailed(f => ({ ...f, [clipId]: true })); notify(errMsg(e)); }
  };
  // If the active clip has not shown a frame after 8 seconds, say so and offer a retry instead of an endless spinner.
  useEffect(() => {
    if (!active || ready[active] || failed[active]) return;
    const t = setTimeout(() => setSlow(s => ({ ...s, [active]: true })), 8000);
    return () => clearTimeout(t);
  }, [active, ready, failed]);
  useEffect(() => {
    if (!active || !buffering[active]) return;
    const t = setTimeout(() => setSlow(s => ({ ...s, [active]: true })), 6000);
    return () => clearTimeout(t);
  }, [active, buffering]);
  // Browser went back online: reload the clip that was stuck.
  useEffect(() => {
    const on = () => { if (active && (failed[active] || slow[active])) retryVideo(active); };
    window.addEventListener('online', on);
    return () => window.removeEventListener('online', on);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  // Feed refresh: header button or pull down at the top. Fetches fresh clips + fresh video links and returns to the first clip.
  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const feed = await api.channelClips(id);
      const items = feed.items || [];
      clearAsyncCache();
      setClips(items); setFailed({}); setReady({}); setBuffering({}); setSlow({});
      setNextBefore(feed.nextBefore || null);
      setActive(items[0]?.id || null);
      pausedManually.current = false; setPaused(false); setProgress(0);
      feedRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      notify(items.length ? 'Feed refreshed' : 'No clips yet');
    } catch (e) { notify(errMsg(e)); }
    finally { setRefreshing(false); setPull(0); }
  };
  const onFeedTouchStart = e => { pullStart.current = feedRef.current?.scrollTop <= 0 ? e.touches[0].clientY : null; };
  const onFeedTouchMove = e => {
    if (pullStart.current == null) return;
    const d = e.touches[0].clientY - pullStart.current;
    if (d > 0 && feedRef.current?.scrollTop <= 0) setPull(Math.min(110, d * .5)); else if (pull) setPull(0);
  };
  const onFeedTouchEnd = () => { if (pullStart.current != null && pull >= 60) refresh(); else setPull(0); pullStart.current = null; };

  // Instagram-style taps on the video: one tap pauses / resumes, two quick taps like the clip.
  const onVideoTap = clip => {
    if (clip.id !== active) return;
    if (tapTimer.current) {
      clearTimeout(tapTimer.current); tapTimer.current = null;
      if (!clip.liked) like(clip);
      setPop({ id: clip.id, key: Date.now() });
      return;
    }
    tapTimer.current = setTimeout(() => { tapTimer.current = null; togglePlayback(); }, 230);
  };

  const togglePlayback = () => {
    const video = videoRefs.current.get(active);
    if (!video) return;
    if (video.paused) {
      pausedManually.current = false;
      if (video.error || failed[active]) { retryVideo(active); return; }
      video.play().then(() => setPaused(false)).catch(() => { if (video.error) setFailed(f => ({ ...f, [active]: true })); else notify('Tap play to start this video'); });
    } else {
      pausedManually.current = true;
      video.pause();
      setPaused(true);
    }
  };
  const changeMuted = () => {
    setMuted(v => !v);
    const video = videoRefs.current.get(active);
    if (video) video.muted = !muted;
  };

  const pick = (capture) => {
    setMenu(false);
    const el = inputRef.current;
    if (!el) return;
    el.value = '';
    el.accept = 'video/*';
    if (capture) el.setAttribute('capture', 'environment');
    else el.removeAttribute('capture');
    el.click();
  };
  const onFile = e => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!(/^video\//.test(file.type || '') || (!file.type && /\.(mp4|m4v|mov|3gp|3gpp|webm|mkv)$/i.test(file.name || '')))) { notify('Select a video'); return; }
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) { notify(`This video is ${Math.round(file.size / 1048576)} MB. Please choose one under ${MAX_VIDEO_MB} MB.`); return; }
    setSelected(file);
  };
  const onVision = e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type && !/^image\//.test(file.type)) { notify('Select a photo'); return; }
    setSelected(file);
  };
  const isPhoto = !!selected && /^image\//.test(selected.type || '');
  const publishText = async () => {
    const body = (textDraft || '').trim();
    if (!body || uploading) return;
    setUploading(true);
    try {
      await api.postChannelText(id, body);
      setTextDraft(null);
      clearAsyncCache();
      await load();
      notify('Text published');
    } catch (e) { notify(errMsg(e)); }
    finally { setUploading(false); }
  };
  const publish = async () => {
    if (!selected || uploading) return;
    setUploading(true);
    try {
      await (isPhoto ? api.uploadChannelVision : api.uploadChannelClip)(id, selected, { title, caption });
      setSelected(null); setTitle(''); setCaption('');
      clearAsyncCache();
      await load();
      notify(isPhoto ? 'Vision published' : 'Clip published');
    } catch (e) { notify(uploadErrMsg(e)); }
    finally { setUploading(false); }
  };
  const removeClip = async clip => {
    if (!window.confirm('Remove this clip?')) return;
    setRemoving(clip.id);
    try {
      await api.deleteChannelClip(id, clip.id);
      clearAsyncCache();
      setClips(items => items.filter(item => item.id !== clip.id));
      if (active === clip.id) setActive(clips.find(item => item.id !== clip.id)?.id || null);
      notify('Clip removed');
    } catch (e) { notify(errMsg(e)); }
    finally { setRemoving(null); }
  };
  const like = async clip => {
    if (liking) return;
    setLiking(clip.id);
    try {
      const res = await api.likeChannelClip(id, clip.id, !clip.liked);
      setClips(rows => rows.map(row => row.id === clip.id ? { ...row, liked: res.liked, likeCount: res.count } : row));
    } catch (e) { notify(errMsg(e)); }
    finally { setLiking(null); }
  };
  const openComments = async clip => {
    setCommentClip(clip);
    setCommentText('');
    setComments([]);
    try {
      const r = await api.channelClipComments(id, clip.id);
      setComments(r.items || []);
    } catch (e) { notify(errMsg(e)); }
  };
  const submitComment = async e => {
    e.preventDefault();
    if (!commentText.trim() || commentBusy || !commentClip) return;
    setCommentBusy(true);
    try {
      const c = await api.commentChannelClip(id, commentClip.id, commentText.trim());
      setComments(rows => [...rows, c]);
      setClips(rows => rows.map(row => row.id === commentClip.id ? { ...row, commentCount: (row.commentCount || 0) + 1 } : row));
      setCommentText('');
    } catch (err) { notify(errMsg(err)); }
    finally { setCommentBusy(false); }
  };
  const removeComment = async c => {
    if (!commentClip || deletingComment) return;
    if (!window.confirm('Delete this comment?')) return;
    setDeletingComment(c.id);
    try {
      const r = await api.deleteChannelClipComment(id, commentClip.id, c.id);
      setComments(rows => rows.filter(x => x.id !== c.id));
      setClips(rows => rows.map(row => row.id === commentClip.id ? { ...row, commentCount: r?.commentCount ?? Math.max(0, (row.commentCount || 0) - 1) } : row));
      notify('Comment deleted');
    } catch (e) { notify(errMsg(e)); }
    finally { setDeletingComment(null); }
  };
  // New reels from other people: picked up when the app returns / the server says the feed changed. If you are on the first reel they slide
  // in on top; otherwise we only tell you (inserting above would make the reel you are watching jump).
  const live = useRef({ active: null, first: null }); live.current = { active, first: clips[0]?.id };
  useEffect(() => {
    const check = async () => {
      if (document.hidden) return;
      try {
        const feed = await api.channelClips(id);
        setClips(cur => {
          const have = new Set(cur.map(c => c.id)); const fresh = (feed.items || []).filter(c => !have.has(c.id));
          if (!fresh.length) return cur;
          if (!cur.length || live.current.active === live.current.first) return [...fresh, ...cur];
          notify('New clips available. Tap ↻ to see them'); return cur;
        });
      } catch { /* offline: try again on the next resume */ }
    };
    window.addEventListener('smu:resume', check); window.addEventListener('smu:data-changed', check);
    return () => { window.removeEventListener('smu:resume', check); window.removeEventListener('smu:data-changed', check); };
  }, [id, notify]);
  const isHiring = channel?.name === 'Hiring'; // only Hiring gets the Add menu (Clips, Vision, Text)
  const nextId = clips[clips.findIndex(c => c.id === active) + 1]?.id; // the next reel is fetched ahead so a swipe starts instantly

  const share = async clip => {
    const url = `${window.location.origin}/channels/${encodeURIComponent(id)}`;
    try {
      if (navigator.share) await navigator.share({ title: clip.title || channel?.name || 'Channel clip', url });
      else { await navigator.clipboard.writeText(url); notify('Clip link copied'); }
    } catch (e) { if (e?.name !== 'AbortError') notify('Unable to share clip'); }
  };

  return (
    <div className="screen chclips-page chreels-page">
      <header className="chclips-header chreels-header">
        <button type="button" onClick={() => nav('/daily')} aria-label="Back to Daily"><ArrowLeft size={23} /></button>
        <div className="chclips-heading"><strong>{channel?.name || 'Channel'}</strong><small>Swipe to view clips</small></div>
        <button type="button" className="chclips-refresh" aria-label="Refresh feed" disabled={refreshing} onClick={refresh}><RefreshCw size={19} className={refreshing ? 'spin' : ''} /></button>
        <button type="button" className="chclips-folder" aria-label="My Uploads" onClick={() => nav(`/channels/${encodeURIComponent(id)}/uploads`)}><FolderOpen size={21} /></button>
        {isHiring ? (
        <div className="chclips-addwrap">
          <button type="button" className="chclips-add" aria-haspopup="menu" aria-expanded={addOpen} onClick={() => setAddOpen(v => !v)}><Plus size={18} /> Add</button>
          {addOpen && <>
            <div className="chclips-dropshade" onClick={() => setAddOpen(false)} />
            <div className="chclips-drop" role="menu">
              <button type="button" role="menuitem" onClick={() => { setAddOpen(false); setMenu(true); }}><Video size={19} /> Clips</button>
              <button type="button" role="menuitem" onClick={() => { setAddOpen(false); visionRef.current?.click(); }}><Camera size={19} /> Vision</button>
              <button type="button" role="menuitem" onClick={() => { setAddOpen(false); setTextDraft(''); }}><Type size={19} /> Text</button>
            </div>
          </>}
        </div>
        ) : (
          <button type="button" className="chclips-add" onClick={() => setMenu(true)}><Plus size={18} /> Add Clip</button>
        )}
      </header>
      <input ref={inputRef} type="file" accept="video/*" hidden onChange={onFile} />
      <input ref={visionRef} type="file" accept="image/*" capture="environment" hidden onChange={onVision} />
      <main className="chreels-feed" ref={feedRef} aria-label="Channel clips" onTouchStart={onFeedTouchStart} onTouchMove={onFeedTouchMove} onTouchEnd={onFeedTouchEnd}>
        {(pull > 0 || refreshing) && <div className="chreels-pull" style={{ transform: `translate(-50%, ${refreshing ? 18 : pull - 28}px)` }} role="status"><RefreshCw size={20} className={refreshing || pull >= 60 ? 'spin' : ''} /></div>}
        {loading && <div className="chclips-empty">Loading clips...</div>}
        {!loading && loadError && <div className="chclips-empty" role="alert"><h3>Unable to load channel</h3><p>{loadError}</p><button type="button" onClick={load}>Retry</button></div>}
        {!loading && !loadError && !clips.length && <div className="chclips-empty"><Video size={40}/><h3>No clips yet</h3><p>Tap {isHiring ? 'Add' : 'Add Clip'} to share the first clip.</p></div>}
        {!loadError && clips.map(clip => (
          <article className="chreels-item" data-clip-id={clip.id} key={clip.id} aria-label={`Clip by ${clip.author?.name || 'Member'}`}>
            {clip.kind === 'text' ? (
              <div className="chreels-video chreels-textpost" onClick={() => onVideoTap(clip)}><p>{clip.caption}</p></div>
            ) : clip.kind === 'image' ? (
              <img className="chreels-video" src={clip.mediaUrl || undefined} alt={clip.title || 'Vision'} onClick={() => onVideoTap(clip)} onError={() => setFailed(f => ({ ...f, [clip.id]: true }))} />
            ) : (
            <video
                className="chreels-video"
                ref={node => { if (node) videoRefs.current.set(clip.id, node); else videoRefs.current.delete(clip.id); }}
                src={clip.mediaUrl || undefined}
                poster={clip.thumbnailUrl || undefined}
                muted={muted}
                loop playsInline autoPlay={clip.id === active} disablePictureInPicture
                preload={clip.id === active || clip.id === nextId ? 'auto' : 'metadata'}
                onClick={() => onVideoTap(clip)}
                onTimeUpdate={e => { if (clip.id === active && e.currentTarget.duration) setProgress(e.currentTarget.currentTime / e.currentTarget.duration * 100); }}
                onError={() => setFailed(f => ({ ...f, [clip.id]: true }))}
                onLoadedData={() => { setReady(r => (r[clip.id] ? r : { ...r, [clip.id]: true })); setFailed(f => (f[clip.id] ? { ...f, [clip.id]: false } : f)); setSlow(x => (x[clip.id] ? { ...x, [clip.id]: false } : x)); }}
                onWaiting={() => setBuffering(b => ({ ...b, [clip.id]: true }))}
                onStalled={() => setBuffering(b => ({ ...b, [clip.id]: true }))}
                onPlaying={() => { setBuffering(b => (b[clip.id] ? { ...b, [clip.id]: false } : b)); setSlow(x => (x[clip.id] ? { ...x, [clip.id]: false } : x)); }}
                onCanPlay={() => setBuffering(b => (b[clip.id] ? { ...b, [clip.id]: false } : b))}
                onPause={() => { if (clip.id === active && !commentClip && !menu && !selected) setPaused(true); }}
                onPlay={() => { if (clip.id === active) setPaused(false); }}
              />
            )}
            {failed[clip.id] && (
              <div className="chreels-fail" role="alert">
                <Video size={34} />
                <p>This clip couldn’t be loaded</p>
                <button type="button" onClick={() => retryVideo(clip.id)}>Try again</button>
              </div>
            )}
            {(clip.kind || 'video') === 'video' && !failed[clip.id] && clip.id === active && (!ready[clip.id] || buffering[clip.id]) && <div className="chreels-spin" role="status" aria-label="Loading video" />}
            {(clip.kind || 'video') === 'video' && !failed[clip.id] && clip.id === active && slow[clip.id] && (!ready[clip.id] || buffering[clip.id]) && (
              <div className="chreels-slow" role="status">
                <WifiOff size={16} /> Slow connection…
                <button type="button" onClick={() => retryVideo(clip.id)}>Retry</button>
              </div>
            )}
            {paused && clip.id === active && !failed[clip.id] && <div className="chreels-pausedot" aria-hidden="true"><Play size={44} fill="#fff" /></div>}
            {pop?.id === clip.id && <div className="chreels-pop" key={pop.key} aria-hidden="true" onAnimationEnd={() => setPop(null)}><Heart size={96} fill="#ff486d" color="#ff486d" /></div>}
            {(clip.kind || 'video') === 'video' && <button type="button" className="chreels-mute" aria-label={muted ? 'Unmute' : 'Mute'} onClick={changeMuted}>{muted ? <VolumeX size={20}/> : <Volume2 size={20}/>}</button>}
            {(clip.kind || 'video') === 'video' && clip.id === active && <div className="chreels-progress" aria-hidden="true"><i style={{ width: `${progress}%` }} /></div>}
            <div className="chreels-shade" aria-hidden="true" />
            <div className="chreels-caption">
              <strong>@{clip.author?.handle || clip.author?.name || 'member'}</strong>
              {clip.title && <b>{clip.title}</b>}
              {clip.kind !== 'text' && clip.caption && <p>{clip.caption}</p>}
            </div>
            <aside className="chreels-actions" aria-label="Clip actions">
              <button type="button" aria-label={clip.liked ? 'Unlike' : 'Like'} aria-pressed={!!clip.liked} disabled={liking === clip.id} onClick={() => like(clip)}>
                <Heart size={27} fill={clip.liked ? '#ff486d' : 'none'} color={clip.liked ? '#ff486d' : 'currentColor'}/><span>{clip.likeCount || 0}</span>
              </button>
              <button type="button" aria-label="Comments" onClick={() => openComments(clip)}><MessageCircle size={27}/><span>{clip.commentCount || 0}</span></button>
              <button type="button" aria-label="Share clip" onClick={() => share(clip)}><Share2 size={27}/><span>Share</span></button>
              <button type="button" aria-label="More options" onClick={() => setMoreClip(clip)}><MoreHorizontal size={27}/></button>
            </aside>
          </article>
        ))}
        {nextBefore && <button type="button" className="chreels-load" disabled={loadingMore} onClick={more}>{loadingMore ? 'Loading...' : 'Load more clips'}</button>}
      </main>
      {moreClip && <div className="chclips-overlay" onClick={() => setMoreClip(null)}>
        <div className="chclips-sheet" role="dialog" aria-modal="true" aria-label="Clip options" onClick={e => e.stopPropagation()}>
          <button className="chclips-close" type="button" onClick={() => setMoreClip(null)} aria-label="Close"><X /></button>
          <h2>Options</h2>
          <button type="button" onClick={() => { const c = moreClip; setMoreClip(null); share(c); }}><Share2 size={20}/> Share</button>
          <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(`${window.location.origin}/channels/${encodeURIComponent(id)}`); notify('Link copied'); } catch { notify('Unable to copy link'); } setMoreClip(null); }}><Link2 size={20}/> Copy link</button>
          {(moreClip.author?.id === user?.id || channel?.mine) && <button type="button" className="danger" onClick={() => { const c = moreClip; setMoreClip(null); removeClip(c); }}><Trash2 size={20}/> Delete clip</button>}
        </div>
      </div>}
      {menu && <div className="chclips-overlay" onClick={() => setMenu(false)}>
        <div className="chclips-sheet" role="dialog" aria-modal="true" aria-label="Add clip" onClick={e => e.stopPropagation()}>
          <button className="chclips-close" type="button" onClick={() => setMenu(false)} aria-label="Close"><X /></button>
          <h2>Add Clip</h2>
          <button type="button" onClick={() => pick(true)}><Video size={20}/> Record Video</button>
          <button type="button" onClick={() => pick(false)}><UploadCloud size={20}/> Upload from Gallery</button>
        </div>
      </div>}
      {selected && <div className="chclips-overlay">
        <div className="chclips-sheet" role="dialog" aria-modal="true" aria-label="Publish clip">
          <button className="chclips-close" type="button" disabled={uploading} onClick={() => setSelected(null)} aria-label="Cancel"><X /></button>
          <h2>{isPhoto ? 'Publish Vision' : 'Publish Clip'}</h2>
          <p>{selected.name}</p>
          <input type="text" maxLength={100} placeholder="Clip title (optional)" value={title} onChange={e => setTitle(e.target.value)}/>
          <textarea maxLength={500} placeholder="Write a caption (optional)" value={caption} onChange={e => setCaption(e.target.value)}/>
          <button type="button" className="chclips-publish" disabled={uploading} onClick={publish}>{uploading ? 'Uploading...' : 'Publish'}</button>
        </div>
      </div>}
      {textDraft !== null && <div className="chclips-overlay">
        <div className="chclips-sheet" role="dialog" aria-modal="true" aria-label="Write text">
          <button className="chclips-close" type="button" disabled={uploading} onClick={() => setTextDraft(null)} aria-label="Cancel"><X /></button>
          <h2>Text</h2>
          <textarea autoFocus maxLength={500} placeholder="Write something" value={textDraft} onChange={e => setTextDraft(e.target.value)}/>
          <button type="button" className="chclips-publish" disabled={uploading || !textDraft.trim()} onClick={publishText}>{uploading ? 'Publishing...' : 'Publish'}</button>
        </div>
      </div>}
      {commentClip && <div className="chclips-overlay" onClick={() => setCommentClip(null)}>
        <section className="chclips-sheet chreels-comments" role="dialog" aria-modal="true" aria-label="Clip comments" onClick={e => e.stopPropagation()}>
          <button type="button" className="chclips-close" onClick={() => setCommentClip(null)} aria-label="Close comments"><X/></button>
          <h2>Comments</h2>
          <div className="chreels-comment-list">
            {!comments.length && <p>No comments yet. Start the conversation.</p>}
            {comments.map(c => (
              <div className="chreels-comment" key={c.id}>
                <p><strong>@{c.author?.handle || 'member'}</strong> {c.body}</p>
                {(c.canDelete ?? c.author?.id === user?.id) && (
                  <button type="button" className="chreels-comment-del" aria-label="Delete comment" disabled={deletingComment === c.id} onClick={() => removeComment(c)}><Trash2 size={16}/></button>
                )}
              </div>
            ))}
          </div>
          <form className="chreels-comment-form" onSubmit={submitComment}>
            <input aria-label="Write a comment" placeholder="Add a comment..." maxLength={500} value={commentText} onChange={e => setCommentText(e.target.value)}/>
            <button type="submit" disabled={!commentText.trim() || commentBusy} aria-label="Post comment"><Send size={20}/></button>
          </form>
        </section>
      </div>}
    </div>
  );
}
