import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, Prisma } from '../generated/prisma/client';
import { env } from '../config/env';

const url = new URL(env.DATABASE_URL);
const schema = url.searchParams.get('schema') || 'public';
// connectionTimeoutMillis: without it pg waits forever for a connection, so an unreachable database makes every request (and start-up) hang silently.
const adapter = new PrismaPg({
  connectionString: env.DATABASE_URL,
  max: Number(process.env.DB_POOL_MAX || 10),
  connectionTimeoutMillis: Number(process.env.DB_CONNECT_TIMEOUT_MS || 10_000),
  idleTimeoutMillis: 30_000,
  keepAlive: true,
}, { schema });
export const prisma = new PrismaClient({ adapter });
export { Prisma };
export type Tx = Prisma.TransactionClient;
