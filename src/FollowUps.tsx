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
      <Field label="Follow-up Date (YYYY-MM-DD)" value={date} onChangeText={setDate} T={T} placeholder="2026-12-15" />
      <Field label="Discussion Note" value={note} onChangeText={setNote} T={T} placeholder="e.g. Called, said will pay on Friday" multiline />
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
    setMsg(`Reminder set for ${fmtDate(remindDate)}${enabled ? ' \u2014 device notification will fire at 10:00 AM that day.' : '.'}`);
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
      ? `Hello ${inv.customerName}, this is ${biz}. Following up on your ${service} work \u2014 shall we schedule it? Please reply with a suitable time.`
      : `Hello ${inv.customerName}, this is ${biz}. Following up on your ${service} \u2014 pending amount is ${inr(pending)}. Please let us know when you can pay. Thank you!`;
    Linking.openURL(`https://wa.me/91${digits}?text=${encodeURIComponent(text)}`).catch(() => Alert.alert('Could not open WhatsApp', 'WhatsApp could not be opened on this device.'));
  };

  const enableNotifications = async () => {
    setMsg('');
    const perm = await requestNotificationPermission();
    if (!perm.granted) {
      Alert.alert(
        'Notifications not enabled',
        perm.status === 'error'
          ? 'Device notifications could not be started here (this can happen in Expo Go). The in-app Follow-ups list always works \u2014 and device reminders will work in the installed APK build.'
          : 'Permission denied. Allow Notifications for My BillBook in phone Settings \u2192 Apps, then try again. In-app follow-ups still work meanwhile.'
      );
      return;
    }
    updateData((d) => { d.settings.notificationsEnabled = true; });
    const n = await scheduleFollowUpReminders(buildReminders(items));
    setMsg(`Device reminders ON \u2014 ${n} reminder(s) scheduled at 10:00 AM on their follow-up dates (past-due items are flagged here in the app).`);
  };

  const statusText = (item: FollowUpItem): { text: string; color: string } => {
    const inv = item.invoice;
    if (item.kind === 'future') {
      if (item.overdue) return { text: `Follow-up overdue since ${fmtDate(item.reminderDate)}`, color: T.red };
      if (inv.nextFollowUp) return { text: `Discuss on ${fmtDate(inv.nextFollowUp)}`, color: T.amber };
      return { text: `Saved ${fmtDate(inv.date)} \u2022 no follow-up date set`, color: T.muted };
    }
    if (item.overdue) return { text: `Overdue \u2022 follow-up was ${fmtDate(item.reminderDate)}`, color: T.red };
    if (inv.nextFollowUp) return { text: inv.nextFollowUp === today ? 'Follow up today' : `Reminder ${fmtDate(inv.nextFollowUp)}`, color: T.amber };
    if (inv.dueDate) return { text: `Due ${fmtDate(inv.dueDate)} \u2022 ${item.daysSince} day(s) since invoice`, color: T.amber };
    return { text: `${item.daysSince} day(s) since invoice \u2022 no reminder set`, color: T.muted };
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
      <ScreenHeader title="Follow-ups" subtitle={`${attention} need${attention === 1 ? 's' : ''} attention \u2022 ${pendingItems.length} pending money, ${futureItems.length} future work`} T={T} onBack={() => go('home', {})} />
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
        <Text style={{ color: T.muted, fontSize: 12, marginTop: 6 }}>
          Get a phone notification at 10:00 AM on each follow-up date for pending money and future-work discussions. The list below works even without notifications.
        </Text>
        <Btn title={enabled ? 'Reschedule Device Reminders' : 'Enable Device Reminders'} T={T} onPress={enableNotifications} style={{ marginTop: 10 }} />
      </View>

      <ScreenHeader title={`Pending Money (${pendingItems.length})`} T={T} />
      {pendingItems.length === 0 ? (
        <Empty title="No pending money" msg="All invoices are fully paid. New pending amounts will appear here for follow-up." T={T} />
      ) : (
        pendingItems.map((item) => {
          const inv = item.invoice;
          const c = calcInvoice(inv);
          const st = statusText(item);
          return (
            <View key={inv.id} style={{ backgroundColor: T.card, borderColor: item.overdue ? T.red : T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 10 }}>
              <TouchableOpacity onPress={() => go('invoiceView', { invoiceId: inv.id })} activeOpacity={0.8}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ color: T.text, fontWeight: '700', fontSize: 16, flex: 1 }}>{inv.customerName}</Text>
                  <Text style={{ color: st.color, fontWeight: '700', fontSize: 12 }}>{st.text}</Text>
                </View>
                <Text style={{ color: T.muted, fontSize: 12, marginTop: 3 }}>
                  {[serviceNameOf(inv), inv.number, fmtDate(inv.date), inv.customerMobile].filter(Boolean).join(' \u2022 ')}
                </Text>
                <Text style={{ color: T.muted, fontSize: 12, marginTop: 8 }}>
                  Total {inr(c.grand)} \u2022 Paid {inr(c.paid)} \u2022 <Text style={{ color: T.amber, fontWeight: '800' }}>Pending {inr(c.pending)}</Text>
                </Text>
                {inv.followUpNote ? <Text style={{ color: T.muted, fontSize: 12, marginTop: 6 }}>Discussion: {inv.followUpNote}</Text> : null}
                {inv.lastFollowUp ? <Text style={{ color: T.muted, fontSize: 12 }}>Last follow-up: {fmtDate(inv.lastFollowUp)}</Text> : null}
              </TouchableOpacity>
              {renderContactButtons(inv, c.pending, false)}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                <Btn title="Set Reminder" variant="outline" T={T} onPress={() => (expandedId === inv.id ? setExpandedId(null) : openEditor(item))} style={{ flex: 1, minWidth: 120, paddingVertical: 8 }} />
                <Btn title="Followed Up" T={T} variant="blue" onPress={() => markFollowedUp(inv)} style={{ flex: 1, minWidth: 110, paddingVertical: 8 }} />
              </View>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                <Btn title="+ Add Money" variant="blue" T={T} onPress={() => go('invoiceView', { invoiceId: inv.id, openPay: true })} style={{ flex: 1, minWidth: 110, paddingVertical: 8 }} />
                <Btn title={`Mark Paid (${inr(c.pending)})`} T={T} onPress={() => markPaid(inv)} style={{ flex: 1, minWidth: 140, paddingVertical: 8 }} />
              </View>
              {renderEditor(item)}
            </View>
          );
        })
      )}

      <View style={{ marginTop: 18 }}>
        <ScreenHeader title={`Future Work Discussion (${futureItems.length})`} T={T} />
        {futureItems.length === 0 ? (
          <Empty title="No future work" msg="Save a customer as Future Work (name, mobile, service) and it will appear here for discussion follow-up." T={T} actionTitle="Add Future Work" onAction={() => go('customerForm', {})} />
        ) : (
          futureItems.map((item) => {
            const inv = item.invoice;
            const st = statusText(item);
            return (
              <View key={inv.id} style={{ backgroundColor: T.card, borderColor: T.amber, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 10 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ color: T.text, fontWeight: '700', fontSize: 16, flex: 1 }}>{inv.customerName}</Text>
                  <Text style={{ color: st.color, fontWeight: '700', fontSize: 12 }}>{st.text}</Text>
                </View>
                <Text style={{ color: T.muted, fontSize: 12, marginTop: 3 }}>
                  {[serviceNameOf(inv), inv.customerMobile, `Saved ${fmtDate(inv.date)}`].filter(Boolean).join(' \u2022 ')}
                </Text>
                {inv.notes ? <Text style={{ color: T.muted, fontSize: 12, marginTop: 6 }}>Note: {inv.notes}</Text> : null}
                {inv.followUpNote ? <Text style={{ color: T.muted, fontSize: 12 }}>Discussion: {inv.followUpNote}</Text> : null}
                {inv.lastFollowUp ? <Text style={{ color: T.muted, fontSize: 12 }}>Last follow-up: {fmtDate(inv.lastFollowUp)}</Text> : null}
                {renderContactButtons(inv, 0, true)}
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                  <Btn title="Start Work" T={T} onPress={() => go('invoiceForm', { invoiceId: inv.id })} style={{ flex: 1, minWidth: 110, paddingVertical: 8 }} />
                  <Btn title="Set Reminder" variant="outline" T={T} onPress={() => (expandedId === inv.id ? setExpandedId(null) : openEditor(item))} style={{ flex: 1, minWidth: 110, paddingVertical: 8 }} />
                  <Btn title="Discussed" variant="blue" T={T} onPress={() => markFollowedUp(inv)} style={{ flex: 1, minWidth: 100, paddingVertical: 8 }} />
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
