import { Phone, CalendarDays } from 'lucide-react';

// Swiggy-style partition at the top of the Calls page: [ Calls | Schedule ].
// Fully controlled — the page swaps its content in place when a tab is tapped.
const TABS = [
  { key: 'calls', label: 'Calls', Icon: Phone },
  { key: 'schedule', label: 'Schedule', Icon: CalendarDays },
];
export default function CallsTabs({ value, onChange }) {
  return (
    <div className="ct-row" role="tablist" aria-label="Calls and schedule">
      {TABS.map(({ key, label, Icon }) => {
        const on = value === key;
        return (
          <button key={key} type="button" role="tab" id={`ct-${key}`} aria-selected={on} aria-controls={`ct-panel-${key}`}
            className={`ct-tab ${on ? 'on' : ''}`} onClick={() => !on && onChange(key)}>
            <span className="ct-ic"><Icon size={26} strokeWidth={2.1} /></span>
            <span className="ct-lb">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
