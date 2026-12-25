import { useEffect, useRef, useState } from 'react';
import { X, Bookmark, Check, Eye } from 'lucide-react';
import { api, errMsg } from '../services/api';
import { useUI } from '../store';

// Opens a one-time snap. Opening it uses up the view: the server will not hand the file out a second time,
// unless the viewer taps Save, which keeps the snap in the chat for them.
//   onChange(patch)  -> update the message in the chat (state becomes 'opened', then 'saved' with its src)
//   onClose()        -> viewer closed
export default function SnapViewer({ msg, convoId, name, onChange, onClose }) {
  const notify = useUI((s) => s.notify);
  const [data, setData] = useState(null);   // { src, type, poster }
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [ended, setEnded] = useState(false);
  const closed = useRef(false);

  useEffect(() => {
    let alive = true;
    api.openSnap(convoId, msg.id)
      .then((d) => { if (!alive) return; setData(d); setSaved(!!d.saved); onChange?.({ snap: { state: d.saved ? 'saved' : 'opened' } }); })
      .catch((e) => {
        if (!alive) return;
        const gone = (e?.response?.status || e?.status) === 410;
        notify(gone ? 'This Vision has already been opened' : errMsg(e));
        if (gone) onChange?.({ snap: { state: 'opened' } });
        onClose();
      });
    return () => { alive = false; };
  }, []); // eslint-disable-line

  const finish = () => {
    if (closed.current) return; closed.current = true;
    if (data) api.closeSnap(convoId, msg.id).catch(() => {}); // lets the server delete the file now that it has been seen
    onClose();
  };
  // leaving the screen counts as closing it
  useEffect(() => {
    const h = () => { if (document.hidden) finish(); };
    document.addEventListener('visibilitychange', h);
    return () => document.removeEventListener('visibilitychange', h);
  }); // eslint-disable-line

  const save = async () => {
    if (saved || saving) return;
    setSaving(true);
    try {
      const dto = await api.saveSnap(convoId, msg.id);
      setSaved(true);
      onChange?.(dto?.src ? { ...dto, snap: { state: 'saved' } } : { snap: { state: 'saved' }, src: data?.src, poster: data?.poster });
      notify('Saved in the chat');
    } catch (e) { notify(errMsg(e)); } finally { setSaving(false); }
  };

  const video = (data?.type || msg.type) === 'video';
  return (
    <div className="sv" role="dialog" aria-modal="true" aria-label="Vision" onContextMenu={(e) => e.preventDefault()}>
      <header className="sv-top">
        <span className="sv-who"><Eye size={16} /> {msg.from === 'me' ? 'My Vision' : name || 'Vision'} · view once</span>
        <button className="icon-btn" aria-label="Close Vision" onClick={finish}><X size={26} /></button>
      </header>
      <div className="sv-stage" onClick={() => !video && finish()}>
        {!data && <div className="sv-wait">Opening…</div>}
        {data && !video && <img src={data.src} alt="Vision" draggable={false} />}
        {data && video && (
          <video src={data.src} poster={data.poster || undefined} autoPlay playsInline controlsList="nodownload noplaybackrate" disablePictureInPicture onEnded={() => setEnded(true)} onError={() => { notify('Could not play this snap'); finish(); }} />
        )}
        {ended && <div className="sv-end">That was it. Tap Save to keep it.</div>}
      </div>
      <footer className="sv-bottom">
        {data && <button className={`sv-save ${saved ? 'on' : ''}`} onClick={save} disabled={saving} aria-label="Save Vision in chat">{saved ? <><Check size={20} /> Saved in chat</> : <><Bookmark size={20} /> {saving ? 'Saving…' : 'Save'}</>}</button>}
        <small>{saved ? 'This Vision now stays in your chat.' : 'It disappears when you close it, unless you save it.'}</small>
      </footer>
    </div>
  );
}
