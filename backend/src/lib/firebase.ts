import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
  type App
} from 'firebase-admin/app';

import { getAuth } from 'firebase-admin/auth';
import { getMessaging } from 'firebase-admin/messaging';
import { env } from '../config/env';
import { logger } from './logger';

/** Reads FIREBASE_SERVICE_ACCOUNT_JSON (plain JSON or base64 of the JSON). Returns undefined when it is not set. */
function serviceAccount(): Record<string, unknown> | undefined {
  const raw = env.FIREBASE_SERVICE_ACCOUNT_JSON.trim();
  if (!raw) return undefined;
  const text = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
  return JSON.parse(text);
}

/** One shared Firebase Admin app: used for phone / Google sign-in verification AND for sending push notifications. */
export function firebaseApp(): App {
  const existing = getApps()[0];
  if (existing) return existing;
  const sa = serviceAccount();
  return initializeApp({
    credential: sa ? cert(sa as any) : applicationDefault(),
    projectId: env.FIREBASE_PROJECT_ID || (sa?.project_id as string | undefined),
  });
}

/** True when the server is able to send FCM pushes (a service account or application-default credentials are configured). */
export const pushConfigured = () => !!(env.FIREBASE_SERVICE_ACCOUNT_JSON.trim() || process.env.GOOGLE_APPLICATION_CREDENTIALS);

export function fcm() {
  try { return getMessaging(firebaseApp()); }
  catch (e: any) { logger.warn({ err: e.message }, 'firebase messaging unavailable'); return null; }
}

export async function verifyFirebaseToken(token: string) {
  if (!env.FIREBASE_PROJECT_ID) {
    throw new Error('Firebase login is not configured on server');
  }
  firebaseApp();

  // Temporary testing configuration:
  // Verify signature, expiry, audience and issuer.
  // Does not check whether the token was revoked.
  return getAuth().verifyIdToken(token, false);
}
