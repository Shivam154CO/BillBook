import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { calcInvoice, fmtDate, inr, num, todayISO, uid, isFutureWork, serviceNameOf, addDaysISO, parseISODate } from './store';
import { shareInvoicePdf, printInvoicePdf, previewInvoicePdf } from './pdf';
import { FollowUpEditor } from './FollowUps';
import { buildReminders, scheduleFollowUpReminders } from './notifications';
import { Btn, Field, Chips, ScreenHeader, StatusBadge, Row, ThemeColors } from './ui';
import { AppData, Invoice, ScreenName, Attachment } from './types';
import { PAYMENT_METHODS_VALUES } from './store';

interface InvoiceViewProps {
  data: AppData;
  updateData: (mutator: (draft: AppData) => void) => void;
  T: ThemeColors;
  go: (name: ScreenName, params?: Record<string, unknown>) => void;
  invoiceId: string;
  openPay?: boolean;
  openFollow?: boolean;
}

export default function InvoiceView({ data, updateData, T, go, invoiceId, openPay, openFollow }: InvoiceViewProps) {
  const inv = data.invoices.find((i) => i.id === invoiceId);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<typeof PAYMENT_METHODS_VALUES[number]>('Cash');
  const [payDate, setPayDate] = useState(todayISO());
  const [payNote, setPayNote] = useState('');
  const [showPay, setShowPay] = useState(!!openPay);
  const [showFollow, setShowFollow] = useState(!!openFollow);
  const [fuDate, setFuDate] = useState(inv?.nextFollowUp || addDaysISO(todayISO(), 1));
  const [fuNote, setFuNote] = useState(inv?.followUpNote || '');
  const [busy, setBusy] = useState(false);
  const [pdfMsg, setPdfMsg] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>(inv?.attachments || []);

  if (!inv) {
    return (
      <View style={{ flex: 1, padding: 16 }}>
        <ScreenHeader title="Invoice not found" T={T} onBack={() => go('invoices', {})} />
        <Text style={{ color: T.muted }}>This invoice may have been deleted.</Text>
        <Btn title="Back to Invoices" T={T} onPress={() => go('invoices', {})} style={{ marginTop: 14 }} />
      </View>
    );
  }
  const c = calcInvoice(inv);
  const future = isFutureWork(inv);

  const saveFollowUp = () => {
    if (!parseISODate(fuDate)) return Alert.alert('Invalid date', 'Follow-up date must be YYYY-MM-DD.');
    updateData((d) => {
      const t = d.invoices.find((x) => x.id === inv.id);
      if (!t) return;
      t.nextFollowUp = fuDate;
      t.followUpNote = fuNote.trim();
    });
    setShowFollow(false);
    if (data.settings.notificationsEnabled) {
      const item = {
        invoice: { ...inv, nextFollowUp: fuDate, followUpNote: fuNote.trim() },
        kind: future ? 'future' as const : 'pending' as const,
        reminderDate: fuDate,
        overdue: false,
        attention: true,
        daysSince: 0,
      };
      scheduleFollowUpReminders(buildReminders([item])).catch(() => {});
    }
    Alert.alert('Reminder saved', `Follow up on ${fmtDate(fuDate)}${data.settings.notificationsEnabled ? ' — you will be notified at 10:00 AM.' : '. Enable device reminders from the Follow-ups tab.'}`);
  };

  const markFollowedUp = () => {
    updateData((d) => {
      const t = d.invoices.find((x) => x.id === inv.id);
      if (!t) return;
      t.lastFollowUp = todayISO();
      t.nextFollowUp = '';
    });
    setShowFollow(false);
  };

  const followUpCard = (
    <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginTop: 12 }}>
      <Text style={{ color: T.text, fontWeight: '800', marginBottom: 6 }}>Follow-up</Text>
      {inv.nextFollowUp ? (
        <Text style={{ color: T.muted, fontSize: 13 }}>
          Reminder: <Text style={{ color: T.amber, fontWeight: '700' }}>{fmtDate(inv.nextFollowUp)}</Text>
          {inv.followUpNote ? ` • ${inv.followUpNote}` : ''}
        </Text>
      ) : (
        <Text style={{ color: T.muted, fontSize: 13 }}>No follow-up reminder set for this {future ? 'future work' : 'pending money'}.</Text>
      )}
      {inv.lastFollowUp ? <Text style={{ color: T.muted, fontSize: 12, marginTop: 4 }}>Last follow-up: {fmtDate(inv.lastFollowUp)}</Text> : null}
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 6, marginTop: 8 }}>
        <TouchableOpacity onPress={() => setShowFollow(!showFollow)} activeOpacity={0.8} style={{ backgroundColor: T.amber + '26', borderRadius: 8, padding: 7 }} accessible accessibilityLabel={inv.nextFollowUp ? 'Reschedule Follow-up' : 'Set Follow-up'}>
          <Ionicons name={inv.nextFollowUp ? 'time-outline' : 'alarm-outline'} size={18} color={T.amber} />
        </TouchableOpacity>
        <TouchableOpacity onPress={markFollowedUp} activeOpacity={0.8} style={{ backgroundColor: T.chip, borderColor: T.border, borderWidth: 1, borderRadius: 8, padding: 7 }} accessible accessibilityLabel="Mark Followed Up">
          <Ionicons name="checkmark-circle-outline" size={18} color={T.text} />
        </TouchableOpacity>
      </View>
      {showFollow && (
        <FollowUpEditor T={T} date={fuDate} setDate={setFuDate} note={fuNote} setNote={setFuNote} onSave={saveFollowUp} onCancel={() => setShowFollow(false)} />
      )}
    </View>
  );

  const doPdf = async (fn: (inv: Invoice, settings: AppData['settings']) => Promise<unknown>, label: string) => {
    setBusy(true);
    setPdfMsg('');
    try {
      await fn(inv, data.settings);
    } catch (e) {
      setPdfMsg(`${label} failed: ${e instanceof Error ? e.message : String(e)}`);
    }
    setBusy(false);
  };

  const recordFullPending = () => {
    updateData((d) => {
      const t = d.invoices.find((x) => x.id === inv.id);
      if (!t) return;
      t.payments = t.payments || [];
      t.payments.push({ id: uid(), date: payDate, amount: c.pending, method: payMethod, note: payNote.trim() });
    });
    setShowPay(false);
    setPayAmount('');
    setPayNote('');
  };

  const recordPaymentSafe = () => {
    const amt = num(payAmount);
    if (amt <= 0) return Alert.alert('Invalid amount', 'Enter a payment amount above 0.');
    if (!payDate || !/^\d{4}-\d{2}-\d{2}$/.test(payDate)) return Alert.alert('Invalid date', 'Payment date must be YYYY-MM-DD.');
    if (amt > c.pending) {
      Alert.alert('Amount exceeds balance', `Pending is ${inr(c.pending)}. Record ${inr(c.pending)} as payment instead?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Record pending amount', onPress: recordFullPending },
      ]);
      return;
    }
    updateData((d) => {
      const t = d.invoices.find((x) => x.id === inv.id);
      if (!t) return;
      t.payments = t.payments || [];
      t.payments.push({ id: uid(), date: payDate, amount: amt, method: payMethod, note: payNote.trim() });
    });
    setShowPay(false);
    setPayAmount('');
    setPayNote('');
    Alert.alert('Payment recorded', `${inr(amt)} received via ${payMethod}.`);
  };

  const markPaid = () => {
    if (c.pending <= 0) return;
    Alert.alert('Mark as Paid?', `Record ${inr(c.pending)} as paid (Cash, today) for ${inv.customerName}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Mark Paid', onPress: () => {
        updateData((d) => {
          const t = d.invoices.find((x) => x.id === inv.id);
          if (!t) return;
          t.payments = t.payments || [];
          t.payments.push({ id: uid(), date: todayISO(), amount: c.pending, method: 'Cash', note: '' });
        });
      } },
    ]);
  };

  const delPayment = (p: { id: string; amount: number; date: string }) =>
    Alert.alert('Remove payment?', `Remove payment of ${inr(p.amount)} on ${fmtDate(p.date)}? The balance will increase.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => updateData((d) => { const t = d.invoices.find((x) => x.id === inv.id); if (t) t.payments = (t.payments || []).filter((x) => x.id !== p.id); }) },
    ]);

  const pickAttachment = async () => {
    Alert.alert('Attach file', 'Choose image or document to attach to this work.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Image', onPress: async () => {
        try {
          const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (perm.granted !== true) return Alert.alert('Permission needed', 'Allow photo access to attach an image.');
          const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, quality: 0.7, base64: false });
          if (res.canceled || !res.assets?.[0]) return;
          const a = res.assets[0];
          const uri = a.uri || '';
          const name = a.fileName || `image-${todayISO()}.jpg`;
          saveAttachment({ uri, type: 'image', name });
        } catch (e) {
          Alert.alert('Attach failed', e instanceof Error ? e.message : String(e));
        }
      } },
      { text: 'Document / PDF', onPress: async () => {
        try {
          const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
          if (res.canceled || !res.assets?.[0]) return;
          const a = res.assets[0] as any;
          await FileSystem.copyAsync({ from: a.uri, to: `${FileSystem.cacheDirectory}${a.fileName || 'doc'}` });
          const uri = `${FileSystem.cacheDirectory}${a.fileName || 'doc'}`;
          const name = a.fileName || `doc-${todayISO()}`;
          saveAttachment({ uri, type: 'document', name });
        } catch (e) {
          Alert.alert('Attach failed', e instanceof Error ? e.message : String(e));
        }
      } },
    ]);
  };

  const saveAttachment = (att: { uri: string; type: Attachment['type']; name: string }) => {
    updateData((d) => {
      const t = d.invoices.find((x) => x.id === inv.id);
      if (!t) return;
      t.attachments = t.attachments || [];
      t.attachments.push({ id: uid(), ...att, addedAt: todayISO() });
    });
    setAttachments((prev) => [...prev, { id: uid(), ...att, addedAt: todayISO() }]);
  };

  const removeAttachment = (id: string) => {
    Alert.alert('Remove attachment?', 'Delete this attached file from the work record.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => {
        updateData((d) => {
          const t = d.invoices.find((x) => x.id === inv.id);
          if (t) t.attachments = (t.attachments || []).filter((x) => x.id !== id);
        });
        setAttachments((prev) => prev.filter((x) => x.id !== id));
      } },
    ]);
  };

  const delInvoice = () =>
    Alert.alert(
      future ? 'Delete Future Work?' : 'Delete Invoice?',
      future ? `Delete the future work for ${inv.customerName}? This cannot be undone.` : `Delete ${inv.number}? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => { updateData((d) => { d.invoices = d.invoices.filter((x) => x.id !== inv.id); }); go('invoices', {}); } },
      ]
    );

  if (future) {
    return (
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <ScreenHeader title="Future Work" subtitle={`Saved ${fmtDate(inv.date)}`} T={T} onBack={() => go('invoices', {})} />
        <View style={{ backgroundColor: T.card, borderColor: T.amber, borderWidth: 1, borderRadius: 16, padding: 14, marginTop: 12 }}>
          <Text style={{ color: T.amber, fontSize: 11, fontWeight: '800' }}>FUTURE CUSTOMER / WORK — NO INVOICE YET</Text>
          <Text style={{ color: T.text, fontWeight: '700', fontSize: 18, marginTop: 6 }}>{inv.customerName}</Text>
          {inv.customerMobile ? <Text style={{ color: T.muted, marginTop: 2 }}>Mobile: {inv.customerMobile}</Text> : null}
          <Text style={{ color: T.text, marginTop: 12 }}>Service: <Text style={{ fontWeight: '700' }}>{serviceNameOf(inv) || '-'}</Text></Text>
          {inv.notes ? <Text style={{ color: T.muted, marginTop: 4 }}>Note: {inv.notes}</Text> : null}
          <Text style={{ color: T.muted, fontSize: 12, marginTop: 10 }}>When the work is done, tap below to enter Paid/Pending amounts and create the invoice.</Text>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
          <TouchableOpacity onPress={() => go('invoiceForm', { invoiceId: inv.id })} activeOpacity={0.8} style={{ backgroundColor: T.accent + '26', borderRadius: 10, padding: 10 }}>
            <Ionicons name="play-outline" size={20} color={T.accent} />
          </TouchableOpacity>
          <TouchableOpacity onPress={delInvoice} activeOpacity={0.8} style={{ backgroundColor: T.red + '26', borderRadius: 10, padding: 10 }}>
            <Ionicons name="trash-outline" size={20} color={T.red} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => go('invoices', {})} activeOpacity={0.8} style={{ backgroundColor: T.chip, borderColor: T.border, borderWidth: 1, borderRadius: 10, padding: 10 }}>
            <Ionicons name="arrow-back-outline" size={20} color={T.text} />
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      <ScreenHeader title={inv.number || 'Invoice'} subtitle={`${fmtDate(inv.date)}${serviceNameOf(inv) ? ' • ' + serviceNameOf(inv) : ''}`} T={T} onBack={() => go('invoices', {})} />

      {/* Money summary — tap to update paid / add money */}
      <TouchableOpacity onPress={() => (c.pending > 0 ? markPaid() : setShowPay(!showPay))} activeOpacity={0.85} style={{ backgroundColor: T.card, borderColor: c.pending > 0 ? T.amber : T.green, borderWidth: 1, borderRadius: 16, padding: 14, marginTop: 4 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <StatusBadge status={c.status} T={T} />
          {inv.workStatus && (
            <View style={{ backgroundColor: inv.workStatus === 'completed' ? T.green + '22' : inv.workStatus === 'in_progress' ? T.accent + '22' : T.amber + '22', borderColor: inv.workStatus === 'completed' ? T.green : inv.workStatus === 'in_progress' ? T.accent : T.amber, borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}>
              <Text style={{ color: inv.workStatus === 'completed' ? T.green : inv.workStatus === 'in_progress' ? T.accent : T.amber, fontSize: 10, fontWeight: '700', textTransform: 'uppercase' }}>
                {inv.workStatus === 'in_progress' ? 'In Progress' : inv.workStatus}
              </Text>
            </View>
          )}
          <Text style={{ color: T.muted, fontSize: 11 }}>{c.pending > 0 ? 'tap to mark paid / add money' : 'fully paid'}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
          <View style={{ flex: 1, minWidth: 100 }}>
            <Text style={{ color: T.muted, fontSize: 11, fontWeight: '700' }}>TOTAL</Text>
            <Text style={{ color: T.text, fontSize: 17, fontWeight: '800', marginTop: 2 }}>{inr(c.grand)}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 100 }}>
            <Text style={{ color: T.muted, fontSize: 11, fontWeight: '700' }}>PAID</Text>
            <Text style={{ color: T.green, fontSize: 17, fontWeight: '800', marginTop: 2 }}>{inr(c.paid)}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 100 }}>
            <Text style={{ color: T.muted, fontSize: 11, fontWeight: '700' }}>PENDING</Text>
            <Text style={{ color: c.pending > 0 ? T.amber : T.green, fontSize: 17, fontWeight: '800', marginTop: 2 }}>{inr(c.pending)}</Text>
          </View>
        </View>
      </TouchableOpacity>

      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
        {c.pending > 0 && (
          <TouchableOpacity onPress={markPaid} activeOpacity={0.8} style={{ backgroundColor: T.amber + '26', borderRadius: 10, padding: 10 }}>
            <Ionicons name="checkmark-circle-outline" size={20} color={T.amber} />
          </TouchableOpacity>
        )}
        {c.pending > 0 && (
          <TouchableOpacity onPress={() => setShowPay(true)} activeOpacity={0.8} style={{ backgroundColor: T.green + '26', borderRadius: 10, padding: 10 }}>
            <Ionicons name="cash-outline" size={20} color={T.green} />
          </TouchableOpacity>
        )}
        <TouchableOpacity onPress={() => go('invoiceForm', { invoiceId: inv.id })} activeOpacity={0.8} style={{ backgroundColor: T.chip, borderColor: T.border, borderWidth: 1, borderRadius: 10, padding: 10 }}>
          <Ionicons name="create-outline" size={20} color={T.text} />
        </TouchableOpacity>
      </View>

      {followUpCard}

      {pdfMsg && (
        <View style={{ backgroundColor: T.red + '22', borderColor: T.red, borderWidth: 1, borderRadius: 12, padding: 12, marginTop: 12 }}>
          <Text style={{ color: T.red }}>{pdfMsg}</Text>
        </View>
      )}

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginTop: 12 }}>
        <Text style={{ color: T.muted, fontSize: 11, fontWeight: '700' }}>FROM</Text>
        <Text style={{ color: T.text, fontWeight: '700', fontSize: 16, marginTop: 3 }}>{inv.business?.businessName || data.settings.businessName || 'My Business'}</Text>
        <Text style={{ color: T.muted }}>{inv.business?.address || data.settings.address || ''}</Text>
        <Text style={{ color: T.muted }}>{inv.business?.mobile || data.settings.mobile || ''}</Text>
        <View style={{ height: 1, backgroundColor: T.border, marginVertical: 12 }} />
        <Text style={{ color: T.muted, fontSize: 11, fontWeight: '700' }}>BILLED TO</Text>
        <Text style={{ color: T.text, fontWeight: '700', fontSize: 16, marginTop: 3 }}>{inv.customerName}</Text>
        {inv.customerMobile ? <Text style={{ color: T.muted }}>Mobile: {inv.customerMobile}</Text> : null}
      </View>

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginTop: 12 }}>
        <Text style={{ color: T.text, fontWeight: '800', marginBottom: 8 }}>Service</Text>
        {c.items.map((it, i) => (
          <View key={it.id || i} style={{ paddingVertical: 8, borderBottomWidth: i < c.items.length - 1 ? 1 : 0, borderBottomColor: T.border }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: T.text, fontWeight: '600', flex: 1 }}>{it.name}</Text>
              <Text style={{ color: T.text, fontWeight: '700' }}>{inr(it.amount)}</Text>
            </View>
            <Text style={{ color: T.muted, fontSize: 12, marginTop: 2 }}>
              {it.qty > 1 ? `${it.qty} × ${inr(it.price)}` : inr(it.price)}
              {it.discount > 0 ? ` • Discount ${it.discount}%` : ''}
              {it.gst > 0 ? ` • Tax ${it.gst}%` : ''}
            </Text>
          </View>
        ))}
        <View style={{ marginTop: 8 }}>
          <Row label="Total" value={inr(c.grand)} T={T} bold color={T.accent} />
          <Row label="Paid" value={inr(c.paid)} T={T} color={T.green} />
          <Row label="Pending" value={inr(c.pending)} T={T} bold color={c.pending > 0 ? T.amber : T.green} />
        </View>
        {inv.notes && <Text style={{ color: T.muted, marginTop: 8 }}>Note: {inv.notes}</Text>}
      </View>

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginTop: 12 }}>
        <Text style={{ color: T.text, fontWeight: '800', marginBottom: 6 }}>Payments ({(inv.payments || []).length})</Text>
        {(inv.payments || []).length === 0 ? (
          <Text style={{ color: T.muted }}>No money received yet — tap "+ Add Money" or "Mark Paid" above.</Text>
        ) : (
          [...inv.payments].sort((a, b) => String(b.date).localeCompare(String(a.date))).map((p) => (
            <View key={p.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: T.border }}>
              <View>
                <Text style={{ color: T.text, fontWeight: '600' }}>
                  {inr(p.amount)} <Text style={{ color: T.muted, fontWeight: '400' }}>via {p.method}</Text>
                </Text>
                <Text style={{ color: T.muted, fontSize: 12 }}>{fmtDate(p.date)}{p.note ? ' • ' + p.note : ''}</Text>
              </View>
              <TouchableOpacity onPress={() => delPayment(p)}><Text style={{ color: T.red, fontWeight: '700' }}>Remove</Text></TouchableOpacity>
            </View>
          ))
        )}
        {c.pending > 0 && !showPay && <Btn title="+ Add Money" T={T} onPress={() => setShowPay(true)} style={{ marginTop: 12 }} />}
        {showPay && c.pending > 0 && (
          <View style={{ marginTop: 12 }}>
            <Field label="Amount Received (\u20B9) *" value={payAmount} onChangeText={setPayAmount} T={T} keyboardType="decimal-pad" placeholder={`Pending: ${inr(c.pending)}`} />
            <TouchableOpacity onPress={() => setPayAmount(String(c.pending))} style={{ backgroundColor: T.chip, borderColor: T.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, marginBottom: 12, alignSelf: 'flex-start' }}>
              <Text style={{ color: T.text, fontSize: 13 }}>Use full pending: {inr(c.pending)}</Text>
            </TouchableOpacity>
            <Field label="Date (YYYY-MM-DD) *" value={payDate} onChangeText={setPayDate} T={T} />
            <Text style={{ color: T.muted, fontSize: 11, fontWeight: '600', marginBottom: 5 }}>METHOD</Text>
            <Chips options={PAYMENT_METHODS_VALUES} selected={payMethod} onSelect={(v) => setPayMethod(v as string)} T={T} />
            <Field label="Note (optional)" value={payNote} onChangeText={setPayNote} T={T} />
            <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
              <Btn title="Save Payment" T={T} onPress={recordPaymentSafe} style={{ flex: 1, minWidth: 140 }} />
              <Btn title="Cancel" variant="outline" T={T} onPress={() => setShowPay(false)} style={{ flex: 1, minWidth: 140 }} />
            </View>
          </View>
        )}
      </View>

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginTop: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <Text style={{ color: T.text, fontWeight: '800' }}>Attachments ({attachments.length})</Text>
          <TouchableOpacity onPress={pickAttachment} activeOpacity={0.8} style={{ backgroundColor: T.accent + '26', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Ionicons name="add" size={15} color={T.accent} />
            <Text style={{ color: T.accent, fontSize: 12, fontWeight: '700' }}>Attach</Text>
          </TouchableOpacity>
        </View>
        {attachments.length === 0 ? (
          <Text style={{ color: T.muted, fontSize: 12 }}>No attachments yet. Attach images or PDFs to this work.</Text>
        ) : (
          attachments.map((a) => (
            <View key={a.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: T.border }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name={a.type === 'image' ? 'image-outline' : 'document-outline'} size={16} color={a.type === 'image' ? T.green : T.accent} />
                <Text style={{ color: T.text, fontSize: 12, fontWeight: '600' }}>{a.name}</Text>
              </View>
              <TouchableOpacity onPress={() => removeAttachment(a.id)} activeOpacity={0.8} style={{ padding: 4 }}>
                <Ionicons name="trash-outline" size={15} color={T.muted} />
              </TouchableOpacity>
            </View>
          ))
        )}
      </View>

      <Text style={{ color: T.text, fontWeight: '800', marginTop: 16, marginBottom: 8 }}>Invoice PDF</Text>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        <Btn title={busy ? 'Working...' : 'Preview / Share'} T={T} disabled={busy} onPress={() => doPdf(previewInvoicePdf, 'PDF')} style={{ flex: 1, minWidth: 140 }} />
        <Btn title="Print" T={T} variant="blue" disabled={busy} onPress={() => doPdf(printInvoicePdf, 'Print')} style={{ flex: 1, minWidth: 140 }} />
      </View>
      <Btn title="Download / Share PDF" variant="outline" T={T} disabled={busy} onPress={() => doPdf(shareInvoicePdf, 'PDF')} style={{ marginTop: 10 }} />
      <Text style={{ color: T.muted, fontSize: 12, marginTop: 6 }}>Share opens WhatsApp, Drive, email, or Save to Files — choose Save to download on your phone.</Text>

      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
        <TouchableOpacity onPress={() => go('invoiceForm', { invoiceId: inv.id })} activeOpacity={0.8} style={{ backgroundColor: T.chip, borderColor: T.border, borderWidth: 1, borderRadius: 10, padding: 10 }}>
          <Ionicons name="create-outline" size={20} color={T.text} />
        </TouchableOpacity>
        <TouchableOpacity onPress={delInvoice} activeOpacity={0.8} style={{ backgroundColor: T.red + '26', borderRadius: 10, padding: 10 }}>
          <Ionicons name="trash-outline" size={20} color={T.red} />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => go('invoices', {})} activeOpacity={0.8} style={{ backgroundColor: T.chip, borderColor: T.border, borderWidth: 1, borderRadius: 10, padding: 10 }}>
          <Ionicons name="arrow-back-outline" size={20} color={T.text} />
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}
