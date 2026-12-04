import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';

// Google login is disabled until you configure Firebase and its provider.
// Native Android/iOS: FirebaseAuthentication SDK. Browser: Firebase web popup.
function webFirebaseConfig() {
  const c = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
  };
  if (Object.values(c).some(v => !v || v.includes('REPLACE_'))) {
    throw new Error('Configure VITE_FIREBASE_* in frontend/.env before Google login');
  }
  return c;
}

export async function getGoogleFirebaseIdToken() {
  if (Capacitor.isNativePlatform()) {
    const result = await FirebaseAuthentication.signInWithGoogle();
    if (!result.user) throw new Error('Google authentication was cancelled');
    const token = await FirebaseAuthentication.getIdToken();
    if (!token.token) throw new Error('Firebase did not return an ID token');
    return token.token;
  }
  const app = getApps()[0] || initializeApp(webFirebaseConfig());
  const result = await signInWithPopup(getAuth(app), new GoogleAuthProvider());
  return result.user.getIdToken();
}
