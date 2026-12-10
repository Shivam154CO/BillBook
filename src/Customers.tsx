import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert, TextInput } from 'react-native';
import { customerTotals, calcInvoice, fmtDate, inr, uid } from './store';
import { Btn, Field, ScreenHeader, Empty, StatusBadge, ThemeColors } from './ui';
import { AppData, Customer, Invoice, ScreenName } from './types';

interface CustomerListProps {
  data: AppData;
  updateData: (mutator: (draft: AppData) => void) => void;
  T: ThemeColors;
  go: (name: ScreenName, params?: Record<string, unknown>) => void;
}

export function CustomerList({ data, updateData, T, go }: CustomerListProps) {
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const query = q.trim().toLowerCase();
    return data.customers
      .filter((c) => !query || c.name.toLowerCase().includes(query) || (c.mobile || '').includes(query))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [data.customers, q]);

  const del = (c: Customer) => {
    const t = customerTotals(data.invoices, c.id);
    Alert.alert(
      'Delete Customer?',
      t.count > 0
        ? `${c.name} has ${t.count} invoice(s). Deleting the customer keeps those invoices (with the name on them). Continue?`
        : `Delete ${c.name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => updateData((d) => { d.customers = d.customers.filter((x) => x.id !== c.id); }) },
      ]
    );
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110 }} showsVerticalScrollIndicator={false}>
        <Text style={{ color: T.text, fontSize: 24, fontWeight: '800' }}>Customers</Text>
        <Text style={{ color: T.muted, marginBottom: 12 }}>{data.customers.length} saved customer(s)</Text>
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Search customers..."
          placeholderTextColor={T.muted}
          style={{ backgroundColor: T.input, borderColor: T.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 11, color: T.text, fontSize: 15, marginBottom: 12 }}
        />
        {list.length === 0 ? (
          <Empty
            title="No customers yet"
            msg={q ? 'No customer matches your search.' : 'Add customers once and reuse them on every invoice.'}
            T={T}
            actionTitle="Add Customer"
            onAction={() => go('customerForm', {})}
          />
        ) : (
          list.map((c) => {
            const t = customerTotals(data.invoices, c.id);
            return (
              <View key={c.id} style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 10 }}>
                <TouchableOpacity onPress={() => go('customerDetail', { customerId: c.id })} activeOpacity={0.8}>
                  <Text style={{ color: T.text, fontWeight: '700', fontSize: 16 }}>{c.name}</Text>
                  <Text style={{ color: T.muted, fontSize: 12, marginTop: 2 }}>
                    {[c.mobile, c.gstin ? 'GSTIN: ' + c.gstin : ''].filter(Boolean).join('  \u2022  ') || 'No contact details'}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 16, marginTop: 8, flexWrap: 'wrap' }}>
                    <Text style={{ color: T.muted, fontSize: 12 }}>
                      Purchases <Text style={{ color: T.text, fontWeight: '700' }}>{inr(t.purchases)}</Text>
                    </Text>
                    <Text style={{ color: T.muted, fontSize: 12 }}>
                      Outstanding <Text style={{ color: t.outstanding > 0 ? T.amber : T.green, fontWeight: '700' }}>{inr(t.outstanding)}</Text>
                    </Text>
                    <Text style={{ color: T.muted, fontSize: 12 }}>{t.count} invoice(s)</Text>
                  </View>
                </TouchableOpacity>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                  <Btn title="View" T={T} variant="blue" onPress={() => go('customerDetail', { customerId: c.id })} style={{ flex: 1, minWidth: 80, paddingVertical: 8 }} />
                  <Btn title="Edit" T={T} variant="outline" onPress={() => go('customerForm', { customerId: c.id })} style={{ flex: 1, minWidth: 80, paddingVertical: 8 }} />
                  <Btn title="Delete" T={T} variant="danger" onPress={() => del(c)} style={{ flex: 1, minWidth: 80, paddingVertical: 8 }} />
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

export function CustomerForm({ data, updateData, T, go, customerId }: { data: AppData; updateData: (mutator: (draft: AppData) => void) => void; T: ThemeColors; go: (name: ScreenName, params?: Record<string, unknown>) => void; customerId?: string }) {
  const existing = customerId ? data.customers.find((c) => c.id === customerId) : null;
  const [name, setName] = useState(existing?.name || '');
  const [mobile, setMobile] = useState(existing?.mobile || '');
  const [address, setAddress] = useState(existing?.address || '');
  const [gstin, setGstin] = useState(existing?.gstin || '');
  const [error, setError] = useState('');

  const save = () => {
    if (!name.trim()) return setError('Customer name is required.');
    updateData((d) => {
      if (existing) {
        const c = d.customers.find((x) => x.id === existing.id);
        if (c) { c.name = name.trim(); c.mobile = mobile.trim(); c.address = address.trim(); c.gstin = gstin.trim(); }
      } else {
        d.customers.unshift({ id: uid(), name: name.trim(), mobile: mobile.trim(), address: address.trim(), gstin: gstin.trim(), createdAt: new Date().toISOString() });
      }
    });
    go('customers', {});
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      <ScreenHeader title={existing ? 'Edit Customer' : 'Add Customer'} T={T} onBack={() => go('customers', {})} />
      {error && (
        <View style={{ backgroundColor: T.red + '22', borderColor: T.red, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 }}>
          <Text style={{ color: T.red, fontWeight: '700' }}>{error}</Text>
        </View>
      )}
      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14 }}>
        <Field label="Customer Name *" value={name} onChangeText={setName} T={T} placeholder="Full name" />
        <Field label="Mobile Number" value={mobile} onChangeText={setMobile} T={T} placeholder="98765 43210" keyboardType="phone-pad" />
        <Field label="Address" value={address} onChangeText={setAddress} T={T} placeholder="Address" multiline />
        <Field label="GSTIN (optional)" value={gstin} onChangeText={setGstin} T={T} placeholder="GSTIN" />
      </View>
      <Btn title={existing ? 'Save Changes' : 'Add Customer'} T={T} onPress={save} style={{ marginTop: 14, paddingVertical: 14 }} />
      <Btn title="Cancel" variant="ghost" T={T} onPress={() => go('customers', {})} style={{ marginTop: 6 }} />
    </ScrollView>
  );
}

export function CustomerDetail({ data, T, go, customerId }: { data: AppData; T: ThemeColors; go: (name: ScreenName, params?: Record<string, unknown>) => void; customerId: string }) {
  const c = data.customers.find((x) => x.id === customerId);
  if (!c) return <View style={{ padding: 16 }}><ScreenHeader title="Customer not found" T={T} onBack={() => go('customers', {})} /></View>;
  const t = customerTotals(data.invoices, c.id);
  const invs = data.invoices.filter((i) => i.customerId === c.id).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      <ScreenHeader title={c.name} subtitle={[c.mobile, c.gstin ? 'GSTIN: ' + c.gstin : ''].filter(Boolean).join('  \u2022  ')} T={T} onBack={() => go('customers', {})} />
      {c.address && <Text style={{ color: T.muted, marginBottom: 12 }}>{c.address}</Text>}
      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <View style={{ flex: 1, minWidth: 140, backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14 }}>
          <Text style={{ color: T.muted, fontSize: 11, fontWeight: '700' }}>TOTAL PURCHASES</Text>
          <Text style={{ color: T.text, fontSize: 18, fontWeight: '800', marginTop: 4 }}>{inr(t.purchases)}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 140, backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14 }}>
          <Text style={{ color: T.muted, fontSize: 11, fontWeight: '700' }}>OUTSTANDING</Text>
          <Text style={{ color: t.outstanding > 0 ? T.amber : T.green, fontSize: 18, fontWeight: '800', marginTop: 4 }}>{inr(t.outstanding)}</Text>
        </View>
      </View>
      <Btn title="Edit Customer" variant="outline" T={T} onPress={() => go('customerForm', { customerId: c.id })} style={{ marginBottom: 16 }} />
      <ScreenHeader title="Invoice History" T={T} />
      {invs.length === 0 ? (
        <Empty title="No invoices yet" msg={`No invoices for ${c.name} yet.`} T={T} actionTitle="Create Invoice" onAction={() => go('invoiceForm', {})} />
      ) : (
        invs.map((inv) => {
          const cc = calcInvoice(inv);
          return (
            <TouchableOpacity key={inv.id} onPress={() => go('invoiceView', { invoiceId: inv.id })} activeOpacity={0.8} style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 10 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <View>
                  <Text style={{ color: T.text, fontWeight: '700' }}>{inv.number}</Text>
                  <Text style={{ color: T.muted, fontSize: 12 }}>{fmtDate(inv.date)}</Text>
                </View>
                <StatusBadge status={cc.status} T={T} />
              </View>
              <Text style={{ color: T.muted, fontSize: 12, marginTop: 8 }}>
                Total {inr(cc.grand)} \u2022 Paid {inr(cc.paid)} \u2022{' '}
                <Text style={{ color: cc.pending > 0 ? T.amber : T.green, fontWeight: '700' }}>Pending {inr(cc.pending)}</Text>
              </Text>
            </TouchableOpacity>
          );
        })
      )}
    </ScrollView>
  );
}