import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert, TextInput, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { calcInvoice, fmtDate, todayISO, uid, inr, isFutureWork, serviceNameOf, normalizeMobile, dashboardStats, topCustomers } from './store';
import { Btn, StatusBadge, Empty, Chips, ThemeColors } from './ui';
import { AppData, Invoice, ScreenName } from './types';
import { shareReportPdf } from './pdf';

const STATUS_FILTERS = ['All', 'Paid', 'Partially Paid', 'Unpaid', 'Future Work'];

interface InvoiceListProps {
  data: AppData;
  updateData: (mutator: (draft: AppData) => void) => void;
  T: ThemeColors;
  go: (name: ScreenName, params?: Record<string, unknown>) => void;
  focusFrom?: string;
  focusTo?: string;
}

export default function InvoiceList({ data, updateData, T, go, focusFrom, focusTo }: InvoiceListProps) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<(typeof STATUS_FILTERS)[number]>('All');
  const [focus, setFocus] = useState<{ from: string; to: string } | null>(
    focusFrom && focusTo ? { from: focusFrom, to: focusTo } : null
  );
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return [...data.invoices]
      .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
      .filter((inv) => {
        if (focus && (inv.date < focus.from || inv.date > focus.to)) return false;
        const future = isFutureWork(inv);
        if (status === 'Future Work' && !future) return false;
        if (status !== 'All' && status !== 'Future Work') {
          if (future) return false;
          if (calcInvoice(inv).status !== status) return false;
        }
        if (query) {
          const hay = `${inv.customerName || ''} ${inv.customerMobile || ''} ${inv.number || ''} ${serviceNameOf(inv)}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      });
  }, [data.invoices, q, status, focus]);

  const del = (inv: Invoice) =>
    Alert.alert(
      isFutureWork(inv) ? 'Delete Future Work?' : 'Delete Invoice?',
      isFutureWork(inv)
        ? `Delete the future work for ${inv.customerName} (${serviceNameOf(inv)})? This cannot be undone.`
        : `Delete invoice ${inv.number} for ${inv.customerName}? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => updateData((d) => { d.invoices = d.invoices.filter((x) => x.id !== inv.id); }) },
      ]
    );

  const markPaid = (inv: Invoice) => {
    const c = calcInvoice(inv);
    if (c.pending <= 0) return;
    updateData((d) => {
      const t = d.invoices.find((x) => x.id === inv.id);
      if (!t) return;
      t.payments = t.payments || [];
      t.payments.push({ id: uid(), date: todayISO(), amount: c.pending, method: 'Cash', note: '' });
    });
  };

  const call = (inv: Invoice) => {
    if (!inv.customerMobile) return Alert.alert('No mobile number', `${inv.customerName} has no mobile number saved.`);
    Linking.openURL(`tel:${inv.customerMobile}`).catch(() => Alert.alert('Could not call', 'Dialer could not be opened.'));
  };

  const whatsapp = (inv: Invoice, pending: number, isFuture: boolean) => {
    const digits = normalizeMobile(inv.customerMobile);
    if (digits.length < 10) return Alert.alert('No mobile number', 'Add a valid mobile number to message on WhatsApp.');
    const biz = data.settings.businessName || 'BillBook';
    const service = serviceNameOf(inv) || 'service';
    const text = isFuture
      ? `Hello ${inv.customerName}, this is ${biz}. Following up on your ${service} work — shall we schedule it? Please reply with a suitable time.`
      : `Hello ${inv.customerName}, this is ${biz}. Following up on your ${service} — pending amount is ${inr(pending)}. Please let us know when you can pay. Thank you!`;
    Linking.openURL(`https://wa.me/91${digits}?text=${encodeURIComponent(text)}`).catch(() => Alert.alert('Could not open WhatsApp', 'WhatsApp could not be opened on this device.'));
  };

  const exportAllBillsPdf = async () => {
    setBusy(true);
    setMsg('');
    try {
      const bills = [...data.invoices].filter((i) => !isFutureWork(i));
      if (bills.length === 0) return Alert.alert('No bills', 'There are no bills to export.');
      const stats = dashboardStats(bills);
      const top = topCustomers(bills, 10);
      const d = new Date().toISOString().slice(0, 10);
      await shareReportPdf(`All Customer Bills — ${d}`, `All bills (${bills.length})`, bills, stats, top);
      setMsg(`Exported ${bills.length} bill(s) to PDF.`);
    } catch (e) {
      setMsg(`Export failed: ${e instanceof Error ? e.message : String(e)}`);
    }
    setBusy(false);
  };

  // Tap the Paid/Unpaid badge (or amount) to update the money right from the list.
  const quickActions = (inv: Invoice) => {
    if (isFutureWork(inv)) {
      Alert.alert('Future Work', `${inv.customerName} • ${serviceNameOf(inv) || 'No service yet'}\n\nStart the work to add amounts and create the invoice.`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Start Work', onPress: () => go('invoiceForm', { invoiceId: inv.id }) },
        { text: 'View', onPress: () => go('invoiceView', { invoiceId: inv.id }) },
      ]);
      return;
    }
    const c = calcInvoice(inv);
    const buttons: { text: string; style?: 'cancel' | 'default'; onPress?: () => void }[] = [
      { text: 'Cancel', style: 'cancel' },
      { text: 'View Invoice', onPress: () => go('invoiceView', { invoiceId: inv.id }) },
      { text: 'Call', onPress: () => call(inv) },
      { text: 'WhatsApp', onPress: () => whatsapp(inv, c.pending, false) },
      { text: 'Add Money', onPress: () => go('invoiceView', { invoiceId: inv.id, openPay: true }) },
      { text: 'Set Follow-up', onPress: () => go('invoiceView', { invoiceId: inv.id, openFollow: true }) },
    ];
    if (c.pending > 0) buttons.push({ text: `Mark Paid (${inr(c.pending)})`, onPress: () => markPaid(inv) });
    Alert.alert(`${inv.number} • ${c.status}`, `${inv.customerName}\nTotal ${inr(c.grand)} • Paid ${inr(c.paid)} • Pending ${inr(c.pending)}\n\nTap Mark Paid to settle it, or Add Money to record a part payment.`, buttons);
  };

  const futureCount = data.invoices.filter(isFutureWork).length;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110 }} showsVerticalScrollIndicator={false}>
        <Text style={{ color: T.text, fontSize: 18, fontWeight: '800', marginBottom: 2 }}>Invoices</Text>
        <Text style={{ color: T.muted, marginBottom: 12 }}>
          {filtered.length} record(s){futureCount > 0 ? ` • ${futureCount} future work(s) pending` : ''}
        </Text>

        <TextInput
          value={q}
          onChangeText={setQ}
          placeholderTextColor={T.muted}
          style={{ backgroundColor: T.input, borderColor: T.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 11, color: T.text, fontSize: 15, marginBottom: 10 }}
        />
        <Chips options={STATUS_FILTERS} selected={status} onSelect={(v) => setStatus(v as (typeof STATUS_FILTERS)[number])} T={T} />
        {focus && (
          <TouchableOpacity onPress={() => setFocus(null)} activeOpacity={0.8} style={{ backgroundColor: T.chip, borderColor: T.accent, borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7, marginBottom: 10, alignSelf: 'flex-start' }}>
            <Text style={{ color: T.text, fontSize: 12, fontWeight: '700' }}>
              {focus.from === focus.to ? fmtDate(focus.from) : `${fmtDate(focus.from)} — ${fmtDate(focus.to)}`} • tap to clear ✕
            </Text>
          </TouchableOpacity>
        )}

        {msg && (
          <View style={{ backgroundColor: T.green + '22', borderColor: T.green, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 }}>
            <Text style={{ color: T.text }}>{msg}</Text>
          </View>
        )}

        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
          <Btn title={busy ? 'Working...' : 'Export All Bills PDF'} T={T} variant="outline" disabled={busy} onPress={exportAllBillsPdf} style={{ flex: 1, minWidth: 150 }} />
        </View>

        {filtered.length === 0 ? (
          <Empty
            title="No invoices found"
            T={T}
            actionTitle="Add Customer / Work"
            onAction={() => go('customerForm', {})}
          />
        ) : (
          filtered.map((inv) => {
            const c = calcInvoice(inv);
            const future = isFutureWork(inv);
            return (
              <View key={inv.id} style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 8 }}>
                <TouchableOpacity onPress={() => go('invoiceView', { invoiceId: inv.id })} activeOpacity={0.8}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: T.text, fontWeight: '700', fontSize: 16 }}>{inv.customerName}</Text>
                      <Text style={{ color: T.muted, fontSize: 12, marginTop: 2 }}>
                        {[serviceNameOf(inv), inv.number, fmtDate(inv.date), inv.customerMobile].filter(Boolean).join(' • ')}
                      </Text>
                    </View>
                    {future ? (
                      <TouchableOpacity onPress={() => quickActions(inv)} activeOpacity={0.8} style={{ borderWidth: 1, borderColor: T.amber, backgroundColor: T.amber + '22', borderRadius: 16, paddingHorizontal: 9, paddingVertical: 3, alignSelf: 'flex-start' }}>
                        <Text style={{ color: T.amber, fontSize: 11, fontWeight: '700' }}>Future Work</Text>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity onPress={() => quickActions(inv)} activeOpacity={0.8}>
                        <StatusBadge status={c.status} T={T} />
                        <Text style={{ color: T.muted, fontSize: 10, marginTop: 3, textAlign: 'right' }}>tap to update</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  {!future && (
                    <TouchableOpacity onPress={() => quickActions(inv)} activeOpacity={0.8} style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, flexWrap: 'wrap', gap: 8 }}>
                      <Text style={{ color: T.muted, fontSize: 12 }}>Total {inr(c.grand)}</Text>
                      <Text style={{ color: T.green, fontSize: 12 }}>Paid {inr(c.paid)}</Text>
                      <Text style={{ color: c.pending > 0 ? T.amber : T.green, fontSize: 12, fontWeight: '700' }}>
                        Pending {inr(c.pending)}
                      </Text>
                    </TouchableOpacity>
                  )}
                  {future && inv.notes ? <Text style={{ color: T.muted, fontSize: 12, marginTop: 8 }}>Note: {inv.notes}</Text> : null}
                </TouchableOpacity>
                <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
                  {future ? (
                    <>
                      <TouchableOpacity onPress={() => go('invoiceForm', { invoiceId: inv.id })} activeOpacity={0.8} style={{ backgroundColor: T.accent + '26', borderRadius: 8, padding: 7 }} accessible accessibilityLabel="Start Work">
                        <Ionicons name="play-outline" size={17} color={T.accent} />
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => go('invoiceView', { invoiceId: inv.id })} activeOpacity={0.8} style={{ backgroundColor: T.chip, borderColor: T.border, borderWidth: 1, borderRadius: 8, padding: 7 }} accessible accessibilityLabel="View Invoice">
                        <Ionicons name="eye-outline" size={17} color={T.text} />
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => del(inv)} activeOpacity={0.8} style={{ backgroundColor: T.red + '26', borderRadius: 8, padding: 7 }} accessible accessibilityLabel="Delete">
                        <Ionicons name="trash-outline" size={17} color={T.red} />
                      </TouchableOpacity>
                    </>
                  ) : (
                    <>
                      <TouchableOpacity onPress={() => go('invoiceView', { invoiceId: inv.id })} activeOpacity={0.8} style={{ backgroundColor: T.accent + '26', borderRadius: 8, padding: 7 }} accessible accessibilityLabel="View Invoice">
                        <Ionicons name="eye-outline" size={17} color={T.accent} />
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => go('invoiceView', { invoiceId: inv.id, openPay: true })} activeOpacity={0.8} style={{ backgroundColor: T.green + '26', borderRadius: 8, padding: 7 }} accessible accessibilityLabel="Add Money">
                        <Ionicons name="cash-outline" size={17} color={T.green} />
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => go('invoiceForm', { invoiceId: inv.id })} activeOpacity={0.8} style={{ backgroundColor: T.chip, borderColor: T.border, borderWidth: 1, borderRadius: 8, padding: 7 }} accessible accessibilityLabel="Edit Invoice">
                        <Ionicons name="create-outline" size={17} color={T.text} />
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => del(inv)} activeOpacity={0.8} style={{ backgroundColor: T.red + '26', borderRadius: 8, padding: 7 }} accessible accessibilityLabel="Delete">
                        <Ionicons name="trash-outline" size={17} color={T.red} />
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
      <TouchableOpacity onPress={() => go('customerForm', {})} activeOpacity={0.85} style={{ position: 'absolute', right: 16, bottom: 88, backgroundColor: T.accent, borderRadius: 28, width: 56, height: 56, alignItems: 'center', justifyContent: 'center', elevation: 6 }}>
        <Text style={{ color: T.onAccent, fontSize: 28, fontWeight: '300' }}>+</Text>
      </TouchableOpacity>
    </View>
  );
}
