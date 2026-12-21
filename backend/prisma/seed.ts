/**
 * Seeds the database.
 *  - ALWAYS: the first administrator from ADMIN_EMAIL / ADMIN_PASSWORD (idempotent; an existing admin's password is never overwritten).
 *  - ONLY with SEED_DEMO=true: a few demo accounts that follow each other and have one chat, for local development.
 * Production should never set SEED_DEMO. There is no fake content in the app itself.
 */
import { env, DEMO_ADMIN_PASSWORD } from '../src/config/env';
import { hashPassword } from '../src/lib/crypto';
import { prisma } from '../src/lib/db';

async function admin() {
  const email = env.ADMIN_EMAIL.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) { if (existing.role !== 'ADMIN') await prisma.user.update({ where: { id: existing.id }, data: { role: 'ADMIN' } }); console.log(`admin exists: ${email}`); return; }
  if (env.NODE_ENV === 'production' && (env.ADMIN_PASSWORD === 'ChangeMe!12345' || env.ADMIN_PASSWORD === DEMO_ADMIN_PASSWORD)) throw new Error('Set a real ADMIN_PASSWORD before seeding production');
  await prisma.user.create({ data: { email, username: 'admin', fullName: 'Administrator', role: 'ADMIN', passwordHash: await hashPassword(env.ADMIN_PASSWORD), emailVerifiedAt: new Date(), profile: { create: {} }, settings: { create: {} } } });
  console.log(`admin created: ${email}`);
  if (env.ADMIN_PASSWORD === DEMO_ADMIN_PASSWORD) console.log('  signed in with the DEMO password: the admin panel will ask for a new one on first sign-in.');
}

async function demo() {
  const pw = await hashPassword('Demo!Pass12345');
  const people = [['asha', 'Asha Rao'], ['ben', 'Ben Kumar'], ['chloe', 'Chloe Singh']] as const;
  const users = [];
  for (const [username, fullName] of people) {
    users.push(await prisma.user.upsert({ where: { username }, update: {}, create: { username, fullName, email: `${username}@demo.sendmeu.app`, passwordHash: pw, emailVerifiedAt: new Date(), profile: { create: { bio: 'Demo account' } }, settings: { create: {} } } }));
  }
  for (const a of users) for (const b of users) if (a.id !== b.id) await prisma.follow.upsert({ where: { followerId_followeeId: { followerId: a.id, followeeId: b.id } }, update: {}, create: { followerId: a.id, followeeId: b.id } });
  const { ensureDirectConversation, sendMessage } = await import('../src/modules/chat');
  const cid = await ensureDirectConversation(users[0].id, users[1].id);
  if (!(await prisma.message.count({ where: { conversationId: cid } }))) await sendMessage({ conversationId: cid, senderId: users[0].id, type: 'TEXT', text: 'Welcome to Send Me/U 👋' } as any);
  console.log('demo users: asha, ben, chloe  (password Demo!Pass12345)');
}

// Official featured channels. Preserve IDs and clips when changing the default list.
const DEFAULT_CHANNELS = [
  ['Daily Smiles', 'Positive moments and uplifting clips'],
  ['Hiring', 'Jobs, internships and career opportunities'],
  ['Classical Dance', 'Traditional and classical dance performances'],
  ['Singing', 'Music, vocal performances and covers'],
] as const;

async function seedChannels() {
  const owner = await prisma.user.findUnique({ where: { email: env.ADMIN_EMAIL.toLowerCase() }, select: { id: true } });
  if (!owner) throw new Error('Admin user must exist to seed channels');

  // Rename the existing Hiring channel in place, retaining its ID, clips and followers.
  const legacy = await prisma.channel.findFirst({ where: { ownerId: owner.id, category: 'Featured', name: 'Campus Hiring Alerts' }, orderBy: { createdAt: 'asc' } });
  const hired = await prisma.channel.findFirst({ where: { ownerId: owner.id, category: 'Featured', name: 'Hiring' }, orderBy: { createdAt: 'asc' } });
  if (legacy && !hired) {
    await prisma.channel.update({ where: { id: legacy.id }, data: { name: 'Hiring', about: 'Jobs, internships and career opportunities' } });
  } else if (legacy && hired) {
    // Both names already exist: consolidate the old clips/followers before archiving its card.
    const followers = await prisma.channelFollower.findMany({ where: { channelId: legacy.id }, select: { userId: true } });
    for (const follower of followers) {
      await prisma.channelFollower.upsert({
        where: { channelId_userId: { channelId: hired.id, userId: follower.userId } },
        create: { channelId: hired.id, userId: follower.userId }, update: {},
      });
    }
    await prisma.channelClip.updateMany({ where: { channelId: legacy.id }, data: { channelId: hired.id } });
    await prisma.channel.update({ where: { id: legacy.id }, data: { category: 'Archived' } });
  }

  for (const [name, about] of DEFAULT_CHANNELS) {
    const exists = await prisma.channel.findFirst({ where: { ownerId: owner.id, name, category: 'Featured' }, select: { id: true } });
    if (!exists) await prisma.channel.create({ data: { ownerId: owner.id, name, about, category: 'Featured' } });
  }

  // Hide retired defaults without deleting their clips, followers or channel IDs.
  await prisma.channel.updateMany({
    where: { ownerId: owner.id, category: 'Featured', name: { in: ['Action', 'Drama', 'Direction', 'Campus Hiring Alerts'] } },
    data: { category: 'Archived' },
  });
  console.log('Featured channels ready: Daily Smiles, Hiring, Classical Dance, Singing');
}

(async () => {
  await admin();
  await seedChannels();
  if (process.env.SEED_DEMO === 'true') await demo();
})().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
