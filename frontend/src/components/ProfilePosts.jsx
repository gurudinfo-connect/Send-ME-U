import { useEffect, useMemo, useRef, useState } from 'react';
import { VoiceRecorder } from './PostVoice';
import { createPortal } from 'react-dom';
import { Plus, SlidersHorizontal, ChevronRight, Camera, Video, Images, Clapperboard, Tag, X, Archive, ChevronDown, ChevronLeft, Check, FolderOpen } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { useAuth, useUI } from '../store';
import { api, errMsg, uploadErrMsg } from '../services/api';
import { PostGrid, PostViewer } from '../profile/ProfileParts';
import { clearAsyncCache } from './ui';
import { MentionPicker, MentionStrip, TagLayer, tagSpot, userName } from './Mention';
import { MoreOptions, NO_OPTIONS, scheduleProblem } from './PostOptions';
import { drawTall } from '../media/camera';
import { t } from '../i18n';
import { gallery as snapGallery, asFile } from '../streaks/gallery';


const TABS = [
  ['posts', 'Posts', Images],
  ['reels', 'Reels', Clapperboard],
  ['tagged', 'Tagged', Tag],
  ['archived', 'Archive', Archive]
];

// Some Android pickers (and .mov / .3gp / .mkv / HEIC files) report an EMPTY mime type, which made every such
// file get rejected with "Please choose a video". Fall back to the file extension.
const isVideoFile = f => /^video\//.test(f?.type || '') || (!f?.type && /\.(mp4|m4v|mov|3gp|3gpp|webm|mkv|avi)$/i.test(f?.name || ''));
const isImageFile = f => /^image\//.test(f?.type || '') || (!f?.type && /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(f?.name || ''));

