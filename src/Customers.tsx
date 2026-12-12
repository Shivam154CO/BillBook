import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert, TextInput, Linking, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Contacts from 'expo-contacts/legacy';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import { customerTotals, calcInvoice, calcItem, fmtDate, inr, uid, num, todayISO, nextInvoiceNumber, pastServiceTypes, serviceNameOf, isFutureWork, upsertCustomer, normalizeMobile, rememberService, round2 } from './store';
import { Btn, Field, Chips, ScreenHeader, Empty, Row, StatusBadge, ServiceSuggest, ThemeColors } from './ui';
import { AppData, Customer, ScreenName } from './types';

const ShivamQR = require('../assets/ShivamQR.jpeg');
const SurajQR = require('../assets/SurajQR.jpeg');

const QR_FOR_CUSTOMER: Record<string, { image: any; label: string }> = {
  shivam: { image: ShivamQR, label: "Shivam's QR" },
  suraj: { image: SurajQR, label: "Suraj's QR" },
};

interface CustomerListProps {
  data: AppData;
  updateData: (mutator: (draft: AppData) => void) => void;
  T: ThemeColors;
  go: (name: ScreenName, params?: Record<string, unknown>) => void;
}

export function CustomerList({ data, updateData, T, go }: CustomerListProps) {
  const [q, setQ] = useState('');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'month' | 'year'>('all');
  const [moneyFilter, setMoneyFilter] = useState<'all' | 'pending' | 'paid'>('all');
  const today = todayISO();
  const monthStart = `${today.slice(0, 7)}-01`;
  const yearStart = `${today.slice(0, 4)}-01-01`;

  const list = useMemo(() => {
    const query = q.trim().toLowerCase();
    return data.customers
      .map((c) => ({ c, t: customerTotals(data.invoices, c.id) }))
      .filter(({ c, t }) => {
        if (query && !c.name.toLowerCase().includes(query) && !(c.mobile || '').includes(query)) return false;
        const mine = data.invoices.filter((i) => i.customerId === c.id);
        const latest = [...mine].sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
        if (dateFilter === 'today' && latest?.date !== today) return false;
        if (dateFilter === 'month' && !(latest?.date || '').startsWith(today.slice(0, 7))) return false;
        if (dateFilter === 'year' && !(latest?.date || '').startsWith(today.slice(0, 4))) return false;
        if (moneyFilter === 'pending' && t.outstanding <= 0) return false;
        if (moneyFilter === 'paid' && (t.outstanding > 0 || t.purchases <= 0)) return false;
        return true;
      })
      .sort((a, b) => a.c.name.localeCompare(b.c.name))
      .map(({ c }) => c);
  }, [data.customers, data.invoices, q, dateFilter, moneyFilter, today, monthStart, yearStart]);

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
        <Text style={{ color: T.text, fontSize: 18, fontWeight: '800' }}>Customers</Text>
        <Text style={{ color: T.muted, marginBottom: 12 }}>{data.customers.length} Saved Customers</Text>
        <TextInput
          value={q}
          onChangeText={setQ}
          style={{ backgroundColor: T.input, borderColor: T.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 11, color: T.text, fontSize: 15, marginBottom: 12 }}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          <Text style={{ color: T.muted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginRight: 6, alignSelf: 'center' }}>Filter by</Text>
          <Chips options={['All', 'Today', 'This Month', 'This Year']} selected={dateFilter === 'all' ? 'All' : dateFilter === 'today' ? 'Today' : dateFilter === 'month' ? 'This Month' : 'This Year'} onSelect={(v) => setDateFilter(v === 'All' ? 'all' : v === 'Today' ? 'today' : v === 'This Month' ? 'month' : 'year')} T={T} />
          <Chips options={['All', 'Has Pending', 'Paid Fully']} selected={moneyFilter === 'all' ? 'All' : moneyFilter === 'pending' ? 'Has Pending' : 'Paid Fully'} onSelect={(v) => setMoneyFilter(v === 'All' ? 'all' : v === 'Has Pending' ? 'pending' : 'paid')} T={T} />
        </View>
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
              <View key={c.id} style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 12, padding: 10, marginBottom: 8 }}>
                <TouchableOpacity onPress={() => go('customerDetail', { customerId: c.id })} activeOpacity={0.8}>
                  <Text style={{ color: T.text, fontWeight: '700', fontSize: 15 }}>{c.name}</Text>
                  <Text style={{ color: T.muted, fontSize: 11, marginTop: 1 }}>
                    {[c.mobile, future ? `Future work: ${serviceNameOf(future)}` : lastService ? `Service: ${lastService}` : ''].filter(Boolean).join('  •  ') || 'No contact details'}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 12, marginTop: 6, flexWrap: 'wrap' }}>
                    <Text style={{ color: T.muted, fontSize: 11 }}>
                      Purchases <Text style={{ color: T.text, fontWeight: '700' }}>{inr(t.purchases)}</Text>
                    </Text>
                    <Text style={{ color: T.muted, fontSize: 11 }}>
                      Outstanding <Text style={{ color: t.outstanding > 0 ? T.amber : T.green, fontWeight: '700' }}>{inr(t.outstanding)}</Text>
                    </Text>
                    <Text style={{ color: T.muted, fontSize: 11 }}>{t.count} invoice(s)</Text>
                  </View>
                </TouchableOpacity>
                <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 6, marginTop: 8 }}>
                  <TouchableOpacity onPress={() => go('customerDetail', { customerId: c.id })} activeOpacity={0.8} style={{ backgroundColor: T.accent + '26', borderRadius: 8, padding: 7 }}>
                    <Ionicons name="eye-outline" size={17} color={T.accent} />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => go('customerForm', { workCustomerId: c.id })} activeOpacity={0.8} style={{ backgroundColor: T.accent2 + '26', borderRadius: 8, padding: 7 }}>
                    <Ionicons name="wallet-outline" size={17} color={T.accent2} />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => go('customerForm', { customerId: c.id })} activeOpacity={0.8} style={{ backgroundColor: T.chip, borderColor: T.border, borderWidth: 1, borderRadius: 8, padding: 7 }}>
                    <Ionicons name="create-outline" size={17} color={T.text} />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => del(c)} activeOpacity={0.8} style={{ backgroundColor: T.red + '26', borderRadius: 8, padding: 7 }}>
                    <Ionicons name="trash-outline" size={17} color={T.red} />
                  </TouchableOpacity>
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
  prefillService?: string;
  prefillServicePrice?: number;
}

