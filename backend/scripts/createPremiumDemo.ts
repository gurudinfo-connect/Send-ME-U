/**
 * Creates 3 premium demo accounts for testing (one per ribbon style). Run: npm run demo:premium
 * Safe to run again: it only ever touches its own @demo.sendmeu.app accounts, and sets a new password each time.
 */
import crypto from 'node:crypto';
import { hashPassword } from '../src/lib/crypto';
import { prisma } from '../src/lib/db';

const PEOPLE = [
  ['demo_ravi', 'Ravi Demo', 'He/Him'],     // blue bow tie ribbon
  ['demo_priya', 'Priya Demo', 'She/Her'],  // pink ribbon
  ['demo_sam', 'Sam Demo', 'They/Them'],    // rainbow ribbon
] as const;

async function main() {
  const password = process.env.DEMO_PASSWORD || `Smu!${crypto.randomBytes(9).toString('base64url')}`;
  const passwordHash = await hashPassword(password);
  const ids: string[] = [];
  for (const [username, fullName, gender] of PEOPLE) {
    const email = `${username}@demo.sendmeu.app`;
    const existing = await prisma.user.findUnique({ where: { username }, select: { email: true } });
    if (existing && existing.email !== email) throw new Error(`Username ${username} belongs to someone else. Nothing was changed for it.`);
    const u = await prisma.user.upsert({
      where: { username },
      update: { isPremium: true, passwordHash, status: 'ACTIVE', failedLogins: 0, lockedUntil: null },
      create: { username, fullName, email, passwordHash, isPremium: true, emailVerifiedAt: new Date(), profile: { create: { bio: 'Premium demo account', gender } }, settings: { create: {} } },
    });
    ids.push(u.id);
  }
  // they follow each other, so stories and chats can be tested between them
  for (const a of ids) for (const b of ids) if (a !== b) await prisma.follow.upsert({ where: { followerId_followeeId: { followerId: a, followeeId: b } }, update: {}, create: { followerId: a, followeeId: b } });
  console.log(`Premium demo accounts: ${PEOPLE.map((p) => p[0]).join(', ')}`);
  console.log(`Password (all three): ${password}`);
}

main().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
