/**
 * Xcannes Wallet Native — XRPL Wallet Service
 * 
 * Handles wallet generation and local transaction signing.
 * IDENTICAL logic to the PWA version — same xrpl.js library.
 * 
 * The seed NEVER leaves the device.
 * The server NEVER sees the seed.
 * 
 * xrpl.js functions used:
 *   Wallet.generate, Wallet.fromSeed, Wallet.fromMnemonic, Wallet.fromEntropy
 *   wallet.sign, wallet.verifyTransaction, wallet.getXAddress
 *   verifySignature, isValidAddress, isValidClassicAddress, isValidSecret
 *   deriveKeypair, deriveAddress, keyToRFC1751Mnemonic, rfc1751MnemonicToKey
 *   walletFromSecretNumbers, validate
 *   xrpToDrops, dropsToXrp, convertStringToHex, convertHexToString
 */

import {
  Wallet,
  keyToRFC1751Mnemonic,
  rfc1751MnemonicToKey,
  encodeSeed,
  walletFromSecretNumbers as xrplWalletFromSecretNumbers,
  deriveKeypair,
  deriveAddress,
  isValidSecret,
  isValidAddress as xrplIsValidAddress,
  isValidClassicAddress as xrplIsValidClassicAddress,
  isValidXAddress as xrplIsValidXAddress,
  xAddressToClassicAddress,
  verifySignature,
  validate,
  xrpToDrops as xrplXrpToDrops,
  dropsToXrp as xrplDropsToXrp,
  convertStringToHex,
  convertHexToString,
} from 'xrpl';

// ==========================================
// WALLET GENERATION & RESTORATION
// ==========================================

/**
 * Generate a new XRPL wallet with mnemonic backup.
 * @returns {{ address: string, seed: string, publicKey: string, mnemonic: string, xAddress: string }}
 */
export function generateWallet() {
  const wallet = Wallet.generate();

  let mnemonic = '';
  try {
    mnemonic = keyToRFC1751Mnemonic(wallet.privateKey);
  } catch {
    // Fallback: seed itself is the backup
  }

  return {
    address: wallet.classicAddress,
    seed: wallet.seed,
    publicKey: wallet.publicKey,
    mnemonic,
    xAddress: wallet.getXAddress(),
  };
}

/**
 * Restore a wallet from seed (sXXX format).
 * @param {string} seed
 * @returns {{ address: string, publicKey: string, wallet: Wallet, xAddress: string }}
 */
export function walletFromSeed(seed) {
  const wallet = Wallet.fromSeed(seed);
  return {
    address: wallet.classicAddress,
    publicKey: wallet.publicKey,
    wallet,
    xAddress: wallet.getXAddress(),
  };
}

/**
 * Restore a wallet from a BIP39 mnemonic (12/24 words).
 * Compatible with Trust Wallet, Ledger, etc.
 * @param {string} mnemonic
 * @returns {{ address: string, publicKey: string, wallet: Wallet, xAddress: string }}
 */
export function walletFromMnemonic(mnemonic) {
  const wallet = Wallet.fromMnemonic(mnemonic.trim());
  return {
    address: wallet.classicAddress,
    publicKey: wallet.publicKey,
    wallet,
    xAddress: wallet.getXAddress(),
  };
}

/**
 * Restore a wallet from RFC1751 mnemonic (Xcannes backup format).
 * @param {string} mnemonic - 12 RFC1751 words
 * @returns {{ address: string, publicKey: string, wallet: Wallet, seed: string }}
 */
export function walletFromRFC1751Mnemonic(mnemonic) {
  const keyBytes = rfc1751MnemonicToKey(mnemonic.trim());
  const seed = encodeSeed(keyBytes, 'ed25519');
  const wallet = Wallet.fromSeed(seed);
  return {
    address: wallet.classicAddress,
    publicKey: wallet.publicKey,
    wallet,
    seed,
  };
}

/**
 * Restore a wallet from Xaman/XUMM "secret numbers" format.
 * For users migrating FROM Xumm to Xcannes Wallet.
 * @param {string} secretNumbers
 * @returns {{ address: string, publicKey: string, wallet: Wallet }}
 */
export function walletFromSecretNumbers(secretNumbers) {
  const wallet = xrplWalletFromSecretNumbers(secretNumbers);
  return {
    address: wallet.classicAddress,
    publicKey: wallet.publicKey,
    wallet,
  };
}

/**
 * Generate a wallet from raw entropy.
 * @param {Uint8Array} entropy - 16 bytes
 * @returns {{ address: string, seed: string, publicKey: string, wallet: Wallet }}
 */
export function walletFromEntropy(entropy) {
  const wallet = Wallet.fromEntropy(entropy);
  return {
    address: wallet.classicAddress,
    seed: wallet.seed,
    publicKey: wallet.publicKey,
    wallet,
  };
}

// ==========================================
// TRANSACTION SIGNING
// ==========================================

/**
 * Sign a transaction locally. Validates before and verifies after.
 * @param {Wallet} wallet
 * @param {object} txJson
 * @returns {{ tx_blob: string, hash: string }}
 * @throws {Error} If transaction is invalid or verification fails
 */
