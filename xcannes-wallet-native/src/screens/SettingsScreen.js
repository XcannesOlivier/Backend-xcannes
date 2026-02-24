/**
 * Xcannes Wallet Native — Settings Screen
 *
 * - Relay URL configuration
 * - Wallet management (list, delete)
 * - App info
 */

import React, { useEffect, useState } from 'react';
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

import { getSettings, saveSettings } from '../services/settingsService';
import { getWalletList, removeWalletFromList, deleteSeedFromKeychain } from '../services/keychainService';
import { deleteBiometricKey } from '../services/biometricService';
import { setRelayUrl, pingRelay } from '../services/relayService';

export default function SettingsScreen({ navigation }) {
  const [relayUrl, setRelayUrlState] = useState('');
  const [wallets, setWallets] = useState([]);
  const [testResult, setTestResult] = useState(null);

  useEffect(() => {
    loadAll();
  }, []);

  const loadAll = async () => {
    const settings = await getSettings();
    setRelayUrlState(settings.relayUrl || '');
    const list = await getWalletList();
    setWallets(list);
  };

  // --- Relay URL ---
  const handleSaveRelay = async () => {
    const url = relayUrl.trim().replace(/\/$/, '');
    if (!url) {
      Alert.alert('Erreur', 'L\'URL ne peut pas être vide.');
      return;
    }
    await saveSettings({ relayUrl: url });
    setRelayUrl(url);
    Alert.alert('Sauvegardé', 'URL du serveur relay mise à jour.');
  };

  const handleTestRelay = async () => {
    setTestResult(null);
    const url = relayUrl.trim().replace(/\/$/, '');
    setRelayUrl(url);
    const ok = await pingRelay();
    setTestResult(ok ? 'ok' : 'fail');
  };

  // --- Wallet management ---
  const handleDeleteWallet = (address) => {
    const short = `${address.slice(0, 8)}...${address.slice(-6)}`;
    Alert.alert(
      'Supprimer le wallet ?',
      `${short}\n\nCette action est irréversible. Assurez-vous d'avoir sauvegardé votre seed.`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteSeedFromKeychain(address);
              await removeWalletFromList(address);
              const updatedList = await getWalletList();
              setWallets(updatedList);
              Alert.alert('Supprimé', `Wallet ${short} supprimé.`);

              // If no wallets left, go back to Welcome
              if (updatedList.length === 0) {
                await deleteBiometricKey();
                navigation.replace('Welcome');
              }
            } catch (error) {
              Alert.alert('Erreur', error.message);
            }
          },
        },
      ]
    );
  };

  const shortAddr = (addr) => `${addr.slice(0, 8)}...${addr.slice(-6)}`;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      <ScrollView contentContainerStyle={styles.content}>

        {/* Header */}
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backLink}>
          <Text style={styles.backText}>← Retour</Text>
        </TouchableOpacity>

        <Text style={styles.title}>Paramètres</Text>

        {/* Relay URL section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Serveur relay</Text>
          <Text style={styles.sectionDesc}>
            URL du serveur Xcannes pour la communication wallet ↔ desktop.
          </Text>
          <TextInput
            style={styles.input}
            value={relayUrl}
            onChangeText={setRelayUrlState}
            placeholder="https://api.xcannes.com"
            placeholderTextColor="#555"
            autoCorrect={false}
            autoCapitalize="none"
            keyboardType="url"
          />
          <View style={styles.buttonRow}>
            <TouchableOpacity style={styles.btnPrimary} onPress={handleSaveRelay}>
              <Text style={styles.btnPrimaryText}>Sauvegarder</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.btnSecondary} onPress={handleTestRelay}>
              <Text style={styles.btnSecondaryText}>Tester</Text>
            </TouchableOpacity>
          </View>
          {testResult === 'ok' && <Text style={styles.testOk}>✓ Connexion OK</Text>}
          {testResult === 'fail' && <Text style={styles.testFail}>✗ Connexion échouée</Text>}
        </View>

        {/* Wallet management section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Wallets ({wallets.length})</Text>
          {wallets.length === 0 && (
            <Text style={styles.sectionDesc}>Aucun wallet enregistré.</Text>
          )}
          {wallets.map((w) => (
            <View key={w.address} style={styles.walletRow}>
              <View style={styles.walletInfo}>
                <Text style={styles.walletAddr}>{shortAddr(w.address)}</Text>
                {w.label && <Text style={styles.walletLabel}>{w.label}</Text>}
                {w.createdAt && (
                  <Text style={styles.walletDate}>
                    {new Date(w.createdAt).toLocaleDateString('fr-FR')}
                  </Text>
                )}
              </View>
              <TouchableOpacity
                style={styles.deleteBtn}
                onPress={() => handleDeleteWallet(w.address)}
              >
                <Text style={styles.deleteBtnText}>Supprimer</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>

        {/* App info */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>À propos</Text>
          <Text style={styles.sectionDesc}>Xcannes Wallet v1.0.0</Text>
          <Text style={styles.sectionDesc}>Non-custodial XRPL wallet</Text>
          <Text style={styles.sectionDesc}>Seed protégé par Secure Enclave / Keystore</Text>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0a0a' },
  content: { padding: 20, paddingTop: 12 },
  backLink: { marginBottom: 8 },
  backText: { fontSize: 14, color: '#a0a0a0' },
  title: { fontSize: 24, fontWeight: '700', color: '#fff', marginBottom: 24 },
  section: {
    backgroundColor: '#141414', borderRadius: 16, padding: 16, marginBottom: 16,
    borderWidth: 1, borderColor: '#1e1e1e',
  },
  sectionTitle: { fontSize: 16, fontWeight: '600', color: '#fff', marginBottom: 6 },
  sectionDesc: { fontSize: 13, color: '#a0a0a0', lineHeight: 18, marginBottom: 4 },
  input: {
    backgroundColor: '#1a1a1a', borderWidth: 1, borderColor: '#2a2a2a',
    borderRadius: 12, padding: 14, color: '#fff', fontFamily: 'Menlo',
    fontSize: 14, marginTop: 8, marginBottom: 12,
  },
  buttonRow: { flexDirection: 'row', gap: 8 },
  btnPrimary: {
    flex: 1, backgroundColor: '#c9a84c', paddingVertical: 12, borderRadius: 10,
    alignItems: 'center',
  },
  btnPrimaryText: { fontSize: 14, fontWeight: '600', color: '#0a0a0a' },
  btnSecondary: {
    flex: 1, backgroundColor: '#1a1a1a', paddingVertical: 12, borderRadius: 10,
    alignItems: 'center', borderWidth: 1, borderColor: '#2a2a2a',
  },
  btnSecondaryText: { fontSize: 14, fontWeight: '600', color: '#fff' },
  testOk: { marginTop: 8, fontSize: 13, color: '#22c55e' },
  testFail: { marginTop: 8, fontSize: 13, color: '#ef4444' },
  walletRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#1e1e1e',
  },
  walletInfo: { flex: 1 },
  walletAddr: { fontFamily: 'Menlo', fontSize: 13, color: '#fff' },
  walletLabel: { fontSize: 12, color: '#c9a84c', marginTop: 2 },
  walletDate: { fontSize: 11, color: '#666', marginTop: 2 },
  deleteBtn: {
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8,
    backgroundColor: 'rgba(239,68,68,0.15)', borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.3)',
  },
  deleteBtnText: { fontSize: 12, color: '#ef4444', fontWeight: '600' },
});
