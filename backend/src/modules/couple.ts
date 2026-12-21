import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { prisma, Prisma, Tx } from '../lib/db';
import { HttpError, bad, conflict, forbidden, notFound } from '../lib/errors';
import { idParam, uuid, validate, wrap } from '../lib/http';
import { notify } from '../lib/notify';
import { emitToUsers } from '../lib/realtime';
import { toUrl } from '../lib/storage';
import { requireAuth } from '../middleware/auth';
// the SAME pure booking/location rules the web app uses client-side (copied from src/couple)
import { apptLabel, availableFor, busyFor, checkBooking, checkPersonal, iso, ms, mutualAvailability, validateRange, viewAppointment, startsInPast, PAST_MESSAGE } from './rules/scheduling.js';
import { expiryFor, sessionActive, validCoords, visibleLocation } from './rules/location.js';
import { audit, blockedIds, card, fmtDate, isBlockedBetween, toDate } from './common';
import { sendMessage, messageDto } from './chat';

export const coupleRouter = Router();
coupleRouter.use(requireAuth);

const partnerIdOf = (c: { inviterId: string; inviteeId: string }, me: string) => (c.inviterId === me ? c.inviteeId : c.inviterId);
const daysBetween = (d: Date) => Math.max(0, Math.floor((Date.now() - d.getTime()) / 86_400_000));

async function activeCouple(userId: string) {
  return prisma.coupleConnection.findFirst({ where: { status: 'ACTIVE', OR: [{ inviterId: userId }, { inviteeId: userId }] } });
}
declare module 'express-serve-static-core' { interface Request { space: { id: string | null; me: string; partner: string | null }; couple: { id: string; me: string; partner: string; conversationId: string | null } } }
/** Everything below is scoped to the caller's own ACTIVE couple: no couple id appears in any URL, so another couple's data cannot even be named. */
const needCouple = async (req: Request, _res: Response, next: NextFunction) => {
  try {
    const c = await activeCouple(req.user.id);
    if (!c) throw new HttpError(403, 'Link your partner first', 'not_linked');
    req.couple = { id: c.id, me: req.user.id, partner: partnerIdOf(c, req.user.id), conversationId: c.conversationId };
    next();
  } catch (e) { next(e); }
};

/** Journal, goals and calendar work alone: id and partner are null until a partner is linked. */
const openSpace = async (req: Request, _res: Response, next: NextFunction) => {
  try {
    const c = await activeCouple(req.user.id);
    req.space = { id: c?.id ?? null, me: req.user.id, partner: c ? partnerIdOf(c, req.user.id) : null };
    next();
  } catch (e) { next(e); }
};
/** My solo rows stay mine; rows made while linked are shared by the couple. `owner` is the model's owner column. */
const inSpace = (s: { id: string | null; me: string }, owner: 'authorId' | 'createdById' | 'userId'): any => {
  const solo = { coupleId: null, [owner]: s.me };
  return s.id ? { OR: [{ coupleId: s.id }, solo] } : solo;
};
const everyone = (s: { me: string; partner: string | null }) => (s.partner ? [s.me, s.partner] : [s.me]);

async function coupleView(me: string) {
  const [active, incoming, outgoing] = await Promise.all([
    activeCouple(me),
    prisma.coupleConnection.findMany({ where: { inviteeId: me, status: 'PENDING' }, include: { inviter: { include: { profile: true } } }, orderBy: { createdAt: 'desc' } }),
    prisma.coupleConnection.findMany({ where: { inviterId: me, status: 'PENDING' }, include: { invitee: { include: { profile: true } } } }),
  ]);
  const pendingIn = incoming.map((i) => ({ id: i.id, from: card(i.inviter), createdAt: i.createdAt }));
  const pendingOut = outgoing.map((i) => ({ id: i.id, to: card(i.invitee), createdAt: i.createdAt }));
  if (!active) return { status: 'none', linked: false, pendingIn, pendingOut };
  const partner = await prisma.user.findUniqueOrThrow({ where: { id: partnerIdOf(active, me) }, include: { profile: true } });
  const anniversary = active.anniversary ?? active.startDate;
  return {
    status: 'active', linked: true, id: active.id, iAmHim: (active.himUserId ?? active.inviterId) === me, coupleName: active.coupleName, startDate: fmtDate(active.startDate), anniversary: fmtDate(active.anniversary), theme: active.theme,
    cover: toUrl(active.coverUrl), conversationId: active.conversationId, daysTogether: active.startDate ? daysBetween(active.startDate) : 0,
    nextAnniversary: anniversary ? nextAnnual(anniversary) : null, partner: { ...card(partner), about: partner.profile?.about ?? '', gender: partner.profile?.gender ?? '', dateOfBirth: fmtDate(partner.dateOfBirth) }, pendingIn, pendingOut,
  };
}
export function nextAnnual(d: Date, from = new Date()) {
  const y = from.getUTCFullYear(); let n = new Date(Date.UTC(y, d.getUTCMonth(), d.getUTCDate()));
  if (n.getTime() < Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate())) n = new Date(Date.UTC(y + 1, d.getUTCMonth(), d.getUTCDate()));
  return { date: fmtDate(n), inDays: Math.round((n.getTime() - Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate())) / 86_400_000) };
}
coupleRouter.get('/', wrap(async (req, res) => { res.json(await coupleView(req.user.id)); }));
coupleRouter.get('/profile', wrap(async (req, res) => { res.json(await coupleView(req.user.id)); })); // spec alias

