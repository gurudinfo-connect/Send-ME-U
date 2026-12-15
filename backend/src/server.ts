import { bootStartedAt } from './lib/boot';
import http from 'node:http';
import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './lib/db';
import { logger } from './lib/logger';
import { redis } from './lib/redis';
import { startJobs, stopJobs } from './jobs';
import { initSockets } from './sockets';

const since = () => `${((Date.now() - bootStartedAt) / 1000).toFixed(1)}s`;
const withTimeout = <T>(p: Promise<T>, ms: number, what: string) =>
  Promise.race([p, new Promise<never>((_, rej) => { const t = setTimeout(() => rej(new Error(`${what} timed out after ${ms / 1000}s`)), ms); t.unref(); })]);

async function main() {
  logger.info({ after: since() }, '[boot] modules loaded');
  const app = createApp();
  const server = http.createServer(app);
  const io = initSockets(server);
  server.keepAliveTimeout = 65_000; // longer than common load-balancer idle timeouts
  server.headersTimeout = 66_000;
  server.requestTimeout = 15 * 60_000; // Node's default is 5 min, which cuts off slow phone uploads of larger videos

  // Open the port FIRST. Render (and most platforms) mark a deploy "live" only once the port answers; the old code waited for the
  // database before listening, so a slow or unreachable database left the deploy "In progress" for minutes with no log output.
  // /health answers immediately; /ready reports the real database / Redis state.
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(env.PORT, '0.0.0.0', () => { logger.info({ port: env.PORT, env: env.NODE_ENV, after: since() }, 'Send Me/U API listening'); resolve(); });
  });

  // Database check in the background: logs success, or the exact reason (timeout / refused / auth) instead of hanging silently.
  const t0 = Date.now();
  withTimeout(prisma.$queryRaw`SELECT 1`, 20_000, 'database check')
    .then(() => logger.info({ ms: Date.now() - t0 }, '[boot] database reachable'))
    .catch((e: any) => logger.error({ err: e?.message || String(e), ms: Date.now() - t0 }, '[boot] DATABASE NOT REACHABLE: check DATABASE_URL (use the INTERNAL url, same region) and that the database is running'));

  // memory watch: shows in the Render logs how close the instance is to its limit (512 MB on the free plan)
  const mem = setInterval(() => {
    const m = process.memoryUsage(); const mb = (n: number) => Math.round(n / 1048576);
    const rss = mb(m.rss); const fields = { rssMB: rss, heapMB: mb(m.heapUsed), externalMB: mb(m.external + m.arrayBuffers) };
    if (rss > 400) logger.warn(fields, '[mem] high memory use'); else if (process.env.LOG_MEM === '1') logger.info(fields, '[mem]');
  }, 30_000); mem.unref();

  if (env.RUN_JOBS) startJobs();

  let closing = false;
  const shutdown = async (sig: string) => {
    if (closing) return; closing = true;
    logger.info({ sig }, 'shutting down');
    const force = setTimeout(() => process.exit(1), 15_000); force.unref();
    stopJobs();
    io.close();
    server.close(async () => {
      try { await prisma.$disconnect(); redis?.disconnect(); } finally { clearTimeout(force); process.exit(0); }
    });
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}
// registered before main() so a rejection during start-up is logged, not fatal-silent
process.on('unhandledRejection', (e: any) => logger.error({ err: e?.message || String(e) }, 'unhandledRejection'));
main().catch((e) => { logger.fatal({ err: e.message }, 'failed to start'); process.exit(1); });
