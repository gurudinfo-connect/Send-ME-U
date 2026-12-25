// Opens a tapped https://sendmeu.app/@username link inside the installed app.
import { Capacitor } from '@capacitor/core';
import { parseProfileCode } from '../profileCode';

export function listenProfileLinks(open) {
  if (!Capacitor.isNativePlatform()) return undefined;
  let handle; let dead = false;
  const go = (url) => { const u = parseProfileCode(url); if (u && !dead) open(u); };
  import('@capacitor/app').then(async ({ App }) => {
    handle = await App.addListener('appUrlOpen', ({ url }) => go(url));
    if (dead) handle.remove();
  }).catch(() => {});
  return () => { dead = true; handle?.remove(); };
}
