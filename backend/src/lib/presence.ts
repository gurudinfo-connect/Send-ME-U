import { prisma } from './db';
import { redis } from './redis';

// Presence = set of live socket ids per user. Redis when available (multi-instance), memory otherwise.
const mem = new Map<string, Set<string>>();
const key = (u: string) => `presence:${u}`;
const TTL = 120;

export async function addSocket(userId: string, sid: string) {
  if (redis) { try { await redis.sadd(key(userId), sid); await redis.expire(key(userId), TTL); return; } catch { /* fall through */ } }
  (mem.get(userId) ?? mem.set(userId, new Set()).get(userId)!).add(sid);
}
export async function removeSocket(userId: string, sid: string): Promise<boolean> {
  if (redis) { try { await redis.srem(key(userId), sid); return (await redis.scard(key(userId))) === 0; } catch { /* fall through */ } }
  const s = mem.get(userId); s?.delete(sid); if (s && !s.size) mem.delete(userId); return !s || s.size === 0;
}
export async function touch(userId: string) { if (redis) { try { await redis.expire(key(userId), TTL); } catch { /* ignore */ } } }
export async function isOnline(userId: string) {
  if (redis) { try { return (await redis.scard(key(userId))) > 0; } catch { /* fall through */ } }
  return (mem.get(userId)?.size ?? 0) > 0;
}
export async function onlineSet(ids: string[]): Promise<Set<string>> {
  const out = new Set<string>();
  await Promise.all([...new Set(ids)].map(async (id) => { if (await isOnline(id)) out.add(id); }));
  return out;
}

export type PresenceSettings = { showOnlineStatus?: boolean | null; showLastSeen?: boolean | null; lastSeenAudience?: 'EVERYONE' | 'FOLLOWERS' | 'CONTACTS' | 'NOBODY' | null } | null | undefined;

/**
 * Which of `ownerIds` let `viewerId` see their online / last-seen status?
 * EVERYONE: yes. NOBODY: no. FOLLOWERS: only if the viewer follows the owner. CONTACTS: only people the owner has a direct chat with.
 * `settingsById` is the owners' settings rows (missing row = defaults = everyone).
 */
export async function presenceVisibleTo(viewerId: string, owners: { id: string; settings?: PresenceSettings }[]): Promise<Set<string>> {
  const ok = new Set<string>();
  const needFollow: string[] = []; const needChat: string[] = [];
  for (const o of owners) {
    const a = o.settings?.lastSeenAudience ?? 'EVERYONE';
    if (o.id === viewerId) ok.add(o.id);
    else if (a === 'EVERYONE') ok.add(o.id);
    else if (a === 'FOLLOWERS') needFollow.push(o.id);
    else if (a === 'CONTACTS') needChat.push(o.id);
  }
  if (needFollow.length) {
    const rows = await prisma.follow.findMany({ where: { followerId: viewerId, followeeId: { in: needFollow } }, select: { followeeId: true } });
    rows.forEach((r) => ok.add(r.followeeId));
  }
  if (needChat.length) {
    const rows = await prisma.conversationMember.findMany({
      where: { userId: { in: needChat }, leftAt: null, conversation: { type: 'DIRECT', members: { some: { userId: viewerId, leftAt: null } } } }, select: { userId: true },
    });
    rows.forEach((r) => ok.add(r.userId));
  }
  return ok;
}
