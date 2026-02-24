/**
 * Xcannes Wallet Native — Import Screen
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  Alert,
} from 'react-native';

import { walletFromSeed, isValidSeed } from '../services/walletService';
import { saveSeedToKeychain, addWalletToList } from '../services/keychainService';
import { createBiometricKey } from '../services/biometricService';

export default function ImportScreen({ navigation }) {
  const [seedInput, setSeedInput] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);

  const handleImport = async () => {
    const seed = seedInput.trim();
    if (!seed) return;

    if (!isValidSeed(seed)) {
      setStatus('Seed invalide. Vérifiez et réessayez.');
      return;
    }

    setLoading(true);
    try {
      setStatus('Restauration...');
      const { address } = walletFromSeed(seed);

      setStatus('Configuration biométrie...');
      await createBiometricKey();

      setStatus('Sauvegarde sécurisée...');
      const saved = await saveSeedToKeychain(address, seed);
      if (!saved) {
        Alert.alert('Erreur', 'Impossible de sauvegarder.');
        setLoading(false);
        return;
      }

      await addWalletToList(address);
      setSeedInput('');
      navigation.replace('Unlock');
    } catch (error) {
      console.error('Import error:', error);
      setStatus(`Erreur: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      <View style={styles.content}>
        <Text style={styles.title}>Importer un wallet</Text>
        <Text style={styles.subtitle}>Entrez votre seed XRPL existant.</Text>

        <TextInput
          style={styles.input}
          value={seedInput}
          onChangeText={setSeedInput}
          placeholder="sXXXXXXXXXXXXXXXXXXXXXXXXXXXXX"
          placeholderTextColor="#555"
          autoCorrect={false}
          autoCapitalize="none"
          secureTextEntry
        />

        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleImport}
          disabled={loading}
        >
          <Text style={styles.buttonText}>
            {loading ? 'Import en cours...' : 'Importer'}
          </Text>
        </TouchableOpacity>

        {status ? <Text style={styles.status}>{status}</Text> : null}

        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backLink}>
          <Text style={styles.backText}>← Retour</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0a0a' },
  content: {
    flex: 1, justifyContent: 'center', paddingHorizontal: 20,
  },
  title: { fontSize: 22, fontWeight: '600', color: '#fff', marginBottom: 8 },
  subtitle: { fontSize: 15, color: '#a0a0a0', marginBottom: 20 },
  input: {
    backgroundColor: '#1a1a1a', borderWidth: 1, borderColor: '#2a2a2a',
    borderRadius: 12, padding: 16, color: '#fff', fontFamily: 'Menlo',
    fontSize: 16, marginBottom: 16,
  },
  button: {
    backgroundColor: '#c9a84c', paddingVertical: 16, borderRadius: 12,
    alignItems: 'center',
  },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { fontSize: 16, fontWeight: '600', color: '#0a0a0a' },
  status: { marginTop: 12, fontSize: 14, color: '#a0a0a0', textAlign: 'center' },
  backLink: { marginTop: 20, alignItems: 'center' },
  backText: { fontSize: 14, color: '#a0a0a0' },
});
