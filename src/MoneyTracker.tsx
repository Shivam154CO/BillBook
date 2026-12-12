import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  recordTransaction,
  moneyTrackerTotals,
  qrLabels,
  inr,
  num,
  round2,
  todayISO,
  uid,
} from './store';
import { Btn, Field, Chips, ScreenHeader, Row, ThemeColors } from './ui';
import { AppData, MoneyTransaction, ScreenName } from './types';

const ShivamQR = require('../assets/ShivamQR.jpeg');
const SurajQR = require('../assets/SurajQR.jpeg');

const QR_ENTRIES = [
  { name: 'Shivam', qrLabel: "Shivam's QR", image: ShivamQR },
  { name: 'Suraj', qrLabel: "Suraj's QR", image: SurajQR },
];

interface MoneyTrackerProps {
  data: AppData;
  updateData: (mutator: (draft: AppData) => void) => void;
  T: ThemeColors;
  go: (name: ScreenName, params?: Record<string, unknown>) => void;
}

export default function MoneyTracker({ data, updateData, T, go }: MoneyTrackerProps) {
  const [transactions, setTransactions] = useState<MoneyTransaction[]>(data.transactions || []);
  const [filter, setFilter] = useState<'all' | "Shivam's QR" | "Suraj's QR">('all');
  const [customerName, setCustomerName] = useState('');
  const [qrLabel, setQrLabel] = useState("Shivam's QR");
  const [type, setType] = useState<'credit' | 'debit'>('credit');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const filtered = useMemo(() =>
    transactions.filter((t) => filter === 'all' || t.qrLabel === filter), [transactions, filter]);

  const totals = useMemo(() => moneyTrackerTotals(transactions), [transactions]);
  const filterTotals = useMemo(() => moneyTrackerTotals(filtered), [filtered]);

  const labels = useMemo(() => qrLabels(transactions), [transactions]);

  const qrImage = (label: string) => QR_ENTRIES.find((q) => q.qrLabel === label)?.image;

  const save = () => {
    setError('');
    if (!customerName.trim()) return setError('Customer name is required.');
    if (!qrLabel.trim()) return setError('QR label is required.');
    const amt = num(amount);
    if (amt <= 0) return setError('Enter a valid amount.');
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError('Date must be YYYY-MM-DD.');
    updateData((draft) => {
      recordTransaction(draft, {
        customerId: uid(),
        customerName: customerName.trim(),
        qrLabel: qrLabel.trim(),
        type,
        amount: amt,
        date,
        note: note.trim(),
      });
    });
    setTransactions((prev) => [...prev, {
      id: Date.now().toString(),
      customerId: uid(),
      customerName: customerName.trim(),
      qrLabel: qrLabel.trim(),
      type,
      amount: amt,
      date,
      note: note.trim(),
    } as MoneyTransaction]);
    setCustomerName('');
    setAmount('');
    setNote('');
  };

  const del = (id: string) => {
    Alert.alert('Remove transaction?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => {
        updateData((draft) => { draft.transactions = (draft.transactions || []).filter((t) => t.id !== id); });
        setTransactions((prev) => prev.filter((t) => t.id !== id));
      } },
    ]);
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      <ScreenHeader title="Money Tracker" T={T} onBack={() => go('home', {})} />
      <Text style={{ color: T.muted, marginBottom: 10 }}>
        Track money credited and debited from each customer QR (Shivam's QR / Suraj's QR).
      </Text>

      {/* QR cards with images */}
      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
        {QR_ENTRIES.map((q) => {
          const t = moneyTrackerTotals(transactions, undefined);
          const match = transactions.filter((x) => x.qrLabel === q.qrLabel);
          const credit = match.filter((x) => x.type === 'credit').reduce((s, x) => s + num(x.amount), 0);
          const debit = match.filter((x) => x.type === 'debit').reduce((s, x) => s + num(x.amount), 0);
          return (
            <View key={q.name} style={{ flex: 1, minWidth: 150, backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 12, alignItems: 'center' }}>
              <Image source={q.image} style={{ width: 110, height: 110, borderRadius: 12, marginBottom: 8 }} />
              <Text style={{ color: T.text, fontWeight: '800', fontSize: 14, marginBottom: 4 }}>{q.name}</Text>
              <Text style={{ color: T.muted, fontSize: 11, textAlign: 'center', marginBottom: 6 }}>{q.qrLabel}</Text>
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 6 }}>
                <Text style={{ color: T.green, fontWeight: '800', fontSize: 12 }}>+{inr(credit)}</Text>
                <Text style={{ color: T.red, fontWeight: '800', fontSize: 12 }}>-{inr(debit)}</Text>
              </View>
              <Text style={{ color: T.accent, fontWeight: '800', fontSize: 15 }}>{inr(round2(credit - debit))}</Text>
            </View>
          );
        })}
      </View>

      {/* Summary cards */}
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <View style={{ flex: 1, minWidth: 130, backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14 }}>
          <Text style={{ color: T.muted, fontSize: 11, fontWeight: '700' }}>TOTAL CREDIT</Text>
          <Text style={{ color: T.green, fontSize: 18, fontWeight: '800', marginTop: 4 }}>{inr(totals.credit)}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 130, backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14 }}>
          <Text style={{ color: T.muted, fontSize: 11, fontWeight: '700' }}>TOTAL DEBIT</Text>
          <Text style={{ color: T.red, fontSize: 18, fontWeight: '800', marginTop: 4 }}>{inr(totals.debit)}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 130, backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14 }}>
          <Text style={{ color: T.muted, fontSize: 11, fontWeight: '700' }}>NET BALANCE</Text>
          <Text style={{ color: totals.balance >= 0 ? T.green : T.red, fontSize: 18, fontWeight: '800', marginTop: 4 }}>{inr(totals.balance)}</Text>
        </View>
      </View>

      {/* QR filter chips */}
      <View style={{ marginBottom: 12 }}>
        <Text style={{ color: T.muted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>Filter by QR</Text>
        <Chips options={['all', ...labels, "Shivam's QR", "Suraj's QR"].filter((v, i, a) => a.indexOf(v) === i)}
          selected={filter} onSelect={(v) => setFilter(v as any)} T={T} />
      </View>

      {/* Filtered totals */}
      <View style={{ backgroundColor: T.card2, borderColor: T.border, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12, flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        <View style={{ flex: 1, minWidth: 120 }}>
          <Text style={{ color: T.muted, fontSize: 10, fontWeight: '700', textTransform: 'uppercase' }}>Credit</Text>
          <Text style={{ color: T.green, fontSize: 16, fontWeight: '800' }}>{inr(filterTotals.credit)}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 120 }}>
          <Text style={{ color: T.muted, fontSize: 10, fontWeight: '700', textTransform: 'uppercase' }}>Debit</Text>
          <Text style={{ color: T.red, fontSize: 16, fontWeight: '800' }}>{inr(filterTotals.debit)}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 120 }}>
          <Text style={{ color: T.muted, fontSize: 10, fontWeight: '700', textTransform: 'uppercase' }}>Balance</Text>
          <Text style={{ color: filterTotals.balance >= 0 ? T.green : T.red, fontSize: 16, fontWeight: '800' }}>{inr(filterTotals.balance)}</Text>
        </View>
      </View>

      {/* Add transaction form */}
      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 }}>
        <Text style={{ color: T.text, fontWeight: '800', marginBottom: 8 }}>Record Transaction</Text>
        {error && (
          <View style={{ backgroundColor: T.red + '22', borderColor: T.red, borderWidth: 1, borderRadius: 8, padding: 8, marginBottom: 8 }}>
            <Text style={{ color: T.red, fontWeight: '700' }}>{error}</Text>
          </View>
        )}
        <Field label="Customer Name" value={customerName} onChangeText={setCustomerName} T={T} />
        <View style={{ marginBottom: 10 }}>
          <Text style={{ color: T.muted, fontSize: 11, fontWeight: '600', marginBottom: 5, textTransform: 'uppercase', letterSpacing: 0.5 }}>QR Label</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {QR_ENTRIES.map((q) => (
              <TouchableOpacity
                key={q.name}
                onPress={() => setQrLabel(q.qrLabel)}
                activeOpacity={0.8}
                style={{
                  borderWidth: 2,
                  borderColor: qrLabel === q.qrLabel ? T.accent : T.border,
                  backgroundColor: qrLabel === q.qrLabel ? T.accent + '1a' : T.card2,
                  borderRadius: 12,
                  padding: 10,
                  alignItems: 'center',
                }}
              >
                <Image source={q.image} style={{ width: 44, height: 44, borderRadius: 8, marginBottom: 4 }} />
                <Text style={{ color: qrLabel === q.qrLabel ? T.accent : T.text, fontWeight: '700', fontSize: 11, textAlign: 'center' }}>{q.name}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
        <Field label="Amount (₹)" value={amount} onChangeText={setAmount} T={T} keyboardType="decimal-pad" placeholder="0" />
        <View style={{ marginBottom: 10 }}>
          <Text style={{ color: T.muted, fontSize: 11, fontWeight: '600', marginBottom: 5, textTransform: 'uppercase', letterSpacing: 0.5 }}>Type</Text>
          <Chips options={['Credit', 'Debit']} selected={type === 'credit' ? 'Credit' : 'Debit'}
            onSelect={(v) => setType(v === 'Credit' ? 'credit' : 'debit')} T={T} />
        </View>
        <Field label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} T={T} />
        <Field label="Note (optional)" value={note} onChangeText={setNote} T={T} />
        <Btn title={type === 'credit' ? 'Add Credit' : 'Add Debit'} T={T} onPress={save} style={{ marginTop: 10, paddingVertical: 14 }} />
      </View>

      {/* Transactions list */}
      <Text style={{ color: T.text, fontWeight: '800', marginBottom: 6 }}>Transactions ({filtered.length})</Text>
      {filtered.length === 0 ? (
        <Text style={{ color: T.muted, textAlign: 'center', paddingVertical: 20 }}>No transactions yet. Add a credit or debit above.</Text>
      ) : (
        filtered.map((t) => (
          <View key={t.id} style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View>
              <Text style={{ color: T.text, fontWeight: '700' }}>{t.customerName}</Text>
              <Text style={{ color: T.accent, fontSize: 12, fontWeight: '700' }}>{t.qrLabel}</Text>
              <Text style={{ color: T.muted, fontSize: 11, marginTop: 2 }}>
                {[t.date, t.invoiceId || ''].filter(Boolean).join(' \u2022 ')} {t.note ? ` • ${t.note}` : ''}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ color: t.type === 'credit' ? T.green : T.red, fontWeight: '800', fontSize: 15 }}>
                {t.type === 'credit' ? '+' : '–'}{inr(t.amount)}
              </Text>
              <TouchableOpacity onPress={() => del(t.id)} activeOpacity={0.8} style={{ padding: 4 }}>
                <Ionicons name="trash-outline" size={16} color={T.muted} />
              </TouchableOpacity>
            </View>
          </View>
        ))
      )}

      <View style={{ marginTop: 12, flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Btn title="Back Home" variant="ghost" T={T} onPress={() => go('home', {})} style={{ flex: 1, minWidth: 130 }} />
        <Btn title="Customers" variant="outline" T={T} onPress={() => go('customers', {})} style={{ flex: 1, minWidth: 130 }} />
      </View>
    </ScrollView>
  );
}
