import { randomBytes } from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/db';
import { bad, notFound } from '../lib/errors';
import { uuid, validate, wrap } from '../lib/http';
import { notify } from '../lib/notify';
import { toUrl } from '../lib/storage';
import { requireAuth } from '../middleware/auth';

// Parental controls: a parent creates a short-lived code, the child enters it and agrees. Watch history is kept only while linked.
export const parentalRouter = Router();
parentalRouter.use(requireAuth);
const WEEK = 7 * 86400_000;
const person = { select: { id: true, fullName: true, username: true } } as const;

parentalRouter.get('/', wrap(async (req, res) => {
  const me = req.user.id;
  const [children, parents] = await Promise.all([
    prisma.parentLink.findMany({ where: { parentId: me }, include: { child: person } }),
    prisma.parentLink.findMany({ where: { childId: me }, include: { parent: person } }),
  ]);
  res.json({ children: children.map((l) => l.child), parents: parents.map((l) => l.parent) });
}));

parentalRouter.post('/code', wrap(async (req, res) => {
  const code = randomBytes(4).toString('hex').toUpperCase();
  const data = { code, expiresAt: new Date(Date.now() + 10 * 60_000) };
  await prisma.parentCode.upsert({ where: { parentId: req.user.id }, create: { parentId: req.user.id, ...data }, update: data });
  res.json(data);
}));

parentalRouter.post('/join', validate({ body: z.object({ code: z.string().trim().length(8) }) }), wrap(async (req, res) => {
  const childId = req.user.id;
  const c = await prisma.parentCode.findUnique({ where: { code: req.body.code.toUpperCase() } });
  if (!c || c.expiresAt < new Date()) throw bad('That code is wrong or has expired');
  const parentId = c.parentId;
  if (parentId === childId) throw bad('Enter this code on your child’s phone');
  if (await prisma.parentLink.findFirst({ where: { parentId: childId, childId: parentId } })) throw bad('You already supervise this person');
  if (await prisma.parentLink.count({ where: { childId, NOT: { parentId } } }) >= 2) throw bad('You can connect up to 2 parents');
  await prisma.parentLink.upsert({ where: { parentId_childId: { parentId, childId } }, create: { parentId, childId }, update: {} });
  await prisma.parentCode.delete({ where: { parentId } });
  await notify({ userId: parentId, actorId: childId, type: 'SYSTEM', title: 'Parental controls', body: 'Your child’s account is now connected' });
  res.json({ ok: true });
}));

parentalRouter.delete('/:id', validate({ params: z.object({ id: uuid }) }), wrap(async (req, res) => {
  const me = req.user.id; const other = req.params.id as string;
  const { count } = await prisma.parentLink.deleteMany({ where: { OR: [{ parentId: me, childId: other }, { parentId: other, childId: me }] } });
  if (!count) throw notFound('Connection not found');
  if (!(await prisma.parentLink.count({ where: { childId: { in: [me, other] } } }))) await prisma.reelView.deleteMany({ where: { userId: { in: [me, other] } } });
  await notify({ userId: other, actorId: me, type: 'SYSTEM', title: 'Parental controls', body: 'A parental connection was removed' });
  res.json({ ok: true });
}));

// The app reports a reel after it has been on screen for a moment. Ignored unless this account is supervised.
parentalRouter.post('/views', validate({ body: z.object({ kind: z.enum(['clip', 'post']), refId: uuid }) }), wrap(async (req, res) => {
  const userId = req.user.id; const { kind, refId } = req.body;
  if (await prisma.parentLink.findFirst({ where: { childId: userId } })) {
    await prisma.reelView.upsert({ where: { userId_kind_refId: { userId, kind, refId } }, create: { userId, kind, refId }, update: { viewedAt: new Date() } });
    await prisma.reelView.deleteMany({ where: { userId, viewedAt: { lt: new Date(Date.now() - WEEK) } } });
  }
  res.json({ ok: true });
}));

parentalRouter.get('/children/:id/views', validate({ params: z.object({ id: uuid }) }), wrap(async (req, res) => {
  const childId = req.params.id as string;
  const link = await prisma.parentLink.findUnique({ where: { parentId_childId: { parentId: req.user.id, childId } } });
  if (!link) throw notFound('Connection not found');
  const since = new Date(Math.max(+link.createdAt, Date.now() - WEEK));
  const views = await prisma.reelView.findMany({ where: { userId: childId, viewedAt: { gte: since } }, orderBy: { viewedAt: 'desc' }, take: 100 });
  const ids = (k: string) => views.filter((v) => v.kind === k).map((v) => v.refId);
  const [clips, posts] = await Promise.all([
    prisma.channelClip.findMany({ where: { id: { in: ids('clip') } }, include: { author: person, channel: { select: { name: true } } } }),
    prisma.post.findMany({ where: { id: { in: ids('post') } } }),
  ]);
  const authors = await prisma.user.findMany({ where: { id: { in: posts.map((p) => p.userId) } }, ...person });
  res.json(views.map((v) => {
    const c = clips.find((x) => x.id === v.refId); const p = posts.find((x) => x.id === v.refId);
    return { id: v.id, viewedAt: v.viewedAt, title: c?.title || c?.caption || p?.caption || 'Reel', by: c?.author.fullName || authors.find((a) => a.id === p?.userId)?.fullName || 'Removed', channel: c?.channel.name, thumb: toUrl(c?.thumbKey ?? p?.posterUrl ?? null) };
  }));
}));
