import { useRef, useState } from 'react';
import { ArrowLeft, Camera, Image as ImageIcon, Pencil, Smile, Trash2, X } from 'lucide-react';
import { api, errMsg } from '../services/api';
import { clearAsyncCache } from './ui';
import { groupAvatar, isDefaultAvatar } from '../services/defaultAvatar';
import { useUI } from '../store';
import ImageCropper from '../media/ImageCropper';

const EMOJIS = ['😀', '😎', '🥳', '😍', '🤩', '😇', '🤗', '😂', '🔥', '❤️', '💙', '⭐', '🌈', '🎉', '🎶', '⚽', '🏏', '🎮', '📚', '✈️', '🍕', '🍔', '☕', '🌴', '🐶', '🐱', '🦁', '🐼', '🦋', '🌸', '🚀', '💼', '🏠', '👨‍👩‍👧‍👦', '👫', '🤝', '💪', '🙏', '🎓', '🎂'];
const COLORS = ['#1236c9', '#0a78ff', '#22a06b', '#f59e0b', '#ff5a1f', '#e11d74', '#7c3aed', '#334155'];

// Draws the chosen emoji on a coloured square and turns it into an image file the normal upload can take.
function emojiToFile(emoji, color) {
  const size = 512;
  const cv = document.createElement('canvas'); cv.width = size; cv.height = size;
  const g = cv.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, size, size);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `${size * 0.56}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  g.fillText(emoji, size / 2, size / 2 + size * 0.04);
  return new Promise((resolve, reject) => cv.toBlob((b) => (b ? resolve(new File([b], 'group-icon.png', { type: 'image/png' })) : reject(new Error('Could not make the picture'))), 'image/png'));
}

/**
 * Full-screen group picture. Admins get a pencil in the header; it opens the same options as WhatsApp:
 * Camera, Gallery, Emoji & stickers (and a bin to remove the current picture).
 * `convo` is the conversation, `onChanged(updatedConversation)` is called after a successful change.
 */
export default function GroupIconViewer({ convo, canEdit, onClose, onChanged }) {
  const notify = useUI((s) => s.notify);
  const camRef = useRef(null); const galRef = useRef(null);
  const [sheet, setSheet] = useState(null); // 'opts' | 'emoji'
  const [busy, setBusy] = useState(false);
  const [emoji, setEmoji] = useState('😀'); const [color, setColor] = useState(COLORS[0]);

  const src = convo.avatar || groupAvatar(convo.name);
  const hasCustom = !!convo.avatar && !isDefaultAvatar(convo.avatar);

  const done = (updated, msg) => { clearAsyncCache(); onChanged?.(updated); notify(msg); };
  const upload = async (file) => {
    if (!file) return;
    if (file.type && !file.type.startsWith('image/')) return notify('Please choose a photo');
    setBusy(true); setSheet(null);
    try { done(await api.setGroupAvatar(convo.id, file), 'Group icon updated'); } catch (e) { notify(errMsg(e)); } finally { setBusy(false); }
  };
  const [crop, setCrop] = useState(null);
  const pick = (e) => {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    if (f.type && !f.type.startsWith('image/')) return notify('Please choose a photo');
    setSheet(null); setCrop(f);
  };
  const useEmoji = async () => { try { await upload(await emojiToFile(emoji, color)); } catch (e) { notify(errMsg(e)); } };
  const remove = async () => {
    setBusy(true); setSheet(null);
    try { done(await api.removeGroupAvatar(convo.id), 'Group icon removed'); } catch (e) { notify(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <div className="gi-view" role="dialog" aria-modal="true" aria-label="Group icon">
      <header className="gi-bar">
        <button type="button" aria-label="Back" onClick={onClose}><ArrowLeft size={24} /></button>
        <h2>Group icon</h2>
        {canEdit && <button type="button" aria-label="Change group icon" disabled={busy} onClick={() => setSheet('opts')}><Pencil size={22} /></button>}
      </header>
      <div className="gi-img"><img src={src} alt={convo.name} />{busy && <span className="gi-busy">Updating…</span>}</div>

      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
      <input ref={galRef} type="file" accept="image/*" hidden onChange={pick} />
      {crop && <ImageCropper file={crop} aspect={1} onCancel={() => setCrop(null)} onDone={(f) => { setCrop(null); upload(f); }} />}

      {sheet && (
        <div className="gi-scrim" onClick={() => setSheet(null)}>
          <div className="gi-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="gi-grab" />
            {sheet === 'opts' ? (
              <>
                <div className="gi-sh-head">
                  <button type="button" aria-label="Close" onClick={() => setSheet(null)}><X size={24} /></button>
                  <b>Group icon</b>
                  {hasCustom ? <button type="button" aria-label="Remove group icon" onClick={remove}><Trash2 size={22} /></button> : <span style={{ width: 24 }} />}
                </div>
                <button type="button" className="gi-act" onClick={() => camRef.current?.click()}><Camera size={22} />Camera</button>
                <button type="button" className="gi-act" onClick={() => galRef.current?.click()}><ImageIcon size={22} />Gallery</button>
                <button type="button" className="gi-act" onClick={() => setSheet('emoji')}><Smile size={22} />Emoji &amp; stickers</button>
              </>
            ) : (
              <>
                <div className="gi-sh-head">
                  <button type="button" aria-label="Back" onClick={() => setSheet('opts')}><ArrowLeft size={24} /></button>
                  <b>Emoji &amp; stickers</b>
                  <span style={{ width: 24 }} />
                </div>
                <div className="gi-prev" style={{ background: color }}><span>{emoji}</span></div>
                <div className="gi-colors" role="radiogroup" aria-label="Background colour">
                  {COLORS.map((c) => <button key={c} type="button" role="radio" aria-checked={c === color} aria-label={c} className={c === color ? 'on' : ''} style={{ background: c }} onClick={() => setColor(c)} />)}
                </div>
                <div className="gi-emojis">
                  {EMOJIS.map((e) => <button key={e} type="button" className={e === emoji ? 'on' : ''} onClick={() => setEmoji(e)}>{e}</button>)}
                </div>
                <button type="button" className="gi-done" onClick={useEmoji}>Use as group icon</button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
