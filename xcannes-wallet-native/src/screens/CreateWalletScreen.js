/**
 * Xcannes Wallet Native — Create Wallet Screen
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  SafeAreaView,
  StatusBar,
  Alert,
} from 'react-native';

import { generateWallet } from '../services/walletService';
import { saveSeedToKeychain, addWalletToList } from '../services/keychainService';
import { createBiometricKey, checkBiometricAvailability } from '../services/biometricService';

export default function CreateWalletScreen({ navigation }) {
  const [status, setStatus] = useState('Initialisation...');

  React.useEffect(() => {
    createWallet();
  }, []);

  const createWallet = async () => {
    try {
      // Check biometric availability
      const bio = await checkBiometricAvailability();
      if (!bio.available) {
        Alert.alert('Erreur', 'Biométrie non disponible sur cet appareil.');
        navigation.goBack();
        return;
      }

      setStatus('Génération du wallet...');
      const { address, seed, publicKey } = generateWallet();

      setStatus('Configuration Face ID / Touch ID...');
      await createBiometricKey();

      setStatus('Sauvegarde sécurisée...');
      const saved = await saveSeedToKeychain(address, seed);
      if (!saved) {
        Alert.alert('Erreur', 'Impossible de sauvegarder le wallet dans le Keychain.');
        navigation.goBack();
        return;
      }

      await addWalletToList(address);

      // Navigate to backup screen
      navigation.replace('Backup', { seed, address });
    } catch (error) {
      console.error('Create wallet error:', error);
      Alert.alert('Erreur', `Création échouée: ${error.message}`);
      navigation.goBack();
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      <View style={styles.content}>
        <Text style={styles.icon}>🔐</Text>
        <Text style={styles.title}>Création du wallet</Text>
        <Text style={styles.status}>{status}</Text>
        <ActivityIndicator size="large" color="#c9a84c" style={{ marginTop: 16 }} />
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
  title: { fontSize: 22, fontWeight: '600', color: '#fff', marginBottom: 12 },
  status: { fontSize: 14, color: '#a0a0a0' },
});
