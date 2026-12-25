// Message ticks, used inside a chat and in the chat list.
// ✓ sent (the other person is offline)  ·  ✓✓ delivered (they were online / have come online)  ·  🔥 ✓✓ seen / opened
import { useId } from 'react';
import { Check, CheckCheck } from 'lucide-react';

export default function Ticks({ status, size = 17 }) {
  const id = 'flame' + useId().replace(/[^a-zA-Z0-9]/g, '');
  if (status === 'read') {
    return (
      <CheckCheck size={size} color={`url(#${id})`} strokeWidth={3} className="tick seen" aria-label="Seen">
        {/* the colours of the 🔥 streak flame: red-orange at the bottom, yellow at the top */}
        <defs>
          <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="12" y1="19" x2="12" y2="6">
            <stop offset="0" stopColor="#ff7a00" /><stop offset=".55" stopColor="#ffa800" /><stop offset="1" stopColor="#ffe234" />
          </linearGradient>
        </defs>
      </CheckCheck>
    );
  }
  if (status === 'delivered') return <CheckCheck size={size} strokeWidth={2.4} className="tick delivered" aria-label="Delivered" />;
  if (status === 'sent') return <Check size={size - 1} strokeWidth={2.4} className="tick sent" aria-label="Sent" />;
  return null;
}
