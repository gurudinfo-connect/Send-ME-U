import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';

// Capacitor uses Style.Dark for LIGHT icons on a DARK background,
// and Style.Light for DARK icons on a LIGHT background.
// Keep native updates in order when the user switches themes rapidly.
let pending = Promise.resolve();

export function syncNativeStatusBar(theme) {
  if (!Capacitor.isNativePlatform()) return;

  const dark = theme === 'dark';
  pending = pending.catch(() => {}).then(async () => {
    try {
      await StatusBar.show();
      await StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light });
      // Supported on older Android versions. Android 16+ edge-to-edge
      // draws the status bar background from the underlying web view instead.
      if (Capacitor.getPlatform() === 'android') {
        try {
          await StatusBar.setBackgroundColor({ color: dark ? '#000000' : '#FFFFFF' });
        } catch { /* Unsupported by OS; icon style still applies. */ }
      }
    } catch (error) {
      // Do not break the app or authentication if a native plugin is unavailable.
      if (import.meta.env.DEV) console.warn('Unable to update native status bar:', error?.message);
    }
  });
}
