/**
 * Xcannes Wallet Native — Unlock Screen
 *
 * Biometric unlock with multi-wallet selector.
 * Supports switching between wallets and navigating to settings.
 */

import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  FlatList,
} from 'react-native';

import { getWalletList, getSeedFromKeychain } from '../services/keychainService';
import { checkBiometricAvailability } from '../services/biometricService';
import { walletFromSeed, walletFromMnemonic, walletFromRFC1751Mnemonic, walletFromSecretNumbers } from '../services/walletService';
import { setRelayUrl } from '../services/relayService';
import { getSettings } from '../services/settingsService';

export default function UnlockScreen({ navigation }) {
  const [wallets, setWallets] = useState([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [status, setStatus] = useState('');
  const [biometricType, setBiometricType] = useState('Biométrie');

  useEffect(() => {
    initRelay();
    loadWallets();
  }, []);

  const initRelay = async () => {
    const settings = await getSettings();
    if (settings.relayUrl) setRelayUrl(settings.relayUrl);
  };

  const loadWallets = async () => {
    const list = await getWalletList();
    if (list.length === 0) {
      navigation.replace('Welcome');
      return;
    }

    setWallets(list);
    setSelectedIndex(list.length - 1);

    const bio = await checkBiometricAvailability();
    if (bio.isFaceId) setBiometricType('Face ID');
    else if (bio.isTouchId) setBiometricType('Touch ID');

    setTimeout(() => unlock(list[list.length - 1].address, list[list.length - 1].type), 500);
  };

  const restoreByType = (secret, type) => {
    switch (type) {
      case 'bip39':   return walletFromMnemonic(secret);
      case 'rfc1751': return walletFromRFC1751Mnemonic(secret);
      case 'secret':  return walletFromSecretNumbers(secret);
      case 'seed':
      default:        return walletFromSeed(secret);
    }
  };

  const unlock = useCallback(async (walletAddress, walletType) => {
    if (!walletAddress) return;

    try {
      setStatus('Authentification...');

      const secret = await getSeedFromKeychain(walletAddress);
      if (!secret) {
        setStatus('Authentification annulée. Réessayez.');
        return;
      }

      const result = restoreByType(secret, walletType || 'seed');
      if (result.address !== walletAddress) {
        setStatus('Erreur: clé ne correspond pas \u00e0 l\'adresse');
        return;
      }

      navigation.replace('Scanner', { address: walletAddress, walletType: walletType || 'seed' });
    } catch (error) {
      console.error('Unlock error:', error);
      setStatus(`Erreur: ${error.message}`);
    }
  }, [navigation]);

  const shortAddr = (addr) => `${addr.slice(0, 8)}...${addr.slice(-6)}`;

  const selectedWallet = wallets[selectedIndex];

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      <View style={styles.content}>
        <Text style={styles.icon}>🔓</Text>
        <Text style={styles.title}>Déverrouiller</Text>

        {wallets.length > 1 && (
          <View style={styles.walletList}>
            <Text style={styles.walletListLabel}>Choisissez un wallet :</Text>
            <FlatList
              data={wallets}
              horizontal
              showsHorizontalScrollIndicator={false}
              keyExtractor={(item) => item.address}
              renderItem={({ item, index }) => (
                <TouchableOpacity
                  style={[styles.walletChip, index === selectedIndex && styles.walletChipActive]}
                  onPress={() => setSelectedIndex(index)}
                >
                  <Text style={[styles.walletChipText, index === selectedIndex && styles.walletChipTextActive]}>
                    {item.label || shortAddr(item.address)}
                  </Text>
                </TouchableOpacity>
              )}
            />
          </View>
        )}

        {selectedWallet && (
          <Text style={styles.address}>{shortAddr(selectedWallet.address)}</Text>
        )}

        <TouchableOpacity
          style={styles.button}
          onPress={() => selectedWallet && unlock(selectedWallet.address, selectedWallet.type)}
        >
          <Text style={styles.buttonIcon}>👆</Text>
          <Text style={styles.buttonText}>{biometricType}</Text>
        </TouchableOpacity>

        {status ? <Text style={styles.status}>{status}</Text> : null}

        <TouchableOpacity
          onPress={() => navigation.navigate('Settings')}
          style={styles.settingsLink}
        >
          <Text style={styles.settingsText}>⚙️ Paramètres</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0a0a' },
  content: {
    flex: 1, justifyContent: 'center', alignItems: 'center',
    paddingHorizontal: 20,
  },
  icon: { fontSize: 64, marginBottom: 16 },
  title: { fontSize: 22, fontWeight: '600', color: '#ffffff', marginBottom: 12 },
  walletList: { width: '100%', marginBottom: 16 },
  walletListLabel: { fontSize: 13, color: '#a0a0a0', marginBottom: 8, textAlign: 'center' },
  walletChip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, marginHorizontal: 4,
    backgroundColor: '#1a1a1a', borderWidth: 1, borderColor: '#2a2a2a',
  },
  walletChipActive: { backgroundColor: '#c9a84c', borderColor: '#c9a84c' },
  walletChipText: { fontFamily: 'Menlo', fontSize: 12, color: '#a0a0a0' },
  walletChipTextActive: { color: '#0a0a0a' },
  address: { fontFamily: 'Menlo', fontSize: 16, color: '#a0a0a0', marginBottom: 32 },
  button: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, backgroundColor: '#c9a84c', paddingHorizontal: 32, paddingVertical: 20,
    borderRadius: 20,
  },
  buttonIcon: { fontSize: 24 },
  buttonText: { fontSize: 18, fontWeight: '600', color: '#0a0a0a' },
  status: { marginTop: 16, fontSize: 14, color: '#a0a0a0' },
  settingsLink: { marginTop: 32, padding: 12 },
  settingsText: { fontSize: 14, color: '#a0a0a0' },
});
