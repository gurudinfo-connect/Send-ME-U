import { useEffect, useRef, useState } from 'react';
import { TaggedButton } from '../components/Tagged';
import { TagLayer } from '../components/Mention';
import { VoicePlay } from '../components/PostVoice';
import { Archive, ArchiveRestore, ArrowLeft, BadgeCheck, Bookmark, Check, Flag, Heart, ImageOff, Lock, MessageCircle, MoreVertical, Play, Pause, Send, Trash2, Unlock, UserPlus, Volume2, VolumeX, X } from 'lucide-react';
import { Empty, ErrorState, ListSkeleton, Modal, Watermark, clearAsyncCache, useAsync } from '../components/ui';
import { api, errMsg } from '../services/api';
import { useAuth, useUI } from '../store';
import { followAction, fmtCount, timeAgo } from './relations';
import { postLink, shareLink } from './actions';

export const Verified = ({ size = 18 }) => <BadgeCheck size={size} className="pf-verified" aria-label="Verified" />;

// ---- followers / following ----------------------------------------------------------------------------------------
export function PeopleSheet({ title, userId, kind, onClose, onOpen }) {
  const notify = useUI((s) => s.notify);
  const list = useAsync(() => (kind === 'followers' ? api.userFollowers(userId) : kind === 'friends' ? api.userFriends(userId) : kind === 'likes' ? api.myProfileLikes() : api.userFollowing(userId)), [userId, kind]);
  const busy = useRef(new Set());
  const patch = (id, fn) => list.setData((d) => (d || []).map((x) => (x.id === id ? { ...x, ...fn(x) } : x)));
  const toggle = async (p) => {
    if (busy.current.has(p.id)) return;
    busy.current.add(p.id);
    const act = followAction(p);
    const off = act === 'unfollow' || act === 'cancel';
    patch(p.id, () => (off ? { isFollowing: false, requested: false } : act === 'request' ? { requested: true } : { isFollowing: true }));
    try {
      const r = await (off ? api.unfollow(p.id) : api.follow(p.id));
      patch(p.id, () => ({ isFollowing: r.following, requested: !!r.requested }));
      clearAsyncCache();
    } catch (e) { patch(p.id, () => ({ isFollowing: !!p.isFollowing, requested: !!p.requested })); notify(errMsg(e)); }
    finally { busy.current.delete(p.id); }
  };
  const rows = list.data || [];
  return (
    <Modal open onClose={onClose} title={title}>
      <div className="pf-list" aria-busy={list.loading}>
        {list.loading && !list.data && <ListSkeleton n={4} />}
        {list.error && <ErrorState message={list.error} onRetry={list.reload} />}
        {!list.loading && !list.error && rows.length === 0 && <Empty icon={UserPlus} title={{ followers: 'No followers yet', following: 'Not following anyone yet', friends: 'No friends yet', likes: 'No likes yet' }[kind]} text={{ followers: 'When people follow this account, they will show up here.', following: 'Accounts they follow will show up here.', friends: 'People who follow each other show up here.', likes: 'People who like your profile show up here.' }[kind]} />}
        {rows.map((p) => (
          <div key={p.id} className="pf-prow">
            <button className="pf-prow-main" onClick={() => onOpen(p)} aria-label={`Open ${p.name}'s profile`}>
              <span className="avr"><img src={p.avatar} alt="" /></span>
              <span className="meta"><b>{p.name}{p.verified && <Verified size={15} />}</b><small>{p.handle ? (String(p.handle).startsWith('@') ? p.handle : `@${p.handle}`) : ''}</small></span>
            </button>
            {p.isMe ? <span className="pf-you">You</span> : (
              <button className={`fbtn ${p.isFollowing || p.requested ? 'on' : ''}`} aria-pressed={!!p.isFollowing} onClick={() => toggle(p)}>
                {p.isFollowing ? <><Check size={14} />Following</> : p.requested ? 'Requested' : <><UserPlus size={13} />Follow</>}
              </button>
            )}
          </div>
        ))}
      </div>
    </Modal>
  );
}

