import type { Server } from 'socket.io';

let io: Server | null = null;
export const setIo = (s: Server) => { io = s; };
export const getIo = () => io;
export const userRoom = (id: string) => `user:${id}`;
export const convRoom = (id: string) => `conv:${id}`;
export const emitToUser = (userId: string, event: string, payload: unknown) => { io?.to(userRoom(userId)).emit(event, payload); };
export const emitToUsers = (ids: string[], event: string, payload: unknown) => { for (const id of new Set(ids)) emitToUser(id, event, payload); };
export const emitToConversation = (convId: string, event: string, payload: unknown) => { io?.to(convRoom(convId)).emit(event, payload); };

/** True when one of the user's connected sockets currently has this conversation open (joined its room). */
export async function isViewingConversation(userId: string, conversationId: string): Promise<boolean> {
  if (!io) return false;
  try {
    const sockets = await io.in(convRoom(conversationId)).fetchSockets();
    return sockets.some((s) => (s.data as any)?.ctx?.user?.id === userId);
  } catch { return false; }
}
