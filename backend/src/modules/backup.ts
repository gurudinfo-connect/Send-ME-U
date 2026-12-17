import express, { Router } from 'express';
import zlib from 'node:zlib';
import { promisify } from 'node:util';
import { z } from 'zod';
import { env } from '../config/env';
import { prisma } from '../lib/db';
import { HttpError, bad, conflict, notFound } from '../lib/errors';
import { q, uuid, validate, wrap } from '../lib/http';
import { requireAuth } from '../middleware/auth';
import { lockedConversationIds } from './private';

const gzip = promisify(zlib.gzip);
const gunzip = promisify(zlib.gunzip);

/**
 * Chat backup (one per person, a new backup replaces the old one).
 *  - Normal backup:   POST /backups            the server reads the person's chats, compresses them and stores them.
 *  - Encrypted:       GET  /backups/export     the app fetches the same snapshot, encrypts it on the phone with a key made from the
 *                     person's own password, then PUT /backups/encrypted uploads ciphertext the server cannot read.
 *  - Restore:         POST /backups/restore    brings back chats that were cleared / messages deleted for me since the backup.
 * Locked chats (Private Space) are never part of a backup. Photos, videos and voice notes stay in media storage; the backup lists them.
 */
export const backupRouter = Router();
backupRouter.use(requireAuth);

const QUOTA = env.BACKUP_QUOTA_MB * 1024 * 1024;
const EVERY_MS: Record<string, number> = { daily: 86_400_000, weekly: 7 * 86_400_000, monthly: 30 * 86_400_000 };
const MIN_GAP_MS = 20_000; // stops a stuck client from rebuilding the backup in a loop

type Snapshot = { version: 1; createdAt: string; includesVideos: boolean; chats: any[]; chatCount: number; messageCount: number; mediaBytes: number };

async function buildSnapshot(me: string, includeVideos: boolean): Promise<Snapshot> {
  const locked = await lockedConversationIds(me);
  const members = await prisma.conversationMember.findMany({
    where: { userId: me, leftAt: null, conversationId: { notIn: locked } },
    include: { conversation: { include: { group: true, members: { where: { leftAt: null }, include: { user: { select: { id: true, fullName: true } } } } } } },
    orderBy: { conversation: { lastMessageAt: 'desc' } },
  });
  const now = new Date();
  let room = env.BACKUP_MAX_MESSAGES; let messageCount = 0; let mediaBytes = 0;
  const chats: any[] = [];
  for (const m of members) {
    if (room <= 0) break;
    const c = m.conversation; const isGroup = c.type === 'GROUP';
    const rows = await prisma.message.findMany({
      where: {
        conversationId: c.id, deletedAt: null, deletions: { none: { userId: me } },
        ...(m.clearedAt ? { createdAt: { gt: m.clearedAt } } : {}),
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        NOT: { oneTime: true, snapViews: { none: { userId: me, savedAt: { not: null } } } }, // snaps you did not save are not backed up
      },
      orderBy: { createdAt: 'desc' }, take: room, include: { attachments: true },
    });
    if (!rows.length) continue;
    rows.reverse();
    room -= rows.length; messageCount += rows.length;
    const other = !isGroup ? c.members.find((x) => x.userId !== me)?.user : undefined;
    chats.push({
      id: c.id, type: c.type.toLowerCase(), name: isGroup ? c.group?.name : other?.fullName || 'Chat', from: rows[0].createdAt.toISOString(),
      messages: rows.map((r) => {
        const atts = r.attachments.filter((a) => includeVideos || a.kind !== 'video');
        for (const a of atts) mediaBytes += a.sizeBytes;
        return {
          id: r.id, from: r.senderId, type: r.type, text: r.text, emoji: r.emoji, at: r.createdAt.toISOString(), replyToId: r.replyToId,
          attachments: atts.map((a) => ({ id: a.id, kind: a.kind, mime: a.mime, size: a.sizeBytes, name: a.fileName, durationMs: a.durationMs })),
          ...(r.attachments.length !== atts.length ? { mediaSkipped: true } : {}),
        };
      }),
    });
  }
  return { version: 1, createdAt: now.toISOString(), includesVideos: includeVideos, chats, chatCount: chats.length, messageCount, mediaBytes };
}

const settingsOf = (me: string) => prisma.userSettings.upsert({ where: { userId: me }, create: { userId: me }, update: {} });
const nextDue = (freq: string, last?: Date | null) => (freq === 'off' || !EVERY_MS[freq] ? null : last ? new Date(last.getTime() + EVERY_MS[freq]) : new Date());
const meta = (b: { updatedAt: Date; sizeBytes: number; mediaBytes: number; chatCount: number; messageCount: number; includesVideos: boolean; encrypted: boolean }) => ({
  createdAt: b.updatedAt, sizeBytes: b.sizeBytes, mediaBytes: b.mediaBytes, totalBytes: b.sizeBytes + b.mediaBytes,
  chatCount: b.chatCount, messageCount: b.messageCount, includesVideos: b.includesVideos, encrypted: b.encrypted,
});