// ---- grids --------------------------------------------------------------------------------------------------------
export function PostGrid({ items, onOpen }) {
  return (
    <div className="pf-grid" role="list">
      {items.map((p) => (
        <button key={p.id} role="listitem" className={`pf-tile ${p.type === 'video' ? 'reel' : ''}`} onClick={() => onOpen(p)}
          aria-label={`${p.type === 'video' ? 'Video' : 'Photo'} by ${p.owner.name}: ${p.caption || 'no caption'}`}>
          {p.type === 'video' ? (
            p.poster ? <img src={p.poster} alt="" loading="lazy" onError={e => { e.currentTarget.style.display = 'none'; const v = e.currentTarget.nextElementSibling; if (v?.tagName === 'VIDEO') v.style.display = 'block'; }} /> : null
          ) : <img src={p.src} alt="" loading="lazy" onError={e => { e.currentTarget.style.display = 'none'; e.currentTarget.parentElement?.classList.add('broken'); }} />}
          {p.type === 'video' && <video className="pf-reel-thumb-video" src={p.video || p.src || undefined} muted playsInline preload="metadata" aria-hidden="true" style={p.poster ? { display: 'none' } : undefined} />}
          {p.publishAt && <span className="pf-sched">Scheduled</span>}
          {p.locked && <span className="pf-lock" aria-label="Locked: only you can see this"><Lock size={13} /></span>}
          {p.type === 'video' && <span className="pf-badge"><Play size={13} fill="currentColor" />{p.duration}</span>}
          <span className="pf-hover">{!p.hideLikes && <i><Heart size={15} fill="currentColor" />{fmtCount(p.likes)}</i>}<i><MessageCircle size={15} fill="currentColor" />{fmtCount(p.comments)}</i></span>
        </button>
      ))}
    </div>
  );
}


// ---- 3-dot menu: Delete / Archive / Lock for my own posts & reels, Report for everyone else's ----------------------------
const REPORT_REASONS = ['Spam', 'Nudity or sexual content', 'Hate or harassment', 'Violence or dangerous acts', 'False information', 'Scam or fraud', 'Something else'];

