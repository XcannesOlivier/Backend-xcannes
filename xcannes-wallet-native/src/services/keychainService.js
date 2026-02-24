/**
 * Xcannes Wallet Native — Keychain Service
 * 
 * Uses react-native-keychain to store the encrypted seed in:
 * - iOS Keychain (backed by Secure Enclave)
 * - Android Keystore (hardware-backed)
 * 
 * This is the NATIVE equivalent of the PWA's storageService + cryptoService.
 * 
 * Key advantage over PWA:
 * - Survives app reinstall (iOS Keychain persistence)
 * - Cannot be deleted via "clear browser data"
 * - Hardware-backed encryption by the OS
 * - Protected by biometric at the OS level (kSecAccessControlBiometryCurrentSet)
 */

import * as Keychain from 'react-native-keychain';

const SERVICE_NAME = 'com.xcannes.wallet';
const WALLETS_KEY = 'xcannes_wallets';

/**
 * Save an XRPL seed to the Keychain, protected by biometric.
 * The OS will require Face ID / Touch ID to read it back.
 *
 * @param {string} address - XRPL address (used as the "username")
 * @param {string} seed - The XRPL seed to store
 * @returns {Promise<boolean>}
 */
export async function saveSeedToKeychain(address, seed) {
  try {
    await Keychain.setGenericPassword(
      address,   // username = wallet address
      seed,      // password = seed (protected by biometric)
      {
        service: `${SERVICE_NAME}.${address}`,
        accessControl: Keychain.ACCESS_CONTROL.BIOMETRY_CURRENT_SET,
        accessible: Keychain.ACCESSIBLE.WHEN_PASSCODE_SET_THIS_DEVICE_ONLY,
        securityLevel: Keychain.SECURITY_LEVEL.SECURE_HARDWARE,
        storage: Keychain.STORAGE_TYPE.RSA, // Hardware-backed
        authenticationPrompt: {
          title: 'Xcannes Wallet',
          subtitle: 'Déverrouillez votre wallet',
          description: 'Utilisez Face ID ou Touch ID pour accéder à votre wallet.',
          cancel: 'Annuler',
        },
      }
    );
    return true;
  } catch (error) {
    console.error('[Keychain] Save failed:', error);
    return false;
  }
}

/**
 * Read the seed from Keychain. Triggers Face ID / Touch ID automatically.
 *
 * @param {string} address - The XRPL address
 * @returns {Promise<string | null>} The seed, or null if not found / auth failed
 */
export async function getSeedFromKeychain(address) {
  try {
    const credentials = await Keychain.getGenericPassword({
      service: `${SERVICE_NAME}.${address}`,
      authenticationPrompt: {
        title: 'Xcannes Wallet',
        subtitle: 'Déverrouillez votre wallet',
        description: 'Utilisez Face ID ou Touch ID pour accéder à votre wallet.',
        cancel: 'Annuler',
      },
    });

    if (credentials && credentials.password) {
      return credentials.password; // This is the seed
    }
    return null;
  } catch (error) {
    if (error.message?.includes('cancel') || error.message?.includes('Cancel')) {
      return null; // User cancelled biometric
    }
    console.error('[Keychain] Read failed:', error);
    return null;
  }
}

/**
 * Delete a seed from Keychain.
 * @param {string} address
 * @returns {Promise<boolean>}
 */
export async function deleteSeedFromKeychain(address) {
  try {
    await Keychain.resetGenericPassword({
      service: `${SERVICE_NAME}.${address}`,
    });
    return true;
  } catch (error) {
    console.error('[Keychain] Delete failed:', error);
    return false;
  }
}

/**
 * Check if a seed exists in Keychain for a given address.
 * Does NOT trigger biometric — just checks existence.
 *
 * @param {string} address
 * @returns {Promise<boolean>}
 */
export async function hasSeedInKeychain(address) {
  try {
    const result = await Keychain.hasGenericPassword({
      service: `${SERVICE_NAME}.${address}`,
    });
    return result;
  } catch {
    return false;
  }
}

/**
 * Save the list of wallet addresses (metadata only, not seeds).
 * Stored without biometric protection since it's just addresses.
 *
 * @param {Array<{ address: string, label?: string, createdAt: number }>} wallets
 */
export async function saveWalletList(wallets) {
  try {
    await Keychain.setGenericPassword(
      WALLETS_KEY,
      JSON.stringify(wallets),
      {
        service: `${SERVICE_NAME}.wallet_list`,
        accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
        // No biometric for metadata — just device unlock
      }
    );
  } catch (error) {
    console.error('[Keychain] Save wallet list failed:', error);
  }
}

/**
 * Get the list of wallet addresses.
 * @returns {Promise<Array<{ address: string, label?: string, createdAt: number }>>}
 */
export async function getWalletList() {
  try {
    const credentials = await Keychain.getGenericPassword({
      service: `${SERVICE_NAME}.wallet_list`,
    });
    if (credentials && credentials.password) {
      return JSON.parse(credentials.password);
    }
    return [];
  } catch {
    return [];
  }
}

/**
 * Add a wallet address to the list.
 * @param {string} address
 * @param {string} [label]
 * @param {string} [type='seed'] - Secret format: 'seed' | 'bip39' | 'rfc1751' | 'secret'
 */
export async function addWalletToList(address, label = null, type = 'seed') {
  const wallets = await getWalletList();
  if (!wallets.find(w => w.address === address)) {
    wallets.push({ address, label, type, createdAt: Date.now() });
    await saveWalletList(wallets);
  }
}

/**
 * Remove a wallet address from the list.
 * @param {string} address
 */
export async function removeWalletFromList(address) {
  const wallets = await getWalletList();
  const filtered = wallets.filter(w => w.address !== address);
  await saveWalletList(filtered);
}
