import {
  applicationDefault,
  getApps,
  initializeApp
} from 'firebase-admin/app';

import { getAuth } from 'firebase-admin/auth';
import { env, isProd } from '../config/env';

export async function verifyFirebaseToken(token: string) {
  if (!env.FIREBASE_PROJECT_ID) {
    throw new Error('Firebase login is not configured on server');
  }

  if (!getApps().length) {
    initializeApp({
      credential: applicationDefault(),
      projectId: env.FIREBASE_PROJECT_ID
    });
  }

  // Local development: verify the token without an extra
  // authenticated revocation check.
  // Production: always check for revoked tokens.
  return getAuth().verifyIdToken(token, isProd);
}