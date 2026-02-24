/**
 * Xcannes Wallet Native — Settings Service
 *
 * Persistent settings stored in AsyncStorage-compatible Keychain entry.
 * Uses react-native-keychain for consistent storage (no extra dependency).
 */

import * as Keychain from 'react-native-keychain';

const SERVICE_NAME = 'com.xcannes.wallet';
const SETTINGS_KEY = 'xcannes_settings';

const DEFAULT_SETTINGS = {
  relayUrl: 'https://api.xcannes.com',
};

/**
 * Get all settings (merged with defaults).
 * @returns {Promise<object>}
 */
export async function getSettings() {
  try {
    const credentials = await Keychain.getGenericPassword({
      service: `${SERVICE_NAME}.${SETTINGS_KEY}`,
    });
    if (credentials && credentials.password) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(credentials.password) };
    }
    return { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/**
 * Save settings (merges with existing).
 * @param {object} partial - Partial settings to merge
 */
export async function saveSettings(partial) {
  const current = await getSettings();
  const merged = { ...current, ...partial };
  try {
    await Keychain.setGenericPassword(
      SETTINGS_KEY,
      JSON.stringify(merged),
      {
        service: `${SERVICE_NAME}.${SETTINGS_KEY}`,
        accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      }
    );
    return true;
  } catch (error) {
    console.error('[Settings] Save failed:', error);
    return false;
  }
}

/**
 * Reset settings to defaults.
 */
export async function resetSettings() {
  return saveSettings(DEFAULT_SETTINGS);
}
