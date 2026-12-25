import { tokenStore } from '../services/api';

// Stories I chose to hide from my Daily row. Saved on this device, separately for each account.
const key = () => `hidden-stories:${tokenStore.getUser()?.id || 'me'}`;
export const ownerOf = (s) => s.userId || s.id;
export const getHidden = () => { try { return JSON.parse(localStorage.getItem(key())) || []; } catch { return []; } };
export const setHidden = (id, on) => {
  const next = getHidden().filter((x) => x !== id);
  if (on) next.push(id);
  try { localStorage.setItem(key(), JSON.stringify(next)); } catch { /* storage full */ }
  return next;
};
