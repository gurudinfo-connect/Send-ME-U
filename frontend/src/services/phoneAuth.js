
import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';

export async function sendNativePhoneOtp(
  phoneNumber,
  { onCodeSent, onVerified, onError }
) {
  if (!Capacitor.isNativePlatform()) {
    throw new Error(
      'This phone OTP flow requires Android or iOS.'
    );
  }

  if (!/^\+[1-9]\d{7,14}$/.test(phoneNumber)) {
    throw new Error('Enter a valid country-code phone number');
  }

  const listeners = [];

  const cleanup = async () => {
    await Promise.all(
      listeners.map((handle) => handle.remove())
    );
  };

  try {
    listeners.push(
      await FirebaseAuthentication.addListener(
        'phoneCodeSent',
        (event) => {
          onCodeSent(event.verificationId);
        }
      )
    );

    listeners.push(
      await FirebaseAuthentication.addListener(
        'phoneVerificationCompleted',
        async () => {
          try {
            const result =
              await FirebaseAuthentication.getIdToken();

            if (!result.token) {
              throw new Error('Firebase token unavailable');
            }

            await onVerified(result.token);
          } catch (error) {
            onError(error);
          }
        }
      )
    );

    listeners.push(
      await FirebaseAuthentication.addListener(
        'phoneVerificationFailed',
        (event) => {
          onError(
            new Error(
              event.message || 'Phone verification failed'
            )
          );
        }
      )
    );

    await FirebaseAuthentication.signInWithPhoneNumber({
      phoneNumber
    });

    return cleanup;
  } catch (error) {
    await cleanup();
    throw error;
  }
}

export async function verifyNativePhoneOtp(
  verificationId,
  verificationCode
) {
  if (!verificationId) {
    throw new Error('Request an OTP first');
  }

  if (!/^\d{6}$/.test(verificationCode)) {
    throw new Error('Enter a valid 6-digit OTP');
  }

  await FirebaseAuthentication.confirmVerificationCode({
    verificationId,
    verificationCode
  });

  const result = await FirebaseAuthentication.getIdToken();

  if (!result.token) {
    throw new Error('Firebase ID token unavailable');
  }

  return result.token;
}