async function tooSoon(me: string) {
  const prev = await prisma.chatBackup.findUnique({ where: { userId: me }, select: { updatedAt: true } });
  if (prev && Date.now() - prev.updatedAt.getTime() < MIN_GAP_MS) throw new HttpError(429, 'A backup just finished. Wait a moment before backing up again.', 'rate_limited');
}
async function store(me: string, data: Buffer, f: { mediaBytes: number; chatCount: number; messageCount: number; includesVideos: boolean; encrypted: boolean }) {
  if (data.length > QUOTA) throw new HttpError(413, `This backup is larger than your ${env.BACKUP_QUOTA_MB} MB of cloud space. Turn off “Include videos” or delete old chats.`, 'quota_exceeded');
  // Prisma `Bytes` wants Uint8Array<ArrayBuffer>; Buffer is typed over ArrayBufferLike, so copy into a plain Uint8Array.
  const bytes = new Uint8Array(data);
  const row = await prisma.chatBackup.upsert({
    where: { userId: me },
    create: { userId: me, data: bytes, sizeBytes: data.length, ...f },
    update: { data: bytes, sizeBytes: data.length, ...f },
  });
  return meta(row);
}

// ── status ──
backupRouter.get('/', wrap(async (req, res) => {
  const me = req.user.id;
  const [b, s, locked] = await Promise.all([prisma.chatBackup.findUnique({ where: { userId: me }, select: { updatedAt: true, sizeBytes: true, mediaBytes: true, chatCount: true, messageCount: true, includesVideos: true, encrypted: true } }), settingsOf(me), lockedConversationIds(me)]);
  const vid = await prisma.messageAttachment.aggregate({
    _sum: { sizeBytes: true },
    where: { kind: 'video', message: { deletedAt: null, conversationId: { notIn: locked }, conversation: { members: { some: { userId: me, leftAt: null } } } } },
  });
  const due = nextDue(s.backupFrequency, b?.updatedAt);
  res.json({
    backup: b ? meta(b) : null, quotaBytes: QUOTA, usedBytes: b?.sizeBytes ?? 0, videoBytes: vid._sum.sizeBytes ?? 0,
    frequency: s.backupFrequency, overMobile: s.backupOverMobile, includeVideos: s.backupIncludeVideos,
    e2e: { enabled: s.backupE2E, salt: s.backupE2ESalt, check: s.backupE2ECheck },
    nextDueAt: due, due: !!due && due.getTime() <= Date.now(),
  });
}));

// ── back up now (not end-to-end encrypted) ──
backupRouter.post('/', validate({ body: z.object({ includeVideos: z.boolean().optional() }) }), wrap(async (req, res) => {
  const me = req.user.id; const s = await settingsOf(me);
  if (s.backupE2E) throw conflict('End-to-end encrypted backup is on. Back up from the app so it can be encrypted on your phone first.');
  await tooSoon(me);
  const includeVideos = req.body.includeVideos ?? s.backupIncludeVideos;
  const snap = await buildSnapshot(me, includeVideos);
  const out = await store(me, await gzip(Buffer.from(JSON.stringify(snap))), { mediaBytes: snap.mediaBytes, chatCount: snap.chatCount, messageCount: snap.messageCount, includesVideos: includeVideos, encrypted: false });
  res.status(201).json({ backup: out });
}));

