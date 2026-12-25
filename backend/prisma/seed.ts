/**
 * Seeds the database.
 *  - ALWAYS: the first administrator from ADMIN_EMAIL / ADMIN_PASSWORD (idempotent; an existing admin's password is never overwritten).
 *  - ONLY with SEED_DEMO=true: a few demo accounts that follow each other and have one chat, for local development.
 * Production should never set SEED_DEMO. There is no fake content in the app itself.
 */
import { env, DEMO_ADMIN_PASSWORD } from '../src/config/env';
import { hashPassword } from '../src/lib/crypto';
import { prisma } from '../src/lib/db';

/** Returns the id of the admin account used to own the featured channels. Safe to run on every deploy. */
async function admin(): Promise<string> {
  const email = env.ADMIN_EMAIL.toLowerCase();

  // 1) Admin already exists under the configured email.
  const byEmail = await prisma.user.findUnique({ where: { email } });
  if (byEmail) {
    if (byEmail.role !== 'ADMIN') await prisma.user.update({ where: { id: byEmail.id }, data: { role: 'ADMIN' } });
    console.log(`admin exists: ${email}`);
    return byEmail.id;
  }

  // 2) ADMIN_EMAIL changed (or was never matched) but an administrator with username 'admin' is already there:
  //    reuse it instead of failing on the unique username. Its email and password are left untouched.
  const existingAdmin = await prisma.user.findFirst({ where: { role: 'ADMIN' }, orderBy: { createdAt: 'asc' } });
  if (existingAdmin) {
    console.log(`admin exists under a different email (${existingAdmin.email}); ADMIN_EMAIL=${email} left unchanged, reusing it.`);
    return existingAdmin.id;
  }

  // 3) No admin yet: create one, picking a free username ('admin' may be taken by a non-admin account).
  if (env.NODE_ENV === 'production' && (env.ADMIN_PASSWORD === 'ChangeMe!12345' || env.ADMIN_PASSWORD === DEMO_ADMIN_PASSWORD)) throw new Error('Set a real ADMIN_PASSWORD before seeding production');
  let username = 'admin';
  for (let i = 1; await prisma.user.findUnique({ where: { username }, select: { id: true } }); i++) username = `admin${i}`;
  const created = await prisma.user.create({ data: { email, username, fullName: 'Administrator', role: 'ADMIN', passwordHash: await hashPassword(env.ADMIN_PASSWORD), emailVerifiedAt: new Date(), profile: { create: {} }, settings: { create: {} } } });
  console.log(`admin created: ${email} (username: ${username})`);
  if (env.ADMIN_PASSWORD === DEMO_ADMIN_PASSWORD) console.log('  signed in with the DEMO password: the admin panel will ask for a new one on first sign-in.');
  return created.id;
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
  ['Kids Only', 'Fun, safe and educational videos for kids'],
  ['Dance', 'Classical and modern dance performances'],
  ['Singing', 'Music, vocal performances and covers'],
  ['Movies', 'Film reviews, trailers and cinema talk'],
  ['Cooking', 'Recipes, kitchen tips and food stories'],
  ['Science', 'Experiments, discoveries and science explained'],
  ['Life Skills', 'Everyday skills for independent living'],
  ['International Politics', 'World affairs, diplomacy and global news'],
  ['Hiring', 'Jobs, internships and career opportunities'],
  ['Explore', 'Discover new channels, ideas and interests'],
] as const;

async function seedChannels(ownerId: string) {
  const owner = { id: ownerId };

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

  // Classical Dance is now simply Dance: rename it in place, keeping its clips and followers.
  const oldDance = await prisma.channel.findFirst({ where: { ownerId: owner.id, category: 'Featured', name: 'Classical Dance' }, orderBy: { createdAt: 'asc' } });
  const newDance = await prisma.channel.findFirst({ where: { ownerId: owner.id, category: 'Featured', name: 'Dance' } });
  if (oldDance && !newDance) await prisma.channel.update({ where: { id: oldDance.id }, data: { name: 'Dance', about: DEFAULT_CHANNELS[1][1] } });

  for (const [name, about] of DEFAULT_CHANNELS) {
    const exists = await prisma.channel.findFirst({ where: { ownerId: owner.id, name, category: 'Featured' }, select: { id: true } });
    if (!exists) await prisma.channel.create({ data: { ownerId: owner.id, name, about, category: 'Featured' } });
  }

  // Hide retired defaults without deleting their clips, followers or channel IDs.
  await prisma.channel.updateMany({
    where: { ownerId: owner.id, category: 'Featured', name: { in: ['Action', 'Drama', 'Direction', 'Campus Hiring Alerts', 'Daily Smiles'] } },
    data: { category: 'Archived' },
  });
  console.log('Featured channels ready: ' + DEFAULT_CHANNELS.map(([n]) => n).join(', '));
}

(async () => {
  const adminId = await admin();
  await seedChannels(adminId);
  if (process.env.SEED_DEMO === 'true') await demo();
})().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
