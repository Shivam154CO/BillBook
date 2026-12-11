import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, Alert, Image, TouchableOpacity } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { defaultSettings, emptyData, getFollowUpItems, inr, num, todayISO, uid, loadData, saveData, followUpAttentionCount, normalizeMobile } from './store';
import { buildReminders, cancelFollowUpReminders, requestNotificationPermission, scheduleFollowUpReminders } from './notifications';
import { shareTextFile } from './pdf';
import { Btn, Field, Chips, Row, ThemeColors } from './ui';
import { AppData, Settings as SettingsType, ScreenName } from './types';
import { setPin, disablePin, setSecretKey, isPinEnabled, isSecretKeyEnabled, isBiometricEnabled } from './security';

interface SettingsProps {
  data: AppData;
  updateData: (mutator: (draft: AppData) => void) => void;
  T: ThemeColors;
  go: (name: ScreenName, params?: Record<string, unknown>) => void;
  setThemeMode: (mode: 'light' | 'dark') => void;
}

export default function Settings({ data, updateData, T, go, setThemeMode }: SettingsProps) {
  const s = data.settings;
  const [form, setForm] = useState<SettingsType>({ ...s });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [secretKeyEnabled, setSecretKeyEnabled] = useState(false);

  useEffect(() => {
    checkBiometricAvailability();
    checkSecretKeyEnabled();
  }, []);

  const checkBiometricAvailability = async () => {
    try {
      const { isBiometricEnabled } = await import('./security');
      const enabled = await isBiometricEnabled();
      setBiometricAvailable(enabled);
    } catch {
      setBiometricAvailable(false);
    }
  };

  const checkSecretKeyEnabled = async () => {
    try {
      const { isSecretKeyEnabled } = await import('./security');
      const enabled = await isSecretKeyEnabled();
      setSecretKeyEnabled(enabled);
    } catch {
      setSecretKeyEnabled(false);
    }
  };

  const set = (k: keyof SettingsType, v: string | number) => setForm((f) => ({ ...f, [k]: v }));
  const dirty = JSON.stringify(form) !== JSON.stringify(s);

  const save = () => {
    updateData((d) => { d.settings = { ...d.settings, ...form }; });
    setMsg('Settings saved.');
  };

  const pickLogo = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert('Permission needed', 'Allow photo access to choose a business logo.');
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, quality: 0.5, base64: true });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    if (a.base64) {
      const logoBase64 = a.base64;
      set('logoBase64', logoBase64);
      // Auto-save logo immediately so it persists across tabs/app restarts
      updateData((d) => { d.settings.logoBase64 = logoBase64; });
      setMsg('Logo saved.');
    } else {
      Alert.alert('Could not read image', 'Please pick a JPG/PNG logo.');
    }
  };

  const removeLogo = () => { 
    set('logoBase64', ''); 
    updateData((d) => { d.settings.logoBase64 = ''; });
    setMsg('Logo removed.'); 
  };

  const enableNotifications = async () => {
    setMsg('');
    const perm = await requestNotificationPermission();
    if (!perm.granted) {
      Alert.alert('Notifications not enabled', 'Allow Notifications for My BillBook in phone Settings, then try again. In-app Follow-ups (bell tab) always work.');
      return;
    }
    updateData((d) => { d.settings.notificationsEnabled = true; });
    const n = await scheduleFollowUpReminders(buildReminders(getFollowUpItems(data.invoices)));
    setMsg(`Follow-up reminders ON — ${n} scheduled at 10:00 AM on their dates.`);
  };

  const disableNotifications = async () => {
    await cancelFollowUpReminders();
    updateData((d) => { d.settings.notificationsEnabled = false; });
    setMsg('Device follow-up reminders turned OFF. The in-app Follow-ups list still works.');
  };

  const setNewPin = async () => {
    Alert.prompt('Set PIN', 'Enter a 4-6 digit PIN', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Next',
        onPress: (pin) => {
          if (!pin || pin.length < 4 || pin.length > 6 || !/^\d+$/.test(pin)) {
            Alert.alert('Invalid PIN', 'PIN must be 4-6 digits');
            return;
          }
          Alert.prompt('Confirm PIN', 'Enter PIN again to confirm', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Set PIN',
              onPress: async (confirmPin) => {
                if (confirmPin !== pin) {
                  Alert.alert('Mismatch', 'PINs do not match');
                  return;
                }
                await setPin(pin);
                updateData((d) => { d.settings.securityPinEnabled = true; });
                setMsg('PIN set successfully. App will lock on next launch.');
              },
            },
          ], 'secure-text');
        },
      },
    ], 'secure-text');
  };

  const changePin = async () => {
    Alert.prompt('Change PIN', 'Enter current PIN', [
      { text: 'Cancel', style: 'cancel' },
          {
            text: 'Verify',
            onPress: async (currentPin) => {
              if (!currentPin) return;
              const { verifyPin } = await import('./security');
              const valid = await verifyPin(currentPin);
              if (!valid) {
                Alert.alert('Incorrect', 'Current PIN is incorrect');
                return;
              }
          Alert.prompt('New PIN', 'Enter new 4-6 digit PIN', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Next',
              onPress: (newPin) => {
                if (!newPin || newPin.length < 4 || newPin.length > 6 || !/^\d+$/.test(newPin)) {
                  Alert.alert('Invalid PIN', 'PIN must be 4-6 digits');
                  return;
                }
                Alert.prompt('Confirm New PIN', 'Enter new PIN again', [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Change',
                    onPress: async (confirmPin) => {
                      if (confirmPin !== newPin) {
                        Alert.alert('Mismatch', 'PINs do not match');
                        return;
                      }
                      await setPin(newPin);
                      setMsg('PIN changed successfully.');
                    },
                  },
                ], 'secure-text');
              },
            },
          ], 'secure-text');
        },
      },
    ], 'secure-text');
  };

  const confirmDisablePin = () => {
    Alert.alert('Disable PIN Lock?', 'App will no longer require PIN to open. Secret key will also be disabled.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Disable',
        style: 'destructive',
        onPress: async () => {
          await disablePin();
          updateData((d) => { d.settings.securityPinEnabled = false; d.settings.secretKeyEnabled = false; });
          setMsg('PIN lock disabled.');
        },
      },
    ]);
  };

  const setNewSecretKey = async () => {
    Alert.prompt('Set Secret Key', 'Enter a memorable phrase or word', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Next',
        onPress: (secret) => {
          if (!secret || secret.length < 4) {
            Alert.alert('Too short', 'Secret key must be at least 4 characters');
            return;
          }
          Alert.prompt('Confirm Secret Key', 'Enter secret key again', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Set',
              onPress: async (confirmSecret) => {
                if (confirmSecret !== secret) {
                  Alert.alert('Mismatch', 'Secret keys do not match');
                  return;
                }
                await setSecretKey(secret);
                updateData((d) => { d.settings.secretKeyEnabled = true; });
                setMsg('Secret key set successfully.');
              },
            },
          ], 'secure-text');
        },
      },
    ], 'secure-text');
  };

  const changeSecretKey = async () => {
    Alert.prompt('Change Secret Key', 'Enter current secret key', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Verify',
        onPress: async (currentSecret) => {
          if (!currentSecret) return;
          const { verifySecretKey } = await import('./security');
          const valid = await verifySecretKey(currentSecret);
          if (!valid) {
            Alert.alert('Incorrect', 'Current secret key is incorrect');
            return;
          }
          Alert.prompt('New Secret Key', 'Enter new secret key', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Next',
              onPress: (newSecret) => {
                if (!newSecret || newSecret.length < 4) {
                  Alert.alert('Too short', 'Secret key must be at least 4 characters');
                  return;
                }
                Alert.prompt('Confirm New Secret Key', 'Enter new secret key again', [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Change',
                    onPress: async (confirmSecret) => {
                      if (confirmSecret !== newSecret) {
                        Alert.alert('Mismatch', 'Secret keys do not match');
                        return;
                      }
                      await setSecretKey(newSecret);
                      setMsg('Secret key changed successfully.');
                    },
                  },
                ], 'secure-text');
              },
            },
          ], 'secure-text');
        },
      },
    ], 'secure-text');
  };

  const backup = async () => {
    setBusy(true);
    setMsg('');
    try {
      const json = JSON.stringify(data, null, 2);
      const d = new Date().toISOString().slice(0, 10);
      await shareTextFile(`mybillbook-backup-${d}.json`, json, 'application/json');
      setMsg('Backup file ready — save it to Drive/Files/WhatsApp to keep it safe.');
    } catch (e) {
      setMsg(`Backup failed: ${e instanceof Error ? e.message : String(e)}`);
    }
    setBusy(false);
  };

  const restore = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: 'application/json', copyToCacheDirectory: true });
      if (res.canceled || !res.assets?.[0]) return;
      const text = await FileSystem.readAsStringAsync(res.assets[0].uri);
      const parsed = JSON.parse(text);
      if (!parsed || !Array.isArray(parsed.invoices) || !parsed.settings) throw new Error('This is not a My BillBook backup file.');
      Alert.alert('Restore backup?', 'This will replace ALL current data with the backup file. Continue?', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore',
          style: 'destructive',
          onPress: () => {
            updateData((d) => {
              const base = emptyData();
              d.settings = { ...base.settings, ...parsed.settings };
              d.customers = parsed.customers || [];
              d.products = parsed.products || [];
              d.invoices = parsed.invoices || [];
            });
            setTimeout(() => { setForm({ ...defaultSettings(), ...parsed.settings }); setMsg('Backup restored.'); go('home', {}); }, 80);
          },
        },
      ]);
    } catch (e) {
      Alert.alert('Restore failed', `Could not read that file: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const reset = () => {
    Alert.alert('Reset application data?', 'All invoices, customers, services and settings will be permanently deleted. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reset Everything',
        style: 'destructive',
        onPress: () =>
          Alert.alert('Are you sure?', 'This is irreversible. Tap Reset to erase all data.', [
            { text: 'Keep my data', style: 'cancel' },
            {
              text: 'Reset',
              style: 'destructive',
              onPress: () => {
                updateData((d) => { const e = emptyData(); d.settings = e.settings; d.customers = []; d.products = []; d.invoices = []; });
                setTimeout(() => { setForm(defaultSettings()); setMsg('All data erased.'); go('home', {}); }, 80);
              },
            },
          ]),
      },
    ]);
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      <Text style={{ color: T.text, fontSize: 24, fontWeight: '800' }}>Settings</Text>
      <Text style={{ color: T.muted, marginBottom: 14 }}>Business profile, theme & backup</Text>
      {msg && (
        <View style={{ backgroundColor: T.green + '22', borderColor: T.green, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 }}>
          <Text style={{ color: T.text }}>{msg}</Text>
        </View>
      )}

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 }}>
        <Text style={{ color: T.text, fontWeight: '800', marginBottom: 10 }}>Business Profile</Text>
        <View style={{ alignItems: 'center', marginBottom: 12 }}>
          {form.logoBase64 ? (
            <Image source={{ uri: `data:image/jpeg;base64,${form.logoBase64}` }} style={{ width: 110, height: 80, borderRadius: 12, resizeMode: 'contain' }} />
          ) : (
            <View style={{ width: 110, height: 80, borderRadius: 12, borderWidth: 1, borderColor: T.border, backgroundColor: T.card2, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: T.muted, fontSize: 12 }}>No logo</Text>
            </View>
          )}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
            <Btn title="Choose Logo" T={T} variant="outline" onPress={pickLogo} style={{ paddingHorizontal: 16 }} />
            {form.logoBase64 && <Btn title="Remove" variant="danger" T={T} onPress={removeLogo} style={{ paddingHorizontal: 16 }} />}
          </View>
        </View>
        <Field label="Business Name" value={form.businessName} onChangeText={(v) => set('businessName', v)} T={T} />
        <Field label="Address" value={form.address} onChangeText={(v) => set('address', v)} T={T} multiline />
        <Field label="Mobile" value={form.mobile} onChangeText={(v) => set('mobile', v)} T={T} keyboardType="phone-pad" />
      </View>

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 }}>
        <Text style={{ color: T.text, fontWeight: '800', marginBottom: 10 }}>Appearance</Text>
        <Chips
          options={[{ label: 'Dark', value: 'dark' }, { label: 'Light', value: 'light' }]}
          selected={form.theme || 'dark'}
          onSelect={(v: string | number) => { set('theme', String(v)); setThemeMode(String(v) as 'light' | 'dark'); }}
          T={T}
        />
      </View>

      <Btn title={dirty ? 'Save Settings' : 'Settings Saved'} T={T} onPress={save} style={{ paddingVertical: 14, marginBottom: 16 }} />

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 }}>
        <Text style={{ color: T.text, fontWeight: '800', marginBottom: 4 }}>Follow-up Notifications</Text>
        <Row label="Device reminders" value={s.notificationsEnabled ? 'ON' : 'OFF'} T={T} bold color={s.notificationsEnabled ? T.green : T.muted} />
        <Btn title={s.notificationsEnabled ? 'Reschedule Reminders' : 'Enable Reminders'} T={T} onPress={enableNotifications} style={{ marginTop: 8 }} />
        {s.notificationsEnabled && <Btn title="Turn OFF Device Reminders" variant="outline" T={T} onPress={disableNotifications} style={{ marginTop: 8 }} />}
        <Btn title="Open Follow-ups" variant="ghost" T={T} onPress={() => go('followups', {})} style={{ marginTop: 4 }} />
      </View>

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 }}>
        <Text style={{ color: T.text, fontWeight: '800', marginBottom: 4 }}>App Lock & Security</Text>
        {s.securityPinEnabled ? (
          <>
            <Row label="PIN Lock" value="Enabled" T={T} bold color={T.green} />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
              <Btn title="Change PIN" variant="outline" T={T} onPress={changePin} style={{ flex: 1, minWidth: 140 }} />
              <Btn title="Disable PIN" variant="danger" T={T} onPress={confirmDisablePin} style={{ flex: 1, minWidth: 140 }} />
            </View>
            {biometricAvailable && (
              <Row label="Fingerprint/Face ID" value="Available" T={T} color={T.accent} />
            )}
          </>
        ) : (
          <>
            <Row label="PIN Lock" value="Disabled" T={T} color={T.muted} />
            <Btn title="Set PIN" T={T} onPress={setNewPin} style={{ marginTop: 8 }} />
          </>
        )}
        {secretKeyEnabled ? (
          <>
            <View style={{ marginTop: 12 }}>
              <Row label="Secret Key" value="Enabled" T={T} bold color={T.amber} />
            </View>
            <Btn title="Change Secret Key" variant="outline" T={T} onPress={changeSecretKey} style={{ marginTop: 8 }} />
          </>
        ) : (
          <>
            <View style={{ marginTop: 12 }}>
              <Row label="Secret Key" value="Disabled" T={T} color={T.muted} />
            </View>
            <Btn title="Set Secret Key" variant="outline" T={T} onPress={setNewSecretKey} style={{ marginTop: 8 }} />
          </>
        )}
        <Text style={{ color: T.muted, fontSize: 11, marginTop: 8 }}>Secret key provides an alternative unlock method. Use a memorable phrase.</Text>
      </View>

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 }}>
        <Text style={{ color: T.text, fontWeight: '800', marginBottom: 4 }}>Data Safety</Text>
        <Row label="Invoices" value={String(data.invoices.length)} T={T} />
        <Row label="Customers" value={String(data.customers.length)} T={T} />
        <Row label="Services" value={String(data.products.length)} T={T} />
        <Btn title={busy ? 'Preparing...' : 'Backup Database'} T={T} variant="blue" disabled={busy} onPress={backup} style={{ marginTop: 10 }} />
        <Btn title="Restore from Backup" T={T} variant="outline" onPress={restore} style={{ marginTop: 10 }} />
      </View>

      <Btn title="Reports & Analytics" variant="outline" T={T} onPress={() => go('reports', {})} style={{ marginBottom: 12 }} />
      <TouchableOpacity onPress={reset} style={{ borderWidth: 1, borderColor: T.red, borderRadius: 12, padding: 14, alignItems: 'center' }}>
        <Text style={{ color: T.red, fontWeight: '800' }}>Reset Application Data</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}