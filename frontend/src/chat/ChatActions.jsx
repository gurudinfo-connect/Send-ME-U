import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Pin, PinOff, Trash2, BellOff, Bell, Archive, ArchiveRestore, Lock, Unlock } from 'lucide-react';

// Select after a stationary 3-second touch/press; a simple tap still opens the chat.
// On desktop, right-click and the keyboard Context Menu key select immediately.
export function useChatLongPress(onHold, onOpen) {
  const timer = useRef(null);
  const origin = useRef(null);
  const suppressClick = useRef(false);
  const active = useRef(false);
  const lastTouchAt = useRef(0);
  const callbacks = useRef({ onHold, onOpen });
  callbacks.current = { onHold, onOpen };
  const cancel = () => {
    if (timer.current != null) clearTimeout(timer.current);
    timer.current = null;
    origin.current = null;
  };
  const start = (x, y) => {
    cancel(); active.current = false; suppressClick.current = false;
    origin.current = { x, y };
    timer.current = setTimeout(() => {
      active.current = true;
      suppressClick.current = true;
      timer.current = null;
      origin.current = null;
      callbacks.current.onHold?.();
      if (typeof navigator !== 'undefined') navigator.vibrate?.(15);
    }, 3000);
  };
  const move = (x, y) => {
    if (origin.current && Math.hypot(x - origin.current.x, y - origin.current.y) > 12) cancel();
  };
  useEffect(() => cancel, []);
  return {
    onTouchStart: e => { lastTouchAt.current = Date.now(); if (!e.target.closest?.('.av-hit')) start(e.touches[0].clientX, e.touches[0].clientY); },
    onTouchMove: e => { if (e.touches.length) move(e.touches[0].clientX, e.touches[0].clientY); },
    onTouchEnd: cancel,
    onTouchCancel: cancel,
    onPointerDown: e => { if (e.pointerType !== 'touch' && e.button === 0 && !e.target.closest?.('.av-hit')) start(e.clientX, e.clientY); },
    onPointerMove: e => { if (e.pointerType !== 'touch') move(e.clientX, e.clientY); },
    onPointerUp: e => { if (e.pointerType !== 'touch') cancel(); },
    onPointerCancel: e => { if (e.pointerType !== 'touch') cancel(); },
    onContextMenu: e => {
      e.preventDefault();
      // Do not let Android's native context menu open before the 3-second timer.
      if (Date.now() - lastTouchAt.current < 5000 || e.nativeEvent?.sourceCapabilities?.firesTouchEvents || e.nativeEvent?.pointerType === 'touch') return;
      cancel(); active.current = true; suppressClick.current = true;
      callbacks.current.onHold?.();
    },
    onKeyDown: e => {
      if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
        e.preventDefault(); cancel(); active.current = true; suppressClick.current = true;
        callbacks.current.onHold?.();
      }
    },
    onClick: e => {
      if (suppressClick.current) {
        e.preventDefault(); e.stopPropagation(); suppressClick.current = false;
      } else callbacks.current.onOpen?.();
    },
  };
}

export function ChatSelectionToolbar({ chats, busy, locked = false, onExit, onAction }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const count = chats.length;
  const allPinned = count > 0 && chats.every(c => c.pinned);
  const allMuted = count > 0 && chats.every(c => c.muted);
  const allArchived = count > 0 && chats.every(c => c.archived);
  const actions = [
    { key: allPinned ? 'unpin' : 'pin', title: allPinned ? 'Unpin selected chats' : 'Pin selected chats', Icon: allPinned ? PinOff : Pin },
    { key: 'delete', title: 'Delete selected chats', Icon: Trash2 },
    { key: allMuted ? 'unmute' : 'mute', title: allMuted ? 'Unmute selected chats' : 'Mute selected chats', Icon: allMuted ? Bell : BellOff },
    { key: allArchived ? 'unarchive' : 'archive', title: allArchived ? 'Unarchive selected chats' : 'Archive selected chats', Icon: allArchived ? ArchiveRestore : Archive },
    { key: locked ? 'unlock' : 'lock', title: locked ? 'Unlock selected chats' : 'Lock selected chats', Icon: locked ? Unlock : Lock },
  ];
  return <>
    <div className="chat-selection-toolbar" role="toolbar" aria-label={`${count} chats selected`}>
      <button type="button" aria-label="Exit selection" onClick={onExit} disabled={busy}><ArrowLeft size={23}/></button>
      <strong aria-live="polite">{count}</strong>
      <div className="chat-selection-tools">
        {actions.map(({ key, title, Icon }) => <button key={key} type="button" disabled={busy || !count}
          aria-label={title} title={title} onClick={() => key === 'delete' ? setConfirmDelete(true) : onAction(key, chats)}>
          <Icon size={21}/>
        </button>)}
      </div>
    </div>
    {confirmDelete && <div className="chat-select-confirm-backdrop" role="presentation" onClick={() => !busy && setConfirmDelete(false)}>
      <div className="chat-select-confirm" role="dialog" aria-modal="true" aria-label="Confirm delete chats" onClick={e => e.stopPropagation()}>
        <h3>Delete {count} {count === 1 ? 'chat' : 'chats'}?</h3>
        <p>This clears the selected conversations only for you. Other participants keep their copies. New messages may reopen the chats.</p>
        <div className="chat-select-confirm-buttons">
          <button type="button" disabled={busy} onClick={() => setConfirmDelete(false)}>Cancel</button>
          <button type="button" className="danger" disabled={busy} onClick={async () => { const ok = await onAction('delete', chats); if (ok) setConfirmDelete(false); }}>Delete for me</button>
        </div>
      </div>
    </div>}
  </>;
}
