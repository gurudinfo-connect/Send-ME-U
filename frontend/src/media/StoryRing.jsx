import { useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { useAsync } from '../components/ui';
import './media.css';

/** Active stories I'm allowed to see, keyed by the owner's user id. */
export function useStoryRings() {
  const stories = useAsync(() => api.stories(), []);
  const map = {};
  for (const g of Array.isArray(stories.data) ? stories.data : []) if (!g.mine && g.items?.length) map[g.userId] = g;
  return map;
}

/** Wraps a profile photo: draws the story ring and opens the story on tap. Without a story the photo behaves as before. */
export default function StoryRing({ story, name, children }) {
  const nav = useNavigate();
  if (!story) return children;
  const open = (e) => { e.preventDefault(); e.stopPropagation(); nav(`/stories?u=${encodeURIComponent(story.id)}`); };
  return (
    <span className={`story-wrap ${story.seen ? 'seen' : ''}`} role="button" tabIndex={0} aria-label={`View ${name}'s story`}
      onClickCapture={open} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') open(e); }}>{children}</span>
  );
}
