import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { calcInvoice, fmtDate, inr, todayISO, addDaysISO, uid, serviceNameOf, getFollowUpItems, normalizeMobile, parseISODate } from './store';
import { buildReminders, requestNotificationPermission, scheduleFollowUpReminders } from './notifications';
import { Btn, Field, Chips, ScreenHeader, Empty, ThemeColors } from './ui';
import { AppData, Invoice, ScreenName, FollowUpItem } from './types';

/** Date + discussion-note editor with quick date chips. Shared by Follow-ups and Invoice view. */
export function FollowUpEditor({
  T,
  date,
  setDate,
  note,
  setNote,
  onSave,
  onCancel,
  saveTitle = 'Save Reminder',
}: {
  T: ThemeColors;
  date: string;
  setDate: (v: string) => void;
  note: string;
  setNote: (v: string) => void;
  onSave: () => void;
  onCancel: () => void;
  saveTitle?: string;
}) {
  const quick = (label: string) => {
    const today = todayISO();
    if (label === 'Today') setDate(today);
    else if (label === 'Tomorrow') setDate(addDaysISO(today, 1));
    else if (label === 'In 3 days') setDate(addDaysISO(today, 3));
    else if (label === 'In 7 days') setDate(addDaysISO(today, 7));
  };
  const quickLabel = (() => {
    const today = todayISO();
    if (date === today) return 'Today';
    if (date === addDaysISO(today, 1)) return 'Tomorrow';
    if (date === addDaysISO(today, 3)) return 'In 3 days';
    if (date === addDaysISO(today, 7)) return 'In 7 days';
    return '';
  })();
  return (
    <View style={{ marginTop: 12, backgroundColor: T.card2, borderColor: T.border, borderWidth: 1, borderRadius: 12, padding: 12 }}>
      <Text style={{ color: T.muted, fontSize: 11, fontWeight: '600', marginBottom: 5 }}>REMIND ME ON</Text>
      <Chips options={['Today', 'Tomorrow', 'In 3 days', 'In 7 days']} selected={quickLabel} onSelect={(v) => quick(String(v))} T={T} />
      <Field label="Follow-up Date (YYYY-MM-DD)" value={date} onChangeText={setDate} T={T} />
      <Field label="Discussion Note" value={note} onChangeText={setNote} T={T} multiline />
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        <Btn title={saveTitle} T={T} onPress={onSave} style={{ flex: 1, minWidth: 130 }} />
        <Btn title="Cancel" variant="outline" T={T} onPress={onCancel} style={{ flex: 1, minWidth: 110 }} />
      </View>
    </View>
  );
}

interface FollowUpsProps {
  data: AppData;
  updateData: (mutator: (draft: AppData) => void) => void;
  T: ThemeColors;
  go: (name: ScreenName, params?: Record<string, unknown>) => void;
}

