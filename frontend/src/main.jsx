import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import InstallPrompt from './components/InstallPrompt';
import './styles.css';
import './design.css';
import { useUI, applyTheme, applyA11y } from './store';
import { syncNativeStatusBar } from './services/statusBarTheme';
import * as mock from './data/mock';
import { USE_MOCK } from './services/api';

applyTheme(useUI.getState().theme);
applyA11y(useUI.getState().settings);
// Some phones reset the native icon appearance when returning from camera or Google Sign-In.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) syncNativeStatusBar(useUI.getState().theme);
});
useUI.subscribe((s, prev) => { if (s.settings !== prev.settings) applyA11y(s.settings); });
// Warm the cache with profile pictures while the splash is showing, so chat rows never flash an empty circle
if (USE_MOCK) try { [...new Set((JSON.stringify(mock).match(/\/assets\/(?!ob-|stbg-|act-|vid-|call-|lock-|ps-|ch-|mystory)[\w-]+\.png/g) || []))].forEach((u) => { const i = new Image(); i.decoding = 'async'; i.src = u; }); } catch { /* optional */ }

// no saved choice: follow the phone's light/dark setting live
window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', (e) => { if (!localStorage.getItem('smu_theme')) { applyTheme(e.matches ? 'dark' : 'light'); useUI.setState({ theme: e.matches ? 'dark' : 'light' }); } });

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
      <InstallPrompt />
    </BrowserRouter>
  </React.StrictMode>,
);

// Start downloading the chat list screen right away, in parallel with the splash, so it is ready the moment the splash ends
setTimeout(() => { import('./screens/Home').catch(() => {}); }, 0);
// the app started fine: forget the 'already reloaded once after a failed download' flag
setTimeout(() => { try { sessionStorage.removeItem('smu_chunk_reload'); } catch { /* ignore */ } }, 8000);

// Installable app: lets Android/iOS "Add to Home Screen" open it full screen, and keeps the shell available offline
if ('serviceWorker' in navigator && import.meta.env.PROD) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));

// Any small picture (avatars, story rings) that fails to load falls back to the default avatar instead of a broken-image icon.
document.addEventListener('error', (ev) => {
  const img = ev.target;
  if (!(img instanceof HTMLImageElement) || img.dataset.fallback) return;
  if (img.clientWidth > 140 && !img.closest('.avr, .story, .ring')) return;
  img.dataset.fallback = '1'; img.src = '/assets/me.svg';
}, true);
