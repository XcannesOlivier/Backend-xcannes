/**
 * Xcannes Wallet Native — Backup Screen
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

export default function BackupScreen({ navigation, route }) {
  const { seed, address } = route.params;
  const [confirmInput, setConfirmInput] = useState('');
  const last4 = seed.slice(-4);

  const handleConfirm = () => {
    if (confirmInput.trim() === last4) {
      navigation.replace('Unlock');
    } else {
      Alert.alert('Incorrect', 'Les 4 derniers caractères ne correspondent pas. Réessayez.');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>⚠️ Sauvegardez votre seed</Text>
        <Text style={styles.warning}>
          Notez ce seed dans un endroit sûr. C'est le seul moyen de récupérer
          votre wallet. Il ne sera plus jamais affiché.
        </Text>

        <View style={styles.seedBox}>
          <Text style={styles.seedText} selectable>{seed}</Text>
        </View>

        <View style={styles.infoBox}>
          <Text style={styles.infoLabel}>Adresse :</Text>
          <Text style={styles.infoValue} selectable>{address}</Text>
        </View>

        <Text style={styles.confirmLabel}>
          Tapez les 4 derniers caractères du seed pour confirmer :
        </Text>
        <TextInput
          style={styles.input}
          value={confirmInput}
          onChangeText={setConfirmInput}
          maxLength={4}
          autoCorrect={false}
          autoCapitalize="none"
          placeholder="####"
          placeholderTextColor="#555"
        />

        <TouchableOpacity style={styles.button} onPress={handleConfirm}>
          <Text style={styles.buttonText}>Confirmer la sauvegarde</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0a0a' },
  content: { padding: 20, paddingTop: 40 },
  title: { fontSize: 22, fontWeight: '600', color: '#fff', marginBottom: 12 },
  warning: {
    fontSize: 14, color: '#f59e0b', lineHeight: 22,
    padding: 12, backgroundColor: 'rgba(245,158,11,0.1)',
    borderWidth: 1, borderColor: 'rgba(245,158,11,0.3)', borderRadius: 12,
    marginBottom: 20,
  },
  seedBox: {
    backgroundColor: '#1a1a1a', borderWidth: 2, borderColor: '#c9a84c',
    borderStyle: 'dashed', borderRadius: 12, padding: 20, marginBottom: 16,
  },
  seedText: {
    fontFamily: 'Menlo', fontSize: 18, color: '#c9a84c', letterSpacing: 1,
  },
  infoBox: {
    backgroundColor: '#141414', borderRadius: 12, padding: 12, marginBottom: 20,
  },
  infoLabel: { fontSize: 14, fontWeight: '600', color: '#fff', marginBottom: 4 },
  infoValue: { fontFamily: 'Menlo', fontSize: 13, color: '#a0a0a0' },
  confirmLabel: { fontSize: 14, color: '#a0a0a0', marginBottom: 8 },
  input: {
    backgroundColor: '#1a1a1a', borderWidth: 1, borderColor: '#2a2a2a',
    borderRadius: 12, padding: 16, color: '#fff', fontFamily: 'Menlo',
    fontSize: 16, marginBottom: 16, textAlign: 'center',
  },
  button: {
    backgroundColor: '#c9a84c', paddingVertical: 16, borderRadius: 12,
    alignItems: 'center',
  },
  buttonText: { fontSize: 16, fontWeight: '600', color: '#0a0a0a' },
});
