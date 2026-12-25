// The picture that goes out with a profile link: QR code on top, the person's info below it.
import { Capacitor } from '@capacitor/core';
import { profileLink } from '../profileCode';

const loadImage = (src) => new Promise((resolve) => {
  if (!src) return resolve(null);
  const img = new Image();
  img.crossOrigin = 'anonymous'; // a photo that refuses this is skipped, so the canvas can still be exported
  const t = setTimeout(() => resolve(null), 2500);
  img.onload = () => { clearTimeout(t); resolve(img); };
  img.onerror = () => { clearTimeout(t); resolve(null); };
  img.src = src;
});

const fit = (ctx, text, max) => {
  let s = String(text || '');
  if (ctx.measureText(s).width <= max) return s;
  while (s && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s}…`;
};

export async function profileCardUrl({ name, username, avatar, bio }) {
  const handle = String(username || '').replace(/^@/, '');
  const link = profileLink(handle);
  const QR = (await import('qrcode')).default;
  const [qr, photo] = await Promise.all([
    QR.toDataURL(link, { width: 760, margin: 1, errorCorrectionLevel: 'M' }).then(loadImage),
    loadImage(avatar),
  ]);
  if (!qr) throw new Error('qr');
  await document.fonts?.ready;
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1440;
  const x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 1080, 1440);
  x.drawImage(qr, 160, 80, 760, 760);

  x.save(); x.beginPath(); x.arc(540, 955, 80, 0, Math.PI * 2); x.clip();
  if (photo) {
    const s = Math.min(photo.width, photo.height);
    x.drawImage(photo, (photo.width - s) / 2, (photo.height - s) / 2, s, s, 460, 875, 160, 160);
  } else {
    x.fillStyle = '#1236c9'; x.fillRect(460, 875, 160, 160);
    x.fillStyle = '#ffffff'; x.font = '600 72px Poppins, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText((name || handle).charAt(0).toUpperCase(), 540, 958);
  }
  x.restore();

  x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  const line = (text, y, font, color) => { x.font = font; x.fillStyle = color; x.fillText(fit(x, text, 940), 540, y); };
  line(name || handle, 1120, '700 58px Poppins, sans-serif', '#0b1030');
  line(`@${handle}`, 1180, '500 40px Poppins, sans-serif', '#1236c9');
  if (bio) line(String(bio).replace(/\s+/g, ' '), 1250, '400 34px Poppins, sans-serif', '#4a5070');
  line(link.replace('https://', ''), 1370, '500 34px Poppins, sans-serif', '#0b1030');
  return c.toDataURL('image/png');
}

// Returns a toast message, or null when the share sheet handled it
export async function shareProfileCard(person) {
  const handle = String(person.username || '').replace(/^@/, '');
  const url = profileLink(handle);
  const title = `${person.name || handle} on Send ME/U`;
  const text = `${title}\n${url}`; // the link is in the text too: some apps drop `url` when a picture is attached
  const card = await profileCardUrl(person).catch(() => null);
  try {
    if (Capacitor.isNativePlatform()) {
      const { Share } = await import('@capacitor/share');
      if (!card) { await Share.share({ title, text: title, url }); return null; }
      const { Filesystem, Directory } = await import('@capacitor/filesystem');
      const { uri } = await Filesystem.writeFile({ path: `sendmeu-${handle}.png`, data: card.split(',')[1], directory: Directory.Cache });
      await Share.share({ title, text, files: [uri] });
      return null;
    }
    if (card && navigator.canShare) {
      const file = new File([await (await fetch(card)).blob()], `sendmeu-${handle}.png`, { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title, text }); return null; }
    }
    if (navigator.share) { await navigator.share({ title, url }); return null; }
  } catch (e) {
    if (e?.name === 'AbortError' || /cancel/i.test(e?.message || '')) return null;
  }
  try { await navigator.clipboard.writeText(url); return 'Profile link copied'; } catch { return url; }
}
