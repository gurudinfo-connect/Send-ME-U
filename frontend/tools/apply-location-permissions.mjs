// Adds the location permissions to the native projects (safe to run repeatedly).
// Without ACCESS_FINE_LOCATION Android can only give a rough position, if any.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
function patch(file, marker, entries) {
  if (!fs.existsSync(file)) return;
  let text = fs.readFileSync(file, 'utf8');
  const add = entries.filter(([key]) => !text.includes(key)).map(([, line]) => line);
  if (!add.length) return;
  const at = text.lastIndexOf(marker);
  if (at < 0) throw new Error(`Could not edit ${file}`);
  text = text.slice(0, at) + add.join('') + text.slice(at);
  fs.writeFileSync(file, text);
  console.log(`Location permission added to ${path.basename(file)}`);
}
patch(path.join(root, 'android/app/src/main/AndroidManifest.xml'), '</manifest>',
  ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION'].map((n) => [n, `    <uses-permission android:name="android.permission.${n}" />\n`]));
patch(path.join(root, 'ios/App/App/Info.plist'), '</dict>',
  [['NSLocationWhenInUseUsageDescription', '\t<key>NSLocationWhenInUseUsageDescription</key>\n\t<string>Send ME/U uses your location only when you choose to share it.</string>\n']]);
