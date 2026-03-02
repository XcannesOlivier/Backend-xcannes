/**
 * Xcannes Wallet Native — Scanner Screen
 *
 * QR code scanner for connect and sign flows.
 * Uses react-native-vision-camera with built-in code scanner.
 */

import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  SafeAreaView,
  StatusBar,
  AppState,
} from 'react-native';
import {
  Camera,
  useCameraDevice,
  useCodeScanner,
} from 'react-native-vision-camera';

import { walletFromSeed, walletFromMnemonic, walletFromRFC1751Mnemonic, walletFromSecretNumbers, signTransaction, signChallenge, clearWalletFromMemory } from '../services/walletService';
import { getSeedFromKeychain } from '../services/keychainService';
import { fetchChallenge, submitConnect, submitTransaction } from '../services/relayService';
import { promptBiometric } from '../services/biometricService';

/**
 * Parse a raw QR code string into a challenge descriptor.
 * Supports 3 formats (same as PWA qrService.parseQRCode):
 *   1. JSON: { challengeId, type, ... }
 *   2. URL:  https://…/wallet-relay/challenge/<uuid>
 *   3. Plain UUID: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
 */
function parseQRCode(rawQR) {
  if (!rawQR) return null;

  // 1. JSON object
  try {
    const parsed = JSON.parse(rawQR);
    if (parsed.challengeId && parsed.type) {
      return { type: parsed.type, challengeId: parsed.challengeId, relay: parsed.relay || null };
    }
  } catch { /* not JSON */ }

  // 2. URL with challenge path
  try {
    const url = new URL(rawQR);
    const match = url.pathname.match(/\/wallet-relay\/challenge\/([a-f0-9-]+)/i);
    if (match) {
      return { type: 'xcannes:connect', challengeId: match[1], relay: url.origin };
    }
  } catch { /* not a URL */ }

  // 3. Plain UUID
  const uuidRegex = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
  if (uuidRegex.test(rawQR.trim())) {
    return { type: 'xcannes:connect', challengeId: rawQR.trim(), relay: null };
  }

  return null;
}

function restoreByType(secret, type) {
  switch (type) {
    case 'bip39':   return walletFromMnemonic(secret);
    case 'rfc1751': return walletFromRFC1751Mnemonic(secret);
    case 'secret':  return walletFromSecretNumbers(secret);
    case 'seed':
    default:        return walletFromSeed(secret);
  }
}

