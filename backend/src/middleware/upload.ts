import multer from 'multer';
import { env } from '../config/env';

// Photos, avatars, documents
export const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 4, fields: 20 } });
// Routes that accept video (channel clips, stories, posts, chat media, memories). A phone video easily passes 50 MB, which used to
// fail with "That file is too large". Fewer files per request keeps memory use bounded.
export const uploadVideo = multer({ storage: multer.memoryStorage(), limits: { fileSize: env.MAX_VIDEO_UPLOAD_MB * 1024 * 1024, files: 3, fields: 20 } });

// multer keeps each uploaded file in RAM until it is saved. Refuse a request that is already too big from its header (before any byte is
// buffered) and keep the total of uploads in flight under a budget, so a few big videos at once cannot push the 512 MB instance over its limit.
const BUDGET = 160 * 1024 * 1024; let inFlight = 0;
export function uploadMemoryGuard(req: any, res: any, next: any) {
  if (!/^multipart\//i.test(String(req.headers['content-type'] || ''))) return next();
  const len = Number(req.headers['content-length'] || 0);
  const max = (env.MAX_VIDEO_UPLOAD_MB + 5) * 1024 * 1024;
  const busy = { error: { code: 'server_busy', message: 'The server is busy, please try again in a moment' }, message: 'The server is busy, please try again in a moment' };
  if (len > max) { res.status(413).json({ error: { code: 'too_large', message: 'That file is too large' }, message: 'That file is too large' }); return; }
  if (inFlight + len > BUDGET) { res.setHeader('Retry-After', '5'); res.status(503).json(busy); return; }
  inFlight += len; let freed = false;
  const free = () => { if (!freed) { freed = true; inFlight -= len; } };
  res.on('close', free); res.on('finish', free);
  next();
}