// ── end-to-end encrypted backup: the app downloads the snapshot, encrypts it, uploads the ciphertext ──
backupRouter.get('/export', validate({ query: z.object({ includeVideos: z.enum(['true', 'false']).optional() }) }), wrap(async (req, res) => {
  const me = req.user.id; const s = await settingsOf(me);
  if (!s.backupE2E) throw conflict('Turn on end-to-end encrypted backup first');
  const includeVideos = q<{ includeVideos?: string }>(req).includeVideos ? q<{ includeVideos?: string }>(req).includeVideos === 'true' : s.backupIncludeVideos;
  res.json(await buildSnapshot(me, includeVideos));
}));
const ciphertext = express.raw({ type: 'application/octet-stream', limit: QUOTA + 1024 });
const putQuery = z.object({
  chats: z.coerce.number().int().min(0).max(1_000_000), messages: z.coerce.number().int().min(0).max(10_000_000),
  mediaBytes: z.coerce.number().int().min(0).max(2_000_000_000), includeVideos: z.enum(['true', 'false']),
});
backupRouter.put('/encrypted', ciphertext, validate({ query: putQuery }), wrap(async (req, res) => {
  const me = req.user.id; const s = await settingsOf(me);
  if (!s.backupE2E) throw conflict('Turn on end-to-end encrypted backup first');
  const body = req.body as Buffer;
  if (!Buffer.isBuffer(body) || body.length < 32) throw bad('Nothing to store');
  await tooSoon(me);
  const x = q<z.infer<typeof putQuery>>(req);
  const out = await store(me, body, { mediaBytes: x.mediaBytes, chatCount: x.chats, messageCount: x.messages, includesVideos: x.includeVideos === 'true', encrypted: true });
  res.status(201).json({ backup: out });
}));
backupRouter.put('/e2e', validate({ body: z.discriminatedUnion('enabled', [
  z.object({ enabled: z.literal(true), salt: z.string().min(8).max(64), check: z.string().min(16).max(600) }),
  z.object({ enabled: z.literal(false) }),
]) }), wrap(async (req, res) => {
  const me = req.user.id; const b = req.body;
  const data = b.enabled ? { backupE2E: true, backupE2ESalt: b.salt, backupE2ECheck: b.check } : { backupE2E: false, backupE2ESalt: null, backupE2ECheck: null };
  await prisma.userSettings.upsert({ where: { userId: me }, create: { userId: me, ...data }, update: data });
  await prisma.chatBackup.deleteMany({ where: { userId: me } }); // the old backup used the other mode, so it is replaced by the next one
  res.json({ e2e: { enabled: !!b.enabled, salt: data.backupE2ESalt, check: data.backupE2ECheck } });
}));

// ── the stored backup (ciphertext as is, or the readable snapshot) ──
backupRouter.get('/data', wrap(async (req, res) => {
  const b = await prisma.chatBackup.findUnique({ where: { userId: req.user.id } });
  if (!b) throw notFound('You have no backup yet');
  if (b.encrypted) return res.type('application/octet-stream').send(Buffer.from(b.data));
  res.json(JSON.parse((await gunzip(Buffer.from(b.data))).toString('utf8')));
}));

// ── restore: chats cleared and messages deleted for me since the backup come back (nothing is ever re-sent to other people) ──
const restoreBody = z.object({
  chats: z.array(z.object({ id: uuid, from: z.string().datetime().optional() })).max(2000).optional(),
  messageIds: z.array(uuid).max(5000).optional(),
});
backupRouter.post('/restore', validate({ body: restoreBody }), wrap(async (req, res) => {
  const me = req.user.id;
  let chats = req.body.chats; let ids = req.body.messageIds;
  if (!chats && !ids) { // no list sent: use the stored backup (only possible when it is not encrypted)
    const b = await prisma.chatBackup.findUnique({ where: { userId: me } });
    if (!b) throw notFound('You have no backup yet');
    if (b.encrypted) throw bad('This backup is end-to-end encrypted. Restore it from the app, which holds your password.');
    const snap = JSON.parse((await gunzip(Buffer.from(b.data))).toString('utf8')) as Snapshot;
    chats = snap.chats.map((c) => ({ id: c.id, from: c.from })); ids = snap.chats.flatMap((c) => c.messages.map((m: any) => m.id));
  }
  const mine = new Set((await prisma.conversationMember.findMany({ where: { userId: me, leftAt: null }, select: { conversationId: true } })).map((x) => x.conversationId));
  let restoredChats = 0;
  for (const c of chats ?? []) {
    if (!mine.has(c.id)) continue;
    const mem = await prisma.conversationMember.findUnique({ where: { conversationId_userId: { conversationId: c.id, userId: me } }, select: { clearedAt: true } });
    if (!mem?.clearedAt) continue;
    const from = c.from ? new Date(new Date(c.from).getTime() - 1) : null;
    // show the chat again from the first message the backup holds (never earlier, so older cleared messages stay hidden)
    await prisma.conversationMember.update({ where: { conversationId_userId: { conversationId: c.id, userId: me } }, data: { clearedAt: from && from < mem.clearedAt ? from : mem.clearedAt } });
    restoredChats += 1;
  }
  let restoredMessages = 0;
  for (let i = 0; i < (ids?.length ?? 0); i += 1000) {
    const r = await prisma.messageDeletion.deleteMany({ where: { userId: me, messageId: { in: ids!.slice(i, i + 1000) }, message: { deletedAt: null, conversationId: { in: [...mine] } } } });
    restoredMessages += r.count;
  }
  res.json({ restoredChats, restoredMessages });
}));

backupRouter.delete('/', wrap(async (req, res) => {
  await prisma.chatBackup.deleteMany({ where: { userId: req.user.id } });
  res.json({ ok: true });
}));
