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

// Opens Google's account chooser (on Android it lists every Google account signed in on the phone) and returns the chosen
// account's details. Nothing is logged in to Send ME/U by this: it only tells us which account the person picked.
export async function pickGoogleAccount() {
  if (Capacitor.isNativePlatform()) {
    // signing out first makes Android show the full account list again instead of silently re-using the last account
    try { await FirebaseAuthentication.signOut(); } catch { /* nothing to sign out */ }
    const result = await FirebaseAuthentication.signInWithGoogle();
    const u = result.user;
    try { await FirebaseAuthentication.signOut(); } catch { /* best effort */ }
    if (!u?.email) throw new Error('No account was selected');
    return { email: u.email, name: u.displayName || '', photo: u.photoUrl || '' };
  }
  const app = getApps()[0] || initializeApp(webFirebaseConfig());
  const auth = getAuth(app);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  const u = result.user;
  try { await auth.signOut(); } catch { /* best effort */ }
  if (!u?.email) throw new Error('No account was selected');
  return { email: u.email, name: u.displayName || '', photo: u.photoURL || '' };
}
