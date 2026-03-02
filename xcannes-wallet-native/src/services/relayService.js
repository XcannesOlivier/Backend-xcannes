/**
 * Xcannes Wallet Native — Relay Service
 * 
 * Communication with the Xcannes backend relay server.
 * IDENTICAL protocol to the PWA version.
 * 
 * The relay NEVER sees seeds or private keys.
 */

let relayBaseUrl = '';

export function setRelayUrl(url) {
  relayBaseUrl = url.replace(/\/$/, '');
}

export function getRelayUrl() {
  return relayBaseUrl;
}

/**
 * Fetch a challenge payload from the relay server.
 * @param {string} challengeId
 * @returns {Promise<object>}
 */
export async function fetchChallenge(challengeId) {
  const response = await fetch(`${relayBaseUrl}/wallet-relay/challenge/${challengeId}`, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.message || `Challenge fetch failed: ${response.status}`);
  }

  return response.json();
}

/**
 * Submit connect proof.
 * @param {string} challengeId
 * @param {{ address: string, publicKey: string, signature: string }} proof
 * @returns {Promise<{ success: boolean }>}
 */
export async function submitConnect(challengeId, proof) {
  const response = await fetch(`${relayBaseUrl}/wallet-relay/connect`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      challengeId,
      address: proof.address,
      publicKey: proof.publicKey,
      signature: proof.signature,
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.message || `Connect failed: ${response.status}`);
  }

  return response.json();
}

/**
 * Submit signed transaction blob.
 * @param {string} challengeId
 * @param {{ tx_blob: string, hash: string, address: string }} signedTx
 * @returns {Promise<{ success: boolean, txResult?: object }>}
 */
export async function submitTransaction(challengeId, signedTx) {
  const response = await fetch(`${relayBaseUrl}/wallet-relay/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      challengeId,
      tx_blob: signedTx.tx_blob,
      hash: signedTx.hash,
      address: signedTx.address,
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.message || `Submit failed: ${response.status}`);
  }

  return response.json();
}

/**
 * Ping relay to check connectivity.
 * @returns {Promise<boolean>}
 */
export async function pingRelay() {
  try {
    const response = await fetch(`${relayBaseUrl}/wallet-relay/ping`, {
      method: 'GET',
      signal: AbortSignal.timeout(5000),
    });
    return response.ok;
  } catch {
    return false;
  }
}
