import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert, TextInput } from 'react-native';
import { customerTotals, calcInvoice, fmtDate, inr, uid, num, todayISO, nextInvoiceNumber, pastServiceTypes, serviceNameOf, isFutureWork, upsertCustomer } from './store';
import { Btn, Field, Chips, ScreenHeader, Empty, Row, StatusBadge, ThemeColors } from './ui';
import { AppData, Customer, ScreenName } from './types';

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
      .filter((c) => {
        if (!query) return true;
        if (c.name.toLowerCase().includes(query) || (c.mobile || '').includes(query)) return true;
        return data.invoices.some(
          (i) => i.customerId === c.id && serviceNameOf(i).toLowerCase().includes(query)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [data.customers, data.invoices, q]);

  const del = (c: Customer) => {
    const t = customerTotals(data.invoices, c.id);
    const futureCount = data.invoices.filter((i) => i.customerId === c.id && isFutureWork(i)).length;
    Alert.alert(
      'Delete Customer?',
      t.count > 0 || futureCount > 0
        ? `${c.name} has ${t.count} invoice(s)${futureCount ? ` and ${futureCount} future work(s)` : ''}. Deleting the customer keeps those records (with the name on them). Continue?`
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
        <Text style={{ color: T.muted, marginBottom: 12 }}>{data.customers.length} saved customer(s) \u2022 adding a customer also creates their invoice</Text>
        <TextInput
          value={q}
          onChangeText={setQ}
          style={{ backgroundColor: T.input, borderColor: T.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 11, color: T.text, fontSize: 15, marginBottom: 12 }}
        />
        {list.length === 0 ? (
          <Empty
            title="No customers yet"
            T={T}
            actionTitle="Add Customer"
            onAction={() => go('customerForm', {})}
          />
        ) : (
          list.map((c) => {
            const t = customerTotals(data.invoices, c.id);
            const mine = data.invoices.filter((i) => i.customerId === c.id);
            const future = mine.filter(isFutureWork).sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
            const lastService = [...mine].sort((a, b) => String(b.date).localeCompare(String(a.date))).map(serviceNameOf).find(Boolean);
            return (
              <View key={c.id} style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 10 }}>
                <TouchableOpacity onPress={() => go('customerDetail', { customerId: c.id })} activeOpacity={0.8}>
                  <Text style={{ color: T.text, fontWeight: '700', fontSize: 16 }}>{c.name}</Text>
                  <Text style={{ color: T.muted, fontSize: 12, marginTop: 2 }}>
                    {[c.mobile, future ? `Future work: ${serviceNameOf(future)}` : lastService ? `Service: ${lastService}` : ''].filter(Boolean).join('  \u2022  ') || 'No contact details'}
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
                  <Btn title="View" T={T} variant="blue" onPress={() => go('customerDetail', { customerId: c.id })} style={{ flex: 1, minWidth: 70, paddingVertical: 8 }} />
                  <Btn title="+ Work" T={T} onPress={() => go('customerForm', { workCustomerId: c.id })} style={{ flex: 1, minWidth: 70, paddingVertical: 8 }} />
                  <Btn title="Edit" T={T} variant="outline" onPress={() => go('customerForm', { customerId: c.id })} style={{ flex: 1, minWidth: 70, paddingVertical: 8 }} />
                  <Btn title="Delete" T={T} variant="danger" onPress={() => del(c)} style={{ flex: 1, minWidth: 70, paddingVertical: 8 }} />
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

interface CustomerFormProps {
  data: AppData;
  updateData: (mutator: (draft: AppData) => void) => void;
  T: ThemeColors;
  go: (name: ScreenName, params?: Record<string, unknown>) => void;
  customerId?: string;
  workCustomerId?: string;
}

export function CustomerForm({ data, updateData, T, go, customerId, workCustomerId }: CustomerFormProps) {
  const existing = customerId ? data.customers.find((c) => c.id === customerId) : null;
  const prefill = !existing && workCustomerId ? data.customers.find((c) => c.id === workCustomerId) : null;
  const [name, setName] = useState(existing?.name || prefill?.name || '');
  const [mobile, setMobile] = useState(existing?.mobile || prefill?.mobile || '');
  const [service, setService] = useState('');
  const [mode, setMode] = useState<'today' | 'future'>('today');
  const [paid, setPaid] = useState('');
  const [pending, setPending] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const services = useMemo(() => pastServiceTypes(data), [data]);
  const total = num(paid) + num(pending);

  // If the typed mobile matches a saved customer, offer to fill their name.
  const mobileMatch = useMemo(() => {
    const digits = mobile.replace(/[^0-9]/g, '');
    if (digits.length < 7) return null;
    return data.customers.find((c) => (c.mobile || '').replace(/[^0-9]/g, '') === digits && c.id !== workCustomerId) || null;
  }, [data.customers, mobile, workCustomerId]);

  if (existing) {
    const saveEdit = () => {
      if (!name.trim()) return setError('Customer name is required.');
      updateData((d) => {
        const c = d.customers.find((x) => x.id === existing.id);
        if (c) { c.name = name.trim(); c.mobile = mobile.trim(); }
      });
      go('customers', {});
    };
    return (
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <ScreenHeader title="Edit Customer" T={T} onBack={() => go('customers', {})} />
        {error && (
          <View style={{ backgroundColor: T.red + '22', borderColor: T.red, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 }}>
            <Text style={{ color: T.red, fontWeight: '700' }}>{error}</Text>
          </View>
        )}
        <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14 }}>
          <Field label="Customer Name *" value={name} onChangeText={setName} T={T} />
          <Field label="Mobile Number" value={mobile} onChangeText={setMobile} T={T} keyboardType="phone-pad" />
        </View>
        <Btn title="Save Changes" T={T} onPress={saveEdit} style={{ marginTop: 14, paddingVertical: 14 }} />
        <Btn title="Cancel" variant="ghost" T={T} onPress={() => go('customers', {})} style={{ marginTop: 6 }} />
      </ScrollView>
    );
  }

  const save = () => {
    setError('');
    if (!name.trim()) return setError('Customer name is required.');
    if (!service.trim()) return setError('Service type is required (e.g. Haircut, Repair, Consultation).');
    const paidAmt = roundAmt(paid);
    const pendingAmt = roundAmt(pending);
    const isFuture = mode === 'future';
    if (!isFuture) {
      if (num(paid) < 0 || num(pending) < 0) return setError('Paid and pending amounts cannot be negative.');
      if (paidAmt + pendingAmt <= 0) return setError('Enter Paid Amount or Pending Amount \u2014 or choose Future Work if the work/money is later.');
    }
    const totalAmt = isFuture ? 0 : roundAmt(paidAmt + pendingAmt);
    let savedInvoiceId: string | null = null;
    updateData((d) => {
      const cid = upsertCustomer(d, name, mobile);
      const cust = d.customers.find((c) => c.id === cid);
      savedInvoiceId = uid();
      let number = '';
      if (!isFuture) {
        const nxt = nextInvoiceNumber(d.invoices, d.settings);
        number = nxt.number;
        d.settings.nextSeq = nxt.seq + 1;
      }
      d.invoices.unshift({
        id: savedInvoiceId,
        number,
        customerId: cid,
        customerName: name.trim(),
        customerMobile: mobile.trim(),
        customerAddress: cust?.address || '',
        customerGstin: '',
        business: { ...d.settings },
        date: todayISO(),
        dueDate: '',
        items: [{ id: uid(), name: service.trim(), qty: 1, price: totalAmt, discount: 0, gst: 0 }],
        notes: note.trim(),
        paymentMethod: 'Cash',
        payments: !isFuture && paidAmt > 0
          ? [{ id: uid(), date: todayISO(), amount: paidAmt, method: 'Cash', note: '' }]
          : [],
        createdAt: new Date().toISOString(),
        workType: isFuture ? 'future' : 'invoice',
        serviceType: service.trim(),
      });
    });
    setTimeout(() => { if (savedInvoiceId) go('invoiceView', { invoiceId: savedInvoiceId }); }, 60);
  };

  const roundAmt = (v: string | number) => Math.round(num(v) * 100) / 100;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      <ScreenHeader
        title={prefill ? `Add Work \u2014 ${prefill.name}` : 'Add Customer'}
        subtitle={prefill ? 'Creates a new invoice for this customer right away.' : 'Saving creates the invoice directly \u2014 no separate invoice step.'}
        T={T}
        onBack={() => go('customers', {})}
      />
      {error && (
        <View style={{ backgroundColor: T.red + '22', borderColor: T.red, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 }}>
          <Text style={{ color: T.red, fontWeight: '700' }}>{error}</Text>
        </View>
      )}

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 }}>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Btn title="Today's Work" variant={mode === 'today' ? 'primary' : 'outline'} T={T} onPress={() => setMode('today')} style={{ flex: 1, minWidth: 130 }} />
          <Btn title="Future Work" variant={mode === 'future' ? 'primary' : 'outline'} T={T} onPress={() => setMode('future')} style={{ flex: 1, minWidth: 130 }} />
        </View>
      </View>

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 }}>
        <Field label="Customer Name *" value={name} onChangeText={setName} T={T}  />
        <Field label="Mobile Number" value={mobile} onChangeText={setMobile} T={T} keyboardType="phone-pad" />
        {mobileMatch && (
          <TouchableOpacity
            onPress={() => { setName(mobileMatch.name); }}
            style={{ backgroundColor: T.chip, borderColor: T.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 12 }}
          >
            <Text style={{ color: T.text, fontSize: 13 }}>Existing customer: <Text style={{ fontWeight: '700' }}>{mobileMatch.name}</Text> \u2014 tap to use</Text>
          </TouchableOpacity>
        )}
        <Field label="Service Type *" value={service} onChangeText={setService} T={T} />
        {services.length > 0 && (
          <>
            <Text style={{ color: T.muted, fontSize: 11, fontWeight: '600', marginBottom: 5 }}>PREVIOUS SERVICES \u2014 TAP TO USE</Text>
            <Chips options={services.slice(0, 16)} selected={service} onSelect={(v) => setService(String(v))} T={T} />
          </>
        )}
      </View>

      {mode === 'today' && (
        <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 }}>
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            <View style={{ flex: 1, minWidth: 140 }}>
              <Field label="Paid Amount (₹)" value={paid} onChangeText={setPaid} T={T} keyboardType="decimal-pad" placeholder="0" />
            </View>
            <View style={{ flex: 1, minWidth: 140 }}>
              <Field label="Pending Amount (₹)" value={pending} onChangeText={setPending} T={T} keyboardType="decimal-pad" placeholder="0" />
            </View>
          </View>
          <Row label="Invoice Total (Paid + Pending)" value={inr(total)} T={T} bold color={T.accent} />
          <Text style={{ color: T.muted, fontSize: 12 }}></Text>
        </View>
      )}

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14 }}>
        <Field label="Note / Tip (optional)" value={note} onChangeText={setNote} T={T} multiline />
      </View>

      <Btn title={mode === 'future' ? 'Save Future Work' : 'Add Customer & Create Invoice'} T={T} onPress={save} style={{ marginTop: 14, paddingVertical: 14 }} />
      <Btn title="Cancel" variant="ghost" T={T} onPress={() => go('customers', {})} style={{ marginTop: 6 }} />
    </ScrollView>
  );
}

