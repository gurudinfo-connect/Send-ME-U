import { useEffect, useState } from 'react';
import { Plus, X, Check, Trash2 } from 'lucide-react';
import { Button, Modal, useAsync } from '../components/ui';
import { api, errMsg } from '../services/api';
import { useUI } from '../store';
import { t } from '../i18n';

// The round "Highlights" strip on a profile: saved stories that stay up after the 24 hours are over.
// On my own profile the first circle is "New": pick stories from my story archive, name the highlight, done.
export default function ProfileHighlights({ userId, isMe }) {
  const notify = useUI((s) => s.notify);
  const r = useAsync(() => api.highlights(userId), [userId]);
  const list = Array.isArray(r.data) ? r.data : [];
  const [view, setView] = useState(null);     // { h, i }
  const [making, setMaking] = useState(null); // { sel:Set, title, busy }
  const archive = useAsync(() => (making ? api.archivedStories() : Promise.resolve([])), [!!making]);

  const create = async () => {
    const title = making.title.trim(); if (!title) return notify('Give your highlight a name');
    if (!making.sel.size) return notify('Choose at least one story');
    setMaking({ ...making, busy: true });
    try { await api.createHighlight(title, [...making.sel]); setMaking(null); notify('Highlight added'); r.reload?.(); }
    catch (e) { setMaking((m) => ({ ...m, busy: false })); notify(errMsg(e)); }
  };
  const remove = async (h) => {
    try { await api.deleteHighlight(h.id); setView(null); notify('Highlight deleted'); r.reload?.(); } catch (e) { notify(errMsg(e)); }
  };

  if (!isMe && !list.length) return null; // nothing to show on someone else's profile
  const stories = Array.isArray(archive.data) ? archive.data : [];
  return (
    <section className="hl-strip" aria-label={t('Highlights')}>
      {isMe && (
        <button type="button" className="hl-item" onClick={() => setMaking({ sel: new Set(), title: '' })}>
          <span className="hl-ring new"><Plus size={26} /></span><small>New</small>
        </button>
      )}
      {list.map((h) => (
        <button key={h.id} type="button" className="hl-item" onClick={() => setView({ h, i: 0 })}>
          <span className="hl-ring">{h.cover ? <img src={h.cover} alt="" /> : <i />}</span><small>{h.title}</small>
        </button>
      ))}

      {view && <HighlightViewer view={view} setView={setView} isMe={isMe} onDelete={() => remove(view.h)} />}

      <Modal open={!!making} onClose={() => setMaking(null)} title="New highlight">
        {making && (
          <>
            <input className="hl-title" placeholder="Highlight name" maxLength={30} aria-label="Highlight name" value={making.title} onChange={(e) => setMaking({ ...making, title: e.target.value })} />
            <p className="muted" style={{ margin: '4px 2px 8px', fontSize: 13.5 }}>Choose stories from your archive.</p>
            {archive.loading && !archive.data && <p className="muted" style={{ textAlign: 'center' }}>Loading…</p>}
            {!archive.loading && !stories.length && <p className="muted" style={{ textAlign: 'center', padding: '10px 0' }}>Your archive is empty. Archive a story from the story viewer first, then it can be saved here.</p>}
            <div className="hl-pick">
              {stories.map((s) => {
                const on = making.sel.has(s.id);
                return (
                  <button key={s.id} type="button" role="checkbox" aria-checked={on} className={`hl-cell ${on ? 'on' : ''}`} onClick={() => { const sel = new Set(making.sel); on ? sel.delete(s.id) : sel.add(s.id); setMaking({ ...making, sel }); }}>
                    {s.type === 'text' ? <span className="hl-text" style={{ background: s.bg || '#2f6bff' }}>{s.text}</span> : <img src={s.thumb || s.src} alt="" />}
                    {on && <b><Check size={16} strokeWidth={3} /></b>}
                  </button>
                );
              })}
            </div>
            <Button loading={making.busy} onClick={create} style={{ marginTop: 12 }}>{making.sel.size ? `Add ${making.sel.size} to highlight` : 'Add to highlight'}</Button>
          </>
        )}
      </Modal>
    </section>
  );
}

function HighlightViewer({ view, setView, isMe, onDelete }) {
  const { h, i } = view; const items = h.items || []; const it = items[i];
  const close = () => setView(null);
  const step = (d) => { const n = i + d; if (n < 0) return; if (n >= items.length) return close(); setView({ h, i: n }); };
  useEffect(() => {
    if (!it || it.type === 'video') return undefined;
    const id = setTimeout(() => step(1), 5000); // photos and text move on by themselves
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, h.id]);
  if (!it) return null;
  return (
    <div className="hl-view" role="dialog" aria-modal="true" aria-label={h.title}>
      <div className="hl-bars">{items.map((x, k) => <i key={x.id} className={k < i ? 'done' : k === i ? 'cur' : ''} />)}</div>
      <header><b>{h.title}</b>{isMe && <button type="button" aria-label="Delete highlight" onClick={onDelete}><Trash2 size={22} /></button>}<button type="button" aria-label="Close" onClick={close}><X size={24} /></button></header>
      <div className="hl-stage">
        {it.type === 'video' ? <video key={it.id} src={it.src} autoPlay playsInline onEnded={() => step(1)} />
          : it.type === 'text' ? <p style={{ background: it.bg || '#2f6bff' }}>{it.text}</p>
            : <img key={it.id} src={it.src} alt="" />}
        <button type="button" className="prev" aria-label="Previous" onClick={() => step(-1)} />
        <button type="button" className="next" aria-label="Next" onClick={() => step(1)} />
      </div>
    </div>
  );
}