export default function ScannerScreen({ navigation, route }) {
  const { address, walletType } = route.params;
  const [status, setStatus] = useState('Scannez le QR code');
  const [processing, setProcessing] = useState(false);
  const [cameraActive, setCameraActive] = useState(true);
  const processingRef = useRef(false);

  const device = useCameraDevice('back');
  const appState = useRef(AppState.currentState);
  const inactivityTimer = useRef(null);

  const AUTO_LOCK_MS = 5 * 60 * 1000; // 5 minutes

  // Lock when app goes to background (swipe away / switch app)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (appState.current === 'active' && nextState.match(/inactive|background/)) {
        handleLock();
      }
      appState.current = nextState;
    });
    return () => sub.remove();
  }, []);

  // Auto-lock after 5 min of inactivity
  const resetInactivityTimer = useCallback(() => {
    if (inactivityTimer.current) clearTimeout(inactivityTimer.current);
    inactivityTimer.current = setTimeout(() => handleLock(), AUTO_LOCK_MS);
  }, []);

  useEffect(() => {
    resetInactivityTimer();
    return () => { if (inactivityTimer.current) clearTimeout(inactivityTimer.current); };
  }, [resetInactivityTimer]);

  // Request camera permission on mount
  useEffect(() => {
    (async () => {
      const permission = await Camera.requestCameraPermission();
      if (permission !== 'granted') {
        Alert.alert('Permission requise', 'Autorisez l\'accès à la caméra pour scanner les QR codes.');
      }
    })();
  }, []);

  const handleQRDetected = useCallback(async (rawData) => {
    if (processingRef.current) return;
    processingRef.current = true;
    setProcessing(true);
    setCameraActive(false);

    try {
      // Parse QR: supports JSON, URL, plain UUID
      const parsed = parseQRCode(rawData);
      if (!parsed) {
        setStatus('QR code non reconnu');
        setTimeout(() => {
          processingRef.current = false;
          setProcessing(false);
          setStatus('Scannez le QR code');
          setCameraActive(true);
        }, 2000);
        return;
      }

      const challengeId = parsed.challengeId;

      // Fetch challenge from relay
      setStatus('Récupération de la demande...');
      const challenge = await fetchChallenge(challengeId);

      if (challenge.type === 'connect') {
        // Connect flow
        setStatus('Connexion en cours...');

        const seed = await getSeedFromKeychain(address);
        if (!seed) {
          setStatus('Authentification annulée');
          reactivateScanner();
          return;
        }

        const { wallet, publicKey } = restoreByType(seed, walletType);

        const challengeHex = challenge.challenge || challengeId;
        const { signature } = signChallenge(wallet, challengeHex);

        await submitConnect(challengeId, {
          address,
          publicKey,
          signature,
        });

        Alert.alert('Connecté ✓', `Wallet ${address.slice(0, 8)}... relié à Xcannes.`);
      } else if (challenge.type === 'sign') {
        // Sign flow
        const txType = challenge.txjson?.TransactionType || 'Transaction';
        setStatus(`Demande de signature: ${txType}`);

        const bioResult = await promptBiometric(`Signer ${txType} ?`);
        if (!bioResult.success) {
          setStatus('Signature annulée');
          reactivateScanner();
          return;
        }

        const seed = await getSeedFromKeychain(address);
        if (!seed) {
          setStatus('Authentification annulée');
          reactivateScanner();
          return;
        }

        setStatus('Signature en cours...');
        const { wallet } = restoreByType(seed, walletType);
        const { tx_blob, hash } = signTransaction(wallet, challenge.txjson);

        setStatus('Envoi de la transaction...');
        const result = await submitTransaction(challengeId, {
          tx_blob,
          hash,
          address,
        });

        if (result.success) {
          Alert.alert('Transaction signée ✓', `Hash: ${hash.slice(0, 16)}...`);
        } else {
          Alert.alert('Erreur', `Erreur XRPL: ${result.txResult?.resultCode || 'Inconnue'}`);
        }
      }
    } catch (error) {
      console.error('QR handling error:', error);
      Alert.alert('Erreur', error.message);
    } finally {
      reactivateScanner();
    }
  }, [address]);

  const reactivateScanner = () => {
    setTimeout(() => {
      processingRef.current = false;
      setProcessing(false);
      setStatus('Scannez le QR code');
      setCameraActive(true);
    }, 1000);
  };

  const codeScanner = useCodeScanner({
    codeTypes: ['qr'],
    onCodeScanned: (codes) => {
      if (codes.length > 0 && !processingRef.current) {
        handleQRDetected(codes[0].value);
      }
    },
  });

  const handleLock = () => {
    clearWalletFromMemory({ wallet: null, seed: null, mnemonic: null });
    navigation.replace('Unlock');
  };

  if (!device) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.content}>
          <Text style={styles.errorText}>Caméra non disponible</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />

      <View style={styles.header}>
        <Text style={styles.addressChip}>
          {address.slice(0, 8)}...{address.slice(-6)}
        </Text>
        <TouchableOpacity onPress={handleLock} style={styles.lockButton}>
          <Text style={styles.lockIcon}>🔒</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.cameraContainer}>
        <Camera
          style={StyleSheet.absoluteFill}
          device={device}
          isActive={cameraActive}
          codeScanner={codeScanner}
        />
        {/* QR marker overlay */}
        <View style={styles.markerOverlay}>
          <View style={styles.marker} />
        </View>
      </View>

      <View style={styles.footer}>
        <Text style={styles.status}>{status}</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0a0a' },
  content: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  errorText: { color: '#ef4444', fontSize: 16 },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 12,
  },
  addressChip: {
    fontFamily: 'Menlo', fontSize: 12, color: '#a0a0a0',
    backgroundColor: '#1a1a1a', paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: 999, borderWidth: 1, borderColor: '#2a2a2a', overflow: 'hidden',
  },
  lockButton: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: '#1a1a1a',
    borderWidth: 1, borderColor: '#2a2a2a', justifyContent: 'center', alignItems: 'center',
  },
  lockIcon: { fontSize: 18 },
  cameraContainer: { flex: 1, position: 'relative' },
  markerOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center', alignItems: 'center',
  },
  marker: {
    width: 250, height: 250, borderWidth: 3, borderColor: '#c9a84c',
    borderRadius: 24, backgroundColor: 'transparent',
  },
  footer: { padding: 16, alignItems: 'center' },
  status: { color: '#a0a0a0', fontSize: 14 },
});
