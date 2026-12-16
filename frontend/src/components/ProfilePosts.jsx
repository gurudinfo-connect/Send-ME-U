import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Camera, Video, Images, Clapperboard, Tag, X, Archive } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { useAuth, useUI } from '../store';
import { api, errMsg, uploadErrMsg } from '../services/api';
import { PostGrid, PostViewer } from '../profile/ProfileParts';
import { clearAsyncCache } from './ui';
import { t } from '../i18n';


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

  // createType: null | choose | post | reel
  const [createType, setCreateType] = useState(null);
  const [file, setFile] = useState(null);
  const [caption, setCaption] = useState('');
  const [tags, setTags] = useState([]);
  const [people, setPeople] = useState([]);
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
    const wantsVideo = createType === 'reel';

    if (wantsVideo && !isVideoFile(selected)) {
      notify('Please choose a video for your reel');
      return;
    }
    if (!wantsVideo && !isImageFile(selected)) {
      notify('Please choose a photo for your post');
      return;
    }

    setFile(selected);
    stopCamera();
    setCameraOpen(false);
  };

  const chooseGallery = () => {
    if (!fileInput.current) return;
    fileInput.current.value = '';
    fileInput.current.removeAttribute('capture');
    fileInput.current.accept =
      createType === 'reel' ? 'video/*' : 'image/*';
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
        video: { facingMode: 'environment' },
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

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);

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

  const openCreator = async type => {
    setCreateType(type);
    setFile(null);
    setCaption('');
    setTags([]);

    if (type !== 'choose') {
      try {
        const result = await api.people();
        setPeople(Array.isArray(result) ? result : []);
      } catch {
        setPeople([]);
      }
    }
  };

  const closeCreator = () => {
    stopCamera();
    setCameraOpen(false);
    setCreateType(null);
    setFile(null);
    setCaption('');
    setTags([]);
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

    setPosting(true);
    setProgress(0);
    try {
      const poster = createType === 'reel' ? await makeReelPoster(file) : null;
      await api.createPost({ file, poster, caption, tags, onProgress: (p, prep) => { setProgress(p || 0); if (prep != null) setStatus(`Optimising video… ${prep}%`); }, onStatus: setStatus });
      const targetTab = createType === 'reel' ? 'reels' : 'posts';

      closeCreator();
      clearAsyncCache();
      setTab(targetTab);

      const result = await api.userPosts(user.id, targetTab);
      setItems(result.items || []);
      onChanged?.();
      notify('Published successfully');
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
            aria-selected={tab === key}
            className={tab === key ? 'active' : ''}
            key={key}
            onClick={() => setTab(key)}
          >
            <Icon size={19} />
            {t(label)}
            {counts[key] != null && <b className="mp-count">{counts[key]}</b>}
          </button>
        ))}
      </div>

      <div className="my-posts-create">
        <button
          type="button"
          className="my-posts-plus"
          aria-label="Create a post or reel"
          onClick={() => openCreator('choose')}
        >
          <Plus size={32} strokeWidth={2.5} />
        </button>
        <span>Create Post or Reel</span>
      </div>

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

      {createType && (
        <div className="my-posts-overlay" role="presentation">
          <div className="my-posts-sheet" role="dialog" aria-modal="true">
            <button className="my-posts-close" onClick={closeCreator} aria-label="Close">
              <X size={24} />
            </button>

            {createType === 'choose' ? (
              <>
                <h2>Create content</h2>
                <button className="my-posts-choice" onClick={() => openCreator('post')}>
                  <Images size={22} /> Create Post
                </button>
                <button className="my-posts-choice" onClick={() => openCreator('reel')}>
                  <Clapperboard size={22} /> Create Reel
                </button>
              </>
            ) : (
              <>
                <h2>{createType === 'post' ? 'Create Post' : 'Create Reel'}</h2>

                <input
                  ref={fileInput}
                  type="file"
                  hidden
                  accept={createType === 'reel' ? 'video/*' : 'image/*'}
                  onChange={e => {
                    selectFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />

                {!file && !cameraOpen && (
                  <div className="my-posts-media-actions">
                    <button type="button" onClick={openCamera}>
                      {createType === 'post'
                        ? <Camera size={22} />
                        : <Video size={22} />}
                      {createType === 'post' ? 'Take Photo' : 'Record Video'}
                    </button>

                    <button type="button" onClick={chooseGallery}>
                      <Images size={22} /> Upload from Gallery
                    </button>
                  </div>
                )}

                {cameraOpen && (
                  <div className="my-posts-camera">
                    {cameraError ? (
                      <p role="alert">{cameraError}</p>
                    ) : (
                      <video ref={videoRef} autoPlay muted playsInline />
                    )}

                    {!cameraError && (
                      <button
                        type="button"
                        onClick={createType === 'post'
                          ? takePhoto
                          : recording ? stopRecording : startRecording}
                      >
                        {createType === 'post'
                          ? 'Capture Photo'
                          : recording ? 'Stop Recording' : 'Start Recording'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        stopCamera();
                        setCameraOpen(false);
                      }}
                    >
                      Cancel Camera
                    </button>
                  </div>
                )}

                {file && (
                  <div className="my-posts-preview">
                    {isVideoFile(file) ? (
                      <video src={previewUrl} controls playsInline />
                    ) : (
                      <img src={previewUrl} alt="Selected post" />
                    )}
                    <button type="button" onClick={() => setFile(null)}>
                      Change media
                    </button>
                  </div>
                )}

                <textarea
                  placeholder="Write a caption..."
                  value={caption}
                  maxLength={2200}
                  onChange={e => setCaption(e.target.value)}
                />

                <h3>Tag friends</h3>
                <div className="my-posts-tags">
                  {people.filter(p => p.friend || p.isFollowing).map(p => (
                    <label key={p.id}>
                      <input
                        type="checkbox"
                        checked={tags.includes(p.id)}
                        disabled={!tags.includes(p.id) && tags.length >= 10}
                        onChange={e => setTags(old =>
                          e.target.checked
                            ? [...old, p.id]
                            : old.filter(id => id !== p.id)
                        )}
                      />
                      <span>{p.name}</span>
                    </label>
                  ))}
                </div>

                <button
                  type="button"
                  className="my-posts-publish"
                  disabled={!file || posting}
                  onClick={publish}
                >
                  {posting ? (progress > 0 && progress < 100 ? `Uploading… ${progress}%` : progress >= 100 ? 'Finishing…' : (status || 'Preparing…')) : 'Publish'}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}