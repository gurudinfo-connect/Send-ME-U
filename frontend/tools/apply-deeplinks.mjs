// Adds the https://sendmeu.app/@... app link to the Android manifest (android/ is generated, so this runs after cap sync)
import fs from 'node:fs';
const file = 'android/app/src/main/AndroidManifest.xml';
if (!fs.existsSync(file)) { console.log('No Android project yet, skipping app links'); process.exit(0); }
let xml = fs.readFileSync(file, 'utf8');
if (!xml.includes('android:host="sendmeu.app"')) {
  const filter = `
            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" android:host="sendmeu.app" android:pathPrefix="/@" />
            </intent-filter>
        `;
  if (!xml.includes('</activity>')) throw new Error('No <activity> found in AndroidManifest.xml');
  xml = xml.replace('</activity>', `${filter}</activity>`);
  fs.writeFileSync(file, xml);
}
console.log('App links ready');
