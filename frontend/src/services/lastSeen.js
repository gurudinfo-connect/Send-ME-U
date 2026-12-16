// "last seen today at 10:32", "last seen yesterday at 21:05", "last seen 14 Dec".
// Returns '' when the other person hides it (the server sends no time), so nothing is shown instead of a wrong "recently".
export function lastSeenText(iso) {
  if (!iso) return '';
  const d = new Date(iso); if (Number.isNaN(+d)) return '';
  const now = new Date(); const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const hm = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const diff = (day(now) - day(d)) / 864e5;
  if (diff <= 0) return `last seen today at ${hm}`;
  if (diff === 1) return `last seen yesterday at ${hm}`;
  return `last seen ${d.toLocaleDateString([], { day: 'numeric', month: 'short' })}`;
}