interface InvoiceItem {
  id: string;
  name: string;
  qty: number;
  price: number;
  discount: number;
  gst: number;
}

const roundAmt = (v: string | number) => Math.round(num(v) * 100) / 100;

export function CustomerForm({ data, updateData, T, go, customerId, workCustomerId, prefillService, prefillServicePrice }: CustomerFormProps) {
  const existing = customerId ? data.customers.find((c) => c.id === customerId) : null;
  const prefill = !existing && workCustomerId ? data.customers.find((c) => c.id === workCustomerId) : null;
  const [name, setName] = useState(existing?.name || prefill?.name || '');
  const [mobile, setMobile] = useState(existing?.mobile || prefill?.mobile || '');
  const [items, setItems] = useState<InvoiceItem[]>(() => {
    if (prefill) {
      // Fetch previous services for this customer
      const prevInvoices = data.invoices
        .filter((i) => i.customerId === prefill.id && !isFutureWork(i))
        .sort((a, b) => String(b.date).localeCompare(String(a.date)));
      
      if (prevInvoices.length > 0) {
        const latestInvoice = prevInvoices[0];
        if (latestInvoice.items && latestInvoice.items.length > 0) {
          return latestInvoice.items.map((it: any) => ({
            id: uid(),
            name: it.name || '',
            qty: num(it.qty) || 1,
            price: num(it.price) || 0,
            discount: num(it.discount) || 0,
            gst: num(it.gst) || 0,
          }));
        }
        // Fallback to serviceType
        return [{ id: uid(), name: latestInvoice.serviceType || '', qty: 1, price: 0, discount: 0, gst: 0 }];
      }
      return [{ id: uid(), name: prefillService || '', qty: 1, price: num(prefillServicePrice) || 0, discount: 0, gst: 0 }];
    }
    return [{ id: uid(), name: prefillService || '', qty: 1, price: num(prefillServicePrice) || 0, discount: 0, gst: 0 }];
  });
  const [mode, setMode] = useState<'today' | 'future'>('today');
  const [note, setNote] = useState('');
  const [showAllServices, setShowAllServices] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [error, setError] = useState('');

  const services = useMemo(() => pastServiceTypes(data), [data]);
  
  const itemTotals = useMemo(() => items.map((it) => calcItem(it)), [items]);
  const grandTotal = useMemo(() => round2(itemTotals.reduce((s, t) => s + t.amount, 0)), [itemTotals]);
  
  // Previous payments summary for this customer
  const prevPayments = useMemo(() => {
    if (!prefill) return null;
    const customerInvoices = data.invoices.filter((i) => i.customerId === prefill.id && !isFutureWork(i));
    const allPayments = customerInvoices.flatMap((inv) => (inv.payments || []).map((p) => ({ ...p, invoiceId: inv.id, invoiceNumber: inv.number })));
    return allPayments.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }, [data.invoices, prefill]);

  const totalPaid = useMemo(() => prevPayments?.reduce((s, p) => s + num(p.amount), 0) || 0, [prevPayments]);
  const totalPending = useMemo(() => {
    if (!prefill) return 0;
    const customerInvoices = data.invoices.filter((i) => i.customerId === prefill.id && !isFutureWork(i));
    return customerInvoices.reduce((s, inv) => s + calcInvoice(inv).pending, 0);
  }, [data.invoices, prefill]);

  // If the typed mobile matches a saved customer, offer to fill their name.
  const mobileMatch = useMemo(() => {
    const digits = normalizeMobile(mobile);
    if (digits.length < 7) return null;
    return data.customers.find((c) => normalizeMobile(c.mobile) === digits && c.id !== workCustomerId) || null;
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
    if (items.some((it) => !it.name.trim())) return setError('All service names are required.');
    if (items.some((it) => num(it.price) < 0 || num(it.qty) < 0)) return setError('Quantity and price cannot be negative.');
    const isFuture = mode === 'future';
    if (!isFuture && grandTotal <= 0) return setError('Enter at least one service with an amount.');
    const totalAmt = isFuture ? 0 : grandTotal;

    let savedInvoiceId: string | null = null;
    updateData((d) => {
      items.forEach((it) => rememberService(d, it.name));
      const cid = upsertCustomer(d, name, mobile);
      const cust = d.customers.find((c) => c.id === cid);
      const payload = {
        customerId: cid,
        customerName: name.trim(),
        customerMobile: mobile.trim(),
        customerAddress: cust?.address || '',
        customerGstin: '',
        business: { ...d.settings },
        date: todayISO(),
        dueDate: '',
        items: items.map((it) => ({
          id: it.id,
          name: it.name.trim(),
          qty: it.qty,
          price: it.price,
          discount: it.discount,
          gst: it.gst,
        })),
        notes: note.trim(),
        paymentMethod: 'Cash',
        payments: [],
        createdAt: new Date().toISOString(),
        workType: (isFuture ? 'future' : 'invoice') as 'future' | 'invoice',
        serviceType: items.map((it) => it.name.trim()).join(', '),
        workStatus: isFuture ? undefined : 'pending' as const,
      };
      const nxt = nextInvoiceNumber(d.invoices, d.settings);
      if (!isFuture) {
        d.settings.nextSeq = nxt.seq + 1;
      }
      savedInvoiceId = uid();
      d.invoices.unshift({
        id: savedInvoiceId,
        number: isFuture ? '' : nxt.number,
        ...payload,
      });
    });
    setTimeout(() => { if (savedInvoiceId) go('invoiceView', { invoiceId: savedInvoiceId }); }, 60);
  };

  const addItem = () => {
    setItems((prev) => [{ id: uid(), name: '', qty: 1, price: 0, discount: 0, gst: 0 }, ...prev]);
  };

  const pickContact = async () => {
    try {
      const { status } = await Contacts.requestPermissionsAsync();
      if (status !== 'granted') return Alert.alert('Permission needed', 'Allow contacts access to pick a phone number.');
      const data = await Contacts.getContactsAsync({ fields: [Contacts.Fields.PhoneNumbers, Contacts.Fields.Name] });
      if (data.data.length === 0) return Alert.alert('No contacts', 'No contacts found on this device.');
    
      // Filter contacts with phone numbers and sort by name
      const contactsWithPhone = data.data
        .filter((c) => c.phoneNumbers && c.phoneNumbers.length > 0)
        .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    
      if (contactsWithPhone.length === 0) return Alert.alert('No phone numbers', 'No contacts with phone numbers found.');
    
      Alert.alert('Select Contact', 'Choose a contact to fill name and mobile', [
        { text: 'Cancel', style: 'cancel' },
        ...contactsWithPhone.slice(0, 20).map((c) => ({
          text: `${c.name || 'Unknown'} — ${c.phoneNumbers?.[0]?.number || ''}`,
          onPress: () => {
            if (c.phoneNumbers?.[0]?.number) {
              setMobile(c.phoneNumbers[0].number);
              if (c.name) setName(c.name);
            }
          },
        })),
      ]);
    } catch (e) {
      Alert.alert('Contacts error', `Could not read contacts: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const copyPreviousServices = () => {
    if (!prefill) return;
    const prevInvoices = data.invoices
      .filter((i) => i.customerId === prefill.id && !isFutureWork(i))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
    
    if (prevInvoices.length === 0) return Alert.alert('No previous services', 'This customer has no previous invoices to copy from.');
    
    const latestInvoice = prevInvoices[0];
    if (!latestInvoice.items || latestInvoice.items.length === 0) {
      return Alert.alert('No services', 'The latest invoice has no service items to copy.');
    }
    
    const copiedItems = latestInvoice.items.map((it: any) => ({
      id: uid(),
      name: it.name || '',
      qty: num(it.qty) || 1,
      price: num(it.price) || 0,
      discount: num(it.discount) || 0,
      gst: num(it.gst) || 0,
    }));
    setItems(copiedItems);
  };

  const removeItem = (index: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const updateItem = (index: number, field: keyof InvoiceItem, value: string | number) => {
    setItems((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: field === 'name' ? String(value) : num(value) };
      return next;
    });
  };

  const isAddingWorkForExisting = !!prefill;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      <ScreenHeader
        title={isAddingWorkForExisting ? `Add Work — ${prefill?.name}` : 'Add Customer'}
        subtitle={isAddingWorkForExisting ? 'Creates a new invoice for this customer. Previous services loaded below.' : 'Saving creates the invoice directly — no separate invoice step.'}
        T={T}
        onBack={() => go('customers', {})}
      />
      {error && (
        <View style={{ backgroundColor: T.red + '22', borderColor: T.red, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 }}>
          <Text style={{ color: T.red, fontWeight: '700' }}>{error}</Text>
        </View>
      )}

      {isAddingWorkForExisting && prevPayments && prevPayments.length > 0 && (
        <View style={{ backgroundColor: T.green + '22', borderColor: T.green, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 }}>
          <Text style={{ color: T.green, fontWeight: '700', marginBottom: 4 }}>Previous Payments for {prefill.name}</Text>
          <Text style={{ color: T.text, fontSize: 13 }}>Total Received: <Text style={{ fontWeight: '800' }}>{inr(totalPaid)}</Text> • Outstanding: <Text style={{ fontWeight: '800', color: totalPending > 0 ? T.amber : T.green }}>{inr(totalPending)}</Text></Text>
          <Text style={{ color: T.muted, fontSize: 11, marginTop: 4 }}>
            Last payment: {prevPayments[0] ? `${inr(prevPayments[0].amount)} on ${fmtDate(prevPayments[0].date)} (${prevPayments[0].invoiceNumber})` : 'None'}
          </Text>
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
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          <View style={{ flex: 1 }}>
            <Field label="Mobile Number" value={mobile} onChangeText={setMobile} T={T} keyboardType="phone-pad" />
          </View>
          <TouchableOpacity onPress={pickContact} activeOpacity={0.8} style={{ backgroundColor: T.accent + '26', borderRadius: 8, padding: 8, justifyContent: 'center' }} accessible accessibilityLabel="Pick Contact">
            <Ionicons name="person-circle-outline" size={18} color={T.accent} />
          </TouchableOpacity>
        </View>
        {mobileMatch && (
          <TouchableOpacity
            onPress={() => { setName(mobileMatch.name); setMobile(mobileMatch.mobile); }}
            style={{ backgroundColor: T.chip, borderColor: T.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 12 }}
          >
            <Text style={{ color: T.text, fontSize: 13 }}>Existing customer: <Text style={{ fontWeight: '700' }}>{mobileMatch.name}</Text> — tap to use</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ color: T.text, fontWeight: '800' }}>Services</Text>
            <TouchableOpacity onPress={() => setShowAdvanced(!showAdvanced)} activeOpacity={0.8} style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: T.border }}>
              <Text style={{ color: T.accent, fontSize: 11, fontWeight: '700' }}>{showAdvanced ? 'Less' : 'Advanced'}</Text>
            </TouchableOpacity>
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {isAddingWorkForExisting && (
              <TouchableOpacity onPress={copyPreviousServices} activeOpacity={0.8} style={{ backgroundColor: T.accent2 + '26', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name="copy-outline" size={16} color={T.accent2} />
                <Text style={{ color: T.accent2, fontSize: 12, fontWeight: '700' }}>Copy Previous</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={addItem} activeOpacity={0.8} style={{ backgroundColor: T.accent + '26', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="add" size={16} color={T.accent} />
              <Text style={{ color: T.accent, fontSize: 12, fontWeight: '700' }}>Add Service</Text>
            </TouchableOpacity>
          </View>
        </View>
        
        {(() => {
          const visibleItems = showAllServices ? items : items.slice(0, 3);
          const hasMore = items.length > 3 && !showAllServices;
          return (
            <>
              {visibleItems.map((item, index) => (
                <View key={item.id} style={{ marginBottom: index < visibleItems.length - 1 ? 12 : 0, borderBottomWidth: index < visibleItems.length - 1 ? 1 : 0, borderBottomColor: T.border, paddingBottom: index < visibleItems.length - 1 ? 12 : 0 }}>
                  <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                    <View style={{ flex: 1, minWidth: 160 }}>
                      <ServiceSuggest
                        value={item.name}
                        onChangeText={(v) => updateItem(index, 'name', v)}
                        services={services}
                        T={T}
                        placeholder={`Service ${index + 1}`}
                      />
                    </View>
                    <View style={{ width: 70 }}>
                      <Field label="Qty" value={item.qty} onChangeText={(v) => updateItem(index, 'qty', v)} T={T} keyboardType="numeric" />
                    </View>
                    <View style={{ flex: 1, minWidth: 100 }}>
                      <Field label="Price (₹)" value={item.price} onChangeText={(v) => updateItem(index, 'price', v)} T={T} keyboardType="decimal-pad" placeholder="0" />
                    </View>
                  </View>
                  {showAdvanced && (
                    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                      <View style={{ flex: 1, minWidth: 100 }}>
                        <Field label="Discount %" value={item.discount} onChangeText={(v) => updateItem(index, 'discount', v)} T={T} keyboardType="decimal-pad" placeholder="0" />
                      </View>
                      <View style={{ flex: 1, minWidth: 100 }}>
                        <Field label="GST %" value={item.gst} onChangeText={(v) => updateItem(index, 'gst', v)} T={T} keyboardType="decimal-pad" placeholder="0" />
                      </View>
                    </View>
                  )}
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                    <Text style={{ color: T.accent, fontSize: 13, fontWeight: '700' }}>
                      Line Total: {inr(calcItem(item).amount)}
                    </Text>
                    {items.length > 1 && (
                      <TouchableOpacity onPress={() => removeItem(index)} activeOpacity={0.8} style={{ backgroundColor: T.red + '26', borderRadius: 8, padding: 6 }}>
                        <Ionicons name="trash-outline" size={16} color={T.red} />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              ))}
              {hasMore && (
                <TouchableOpacity onPress={() => setShowAllServices(true)} activeOpacity={0.8} style={{ marginTop: 8, paddingVertical: 8, alignItems: 'center' }}>
                  <Text style={{ color: T.accent, fontSize: 13, fontWeight: '700', textDecorationLine: 'underline' }}>
                    View All Services ({items.length})
                  </Text>
                </TouchableOpacity>
              )}
              {showAllServices && items.length > 3 && (
                <TouchableOpacity onPress={() => setShowAllServices(false)} activeOpacity={0.8} style={{ marginTop: 8, paddingVertical: 8, alignItems: 'center' }}>
                  <Text style={{ color: T.muted, fontSize: 13, textDecorationLine: 'underline' }}>
                    Show Less
                  </Text>
                </TouchableOpacity>
              )}
            </>
          );
        })()}

        <Row label="Invoice Total" value={inr(grandTotal)} T={T} bold color={T.accent} />
        {mode === 'future' && grandTotal <= 0 && (
          <Text style={{ color: T.muted, fontSize: 12 }}>Leave all amounts at 0 to save as Future Work.</Text>
        )}
      </View>

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14 }}>
        <Field label="Note (optional)" value={note} onChangeText={setNote} T={T} multiline />
      </View>

      <Btn title={mode === 'future' ? 'Save Future Work' : 'Add Customer & Create Invoice'} T={T} onPress={save} style={{ marginTop: 14, paddingVertical: 14 }} />
      <Btn title="Cancel" variant="ghost" T={T} onPress={() => go('customers', {})} style={{ marginTop: 6 }} />
    </ScrollView>
  );
}

export function CustomerDetail({ data, updateData, T, go, customerId }: { data: AppData; updateData: (mutator: (draft: AppData) => void) => void; T: ThemeColors; go: (name: ScreenName, params?: Record<string, unknown>) => void; customerId: string }) {
  const c = data.customers.find((x) => x.id === customerId);
  if (!c) return <View style={{ padding: 16 }}><ScreenHeader title="Customer not found" T={T} onBack={() => go('customers', {})} /></View>;
  const t = customerTotals(data.invoices, c.id);
  const mine = data.invoices.filter((i) => i.customerId === c.id);
  const byDateDesc = (a: (typeof mine)[number], b: (typeof mine)[number]) =>
    String(b.date).localeCompare(String(a.date)) || String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  const invs = mine.filter((i) => !isFutureWork(i)).sort(byDateDesc);
  const futures = mine.filter((i) => isFutureWork(i)).sort(byDateDesc);
  const allRecords = [...mine].sort(byDateDesc);
  const totalPaid = mine.reduce((s, inv) => s + (inv.payments || []).reduce((a, p) => a + num(p.amount), 0), 0);
  const paymentsFlat = mine
    .flatMap((inv) => (inv.payments || []).map((payment) => ({ payment, invoice: inv })))
    .sort((a, b) => String(b.payment.date).localeCompare(String(a.payment.date)));
  const servicesUsed = [...new Set(mine.map(serviceNameOf).filter(Boolean))];
  const markPaid = (invId: string, pending: number) => {
    if (pending <= 0) return;
    updateData((d) => {
      const x = d.invoices.find((i) => i.id === invId);
      if (!x) return;
      x.payments = x.payments || [];
      x.payments.push({ id: uid(), date: todayISO(), amount: pending, method: 'Cash', note: '' });
      x.nextFollowUp = '';
    });
  };

  const shareQr = async () => {
    try {
      const key = String(c.name || '').toLowerCase();
      const qr = QR_FOR_CUSTOMER[key];
      if (!qr) return Alert.alert('No QR found', `No QR image configured for ${c.name}.`);
      const source = qr.image;
      const uri = source.uri || source;
      const ext = uri.endsWith('.jpeg') || uri.endsWith('.jpg') ? '.jpg' : '.png';
      const fileName = `${FileSystem.cacheDirectory}${String(c.name || 'customer').replace(/[^A-Za-z0-9 ]/g, '_').trim().replace(/\s+/g, '_')}-qr${ext}`;
      await FileSystem.copyAsync({ from: uri, to: fileName });
      const ok = await Sharing.isAvailableAsync();
      if (!ok) throw new Error('Sharing is not available on this device.');
      await Sharing.shareAsync(fileName, { mimeType: 'image/jpeg', dialogTitle: `${c.name}\u2019s QR (${qr.label})` });
    } catch (e) {
      Alert.alert('QR share failed', e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      <ScreenHeader title={c.name} subtitle={c.mobile || undefined} T={T} onBack={() => go('customers', {})} />
      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
        <View style={{ flex: 1, minWidth: 100, backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14 }}>
          <Text style={{ color: T.muted, fontSize: 11, fontWeight: '700' }}>TOTAL AMOUNT</Text>
          <Text style={{ color: T.text, fontSize: 17, fontWeight: '800', marginTop: 4 }}>{inr(t.purchases)}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 100, backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14 }}>
          <Text style={{ color: T.muted, fontSize: 11, fontWeight: '700' }}>PAID</Text>
          <Text style={{ color: T.green, fontSize: 17, fontWeight: '800', marginTop: 4 }}>{inr(totalPaid)}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 100, backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14 }}>
          <Text style={{ color: T.muted, fontSize: 11, fontWeight: '700' }}>PENDING</Text>
          <Text style={{ color: t.outstanding > 0 ? T.amber : T.green, fontSize: 17, fontWeight: '800', marginTop: 4 }}>{inr(t.outstanding)}</Text>
        </View>
      </View>
      {servicesUsed.length > 0 && (
        <Text style={{ color: T.muted, fontSize: 12, marginBottom: 12 }}>
          Services taken: <Text style={{ color: T.text, fontWeight: '700' }}>{servicesUsed.join(' • ')}</Text>
        </Text>
      )}
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginBottom: 16 }}>
        <TouchableOpacity onPress={() => go('customerForm', { workCustomerId: c.id })} activeOpacity={0.8} style={{ backgroundColor: T.accent + '26', borderRadius: 10, padding: 10 }} accessible accessibilityLabel="Add Work or Invoice">
          <Ionicons name="wallet-outline" size={20} color={T.accent} />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => go('followups', {})} activeOpacity={0.8} style={{ backgroundColor: T.accent2 + '26', borderRadius: 10, padding: 10 }} accessible accessibilityLabel="View Follow-ups">
          <Ionicons name="notifications-outline" size={20} color={T.accent2} />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => go('customerForm', { customerId: c.id })} activeOpacity={0.8} style={{ backgroundColor: T.chip, borderColor: T.border, borderWidth: 1, borderRadius: 10, padding: 10 }} accessible accessibilityLabel="Edit Customer">
          <Ionicons name="create-outline" size={20} color={T.text} />
        </TouchableOpacity>
        {c.mobile && (
          <TouchableOpacity onPress={shareQr} activeOpacity={0.8} style={{ backgroundColor: T.accent2 + '26', borderRadius: 10, padding: 10 }} accessible accessibilityLabel="Share QR">
            <Ionicons name="qr-code-outline" size={20} color={T.accent2} />
          </TouchableOpacity>
        )}
      </View>

      {futures.length > 0 && (
        <View style={{ marginTop: 18 }}>
          <ScreenHeader title="Future Work" T={T} />
          {futures.map((inv) => (
            <View key={inv.id} style={{ backgroundColor: T.card, borderColor: T.amber, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 8 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={{ color: T.text, fontWeight: '700', fontSize: 14 }}>{serviceNameOf(inv) || 'Future work'}</Text>
                  <Text style={{ color: T.muted, fontSize: 11, marginTop: 2 }}>
                    Saved {fmtDate(inv.date)}{inv.notes ? ` — ${inv.notes}` : ''}
                  </Text>
                </View>
                <View style={{ backgroundColor: T.amber + '22', borderColor: T.amber, borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}>
                  <Text style={{ color: T.amber, fontSize: 10, fontWeight: '700' }}>Future Work</Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 8 }}>
                <TouchableOpacity onPress={() => go('invoiceForm', { invoiceId: inv.id })} activeOpacity={0.8} style={{ backgroundColor: T.accent + '26', borderRadius: 8, padding: 8 }} accessible accessibilityLabel="Start Work">
                  <Ionicons name="play-outline" size={18} color={T.accent} />
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      )}

      <View style={{ marginTop: 18 }}>
        <ScreenHeader title="Services" T={T} />
        {allRecords.length === 0 ? (
          <Empty title="No history yet" msg={`Add work for ${c.name} — the invoice is created right away.`} T={T} actionTitle="Add Work / Invoice" onAction={() => go('customerForm', { workCustomerId: c.id })} />
        ) : (
          allRecords.map((inv) => {
            const cc = calcInvoice(inv);
            const future = isFutureWork(inv);
            const pays = [...(inv.payments || [])].sort((a, b) => String(b.date).localeCompare(String(a.date)));
            return (
              <View key={inv.id} style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 8 }}>
                <TouchableOpacity onPress={() => go('invoiceView', { invoiceId: inv.id })} activeOpacity={0.8}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text style={{ color: T.text, fontWeight: '700', fontSize: 14 }}>{serviceNameOf(inv) || inv.number || 'Work'}</Text>
                      <Text style={{ color: T.muted, fontSize: 11, marginTop: 2 }}>
                        {[inv.number, fmtDate(inv.date)].filter(Boolean).join(' • ')}
                      </Text>
                    </View>
                    {future ? (
                      <View style={{ backgroundColor: T.amber + '22', borderColor: T.amber, borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}>
                        <Text style={{ color: T.amber, fontSize: 10, fontWeight: '700' }}>Future Work</Text>
                      </View>
                    ) : (
                      <StatusBadge status={cc.status} T={T} />
                    )}
                  </View>
                  {(inv.items || []).length > 1 && (
                    <View style={{ marginTop: 6 }}>
                      {inv.items.map((it, i) => (
                        <Text key={it.id || i} style={{ color: T.muted, fontSize: 11 }}>
                          • {it.name}{it.qty > 1 ? ` × ${it.qty}` : ''} — {inr(it.price * it.qty)}
                        </Text>
                      ))}
                    </View>
                  )}
                  {!future && (
                    <Text style={{ color: T.muted, fontSize: 11, marginTop: 6 }}>
                      Total {inr(cc.grand)} • Paid {inr(cc.paid)} •{' '}
                      <Text style={{ color: cc.pending > 0 ? T.amber : T.green, fontWeight: '700' }}>Pending {inr(cc.pending)}</Text>
                    </Text>
                  )}
                  {inv.notes ? <Text style={{ color: T.muted, fontSize: 11, marginTop: 4 }}>Note: {inv.notes}</Text> : null}
                  {(inv.nextFollowUp || inv.lastFollowUp || inv.followUpNote) && (
                    <Text style={{ color: T.muted, fontSize: 11, marginTop: 2 }}>
                      Follow-up:{inv.nextFollowUp ? ` reminder ${fmtDate(inv.nextFollowUp)}` : ''}{inv.lastFollowUp ? ` • last ${fmtDate(inv.lastFollowUp)}` : ''}{inv.followUpNote ? ` • ${inv.followUpNote}` : ''}
                    </Text>
                  )}
                  {pays.length > 0 && (
                    <View style={{ marginTop: 6, backgroundColor: T.card2, borderColor: T.border, borderWidth: 1, borderRadius: 8, padding: 8 }}>
                      <Text style={{ color: T.muted, fontSize: 10, fontWeight: '700', marginBottom: 3 }}>PAYMENTS ON THIS {future ? 'WORK' : 'INVOICE'}</Text>
                      {pays.map((p) => (
                        <Text key={p.id} style={{ color: T.green, fontSize: 11, fontWeight: '700' }}>
                          {inr(p.amount)} <Text style={{ color: T.muted, fontWeight: '400' }}>via {p.method} • {fmtDate(p.date)}{p.note ? ` • ${p.note}` : ''}</Text>
                        </Text>
                      ))}
                    </View>
                  )}
                </TouchableOpacity>
                <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 6, marginTop: 8 }}>
                  {future ? (
                    <TouchableOpacity onPress={() => go('invoiceForm', { invoiceId: inv.id })} activeOpacity={0.8} style={{ backgroundColor: T.accent + '26', borderRadius: 8, padding: 7 }} accessible accessibilityLabel="Start Work">
                      <Ionicons name="play-outline" size={17} color={T.accent} />
                    </TouchableOpacity>
                  ) : (
                    <>
                      <TouchableOpacity onPress={() => go('invoiceView', { invoiceId: inv.id })} activeOpacity={0.8} style={{ backgroundColor: T.accent + '26', borderRadius: 8, padding: 7 }} accessible accessibilityLabel="View Invoice">
                        <Ionicons name="eye-outline" size={17} color={T.accent} />
                      </TouchableOpacity>
                      {cc.pending > 0 && (
                        <TouchableOpacity onPress={() => go('invoiceView', { invoiceId: inv.id, openPay: true })} activeOpacity={0.8} style={{ backgroundColor: T.green + '26', borderRadius: 8, padding: 7 }} accessible accessibilityLabel="Add Money">
                          <Ionicons name="cash-outline" size={17} color={T.green} />
                        </TouchableOpacity>
                      )}
                      {cc.pending > 0 && (
                        <TouchableOpacity onPress={() => markPaid(inv.id, cc.pending)} activeOpacity={0.8} style={{ backgroundColor: T.amber + '26', borderRadius: 8, padding: 7 }} accessible accessibilityLabel="Mark Paid">
                          <Ionicons name="checkmark-circle-outline" size={17} color={T.amber} />
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity onPress={() => go('invoiceForm', { invoiceId: inv.id })} activeOpacity={0.8} style={{ backgroundColor: T.chip, borderColor: T.border, borderWidth: 1, borderRadius: 8, padding: 7 }} accessible accessibilityLabel="Edit Invoice">
                        <Ionicons name="create-outline" size={17} color={T.text} />
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              </View>
            );
          })
        )}
      </View>

      <View style={{ marginTop: 18 }}>
        <ScreenHeader title="Payment History" T={T} />
        <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 12, padding: 12 }}>
          <Row label="Total received from this customer" value={inr(totalPaid)} T={T} bold color={T.green} />
          {paymentsFlat.length === 0 ? (
            <Text style={{ color: T.muted, marginTop: 6 }}>No payments recorded yet. Payments will appear here with date, method and amount.</Text>
          ) : (
            paymentsFlat.map(({ payment, invoice }) => (
              <TouchableOpacity key={payment.id} onPress={() => go('invoiceView', { invoiceId: invoice.id })} activeOpacity={0.8} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: T.border }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: T.text, fontWeight: '700', fontSize: 13 }}>
                    {inr(payment.amount)} <Text style={{ color: T.muted, fontWeight: '400' }}>via {payment.method}</Text>
                  </Text>
                  <Text style={{ color: T.muted, fontSize: 11 }}>
                    {fmtDate(payment.date)}{payment.note ? ` • ${payment.note}` : ''}
                  </Text>
                  <Text style={{ color: T.muted, fontSize: 11 }}>
                    {[serviceNameOf(invoice), invoice.number].filter(Boolean).join(' • ')}
                  </Text>
                </View>
                <Ionicons name="chevron-forward-outline" size={18} color={T.accent} />
              </TouchableOpacity>
            ))
          )}
        </View>
      </View>
    </ScrollView>
  );
}