export function CustomerDetail({ data, T, go, customerId }: { data: AppData; T: ThemeColors; go: (name: ScreenName, params?: Record<string, unknown>) => void; customerId: string }) {
  const c = data.customers.find((x) => x.id === customerId);
  if (!c) return <View style={{ padding: 16 }}><ScreenHeader title="Customer not found" T={T} onBack={() => go('customers', {})} /></View>;
  const t = customerTotals(data.invoices, c.id);
  const invs = data.invoices.filter((i) => i.customerId === c.id && !isFutureWork(i)).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const futures = data.invoices.filter((i) => i.customerId === c.id && isFutureWork(i)).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      <ScreenHeader title={c.name} subtitle={c.mobile || undefined} T={T} onBack={() => go('customers', {})} />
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
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        <Btn title="+ Add Work / Invoice" T={T} onPress={() => go('customerForm', { workCustomerId: c.id })} style={{ flex: 1, minWidth: 150 }} />
        <Btn title="Edit Customer" variant="outline" T={T} onPress={() => go('customerForm', { customerId: c.id })} style={{ flex: 1, minWidth: 150 }} />
      </View>

      {futures.length > 0 && (
        <View style={{ marginTop: 18 }}>
          <ScreenHeader title="Future Work" T={T} />
          {futures.map((inv) => (
            <View key={inv.id} style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 10 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: T.text, fontWeight: '700' }}>{serviceNameOf(inv) || 'Future work'}</Text>
                  <Text style={{ color: T.muted, fontSize: 12, marginTop: 2 }}>
                    Saved {fmtDate(inv.date)}{inv.notes ? ` \u2022 ${inv.notes}` : ''}
                  </Text>
                </View>
                <View style={{ borderWidth: 1, borderColor: T.amber, backgroundColor: T.amber + '22', borderRadius: 16, paddingHorizontal: 9, paddingVertical: 3 }}>
                  <Text style={{ color: T.amber, fontSize: 11, fontWeight: '700' }}>Future Work</Text>
                </View>
              </View>
              <Btn title="Start Work \u2014 Add Amounts & Create Invoice" T={T} onPress={() => go('invoiceForm', { invoiceId: inv.id })} style={{ marginTop: 10, paddingVertical: 9 }} />
            </View>
          ))}
        </View>
      )}

      <View style={{ marginTop: 18 }}>
        <ScreenHeader title="Invoice History" T={T} />
        {invs.length === 0 ? (
          <Empty title="No invoices yet" msg={`Add work for ${c.name} \u2014 the invoice is created right away.`} T={T} actionTitle="Add Work / Invoice" onAction={() => go('customerForm', { workCustomerId: c.id })} />
        ) : (
          invs.map((inv) => {
            const cc = calcInvoice(inv);
            return (
              <TouchableOpacity key={inv.id} onPress={() => go('invoiceView', { invoiceId: inv.id })} activeOpacity={0.8} style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 10 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <View>
                    <Text style={{ color: T.text, fontWeight: '700' }}>{serviceNameOf(inv) || inv.number}</Text>
                    <Text style={{ color: T.muted, fontSize: 12 }}>{inv.number ? `${inv.number} \u2022 ` : ''}{fmtDate(inv.date)}</Text>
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
      </View>
    </ScrollView>
  );
}
