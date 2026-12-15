// Push notifications for the installed (Capacitor) app.
// Before this file existed the app never asked for permission and never told the server which phone to notify,
// so the backend had no device to send anything to.
import axios from 'axios';
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { API_BASE, api, tokenStore } from './api';

let wired = false;
let currentToken = null;
let handlers = { navigate: () => {}, toast: () => {}, isViewing: () => false };

const native = () => Capacitor.isNativePlatform();

/** Ask for permission, get this phone's FCM token and send it to the server. Safe to call on every app start / sign-in. */
export async function initPush(h = {}) {
  handlers = { ...handlers, ...h };
  if (!native()) return;
  try {
    if (!wired) {
      wired = true;
      await PushNotifications.addListener('registration', async (t) => {
        currentToken = t.value;
        try { await api.registerDevice({ pushToken: t.value, platform: Capacitor.getPlatform() === 'ios' ? 'ios' : 'android' }); }
        catch (e) { console.warn('[push] could not register this phone with the server', e?.message); }
      });
      await PushNotifications.addListener('registrationError', (e) => console.warn('[push] registration failed', e?.error || e));
      // app is open: the system does not draw a banner, so show one inside the app (unless you are already looking at that chat)
      await PushNotifications.addListener('pushNotificationReceived', (n) => {
        const d = n.data || {};
        if (d.type === 'CALL') return; // the call screen handles ringing
        if (d.conversationId && handlers.isViewing(d.conversationId)) return;
        handlers.toast([n.title, n.body].filter(Boolean).join(': '));
      });
      // user tapped a notification
      await PushNotifications.addListener('pushNotificationActionPerformed', (a) => {
        const d = a.notification?.data || {};
        if (d.conversationId) handlers.navigate(`/chats/${d.conversationId}`);
        else if (d.type !== 'CALL') handlers.navigate('/notifications'); // a call opens the app; the ringing screen comes from the server
      });
    }
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') perm = await PushNotifications.requestPermissions();
    if (perm.receive !== 'granted') { handlers.toast('Notifications are off. Turn them on in your phone settings to get messages and calls.'); return; }
    if (Capacitor.getPlatform() === 'android') {
      await PushNotifications.createChannel({ id: 'messages', name: 'Messages', description: 'New messages', importance: 5, visibility: 0, vibration: true }).catch(() => {});
      await PushNotifications.createChannel({ id: 'calls', name: 'Calls', description: 'Incoming calls', importance: 5, visibility: 0, vibration: true }).catch(() => {});
    }
    await PushNotifications.register();
  } catch (e) { console.warn('[push] setup failed', e?.message); }
}

/** On sign-out: stop notifying this phone for the account that just left. Pass the access token captured BEFORE it is cleared. */
export function removePush(accessToken) {
  const tok = currentToken; currentToken = null;
  if (!native() || !tok || !accessToken) return;
  axios.delete(`${API_BASE}/users/me/devices/${encodeURIComponent(tok)}`, { headers: { Authorization: `Bearer ${accessToken}` }, timeout: 8000 }).catch(() => {});
}
void tokenStore;