// â”€â”€ invitations â”€â”€
function fromIdentifier(raw?: string): { userId?: string; email?: string; handle?: string; phones?: string[] } {
  if (!raw) return {};
  const code = /^smu-([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})-\d{4}$/i.exec(raw);
  if (code) return { userId: code[1].toLowerCase() };
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(raw)) return { email: raw };
  if (/^\+?[\d\s()-]{7,}$/.test(raw)) { const d = raw.replace(/\D/g, ''); return { phones: [d, `+${d}`, ...(d.length === 10 ? [`+91${d}`] : [])] }; }
  return { handle: raw };
}
const pairLock = (tx: Tx, a: string, b: string) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${[a, b].sort().join('|')}, 0)), pg_advisory_xact_lock(hashtextextended(${'couple-user:' + a}, 0)), pg_advisory_xact_lock(hashtextextended(${'couple-user:' + b}, 0))`;
coupleRouter.post('/invite', validate({ body: z.object({ userId: uuid.optional(), handle: z.string().max(40).optional(), email: z.string().email().optional(), startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), anniversary: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), identifier: z.string().trim().max(120).optional() }) }), wrap(async (req, res) => {
  const me = req.user.id; const b = { ...req.body, ...fromIdentifier(req.body.identifier) };
  const target = await prisma.user.findFirst({
    where: { status: 'ACTIVE', ...(b.userId ? { id: b.userId } : b.handle ? { username: b.handle.replace(/^@/, '').toLowerCase() } : b.email ? { email: b.email.toLowerCase() } : b.phones ? { phone: { in: b.phones } } : { id: '00000000-0000-0000-0000-000000000000' }) },
  });
  if (!target) throw notFound('We could not find that person');
  if (target.id === me) throw bad('You cannot invite yourself');
  if (await isBlockedBetween(me, target.id)) throw notFound('We could not find that person');
  const invite = await prisma.$transaction(async (tx) => {
    await pairLock(tx, me, target.id);
    const busy = await tx.coupleConnection.findFirst({ where: { status: 'ACTIVE', OR: [{ inviterId: { in: [me, target.id] } }, { inviteeId: { in: [me, target.id] } }] } });
    if (busy) throw conflict(busy.inviterId === me || busy.inviteeId === me ? 'You are already connected with a partner' : 'That person is already connected with a partner');
    const open = await tx.coupleConnection.findFirst({ where: { status: 'PENDING', OR: [{ inviterId: me, inviteeId: target.id }, { inviterId: target.id, inviteeId: me }] } });
    if (open) throw conflict(open.inviterId === me ? 'You already invited this person' : 'This person already invited you. Check your invitations.');
    return tx.coupleConnection.create({ data: { inviterId: me, inviteeId: target.id, startDate: toDate(b.startDate), anniversary: toDate(b.anniversary) } });
  });
  const inviter = await prisma.user.findUniqueOrThrow({ where: { id: me } });
  await notify({ userId: target.id, actorId: me, type: 'COUPLE_INVITE', title: 'Couple invitation 💞', body: `${inviter.fullName} invited you to connect as a couple`, data: { inviteId: invite.id } });
  emitToUsers([me, target.id], 'couple:updated', { id: invite.id });
  res.status(201).json({ sent: true, id: invite.id });
}));

const decide = (accept: boolean) => wrap(async (req, res) => {
  const me = req.user.id;
  const invite = await prisma.coupleConnection.findFirst({ where: { id: req.body.inviteId, inviteeId: me, status: 'PENDING' } });
  if (!invite) throw notFound('That invitation is no longer open');
  if (!accept) {
    await prisma.coupleConnection.update({ where: { id: invite.id }, data: { status: 'REJECTED', respondedAt: new Date() } });
    await notify({ userId: invite.inviterId, actorId: me, type: 'COUPLE_UPDATE', title: 'Invitation declined', body: 'Your couple invitation was declined', data: { inviteId: invite.id } });
    emitToUsers([me, invite.inviterId], 'couple:updated', { id: invite.id });
    return res.json({ ok: true, status: 'rejected' });
  }
  const couple = await prisma.$transaction(async (tx) => {
    await pairLock(tx, me, invite.inviterId);
    const fresh = await tx.coupleConnection.findUnique({ where: { id: invite.id } });
    if (!fresh || fresh.status !== 'PENDING') throw conflict('That invitation is no longer open');
    const busy = await tx.coupleConnection.findFirst({ where: { status: 'ACTIVE', OR: [{ inviterId: { in: [me, invite.inviterId] } }, { inviteeId: { in: [me, invite.inviterId] } }] } });
    if (busy) throw conflict('One of you is already connected with a partner');
    const key = [me, invite.inviterId].sort().join(':');
    // a private "couple" conversation; if the two already chat directly we keep that history by upgrading it
    let conv = await tx.conversation.findUnique({ where: { directKey: key } });
    if (conv) conv = await tx.conversation.update({ where: { id: conv.id }, data: { type: 'COUPLE', directKey: null } });
    else conv = await tx.conversation.create({ data: { type: 'COUPLE', createdById: invite.inviterId, members: { create: [{ userId: me }, { userId: invite.inviterId }] } } });
    await tx.conversationMember.updateMany({ where: { conversationId: conv.id, userId: { in: [me, invite.inviterId] }, leftAt: { not: null } }, data: { leftAt: null } });
    // the existing chat (with all its history) moves into Private Space for BOTH people; it is never unlocked or dropped here
    for (const uid of [me, invite.inviterId]) await tx.privateChat.upsert({ where: { userId_conversationId: { userId: uid, conversationId: conv.id } }, create: { userId: uid, conversationId: conv.id }, update: {} });
    return tx.coupleConnection.update({ where: { id: invite.id }, data: { status: 'ACTIVE', respondedAt: new Date(), startDate: invite.startDate ?? new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`), conversationId: conv.id } });
  });
  const mine = await prisma.user.findUniqueOrThrow({ where: { id: me } });
  await notify({ userId: invite.inviterId, actorId: me, type: 'COUPLE_UPDATE', title: 'You’re connected 💞', body: `${mine.fullName} accepted your invitation`, data: { coupleId: couple.id, conversationId: couple.conversationId } });
  emitToUsers([me, invite.inviterId], 'couple:updated', { id: couple.id });
  res.json({ ok: true, status: 'active', couple: await coupleView(me) });
});
coupleRouter.post('/accept', validate({ body: z.object({ inviteId: uuid }) }), decide(true));
coupleRouter.post('/reject', validate({ body: z.object({ inviteId: uuid }) }), decide(false));
coupleRouter.delete('/invite/:id', validate({ params: idParam }), wrap(async (req, res) => { // withdraw my pending invite
  const r = await prisma.coupleConnection.updateMany({ where: { id: req.params.id, inviterId: req.user.id, status: 'PENDING' }, data: { status: 'ENDED', endedAt: new Date(), endedById: req.user.id } });
  if (!r.count) throw notFound('That invitation is no longer open');
  res.json({ ok: true });
}));

