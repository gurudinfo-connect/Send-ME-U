import 'dotenv/config';
import { z } from 'zod';

const bool = z.union([z.literal('1'), z.literal('0'), z.literal('true'), z.literal('false'), z.literal('')]).transform((v) => v === '1' || v === 'true');
// First-login password for the seeded administrator. It is a DEMO value: the admin panel forces a change on first sign-in.
export const DEMO_ADMIN_PASSWORD = 'Admin@Demo#2026';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(5000),
  PUBLIC_URL: z.string().default('http://localhost:5000'),
  PUBLIC_APP_URL: z.string().default('http://localhost:5173'),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  // Folder holding the built frontend (npm run build at the repo root). Defaults to <repo>/dist
  WEB_DIR: z.string().optional(),
  // Behind Render / Railway / Fly / nginx every request arrives from the proxy. With 0 hops, req.ip is the proxy's IP for ALL users, so the
  // rate limiters (keyed on req.ip) shared ONE bucket across the whole app (40 logins / 15 min in total!). Default to 1 hop in production.
  TRUST_PROXY: z.string().default(process.env.NODE_ENV === 'production' ? '1' : '0'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  REDIS_URL: z.string().optional().default(''),
  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 characters'),
  OTP_PEPPER: z.string().min(8).default('dev-otp-pepper'),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).default(30),
  REQUIRE_EMAIL_VERIFICATION: bool.prefault('0'),
  EXPOSE_DEV_OTP: bool.prefault('0'),
  DEFAULT_COUNTRY_CODE: z.string().regex(/^\+\d{1,4}$/).default('+91'), // assumed when someone types a number without one
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  MAIL_FROM: z.string().default('Send ME/U <no-reply@sendmeu.app>'),
  // HTTPS mail APIs (work on hosts that block SMTP ports, e.g. Render free). Set ONE of these; it is used before SMTP.
  RESEND_API_KEY: z.string().optional().default(''),
  BREVO_API_KEY: z.string().optional().default(''),
  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  RUN_JOBS: z.enum(['true', 'false']).default('true').transform((v) => v === 'true'),
  UPLOAD_DIR: z.string().default('./uploads'),
  MAX_UPLOAD_MB: z.coerce.number().default(50),
  MAX_VIDEO_UPLOAD_MB: z.coerce.number().default(100),
  S3_BUCKET: z.string().optional().default(''),
  S3_REGION: z.string().default('ap-south-1'),
  S3_ENDPOINT: z.string().optional().default(''),
  S3_ACCESS_KEY_ID: z.string().optional().default(''),
  S3_SECRET_ACCESS_KEY: z.string().optional().default(''),
  S3_FORCE_PATH_STYLE: bool.prefault('0'),
  MEDIA_URL_TTL: z.coerce.number().default(3600),
  EXPO_ACCESS_TOKEN: z.string().optional().default(''),
  FIREBASE_PROJECT_ID: z.string().min(1).optional(),
  // Service-account key used to SEND push notifications (FCM). Paste the JSON, or the JSON base64-encoded. If empty, GOOGLE_APPLICATION_CREDENTIALS is used.
  FIREBASE_SERVICE_ACCOUNT_JSON: z.string().optional().default(''),
  STUN_URLS: z.string().default('stun:stun.l.google.com:19302'),
  TURN_URLS: z.string().optional().default(''),
  TURN_SECRET: z.string().optional().default(''),
  TURN_USERNAME: z.string().optional().default(''),
  TURN_CREDENTIAL: z.string().optional().default(''),
  SMS_WEBHOOK_URL: z.string().optional().default(''),
  BACKUP_QUOTA_MB: z.coerce.number().int().min(1).default(200), // cloud space for each person's chat backup
  BACKUP_MAX_MESSAGES: z.coerce.number().int().min(100).default(100000),
  ADMIN_EMAIL: z.string().default('support@aiyyaarglobalsolutions.com'),
  ADMIN_PASSWORD: z.string().default(DEMO_ADMIN_PASSWORD),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // eslint-disable-next-line no-console
  console.error('Invalid environment configuration:\n' + parsed.error.issues.map((i) => ` - ${i.path.join('.')}: ${i.message}`).join('\n'));
  process.exit(1);
}
export const env = parsed.data;
export const isProd = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
if (isProd) {
  const issues: string[] = [];
  if (/replace-with|change-me/i.test(env.JWT_ACCESS_SECRET) || env.EXPOSE_DEV_OTP) {
    issues.push('Replace the example JWT secret and disable EXPOSE_DEV_OTP.');
  }
  // Never allow the local-development OTP pepper or default admin password in production.
  // These defaults are retained above so existing local developer environments still work.
  if (env.OTP_PEPPER === 'dev-otp-pepper' || env.OTP_PEPPER.length < 16) {
    issues.push('Set OTP_PEPPER to a unique, random secret (at least 16 characters).');
  }
  if (env.ADMIN_PASSWORD === 'ChangeMe!12345' || env.ADMIN_PASSWORD === DEMO_ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 12) {
    issues.push('Set ADMIN_PASSWORD to a strong, unique value (at least 12 characters).');
  }
  if (env.STORAGE_DRIVER === 'local') {
    // eslint-disable-next-line no-console
    console.warn(`[storage] STORAGE_DRIVER=local, files are written to ${env.UPLOAD_DIR}. On Render/Railway/Heroku/Fly or a plain container this folder is wiped on every deploy, so profile pictures and other uploads disappear. Mount a persistent disk there or use STORAGE_DRIVER=s3.`);
  }
  if (issues.length) {
    // eslint-disable-next-line no-console
    console.error('Unsafe production configuration:\n' + issues.map(issue => ` - ${issue}`).join('\n'));
    process.exit(1);
  }
}
export const corsOrigins = env.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean);

// The installed Android/iOS app (Capacitor WebView) sends one of these as its Origin. They are NOT web sites anyone can visit,
// and the API authenticates with Bearer tokens (not cookies), so allowing them in production is safe. Without this, every
// request from the phone app is blocked by CORS and shows up as a bare "Network Error".
const NATIVE_APP_ORIGINS = ['https://localhost', 'http://localhost', 'capacitor://localhost', 'ionic://localhost'];
export const isAllowedOrigin = (origin?: string | null): boolean =>
  !origin || NATIVE_APP_ORIGINS.includes(origin) || corsOrigins.includes(origin);
