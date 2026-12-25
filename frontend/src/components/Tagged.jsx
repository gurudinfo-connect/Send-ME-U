import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { AtSign, X } from 'lucide-react';

// The @ button on a post or story; tapping it lists the tagged people.
export function TaggedButton({ people, onOpenChange }) {
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  if (!people?.length) return null;
  const show = (v) => { setOpen(v); onOpenChange?.(v); };
  const hold = (e) => e.stopPropagation();
  return (
    <span onPointerDown={hold} onPointerUp={hold} onClick={hold}>
      <button type="button" className="tg-btn" aria-label={`${people.length} tagged`} onClick={() => show(true)}><AtSign size={16} /> {people.length}</button>
      {open && createPortal(
        <div className="story-manage-mask" style={{ zIndex: 10000 }} onClick={() => show(false)}>
          <section className="story-manage-sheet" role="dialog" aria-label="Tagged people" onClick={hold}>
            <div className="story-manage-title"><strong>Tagged people</strong><button type="button" aria-label="Close" onClick={() => show(false)}><X size={22} /></button></div>
            <div className="story-manage-list">
              {people.map((p) => (
                <button type="button" className="story-manage-person" key={p.id} onClick={() => { show(false); nav(`/people/${p.id}`); }}><img src={p.avatar} alt="" /><span>{p.name}</span></button>
              ))}
            </div>
          </section>
        </div>, document.body)}
    </span>
  );
}
