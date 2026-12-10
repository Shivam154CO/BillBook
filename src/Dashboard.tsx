import React from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { dashboardStats, last6Months, calcInvoice, fmtDate } from './store';
import { Btn, StatCard, BarChart, StatusBadge, ScreenHeader, Empty, ThemeColors } from './ui';
import { AppData, Invoice, ScreenName } from './types';

interface DashboardProps {
  data: AppData;
  T: ThemeColors;
  go: (name: ScreenName, params?: Record<string, unknown>) => void;
}

export default function Dashboard({ data, T, go }: DashboardProps) {
  const s = data.settings;
  const stats = dashboardStats(data.invoices);
  const chart = last6Months(data.invoices);
  const recent = [...data.invoices]
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    .slice(0, 5);

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
      <Text style={{ color: T.accent, fontSize: 12, fontWeight: '800', letterSpacing: 1.5 }}>MY BILLBOOK</Text>
      <Text style={{ color: T.text, fontSize: 26, fontWeight: '800', marginTop: 2 }}>{s.businessName || 'My Business'}</Text>
      <Text style={{ color: T.muted, marginBottom: 16 }}>
        {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
      </Text>

      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        <StatCard label="Total Sales" value={stats.sales.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} T={T} color={T.accent} />
        <StatCard label="Received" value={stats.received.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} T={T} color={T.green} />
      </View>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        <StatCard label="Pending" value={stats.pending.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} T={T} color={T.amber} />
        <StatCard label="Invoices" value={String(stats.count)} sub={`This month: ${stats.monthSales.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} T={T} color={T.accent2} />
      </View>

      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <Btn title="Create Invoice" T={T} onPress={() => go('invoiceForm', {})} style={{ flex: 1, minWidth: 140 }} />
        <Btn title="Add Customer" T={T} variant="blue" onPress={() => go('customerForm', {})} style={{ flex: 1, minWidth: 140 }} />
      </View>
      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
        <Btn title="All Invoices" T={T} variant="outline" onPress={() => go('invoices', {})} style={{ flex: 1, minWidth: 140 }} />
        <Btn title="Reports" T={T} variant="outline" onPress={() => go('reports', {})} style={{ flex: 1, minWidth: 140 }} />
      </View>

      <BarChart data={chart} T={T} />

      <ScreenHeader title="Recent Invoices" T={T} />
      {recent.length === 0 ? (
        <Empty
          title="No invoices yet"
          msg="Create your first invoice to start tracking sales and payments."
          T={T}
          actionTitle="Create Invoice"
          onAction={() => go('invoiceForm', {})}
        />
      ) : (
        recent.map((inv) => {
          const c = calcInvoice(inv);
          return (
            <TouchableOpacity
              key={inv.id}
              onPress={() => go('invoiceView', { invoiceId: inv.id })}
              activeOpacity={0.8}
              style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 10 }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: T.text, fontWeight: '700', fontSize: 15 }}>{inv.customerName}</Text>
                  <Text style={{ color: T.muted, fontSize: 12, marginTop: 2 }}>{inv.number} \u2022 {fmtDate(inv.date)}</Text>
                </View>
                <StatusBadge status={c.status} T={T} />
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}>
                <Text style={{ color: T.muted, fontSize: 12 }}>Total {c.grand.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
                <Text
                  style={{
                    color: c.pending > 0 ? T.amber : T.green,
                    fontSize: 12,
                    fontWeight: '700',
                  }}
                >
                  {c.pending > 0 ? `Pending ${c.pending.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'Fully paid'}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })
      )}
      {recent.length > 0 && (
        <Btn title="View All Invoices" variant="outline" T={T} onPress={() => go('invoices', {})} />
      )}
    </ScrollView>
  );
}