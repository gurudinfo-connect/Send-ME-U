import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { connectSocket, announceDataChanged } from '../services/socket';
import { initPush } from '../services/push';
import { clearAsyncCache } from './ui';
import { useUI } from '../store';

const preview = (m) => (m.type === 'text' ? m.text : m.type === 'image' ? '📷 Photo' : m.type === 'video' ? '🎥 Video' : m.type === 'voice' ? '🎤 Voice message' : m.type === 'doc' ? '📄 Document' : m.type === 'gif' ? 'GIF' : m.type === 'sticker' ? 'Sticker' : m.text || 'New message');

// Lives for as long as you are signed in. Keeps the unread badge right, tells every screen when chats change,
// shows a banner for messages that arrive while the app is open, and sets up phone push notifications.
export default function NotificationHub() {
  const nav = useNavigate(); const loc = useLocation();
  const notify = useUI((s) => s.notify); const setUnread = useUI((s) => s.setUnread);
  const path = useRef(loc.pathname); path.current = loc.pathname;
  const names = useRef(new Map());
  const timer = useRef(null);

  const refresh = (delay = 350) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try {
        const list = await api.conversations({ archived: 'false' });
        names.current = new Map(list.map((c) => [c.id, c.name]));
        setUnread(list.filter((c) => !c.locked && c.type !== 'couple').reduce((a, c) => a + (c.unread || 0), 0));
      } catch { /* offline: keep the old badge */ }
      window.dispatchEvent(new Event('smu:chats-changed'));
    }, delay);
  };

  useEffect(() => {
    const viewing = (cid) => path.current === `/chats/${cid}`;
    initPush({ navigate: (to) => nav(to), toast: notify, isViewing: viewing });
    refresh(0);
    const s = connectSocket(); if (!s) return undefined;
    const onMsg = (m) => {
      if (m.from !== 'them') return;
      clearAsyncCache();
      if (!viewing(m.conversationId) && !m.locked) {
        const who = names.current.get(m.conversationId);
        notify(who ? `${who}: ${preview(m)}` : `New message: ${preview(m)}`);
      }
      refresh();
    };
    const onNotif = (n) => {
      if (n.type === 'CALL' && n.data?.kind === 'incoming_call') return; // the ringing screen is the notification
      if (n.type !== 'MESSAGE') notify([n.title, n.body].filter(Boolean).join(': '));
    };
    const onChange = () => { clearAsyncCache(); refresh(); };
    const onVisible = () => { if (!document.hidden) refresh(0); };
    const onFeed = (p) => { clearAsyncCache(); announceDataChanged(p?.kind || 'feed'); }; // someone posted / removed a story or reel
    s.on('message:new', onMsg); s.on('notification:new', onNotif); s.on('conversation:read', onChange); s.on('conversation:new', onChange); s.on('connect', onChange); s.on('feed:changed', onFeed);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      s.off('message:new', onMsg); s.off('notification:new', onNotif); s.off('conversation:read', onChange); s.off('conversation:new', onChange); s.off('connect', onChange); s.off('feed:changed', onFeed);
      document.removeEventListener('visibilitychange', onVisible); clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
