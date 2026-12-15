// Copies the Send ME/U launcher icons (generated from resources/icon.png) into the native projects.
// Run after `npx cap add android` / `npx cap add ios`:   npm run mobile:icons
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const copyDir = (from, to) => {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name); const b = path.join(to, e.name);
    e.isDirectory() ? copyDir(a, b) : fs.copyFileSync(a, b);
  }
};
let did = false;

const androidRes = path.join(root, 'android/app/src/main/res');
if (fs.existsSync(androidRes)) {
  // remove the default Capacitor icons so only the new ones remain
  for (const f of ['drawable/ic_launcher_background.xml', 'drawable-v24/ic_launcher_foreground.xml']) fs.rmSync(path.join(androidRes, f), { force: true });
  for (const d of fs.readdirSync(androidRes).filter((n) => n.startsWith('mipmap-') && !n.includes('anydpi'))) {
    for (const f of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png', 'ic_launcher_round_foreground.png']) fs.rmSync(path.join(androidRes, d, f), { force: true });
  }
  copyDir(path.join(root, 'resources/android/res'), androidRes);
  console.log('Android icons updated'); did = true;
}
const iosSet = path.join(root, 'ios/App/App/Assets.xcassets/AppIcon.appiconset');
if (fs.existsSync(iosSet)) {
  fs.copyFileSync(path.join(root, 'resources/ios/AppIcon-512@2x.png'), path.join(iosSet, 'AppIcon-512@2x.png'));
  console.log('iOS icon updated'); did = true;
}
if (!did) console.log('No android/ or ios/ folder found. Run `npx cap add android` (and/or ios) first, then run this again.');