async function disconnect(req: Request, res: Response) {
  const c = await activeCouple(req.user.id);
  if (!c) throw notFound('You are not connected with a partner');
  const partner = partnerIdOf(c, req.user.id);
  await prisma.$transaction([
    prisma.coupleConnection.update({ where: { id: c.id }, data: { status: 'ENDED', endedAt: new Date(), endedById: req.user.id } }),
    // shared content stops being shared: each person keeps only what they created, privately
    prisma.coupleMemory.updateMany({ where: { coupleId: c.id }, data: { coupleId: null } }),
    prisma.coupleJournal.updateMany({ where: { coupleId: c.id }, data: { coupleId: null } }),
    prisma.coupleGoal.updateMany({ where: { coupleId: c.id }, data: { coupleId: null } }),
    prisma.coupleAppointment.updateMany({ where: { coupleId: c.id, visibility: 'private' }, data: { coupleId: null } }),
    prisma.coupleAvailability.updateMany({ where: { coupleId: c.id }, data: { coupleId: null } }),
    prisma.coupleCalendarEvent.updateMany({ where: { coupleId: c.id }, data: { coupleId: null } }),
    prisma.locationSession.updateMany({ where: { coupleId: c.id, isActive: true }, data: { isActive: false, stoppedAt: new Date() } }),
    prisma.liveLocation.deleteMany({ where: { coupleId: c.id } }),
    ...(c.conversationId ? [prisma.conversationMember.updateMany({ where: { conversationId: c.conversationId }, data: { leftAt: new Date() } })] : []),
  ]);
  await audit(req.user.id, 'couple.disconnect', { type: 'couple', id: c.id });
  await notify({ userId: partner, actorId: req.user.id, type: 'COUPLE_UPDATE', title: 'Couple connection ended', body: 'Your couple connection was ended.', data: { coupleId: c.id } });
  emitToUsers([req.user.id, partner], 'couple:updated', { id: c.id });
  res.json({ ok: true });
}
coupleRouter.delete('/disconnect', wrap(disconnect));
coupleRouter.delete('/', wrap(disconnect));
coupleRouter.put('/', needCouple, validate({ body: z.object({ coupleName: z.string().max(60).nullable().optional(), startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), anniversary: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(), theme: z.string().max(40).nullable().optional(), iAmHim: z.boolean().optional() }) }), wrap(async (req, res) => {
  const b = req.body;
  await prisma.coupleConnection.update({ where: { id: req.couple.id }, data: { ...(b.coupleName !== undefined ? { coupleName: b.coupleName } : {}), ...(b.startDate ? { startDate: toDate(b.startDate) } : {}), ...(b.anniversary !== undefined ? { anniversary: toDate(b.anniversary) } : {}), ...(b.theme !== undefined ? { theme: b.theme } : {}), ...(b.iAmHim !== undefined ? { himUserId: b.iAmHim ? req.couple.me : req.couple.partner } : {}) } });
  emitToUsers([req.couple.me, req.couple.partner], 'couple:updated', { id: req.couple.id });
  res.json(await coupleView(req.user.id));
}));

// â”€â”€ love notes: a message of type LOVE_NOTE in the couple chat â”€â”€
coupleRouter.post('/love-note', needCouple, validate({ body: z.object({ text: z.string().trim().min(1).max(1000) }) }), wrap(async (req, res) => {
  if (!req.couple.conversationId) throw bad('No couple chat found');
  const r = await sendMessage({ conversationId: req.couple.conversationId, senderId: req.user.id, type: 'LOVE_NOTE', text: req.body.text });
  const { emitToUser } = await import('../lib/realtime.js');
  for (const uid of r.memberIds) emitToUser(uid, 'message:new', messageDto(r.message, uid, r.memberIds));
  res.status(201).json(messageDto(r.message, req.user.id, r.memberIds));
}));

