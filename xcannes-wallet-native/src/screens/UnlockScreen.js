/**
 * Xcannes Wallet Native — Unlock Screen
 *
 * Biometric unlock to access the wallet.
 */

import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
} from 'react-native';

import { getWalletList } from '../services/keychainService';
import { getSeedFromKeychain } from '../services/keychainService';
import { checkBiometricAvailability } from '../services/biometricService';
import { walletFromSeed } from '../services/walletService';
import { setRelayUrl } from '../services/relayService';

// TODO: Move to config
const RELAY_URL = 'https://api.xcannes.com';

export default function UnlockScreen({ navigation }) {
  const [address, setAddress] = useState(null);
  const [status, setStatus] = useState('');
  const [biometricType, setBiometricType] = useState('Biométrie');

  useEffect(() => {
    setRelayUrl(RELAY_URL);
    loadWallet();
  }, []);

  const loadWallet = async () => {
    const wallets = await getWalletList();
    if (wallets.length === 0) {
      navigation.replace('Welcome');
      return;
    }

    const lastWallet = wallets[wallets.length - 1];
    setAddress(lastWallet.address);

    const bio = await checkBiometricAvailability();
    if (bio.isFaceId) setBiometricType('Face ID');
    else if (bio.isTouchId) setBiometricType('Touch ID');

    // Auto-trigger biometric
    setTimeout(() => unlock(lastWallet.address), 500);
  };

  const unlock = useCallback(async (walletAddress) => {
    const addr = walletAddress || address;
    if (!addr) return;

    try {
      setStatus('Authentification...');

      // getSeedFromKeychain triggers Face ID / Touch ID automatically
      const seed = await getSeedFromKeychain(addr);
      if (!seed) {
        setStatus('Authentification annulée. Réessayez.');
        return;
      }

      // Verify seed produces correct address
      const { address: derivedAddress } = walletFromSeed(seed);
      if (derivedAddress !== addr) {
        setStatus('Erreur: seed ne correspond pas à l\'adresse');
        return;
      }

      // Navigate to scanner
      navigation.replace('Scanner', { address: addr });
    } catch (error) {
      console.error('Unlock error:', error);
      setStatus(`Erreur: ${error.message}`);
    }
  }, [address, navigation]);

  const shortAddress = address
    ? `${address.slice(0, 8)}...${address.slice(-6)}`
    : '...';

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      <View style={styles.content}>
        <Text style={styles.icon}>🔓</Text>
        <Text style={styles.title}>Déverrouiller</Text>
        <Text style={styles.address}>{shortAddress}</Text>

        <TouchableOpacity style={styles.button} onPress={() => unlock()}>
          <Text style={styles.buttonIcon}>👆</Text>
          <Text style={styles.buttonText}>{biometricType}</Text>
        </TouchableOpacity>

        {status ? <Text style={styles.status}>{status}</Text> : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a0a0a',
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  icon: {
    fontSize: 64,
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: '600',
    color: '#ffffff',
    marginBottom: 12,
  },
  address: {
    fontFamily: 'Menlo',
    fontSize: 16,
    color: '#a0a0a0',
    marginBottom: 32,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#c9a84c',
    paddingHorizontal: 32,
    paddingVertical: 20,
    borderRadius: 20,
  },
  buttonIcon: {
    fontSize: 24,
  },
  buttonText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#0a0a0a',
  },
  status: {
    marginTop: 16,
    fontSize: 14,
    color: '#a0a0a0',
  },
});
