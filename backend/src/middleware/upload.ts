import multer from 'multer';
import { env } from '../config/env';

// Photos, avatars, documents
export const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 4, fields: 20 } });
// Routes that accept video (channel clips, stories, posts, chat media, memories). A phone video easily passes 50 MB, which used to
// fail with "That file is too large". Fewer files per request keeps memory use bounded.
export const uploadVideo = multer({ storage: multer.memoryStorage(), limits: { fileSize: env.MAX_VIDEO_UPLOAD_MB * 1024 * 1024, files: 3, fields: 20 } });
