import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert, TextInput } from 'react-native';
import { calcInvoice, fmtDate, todayISO, uid, inr, isFutureWork, serviceNameOf } from './store';
import { Btn, StatusBadge, Empty, Chips, ThemeColors } from './ui';
import { AppData, Invoice, ScreenName } from './types';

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

  // Tap the Paid/Unpaid badge (or amount) to update the money right from the list.
  const quickActions = (inv: Invoice) => {
    if (isFutureWork(inv)) {
      Alert.alert('Future Work', `${inv.customerName} \u2022 ${serviceNameOf(inv) || 'No service yet'}\n\nStart the work to add amounts and create the invoice.`, [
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
      { text: 'Add Money', onPress: () => go('invoiceView', { invoiceId: inv.id, openPay: true }) },
      { text: 'Set Follow-up', onPress: () => go('invoiceView', { invoiceId: inv.id, openFollow: true }) },
    ];
    if (c.pending > 0) buttons.push({ text: `Mark Paid (${inr(c.pending)})`, onPress: () => markPaid(inv) });
    Alert.alert(`${inv.number} \u2022 ${c.status}`, `${inv.customerName}\nTotal ${inr(c.grand)} \u2022 Paid ${inr(c.paid)} \u2022 Pending ${inr(c.pending)}\n\nTap Mark Paid to settle it, or Add Money to record a part payment.`, buttons);
  };

  const futureCount = data.invoices.filter(isFutureWork).length;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110 }} showsVerticalScrollIndicator={false}>
        <Text style={{ color: T.text, fontSize: 24, fontWeight: '800', marginBottom: 2 }}>Invoices</Text>
        <Text style={{ color: T.muted, marginBottom: 12 }}>
          {filtered.length} record(s){futureCount > 0 ? ` \u2022 ${futureCount} future work(s) pending` : ''} tap Paid/Unpaid to update money
        </Text>

        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Search by customer, mobile, service or invoice no..."
          placeholderTextColor={T.muted}
          style={{ backgroundColor: T.input, borderColor: T.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 11, color: T.text, fontSize: 15, marginBottom: 10 }}
        />
        <Chips options={STATUS_FILTERS} selected={status} onSelect={(v) => setStatus(v as (typeof STATUS_FILTERS)[number])} T={T} />
        {focus && (
          <TouchableOpacity onPress={() => setFocus(null)} activeOpacity={0.8} style={{ backgroundColor: T.chip, borderColor: T.accent, borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7, marginBottom: 10, alignSelf: 'flex-start' }}>
            <Text style={{ color: T.text, fontSize: 12, fontWeight: '700' }}>
              {focus.from === focus.to ? fmtDate(focus.from) : `${fmtDate(focus.from)} \u2013 ${fmtDate(focus.to)}`} \u2022 tap to clear \u2715
            </Text>
          </TouchableOpacity>
        )}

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
              <View key={inv.id} style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 10 }}>
                <TouchableOpacity onPress={() => go('invoiceView', { invoiceId: inv.id })} activeOpacity={0.8}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: T.text, fontWeight: '700', fontSize: 16 }}>{inv.customerName}</Text>
                      <Text style={{ color: T.muted, fontSize: 12, marginTop: 2 }}>
                        {[serviceNameOf(inv), inv.number, fmtDate(inv.date), inv.customerMobile].filter(Boolean).join(' \u2022 ')}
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
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                  {future ? (
                    <>
                      <Btn title="Start Work" T={T} onPress={() => go('invoiceForm', { invoiceId: inv.id })} style={{ flex: 1, minWidth: 110, paddingVertical: 8 }} />
                      <Btn title="View" T={T} variant="outline" onPress={() => go('invoiceView', { invoiceId: inv.id })} style={{ flex: 1, minWidth: 80, paddingVertical: 8 }} />
                      <Btn title="Delete" T={T} variant="danger" onPress={() => del(inv)} style={{ flex: 1, minWidth: 80, paddingVertical: 8 }} />
                    </>
                  ) : (
                    <>
                      <Btn title="View" T={T} variant="blue" onPress={() => go('invoiceView', { invoiceId: inv.id })} style={{ flex: 1, minWidth: 70, paddingVertical: 8 }} />
                      <Btn title="+ Money" T={T} onPress={() => go('invoiceView', { invoiceId: inv.id, openPay: true })} style={{ flex: 1, minWidth: 70, paddingVertical: 8 }} />
                      <Btn title="Edit" T={T} variant="outline" onPress={() => go('invoiceForm', { invoiceId: inv.id })} style={{ flex: 1, minWidth: 70, paddingVertical: 8 }} />
                      <Btn title="Delete" T={T} variant="danger" onPress={() => del(inv)} style={{ flex: 1, minWidth: 70, paddingVertical: 8 }} />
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
