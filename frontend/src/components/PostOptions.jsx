// "More options" page of the new post / new reel screen.
import { ChevronLeft, Clock, Heart, MessageCircleOff, CircleDashed, Accessibility } from 'lucide-react';

export const NO_OPTIONS = { schedule: false, when: '', commentsOff: false, hideLikes: false, toStory: false, altText: '' };

// value for <input type="datetime-local"> in the phone's own time zone
const localValue = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
export function scheduleProblem(o) {
  if (!o.schedule) return '';
  const wait = new Date(o.when).getTime() - Date.now();
  return wait >= 2 * 60000 && wait <= 75 * 86400000 ? '' : 'Pick a schedule time between 2 minutes and 75 days from now';
}

function Row({ icon: Icon, title, sub, checked, onChange, disabled }) {
  return (
    <label className={'po-row' + (disabled ? ' off' : '')}>
      <Icon size={22} />
      <span><b>{title}</b>{sub && <small>{sub}</small>}</span>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export function MoreOptions({ value, onChange, kind, onClose }) {
  const set = (patch) => onChange({ ...value, ...patch });
  return (
    <div className="po" role="dialog" aria-modal="true" aria-label="More options">
      <header className="cx-head">
        <button type="button" className="cx-icon" aria-label="Back" onClick={onClose}><ChevronLeft size={26} /></button>
        <h2>More options</h2>
        <button type="button" className="cx-next" onClick={onClose}>Done</button>
      </header>
      <div className="po-body">
        <h4>Sharing preferences</h4>
        <Row icon={Clock} title={`Schedule this ${kind}`} sub="It goes live at the time you choose" checked={value.schedule}
          onChange={(v) => set({ schedule: v, when: v ? value.when || localValue(new Date(Date.now() + 3600000)) : value.when, toStory: v ? false : value.toStory })} />
        {value.schedule && (
          <input type="datetime-local" className="po-when" aria-label="Date and time" value={value.when} min={localValue(new Date(Date.now() + 120000))} max={localValue(new Date(Date.now() + 75 * 86400000))} onChange={(e) => set({ when: e.target.value })} />
        )}

        <h4>How others can interact with your {kind}</h4>
        <Row icon={MessageCircleOff} title="Turn off commenting" sub={`You can change this later from the ⋮ menu of your ${kind}`} checked={value.commentsOff} onChange={(v) => set({ commentsOff: v })} />
        <Row icon={Heart} title={`Hide like count on this ${kind}`} sub="Only you will see the number of likes" checked={value.hideLikes} onChange={(v) => set({ hideLikes: v })} />

        <h4>Automatic sharing</h4>
        <Row icon={CircleDashed} title="Your story" sub={value.schedule ? 'Not available for scheduled posts' : 'Also add it to your story'} checked={value.toStory} disabled={value.schedule} onChange={(v) => set({ toStory: v })} />

        <h4>Accessibility</h4>
        <div className="po-row"><Accessibility size={22} /><span><b>Alt text</b><small>Describes your {kind} for people who use a screen reader</small></span></div>
        <textarea className="po-alt" aria-label="Alt text" maxLength={500} placeholder="Write alt text…" value={value.altText} onChange={(e) => set({ altText: e.target.value })} />
      </div>
    </div>
  );
}
