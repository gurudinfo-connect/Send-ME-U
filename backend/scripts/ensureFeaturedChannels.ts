/** Explicit, idempotent production bootstrap. Does not create accounts or reset data. */
import { prisma } from '../src/lib/db';

const DEFAULTS = [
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

async function main() {
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const owner = adminEmail
    ? await prisma.user.findUnique({ where: { email: adminEmail }, select: { id: true, role: true } })
    : await prisma.user.findFirst({ where: { role: 'ADMIN' }, select: { id: true, role: true }, orderBy: { createdAt: 'asc' } });
  if (!owner || owner.role !== 'ADMIN') throw new Error('Existing administrator required. Set ADMIN_EMAIL to the email of an existing admin.');

  // Preserve an existing legacy Hiring channel ID and its clips.
  const hiring = await prisma.channel.findFirst({ where: { ownerId: owner.id, name: 'Hiring', category: 'Featured' } });
  const legacy = await prisma.channel.findFirst({ where: { ownerId: owner.id, name: 'Campus Hiring Alerts', category: 'Featured' } });
  if (legacy && !hiring) await prisma.channel.update({ where: { id: legacy.id }, data: { name: 'Hiring', about: DEFAULTS[1][1] } });
  // Classical Dance is now Dance: rename in place (keeps clips and followers), and retire Daily Smiles without deleting it.
  const oldDance = await prisma.channel.findFirst({ where: { ownerId: owner.id, name: 'Classical Dance', category: 'Featured' } });
  const newDance = await prisma.channel.findFirst({ where: { ownerId: owner.id, name: 'Dance', category: 'Featured' } });
  if (oldDance && !newDance) await prisma.channel.update({ where: { id: oldDance.id }, data: { name: 'Dance', about: DEFAULTS[1][1] } });
  await prisma.channel.updateMany({ where: { ownerId: owner.id, name: 'Daily Smiles', category: 'Featured' }, data: { category: 'Archived' } });
  for (const [name, about] of DEFAULTS) {
    const exists = await prisma.channel.findFirst({ where: { ownerId: owner.id, name, category: 'Featured' }, select: { id: true } });
    if (!exists) {
      await prisma.channel.create({ data: { ownerId: owner.id, name, about, category: 'Featured' } });
      console.log(`Created: ${name}`);
    } else console.log(`Present: ${name}`);
  }
  console.log('Featured channel bootstrap completed. No existing clips were deleted.');
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => { await prisma.$disconnect(); });
