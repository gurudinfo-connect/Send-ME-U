// My Uploads: what the signed-in person has posted in one channel.
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Trash2, X } from 'lucide-react';
import { api, errMsg } from '../services/api';
import { useUI } from '../store';
import { clearAsyncCache } from '../components/ui';

export default function ChannelUploads() {
  const { id } = useParams();
  const nav = useNavigate();
  const notify = useUI((s) => s.notify);
  const [items, setItems] = useState([]);
  const [next, setNext] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [view, setView] = useState(null);

  const load = useCallback(async (before) => {
    setLoading(true); setError('');
    try {
      const feed = await api.channelClips(id, before, true);
      setItems((cur) => (before ? [...cur, ...(feed.items || [])] : feed.items || []));
      setNext(feed.nextBefore || null);
    } catch (e) { setError(errMsg(e)); }
    finally { setLoading(false); }
  }, [id]);
  useEffect(() => {
    load();
    api.channels().then((all) => setName(all.find((c) => String(c.id) === String(id))?.name || '')).catch(() => {});
  }, [id, load]);

  const remove = async () => {
    if (!window.confirm('Remove this upload?')) return;
    try {
      await api.deleteChannelClip(id, view.id);
      clearAsyncCache();
      setItems((cur) => cur.filter((c) => c.id !== view.id));
      setView(null);
      notify('Upload removed');
    } catch (e) { notify(errMsg(e)); }
  };

  return (
    <div className="screen chup-page">
      <header className="chclips-header">
        <button type="button" onClick={() => nav(`/channels/${encodeURIComponent(id)}`)} aria-label="Back to channel"><ArrowLeft size={23} /></button>
        <div className="chclips-heading"><strong>My Uploads</strong><small style={{ display: 'block' }}>{name}</small></div>
      </header>
      <main className="chup-grid">
        {items.map((c) => (
          <button type="button" key={c.id} onClick={() => setView(c)} aria-label={c.title || c.caption || 'Open upload'}>
            {c.kind === 'text' ? <p>{c.caption}</p>
              : c.kind === 'image' || c.thumbnailUrl ? <img src={c.thumbnailUrl || c.mediaUrl} alt="" />
                : <video src={c.mediaUrl} preload="metadata" muted playsInline />}
          </button>
        ))}
        {loading && <div className="chup-note">Loading...</div>}
        {error && <div className="chup-note" role="alert">{error} <button type="button" onClick={() => load()}>Retry</button></div>}
        {!loading && !error && !items.length && <div className="chup-note">You have not uploaded anything here yet</div>}
        {!loading && next && <button type="button" className="chup-more" onClick={() => load(next)}>Load more</button>}
      </main>
      {view && (
        <div className="chup-view" role="dialog" aria-modal="true" aria-label="Upload">
          <header>
            <button type="button" onClick={() => setView(null)} aria-label="Close"><X /></button>
            <button type="button" onClick={remove} aria-label="Delete"><Trash2 /></button>
          </header>
          {view.kind === 'image' && <img src={view.mediaUrl} alt={view.title || 'Vision'} />}
          {(view.kind || 'video') === 'video' && <video src={view.mediaUrl} controls autoPlay playsInline />}
          {view.caption && <p>{view.caption}</p>}
        </div>
      )}
    </div>
  );
}
