/**
 * Creates (or upgrades) one premium account.
 *   npx tsx scripts/createPremiumAccount.ts <email> <password> ["He/Him" | "She/Her" | "They"]
 * If the email already has an account, it is made premium and its password is changed to the one given.
 */
import { hashPassword } from '../src/lib/crypto';
import { prisma } from '../src/lib/db';

async function main() {
  const [rawEmail, password, gender] = process.argv.slice(2);
  if (!rawEmail?.includes('@') || !password) throw new Error('Usage: npx tsx scripts/createPremiumAccount.ts <email> <password> [gender]');
  const email = rawEmail.trim().toLowerCase();
  const passwordHash = await hashPassword(password);
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true, username: true, status: true } });

  if (existing) {
    if (existing.status === 'DELETED') throw new Error('This account was deleted. Nothing was changed.');
    await prisma.user.update({ where: { id: existing.id }, data: { isPremium: true, passwordHash, failedLogins: 0, lockedUntil: null, emailVerifiedAt: new Date() } });
    if (gender) await prisma.profile.upsert({ where: { userId: existing.id }, update: { gender }, create: { userId: existing.id, gender } });
    console.log(`Existing account @${existing.username} is now premium, with the new password.`);
    return;
  }

  const base = (email.split('@')[0].replace(/[^a-z0-9._]/g, '') || 'user').slice(0, 25).padEnd(3, '0');
  let username = base;
  for (let i = 1; await prisma.user.findUnique({ where: { username }, select: { id: true } }); i++) username = `${base}${i}`;
  await prisma.user.create({
    data: { email, username, fullName: username, passwordHash, isPremium: true, emailVerifiedAt: new Date(), profile: { create: { gender: gender || null } }, settings: { create: {} } },
  });
  console.log(`Premium account created: ${email} (@${username})`);
}

main().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
