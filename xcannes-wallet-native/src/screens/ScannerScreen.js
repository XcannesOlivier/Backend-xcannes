/**
 * Xcannes Wallet Native — Scanner Screen
 *
 * QR code scanner for connect and sign flows.
 * Uses react-native-camera for QR scanning.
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
} from 'react-native';
import QRCodeScanner from 'react-native-qrcode-scanner';

import { walletFromSeed, signTransaction } from '../services/walletService';
import { getSeedFromKeychain } from '../services/keychainService';
import { fetchChallenge, submitConnect, submitTransaction } from '../services/relayService';
import { promptBiometric } from '../services/biometricService';

export default function ScannerScreen({ navigation, route }) {
  const { address } = route.params;
  const [status, setStatus] = useState('Scannez le QR code');
  const [processing, setProcessing] = useState(false);
  const scannerRef = useRef(null);

  const handleQRRead = useCallback(async (e) => {
    if (processing) return;
    setProcessing(true);

    try {
      const rawData = e.data;

      // Parse QR data
      let challengeData;
      try {
        challengeData = JSON.parse(rawData);
      } catch {
        setStatus('QR code non reconnu');
        setTimeout(() => {
          setProcessing(false);
          setStatus('Scannez le QR code');
          scannerRef.current?.reactivate();
        }, 2000);
        return;
      }

      if (!challengeData.challengeId || !challengeData.type) {
        setStatus('QR code invalide');
        setTimeout(() => {
          setProcessing(false);
          scannerRef.current?.reactivate();
        }, 2000);
        return;
      }

      // Fetch challenge from relay
      setStatus('Récupération de la demande...');
      const challenge = await fetchChallenge(challengeData.challengeId);

      if (challenge.type === 'connect') {
        // Connect flow — no transaction to sign
        setStatus('Connexion en cours...');

        // Get seed from Keychain (triggers Face ID / Touch ID)
        const seed = await getSeedFromKeychain(address);
        if (!seed) {
          setStatus('Authentification annulée');
          setProcessing(false);
          setTimeout(() => scannerRef.current?.reactivate(), 2000);
          return;
        }

        const { wallet, publicKey } = walletFromSeed(seed);

        await submitConnect(challengeData.challengeId, {
          address,
          publicKey,
          signature: '',
        });

        Alert.alert('Connecté ✓', `Wallet ${address.slice(0, 8)}... relié à Xcannes.`);
      } else if (challenge.type === 'sign') {
        // Sign flow — sign transaction and submit
        const txType = challenge.txjson?.TransactionType || 'Transaction';
        setStatus(`Demande de signature: ${txType}`);

        // Require biometric for signing
        const bioResult = await promptBiometric(`Signer ${txType} ?`);
        if (!bioResult.success) {
          setStatus('Signature annulée');
          setProcessing(false);
          setTimeout(() => scannerRef.current?.reactivate(), 2000);
          return;
        }

        // Get seed from Keychain (triggers Face ID / Touch ID again — double confirmation)
        const seed = await getSeedFromKeychain(address);
        if (!seed) {
          setStatus('Authentification annulée');
          setProcessing(false);
          setTimeout(() => scannerRef.current?.reactivate(), 2000);
          return;
        }

        setStatus('Signature en cours...');
        const { wallet } = walletFromSeed(seed);
        const { tx_blob, hash } = signTransaction(wallet, challenge.txjson);

        setStatus('Envoi de la transaction...');
        const result = await submitTransaction(challengeData.challengeId, {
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
      setProcessing(false);
      setStatus('Scannez le QR code');
      setTimeout(() => scannerRef.current?.reactivate(), 1000);
    }
  }, [address, processing]);

  const handleLock = () => {
    navigation.replace('Unlock');
  };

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

      <QRCodeScanner
        ref={scannerRef}
        onRead={handleQRRead}
        reactivate={false}
        showMarker={true}
        cameraStyle={styles.camera}
        markerStyle={styles.marker}
        containerStyle={styles.scannerContainer}
      />

      <View style={styles.footer}>
        <Text style={styles.status}>{status}</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a0a0a',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  addressChip: {
    fontFamily: 'Menlo',
    fontSize: 12,
    color: '#a0a0a0',
    backgroundColor: '#1a1a1a',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#2a2a2a',
    overflow: 'hidden',
  },
  lockButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1a1a1a',
    borderWidth: 1,
    borderColor: '#2a2a2a',
    justifyContent: 'center',
    alignItems: 'center',
  },
  lockIcon: {
    fontSize: 18,
  },
  scannerContainer: {
    flex: 1,
  },
  camera: {
    flex: 1,
  },
  marker: {
    borderColor: '#c9a84c',
    borderRadius: 24,
  },
  footer: {
    padding: 16,
    alignItems: 'center',
  },
  status: {
    color: '#a0a0a0',
    fontSize: 14,
  },
});
