import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert, TextInput } from 'react-native';
import { calcInvoice, fmtDate, todayISO } from './store';
import { Btn, StatusBadge, Empty, Chips, ThemeColors } from './ui';
import { AppData, Invoice, ScreenName } from './types';

const STATUS_FILTERS = ['All', 'Paid', 'Partially Paid', 'Unpaid'];
const DATE_FILTERS = [
  { label: 'All Dates', value: 'all' },
  { label: 'Today', value: 'today' },
  { label: 'This Month', value: 'month' },
  { label: 'This Year', value: 'year' },
  { label: 'Custom', value: 'custom' },
];

interface InvoiceListProps {
  data: AppData;
  updateData: (mutator: (draft: AppData) => void) => void;
  T: ThemeColors;
  go: (name: ScreenName, params?: Record<string, unknown>) => void;
}

export default function InvoiceList({ data, updateData, T, go }: InvoiceListProps) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<typeof STATUS_FILTERS[number]>('All');
  const [dateF, setDateF] = useState<typeof DATE_FILTERS[number]['value']>('all');
  const [from, setFrom] = useState(todayISO());
  const [to, setTo] = useState(todayISO());

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return [...data.invoices]
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .filter((inv) => {
        const c = calcInvoice(inv);
        if (status !== 'All' && c.status !== status) return false;
        if (query && !(inv.customerName || '').toLowerCase().includes(query) && !(inv.number || '').toLowerCase().includes(query)) return false;
        if (dateF === 'today' && inv.date !== todayISO()) return false;
        if (dateF === 'month' && !String(inv.date).startsWith(ym)) return false;
        if (dateF === 'year' && !String(inv.date).startsWith(String(now.getFullYear()))) return false;
        if (dateF === 'custom' && (inv.date < from || inv.date > to)) return false;
        return true;
      });
  }, [data.invoices, q, status, dateF, from, to]);

  const del = (inv: Invoice) =>
    Alert.alert('Delete Invoice?', `Delete invoice ${inv.number} for ${inv.customerName}? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => updateData((d) => { d.invoices = d.invoices.filter((x) => x.id !== inv.id); }) },
    ]);

  const dup = (inv: Invoice) =>
    Alert.alert('Duplicate Invoice?', `Create a copy of ${inv.number}? A new invoice number will be assigned.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Duplicate',
        onPress: () => {
          let newId: string | null = null;
          updateData((d) => {
            const src = d.invoices.find((x) => x.id === inv.id);
            if (!src) return;
            const prefix = (d.settings.prefix || 'INV').trim() || 'INV';
            let seq = Math.max(1, Math.floor(Number(d.settings.nextSeq)) || 1);
            const taken = new Set(d.invoices.map((x) => x.number));
            let number = `${prefix}-${String(seq).padStart(4, '0')}`;
            while (taken.has(number)) {
              seq += 1;
              number = `${prefix}-${String(seq).padStart(4, '0')}`;
            }
            d.settings.nextSeq = seq + 1;
            newId = `inv_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
            d.invoices.unshift({
              ...JSON.parse(JSON.stringify(src)),
              id: newId,
              number,
              payments: [],
              createdAt: new Date().toISOString(),
            });
          });
          setTimeout(() => { if (newId) go('invoiceView', { invoiceId: newId }); }, 50);
        },
      },
    ]);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110 }} showsVerticalScrollIndicator={false}>
        <Text style={{ color: T.text, fontSize: 24, fontWeight: '800', marginBottom: 2 }}>Invoices</Text>
        <Text style={{ color: T.muted, marginBottom: 12 }}>{filtered.length} invoice(s)</Text>

        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Search by customer or invoice no..."
          placeholderTextColor={T.muted}
          style={{ backgroundColor: T.input, borderColor: T.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 11, color: T.text, fontSize: 15, marginBottom: 10 }}
        />
        <Chips options={STATUS_FILTERS} selected={status} onSelect={(v) => setStatus(v as typeof STATUS_FILTERS[number])} T={T} />
        <Chips options={DATE_FILTERS} selected={dateF} onSelect={(v) => setDateF(v as typeof DATE_FILTERS[number]['value'])} T={T} />
        {dateF === 'custom' && (
          <View style={{ flexDirection: 'row', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
            <View style={{ flex: 1, minWidth: 140 }}>
              <Text style={{ color: T.muted, fontSize: 11, marginBottom: 4 }}>FROM (YYYY-MM-DD)</Text>
              <TextInput
                value={from}
                onChangeText={setFrom}
                placeholder="2026-01-01"
                placeholderTextColor={T.muted}
                keyboardType="numbers-and-punctuation"
                style={{ backgroundColor: T.input, borderColor: T.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, color: T.text }}
              />
            </View>
            <View style={{ flex: 1, minWidth: 140 }}>
              <Text style={{ color: T.muted, fontSize: 11, marginBottom: 4 }}>TO (YYYY-MM-DD)</Text>
              <TextInput
                value={to}
                onChangeText={setTo}
                placeholder="2026-12-31"
                placeholderTextColor={T.muted}
                keyboardType="numbers-and-punctuation"
                style={{ backgroundColor: T.input, borderColor: T.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, color: T.text }}
              />
            </View>
          </View>
        )}

        {filtered.length === 0 ? (
          <Empty title="No invoices found" msg="Try a different search or filter, or create a new invoice." T={T} actionTitle="Create Invoice" onAction={() => go('invoiceForm', {})} />
        ) : (
          filtered.map((inv) => {
            const c = calcInvoice(inv);
            return (
              <View key={inv.id} style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 10 }}>
                <TouchableOpacity onPress={() => go('invoiceView', { invoiceId: inv.id })} activeOpacity={0.8}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: T.text, fontWeight: '700', fontSize: 16 }}>{inv.customerName}</Text>
                      <Text style={{ color: T.muted, fontSize: 12, marginTop: 2 }}>{inv.number} \u2022 {fmtDate(inv.date)}</Text>
                    </View>
                    <StatusBadge status={c.status} T={T} />
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, flexWrap: 'wrap', gap: 8 }}>
                    <Text style={{ color: T.muted, fontSize: 12 }}>Total {c.grand.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
                    <Text style={{ color: T.green, fontSize: 12 }}>Paid {c.paid.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
                    <Text
                      style={{
                        color: c.pending > 0 ? T.amber : T.green,
                        fontSize: 12,
                        fontWeight: '700',
                      }}
                    >
                      Pending {c.pending.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </Text>
                  </View>
                </TouchableOpacity>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                  <Btn title="View" T={T} variant="blue" onPress={() => go('invoiceView', { invoiceId: inv.id })} style={{ flex: 1, minWidth: 80, paddingVertical: 8 }} />
                  <Btn title="Edit" T={T} variant="outline" onPress={() => go('invoiceForm', { invoiceId: inv.id })} style={{ flex: 1, minWidth: 80, paddingVertical: 8 }} />
                  <Btn title="Copy" T={T} variant="outline" onPress={() => dup(inv)} style={{ flex: 1, minWidth: 80, paddingVertical: 8 }} />
                  <Btn title="Delete" T={T} variant="danger" onPress={() => del(inv)} style={{ flex: 1, minWidth: 80, paddingVertical: 8 }} />
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
      <TouchableOpacity onPress={() => go('invoiceForm', {})} activeOpacity={0.85} style={{ position: 'absolute', right: 16, bottom: 88, backgroundColor: T.accent, borderRadius: 28, width: 56, height: 56, alignItems: 'center', justifyContent: 'center', elevation: 6 }}>
        <Text style={{ color: T.onAccent, fontSize: 28, fontWeight: '300' }}>+</Text>
      </TouchableOpacity>
    </View>
  );
}