import {
  applicationDefault,
  getApps,
  initializeApp
} from 'firebase-admin/app';

import { getAuth } from 'firebase-admin/auth';
import { env } from '../config/env';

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

  // Temporary testing configuration:
  // Verify signature, expiry, audience and issuer.
  // Does not check whether the token was revoked.
  return getAuth().verifyIdToken(token, false);
}
