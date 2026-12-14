/** Explicit, idempotent production bootstrap. Does not create accounts or reset data. */
import { prisma } from '../src/lib/db';

const DEFAULTS = [
  ['Daily Smiles', 'Positive moments and uplifting clips'],
  ['Hiring', 'Jobs, internships and career opportunities'],
  ['Classical Dance', 'Traditional and classical dance performances'],
  ['Singing', 'Music, vocal performances and covers'],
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
