import React, { useState } from 'react';
import { View, Text, ScrollView, Alert, Image, TouchableOpacity } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { defaultSettings, emptyData, getFollowUpItems } from './store';
import { buildReminders, cancelFollowUpReminders, requestNotificationPermission, scheduleFollowUpReminders } from './notifications';
import { shareTextFile } from './pdf';
import { Btn, Field, Chips, Row, ThemeColors } from './ui';
import { AppData, Settings as SettingsType, ScreenName } from './types';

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
      set('logoBase64', a.base64);
      setMsg('Logo selected \u2014 press Save Settings to keep it.');
    } else {
      Alert.alert('Could not read image', 'Please pick a JPG/PNG logo.');
    }
  };

  const removeLogo = () => { set('logoBase64', ''); setMsg('Logo removed \u2014 press Save Settings.'); };

  const enableNotifications = async () => {
    setMsg('');
    const perm = await requestNotificationPermission();
    if (!perm.granted) {
      Alert.alert('Notifications not enabled', 'Allow Notifications for My BillBook in phone Settings, then try again. In-app Follow-ups (bell tab) always work.');
      return;
    }
    updateData((d) => { d.settings.notificationsEnabled = true; });
    const n = await scheduleFollowUpReminders(buildReminders(getFollowUpItems(data.invoices)));
    setMsg(`Follow-up reminders ON \u2014 ${n} scheduled at 10:00 AM on their dates.`);
  };

  const disableNotifications = async () => {
    await cancelFollowUpReminders();
    updateData((d) => { d.settings.notificationsEnabled = false; });
    setMsg('Device follow-up reminders turned OFF. The in-app Follow-ups list still works.');
  };

  const backup = async () => {
    setBusy(true);
    setMsg('');
    try {
      const json = JSON.stringify(data, null, 2);
      const d = new Date().toISOString().slice(0, 10);
      await shareTextFile(`mybillbook-backup-${d}.json`, json, 'application/json');
      setMsg('Backup file ready \u2014 save it to Drive/Files/WhatsApp to keep it safe.');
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
        <Field label="Business Name" value={form.businessName} onChangeText={(v) => set('businessName', v)} T={T} placeholder="e.g. Sharma Traders" />
        <Field label="Address" value={form.address} onChangeText={(v) => set('address', v)} T={T} placeholder="Shop address" multiline />
        <Field label="Mobile" value={form.mobile} onChangeText={(v) => set('mobile', v)} T={T} keyboardType="phone-pad" placeholder="98765 43210" />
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
        <Text style={{ color: T.muted, fontSize: 12, marginBottom: 10 }}>
          Reminds you at 10:00 AM on the follow-up date for pending money and future-work discussions. Set dates from the Follow-ups tab or any invoice.
        </Text>
        <Row label="Device reminders" value={s.notificationsEnabled ? 'ON' : 'OFF'} T={T} bold color={s.notificationsEnabled ? T.green : T.muted} />
        <Btn title={s.notificationsEnabled ? 'Reschedule Reminders' : 'Enable Reminders'} T={T} onPress={enableNotifications} style={{ marginTop: 8 }} />
        {s.notificationsEnabled && <Btn title="Turn OFF Device Reminders" variant="outline" T={T} onPress={disableNotifications} style={{ marginTop: 8 }} />}
        <Btn title="Open Follow-ups" variant="ghost" T={T} onPress={() => go('followups', {})} style={{ marginTop: 4 }} />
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