export function PostMenu({ post, canManage, onClose, onChanged, onRemoved }) {
  const me = useAuth(s => s.user);
  const notify = useUI(s => s.notify);
  const [view, setView] = useState('menu'); // menu | delete | report
  const [busy, setBusy] = useState(false);
  // canManage is passed by my own profile (Posts / Reels / Archive tabs: always mine). Elsewhere fall back to comparing ids.
  const mine = canManage ?? (!!me && (post.userId === me.id || post.owner?.id === me.id));
  const what = post.type === 'video' ? 'reel' : 'post';
  const run = async (fn, done) => {
    if (busy) return;
    setBusy(true);
    try { await fn(); clearAsyncCache(); done?.(); }
    catch (e) { notify(errMsg(e)); }
    finally { setBusy(false); }
  };
  const archive = () => run(() => (post.archived ? api.unarchivePost(post.id) : api.archivePost(post.id)), () => {
    notify(post.archived ? `Restored to your profile` : `Moved to Archive. Only you can see it.`);
    onRemoved?.(post); // leaves the current list (profile grid <-> archive tab)
  });
  const lock = () => run(() => (post.locked ? api.unlockPost(post.id) : api.lockPost(post.id)), () => {
    notify(post.locked ? `Unlocked. Everyone who could see your profile can see this ${what} again.` : `Locked. Only you can see this ${what}.`);
    onChanged?.({ id: post.id, locked: !post.locked });
    onClose();
  });
  const flip = (key, done) => run(() => api.updatePost(post.id, { [key]: !post[key] }), () => { notify(done); onChanged?.({ id: post.id, [key]: !post[key] }); onClose(); });
  const remove = () => run(() => api.deletePost(post.id), () => { notify(`${what === 'reel' ? 'Reel' : 'Post'} deleted`); onRemoved?.(post); });
  const report = reason => run(() => api.reportPost(post.id, reason), () => { notify('Thanks. We will review this and take action if it breaks the rules.'); onClose(); });

  return (
    <div className="pm-overlay" onClick={onClose}>
      <div className="pm-sheet" role="dialog" aria-modal="true" aria-label={`${what} options`} onClick={e => e.stopPropagation()}>
        <div className="pm-grab" />
        {view === 'menu' && mine && (
          <>
            <button className="pm-row" disabled={busy} onClick={archive}>
              {post.archived ? <ArchiveRestore size={22} /> : <Archive size={22} />}
              <span><b>{post.archived ? 'Unarchive' : 'Archive'}</b><small>{post.archived ? `Put this ${what} back on your profile` : `Hide it from your profile. Only you can see it in Archive`}</small></span>
            </button>
            <button className="pm-row" disabled={busy} onClick={lock}>
              {post.locked ? <Unlock size={22} /> : <Lock size={22} />}
              <span><b>{post.locked ? 'Unlock' : 'Lock'}</b><small>{post.locked ? `Let people see this ${what} again` : `Stays on your profile, but only you can see it`}</small></span>
            </button>
            <button className="pm-row" disabled={busy} onClick={() => flip('commentsOff', post.commentsOff ? 'Commenting is on' : 'Commenting is off')}>
              <MessageCircle size={22} />
              <span><b>{post.commentsOff ? 'Turn on commenting' : 'Turn off commenting'}</b></span>
            </button>
            <button className="pm-row" disabled={busy} onClick={() => flip('hideLikes', post.hideLikes ? 'Like count is visible' : 'Like count is hidden')}>
              <Heart size={22} />
              <span><b>{post.hideLikes ? 'Show like count' : 'Hide like count'}</b></span>
            </button>
            <button className="pm-row danger" disabled={busy} onClick={() => setView('delete')}>
              <Trash2 size={22} />
              <span><b>Delete</b><small>Remove this {what} permanently</small></span>
            </button>
          </>
        )}
        {view === 'menu' && !mine && (
          <button className="pm-row danger" onClick={() => setView('report')}>
            <Flag size={22} />
            <span><b>Report</b><small>Tell us what is wrong with this {what}</small></span>
          </button>
        )}
        {view === 'delete' && (
          <div className="pm-confirm">
            <h3>Delete this {what}?</h3>
            <p>It will be removed for good, along with its likes and comments. This cannot be undone. Want to keep it? Archive it instead.</p>
            <div className="pm-confirm-btns">
              <button disabled={busy} onClick={() => setView('menu')}>Cancel</button>
              <button className="danger" disabled={busy} onClick={remove}>{busy ? 'Deleting…' : 'Delete'}</button>
            </div>
          </div>
        )}
        {view === 'report' && (
          <div className="pm-confirm">
            <h3>Why are you reporting this {what}?</h3>
            <div className="pm-reasons">
              {REPORT_REASONS.map(r => <button key={r} className="pm-row" disabled={busy} onClick={() => report(r)}><span><b>{r}</b></span></button>)}
            </div>
          </div>
        )}
        {view === 'menu' && <button className="pm-cancel" onClick={onClose}>Cancel</button>}
      </div>
    </div>
  );
}

const lostHint = (mine, what) => mine ? `It may have been lost when the server restarted. Tap ⋮ and choose Delete to remove this ${what}.` : '';