export default function ProfilePosts({ onChanged }) {
  const user = useAuth(s => s.user);
  const notify = useUI(s => s.notify);

  const [tab, setTab] = useState('posts');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [counts, setCounts] = useState({ posts: null, reels: null, tagged: null });

  // createType: null | post | reel     step: pick (gallery grid) | details (caption + tags)
  const [createType, setCreateType] = useState(null);
  const [step, setStep] = useState('pick');
  const [picks, setPicks] = useState([]);      // media available in the grid: { id, file, url, video }
  const [selId, setSelId] = useState(null);
  const [file, setFile] = useState(null);
  const [caption, setCaption] = useState('');
  const [voice, setVoice] = useState(null);
  const [tags, setTags] = useState([]);
  const [opts, setOpts] = useState(NO_OPTIONS);
  const [moreOpen, setMoreOpen] = useState(false);
  const [posting, setPosting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [cameraError, setCameraError] = useState('');

  const fileInput = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const previewUrl = useMemo(
  () => file ? URL.createObjectURL(file) : null,
  [file]
);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  // Hooks must run at component top level, never inside openCamera.
  useEffect(() => {
    if (!cameraOpen || !videoRef.current || !streamRef.current) return;
    videoRef.current.srcObject = streamRef.current;
    videoRef.current.play().catch(() => {});
  }, [cameraOpen, cameraError]);

  useEffect(() => {
    if (!user?.id) return;

    let active = true;
    setLoading(true);

    api.userPosts(user.id, tab)
      .then(result => {
        if (active) setItems(result.items || []);
      })
      .catch(error => {
        if (active) notify(errMsg(error));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [user?.id, tab]);

  // numbers shown next to Posts / Reels / Tagged
  const loadCounts = () => {
    if (!user?.id) return;
    ['posts', 'reels', 'tagged'].forEach(k => {
      api.userPosts(user.id, k).then(r => setCounts(c => ({ ...c, [k]: (r.items || []).length }))).catch(() => {});
    });
  };
  useEffect(() => { loadCounts(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [user?.id]);

  const refreshPosts = async () => {
    if (!user?.id) return;
    clearAsyncCache();
    const result = await api.userPosts(user.id, tab);
    setItems(result.items || []);
    loadCounts();
  };

  const selectFile = selected => {
    if (!selected) return;
    const isVid = isVideoFile(selected);
    if (createType === 'reel' && !isVid) {
      notify('Please choose a video for your reel');
      return;
    }
    if (!isVid && !isImageFile(selected)) {
      notify('Please choose a photo or video');
      return;
    }

    const entry = { id: 'c' + Date.now().toString(36), file: selected, url: URL.createObjectURL(selected), video: isVid, owned: true };
    setPicks(old => [entry, ...old]);
    setFile(selected);
    setSelId(entry.id);
    stopCamera();
    setCameraOpen(false);
  };

  const chooseGallery = () => {
    if (!fileInput.current) return;
    fileInput.current.value = '';
    fileInput.current.removeAttribute('capture');
    fileInput.current.accept =
      createType === 'reel' ? 'video/*' : 'image/*,video/*';
    fileInput.current.multiple = true;
    fileInput.current.click();
  };

  const stopCamera = () => {
    if (recorderRef.current?.state === 'recording') {
      recorderRef.current.ondataavailable = null;
      recorderRef.current.onstop = null;
      recorderRef.current.stop();
    }
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    recorderRef.current = null;
    setRecording(false);
  };

  const openCamera = async () => {
    setCameraError('');

    // Android/iOS native app: request system camera capture
    if (Capacitor.isNativePlatform()) {
      const input = fileInput.current;
      if (!input) return;
      input.value = '';
      input.accept = createType === 'reel' ? 'video/*' : 'image/*';
      input.multiple = false;
      input.setAttribute('capture', 'environment');
      input.click();
      return;
    }

    // Browser: use live camera preview
    setCameraOpen(true);


    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera requires HTTPS or localhost.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: createType === 'reel'
      });
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch (error) {
      setCameraError(error.message || 'Cannot access camera');
    }
  };

  const takePhoto = () => {
    const video = videoRef.current;
    if (!video?.videoWidth) return;

    const canvas = drawTall(video);

    canvas.toBlob(blob => {
      if (blob) {
        selectFile(new File(
          [blob],
          'sendme-post-' + Date.now() + '.jpg',
          { type: 'image/jpeg' }
        ));
      }
    }, 'image/jpeg', 0.9);
  };

  const startRecording = () => {
    if (!streamRef.current || !window.MediaRecorder) {
      notify('Video recording is not available in this browser');
      return;
    }

    try {
      const types = [
        'video/mp4',
        'video/webm;codecs=vp8,opus',
        'video/webm'
      ];
      const mimeType = types.find(t => MediaRecorder.isTypeSupported(t));

      const recorder = new MediaRecorder(
        streamRef.current,
        mimeType ? { mimeType } : undefined
      );

      chunksRef.current = [];

      recorder.ondataavailable = event => {
        if (event.data.size) chunksRef.current.push(event.data);
      };

      recorder.onstop = () => {
        const type = recorder.mimeType || 'video/webm';
        const blob = new Blob(chunksRef.current, { type });
        const ext = type.includes('mp4') ? 'mp4' : 'webm';

        if (blob.size) {
          selectFile(new File(
            [blob],
            'sendme-reel-' + Date.now() + '.' + ext,
            { type }
          ));
        }
      };

      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch (error) {
      notify(error.message || 'Could not start recording');
    }
  };

  const stopRecording = () => {
    if (recorderRef.current?.state === 'recording') {
      recorderRef.current.stop();
      setRecording(false);
    }
  };

  const revokePicks = list => list.forEach(x => { if (x.owned) URL.revokeObjectURL(x.url); });

  const resetCreator = () => {
    stopCamera();
    setCameraOpen(false);
    setFile(null);
    setSelId(null);
    setCaption('');
    setVoice(null);
    setTags([]);
    setOpts(NO_OPTIONS);
    setMoreOpen(false);
    setStep('pick');
    setPicks(old => { revokePicks(old); return []; });
  };

  const openCreator = type => {
    resetCreator();
    setCreateType(type);
    // photos saved from the in-app camera show up in the grid too
    snapGallery.list().then(rows => {
      const snaps = rows.slice(0, 60).map(r => ({ id: r.id, file: asFile(r), url: URL.createObjectURL(r.blob), video: false, owned: true }));
      setPicks(old => [...old, ...snaps]);
    }).catch(() => {});
  };

  const closeCreator = () => {
    resetCreator();
    setCreateType(null);
  };

  const switchMode = type => {
    if (type === createType) return;
    setCreateType(type);
    if (type === 'reel' && file && !isVideoFile(file)) { setFile(null); setSelId(null); }
  };

  // add files from the device picker (several at once) and select the first one
  const addFiles = list => {
    const reel = createType === 'reel';
    const ok = Array.from(list || []).filter(f => reel ? isVideoFile(f) : (isImageFile(f) || isVideoFile(f)));
    if (!ok.length) { notify(reel ? 'Please choose a video for your reel' : 'Please choose a photo or video'); return; }
    const added = ok.map(f => ({ id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), file: f, url: URL.createObjectURL(f), video: isVideoFile(f), owned: true }));
    setPicks(old => [...added, ...old]);
    setFile(added[0].file);
    setSelId(added[0].id);
  };

  const choosePick = pick => { setFile(pick.file); setSelId(pick.id); };

  // tags: picked from the search row, or by typing @name in the caption
  const toggleTag = p => setTags(old => old.some(x => x.id === p.id) ? old.filter(x => x.id !== p.id) : old.length >= 10 ? old : [...old, p]);
  const moveTag = (id, x, y) => setTags(old => old.map(p => p.id === id ? { ...p, x, y } : p));
  const typing = /(?:^|\s)@([\p{L}\p{N}._]*)$/u.exec(caption)?.[1];
  const mentionInCaption = p => {
    setCaption(c => c.replace(/@[\p{L}\p{N}._]*$/u, `@${userName(p)} `));
    if (!tags.some(x => x.id === p.id)) toggleTag(p);
  };

  // A video can have no server-generated poster if ffmpeg is absent.
  // Capture one client-side frame so new reels still show in the profile grid.
  const makeReelPoster = async videoFile => {
    if (!isVideoFile(videoFile)) return null;
    const objectUrl = URL.createObjectURL(videoFile);
    const el = document.createElement('video');
    el.preload = 'auto';
    el.muted = true;
    el.playsInline = true;
    try {
      el.src = objectUrl;
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Poster extraction timed out')), 6000);
        el.onloadeddata = () => {
          clearTimeout(timer);
          if (el.duration > 0.4) { el.currentTime = 0.35; }
          else resolve();
        };
        el.onseeked = () => { clearTimeout(timer); resolve(); };
        el.onerror = () => { clearTimeout(timer); reject(new Error('Video preview unavailable')); };
        el.load();
      });
      if (!el.videoWidth || !el.videoHeight) return null;
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 720 / Math.max(el.videoWidth, el.videoHeight));
      canvas.width = Math.round(el.videoWidth * scale);
      canvas.height = Math.round(el.videoHeight * scale);
      canvas.getContext('2d').drawImage(el, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.78));
      return blob ? new File([blob], 'reel-poster.jpg', { type: 'image/jpeg' }) : null;
    } catch { return null; }
    finally { el.pause(); el.removeAttribute('src'); el.load(); URL.revokeObjectURL(objectUrl); }
  };

  const publish = async () => {
    if (!file || posting) return;
    const late = scheduleProblem(opts);
    if (late) { notify(late); return; }

    setPosting(true);
    setProgress(0);
    try {
      const poster = isVideoFile(file) ? await makeReelPoster(file) : null;
      const created = await api.createPost({ file, poster, kind: createType === 'reel' ? 'reel' : 'post', caption, tags: tags.map(p => p.id), tagPos: Object.fromEntries(tags.map((p, i) => { const at = tagSpot(p, i); return [p.id, [at.x, at.y]]; })), commentsOff: opts.commentsOff, hideLikes: opts.hideLikes, altText: opts.altText, publishAt: opts.schedule ? new Date(opts.when).toISOString() : '', onProgress: (p, prep) => { setProgress(p || 0); if (prep != null) setStatus(`Optimising video… ${prep}%`); }, onStatus: setStatus });
      if (voice && created?.id) await api.addPostVoice(created.id, voice).catch(() => notify('Posted, but your voice could not be added'));
      if (opts.toStory && !opts.schedule) {
        setStatus('Adding to your story…');
        await api.createStory({ file, caption, mentions: tags.map(p => p.id), filter: 'none', transform: { rot: 0, flip: false, zoom: 1, x: 0, y: 0, fit: 'contain' }, overlay: { strokes: [], items: [] }, audience: { id: 'contacts', ids: [] } })
          .catch(e => notify(`Posted, but not added to your story: ${errMsg(e)}`));
      }
      const scheduled = opts.schedule;
      const targetTab = createType === 'reel' ? 'reels' : 'posts';

      closeCreator();
      clearAsyncCache();
      setTab(targetTab);

      const result = await api.userPosts(user.id, targetTab);
      setItems(result.items || []);
      onChanged?.();
      notify(scheduled ? 'Scheduled. Only you can see it until then.' : 'Published successfully');
    } catch (error) {
      notify(uploadErrMsg(error));
    } finally {
      setPosting(false);
      setProgress(0);
      setStatus('');
    }
  };

  // deleted, archived or restored: it leaves the list I am looking at
  const removePost = gone => {
    clearAsyncCache();
    setItems(old => old.filter(p => p.id !== gone.id));
    onChanged?.();
  };

  const updateViewedPost = updated => {
    setItems(old => old.map(p =>
      p.id === updated.id ? { ...p, ...updated } : p
    ));
  };

  return (
    <section className="my-posts-section">
      <div className="my-posts-tabs" role="tablist" aria-label="Profile content">
        {TABS.map(([key, label, Icon]) => (
          <button
            type="button"
            role="tab"
            aria-label={t(label)}
            title={t(label)}
            aria-selected={tab === key}
            className={tab === key ? 'active' : ''}
            key={key}
            onClick={() => setTab(key)}
          >
            <Icon size={22} strokeWidth={1.9} />
            {(key === 'posts' || key === 'reels') && counts[key] != null && <b className="mp-count">{counts[key]}</b>}
          </button>
        ))}
      </div>

      {(tab === 'posts' || tab === 'reels') && (
      <button
        type="button"
        className="my-posts-fab"
        aria-label="Create a post or reel"
        title="Create Post or Reel"
        onClick={() => openCreator('post')}
      >
        <Plus size={30} strokeWidth={2.5} />
      </button>
      )}

      <div className="my-posts-content">
        {loading ? (
          <p className="muted">Loading {tab}...</p>
        ) : items.length ? (
          <PostGrid items={items} onOpen={setViewing} />
        ) : (
          <p className="muted">
            {tab === 'posts'
              ? 'No posts yet'
              : tab === 'reels'
                ? 'No reels yet'
                : tab === 'archived'
                  ? 'Posts and reels you archive are kept here. Only you can see them.'
                  : 'Posts you are tagged in will appear here'}
          </p>
        )}
      </div>

      {viewing && (
        <PostViewer
          post={viewing}
          reels={items.filter(p => p.type === 'video')}
          onClose={() => setViewing(null)}
          onChange={updateViewedPost}
          onRemove={removePost}
          canManage={tab !== 'tagged'}
          onOpenOwner={() => setViewing(null)}
        />
      )}

      {createType && createPortal(
        <div className="cx-root" role="dialog" aria-modal="true" aria-label={createType === 'reel' ? 'New reel' : 'New post'}>
          <input
            ref={fileInput}
            type="file"
            hidden
            multiple
            accept={createType === 'reel' ? 'video/*' : 'image/*,video/*'}
            onChange={e => {
              addFiles(e.target.files);
              e.target.value = '';
            }}
          />

          <header className="cx-head">
            <button type="button" className="cx-icon" aria-label={step === 'details' ? 'Back' : 'Close'}
              onClick={() => (step === 'details' ? setStep('pick') : closeCreator())} disabled={posting}>
              {step === 'details' ? <ChevronLeft size={26} /> : <X size={26} />}
            </button>
            <h2>{createType === 'reel' ? 'New reel' : 'New post'}</h2>
            {step === 'pick' ? (
              <button type="button" className="cx-next" disabled={!file} onClick={() => setStep('details')}>Next</button>
            ) : (
              <button type="button" className="cx-next" disabled={!file || posting} onClick={publish}>
                {posting ? (progress > 0 && progress < 100 ? `${progress}%` : '…') : 'Share'}
              </button>
            )}
          </header>

          {step === 'pick' ? (
            <>
              <div className={'cx-preview' + (createType === 'reel' ? ' reel' : '')}>
                {file ? (
                  isVideoFile(file)
                    ? <video key={selId} src={previewUrl} autoPlay muted loop playsInline />
                    : <img src={previewUrl} alt="Selected" />
                ) : (
                  <p>{createType === 'reel' ? 'Choose a video for your reel' : 'Choose a photo or video for your post'}</p>
                )}
              </div>

              <div className="cx-bar">
                <span className="cx-recents">Recents <ChevronDown size={18} /></span>
                <button type="button" className="cx-pill" onClick={chooseGallery}>
                  <FolderOpen size={16} /> Gallery
                </button>
              </div>

              <div className={'cx-grid' + (createType === 'reel' ? ' reel' : '')}>
                <button type="button" className="cx-tile cx-cam" onClick={openCamera} aria-label={createType === 'reel' ? 'Record video' : 'Take photo'}>
                  {createType === 'reel' ? <Video size={30} /> : <Camera size={30} />}
                </button>
                {picks.filter(x => (createType === 'reel' ? x.video : true)).map(x => (
                  <button type="button" key={x.id} className={'cx-tile' + (selId === x.id ? ' sel' : '')} onClick={() => choosePick(x)} aria-label="Select media">
                    {x.video
                      ? <video src={x.url + '#t=0.1'} preload="metadata" muted playsInline />
                      : <img src={x.url} alt="" loading="lazy" />}
                    {selId === x.id && <i className="cx-check"><Check size={14} strokeWidth={3} /></i>}
                  </button>
                ))}
                <button type="button" className="cx-tile cx-add" onClick={chooseGallery}>
                  <Images size={26} />
                  <span>{createType === 'reel' ? 'Pick videos' : 'Pick media'}</span>
                </button>
              </div>
            </>
          ) : (
            <div className="cx-details">
              <div className={'cx-thumb' + (createType === 'reel' ? ' reel' : '')}>
                {file && (isVideoFile(file)
                  ? <video src={previewUrl} controls playsInline />
                  : <img src={previewUrl} alt="Selected post" />)}
                <TagLayer people={tags} onMove={moveTag} />
              </div>
              {tags.length > 0 && <p className="cx-muted tl-hint">Drag a name to place it on the {createType}</p>}

              <VoiceRecorder value={voice} onChange={setVoice} notify={notify} />

              <textarea
                placeholder="Write a caption... type @ to mention"
                value={caption}
                maxLength={2200}
                onChange={e => setCaption(e.target.value)}
              />
              {typing != null && <MentionStrip term={typing} selected={tags.map(p => p.id)} onPick={mentionInCaption} />}

              <h3>Tag friends</h3>
              <MentionPicker chosen={tags} onToggle={toggleTag} />

              <button type="button" className="po-more" onClick={() => setMoreOpen(true)}>
                <SlidersHorizontal size={20} /> <span>More options{opts.schedule && opts.when ? ' · Scheduled' : ''}</span> <ChevronRight size={20} />
              </button>

              {posting && (
                <div className="cx-progress" aria-live="polite">
                  <div style={{ width: Math.max(4, progress) + '%' }} />
                  <span>{progress > 0 && progress < 100 ? `Uploading… ${progress}%` : progress >= 100 ? 'Finishing…' : (status || 'Preparing…')}</span>
                </div>
              )}
            </div>
          )}

          {step === 'pick' && (
            <nav className="cx-modes" role="tablist" aria-label="Create type">
              <button type="button" role="tab" aria-selected={createType === 'post'} className={createType === 'post' ? 'on' : ''} onClick={() => switchMode('post')}>POST</button>
              <button type="button" role="tab" aria-selected={createType === 'reel'} className={createType === 'reel' ? 'on' : ''} onClick={() => switchMode('reel')}>REEL</button>
            </nav>
          )}

          {moreOpen && <MoreOptions value={opts} onChange={setOpts} kind={createType} onClose={() => setMoreOpen(false)} />}

          {cameraOpen && (
            <div className="cx-camera">
              {cameraError ? <p role="alert">{cameraError}</p> : <div className="cam-916-box"><video ref={videoRef} autoPlay muted playsInline className="cam-916" /></div>}
              <div className="cx-cam-actions">
                <button type="button" className="cx-cancel" onClick={() => { stopCamera(); setCameraOpen(false); }}>Cancel</button>
                {!cameraError && (
                  <button type="button" className={'cx-shutter' + (recording ? ' rec' : '')}
                    aria-label={createType === 'post' ? 'Capture photo' : recording ? 'Stop recording' : 'Start recording'}
                    onClick={createType === 'post' ? takePhoto : recording ? stopRecording : startRecording} />
                )}
              </div>
            </div>
          )}
        </div>,
        document.body
      )}
    </section>
  );
}