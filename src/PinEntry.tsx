import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, Alert, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { verifyPin, checkAppLock, unlockWithBiometric, isPinEnabled, isSecretKeyEnabled, getLockoutInfo } from './security';
import { ThemeColors } from './ui';

interface PinEntryProps {
  T: ThemeColors;
  onUnlock: () => void;
  mode?: 'pin' | 'secret';
}

export function PinEntryScreen({ T, onUnlock, mode = 'pin' }: PinEntryProps) {
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [lockoutMs, setLockoutMs] = useState(0);
  const [showSecret, setShowSecret] = useState(false);
  const [secretInput, setSecretInput] = useState('');
  const [useBiometric, setUseBiometric] = useState(false);
  const [secretKeyEnabled, setSecretKeyEnabled] = useState(false);

  useEffect(() => {
    checkBiometricAvailability();
    checkLockout();
    checkSecretKeyEnabled();
    if (mode === 'secret') setShowSecret(true);
  }, [mode]);

  const checkBiometricAvailability = async () => {
    if (await isPinEnabled()) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const LocalAuthentication = require('expo-local-authentication');
        if (!LocalAuthentication) {
          setUseBiometric(false);
          return;
        }
        const hasHardware = await LocalAuthentication.hasHardwareAsync();
        const isEnrolled = await LocalAuthentication.isEnrolledAsync();
        setUseBiometric(hasHardware && isEnrolled);
      } catch {
        setUseBiometric(false);
      }
    }
  };

  const checkLockout = async () => {
    const { isLocked, remainingMs } = await getLockoutInfo();
    if (isLocked) setLockoutMs(remainingMs);
  };

  const checkSecretKeyEnabled = async () => {
    const enabled = await isSecretKeyEnabled();
    setSecretKeyEnabled(enabled);
  };

  const handleNumber = (num: string) => {
    if (input.length < 6) {
      setInput(input + num);
    }
  };

  const handleDelete = () => {
    setInput(input.slice(0, -1));
  };

  const handleSubmit = async () => {
    if (showSecret) {
      const { verifySecretKey } = await import('./security');
      const valid = await verifySecretKey(secretInput);
      if (valid) {
        onUnlock();
      } else {
        setError('Invalid secret key');
        setSecretInput('');
      }
    } else {
      const { success, lockoutMs: ms } = await verifyPin(input);
      if (success) {
        onUnlock();
      } else {
        setError(ms ? `Locked for ${Math.ceil(ms / 60000)} min` : 'Incorrect PIN');
        setInput('');
        if (ms) setLockoutMs(ms);
      }
    }
  };

  const handleBiometric = async () => {
    const success = await unlockWithBiometric();
    if (success) {
      onUnlock();
    } else {
      setError('Biometric failed. Use PIN.');
    }
  };

  const toggleMode = () => {
    setShowSecret(!showSecret);
    setError('');
    setInput('');
    setSecretInput('');
  };

  if (lockoutMs > 0) {
    const mins = Math.ceil(lockoutMs / 60000);
    return (
      <View style={{ flex: 1, padding: 20, justifyContent: 'center', alignItems: 'center', backgroundColor: T.bg }}>
        <Ionicons name="lock-closed-outline" size={60} color={T.red} />
        <Text style={{ color: T.text, fontSize: 20, fontWeight: '700', marginTop: 16 }}>App Locked</Text>
        <Text style={{ color: T.amber, fontSize: 14, marginTop: 8 }}>Try again in {mins} minute(s)</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, padding: 20, justifyContent: 'center', backgroundColor: T.bg }}>
      <View style={{ alignItems: 'center', marginBottom: 30 }}>
        <Ionicons name={showSecret ? 'key-outline' : 'lock-closed-outline'} size={50} color={T.accent} />
        <Text style={{ color: T.text, fontSize: 22, fontWeight: '700', marginTop: 12 }}>
          {showSecret ? 'Enter Secret Key' : 'Enter PIN'}
        </Text>
        <Text style={{ color: T.muted, fontSize: 13, marginTop: 4, textAlign: 'center' }}>
          {showSecret 
            ? 'Enter your secret key to unlock' 
            : 'Enter your 4-6 digit PIN to access BillBook'}
        </Text>
      </View>

      {error && (
        <View style={{ backgroundColor: T.red + '22', borderColor: T.red, borderWidth: 1, borderRadius: 8, padding: 12, marginBottom: 20 }}>
          <Text style={{ color: T.red, fontWeight: '700', textAlign: 'center' }}>{error}</Text>
        </View>
      )}

      {!showSecret ? (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 12, marginBottom: 20 }}>
          {[...input].map((_, i) => (
            <View key={i} style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: T.accent, backgroundColor: T.accent }} />
          ))}
          {[...Array(6 - input.length)].map((_, i) => (
            <View key={i} style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: T.border }} />
          ))}
        </View>
      ) : (
        <TextInput
          value={secretInput}
          onChangeText={setSecretInput}
          placeholder="Secret key"
          secureTextEntry
          style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 10, padding: 14, fontSize: 16, color: T.text, marginBottom: 20 }}
        />
      )}

      {!showSecret && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginBottom: 20 }}>
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
            <TouchableOpacity key={n} onPress={() => handleNumber(n)} activeOpacity={0.8} style={{ width: 70, height: 70, borderRadius: 35, backgroundColor: T.card, borderColor: T.border, borderWidth: 1, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: T.text, fontSize: 24, fontWeight: '700' }}>{n}</Text>
            </TouchableOpacity>
          ))}
          {useBiometric && (
            <TouchableOpacity onPress={handleBiometric} activeOpacity={0.8} style={{ width: 70, height: 70, borderRadius: 35, backgroundColor: T.accent + '26', borderColor: T.accent, borderWidth: 1, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="finger-print" size={28} color={T.accent} />
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={() => handleNumber('0')} activeOpacity={0.8} style={{ width: 70, height: 70, borderRadius: 35, backgroundColor: T.card, borderColor: T.border, borderWidth: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: T.text, fontSize: 24, fontWeight: '700' }}>0</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={handleDelete} activeOpacity={0.8} style={{ width: 70, height: 70, borderRadius: 35, backgroundColor: T.card, borderColor: T.border, borderWidth: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="backspace-outline" size={28} color={T.text} />
          </TouchableOpacity>
        </View>
      )}

      <TouchableOpacity onPress={handleSubmit} activeOpacity={0.8} style={{ backgroundColor: T.accent, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginBottom: 16 }}>
        <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '700' }}>Unlock</Text>
      </TouchableOpacity>

      {!showSecret && secretKeyEnabled && (
        <TouchableOpacity onPress={toggleMode} activeOpacity={0.8} style={{ alignItems: 'center' }}>
          <Text style={{ color: T.muted, fontSize: 13 }}>Use secret key instead</Text>
        </TouchableOpacity>
      )}

      {showSecret && (
        <TouchableOpacity onPress={toggleMode} activeOpacity={0.8} style={{ alignItems: 'center' }}>
          <Text style={{ color: T.muted, fontSize: 13 }}>Use PIN instead</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}