// ---- Instagram-style profile reels. Swipe the viewer (not the whole profile). -----------------------
function ReelViewer({ initial, reels, onClose, onChange, onOpenOwner, onRemove, canManage }) {
  const notify = useUI(s => s.notify);
  const me = useAuth(s => s.user);
  const [menuOpen, setMenuOpen] = useState(false);
  const list = reels?.length ? reels : [initial];
  const [index, setIndex] = useState(() => Math.max(0, list.findIndex(p => p.id === initial.id)));
  const [patches, setPatches] = useState({});
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(false);
  const [commentOpen, setCommentOpen] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [mediaError, setMediaError] = useState(false);
  const videoRef = useRef(null);
  const touchStart = useRef(null);
  const wheelAt = useRef(0);
  const busy = useRef(false);
  const base = list[Math.min(index, list.length - 1)] || initial;
  const post = { ...base, ...(patches[base.id] || {}) };
  useEffect(() => {
    const t = setTimeout(() => { api.logReel('post', post.id).catch(() => {}); }, 2000);
    return () => clearTimeout(t);
  }, [post.id]);
  const src = post.video || post.src; // Backend intentionally sends video URL in `video`, not `src`.
  const comments = useAsync(() => api.postComments(post.id), [post.id]);

  useEffect(() => {
    const onKey = e => {
      if (e.key === 'Escape') { if (commentOpen) setCommentOpen(false); else onClose(); }
      if (!commentOpen && e.key === 'ArrowDown') step(1);
      if (!commentOpen && e.key === 'ArrowUp') step(-1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [commentOpen, index, list.length, onClose]);

  useEffect(() => {
    setMediaError(!src);
    setPaused(false);
    const el = videoRef.current;
    if (!el || !src) return;
    el.currentTime = 0;
    el.muted = muted;
    el.play().catch(() => setPaused(true));
    const onVisibility = () => {
      if (document.hidden) el.pause();
      else if (!paused) el.play().catch(() => {});
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => { document.removeEventListener('visibilitychange', onVisibility); el.pause(); };
  }, [post.id, src]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (commentOpen) el.pause();
    else if (!paused && !document.hidden) el.play().catch(() => {});
  }, [commentOpen]);

  const step = direction => {
    if (commentOpen) return;
    setIndex(i => Math.max(0, Math.min(list.length - 1, i + direction)));
  };
  const patchPost = patch => {
    setPatches(old => ({ ...old, [post.id]: { ...old[post.id], ...patch } }));
    onChange?.({ ...post, ...patch });
  };
  const like = async () => {
    if (busy.current) return;
    busy.current = true;
    const was = !!post.liked;
    patchPost({ liked: !was, likes: Math.max(0, Number(post.likes || 0) + (was ? -1 : 1)) });
    try {
      const r = await (was ? api.unlikePost(post.id) : api.likePost(post.id));
      patchPost({ liked: r.liked, likes: r.likes });
    } catch (e) { patchPost({ liked: was, likes: post.likes }); notify(errMsg(e)); }
    finally { busy.current = false; }
  };
  const save = async () => {
    const was = !!post.saved;
    patchPost({ saved: !was });
    try { await (was ? api.unsavePost(post.id) : api.savePost(post.id)); }
    catch (e) { patchPost({ saved: was }); notify(errMsg(e)); }
  };
  const share = async () => {
    const message = await shareLink({ title: `${post.owner.name} on Send ME/U`, url: postLink(post.id) });
    if (message) notify(message);
  };
  const sendComment = async e => {
    e.preventDefault();
    const body = text.trim(); if (!body || sending) return;
    setSending(true);
    try {
      const c = await api.commentPost(post.id, body);
      comments.setData(prev => [...(prev || []), c]);
      patchPost({ comments: Number(post.comments || 0) + 1 });
      setText('');
    } catch (e) { notify(errMsg(e)); }
    finally { setSending(false); }
  };
  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) el.play().then(() => setPaused(false)).catch(() => {});
    else { el.pause(); setPaused(true); }
  };

  return (
    <div className="smu-reels-viewer" role="dialog" aria-modal="true" aria-label="Reels viewer">
      <div className="smu-reels-header">
        <button type="button" aria-label="Back" onClick={onClose}><ArrowLeft size={25}/></button>
        <strong>Reels</strong>
        <span>{index + 1} / {list.length}</span>
        <button type="button" className="smu-reels-more" aria-label="More options" aria-haspopup="dialog" onClick={() => { videoRef.current?.pause(); setMenuOpen(true); }}><MoreVertical size={24}/></button>
      </div>
      <div className="smu-reels-stage"
        onTouchStart={e => { touchStart.current = { y: e.touches[0].clientY, x: e.touches[0].clientX }; }}
        onTouchEnd={e => {
          if (!touchStart.current || commentOpen) return;
          const dy = e.changedTouches[0].clientY - touchStart.current.y;
          const dx = e.changedTouches[0].clientX - touchStart.current.x;
          touchStart.current = null;
          if (Math.abs(dy) > 55 && Math.abs(dy) > Math.abs(dx) * 1.3) step(dy < 0 ? 1 : -1);
        }}
        onWheel={e => {
          if (Math.abs(e.deltaY) < 20 || Date.now() - wheelAt.current < 500 || commentOpen) return;
          wheelAt.current = Date.now(); step(e.deltaY > 0 ? 1 : -1);
        }}
      >
        {src && !mediaError && <TagLayer key={`l-${post.id}`} people={post.tagged} />}
        <div className="pv-reel">{post.voice && <VoicePlay key={post.id} src={post.voice} />}<TaggedButton key={`t-${post.id}`} people={post.tagged} /></div>
        {src && (
          <video key={post.id} ref={videoRef} className="smu-reels-video" src={src}
            poster={post.poster || undefined} autoPlay muted={muted} loop playsInline preload="auto"
            onError={() => setMediaError(true)} onClick={togglePlay} aria-label={post.altText || 'Tap to pause or play reel'} />
        )}
        {(!src || mediaError) && <div className="smu-reels-error" role="alert"><ImageOff size={34} /><b>This reel is no longer available</b><span>{lostHint(me?.id === post.userId, 'reel')}</span></div>}
        {paused && !mediaError && <button className="smu-reels-centerplay" aria-label="Play reel" onClick={togglePlay}><Play size={36} fill="currentColor"/></button>}
        <div className="smu-reels-meta">
          <button className="smu-reels-owner" onClick={() => onOpenOwner?.(post.owner)}>@{post.owner.handle?.replace(/^@/, '') || post.owner.name}</button>
          {post.caption && <p>{post.caption}</p>}
          <small>Swipe up for next reel</small>
        </div>
        <div className="smu-reels-actions">
          <button aria-label={post.liked ? 'Unlike reel' : 'Like reel'} onClick={like}><Heart size={29} fill={post.liked ? '#ff486a' : 'none'} color={post.liked ? '#ff486a' : 'white'}/><small>{post.hideLikes && me?.id !== post.userId ? '' : post.likes || 0}</small></button>
          {!post.commentsOff && <button aria-label="Comments" onClick={() => setCommentOpen(true)}><MessageCircle size={29}/><small>{post.comments || 0}</small></button>}
          <button aria-label="Share reel" onClick={share}><Send size={29}/></button>
          <button aria-label={post.saved ? 'Unsave reel' : 'Save reel'} onClick={save}><Bookmark size={29} fill={post.saved ? 'white' : 'none'}/></button>
          <button aria-label={muted ? 'Unmute reel' : 'Mute reel'} onClick={() => { setMuted(m => !m); if (videoRef.current) videoRef.current.muted = !muted; }}>{muted ? <VolumeX size={27}/> : <Volume2 size={27}/>}</button>
          <button aria-label={paused ? 'Play reel' : 'Pause reel'} onClick={togglePlay}>{paused ? <Play size={27}/> : <Pause size={27}/>}</button>
        </div>
      </div>
      {menuOpen && <PostMenu post={post} canManage={canManage} onClose={() => { setMenuOpen(false); if (!paused) videoRef.current?.play().catch(() => {}); }} onChanged={patchPost} onRemoved={p => { setMenuOpen(false); onRemove?.(p); onClose(); }} />}
      {commentOpen && (
        <div className="smu-reels-comment-backdrop" onClick={() => setCommentOpen(false)}>
          <section className="smu-reels-comment-sheet" role="dialog" aria-label="Reel comments" onClick={e => e.stopPropagation()}>
            <header><strong>Comments ({post.comments || 0})</strong><button aria-label="Close comments" onClick={() => setCommentOpen(false)}><X size={22}/></button></header>
            <div className="smu-reels-comments">
              {comments.loading && !comments.data && <p>Loading comments…</p>}
              {comments.error && <p>{comments.error}</p>}
              {(comments.data || []).map(c => <p key={c.id}><strong>{c.name}</strong> {c.text}</p>)}
              {!comments.loading && !comments.error && !(comments.data || []).length && <p>No comments yet.</p>}
            </div>
            <form onSubmit={sendComment}><input placeholder="Add a comment…" maxLength={500} value={text} onChange={e => setText(e.target.value)}/><button disabled={!text.trim() || sending}>Post</button></form>
          </section>
        </div>
      )}
    </div>
  );
}

// ---- full post / video viewer --------------------------------------------------------------------------------------
export function PostViewer({ post, reels = [], onClose, onChange, onOpenOwner, onRemove, canManage }) {
  return post.type === 'video'
    ? <ReelViewer initial={post} reels={reels} onClose={onClose} onChange={onChange} onOpenOwner={onOpenOwner} onRemove={onRemove} canManage={canManage} />
    : <PhotoViewer initial={post} onClose={onClose} onChange={onChange} onOpenOwner={onOpenOwner} onRemove={onRemove} canManage={canManage} />;
}

function PhotoViewer({ initial, onClose, onChange, onOpenOwner, onRemove, canManage }) {
  const notify = useUI((s) => s.notify);
  const me = useAuth((s) => s.user);
  const [menuOpen, setMenuOpen] = useState(false);
  const [broken, setBroken] = useState(false);
  const [post, setPost] = useState(initial);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const inputRef = useRef(null);
  const comments = useAsync(() => api.postComments(initial.id), [initial.id]);
  const video = post.type === 'video';

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const update = (patch) => setPost((p) => ({ ...p, ...patch }));
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } onChange?.(post); }, [post]); // eslint-disable-line
  const like = async () => {
    if (busy.current) return; busy.current = true;
    const was = post.liked;
    update({ liked: !was, likes: post.likes + (was ? -1 : 1) });
    try { const r = await (was ? api.unlikePost(post.id) : api.likePost(post.id)); update({ liked: r.liked, likes: r.likes }); }
    catch (e) { update({ liked: was, likes: post.likes }); notify(errMsg(e)); }
    finally { busy.current = false; }
  };
  const save = async () => {
    const was = post.saved; update({ saved: !was });
    try { await (was ? api.unsavePost(post.id) : api.savePost(post.id)); notify(was ? 'Removed from saved' : 'Saved'); }
    catch (e) { update({ saved: was }); notify(errMsg(e)); }
  };
  const share = async () => { const m = await shareLink({ title: `${post.owner.name} on SendMeU`, url: postLink(post.id) }); if (m) notify(m); };
  const send = async () => {
    const t = text.trim(); if (!t || sending) return;
    setSending(true);
    try {
      const c = await api.commentPost(post.id, t);
      comments.setData((d) => [...(d || []), c]); update({ comments: post.comments + 1 }); setText(''); clearAsyncCache();
    } catch (e) { notify(errMsg(e)); } finally { setSending(false); }
  };

  return (
    <div className={`pv ${video ? 'video' : ''}`} role="dialog" aria-modal="true" aria-label={video ? 'Video' : 'Post'}>
      <header className="pv-head">
        <button className="icon-btn" aria-label="Close" onClick={onClose}><ArrowLeft size={22} /></button>
        <b>{video ? 'Video' : 'Post'}</b>
        <button className="icon-btn pv-more" aria-label="More options" aria-haspopup="dialog" onClick={() => setMenuOpen(true)}><MoreVertical size={22} /></button>
      </header>
      <div className="pv-scroll">
        <button className="pv-owner" onClick={() => onOpenOwner?.(post.owner)} aria-label={`Open ${post.owner.name}'s profile`}>
          <span className="avr"><img src={post.owner.avatar} alt="" /></span>
          <span className="meta"><b>{post.owner.name}{post.owner.verified && <Verified size={15} />}</b><small>{timeAgo(post.createdAt)}</small></span>
        </button>
        <div className="pv-media">
        {post.voice && <VoicePlay src={post.voice} />}
        <TaggedButton people={post.tagged} />
          {!broken && <TagLayer people={post.tagged} />}
          {video && post.src
            ? <video src={post.src} poster={post.poster} controls playsInline preload="metadata" />
            : broken
              ? <div className="pv-broken" role="alert"><ImageOff size={34} /><b>This {video ? 'video' : 'photo'} is no longer available</b><span>{lostHint(me?.id === post.userId, video ? 'video' : 'post')}</span></div>
              : <img src={video ? post.poster : post.src} alt={post.altText || post.caption || `Post by ${post.owner.name}`} onError={() => setBroken(true)} />}
          {!broken && (video ? post.src || post.poster : post.src) && <Watermark />}
          {video && !post.src && <span className="pv-play" aria-hidden><Play size={34} fill="currentColor" /></span>}
          {video && post.duration && <span className="pf-badge"><Play size={13} fill="currentColor" />{post.duration}</span>}
        </div>
        <div className="pv-actions">
          <button className={`like ${post.liked ? 'on' : ''}`} aria-pressed={post.liked} aria-label={post.liked ? 'Unlike' : 'Like'} onClick={like}><Heart size={26} fill={post.liked ? 'currentColor' : 'none'} /></button>
          {!post.commentsOff && <button aria-label="Comment" onClick={() => inputRef.current?.focus()}><MessageCircle size={26} /></button>}
          <button aria-label="Share" onClick={share}><Send size={25} /></button>
          <button className={`end ${post.saved ? 'on' : ''}`} aria-pressed={post.saved} aria-label={post.saved ? 'Remove from saved' : 'Save'} onClick={save}><Bookmark size={25} fill={post.saved ? 'currentColor' : 'none'} /></button>
        </div>
        {post.publishAt && <p className="pv-none">Scheduled for {new Date(post.publishAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}. Only you can see it until then.</p>}
        {(!post.hideLikes || me?.id === post.userId) && <div className="pv-likes">{post.likes === 1 ? '1 like' : `${post.likes.toLocaleString()} likes`}</div>}
        {post.caption && <p className="pv-cap"><b>{post.owner.name}</b> {post.caption}</p>}
        <div className="pv-date">{new Date(post.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</div>
        {post.commentsOff ? <p className="pv-none">Comments are turned off.</p> : <>
        <h4 className="pv-ch">Comments{post.comments > 0 ? ` (${post.comments})` : ''}</h4>
        {comments.loading && !comments.data && <ListSkeleton n={2} />}
        {comments.error && <ErrorState message={comments.error} onRetry={comments.reload} />}
        {!comments.loading && !comments.error && (comments.data || []).length === 0 && <p className="pv-none">No comments yet. Be the first.</p>}
        {(comments.data || []).map((c) => (
          <div key={c.id} className="pv-c">
            <span className="avr"><img src={c.avatar} alt="" /></span>
            <p><b>{c.name}</b> {c.text}<small>{timeAgo(c.at)}</small></p>
          </div>
        ))}
        </>}
      </div>
      {menuOpen && <PostMenu post={post} canManage={canManage} onClose={() => setMenuOpen(false)} onChanged={update} onRemoved={p => { setMenuOpen(false); onRemove?.(p); onClose(); }} />}
      {!post.commentsOff && <form className="pv-compose" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <input ref={inputRef} value={text} maxLength={500} onChange={(e) => setText(e.target.value)} placeholder="Add a comment…" aria-label="Add a comment" />
        <button type="submit" disabled={!text.trim() || sending}>Post</button>
      </form>}
    </div>
  );
}
