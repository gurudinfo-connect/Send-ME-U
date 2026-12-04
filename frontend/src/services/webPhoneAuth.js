
import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  RecaptchaVerifier,
  signInWithPhoneNumber
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};

function getWebAuth() {
  if (
    !firebaseConfig.apiKey ||
    !firebaseConfig.authDomain ||
    !firebaseConfig.projectId ||
    !firebaseConfig.appId
  ) {
    throw new Error('Firebase web configuration is missing');
  }

  const app = getApps().length
    ? getApp()
    : initializeApp(firebaseConfig);

  return getAuth(app);
}

let verifier = null;
let confirmationResult = null;

export async function sendWebPhoneOtp(phoneNumber) {
  if (!/^\+[1-9]\d{7,14}$/.test(phoneNumber)) {
    throw new Error('Enter a valid phone number with country code');
  }

  const auth = getWebAuth();

  try {
    if (!verifier) {
      verifier = new RecaptchaVerifier(
        auth,
        'phone-recaptcha-container',
        { size: 'normal' }
      );
    }

    confirmationResult = await signInWithPhoneNumber(
      auth,
      phoneNumber,
      verifier
    );

    return true;
  } catch (error) {
    confirmationResult = null;

    if (verifier) {
      verifier.clear();
      verifier = null;
    }

    throw error;
  }
}

export async function verifyWebPhoneOtp(code) {
  if (!confirmationResult) {
    throw new Error('Please request an OTP first');
  }

  if (!/^\d{6}$/.test(code)) {
    throw new Error('Enter a valid 6-digit OTP');
  }

  const credential = await confirmationResult.confirm(code);

  const idToken = await credential.user.getIdToken();

  confirmationResult = null;

  return idToken;
}

export function resetWebPhoneOtp() {
  confirmationResult = null;

  if (verifier) {
    verifier.clear();
    verifier = null;
  }
}
