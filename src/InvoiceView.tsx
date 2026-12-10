import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { calcInvoice, fmtDate, inr, num, todayISO, uid, PAYMENT_METHODS_VALUES } from './store';
import { shareInvoicePdf, printInvoicePdf, previewInvoicePdf } from './pdf';
import { Btn, Field, Chips, ScreenHeader, StatusBadge, Row, ThemeColors } from './ui';
import { AppData, Invoice, ScreenName } from './types';

interface InvoiceViewProps {
  data: AppData;
  updateData: (mutator: (draft: AppData) => void) => void;
  T: ThemeColors;
  go: (name: ScreenName, params?: Record<string, unknown>) => void;
  invoiceId: string;
}

export default function InvoiceView({ data, updateData, T, go, invoiceId }: InvoiceViewProps) {
  const inv = data.invoices.find((i) => i.id === invoiceId);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<typeof PAYMENT_METHODS_VALUES[number]>('Cash');
  const [payDate, setPayDate] = useState(todayISO());
  const [payNote, setPayNote] = useState('');
  const [showPay, setShowPay] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pdfMsg, setPdfMsg] = useState('');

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

  const delPayment = (p: { id: string; amount: number; date: string }) =>
    Alert.alert('Remove payment?', `Remove payment of ${inr(p.amount)} on ${fmtDate(p.date)}? The balance will increase.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => updateData((d) => { const t = d.invoices.find((x) => x.id === inv.id); if (t) t.payments = (t.payments || []).filter((x) => x.id !== p.id); }) },
    ]);

  const delInvoice = () =>
    Alert.alert('Delete Invoice?', `Delete ${inv.number}? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { updateData((d) => { d.invoices = d.invoices.filter((x) => x.id !== inv.id); }); go('invoices', {}); } },
    ]);

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      <ScreenHeader title={inv.number} subtitle={`${fmtDate(inv.date)}${inv.dueDate ? ' \u2022 Due ' + fmtDate(inv.dueDate) : ''}`} T={T} onBack={() => go('invoices', {})} />
      <StatusBadge status={c.status} T={T} />
      {pdfMsg && (
        <View style={{ backgroundColor: T.red + '22', borderColor: T.red, borderWidth: 1, borderRadius: 12, padding: 12, marginTop: 12 }}>
          <Text style={{ color: T.red }}>{pdfMsg}</Text>
        </View>
      )}

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginTop: 12 }}>
        <Text style={{ color: T.muted, fontSize: 11, fontWeight: '700' }}>FROM</Text>
        <Text style={{ color: T.text, fontWeight: '700', fontSize: 16, marginTop: 3 }}>{inv.business?.businessName || data.settings.businessName || 'My Business'}</Text>
        <Text style={{ color: T.muted }}>{inv.business?.address || data.settings.address || ''}</Text>
        <Text style={{ color: T.muted }}>
          {[inv.business?.mobile || data.settings.mobile, inv.business?.gstin || data.settings.gstin ? 'GSTIN: ' + (inv.business?.gstin || data.settings.gstin) : ''].filter(Boolean).join('  \u2022  ')}
        </Text>
        <View style={{ height: 1, backgroundColor: T.border, marginVertical: 12 }} />
        <Text style={{ color: T.muted, fontSize: 11, fontWeight: '700' }}>BILLED TO</Text>
        <Text style={{ color: T.text, fontWeight: '700', fontSize: 16, marginTop: 3 }}>{inv.customerName}</Text>
        {inv.customerAddress && <Text style={{ color: T.muted }}>{inv.customerAddress}</Text>}
        <Text style={{ color: T.muted }}>
          {[inv.customerMobile, inv.customerGstin ? 'GSTIN: ' + inv.customerGstin : ''].filter(Boolean).join('  \u2022  ')}
        </Text>
        <Text style={{ color: T.muted, marginTop: 4 }}>Payment method: {inv.paymentMethod || '-'}</Text>
      </View>

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginTop: 12 }}>
        <Text style={{ color: T.text, fontWeight: '800', marginBottom: 8 }}>Items</Text>
        {c.items.map((it, i) => (
          <View key={it.id || i} style={{ paddingVertical: 8, borderBottomWidth: i < c.items.length - 1 ? 1 : 0, borderBottomColor: T.border }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: T.text, fontWeight: '600', flex: 1 }}>{it.name}</Text>
              <Text style={{ color: T.text, fontWeight: '700' }}>{inr(it.amount)}</Text>
            </View>
            <Text style={{ color: T.muted, fontSize: 12, marginTop: 2 }}>
              {it.qty} \u00d7 {inr(it.price)}{it.discount > 0 ? `  \u2022  Discount ${it.discount}% (-${inr(it.discountAmt)})` : ''}  \u2022  GST {it.gst}% ({inr(it.tax)})
            </Text>
          </View>
        ))}
        <View style={{ marginTop: 8 }}>
          <Row label="Subtotal" value={inr(c.subtotal)} T={T} />
          {c.totalDiscount > 0 && <Row label="Discount" value={'- ' + inr(c.totalDiscount)} T={T} color={T.green} />}
          <Row label="Taxable" value={inr(c.taxable)} T={T} />
          <Row label="GST" value={inr(c.taxTotal)} T={T} />
          {Object.values(c.gstBreakdown).map((g) => (
            <Row key={g.rate} label={`  GST ${g.rate}% on ${inr(g.taxable)}`} value={inr(g.tax)} T={T} />
          ))}
          <Row label="Grand Total" value={inr(c.grand)} T={T} bold color={T.accent} />
          <Row label="Paid" value={inr(c.paid)} T={T} color={T.green} />
          <Row label="Balance Due" value={inr(c.pending)} T={T} bold color={c.pending > 0 ? T.amber : T.green} />
        </View>
        {inv.notes && <Text style={{ color: T.muted, marginTop: 8 }}>Notes: {inv.notes}</Text>}
      </View>

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginTop: 12 }}>
        <Text style={{ color: T.text, fontWeight: '800', marginBottom: 6 }}>Payments ({(inv.payments || []).length})</Text>
        {(inv.payments || []).length === 0 ? (
          <Text style={{ color: T.muted }}>No payments recorded yet.</Text>
        ) : (
          [...inv.payments].sort((a, b) => String(b.date).localeCompare(String(a.date))).map((p) => (
            <View key={p.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: T.border }}>
              <View>
                <Text style={{ color: T.text, fontWeight: '600' }}>
                  {inr(p.amount)} <Text style={{ color: T.muted, fontWeight: '400' }}>via {p.method}</Text>
                </Text>
                <Text style={{ color: T.muted, fontSize: 12 }}>{fmtDate(p.date)}{p.note ? ' \u2022 ' + p.note : ''}</Text>
              </View>
              <TouchableOpacity onPress={() => delPayment(p)}><Text style={{ color: T.red, fontWeight: '700' }}>Remove</Text></TouchableOpacity>
            </View>
          ))
        )}
        {c.pending > 0 && !showPay && <Btn title="Record Payment" T={T} onPress={() => setShowPay(true)} style={{ marginTop: 12 }} />}
        {showPay && (
          <View style={{ marginTop: 12 }}>
            <Field label="Amount *" value={payAmount} onChangeText={setPayAmount} T={T} keyboardType="numeric" placeholder={`Pending: ${inr(c.pending)}`} />
            <Field label="Date (YYYY-MM-DD) *" value={payDate} onChangeText={setPayDate} T={T} placeholder="2026-12-10" />
            <Text style={{ color: T.muted, fontSize: 11, fontWeight: '600', marginBottom: 5 }}>METHOD</Text>
            <Chips options={PAYMENT_METHODS_VALUES} selected={payMethod} onSelect={(v) => setPayMethod(v as string)} T={T} />
            <Field label="Note (optional)" value={payNote} onChangeText={setPayNote} T={T} placeholder="e.g. UPI ref..." />
            <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
              <Btn title="Save Payment" T={T} onPress={recordPaymentSafe} style={{ flex: 1, minWidth: 140 }} />
              <Btn title="Cancel" variant="outline" T={T} onPress={() => setShowPay(false)} style={{ flex: 1, minWidth: 140 }} />
            </View>
          </View>
        )}
      </View>

      <Text style={{ color: T.text, fontWeight: '800', marginTop: 16, marginBottom: 8 }}>Invoice PDF</Text>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        <Btn title={busy ? 'Working...' : 'Preview / Share'} T={T} disabled={busy} onPress={() => doPdf(previewInvoicePdf, 'PDF')} style={{ flex: 1, minWidth: 140 }} />
        <Btn title="Print" T={T} variant="blue" disabled={busy} onPress={() => doPdf(printInvoicePdf, 'Print')} style={{ flex: 1, minWidth: 140 }} />
      </View>
      <Btn title="Download / Share PDF" variant="outline" T={T} disabled={busy} onPress={() => doPdf(shareInvoicePdf, 'PDF')} style={{ marginTop: 10 }} />
      <Text style={{ color: T.muted, fontSize: 12, marginTop: 6 }}>Share opens WhatsApp, Drive, email, or Save to Files \u2014 choose Save to download on your phone.</Text>

      <View style={{ flexDirection: 'row', gap: 10, marginTop: 16, flexWrap: 'wrap' }}>
        <Btn title="Edit" variant="outline" T={T} onPress={() => go('invoiceForm', { invoiceId: inv.id })} style={{ flex: 1, minWidth: 140 }} />
        <Btn title="Delete" variant="danger" T={T} onPress={delInvoice} style={{ flex: 1, minWidth: 140 }} />
      </View>
      <Btn title="Back to Invoices" variant="ghost" T={T} onPress={() => go('invoices', {})} style={{ marginTop: 8 }} />
    </ScrollView>
  );
}