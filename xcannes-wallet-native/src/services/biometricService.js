/**
 * Xcannes Wallet Native — Biometric Service
 * 
 * Uses react-native-biometrics for Face ID / Touch ID.
 * This is the NATIVE equivalent of the PWA's webauthnService.
 * 
 * Key difference from PWA:
 * - Uses the OS-level biometric API directly
 * - Integrated with Keychain/Keystore (hardware-backed)
 * - More reliable than WebAuthn for persistent credentials
 */

import ReactNativeBiometrics, { BiometryTypes } from 'react-native-biometrics';

const rnBiometrics = new ReactNativeBiometrics({
  allowDeviceCredentials: false, // Only biometrics, not PIN/password
});

/**
 * Check what biometric type is available.
 * @returns {Promise<{ available: boolean, type: string | null }>}
 */
export async function checkBiometricAvailability() {
  try {
    const { available, biometryType } = await rnBiometrics.isSensorAvailable();
    return {
      available,
      type: biometryType || null,
      isFaceId: biometryType === BiometryTypes.FaceID,
      isTouchId: biometryType === BiometryTypes.TouchID || biometryType === BiometryTypes.Biometrics,
    };
  } catch (error) {
    console.error('[Biometric] Availability check failed:', error);
    return { available: false, type: null, isFaceId: false, isTouchId: false };
  }
}

/**
 * Create a biometric key pair.
 * Called once during wallet creation.
 * The private key is stored in the Secure Enclave.
 *
 * @returns {Promise<{ publicKey: string }>}
 */
export async function createBiometricKey() {
  const { publicKey } = await rnBiometrics.createKeys();
  return { publicKey };
}

/**
 * Delete the biometric key pair.
 * Called when the user deletes their wallet.
 *
 * @returns {Promise<boolean>}
 */
export async function deleteBiometricKey() {
  try {
    const { keysDeleted } = await rnBiometrics.deleteKeys();
    return keysDeleted;
  } catch {
    return false;
  }
}

/**
 * Prompt biometric authentication (Face ID / Touch ID).
 * Creates a cryptographic signature that proves biometric was used.
 *
 * @param {string} promptMessage - Message shown to user during biometric prompt
 * @returns {Promise<{ success: boolean, signature?: string }>}
 */
export async function promptBiometric(promptMessage = 'Confirmez votre identité') {
  try {
    const { success, signature } = await rnBiometrics.createSignature({
      promptMessage,
      payload: `xcannes-auth-${Date.now()}`, // Unique payload per attempt
    });

    return { success, signature };
  } catch (error) {
    if (error.message?.includes('cancel') || error.message?.includes('Cancel')) {
      return { success: false, cancelled: true };
    }
    throw error;
  }
}

/**
 * Simple biometric prompt (just verifies, no signature).
 * Used for "just check the user is present" scenarios.
 *
 * @param {string} promptMessage
 * @returns {Promise<boolean>}
 */
export async function simpleBiometricPrompt(promptMessage = 'Confirmez votre identité') {
  try {
    const { success } = await rnBiometrics.simplePrompt({
      promptMessage,
      cancelButtonText: 'Annuler',
    });
    return success;
  } catch {
    return false;
  }
}
