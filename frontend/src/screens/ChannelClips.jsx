import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Plus, Video, UploadCloud, X, Trash2, Heart, MessageCircle, Share2, Volume2, VolumeX, Play, Pause, Send } from 'lucide-react';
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
  const [menu, setMenu] = useState(false);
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

  // Only the currently visible clip plays. Muted autoplay is the browser-safe default.
  useEffect(() => {
    videoRefs.current.forEach((video, clipId) => {
      if (clipId !== active || pausedManually.current || commentClip || menu || selected || document.hidden) {
        video.pause();
      } else {
        video.muted = muted;
        const attempt = video.play();
        attempt?.catch?.(() => setPaused(true)); // Some browsers require user interaction.
      }
    });
  }, [active, muted, commentClip, menu, selected, clips]);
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
  useEffect(() => { pausedManually.current = false; setPaused(false); }, [active]);
  useEffect(() => {
    if (nextBefore && clips.length && active === clips[Math.max(0, clips.length - 3)]?.id) more();
  }, [active, clips, more, nextBefore]);

  // Video links are time-limited. If one stopped working, ask the server for the clip list again (fresh links) and retry.
  const retryVideo = () => { setFailed({}); setReady({}); load(); };

  const togglePlayback = () => {
    const video = videoRefs.current.get(active);
    if (!video) return;
    if (video.paused) {
      pausedManually.current = false;
      if (video.error || failed[active]) { retryVideo(); return; }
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
  const publish = async () => {
    if (!selected || uploading) return;
    setUploading(true);
    try {
      await api.uploadChannelClip(id, selected, { title, caption });
      setSelected(null); setTitle(''); setCaption('');
      clearAsyncCache();
      await load();
      notify('Clip published');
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
        <div className="chclips-heading"><strong>{channel?.name || 'Channel'}</strong><small>Reels • Swipe to explore</small></div>
        <button type="button" className="chclips-add" onClick={() => setMenu(true)}><Plus size={18} /> Add Clip</button>
      </header>
      <input ref={inputRef} type="file" accept="video/*" hidden onChange={onFile} />
      <main className="chreels-feed" ref={feedRef} aria-label="Channel reels">
        {loading && <div className="chclips-empty">Loading clips...</div>}
        {!loading && loadError && <div className="chclips-empty" role="alert"><h3>Unable to load channel</h3><p>{loadError}</p><button type="button" onClick={load}>Retry</button></div>}
        {!loading && !loadError && !clips.length && <div className="chclips-empty"><Video size={40}/><h3>No clips yet</h3><p>Tap Add Clip to share the first video.</p></div>}
        {!loadError && clips.map(clip => (
          <article className="chreels-item" data-clip-id={clip.id} key={clip.id} aria-label={`Clip by ${clip.author?.name || 'Member'}`}>
            <video
              className="chreels-video"
              ref={node => { if (node) videoRefs.current.set(clip.id, node); else videoRefs.current.delete(clip.id); }}
              src={clip.mediaUrl || undefined}
              poster={clip.thumbnailUrl || undefined}
              muted={muted}
              loop playsInline autoPlay={clip.id === active} disablePictureInPicture
              preload={clip.id === active ? 'auto' : 'metadata'}
              onClick={togglePlayback}
              onError={() => setFailed(f => ({ ...f, [clip.id]: true }))}
              onLoadedData={() => { setReady(r => (r[clip.id] ? r : { ...r, [clip.id]: true })); setFailed(f => (f[clip.id] ? { ...f, [clip.id]: false } : f)); }}
              onPause={() => { if (clip.id === active && !commentClip && !menu && !selected) setPaused(true); }}
              onPlay={() => { if (clip.id === active) setPaused(false); }}
            />
            {failed[clip.id] && (
              <div className="chreels-fail" role="alert">
                <Video size={34} />
                <p>This video couldn’t be loaded</p>
                <button type="button" onClick={retryVideo}>Try again</button>
              </div>
            )}
            {!failed[clip.id] && !ready[clip.id] && clip.id === active && <div className="chreels-spin" aria-label="Loading video" />}
            <div className="chreels-shade" aria-hidden="true" />
            <div className="chreels-caption">
              <strong>@{clip.author?.handle || clip.author?.name || 'member'}</strong>
              {clip.title && <b>{clip.title}</b>}
              {clip.caption && <p>{clip.caption}</p>}
            </div>
            <aside className="chreels-actions" aria-label="Clip actions">
              <button type="button" aria-label={clip.liked ? 'Unlike' : 'Like'} aria-pressed={!!clip.liked} disabled={liking === clip.id} onClick={() => like(clip)}>
                <Heart size={27} fill={clip.liked ? '#ff486d' : 'none'} color={clip.liked ? '#ff486d' : 'currentColor'}/><span>{clip.likeCount || 0}</span>
              </button>
              <button type="button" aria-label="Comments" onClick={() => openComments(clip)}><MessageCircle size={27}/><span>{clip.commentCount || 0}</span></button>
              <button type="button" aria-label="Share clip" onClick={() => share(clip)}><Share2 size={27}/><span>Share</span></button>
              <button type="button" aria-label={muted ? 'Unmute' : 'Mute'} onClick={changeMuted}>{muted ? <VolumeX size={27}/> : <Volume2 size={27}/>}</button>
              <button type="button" aria-label={paused && clip.id === active ? 'Play' : 'Pause'} onClick={togglePlayback}>{paused && clip.id === active ? <Play size={27}/> : <Pause size={27}/>}</button>
              {(clip.author?.id === user?.id || channel?.mine) && <button type="button" aria-label="Delete clip" disabled={removing === clip.id} onClick={() => removeClip(clip)}><Trash2 size={24}/></button>}
            </aside>
          </article>
        ))}
        {nextBefore && <button type="button" className="chreels-load" disabled={loadingMore} onClick={more}>{loadingMore ? 'Loading...' : 'Load more clips'}</button>}
      </main>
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
          <h2>Publish Clip</h2>
          <p>{selected.name}</p>
          <input type="text" maxLength={100} placeholder="Clip title (optional)" value={title} onChange={e => setTitle(e.target.value)}/>
          <textarea maxLength={500} placeholder="Write a caption (optional)" value={caption} onChange={e => setCaption(e.target.value)}/>
          <button type="button" className="chclips-publish" disabled={uploading} onClick={publish}>{uploading ? 'Uploading...' : 'Publish Clip'}</button>
        </div>
      </div>}
      {commentClip && <div className="chclips-overlay" onClick={() => setCommentClip(null)}>
        <section className="chclips-sheet chreels-comments" role="dialog" aria-modal="true" aria-label="Clip comments" onClick={e => e.stopPropagation()}>
          <button type="button" className="chclips-close" onClick={() => setCommentClip(null)} aria-label="Close comments"><X/></button>
          <h2>Comments</h2>
          <div className="chreels-comment-list">
            {!comments.length && <p>No comments yet. Start the conversation.</p>}
            {comments.map(c => <p key={c.id}><strong>@{c.author?.handle || 'member'}</strong> {c.body}</p>)}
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