export default function FollowUps({ data, updateData, T, go }: FollowUpsProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [remindDate, setRemindDate] = useState('');
  const [remindNote, setRemindNote] = useState('');
  const [msg, setMsg] = useState('');

  const items = useMemo(() => getFollowUpItems(data.invoices), [data.invoices]);
  const pendingItems = items.filter((i) => i.kind === 'pending');
  const futureItems = items.filter((i) => i.kind === 'future');
  const attention = items.filter((i) => i.attention).length;
  const enabled = !!data.settings.notificationsEnabled;
  const today = todayISO();

  const openEditor = (item: FollowUpItem) => {
    setExpandedId(item.invoice.id);
    setRemindDate(item.invoice.nextFollowUp || addDaysISO(today, 1));
    setRemindNote(item.invoice.followUpNote || '');
  };

  const saveReminder = (inv: Invoice) => {
    if (!parseISODate(remindDate)) return Alert.alert('Invalid date', 'Follow-up date must be YYYY-MM-DD.');
    updateData((d) => {
      const t = d.invoices.find((x) => x.id === inv.id);
      if (!t) return;
      t.nextFollowUp = remindDate;
      t.followUpNote = remindNote.trim();
    });
    setExpandedId(null);
    setMsg(`Reminder set for ${fmtDate(remindDate)}${enabled ? ' — device notification will fire at 10:00 AM that day.' : '.'}`);
    if (enabled) {
      const updated = items.map((i) => (i.invoice.id === inv.id ? { ...i, invoice: { ...inv, nextFollowUp: remindDate, followUpNote: remindNote.trim() } } : i));
      scheduleFollowUpReminders(buildReminders(updated)).catch(() => {});
    }
  };

  const markFollowedUp = (inv: Invoice) => {
    updateData((d) => {
      const t = d.invoices.find((x) => x.id === inv.id);
      if (!t) return;
      t.lastFollowUp = today;
      t.nextFollowUp = '';
    });
    setExpandedId(null);
    setMsg(`Marked followed up today for ${inv.customerName}.`);
    if (enabled) scheduleFollowUpReminders(buildReminders(items.filter((i) => i.invoice.id !== inv.id))).catch(() => {});
  };

  const markPaid = (inv: Invoice) => {
    const c = calcInvoice(inv);
    if (c.pending <= 0) return;
    updateData((d) => {
      const t = d.invoices.find((x) => x.id === inv.id);
      if (!t) return;
      t.payments = t.payments || [];
      t.payments.push({ id: uid(), date: todayISO(), amount: c.pending, method: 'Cash', note: '' });
      t.nextFollowUp = '';
    });
  };

  const call = (inv: Invoice) => {
    if (!inv.customerMobile) return Alert.alert('No mobile number', `${inv.customerName} has no mobile number saved.`);
    Linking.openURL(`tel:${inv.customerMobile}`).catch(() => Alert.alert('Could not call', 'Dialer could not be opened.'));
  };

  const whatsapp = (inv: Invoice, pending: number, isFuture: boolean) => {
    const digits = normalizeMobile(inv.customerMobile);
    if (digits.length < 10) return Alert.alert('No mobile number', 'Add a valid mobile number to message on WhatsApp.');
    const biz = data.settings.businessName || 'My BillBook';
    const service = serviceNameOf(inv) || 'service';
    const text = isFuture
      ? `Hello ${inv.customerName}, this is ${biz}. Following up on your ${service} work — shall we schedule it? Please reply with a suitable time.`
      : `Hello ${inv.customerName}, this is ${biz}. Following up on your ${service} — pending amount is ${inr(pending)}. Please let us know when you can pay. Thank you!`;
    Linking.openURL(`https://wa.me/91${digits}?text=${encodeURIComponent(text)}`).catch(() => Alert.alert('Could not open WhatsApp', 'WhatsApp could not be opened on this device.'));
  };

  const enableNotifications = async () => {
    setMsg('');
    const perm = await requestNotificationPermission();
    if (!perm.granted) {
      Alert.alert(
        'Notifications not enabled',
        perm.status === 'error'
          ? 'Device notifications could not be started here (this can happen in Expo Go). The in-app Follow-ups list always works — and device reminders will work in the installed APK build.'
          : 'Permission denied. Allow Notifications for My BillBook in phone Settings → Apps, then try again. In-app follow-ups still work meanwhile.'
      );
      return;
    }
    updateData((d) => { d.settings.notificationsEnabled = true; });
    const n = await scheduleFollowUpReminders(buildReminders(items));
    setMsg(`Device reminders ON — ${n} reminder(s) scheduled at 10:00 AM on their follow-up dates (past-due items are flagged here in the app).`);
  };

  const statusText = (item: FollowUpItem): { text: string; color: string } => {
    const inv = item.invoice;
    if (item.kind === 'future') {
      if (item.overdue) return { text: `Follow-up overdue since ${fmtDate(item.reminderDate)}`, color: T.red };
      if (inv.nextFollowUp) return { text: `Discuss on ${fmtDate(inv.nextFollowUp)}`, color: T.amber };
      return { text: `Saved ${fmtDate(inv.date)} • no follow-up date set`, color: T.muted };
    }
    if (item.overdue) return { text: `Overdue • follow-up was ${fmtDate(item.reminderDate)}`, color: T.red };
    if (inv.nextFollowUp) return { text: inv.nextFollowUp === today ? 'Follow up today' : `Reminder ${fmtDate(inv.nextFollowUp)}`, color: T.amber };
    if (inv.dueDate) return { text: `Due ${fmtDate(inv.dueDate)} • ${item.daysSince} day(s) since invoice`, color: T.amber };
    return { text: `${item.daysSince} day(s) since invoice • no reminder set`, color: T.muted };
  };

  const renderEditor = (item: FollowUpItem) =>
    expandedId === item.invoice.id ? (
      <FollowUpEditor
        T={T}
        date={remindDate}
        setDate={setRemindDate}
        note={remindNote}
        setNote={setRemindNote}
        onSave={() => saveReminder(item.invoice)}
        onCancel={() => setExpandedId(null)}
      />
    ) : null;

  const renderContactButtons = (inv: Invoice, pending: number, isFuture: boolean) => (
    <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
      <TouchableOpacity onPress={() => call(inv)} activeOpacity={0.8} style={{ flex: 1, minWidth: 95, backgroundColor: T.chip, borderColor: T.border, borderWidth: 1, borderRadius: 12, paddingVertical: 9, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
        <Ionicons name="call-outline" size={16} color={T.text} />
        <Text style={{ color: T.text, fontWeight: '700', fontSize: 13 }}>Call</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={() => whatsapp(inv, pending, isFuture)} activeOpacity={0.8} style={{ flex: 1, minWidth: 110, backgroundColor: T.chip, borderColor: T.border, borderWidth: 1, borderRadius: 12, paddingVertical: 9, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
        <Ionicons name="logo-whatsapp" size={16} color={T.green} />
        <Text style={{ color: T.text, fontWeight: '700', fontSize: 13 }}>WhatsApp</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      <ScreenHeader title="Follow-ups" subtitle={`${attention} need${attention === 1 ? 's' : ''} attention • ${pendingItems.length} pending money, ${futureItems.length} future work`} T={T} onBack={() => go('home', {})} />
      {msg && (
        <View style={{ backgroundColor: T.green + '22', borderColor: T.green, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 }}>
          <Text style={{ color: T.text }}>{msg}</Text>
        </View>
      )}

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name={enabled ? 'notifications' : 'notifications-outline'} size={20} color={enabled ? T.green : T.muted} />
          <Text style={{ color: T.text, fontWeight: '800' }}>Device reminders: {enabled ? 'ON' : 'OFF'}</Text>
        </View>
        <Btn title={enabled ? 'Reschedule Device Reminders' : 'Enable Device Reminders'} T={T} onPress={enableNotifications} style={{ marginTop: 10 }} />
      </View>

      <ScreenHeader title={`Pending Money (${pendingItems.length})`} T={T} />
      {pendingItems.length === 0 ? (
        <Empty title="No pending money" T={T} />
      ) : (
        pendingItems.map((item) => {
          const inv = item.invoice;
          const c = calcInvoice(inv);
          const st = statusText(item);
          return (
            <View key={inv.id} style={{ backgroundColor: T.card, borderColor: item.overdue ? T.red : T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 10 }}>
              <TouchableOpacity onPress={() => go('invoiceView', { invoiceId: inv.id })} activeOpacity={0.8}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ color: T.text, fontWeight: '700', fontSize: 15 }}>{inv.customerName}</Text>
                      <Text style={{ color: st.color, fontWeight: '800', fontSize: 12 }}>{st.text}</Text>
                    </View>
                    <Text style={{ color: T.muted, fontSize: 11, marginTop: 2 }}>
                      {[serviceNameOf(inv), inv.number ? `Invoice ${inv.number}` : ''].filter(Boolean).join(' \u2022 ')}
                    </Text>
                    <Text style={{ color: T.muted, fontSize: 11, marginTop: 1 }}>
                      {fmtDate(inv.date)}{inv.customerMobile ? ` • ${inv.customerMobile}` : ''}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', minWidth: 110 }}>
                    <Text style={{ color: T.amber, fontWeight: '800', fontSize: 16 }}>
                      Pending {inr(c.pending)}
                    </Text>
                    <Text style={{ color: T.muted, fontSize: 10, marginTop: 1 }}>
                      Total {inr(c.grand)} • Paid {inr(c.paid)}
                    </Text>
                  </View>
                </View>
                {inv.followUpNote ? <Text style={{ color: T.muted, fontSize: 12, marginTop: 6 }}>Discussion: {inv.followUpNote}</Text> : null}
                {inv.lastFollowUp ? <Text style={{ color: T.muted, fontSize: 11, marginTop: 4 }}>Last follow-up: {fmtDate(inv.lastFollowUp)}</Text> : null}
              </TouchableOpacity>
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 6, marginTop: 8 }}>
                <TouchableOpacity onPress={() => call(inv)} activeOpacity={0.8} style={{ backgroundColor: T.accent + '26', borderRadius: 8, padding: 7 }} accessible accessibilityLabel="Call Customer">
                  <Ionicons name="call-outline" size={17} color={T.accent} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => whatsapp(inv, c.pending, false)} activeOpacity={0.8} style={{ backgroundColor: T.green + '26', borderRadius: 8, padding: 7 }} accessible accessibilityLabel="WhatsApp">
                  <Ionicons name="logo-whatsapp" size={17} color={T.green} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => (expandedId === inv.id ? setExpandedId(null) : openEditor(item))} activeOpacity={0.8} style={{ backgroundColor: T.amber + '26', borderRadius: 8, padding: 7 }} accessible accessibilityLabel={expandedId === inv.id ? 'Close Reminder' : 'Set Reminder'}>
                  <Ionicons name={expandedId === inv.id ? 'time-outline' : 'alarm-outline'} size={17} color={T.amber} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => markFollowedUp(inv)} activeOpacity={0.8} style={{ backgroundColor: T.chip, borderColor: T.border, borderWidth: 1, borderRadius: 8, padding: 7 }} accessible accessibilityLabel="Mark Followed Up">
                  <Ionicons name="checkmark-circle-outline" size={17} color={T.text} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => go('invoiceView', { invoiceId: inv.id, openPay: true })} activeOpacity={0.8} style={{ backgroundColor: T.accent2 + '26', borderRadius: 8, padding: 7 }} accessible accessibilityLabel="Add Money">
                  <Ionicons name="cash-outline" size={17} color={T.accent2} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => markPaid(inv)} activeOpacity={0.8} style={{ backgroundColor: T.green + '26', borderRadius: 8, padding: 7 }} accessible accessibilityLabel="Mark Paid">
                  <Ionicons name="checkmark-done-outline" size={17} color={T.green} />
                </TouchableOpacity>
              </View>
              {renderEditor(item)}
            </View>
          );
        })
      )}

      <View style={{ marginTop: 18 }}>
        <ScreenHeader title={`Future Work (${futureItems.length})`} T={T} />
        {futureItems.length === 0 ? (
          <Empty title="No future work" msg="Save a customer as Future Work (name, mobile, service) and it will appear here for discussion follow-up." T={T} actionTitle="Add Future Work" onAction={() => go('customerForm', {})} />
        ) : (
          futureItems.map((item) => {
            const inv = item.invoice;
            const st = statusText(item);
            return (
              <View key={inv.id} style={{ backgroundColor: T.card, borderColor: T.amber, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <Text style={{ color: T.text, fontWeight: '700', fontSize: 15 }}>{inv.customerName}</Text>
                    <Text style={{ color: T.muted, fontSize: 11, marginTop: 1 }}>
                      {[serviceNameOf(inv), inv.customerMobile, `Saved ${fmtDate(inv.date)}`].filter(Boolean).join(' • ')}
                    </Text>
                    {inv.followUpNote && <Text style={{ color: T.amber, fontSize: 11, marginTop: 2 }}>Discussion: {inv.followUpNote}</Text>}
                    {inv.lastFollowUp && <Text style={{ color: T.muted, fontSize: 11 }}>Last follow-up: {fmtDate(inv.lastFollowUp)}</Text>}
                  </View>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <TouchableOpacity onPress={() => call(inv)} activeOpacity={0.8} style={{ backgroundColor: T.accent + '26', borderRadius: 8, padding: 6 }} accessible accessibilityLabel="Call Customer">
                      <Ionicons name="call-outline" size={18} color={T.accent} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => whatsapp(inv, 0, true)} activeOpacity={0.8} style={{ backgroundColor: T.green + '26', borderRadius: 8, padding: 6 }} accessible accessibilityLabel="WhatsApp">
                      <Ionicons name="logo-whatsapp" size={18} color={T.green} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => go('invoiceForm', { invoiceId: inv.id })} activeOpacity={0.8} style={{ backgroundColor: T.accent2 + '26', borderRadius: 8, padding: 6 }} accessible accessibilityLabel="Start Work">
                      <Ionicons name="play-outline" size={18} color={T.accent2} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => (expandedId === inv.id ? setExpandedId(null) : openEditor(item))} activeOpacity={0.8} style={{ backgroundColor: T.amber + '26', borderRadius: 8, padding: 6 }} accessible accessibilityLabel={expandedId === inv.id ? 'Close Reminder' : 'Set Reminder'}>
                      <Ionicons name={expandedId === inv.id ? 'time-outline' : 'alarm-outline'} size={18} color={T.amber} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => markFollowedUp(inv)} activeOpacity={0.8} style={{ backgroundColor: T.chip, borderColor: T.border, borderWidth: 1, borderRadius: 8, padding: 6 }} accessible accessibilityLabel="Mark Followed Up">
                      <Ionicons name="checkmark-circle-outline" size={18} color={T.text} />
                    </TouchableOpacity>
                  </View>
                </View>
                {renderEditor(item)}
              </View>
            );
          })
        )}
      </View>
    </ScrollView>
  );
}
