/**
 * Xcannes Wallet Native — Import Screen
 *
 * Supports 4 import formats:
 *   1. Seed (sXXX) — classic XRPL seed
 *   2. BIP39 mnemonic (12/24 words) — Trust Wallet, Ledger, etc.
 *   3. RFC1751 mnemonic (12 words) — Xcannes backup format
 *   4. Secret Numbers (8 groups) — Xaman/XUMM migration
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
  ScrollView,
} from 'react-native';

import {
  walletFromSeed,
  walletFromMnemonic,
  walletFromRFC1751Mnemonic,
  walletFromSecretNumbers,
  isValidSeed,
} from '../services/walletService';
import { saveSeedToKeychain, addWalletToList } from '../services/keychainService';
import { createBiometricKey } from '../services/biometricService';

const FORMATS = [
  { key: 'seed',    label: 'Seed (sXXX)',       placeholder: 'sXXXXXXXXXXXXXXXXXXXXXXXXXXXXX', secure: true,  multiline: false },
  { key: 'bip39',   label: 'BIP39 (12/24 mots)', placeholder: 'abandon ability able about above absent...', secure: false, multiline: true },
  { key: 'rfc1751', label: 'RFC1751 (Xcannes)',  placeholder: '12 mots RFC1751 de votre backup Xcannes', secure: false, multiline: true },
  { key: 'secret',  label: 'Secret Numbers',     placeholder: '123456 234567 345678 456789 567890 678901 789012 890123', secure: false, multiline: true },
];

export default function ImportScreen({ navigation }) {
  const [formatIndex, setFormatIndex] = useState(0);
  const [input, setInput] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);

  const currentFormat = FORMATS[formatIndex];

  /**
   * Restore wallet from input based on selected format.
   * Returns { address, seed } — seed is needed for Keychain storage.
   */
  function restoreWallet(value) {
    switch (currentFormat.key) {
      case 'seed': {
        if (!isValidSeed(value)) throw new Error('Seed invalide. Vérifiez le format sXXX.');
        const result = walletFromSeed(value);
        return { address: result.address, seed: value };
      }
      case 'bip39': {
        const words = value.trim().split(/\s+/);
        if (words.length !== 12 && words.length !== 24) {
          throw new Error('Le mnemonic BIP39 doit contenir 12 ou 24 mots.');
        }
        const result = walletFromMnemonic(value);
        // BIP39 wallets don't have a classic seed — store the mnemonic as secret
        return { address: result.address, seed: value.trim() };
      }
      case 'rfc1751': {
        const words = value.trim().split(/\s+/);
        if (words.length !== 12) {
          throw new Error('Le mnemonic RFC1751 doit contenir exactement 12 mots.');
        }
        const result = walletFromRFC1751Mnemonic(value);
        // walletFromRFC1751Mnemonic returns the derived seed
        return { address: result.address, seed: result.seed };
      }
      case 'secret': {
        const groups = value.trim().split(/\s+/);
        if (groups.length !== 8) {
          throw new Error('Les Secret Numbers doivent contenir 8 groupes de chiffres.');
        }
        const result = walletFromSecretNumbers(value);
        // Secret numbers: store the secret numbers as secret for later recovery
        return { address: result.address, seed: value.trim() };
      }
      default:
        throw new Error('Format non supporté.');
    }
  }

  const handleImport = async () => {
    const value = input.trim();
    if (!value) return;

    setLoading(true);
    try {
      setStatus('Restauration...');
      const { address, seed } = restoreWallet(value);

      setStatus('Configuration biométrie...');
      await createBiometricKey();

      setStatus('Sauvegarde sécurisée...');
      const saved = await saveSeedToKeychain(address, seed);
      if (!saved) {
        Alert.alert('Erreur', 'Impossible de sauvegarder.');
        setLoading(false);
        return;
      }

      await addWalletToList(address, null, currentFormat.key);
      setInput('');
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
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>Importer un wallet</Text>
        <Text style={styles.subtitle}>Choisissez le format puis entrez vos identifiants.</Text>

        {/* Format selector */}
        <View style={styles.formatRow}>
          {FORMATS.map((fmt, idx) => (
            <TouchableOpacity
              key={fmt.key}
              style={[styles.formatChip, idx === formatIndex && styles.formatChipActive]}
              onPress={() => { setFormatIndex(idx); setInput(''); setStatus(''); }}
            >
              <Text style={[styles.formatChipText, idx === formatIndex && styles.formatChipTextActive]}>
                {fmt.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <TextInput
          style={[styles.input, currentFormat.multiline && styles.inputMultiline]}
          value={input}
          onChangeText={setInput}
          placeholder={currentFormat.placeholder}
          placeholderTextColor="#555"
          autoCorrect={false}
          autoCapitalize="none"
          secureTextEntry={currentFormat.secure}
          multiline={currentFormat.multiline}
          numberOfLines={currentFormat.multiline ? 3 : 1}
          textAlignVertical={currentFormat.multiline ? 'top' : 'center'}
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
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0a0a' },
  content: {
    flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 40,
  },
  title: { fontSize: 22, fontWeight: '600', color: '#fff', marginBottom: 8 },
  subtitle: { fontSize: 15, color: '#a0a0a0', marginBottom: 16 },
  formatRow: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16,
  },
  formatChip: {
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20,
    backgroundColor: '#1a1a1a', borderWidth: 1, borderColor: '#2a2a2a',
  },
  formatChipActive: {
    backgroundColor: '#c9a84c', borderColor: '#c9a84c',
  },
  formatChipText: { fontSize: 13, color: '#a0a0a0', fontWeight: '500' },
  formatChipTextActive: { color: '#0a0a0a' },
  input: {
    backgroundColor: '#1a1a1a', borderWidth: 1, borderColor: '#2a2a2a',
    borderRadius: 12, padding: 16, color: '#fff', fontFamily: 'Menlo',
    fontSize: 16, marginBottom: 16,
  },
  inputMultiline: {
    minHeight: 80, textAlignVertical: 'top',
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
