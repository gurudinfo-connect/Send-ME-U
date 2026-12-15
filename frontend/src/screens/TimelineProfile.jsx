import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Settings,
  Share2,
  Pencil,
  Camera,
  UserRound
} from 'lucide-react';

import { useAuth, useUI } from '../store';
import { api, errMsg } from '../services/api';
import ProfilePosts from '../components/ProfilePosts';
import { PeopleSheet } from '../profile/ProfileParts';

export default function TimelineProfile() {
  const nav = useNavigate();
  const user = useAuth(s => s.user);
  const setUser = useAuth(s => s.setUser);
  const notify = useUI(s => s.notify);

  const name = user?.name || 'My Profile';
  const handle = (user?.handle || '').replace(/^@/, '');
  const avatar = user?.avatar;
  const avatarInput = useRef(null);
  const [sheet, setSheet] = useState(null); // 'followers' | 'following'
  const [avatarBusy, setAvatarBusy] = useState(false);

  const pickAvatar = async e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type && !file.type.startsWith('image/')) {
      notify('Please choose a photo');
      return;
    }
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

  const shareProfile = async () => {
    const url = handle
      ? `https://sendmeu.app/@${handle}`
      : window.location.href;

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
        <button
          type="button"
          aria-label="Back to Timeline"
          onClick={() => nav('/timeline')}
        >
          <ArrowLeft size={24} />
        </button>

        <h2>{handle || 'My Timeline Profile'}</h2>

        <button
          type="button"
          aria-label="Share profile"
          onClick={shareProfile}
        >
          <Share2 size={22} />
        </button>

        <button
          type="button"
          aria-label="Edit profile"
          onClick={() => nav('/profile/edit')}
        >
          <Pencil size={22} />
        </button>
      </header>

      <main className="scroll timeline-me-scroll">
        <section className="timeline-me-hero">
          <div className="timeline-me-top">
            <button
              type="button"
              className="timeline-me-avatar"
              aria-label="Change profile photo"
              disabled={avatarBusy}
              onClick={() => avatarInput.current?.click()}
            >
              {avatar ? (
                <img src={avatar} alt={name} />
              ) : (
                <UserRound size={48} />
              )}
              <span className="tm-cam"><Camera size={14} /></span>
              {avatarBusy && <span className="tm-busy">…</span>}
              <input
                ref={avatarInput}
                type="file"
                accept="image/*"
                hidden
                onChange={pickAvatar}
              />
            </button>

            <div className="timeline-me-stats">
              <div>
                <strong>{user.posts ?? 0}</strong>
                <span>Posts</span>
              </div>
              <div role="button" tabIndex={0} style={{ cursor: 'pointer' }} onClick={() => setSheet('followers')}>
                <strong>{user.followers ?? 0}</strong>
                <span>Followers</span>
              </div>
              <div role="button" tabIndex={0} style={{ cursor: 'pointer' }} onClick={() => setSheet('following')}>
                <strong>{user.following ?? 0}</strong>
                <span>Following</span>
              </div>
            </div>
          </div>

          <h1>{name}</h1>
          <p className="timeline-me-handle">
            @{handle}
          </p>

          {(user.bio || user.about) && (
            <p className="timeline-me-bio">
              {user.bio || user.about}
            </p>
          )}

          <button
            type="button"
            className="timeline-me-edit"
            onClick={() => nav('/profile/edit')}
          >
            <Settings size={17} />
            Edit Profile
          </button>
        </section>

        {/* Only this Timeline Profile displays the creator */}
        <ProfilePosts onChanged={refreshCounts} />
      </main>

      {sheet && (
        <PeopleSheet
          title={sheet === 'followers' ? 'Followers' : 'Following'}
          userId={user.id}
          kind={sheet}
          onClose={() => setSheet(null)}
          onOpen={x => { setSheet(null); if (!x.isMe) nav(`/people/${x.id}`); }}
        />
      )}
    </div>
  );
}