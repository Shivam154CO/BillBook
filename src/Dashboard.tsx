import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { dashboardStats, last6Months, calcInvoice, fmtDate, isFutureWork, serviceNameOf, moneyReceivedOn, todayISO, followUpAttentionCount, inr, uid } from './store';
import { Btn, StatCard, BarChart, StatusBadge, ScreenHeader, Empty, ThemeColors } from './ui';
import { AppData, Invoice, ScreenName } from './types';

interface DashboardProps {
  data: AppData;
  updateData: (mutator: (draft: AppData) => void) => void;
  T: ThemeColors;
  go: (name: ScreenName, params?: Record<string, unknown>) => void;
}

export default function Dashboard({ data, updateData, T, go }: DashboardProps) {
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
  const [showPlus, setShowPlus] = useState(false);
  const pendingInvoices = data.invoices
    .filter((i) => !isFutureWork(i) && calcInvoice(i).pending > 0)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .slice(0, 5);

  const markPaid = (inv: Invoice) => {
    const pending = calcInvoice(inv).pending;
    if (pending <= 0) return;
    updateData((d) => {
      const t = d.invoices.find((x) => x.id === inv.id);
      if (!t) return;
      t.payments = t.payments || [];
      t.payments.push({ id: uid(), date: todayISO(), amount: pending, method: 'Cash', note: '' });
      t.nextFollowUp = '';
    });
  };

  const closeAndGo = (name: ScreenName, params: Record<string, unknown> = {}) => {
    setShowPlus(false);
    go(name, params);
  };

  const quickActions = [
    { icon: 'person-add-outline' as const, title: 'Add Customer / Work', sub: 'Name, mobile, service, paid/pending — invoice created instantly', onPress: () => closeAndGo('customerForm', {}) },
    { icon: 'wallet-outline' as const, title: 'Update Payment Status', sub: 'Mark paid (complete) or add money to a pending bill', onPress: () => closeAndGo('invoices', {}) },
    { icon: 'notifications-outline' as const, title: 'Follow-up', sub: followDue > 0 ? `${followDue} follow-up(s) due now` : 'Pending money & future work reminders', onPress: () => closeAndGo('followups', {}) },
    { icon: 'briefcase-outline' as const, title: 'Add Service', sub: 'Saved services appear as suggestions next time', onPress: () => closeAndGo('productForm', {}) },
  ];

  return (
    <View style={{ flex: 1 }}>
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 100 }} showsVerticalScrollIndicator={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: T.accent, fontSize: 12, fontWeight: '800', letterSpacing: 1.5 }}>MY BILLBOOK</Text>
          <Text style={{ color: T.text, fontSize: 20, fontWeight: '800', marginTop: 2 }}>{s.businessName || 'My Business'}</Text>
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
            {followDue > 0 ? `${followDue} follow-up(s) due — tap` : 'No follow-ups due'}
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
        <Btn title="Add Customer" T={T} onPress={() => go('customerForm', {})} style={{ flex: 1, minWidth: 140 }} />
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
                  <Text style={{ color: T.muted, fontSize: 12, marginTop: 2 }}>{[serviceNameOf(inv), inv.number, fmtDate(inv.date)].filter(Boolean).join(' • ')}</Text>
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

    {/* Floating + quick-action button */}
    {!showPlus && (
      <TouchableOpacity
        onPress={() => setShowPlus(true)}
        activeOpacity={0.85}
        style={{ position: 'absolute', right: 16, bottom: 20, width: 58, height: 58, borderRadius: 29, backgroundColor: T.accent, alignItems: 'center', justifyContent: 'center', elevation: 8, shadowColor: T.text, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.25, shadowRadius: 8 }}
      >
        <Ionicons name="add" size={30} color={T.onAccent} />
      </TouchableOpacity>
    )}

    {showPlus && (
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }}>
        <TouchableOpacity style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} activeOpacity={1} onPress={() => setShowPlus(false)} />
        <View style={{ backgroundColor: T.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderColor: T.border, borderWidth: 1, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 26, maxHeight: '88%' }}>
          <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: T.border, alignSelf: 'center', marginBottom: 12 }} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <Text style={{ color: T.text, fontSize: 19, fontWeight: '800' }}>Quick Actions</Text>
            <TouchableOpacity onPress={() => setShowPlus(false)} activeOpacity={0.8} style={{ backgroundColor: T.chip, borderColor: T.border, borderWidth: 1, borderRadius: 14, width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="close" size={18} color={T.text} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {quickActions.map((a) => (
              <TouchableOpacity key={a.title} onPress={a.onPress} activeOpacity={0.8} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: T.card2, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 13, marginBottom: 10 }}>
                <View style={{ backgroundColor: T.accent + '26', borderRadius: 22, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={a.icon} size={22} color={T.accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: T.text, fontWeight: '800', fontSize: 15 }}>{a.title}</Text>
                  <Text style={{ color: T.muted, fontSize: 12, marginTop: 2 }}>{a.sub}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={T.muted} />
              </TouchableOpacity>
            ))}

            <Text style={{ color: T.text, fontWeight: '800', fontSize: 15, marginTop: 6, marginBottom: 4 }}>Pending Payments — mark complete</Text>
            {pendingInvoices.length === 0 ? (
              <Text style={{ color: T.muted, fontSize: 13, marginBottom: 6 }}>No pending payments. All bills are fully paid.</Text>
            ) : (
              pendingInvoices.map((inv) => {
                const pending = calcInvoice(inv).pending;
                return (
                  <View key={inv.id} style={{ flexDirection: 'column', gap: 6, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: T.border }}>
                    <TouchableOpacity onPress={() => closeAndGo('invoiceView', { invoiceId: inv.id, openPay: true })} activeOpacity={0.8} style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'nowrap' }}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={{ color: T.text, fontWeight: '700' }} numberOfLines={1}>{inv.customerName}</Text>
                          <Text style={{ color: T.muted, fontSize: 11, marginTop: 1 }} numberOfLines={1}>
                            {[inv.number, serviceNameOf(inv), fmtDate(inv.date)].filter(Boolean).join(' \u2022 ')}
                          </Text>
                        </View>
                        <Text style={{ color: T.amber, fontWeight: '800', fontSize: 13, flexShrink: 0, marginLeft: 6 }} numberOfLines={1}>{inr(pending)} pending</Text>
                      </View>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => markPaid(inv)} activeOpacity={0.85} style={{ backgroundColor: T.green, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, alignSelf: 'flex-start' }}>
                      <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 12 }}>Mark Paid</Text>
                    </TouchableOpacity>
                  </View>
                );
              })
            )}
            <Btn title="Close" variant="ghost" T={T} onPress={() => setShowPlus(false)} style={{ marginTop: 8 }} />
          </ScrollView>
        </View>
      </View>
    )}
    </View>
  );
}