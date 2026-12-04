# Send ME/U mobile release preparation (November 2026)

## What was changed
- Capacitor 6 -> 8 package declarations for core, Android, iOS, CLI, Splash Screen and Status Bar; added Camera, Geolocation, Push Notifications.
- Added Capacitor Firebase Authentication + Firebase web SDK; new Google button actually invokes Google/Firebase sign-in and exchanges a Firebase ID token for a Send ME/U backend session.
- Backend now verifies Firebase ID tokens using Firebase Admin, and tracks the `google` provider **subject** in an `ExternalIdentity` table to prevent silent takeover of existing password accounts.
- Changed mock mode to opt-in and removed fake Apple/phone login buttons.
- Added release-check scripts, safe .env.example files, Windows setup script, Prisma migration.

## What you must supply
1. Install **Node 22.22+** and npm, Android Studio. For iOS use a Mac with current Xcode.
2. Run `powershell -ExecutionPolicy Bypass -File .\setup-windows.ps1` at project root, with internet access. This regenerates package-lock files with real resolved dependency versions.
3. Create Firebase project. Enable **Authentication > Sign-in method > Google**; register **Android** app ID `app.sendmeu.mobile` and **iOS** bundle ID `app.sendmeu.mobile` and a **Web** app.
4. Place Android `google-services.json` into `frontend/android/app/` **after** generating Android, and the iOS `GoogleService-Info.plist` in the Xcode target **after** generating iOS. Follow plugin installation/setup documentation and configure the Android Google Services Gradle plugin and iOS URL scheme as required. For Android Google sign-in, register **debug/release SHA-1 and SHA-256** signing certificate fingerprints in Firebase, including Play App Signing key fingerprints.
5. Set VITE_FIREBASE_* in `frontend/.env` and FIREBASE_PROJECT_ID in `backend/.env`. Provide Firebase Admin Application Default Credentials on the backend via secure server secret configuration (GOOGLE_APPLICATION_CREDENTIALS or workload identity), never package the admin JSON in Android/iOS/frontend.
6. Configure a live PostgreSQL instance and apply `cd backend; npm run prisma:deploy` after reviewing migrations and making a backup. Existing email-password accounts will NOT automatically link to Google: users must use their existing sign-in method until explicit linking is implemented.
7. Point frontend VITE_API_BASE_URL / VITE_SOCKET_URL to your HTTPS backend, set VITE_USE_MOCK=false. Run `cd frontend; npm run release:check`.
8. From `frontend`: `npm run build`; `npx cap add android` (first time); `npx cap sync android`; `npx cap open android`. Android build/signing, icon, manifest permissions and actual device tests remain to be done.
9. From a Mac: `npx cap add ios`; `npx cap sync ios`; `npx cap open ios`. Configure iOS signing, permissions and scheme, then archive in Xcode.
10. Review `npm audit`, test API auth against real Firebase, test native builds, camera, location and push. **Push token delivery is NOT yet implemented**; existing Expo backend push logic is incompatible with native Capacitor tokens.

## Important constraints
- Environment credentials from the original ZIP were deliberately excluded. `.env.example` contains placeholders.
- `package-lock.json` files were removed because package declarations changed, and the npm registry was unavailable during generation. Run `npm install` on an internet-connected computer and commit the newly generated lock files.
- This is a code preparation package, **not** a verified AAB/IPA or tested final store release.
- Third-party web and native Firebase flows require provider console setup before Google login works.
- iOS App Store review may require an equivalent privacy-friendly sign-in option if Google sign-in is offered.