// â”€â”€ journal & bucket list â”€â”€
coupleRouter.get('/journal', openSpace, wrap(async (req, res) => {
  const rows = await prisma.coupleJournal.findMany({ where: inSpace(req.space, 'authorId'), orderBy: [{ date: 'desc' }, { createdAt: 'desc' }], take: 200 });
  res.json(rows.map((j) => ({ id: j.id, title: j.title, body: j.body, text: j.body, date: fmtDate(j.date), mine: j.authorId === req.user.id })));
}));
coupleRouter.post('/journal', openSpace, validate({ body: z.object({ title: z.string().trim().min(1).max(100), body: z.string().max(5000).optional(), text: z.string().max(5000).optional(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }) }), wrap(async (req, res) => {
  const j = await prisma.coupleJournal.create({ data: { coupleId: req.space.id, authorId: req.user.id, title: req.body.title, body: req.body.body ?? req.body.text ?? '', date: toDate(req.body.date) ?? toDate(new Date().toISOString())! } });
  res.status(201).json({ id: j.id, title: j.title, body: j.body, text: j.body, date: fmtDate(j.date), mine: true });
}));
coupleRouter.delete('/journal/:id', openSpace, validate({ params: idParam }), wrap(async (req, res) => {
  const r = await prisma.coupleJournal.deleteMany({ where: { id: req.params.id, authorId: req.user.id } });
  if (!r.count) throw notFound('Entry not found');
  res.json({ ok: true });
}));
coupleRouter.get('/goals', openSpace, wrap(async (req, res) => { res.json((await prisma.coupleGoal.findMany({ where: inSpace(req.space, 'authorId'), orderBy: { createdAt: 'asc' } })).map((g) => ({ id: g.id, title: g.title, text: g.title, done: g.done }))); }));
coupleRouter.post('/goals', openSpace, validate({ body: z.object({ title: z.string().trim().min(1).max(120).optional(), text: z.string().trim().min(1).max(120).optional() }).refine((b) => b.title || b.text, 'Write the goal') }), wrap(async (req, res) => {
  const g = await prisma.coupleGoal.create({ data: { coupleId: req.space.id, authorId: req.user.id, title: (req.body.title || req.body.text)! } });
  res.status(201).json({ id: g.id, title: g.title, text: g.title, done: g.done });
}));
coupleRouter.patch('/goals/:id/toggle', openSpace, validate({ params: idParam }), wrap(async (req, res) => {
  const g = await prisma.coupleGoal.findFirst({ where: { id: req.params.id, ...inSpace(req.space, 'authorId') } });
  if (!g) throw notFound('Goal not found');
  const u = await prisma.coupleGoal.update({ where: { id: g.id }, data: { done: !g.done, doneAt: g.done ? null : new Date() } });
  res.json({ id: u.id, title: u.title, text: u.title, done: u.done });
}));
coupleRouter.delete('/goals/:id', openSpace, validate({ params: idParam }), wrap(async (req, res) => { await prisma.coupleGoal.deleteMany({ where: { id: req.params.id, ...inSpace(req.space, 'authorId') } }); res.json({ ok: true }); }));

// â”€â”€ appointments (booking rules shared with the client; DB exclusion constraints are the last line of defence) â”€â”€
const clean = (s: unknown, max: number) => String(s ?? '').trim().slice(0, max);
const apptDto = (a: any) => ({ id: a.id, couple_id: a.coupleId, created_by: a.createdById, title: a.title, location: a.location, start_time: a.startTime.toISOString(), end_time: a.endTime.toISOString(), notes: a.notes, visibility: a.visibility, status: a.status, rev: a.rev, created_at: a.createdAt.toISOString(), updated_at: a.updatedAt.toISOString() });
const availDto = (b: any) => ({ id: b.id, user_id: b.userId, couple_id: b.coupleId, start_time: b.startTime.toISOString(), end_time: b.endTime.toISOString(), availability_type: b.type });
const outAppt = (a: any, uid: string) => viewAppointment(apptDto(a), uid);

async function withCoupleLock<T>(coupleId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${'couple:' + coupleId}, 0))`; // serialise one couple's writes
      return fn(tx);
    });
  } catch (e: any) {
    if (e?.code === '23P01' || /exclusion constraint|23P01/.test(String(e?.message))) throw new HttpError(409, 'That time was just taken. Pick another slot.', 'overlap');
    throw e;
  }
}
const range = (qs: any): [Date, Date] => {
  const from = qs.from ? new Date(qs.from) : null; const to = qs.to ? new Date(qs.to) : null;
  if (!from || !to || Number.isNaN(+from) || Number.isNaN(+to) || to <= from || +to - +from > 62 * 864e5) throw new HttpError(400, 'Send a valid from/to (at most 62 days)', 'bad_range');
  return [from, to];
};
const apptsIn = (db: Tx | typeof prisma, space: { id: string | null; me: string }, from: Date, to: Date) => db.coupleAppointment.findMany({ where: { ...inSpace(space, 'createdById'), status: 'confirmed', startTime: { lt: to }, endTime: { gt: from } }, orderBy: { startTime: 'asc' } });
const availIn = (db: Tx | typeof prisma, space: { id: string | null; me: string }, from: Date, to: Date) => db.coupleAvailability.findMany({ where: { ...inSpace(space, 'userId'), startTime: { lt: to }, endTime: { gt: from } } });
const ctxOf = (appts: any[], avail: any[]) => ({ appointments: appts.map(apptDto), availability: avail.map(availDto) });
const partnerNote = async (req: Request, text: string) => req.space.partner && notify({ userId: req.space.partner, actorId: req.space.me, type: 'COUPLE_UPDATE', title: 'Couple calendar', body: text, data: { kind: 'appointment' } });
const firstName = async (id: string) => ((await prisma.user.findUnique({ where: { id }, select: { fullName: true } }))?.fullName ?? 'Your partner').split(' ')[0];

// ── plan invitations ──
// "Plan together" is an invitation: it lives in couple_plan_invites (raw SQL, created on first use) and only becomes a real
// appointment when the partner accepts. Whoever sent the latest version waits; the other person can accept, decline or modify.
let invitesReady: Promise<void> | null = null;
const ensureInvites = () => (invitesReady ??= (async () => {
  await prisma.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "couple_plan_invites" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "coupleId" UUID NOT NULL,
  "createdById" UUID NOT NULL,
  "proposedById" UUID NOT NULL,
  "title" TEXT NOT NULL,
  "location" TEXT NOT NULL DEFAULT '',
  "startTime" TIMESTAMP(3) NOT NULL,
  "endTime" TIMESTAMP(3) NOT NULL,
  "notes" TEXT NOT NULL DEFAULT '',
  "status" TEXT NOT NULL DEFAULT 'pending',
  "rev" INTEGER NOT NULL DEFAULT 1,
  "appointmentId" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT (now() AT TIME ZONE 'UTC'),
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT (now() AT TIME ZONE 'UTC'),
  CONSTRAINT "couple_plan_invites_pkey" PRIMARY KEY ("id")
)`);
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "couple_plan_invites_coupleId_status_idx" ON "couple_plan_invites" ("coupleId", "status")`);
})().catch((e) => { invitesReady = null; throw e; }));
type Invite = { id: string; coupleId: string; createdById: string; proposedById: string; title: string; location: string; startTime: Date; endTime: Date; notes: string; status: string; rev: number };
const inviteDto = (a: Invite, me: string) => ({
  id: a.id, couple_id: a.coupleId, created_by: a.createdById, proposed_by: a.proposedById, title: a.title, location: a.location, start_time: a.startTime.toISOString(), end_time: a.endTime.toISOString(),
  notes: a.createdById === me ? a.notes : '', visibility: 'shared', status: 'pending', rev: a.rev, incoming: a.proposedById !== me,
});
async function pendingInvite(db: Tx | typeof prisma, id: string, coupleId: string | null): Promise<Invite | null> {
  if (!coupleId) return null;
  await ensureInvites();
  const rows = await db.$queryRaw<Invite[]>`SELECT * FROM couple_plan_invites WHERE id = ${id}::uuid AND "coupleId" = ${coupleId}::uuid AND status = 'pending'`;
  return rows[0] ?? null;
}
const PLAN_VERB: Record<string, string> = { invited: 'invited you to', modified: 'suggested changes to', accepted: 'accepted', declined: 'declined', withdrew: 'withdrew the invitation to' };
const planLabel = (a: { title: string; location: string }) => apptLabel({ title: a.title, location: a.location });
const inviteNote = async (req: Request, a: Invite, verb: 'invited' | 'modified') => req.space.partner && notify({
  userId: req.space.partner, actorId: req.space.me, type: 'COUPLE_UPDATE', title: verb === 'invited' ? 'Plan invitation 💌' : 'Plan changed ✏️',
  body: `${await firstName(req.space.me)} ${PLAN_VERB[verb]} ${planLabel(a)}`, data: { kind: 'plan_invite', appointmentId: a.id, rev: a.rev, action: verb, startTime: a.startTime.toISOString() },
});
const replyNote = async (req: Request, a: Invite, verb: 'accepted' | 'declined' | 'withdrew', to: string) => notify({
  userId: to, actorId: req.space.me, type: 'COUPLE_UPDATE', title: verb === 'accepted' ? 'Plan confirmed 🎉' : verb === 'declined' ? 'Plan declined' : 'Invitation withdrawn',
  body: `${await firstName(req.space.me)} ${PLAN_VERB[verb]} ${planLabel(a)}`, data: { kind: 'plan_reply', appointmentId: a.id, action: verb },
});
const ping = (req: Request, name: string, id: string) => emitToUsers([req.space.me, ...(req.space.partner ? [req.space.partner] : [])], name, { id });

// Invitations waiting for an answer (both directions): the notification centre and the day sheet read this.
coupleRouter.get('/appointments/invitations', openSpace, wrap(async (req, res) => {
  if (!req.space.partner || !req.space.id) return res.json([]);
  await ensureInvites();
  const rows = await prisma.$queryRaw<Invite[]>`SELECT * FROM couple_plan_invites WHERE "coupleId" = ${req.space.id}::uuid AND status = 'pending' AND "endTime" > (now() AT TIME ZONE 'UTC') ORDER BY "startTime" ASC`;
  res.json(rows.map((a) => inviteDto(a, req.space.me)));
}));
// Answer an invitation. Only the person who did NOT send the latest version may accept or decline it.
coupleRouter.post('/appointments/:id/respond', openSpace, validate({ params: idParam, body: z.object({ action: z.enum(['accept', 'decline']), rev: z.number().int().optional() }) }), wrap(async (req, res) => {
  const { action } = req.body as { action: 'accept' | 'decline' };
  const out = await withCoupleLock(req.space.id ?? req.space.me, async (tx) => {
    const cur = await pendingInvite(tx, req.params.id, req.space.id);
    if (!cur) throw new HttpError(404, 'That invitation is no longer open', 'not_found');
    if (cur.proposedById === req.space.me) throw new HttpError(403, 'Wait for your partner to answer this one', 'not_yours');
    if (req.body.rev != null && Number(req.body.rev) !== cur.rev) throw new HttpError(409, 'This invitation was just changed. Showing the latest version.', 'stale');
    if (action === 'decline') {
      await tx.$executeRaw`UPDATE couple_plan_invites SET status = 'declined', rev = rev + 1, "updatedAt" = (now() AT TIME ZONE 'UTC') WHERE id = ${cur.id}::uuid`;
      return { invite: cur, appt: null as any };
    }
    if (startsInPast(cur.startTime)) throw new HttpError(422, PAST_MESSAGE, 'in_past');
    const win = { start: +cur.startTime, end: +cur.endTime };
    const lo = new Date(win.start - 12 * 36e5), hi = new Date(win.end + 12 * 36e5);
    const ctx = ctxOf(await apptsIn(tx, req.space, lo, hi), await availIn(tx, req.space, lo, hi));
    const verdict = checkBooking({ range: win, window: win, users: everyone(req.space), ...ctx });
    if (!verdict.ok) throw new HttpError(409, `${verdict.message} Tap Modify to suggest another time.`, verdict.code);
    const appt = await tx.coupleAppointment.create({ data: { coupleId: req.space.id, createdById: cur.createdById, title: cur.title, location: cur.location, startTime: cur.startTime, endTime: cur.endTime, notes: cur.notes, visibility: 'shared' } });
    await tx.$executeRaw`UPDATE couple_plan_invites SET status = 'accepted', rev = rev + 1, "appointmentId" = ${appt.id}::uuid, "updatedAt" = (now() AT TIME ZONE 'UTC') WHERE id = ${cur.id}::uuid`;
    return { invite: cur, appt };
  });
  await replyNote(req, out.invite, action === 'accept' ? 'accepted' : 'declined', out.invite.proposedById);
  ping(req, out.appt ? 'appointment:created' : 'appointment:cancelled', out.appt?.id ?? out.invite.id);
  res.json({ ok: true, status: out.appt ? 'confirmed' : 'declined', appointment: out.appt ? outAppt(out.appt, req.space.me) : null });
}));

coupleRouter.get('/appointments', openSpace, wrap(async (req, res) => {
  const [from, to] = range(req.query);
  res.json((await apptsIn(prisma, req.space, from, to)).map((a) => outAppt(a, req.space.me)).filter(Boolean)); // partner's private rows dropped, notes stripped
}));
const apptFields = (b: any, existing?: any) => {
  const visibility = b.visibility ? (b.visibility === 'private' ? 'private' : 'shared') : existing?.visibility || 'shared';
  const title = b.title !== undefined || !existing ? clean(b.title, 80) : existing.title;
  const location = b.location !== undefined || !existing ? clean(b.location, 120) : existing.location;
  if (!title) throw new HttpError(400, 'Give it a name', 'title_required');
  if (visibility === 'shared' && !location) throw new HttpError(400, 'Add a location so your partner knows where', 'location_required');
  const start = b.start_time ?? existing?.startTime.toISOString(); const end = b.end_time ?? existing?.endTime.toISOString();
  const v = validateRange(start, end, { now: Date.now() });
  if (!v.ok) throw new HttpError(422, v.message!, v.code);
  if ((!existing || ms(start) !== +existing.startTime) && startsInPast(start)) throw new HttpError(422, PAST_MESSAGE, 'in_past');
  return { visibility, title, location, start: iso(start), end: iso(end) };
};
const windowOf = (b: any, start: string, end: string) => {
  const s = b.window?.start ? ms(b.window.start) : ms(start) - 12 * 36e5; const e = b.window?.end ? ms(b.window.end) : ms(end) + 12 * 36e5;
  if (!(e > s) || e - s > 36e5 * 26 || s > ms(start) || e < ms(end)) throw new HttpError(400, 'Invalid planning window', 'bad_window');
  return { start: s, end: e };
};
coupleRouter.post('/appointments', openSpace, wrap(async (req, res) => {
  const f = apptFields(req.space.partner ? req.body : { ...req.body, visibility: 'private' });
  if (f.visibility === 'shared' && req.space.partner && req.space.id) { // plan together = send an invitation (nothing is booked until it is accepted)
    await ensureInvites();
    const win = windowOf(req.body, f.start, f.end);
    const lo = new Date(Math.min(win.start, ms(f.start))); const hi = new Date(Math.max(win.end, ms(f.end)));
    const ctx = ctxOf(await apptsIn(prisma, req.space, lo, hi), await availIn(prisma, req.space, lo, hi));
    const verdict = checkBooking({ range: { start: ms(f.start), end: ms(f.end) }, window: win, users: everyone(req.space), ...ctx });
    if (!verdict.ok) throw new HttpError(409, verdict.message!, verdict.code);
    const rows = await prisma.$queryRaw<Invite[]>`INSERT INTO couple_plan_invites ("coupleId","createdById","proposedById",title,location,"startTime","endTime",notes)
      VALUES (${req.space.id}::uuid, ${req.space.me}::uuid, ${req.space.me}::uuid, ${f.title}, ${f.location}, ${new Date(f.start).toISOString()}::timestamptz AT TIME ZONE 'UTC', ${new Date(f.end).toISOString()}::timestamptz AT TIME ZONE 'UTC', ${clean(req.body.notes, 500)}) RETURNING *`;
    await inviteNote(req, rows[0], 'invited');
    ping(req, 'appointment:created', rows[0].id);
    return res.status(201).json(inviteDto(rows[0], req.space.me));
  }
  const created = await withCoupleLock(req.space.id ?? req.space.me, async (tx) => {
    const win = f.visibility === 'shared' ? windowOf(req.body, f.start, f.end) : { start: ms(f.start), end: ms(f.end) };
    const lo = new Date(Math.min(win.start, ms(f.start))); const hi = new Date(Math.max(win.end, ms(f.end)));
    const ctx = ctxOf(await apptsIn(tx, req.space, lo, hi), await availIn(tx, req.space, lo, hi));
    const r = { start: ms(f.start), end: ms(f.end) };
    const verdict = f.visibility === 'shared' && req.space.partner ? checkBooking({ range: r, window: win, users: everyone(req.space), ...ctx }) : checkPersonal({ range: r, userId: req.space.me, appointments: ctx.appointments });
    if (!verdict.ok) throw new HttpError(409, verdict.message!, verdict.code);
    return tx.coupleAppointment.create({ data: { coupleId: req.space.id, createdById: req.space.me, title: f.title, location: f.location, startTime: new Date(f.start), endTime: new Date(f.end), notes: clean(req.body.notes, 500), visibility: f.visibility } });
  });
  if (created.visibility === 'shared') await partnerNote(req, `${await firstName(req.space.me)} booked ${apptLabel(apptDto(created))}`);
  emitToUsers([req.space.me, ...(created.visibility === 'shared' && req.space.partner ? [req.space.partner] : [])], 'appointment:created', { id: created.id });
  if (created.visibility !== 'shared' && req.space.partner) emitToUsers([req.space.partner], 'availability:updated', {});
  res.status(201).json(outAppt(created, req.space.me));
}));
coupleRouter.put('/appointments/:id', openSpace, validate({ params: idParam }), wrap(async (req, res) => {
  const inv = await pendingInvite(prisma, req.params.id, req.space.id);
  if (inv) { // modify and resend: the turn passes to the other person
    if (req.body.rev != null && Number(req.body.rev) !== inv.rev) throw new HttpError(409, 'This was just changed. Showing the latest version.', 'stale');
    const f = apptFields(req.body, { visibility: 'shared', title: inv.title, location: inv.location, startTime: inv.startTime, endTime: inv.endTime });
    const win = windowOf(req.body, f.start, f.end);
    const lo = new Date(Math.min(win.start, ms(f.start))); const hi = new Date(Math.max(win.end, ms(f.end)));
    const ctx = ctxOf(await apptsIn(prisma, req.space, lo, hi), await availIn(prisma, req.space, lo, hi));
    const verdict = checkBooking({ range: { start: ms(f.start), end: ms(f.end) }, window: win, users: everyone(req.space), ...ctx });
    if (!verdict.ok) throw new HttpError(409, verdict.message!, verdict.code);
    const notes = inv.createdById === req.space.me && req.body.notes !== undefined ? clean(req.body.notes, 500) : inv.notes;
    const rows = await prisma.$queryRaw<Invite[]>`UPDATE couple_plan_invites SET title = ${f.title}, location = ${f.location}, "startTime" = ${new Date(f.start).toISOString()}::timestamptz AT TIME ZONE 'UTC', "endTime" = ${new Date(f.end).toISOString()}::timestamptz AT TIME ZONE 'UTC',
      notes = ${notes}, "proposedById" = ${req.space.me}::uuid, rev = rev + 1, "updatedAt" = (now() AT TIME ZONE 'UTC') WHERE id = ${inv.id}::uuid AND status = 'pending' RETURNING *`;
    if (!rows[0]) throw new HttpError(404, 'That invitation is no longer open', 'not_found');
    await inviteNote(req, rows[0], 'modified');
    ping(req, 'appointment:updated', rows[0].id);
    return res.json(inviteDto(rows[0], req.space.me));
  }
  const updated = await withCoupleLock(req.space.id ?? req.space.me, async (tx) => {
    const cur = await tx.coupleAppointment.findFirst({ where: { id: req.params.id, ...inSpace(req.space, 'createdById'), status: 'confirmed' } });
    if (!cur || outAppt(cur, req.space.me) === null) throw new HttpError(404, 'That appointment no longer exists', 'not_found');
    if (req.body.rev != null && Number(req.body.rev) !== cur.rev) throw new HttpError(409, 'This was just changed. Showing the latest version.', 'stale');
    const f = apptFields(req.body, cur); const win = f.visibility === 'shared' ? windowOf(req.body, f.start, f.end) : { start: ms(f.start), end: ms(f.end) };
    const lo = new Date(Math.min(win.start, ms(f.start))); const hi = new Date(Math.max(win.end, ms(f.end)));
    const ctx = ctxOf(await apptsIn(tx, req.space, lo, hi), await availIn(tx, req.space, lo, hi));
    const r = { start: ms(f.start), end: ms(f.end) };
    const verdict = f.visibility === 'shared' && req.space.partner ? checkBooking({ range: r, window: win, users: everyone(req.space), ignoreId: cur.id, ...ctx }) : checkPersonal({ range: r, userId: cur.createdById, ignoreId: cur.id, appointments: ctx.appointments });
    if (!verdict.ok) throw new HttpError(409, verdict.message!, verdict.code);
    const notes = cur.createdById === req.space.me && req.body.notes !== undefined ? clean(req.body.notes, 500) : cur.notes; // notes stay with their author
    return tx.coupleAppointment.update({ where: { id: cur.id }, data: { title: f.title, location: f.location, startTime: new Date(f.start), endTime: new Date(f.end), notes, rev: { increment: 1 } } });
  });
  if (updated.visibility === 'shared') await partnerNote(req, `${await firstName(req.space.me)} changed ${apptLabel(apptDto(updated))}`);
  emitToUsers([req.space.me, ...(updated.visibility === 'shared' && req.space.partner ? [req.space.partner] : [])], 'appointment:updated', { id: updated.id });
  if (updated.visibility !== 'shared' && req.space.partner) emitToUsers([req.space.partner], 'availability:updated', {});
  res.json(outAppt(updated, req.space.me));
}));
coupleRouter.delete('/appointments/:id', openSpace, validate({ params: idParam }), wrap(async (req, res) => {
  const inv = await pendingInvite(prisma, req.params.id, req.space.id);
  if (inv) { // withdraw an invitation that has not been accepted
    await prisma.$executeRaw`UPDATE couple_plan_invites SET status = 'withdrawn', rev = rev + 1, "updatedAt" = (now() AT TIME ZONE 'UTC') WHERE id = ${inv.id}::uuid AND status = 'pending'`;
    if (req.space.partner) await replyNote(req, inv, 'withdrew', req.space.partner);
    ping(req, 'appointment:cancelled', inv.id);
    return res.json({ ok: true });
  }
  const gone = await withCoupleLock(req.space.id ?? req.space.me, async (tx) => {
    const cur = await tx.coupleAppointment.findFirst({ where: { id: req.params.id, status: 'confirmed', AND: [inSpace(req.space, 'createdById'), { OR: [{ visibility: 'shared' }, { createdById: req.space.me }] }] } });
    if (!cur) throw new HttpError(404, 'That appointment no longer exists', 'not_found');
    return tx.coupleAppointment.update({ where: { id: cur.id }, data: { status: 'cancelled', rev: { increment: 1 } } });
  });
  if (gone.visibility === 'shared') await partnerNote(req, `${await firstName(req.space.me)} cancelled ${apptLabel(apptDto(gone))}`);
  emitToUsers([req.space.me, ...(gone.visibility === 'shared' && req.space.partner ? [req.space.partner] : [])], 'appointment:cancelled', { id: gone.id });
  if (gone.visibility !== 'shared' && req.space.partner) emitToUsers([req.space.partner], 'availability:updated', {});
  res.json({ ok: true });
}));

// â”€â”€ availability (own blocks only) + mutual free slots â”€â”€
const blockBody = (b: any) => {
  if (!['busy', 'available'].includes(b.availability_type)) throw new HttpError(400, 'Choose busy or available', 'bad_type');
  const v = validateRange(b.start_time, b.end_time, { maxHours: 24 });
  if (!v.ok) throw new HttpError(422, v.message!, v.code);
  return { startTime: new Date(iso(b.start_time)), endTime: new Date(iso(b.end_time)), type: b.availability_type as string };
};
coupleRouter.get('/availability', openSpace, wrap(async (req, res) => {
  const [from, to] = range(req.query);
  res.json((await prisma.coupleAvailability.findMany({ where: { userId: req.space.me, startTime: { lt: to }, endTime: { gt: from } }, orderBy: { startTime: 'asc' } })).map(availDto));
}));
coupleRouter.post('/availability', openSpace, wrap(async (req, res) => {
  if (req.body.start_time && startsInPast(req.body.start_time)) throw new HttpError(422, PAST_MESSAGE, 'in_past');
  const b = await prisma.coupleAvailability.create({ data: { userId: req.space.me, coupleId: req.space.id, ...blockBody(req.body) } });
  emitToUsers(everyone(req.space), 'availability:updated', {});
  res.status(201).json(availDto(b));
}));
coupleRouter.put('/availability/:id', openSpace, validate({ params: idParam }), wrap(async (req, res) => {
  const old = await prisma.coupleAvailability.findFirst({ where: { id: req.params.id, userId: req.space.me } });
  if (old && req.body.start_time && ms(req.body.start_time) !== +old.startTime && startsInPast(req.body.start_time)) throw new HttpError(422, PAST_MESSAGE, 'in_past');
  const r = await prisma.coupleAvailability.updateMany({ where: { id: req.params.id, userId: req.space.me }, data: blockBody(req.body) });
  if (!r.count) throw new HttpError(404, 'Block not found', 'not_found');
  emitToUsers(everyone(req.space), 'availability:updated', {});
  res.json(availDto(await prisma.coupleAvailability.findUniqueOrThrow({ where: { id: req.params.id } })));
}));
coupleRouter.delete('/availability/:id', openSpace, validate({ params: idParam }), wrap(async (req, res) => {
  const r = await prisma.coupleAvailability.deleteMany({ where: { id: req.params.id, userId: req.space.me } });
  if (!r.count) throw new HttpError(404, 'Block not found', 'not_found');
  emitToUsers(everyone(req.space), 'availability:updated', {});
  res.json({ ok: true });
}));
// Both partners' plans for the day bar. A partner's private plan or busy block goes out as time only.
coupleRouter.get('/plans', openSpace, wrap(async (req, res) => {
  const [from, to] = range(req.query);
  const [appts, blocks] = await Promise.all([apptsIn(prisma, req.space, from, to), availIn(prisma, req.space, from, to)]);
  const row = (id: string, userId: string, start: Date, end: Date, shared: boolean, label: string) => ({ id, mine: userId === req.space.me, start_time: start.toISOString(), end_time: end.toISOString(), shared, label });
  res.json([
    ...appts.map((a) => row(a.id, a.createdById, a.startTime, a.endTime, a.visibility === 'shared', outAppt(a, req.space.me) ? apptLabel(apptDto(a)) : 'Busy')),
    ...blocks.filter((b) => b.type === 'busy').map((b) => row(b.id, b.userId, b.startTime, b.endTime, false, 'Busy')),
  ].sort((a, b) => a.start_time.localeCompare(b.start_time)));
}));
coupleRouter.get('/slots', needCouple, wrap(async (req, res) => {
  const [from, to] = range(req.query);
  if (+to - +from > 36e5 * 26) throw new HttpError(400, 'Ask for one day at a time', 'bad_range');
  const ctx = ctxOf(await apptsIn(prisma, req.couple, from, to), await availIn(prisma, req.couple, from, to));
  const ignoreId = req.query.ignoreId ? String(req.query.ignoreId) : null;
  const side = (u: string) => ({ available: availableFor(u, ctx.availability), busy: busyFor(u, { ...ctx, ignoreId }) });
  res.json(mutualAvailability({ from: +from, to: +to, slotMinutes: Number(req.query.minutes) || 30, notBefore: req.query.notBefore ? ms(String(req.query.notBefore)) : null, me: side(req.couple.me), partner: side(req.couple.partner) })); // free/busy shape only, never titles
}));

// â”€â”€ live location (consent-based, expiring, latest position only) â”€â”€
const sessDto = (s: any) => s && ({ id: s.id, user_id: s.userId, couple_id: s.coupleId, is_active: s.isActive, expires_at: s.expiresAt?.toISOString() ?? null, started_at: s.startedAt.toISOString(), stopped_at: s.stoppedAt?.toISOString() ?? null });
const locDto = (l: any) => l && ({ user_id: l.userId, couple_id: l.coupleId, latitude: l.latitude, longitude: l.longitude, accuracy: l.accuracy, updated_at: l.updatedAt.toISOString() });
const activeSession = (userId: string) => prisma.locationSession.findFirst({ where: { userId, isActive: true } });
coupleRouter.get('/location', needCouple, wrap(async (req, res) => {
  const { me, partner } = req.couple;
  for (const uid of [me, partner]) { // reads enforce expiry themselves; the janitor job is only housekeeping
    const s = await activeSession(uid); const l = await prisma.liveLocation.findUnique({ where: { userId: uid } });
    if (s && !sessionActive(sessDto(s), Date.now(), l?.updatedAt)) await prisma.$transaction([prisma.locationSession.update({ where: { id: s.id }, data: { isActive: false, stoppedAt: new Date() } }), prisma.liveLocation.deleteMany({ where: { userId: uid } })]);
  }
  const [mySession, myLoc, pSession, pLoc] = await Promise.all([activeSession(me), prisma.liveLocation.findUnique({ where: { userId: me } }), activeSession(partner), prisma.liveLocation.findUnique({ where: { userId: partner } })]);
  res.json({ session: sessDto(mySession), me: locDto(myLoc), partner: visibleLocation({ session: sessDto(pSession), location: locDto(pLoc) }), partnerSharing: sessionActive(sessDto(pSession), Date.now(), pLoc?.updatedAt), serverTime: new Date().toISOString() });
}));
coupleRouter.post('/location/session', needCouple, wrap(async (req, res) => {
  const exp = expiryFor(req.body.duration);
  if (exp === undefined) throw new HttpError(400, 'Choose 15 minutes, 1 hour, 8 hours or until you turn it off', 'bad_duration');
  const s = await withCoupleLock(req.couple.id, async (tx) => {
    await tx.locationSession.updateMany({ where: { userId: req.couple.me, isActive: true }, data: { isActive: false, stoppedAt: new Date() } });
    return tx.locationSession.create({ data: { userId: req.couple.me, coupleId: req.couple.id, expiresAt: exp ? new Date(exp) : null } });
  });
  await notify({ userId: req.couple.partner, actorId: req.couple.me, type: 'COUPLE_UPDATE', title: 'Live location', body: `${await firstName(req.couple.me)} is sharing a live location with you`, data: { kind: 'location' } });
  emitToUsers([req.couple.me, req.couple.partner], 'location:started', { expires_at: s.expiresAt });
  res.status(201).json(sessDto(s));
}));
coupleRouter.delete('/location/session', needCouple, wrap(async (req, res) => {
  await prisma.$transaction([prisma.locationSession.updateMany({ where: { userId: req.couple.me, isActive: true }, data: { isActive: false, stoppedAt: new Date() } }), prisma.liveLocation.deleteMany({ where: { userId: req.couple.me } })]);
  emitToUsers([req.couple.me, req.couple.partner], 'location:stopped', { reason: 'stopped' });
  res.json({ ok: true });
}));
coupleRouter.put('/location', needCouple, wrap(async (req, res) => {
  const lat = Number(req.body.latitude); const lng = Number(req.body.longitude); const acc = req.body.accuracy == null ? null : Number(req.body.accuracy);
  if (!validCoords(lat, lng, acc)) throw new HttpError(422, 'Those coordinates are not valid', 'bad_coords');
  const s = await activeSession(req.couple.me); const cur = await prisma.liveLocation.findUnique({ where: { userId: req.couple.me } });
  if (!s || !sessionActive(sessDto(s), Date.now(), cur?.updatedAt)) throw new HttpError(403, 'Location sharing is not turned on', 'not_sharing');
  if (cur && Date.now() - cur.updatedAt.getTime() < 5000) throw new HttpError(429, 'Slow down', 'too_fast'); // at most one write per 5 s
  const l = await prisma.liveLocation.upsert({ where: { userId: req.couple.me }, create: { userId: req.couple.me, coupleId: req.couple.id, latitude: lat, longitude: lng, accuracy: acc }, update: { latitude: lat, longitude: lng, accuracy: acc, updatedAt: new Date() } });
  emitToUsers([req.couple.partner], 'location:update', {}); // partner re-fetches; coordinates never travel inside the event
  res.json(locDto(l));
}));
coupleRouter.post('/location/request', needCouple, wrap(async (req, res) => {
  const recent = await prisma.notification.findFirst({ where: { userId: req.couple.partner, actorId: req.couple.me, type: 'COUPLE_UPDATE', createdAt: { gt: new Date(Date.now() - 10 * 60_000) }, data: { path: ['kind'], equals: 'location_request' } } });
  if (recent) throw new HttpError(429, 'You asked a moment ago. Give them a little time.', 'too_soon');
  await notify({ userId: req.couple.partner, actorId: req.couple.me, type: 'COUPLE_UPDATE', title: 'Live location', body: `${await firstName(req.couple.me)} asked if you can share your live location`, data: { kind: 'location_request' } }); // a request only; it never switches anything on
  emitToUsers([req.couple.partner], 'location:request', {});
  res.json({ sent: true });
}));

// â”€â”€ shared calendar (spec: GET/POST /couple/calendar) â€” same data as /events â”€â”€
coupleRouter.get('/calendar', needCouple, wrap(async (req, res) => {
  const { listEvents } = await import('./misc.js');
  res.json(await listEvents(req.user.id));
}));
coupleRouter.post('/calendar', needCouple, wrap(async (req, res) => {
  const { createEvent } = await import('./misc.js');
  res.status(201).json(await createEvent(req.user.id, { ...req.body, shared: true }));
}));

void forbidden; void blockedIds; void Prisma;