export function signTransaction(wallet, txJson) {
  const tx = { ...txJson, Account: wallet.classicAddress };

  // Validate transaction structure
  try {
    validate(tx);
  } catch (validationErr) {
    throw new Error(`Transaction invalide: ${validationErr.message}`);
  }

  const signed = wallet.sign(tx);

  // Verify our own signature (defense in depth)
  const isValid = wallet.verifyTransaction(signed.tx_blob);
  if (!isValid) {
    throw new Error('Signature verification failed — something is critically wrong');
  }

  return {
    tx_blob: signed.tx_blob,
    hash: signed.hash,
  };
}

/**
 * Sign a challenge to prove wallet ownership (connect flow).
 * No on-chain transaction — the signature proves the address.
 * @param {Wallet} wallet
 * @param {string} challengeHex - Hex challenge from the relay server
 * @returns {{ signature: string, publicKey: string }}
 */
export function signChallenge(wallet, challengeHex) {
  // Proof of ownership via a non-broadcastable pseudo-transaction.
  // The challenge is embedded in a Memo. Verifiable with verifySignature().
  const pseudoTx = {
    TransactionType: 'Payment',
    Account: wallet.classicAddress,
    Destination: wallet.classicAddress,
    Amount: '1',
    Fee: '0',
    Sequence: 0,
    Memos: [{
      Memo: {
        MemoData: convertStringToHex(challengeHex),
        MemoType: convertStringToHex('xcannes/challenge'),
      }
    }],
  };
  const signed = wallet.sign(pseudoTx);
  return {
    signature: signed.tx_blob,
    publicKey: wallet.publicKey,
  };
}

// ==========================================
// VALIDATION
// ==========================================

/**
 * Validate that a seed produces the expected address.
 * Double-checks via independent key derivation.
 * @param {string} seed
 * @param {string} expectedAddress
 * @returns {boolean}
 */
export function validateSeed(seed, expectedAddress) {
  try {
    const wallet = Wallet.fromSeed(seed);
    if (wallet.classicAddress !== expectedAddress) return false;
    const keypair = deriveKeypair(seed);
    const derivedAddress = deriveAddress(keypair.publicKey);
    return derivedAddress === expectedAddress;
  } catch {
    return false;
  }
}

/**
 * Check if a string is a valid XRPL seed.
 * @param {string} seed
 * @returns {boolean}
 */
export function isValidSeed(seed) {
  return isValidSecret(seed);
}

/**
 * Check if a string is a valid XRPL address (classic or X-address).
 * @param {string} address
 * @returns {boolean}
 */
export function isValidAddress(address) {
  return xrplIsValidAddress(address);
}

/**
 * Check if a string is a valid classic address (rXXX).
 * @param {string} address
 * @returns {boolean}
 */
export function isValidClassicAddress(address) {
  return xrplIsValidClassicAddress(address);
}

/**
 * Check if a string is a valid X-address.
 * @param {string} address
 * @returns {boolean}
 */
export function isValidXAddress(address) {
  return xrplIsValidXAddress(address);
}

/**
 * Convert X-address to classic address.
 * @param {string} xAddress
 * @returns {{ classicAddress: string, tag: number | false }}
 */
export function xAddressToClassic(xAddress) {
  return xAddressToClassicAddress(xAddress);
}

/**
 * Verify a signed transaction blob (standalone).
 * @param {string} txBlob
 * @returns {boolean}
 */
export function verifyTransactionSignature(txBlob) {
  return verifySignature(txBlob);
}

// ==========================================
// AMOUNT UTILITIES
// ==========================================

/** Convert XRP to drops. @param {string|number} xrp @returns {string} */
export function xrpToDrops(xrp) { return xrplXrpToDrops(String(xrp)); }

/** Convert drops to XRP. @param {string|number} drops @returns {string} */
export function dropsToXrp(drops) { return xrplDropsToXrp(String(drops)); }

// ==========================================
// MEMO / HEX UTILITIES
// ==========================================

/** Convert a string to hex (for memo fields). */
export function stringToHex(str) { return convertStringToHex(str); }

/** Convert hex to string (for reading memo fields). */
export function hexToString(hex) { return convertHexToString(hex); }

// ==========================================
// DISPLAY HELPERS
// ==========================================

/**
 * Format a transaction amount for display.
 * @param {string|object} amount
 * @returns {string}
 */
export function formatAmount(amount) {
  if (typeof amount === 'string') return `${xrplDropsToXrp(amount)} XRP`;
  if (amount && typeof amount === 'object') {
    const currency = amount.currency?.length === 40
      ? convertHexToString(amount.currency).replace(/\0/g, '')
      : amount.currency;
    return `${amount.value} ${currency}`;
  }
  return 'Unknown';
}

/**
 * Parse and format memos from a transaction for display.
 * @param {Array} memos
 * @returns {Array<{ type: string, data: string }>}
 */
export function parseMemos(memos) {
  if (!Array.isArray(memos)) return [];
  return memos.map(m => {
    const memo = m.Memo || m;
    return {
      type: memo.MemoType ? convertHexToString(memo.MemoType) : '',
      data: memo.MemoData ? convertHexToString(memo.MemoData) : '',
    };
  });
}

// ==========================================
// MEMORY SECURITY
// ==========================================

/**
 * Wipe the wallet from memory (clear references).
 * Call this on lock/disconnect.
 * @param {object} walletRef - Object containing { wallet } — will be nullified
 */
export function clearWalletFromMemory(walletRef) {
  if (walletRef) {
    walletRef.wallet = null;
    walletRef.seed = null;
    walletRef.mnemonic = null;
  }
}
