import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Settings,
  Share2,
  Pencil,
  UserRound
} from 'lucide-react';

import { useAuth, useUI } from '../store';
import ProfilePosts from '../components/ProfilePosts';

export default function TimelineProfile() {
  const nav = useNavigate();
  const user = useAuth(s => s.user);
  const notify = useUI(s => s.notify);

  const name = user?.name || 'My Profile';
  const handle = (user?.handle || '').replace(/^@/, '');
  const avatar = user?.avatar;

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
            <div className="timeline-me-avatar">
              {avatar ? (
                <img src={avatar} alt={name} />
              ) : (
                <UserRound size={48} />
              )}
            </div>

            <div className="timeline-me-stats">
              <div>
                <strong>{user.posts ?? 0}</strong>
                <span>Posts</span>
              </div>
              <div>
                <strong>{user.followers ?? 0}</strong>
                <span>Followers</span>
              </div>
              <div>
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
        <ProfilePosts />
      </main>
    </div>
  );
}