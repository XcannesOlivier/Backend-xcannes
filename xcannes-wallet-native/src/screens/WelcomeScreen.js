/**
 * Xcannes Wallet Native — Welcome Screen
 */

import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
} from 'react-native';

export default function WelcomeScreen({ navigation }) {
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      <View style={styles.content}>
        <View style={styles.logo}>
          <Text style={styles.logoText}>X</Text>
        </View>
        <Text style={styles.title}>Xcannes Wallet</Text>
        <Text style={styles.subtitle}>Votre wallet XRPL sécurisé par Face ID</Text>

        <View style={styles.buttonGroup}>
          <TouchableOpacity
            style={styles.btnPrimary}
            onPress={() => navigation.navigate('CreateWallet')}
          >
            <Text style={styles.btnPrimaryText}>Créer un wallet</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.btnSecondary}
            onPress={() => navigation.navigate('Import')}
          >
            <Text style={styles.btnSecondaryText}>Importer un wallet existant</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.notice}>
          🔒 Votre seed est chiffré et stocké uniquement sur cet appareil.{'\n'}
          Aucune donnée sensible n'est envoyée à Xcannes.
        </Text>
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
  logo: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: '#c9a84c', justifyContent: 'center', alignItems: 'center',
    marginBottom: 20,
  },
  logoText: { fontSize: 32, fontWeight: '700', color: '#0a0a0a' },
  title: { fontSize: 28, fontWeight: '700', color: '#fff', marginBottom: 8 },
  subtitle: { fontSize: 15, color: '#a0a0a0', marginBottom: 32 },
  buttonGroup: { width: '100%', maxWidth: 300, gap: 12 },
  btnPrimary: {
    backgroundColor: '#c9a84c', paddingVertical: 16, borderRadius: 12,
    alignItems: 'center',
  },
  btnPrimaryText: { fontSize: 16, fontWeight: '600', color: '#0a0a0a' },
  btnSecondary: {
    backgroundColor: '#1a1a1a', paddingVertical: 16, borderRadius: 12,
    alignItems: 'center', borderWidth: 1, borderColor: '#2a2a2a',
  },
  btnSecondaryText: { fontSize: 16, fontWeight: '600', color: '#fff' },
  notice: {
    fontSize: 12, color: '#a0a0a0', textAlign: 'center', lineHeight: 18,
    marginTop: 24, padding: 12, backgroundColor: '#141414', borderRadius: 12,
  },
});
