import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { filterByRange, bucketsByRange, dashboardStats, topCustomers, calcInvoice, inr, isFutureWork, dailySalesReport, weeklySalesReport, moneyReceivedOn, todayISO } from './store';
import { buildInvoicesCsv, shareTextFile, shareReportPdf } from './pdf';
import { Btn, Chips, ScreenHeader, StatCard, BarChart, Row, Empty, ThemeColors } from './ui';
import { AppData, Invoice, ScreenName } from './types';

const RANGES = [
  { label: 'Today', value: 'today' },
  { label: 'This Week', value: 'week' },
  { label: 'This Month', value: 'month' },
  { label: 'This Year', value: 'year' },
  { label: 'All Time', value: 'all' },
];

interface ReportsProps {
  data: AppData;
  T: ThemeColors;
  go: (name: ScreenName, params?: Record<string, unknown>) => void;
}

export default function Reports({ data, T, go }: ReportsProps) {
  const [range, setRange] = useState<typeof RANGES[number]['value']>('month');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const filtered = useMemo(() => filterByRange(data.invoices, range).filter((i) => !isFutureWork(i)), [data.invoices, range]);
  const stats = useMemo(() => dashboardStats(filtered), [filtered]);
  const buckets = useMemo(() => bucketsByRange(filtered, range === 'all' ? 'month' : range), [filtered, range]);
  const top = useMemo(() => topCustomers(filtered, 5), [filtered]);
  const counts = useMemo(() => {
    let paid = 0, partial = 0, unpaid = 0;
    filtered.forEach((i) => {
      const s = calcInvoice(i).status;
      if (s === 'Paid') paid++;
      else if (s === 'Partially Paid') partial++;
      else unpaid++;
    });
    return { paid, partial, unpaid };
  }, [filtered]);

  const rangeLabel = RANGES.find((r) => r.value === range)?.label || range;
  const daily = useMemo(() => dailySalesReport(data.invoices, 7), [data.invoices]);
  const weekly = useMemo(() => weeklySalesReport(data.invoices, 8), [data.invoices]);
  const receivedToday = moneyReceivedOn(data.invoices, todayISO());
  const dailyMax = Math.max(1, ...daily.map((d) => d.sales));
  const weeklyMax = Math.max(1, ...weekly.map((w) => w.sales));

  const exportCsv = async () => {
    setBusy(true);
    setMsg('');
    try {
      const csv = buildInvoicesCsv(filtered);
      const d = new Date().toISOString().slice(0, 10);
      await shareTextFile(`billbook-report-${range}-${d}.csv`, csv, 'text/csv');
    } catch (e) {
      setMsg(`CSV export failed: ${e instanceof Error ? e.message : String(e)}`);
    }
    setBusy(false);
  };

  const exportPdf = async () => {
    setBusy(true);
    setMsg('');
    try {
      await shareReportPdf('My BillBook \u2014 Sales Report', `${rangeLabel} (${filtered.length} invoices)`, filtered, stats, top);
    } catch (e) {
      setMsg(`PDF export failed: ${e instanceof Error ? e.message : String(e)}`);
    }
    setBusy(false);
  };

  if (data.invoices.filter((i) => !isFutureWork(i)).length === 0) {
    return (
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <ScreenHeader title="Reports & Analytics" T={T} onBack={() => go('home', {})} />
        <Empty title="No data yet" msg="Add customers/work first \u2014 reports will appear here automatically." T={T} actionTitle="Add Customer / Work" onAction={() => go('customerForm', {})} />
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      <ScreenHeader title="Reports & Analytics" T={T} onBack={() => go('home', {})} />
      <Chips options={RANGES} selected={range} onSelect={(v) => setRange(v as typeof RANGES[number]['value'])} T={T} />
      {msg && (
        <View style={{ backgroundColor: T.red + '22', borderColor: T.red, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 }}>
          <Text style={{ color: T.red }}>{msg}</Text>
        </View>
      )}

      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        <StatCard label="Sales" value={inr(stats.sales)} sub={rangeLabel} T={T} color={T.accent} />
        <StatCard label="Received" value={inr(stats.received)} T={T} color={T.green} />
      </View>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        <StatCard label="Pending" value={inr(stats.pending)} T={T} color={T.amber} />
        <StatCard label="Invoices" value={String(stats.count)} T={T} color={T.accent2} />
      </View>

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 }}>
        <Text style={{ color: T.text, fontWeight: '800', marginBottom: 8 }}>Paid vs Unpaid</Text>
        <Row label="Paid" value={String(counts.paid)} T={T} color={T.green} />
        <Row label="Partially Paid" value={String(counts.partial)} T={T} color={T.amber} />
        <Row label="Unpaid" value={String(counts.unpaid)} T={T} color={T.red} />
        <Row label="Money received today" value={inr(receivedToday)} T={T} bold color={T.green} />
        <View style={{ flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', marginTop: 8, backgroundColor: T.chip }}>
          {stats.count > 0 && counts.paid > 0 && <View style={{ flex: counts.paid, backgroundColor: T.green }} />}
          {stats.count > 0 && counts.partial > 0 && <View style={{ flex: counts.partial, backgroundColor: T.amber }} />}
          {stats.count > 0 && counts.unpaid > 0 && <View style={{ flex: counts.unpaid, backgroundColor: T.red }} />}
        </View>
      </View>

      <BarChart data={buckets} T={T} />

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 }}>
        <Text style={{ color: T.text, fontWeight: '800', marginBottom: 2 }}>Day-wise Sales \u2014 Last 7 Days</Text>
        <Text style={{ color: T.muted, fontSize: 12, marginBottom: 10 }}>By invoice date. Tap a day to see its invoices.</Text>
        {daily.map((d) => (
          <TouchableOpacity key={d.date} onPress={() => go('invoices', { focusFrom: d.date, focusTo: d.date })} activeOpacity={0.8} style={{ paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: T.border }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: T.text, fontWeight: '700' }}>{d.label}</Text>
              <Text style={{ color: T.accent, fontWeight: '800' }}>{inr(d.sales)}</Text>
            </View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: T.chip, marginTop: 6, overflow: 'hidden' }}>
              <View style={{ height: 6, width: `${Math.round((d.sales / dailyMax) * 100)}%`, backgroundColor: T.accent2, borderRadius: 3 }} />
            </View>
            <Text style={{ color: T.muted, fontSize: 12, marginTop: 5 }}>
              {d.count} invoice(s) \u2022 Received {inr(d.received)} \u2022 <Text style={{ color: d.pending > 0 ? T.amber : T.green, fontWeight: '700' }}>Pending {inr(d.pending)}</Text>
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 }}>
        <Text style={{ color: T.text, fontWeight: '800', marginBottom: 2 }}>Week-wise Sales \u2014 Last 8 Weeks</Text>
        <Text style={{ color: T.muted, fontSize: 12, marginBottom: 10 }}>Monday to Sunday weeks, by invoice date. Tap a week to see its invoices.</Text>
        {weekly.map((w) => (
          <TouchableOpacity key={w.from} onPress={() => go('invoices', { focusFrom: w.from, focusTo: w.to })} activeOpacity={0.8} style={{ paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: T.border }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: T.text, fontWeight: '700' }}>{w.label}</Text>
              <Text style={{ color: T.accent, fontWeight: '800' }}>{inr(w.sales)}</Text>
            </View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: T.chip, marginTop: 6, overflow: 'hidden' }}>
              <View style={{ height: 6, width: `${Math.round((w.sales / weeklyMax) * 100)}%`, backgroundColor: T.accent2, borderRadius: 3 }} />
            </View>
            <Text style={{ color: T.muted, fontSize: 12, marginTop: 5 }}>
              {w.count} invoice(s) \u2022 Received {inr(w.received)} \u2022 <Text style={{ color: w.pending > 0 ? T.amber : T.green, fontWeight: '700' }}>Pending {inr(w.pending)}</Text>
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 }}>
        <Text style={{ color: T.text, fontWeight: '800', marginBottom: 8 }}>Top Customers</Text>
        {top.length === 0 ? (
          <Text style={{ color: T.muted }}>No sales in this period.</Text>
        ) : (
          top.map((t, i) => (
            <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: T.border }}>
              <Text style={{ color: T.text, fontWeight: '600' }}>{i + 1}. {t.name}</Text>
              <Text style={{ color: T.muted, fontSize: 12 }}>
                {inr(t.purchases)} {' '}
                <Text style={{ color: t.pending > 0 ? T.amber : T.green }}>\u2022 pending {inr(t.pending)}</Text>
              </Text>
            </View>
          ))
        )}
      </View>

      <Text style={{ color: T.text, fontWeight: '800', marginBottom: 8 }}>Export Reports</Text>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        <Btn title={busy ? 'Working...' : 'Export PDF'} T={T} disabled={busy} onPress={exportPdf} style={{ flex: 1, minWidth: 140 }} />
        <Btn title={busy ? 'Working...' : 'Export CSV'} T={T} variant="blue" disabled={busy} onPress={exportCsv} style={{ flex: 1, minWidth: 140 }} />
      </View>
      <Text style={{ color: T.muted, fontSize: 12, marginTop: 8 }}>Exports include the selected period ({rangeLabel}): {filtered.length} invoice(s).</Text>
    </ScrollView>
  );
}