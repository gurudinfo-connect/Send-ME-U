import { Capacitor, registerPlugin } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';

// Reads the phone's address book and returns [{ name, phones: [], emails: [] }].
//  - Installed Android / iOS app: the native "Contacts" plugin (npm i @capacitor-community/contacts && npx cap sync).
//    registerPlugin() means the web build never needs the package to be installed.
//  - Chrome on Android (web / PWA): the browser's Contact Picker, where the person chooses which contacts to share.
const Contacts = registerPlugin('Contacts');
const SYNCED_KEY = 'smu_contacts_synced';

export const contactsSupported = () => {
  if (Capacitor.isNativePlatform()) return true;
  return typeof navigator !== 'undefined' && 'contacts' in navigator && 'ContactsManager' in window;
};
export const contactsWereSynced = async () => { try { return (await Preferences.get({ key: SYNCED_KEY })).value === '1'; } catch { return false; } };
export const markContactsSynced = () => Preferences.set({ key: SYNCED_KEY, value: '1' }).catch(() => {});

export async function readPhoneContacts() {
  if (Capacitor.isNativePlatform()) {
    let perm;
    try { perm = await Contacts.checkPermissions(); }
    catch { throw new Error('Contact sync needs the app to be updated. Please install the latest version.'); }
    if (perm.contacts !== 'granted') perm = await Contacts.requestPermissions();
    if (perm.contacts !== 'granted') throw new Error('Allow contact access in your phone settings to find friends.');
    const { contacts } = await Contacts.getContacts({ projection: { name: true, phones: true, emails: true } });
    return (contacts || []).map(c => ({
      name: c.name?.display || [c.name?.given, c.name?.family].filter(Boolean).join(' ') || '',
      phones: (c.phones || []).map(p => p.number).filter(Boolean),
      emails: (c.emails || []).map(e => e.address).filter(Boolean),
    })).filter(c => c.phones.length || c.emails.length);
  }
  if (!contactsSupported()) throw new Error('Your browser cannot read contacts. Open the Send ME/U app on your phone to sync contacts.');
  const picked = await navigator.contacts.select(['name', 'tel', 'email'], { multiple: true });
  return picked.map(c => ({ name: c.name?.[0] || '', phones: c.tel || [], emails: c.email || [] }));
}
