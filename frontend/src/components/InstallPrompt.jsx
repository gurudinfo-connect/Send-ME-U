import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';

// "Install app" bottom sheet. Chrome/Edge/Android fire `beforeinstallprompt` when the app is installable;
// iPhone/iPad Safari never do, so there we show the manual "Add to Home Screen" steps instead.
const KEY = 'smu_install_dismissed';
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const snoozed = () => { try { return Date.now() - Number(localStorage.getItem(KEY) || 0) < SNOOZE_MS; } catch { return false; } };

export default function InstallPrompt() {
  const [evt, setEvt] = useState(null);
  const [ios, setIos] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (isStandalone() || snoozed()) return undefined;
    let timer;
    const onPrompt = (e) => { e.preventDefault(); setEvt(e); timer = setTimeout(() => setOpen(true), 2500); };
    const onInstalled = () => { setOpen(false); setEvt(null); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    if (isIOS() && import.meta.env.PROD) { setIos(true); timer = setTimeout(() => setOpen(true), 4000); }
    return () => { clearTimeout(timer); window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, []);

  const dismiss = () => { setOpen(false); try { localStorage.setItem(KEY, String(Date.now())); } catch { /* private mode */ } };
  const install = async () => {
    if (!evt) return;
    setOpen(false);
    try { await evt.prompt(); await evt.userChoice; } catch { /* user closed the browser dialog */ }
    setEvt(null);
  };

  if (!open || (!evt && !ios)) return null;
  return (
    <div role="dialog" aria-label="Install Send ME/U" style={S.wrap}>
      <style>{'@keyframes smuInstallUp{from{transform:translateY(120%);opacity:0}to{transform:none;opacity:1}}'}</style>
      <div style={S.card}>
        <img src="/icon-192.png" alt="" width="48" height="48" style={S.icon} />
        <div style={S.text}>
          <strong style={S.title}>Install Send ME/U</strong>
          <span style={S.sub}>{evt ? 'Open it full screen from your home screen, like a regular app.' : <>Tap <Share size={14} style={{ verticalAlign: '-2px' }} /> Share, then <b>Add to Home Screen</b>.</>}</span>
        </div>
        {evt && <button type="button" onClick={install} style={S.btn}><Download size={16} /> Install</button>}
        <button type="button" onClick={dismiss} aria-label="Not now" style={S.close}><X size={18} /></button>
      </div>
    </div>
  );
}

const S = {
  wrap: { position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 9998, display: 'flex', justifyContent: 'center', padding: '0 12px calc(12px + env(safe-area-inset-bottom, 0px))', pointerEvents: 'none', animation: 'smuInstallUp .35s ease-out' },
  card: { pointerEvents: 'auto', width: '100%', maxWidth: 440, display: 'flex', alignItems: 'center', gap: 12, padding: '12px 12px 12px 14px', borderRadius: 18, color: '#fff', background: 'linear-gradient(135deg,#1636d1,#2b59ff)', boxShadow: '0 14px 34px rgba(22,54,209,.45)', fontFamily: 'inherit' },
  icon: { borderRadius: 12, flex: '0 0 auto', background: '#fff' },
  text: { display: 'flex', flexDirection: 'column', gap: 2, flex: 1, minWidth: 0, lineHeight: 1.3 },
  title: { fontSize: 15, fontWeight: 600 },
  sub: { fontSize: 12.5, opacity: .9 },
  btn: { flex: '0 0 auto', display: 'inline-flex', alignItems: 'center', gap: 6, border: 0, borderRadius: 999, padding: '9px 14px', background: '#fff', color: '#1636d1', fontWeight: 700, fontSize: 14, cursor: 'pointer' },
  close: { flex: '0 0 auto', border: 0, background: 'transparent', color: '#fff', opacity: .8, padding: 4, cursor: 'pointer', display: 'grid', placeItems: 'center' },
};
