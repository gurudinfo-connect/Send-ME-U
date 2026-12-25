import { prisma, Tx } from '../lib/db';
import { toUrl, toAvatarUrl } from '../lib/storage';

export const normEmail = (s: string) => s.trim().toLowerCase();
export const normPhone = (s: string) => { const t = s.replace(/[\s()-]/g, ''); return t.startsWith('00') ? `+${t.slice(2)}` : t; };
/** Every way the same number can be written ("98765 43210", "+91 98765 43210", "919876543210", "0098..."). `cc` is the country code assumed when none was typed. */
export const phoneCandidates = (raw: string, cc: string): string[] => {
  const t = raw.replace(/[^\d+]/g, '');
  if (!t) return [];
  let digits: string; let international = false;
  if (t.startsWith('+')) { digits = t.slice(1).replace(/\D/g, ''); international = true; }
  else if (t.startsWith('00')) { digits = t.slice(2); international = true; }
  else digits = t;
  if (digits.length < 7 || digits.length > 15) return [];
  const out = new Set<string>();
  if (international) {
    out.add(`+${digits}`); out.add(digits);
    const ccDigits = cc.slice(1); // an account saved without the country code ("98765 43210") is the same person as "+91 98765 43210"
    if (digits.startsWith(ccDigits) && digits.length - ccDigits.length >= 7) out.add(digits.slice(ccDigits.length));
  }
  else {
    const national = digits.replace(/^0+/, '');
    const ccDigits = cc.slice(1);
    out.add(`${cc}${national}`); out.add(`${ccDigits}${national}`); out.add(national); // national = how an older account without a country code is stored
    if (national.startsWith(ccDigits) && national.length > 10) { out.add(`+${national}`); out.add(national.slice(ccDigits.length)); } // already has the country code, just no "+"
  }
  return [...out];
};
export const normUsername = (s: string) => s.trim().replace(/^@/, '').toLowerCase();
export const isEmail = (s: string) => /^\S+@\S+\.\S+$/.test(s);
export const USERNAME_RE = /^[a-z0-9._]{3,30}$/;
export const RESERVED = new Set(['admin', 'administrator', 'support', 'help', 'sendmeu', 'send.me.u', 'root', 'system', 'moderator', 'official']);
const reservedKey = (u: string) => u.replace(/[._]/g, '');
const RESERVED_KEYS = new Set([...RESERVED].map(reservedKey));
// Only the USERNAME is checked (never the display name). Separators are ignored, so "a.d.m.i.n" and "send_me_u" count as reserved too.
export const isReservedUsername = (u: string) => RESERVED.has(u) || RESERVED_KEYS.has(reservedKey(u));

export const userInclude = { profile: true } as const;

type UserWithProfile = { id: string; fullName: string; username: string; verified?: boolean; isPremium?: boolean; profile?: { avatarUrl?: string | null; avatarThumbUrl?: string | null; bio?: string; gender?: string | null } | null };
/** Minimal public card used in lists, chat headers, viewers, etc. */
export const card = (u: UserWithProfile) => ({
  id: u.id, name: u.fullName, handle: `@${u.username}`, username: u.username, avatar: toAvatarUrl(u.profile?.avatarThumbUrl || u.profile?.avatarUrl), verified: !!u.verified,
  gender: u.profile?.gender ?? '', isPremium: !!u.isPremium,
});

export const meDto = (u: any, extra: Record<string, unknown> = {}) => ({
  id: u.id, name: u.fullName, fullName: u.fullName, handle: u.username, username: u.username, email: u.email, phone: u.phone ?? '',
  about: u.profile?.about ?? '', gender: u.profile?.gender ?? '', bio: u.profile?.bio ?? '', links: u.profile?.links ?? '', title: u.profile?.title ?? '', location: u.profile?.location ?? '',
  website: u.profile?.website ?? '', skills: u.profile?.skills ?? [], interests: u.profile?.interests ?? [],
  avatar: toAvatarUrl(u.profile?.avatarUrl), isPrivate: u.isPrivate, isPremium: !!u.isPremium, verified: u.verified, role: u.role,
  dateOfBirth: u.dateOfBirth ? u.dateOfBirth.toISOString().slice(0, 10) : null,
  emailVerified: !!u.emailVerifiedAt, phoneVerified: !!u.phoneVerifiedAt, createdAt: u.createdAt, ...extra,
});

/** Mutual block check: neither side may interact with, find or read the other. */
export async function isBlockedBetween(a: string, b: string, db: Tx | typeof prisma = prisma) {
  const r = await db.blockedUser.findFirst({ where: { OR: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] }, select: { blockerId: true } });
  return !!r;
}
export async function blockedIds(userId: string): Promise<string[]> {
  const rows = await prisma.blockedUser.findMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] }, select: { blockerId: true, blockedId: true } });
  return rows.map((r) => (r.blockerId === userId ? r.blockedId : r.blockerId));
}

export const directKey = (a: string, b: string) => (a < b ? `${a}:${b}` : `${b}:${a}`);
export const fmtDate = (d?: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
export const toDate = (s?: string | null) => (s ? new Date(`${s.slice(0, 10)}T00:00:00.000Z`) : null);

export async function audit(actorId: string | null, action: string, target?: { type?: string; id?: string }, meta?: Record<string, unknown>, ip?: string) {
  try { await prisma.auditLog.create({ data: { actorId, action, targetType: target?.type, targetId: target?.id, meta: meta as any, ip } }); } catch { /* never block the request */ }
}
export const MS = { min: 60_000, hour: 3_600_000, day: 86_400_000 };
