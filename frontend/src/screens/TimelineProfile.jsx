import { useEffect, useRef, useState } from 'react';
import PremiumRibbon from '../premium/PremiumRibbon';
import { useNavigate } from 'react-router-dom';
import {
  Settings,
  Share2,
  Pencil,
  Plus,
  UserRound,
  Link2,
  QrCode,
  ScanLine,
  UserCircle2,
  CircleDot,
  Camera,
  Images,
  Trash2
} from 'lucide-react';

import { useAuth, useUI } from '../store';
import { useAsync, Modal, Watermark } from '../components/ui';
import { api, errMsg } from '../services/api';
import ProfilePosts from '../components/ProfilePosts';
import { PeopleSheet } from '../profile/ProfileParts';
import ProfileHighlights from '../profile/ProfileHighlights';
import { t } from '../i18n';
import ImageCropper from '../media/ImageCropper';

// Visually hidden but still clickable, so mobile browsers open the picker (display:none can be ignored)
const HIDDEN_FILE = { position: 'fixed', width: 1, height: 1, opacity: 0, pointerEvents: 'none', left: 0, top: 0 };

export default function TimelineProfile() {
  const nav = useNavigate();
  const user = useAuth(s => s.user);
  const setUser = useAuth(s => s.setUser);
  const notify = useUI(s => s.notify);

  const name = user?.name || 'My Profile';
  const handle = (user?.handle || '').replace(/^@/, '');
  const avatar = user?.avatar;
  const avatarInput = useRef(null);
  const avatarCam = useRef(null);      // "Change photo" > Take photo
  const [photoSheet, setPhotoSheet] = useState(false);   // "Edit avatar": picks a new profile photo
  const storyInput = useRef(null);    // tap on the photo: picks a photo / video for a new story
  const [sheet, setSheet] = useState(null); // 'followers' | 'following'
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [menu, setMenu] = useState(false);  // long-press menu (big photo + actions)
  const [qr, setQr] = useState(null);       // data-URL of the profile QR code
  const [shareQr, setShareQr] = useState(null); // QR shown in the Share sheet
  const [shareOpen, setShareOpen] = useState(false);

  // Does this account have an active story right now? Only then does the coloured ring show around the photo.
  const stories = useAsync(() => api.stories(), []);
  const myStory = (Array.isArray(stories.data) ? stories.data : []).find(g => g.mine && g.items?.length);
  const hasStory = !!myStory;
  // the server always flags your own stories as "seen", so the ring for your own story never turns grey
  const storySeen = false;

  // long-press (≈0.45 s) opens the menu; a short tap opens the gallery. `pressed` stops the tap that ends a long-press.
  const press = useRef({ timer: 0, fired: false });
  const startPress = () => {
    press.current.fired = false;
    clearTimeout(press.current.timer);
    press.current.timer = setTimeout(() => {
      press.current.fired = true;
      try { navigator.vibrate?.(15); } catch { /* not supported */ }
      setMenu(true);
    }, 450);
  };
  const endPress = () => clearTimeout(press.current.timer);
  useEffect(() => () => clearTimeout(press.current.timer), []);
  const tapAvatar = () => {
    if (press.current.fired) { press.current.fired = false; return; }
    if (!avatarBusy) storyInput.current?.click();
  };

  // gallery → story editor (the chosen file is handed over so the editor opens straight on it)
  const pickStory = e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^(image|video)\//.test(file.type)) { notify('Please choose a photo or video'); return; }
    nav('/stories/new', { state: { file } });
  };

  const [avatarCrop, setAvatarCrop] = useState(null);
  const pickAvatar = e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type && !file.type.startsWith('image/')) {
      notify('Please choose a photo');
      return;
    }
    setAvatarCrop(file);
  };

  const uploadAvatarFile = async file => {
    setAvatarCrop(null);
    setAvatarBusy(true);
    try {
      const updated = await api.uploadAvatar(file);
      setUser({ ...user, ...updated });
      notify('Profile photo updated');
    } catch (error) {
      notify(errMsg(error));
    } finally {
      setAvatarBusy(false);
    }
  };

  // after a post / reel is published or removed, refresh the Posts counter
  const refreshCounts = async () => {
    try {
      const fresh = await api.me();
      if (fresh) setUser({ ...useAuth.getState().user, ...fresh });
    } catch { /* counter updates next time */ }
  };

  const profileUrl = handle ? `https://sendmeu.app/@${handle}` : window.location.href;

  const copyLink = async () => {
    try { await navigator.clipboard.writeText(profileUrl); notify('Profile link copied'); } catch { notify(profileUrl); }
    setMenu(false);
  };
  const showQr = async () => {
    setMenu(false);
    try {
      const QR = (await import('qrcode')).default;
      setQr(await QR.toDataURL(profileUrl, { width: 640, margin: 2, errorCorrectionLevel: 'M' }));
    } catch { notify('Could not create the QR code'); }
  };
  // Share: the sheet shows a QR code of the profile link, plus the usual share / copy actions
  const openShare = async () => {
    try {
      const QR = (await import('qrcode')).default;
      setShareQr(await QR.toDataURL(profileUrl, { width: 640, margin: 2, errorCorrectionLevel: 'M' }));
      setShareOpen(true);
    } catch { notify('Could not create the QR code'); }
  };
  // The picker must open inside the tap itself: mobile browsers (iOS Safari especially) block a file dialog opened from a timer.
  // "Edit avatar" opens the avatar creator (build a 3D-style avatar, or use a photo from the gallery)
  const editAvatar = () => { setMenu(false); nav('/profile/avatar'); };
  const changePhoto = () => { setMenu(false); setPhotoSheet(true); };
  const photoFromCamera = () => { avatarCam.current?.click(); setPhotoSheet(false); };
  const photoFromGallery = () => { avatarInput.current?.click(); setPhotoSheet(false); };
  const createAvatar = () => { setPhotoSheet(false); nav('/profile/avatar'); };
  const removePhoto = async () => {
    setPhotoSheet(false);
    setAvatarBusy(true);
    try {
      const updated = await api.removeAvatar();
      setUser({ ...useAuth.getState().user, ...(updated || {}), avatar: null });
      notify('Profile photo removed');
    } catch (error) {
      notify(errMsg(error));
    } finally {
      setAvatarBusy(false);
    }
  };
  const viewStory = () => { setMenu(false); if (myStory) nav(`/stories?u=${encodeURIComponent(myStory.id)}`); };

  const shareProfile = async () => {
    const url = profileUrl;

    try {
      if (navigator.share) {
        await navigator.share({
          title: name,
          text: `${name} on Send ME/U`,
          url
        });
      } else {
        await navigator.clipboard.writeText(url);
        notify('Profile link copied');
      }
    } catch {
      // Sharing cancelled
    }
  };

  // always show fresh follower / following / post counts when this screen opens
  useEffect(() => { refreshCounts(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  if (!user) {
    return (
      <div className="screen">
        <p style={{ padding: 24 }}>Please log in to view your profile.</p>
      </div>
    );
  }

  return (
    <div className="screen timeline-me-screen">
      <header className="timeline-me-header">
        <h2>{handle || name}</h2>

        <button
          type="button"
          aria-label="Share profile"
          onClick={openShare}
        >
          <Share2 size={22} />
        </button>

        <button
          type="button"
          aria-label="Scan QR code"
          onClick={() => nav('/scan')}
        >
          <ScanLine size={22} />
        </button>

        <button
          type="button"
          aria-label={t('Settings')}
          onClick={() => nav('/profile/settings')}
        >
          <Settings size={22} />
        </button>
      </header>

      <main className="scroll timeline-me-scroll">
        <section className="timeline-me-hero">
          <div className={`timeline-me-top ${user.isPremium ? 'has-ribbon' : ''}`}>
            {/* Followers sits left of the photo, Following right of it (Posts moved to the tabs below) */}
            <div className="tm-col">
              <div className="timeline-me-stat left" role="button" tabIndex={0} onClick={() => setSheet('followers')} onKeyDown={x => x.key === 'Enter' && setSheet('followers')}>
                <strong>{user.followers ?? 0}</strong>
                <span>{t('Followers')}</span>
              </div>
              <div className="timeline-me-stat left" role="button" tabIndex={0} onClick={() => setSheet('friends')} onKeyDown={x => x.key === 'Enter' && setSheet('friends')}>
                <strong>{user.friends ?? 0}</strong>
                <span>{t('Friends')}</span>
              </div>
            </div>
            <button
              type="button"
              className={`timeline-me-avatar ${hasStory ? (storySeen ? 'has-story seen' : 'has-story') : ''}`}
              aria-label={hasStory ? 'Add to your story. Press and hold for more options' : 'Add a story. Press and hold for more options'}
              disabled={avatarBusy}
              onClick={tapAvatar}
              onPointerDown={startPress}
              onPointerUp={endPress}
              onPointerLeave={endPress}
              onPointerCancel={endPress}
              onContextMenu={x => x.preventDefault()}
            >
              {avatar ? (
                <img src={avatar} alt={name} draggable={false} />
              ) : (
                <UserRound size={48} />
              )}
              <span className="tm-cam"><Plus size={18} strokeWidth={3} /></span>
              {avatarBusy && <span className="tm-busy">…</span>}
              <PremiumRibbon user={user} className="under-dp" />
            </button>
            <input ref={storyInput} type="file" accept="image/*,video/*" hidden onChange={pickStory} />
            <input ref={avatarInput} type="file" accept="image/*" onChange={pickAvatar} style={HIDDEN_FILE} tabIndex={-1} aria-hidden="true" />
            <input ref={avatarCam} type="file" accept="image/*" capture="user" onChange={pickAvatar} style={HIDDEN_FILE} tabIndex={-1} aria-hidden="true" />
            {avatarCrop && <ImageCropper file={avatarCrop} aspect={1} onCancel={() => setAvatarCrop(null)} onDone={uploadAvatarFile} />}

            <div className="tm-col">
              <div className="timeline-me-stat right" role="button" tabIndex={0} onClick={() => setSheet('following')} onKeyDown={x => x.key === 'Enter' && setSheet('following')}>
                <strong>{user.following ?? 0}</strong>
                <span>{t('Following')}</span>
              </div>
              <div className="timeline-me-stat right" role="button" tabIndex={0} onClick={() => setSheet('likes')} onKeyDown={x => x.key === 'Enter' && setSheet('likes')}>
                <strong>{user.profileLikes ?? 0}</strong>
                <span>{t('Likes')}</span>
              </div>
            </div>
          </div>

          <h1>{name}{user.gender && <span className="name-pron">{user.gender}</span>}</h1>
          <p className="timeline-me-handle">
            @{handle}
          </p>

          {(user.bio || user.about) && (
            <p className="timeline-me-bio">
              {user.bio || user.about}
            </p>
          )}

          <div className="tm-actions">
            <button
              type="button"
              className="timeline-me-edit"
              onClick={() => nav('/profile/edit')}
            >
              <Pencil size={17} />
              {t('Edit profile')}
            </button>
            <button
              type="button"
              className="timeline-me-edit"
              onClick={() => nav('/profile/settings')}
            >
              <Settings size={17} />
              {t('Settings')}
            </button>
          </div>
        </section>

        <ProfileHighlights userId={user.id} isMe />

        {/* posts, reels, tagged and archive of this account */}
        <ProfilePosts onChanged={refreshCounts} />
      </main>

      {menu && (
        <div className="tm-pop" role="dialog" aria-modal="true" aria-label="Profile photo options" onClick={() => setMenu(false)}>
          <div className="tm-pop-photo" onClick={x => x.stopPropagation()}>
            {avatar ? <><img src={avatar} alt={name} draggable={false} /><Watermark shape="circle" /></> : <UserRound size={96} />}
          </div>
          <div className="tm-pop-acts" onClick={x => x.stopPropagation()}>
            <button type="button" onClick={() => { setMenu(false); shareProfile(); }}><span><Share2 size={22} /></span>Share profile</button>
            <button type="button" onClick={copyLink}><span><Link2 size={22} /></span>Copy link</button>
            <button type="button" onClick={showQr}><span><QrCode size={22} /></span>QR code</button>
            <button type="button" onClick={changePhoto}><span><Camera size={22} /></span>Change photo</button>
            <button type="button" onClick={editAvatar}><span><UserCircle2 size={22} /></span>Edit avatar</button>
            {hasStory && <button type="button" onClick={viewStory}><span><CircleDot size={22} /></span>View story</button>}
          </div>
        </div>
      )}

      <Modal open={photoSheet} onClose={() => setPhotoSheet(false)} title="Change profile photo">
        <button type="button" className="menu-row" onClick={photoFromCamera}><span className="ic" style={{ background: '#e2ecff', color: '#2f6bff' }}><Camera size={20} /></span><span className="grow">Take photo</span></button>
        <button type="button" className="menu-row" onClick={photoFromGallery}><span className="ic" style={{ background: '#e9e2ff', color: '#1236c9' }}><Images size={20} /></span><span className="grow">Choose from gallery</span></button>
        <button type="button" className="menu-row" onClick={createAvatar}><span className="ic" style={{ background: '#e2f7ec', color: '#0f8a55' }}><UserCircle2 size={20} /></span><span className="grow">Create avatar</span></button>
        {avatar && <button type="button" className="menu-row" onClick={removePhoto}><span className="ic" style={{ background: '#ffe1ec', color: '#ff4d6d' }}><Trash2 size={20} /></span><span className="grow" style={{ color: '#ff4d6d' }}>Remove current photo</span></button>}
      </Modal>

      {shareOpen && (
        <div className="tm-pop qr" role="dialog" aria-modal="true" aria-label="Share profile" onClick={() => setShareOpen(false)}>
          <div className="tm-qr share" onClick={x => x.stopPropagation()}>
            <img src={shareQr} alt={`QR code for @${handle}`} />
            <b>@{handle}</b>
            <small>Scan this with Send ME/U to follow</small>
            <div className="tm-share-acts">
              <button type="button" onClick={() => { setShareOpen(false); shareProfile(); }}>Share link</button>
              <button type="button" onClick={() => { setShareOpen(false); copyLink(); }}>Copy link</button>
            </div>
          </div>
        </div>
      )}

      {qr && (
        <div className="tm-pop qr" role="dialog" aria-modal="true" aria-label="Profile QR code" onClick={() => setQr(null)}>
          <div className="tm-qr" onClick={x => x.stopPropagation()}>
            <img src={qr} alt={`QR code for @${handle}`} />
            <b>@{handle}</b>
            <small>Scan to open this profile</small>
          </div>
        </div>
      )}

      {sheet && (
        <PeopleSheet
          title={{ followers: 'Followers', following: 'Following', friends: 'Friends', likes: 'Profile likes' }[sheet]}
          userId={user.id}
          kind={sheet}
          onClose={() => setSheet(null)}
          onOpen={x => { setSheet(null); if (!x.isMe) nav(`/people/${x.id}`); }}
        />
      )}
    </div>
  );
}