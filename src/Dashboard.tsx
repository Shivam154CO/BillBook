import React from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { dashboardStats, last6Months, calcInvoice, fmtDate, isFutureWork, serviceNameOf, moneyReceivedOn, todayISO, followUpAttentionCount, inr } from './store';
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
    .filter((i) => !isFutureWork(i))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    .slice(0, 5);
  const futureWorks = data.invoices
    .filter(isFutureWork)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const receivedToday = moneyReceivedOn(data.invoices, todayISO());
  const followDue = followUpAttentionCount(data.invoices);

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: T.accent, fontSize: 12, fontWeight: '800', letterSpacing: 1.5 }}>MY BILLBOOK</Text>
          <Text style={{ color: T.text, fontSize: 26, fontWeight: '800', marginTop: 2 }}>{s.businessName || 'My Business'}</Text>
          <Text style={{ color: T.muted, marginBottom: 16 }}>
            {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </Text>
        </View>
        <TouchableOpacity onPress={() => go('followups', {})} activeOpacity={0.8} style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 18, width: 46, height: 46, alignItems: 'center', justifyContent: 'center', marginTop: 4 }}>
          <Ionicons name={followDue > 0 ? 'notifications' : 'notifications-outline'} size={22} color={followDue > 0 ? T.amber : T.muted} />
          {followDue > 0 && (
            <View style={{ position: 'absolute', top: -6, right: -6, backgroundColor: T.red, borderRadius: 10, minWidth: 20, height: 20, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>{followDue > 99 ? '99+' : followDue}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {(receivedToday > 0 || followDue > 0) && (
        <TouchableOpacity onPress={() => go('followups', {})} activeOpacity={0.85} style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 13, marginBottom: 12, flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <Text style={{ color: T.muted, fontSize: 13 }}>Received today <Text style={{ color: T.green, fontWeight: '800' }}>{inr(receivedToday)}</Text></Text>
          <Text style={{ color: followDue > 0 ? T.amber : T.muted, fontSize: 13, fontWeight: '700' }}>
            {followDue > 0 ? `${followDue} follow-up(s) due \u2014 tap` : 'No follow-ups due'}
          </Text>
        </TouchableOpacity>
      )}

      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        <StatCard label="Total Sales" value={stats.sales.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} T={T} color={T.accent} />
        <StatCard label="Received" value={stats.received.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} T={T} color={T.green} />
      </View>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        <StatCard label="Pending" value={stats.pending.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} T={T} color={T.amber} />
        <StatCard label="Invoices" value={String(stats.count)} sub={`This month: ${stats.monthSales.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} T={T} color={T.accent2} />
      </View>

      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <Btn title="Add Customer / Work" T={T} onPress={() => go('customerForm', {})} style={{ flex: 1, minWidth: 150 }} />
        <Btn title="Customers" T={T} variant="blue" onPress={() => go('customers', {})} style={{ flex: 1, minWidth: 140 }} />
      </View>
      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
        <Btn title="All Invoices" T={T} variant="outline" onPress={() => go('invoices', {})} style={{ flex: 1, minWidth: 140 }} />
        <Btn title="Reports" T={T} variant="outline" onPress={() => go('reports', {})} style={{ flex: 1, minWidth: 140 }} />
      </View>

      {futureWorks.length > 0 && (
        <>
          <ScreenHeader title="Future Work" T={T} />
          {futureWorks.slice(0, 5).map((inv) => (
            <TouchableOpacity
              key={inv.id}
              onPress={() => go('invoiceView', { invoiceId: inv.id })}
              activeOpacity={0.8}
              style={{ backgroundColor: T.card, borderColor: T.amber, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 10 }}
            >
              <Text style={{ color: T.text, fontWeight: '700', fontSize: 15 }}>{inv.customerName}</Text>
              <Text style={{ color: T.muted, fontSize: 12, marginTop: 2 }}>
                {[serviceNameOf(inv), inv.customerMobile, fmtDate(inv.date)].filter(Boolean).join(' \u2022 ')}
                {'  '}<Text style={{ color: T.amber, fontWeight: '700' }}>Tap to start work</Text>
              </Text>
            </TouchableOpacity>
          ))}
        </>
      )}

      <BarChart data={chart} T={T} />

      <ScreenHeader title="Recent Invoices" T={T} />
      {recent.length === 0 ? (
        <Empty
          title="No invoices yet"
          T={T}
          actionTitle="Add Customer / Work"
          onAction={() => go('customerForm', {})}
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
                  <Text style={{ color: T.muted, fontSize: 12, marginTop: 2 }}>{[serviceNameOf(inv), inv.number, fmtDate(inv.date)].filter(Boolean).join(' \u2022 ')}</Text>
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