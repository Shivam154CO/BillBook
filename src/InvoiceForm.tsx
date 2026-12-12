import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  calcInvoice,
  calcItem,
  num,
  todayISO,
  uid,
  nextInvoiceNumber,
  pastServiceTypes,
  serviceNameOf,
  isFutureWork,
  upsertCustomer,
  rememberService,
  round2,
} from './store';
import { Btn, Field, Chips, ScreenHeader, Row, ServiceSuggest, ThemeColors } from './ui';
import { AppData, ScreenName } from './types';
import { inr } from './store';

interface InvoiceFormProps {
  data: AppData;
  updateData: (mutator: (draft: AppData) => void) => void;
  T: ThemeColors;
  go: (name: ScreenName, params?: Record<string, unknown>) => void;
  invoiceId?: string;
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

/**
 * Service-only invoice editor. Used to:
 *  - edit an existing invoice (customer, service, paid/pending, note),
 *  - start a saved Future Work (enter amounts -> becomes a real invoice),
 *  - (legacy entry points) create an invoice directly.
 * No GST, discount, GSTIN, unit, prefix or due-date fields.
 */
export default function InvoiceForm({ data, updateData, T, go, invoiceId }: InvoiceFormProps) {
  const editing = invoiceId ? data.invoices.find((i) => i.id === invoiceId) : null;
  const wasFuture = !!editing && isFutureWork(editing);
  const initial = useMemo(() => (editing ? calcInvoice(editing) : null), [editing]);

  const [custName, setCustName] = useState(editing?.customerName || '');
  const [custMobile, setCustMobile] = useState(editing?.customerMobile || '');
  const [customerId, setCustomerId] = useState(editing?.customerId || '');
  const [items, setItems] = useState<InvoiceItem[]>(() => {
    if (editing && editing.items && editing.items.length > 0) {
      return editing.items.map((it: any) => ({
        id: it.id || uid(),
        name: it.name || '',
        qty: num(it.qty) || 1,
        price: num(it.price) || 0,
        discount: num(it.discount) || 0,
        gst: num(it.gst) || 0,
      }));
    }
    return [{ id: uid(), name: '', qty: 1, price: 0, discount: 0, gst: 0 }];
  });
  const [note, setNote] = useState(editing?.notes || '');
  const [workStatus, setWorkStatus] = useState<'pending' | 'in_progress' | 'completed'>(editing?.workStatus || 'pending');
  const [showAllServices, setShowAllServices] = useState(false);
  const [error, setError] = useState('');

  const services = useMemo(() => pastServiceTypes(data), [data]);
  
  const itemTotals = useMemo(() => items.map((it) => calcItem(it)), [items]);
  const grandTotal = useMemo(() => round2(itemTotals.reduce((s, t) => s + t.amount, 0)), [itemTotals]);
  const isLegacyMulti = !!editing && (editing.items?.length || 0) > 1;

  const pickCustomer = (c: { id: string; name: string; mobile?: string }) => {
    setCustomerId(c.id);
    setCustName(c.name);
    setCustMobile(c.mobile || '');
  };

  const addItem = () => {
    setItems((prev) => [{ id: uid(), name: '', qty: 1, price: 0, discount: 0, gst: 0 }, ...prev]);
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

  const handleServiceNameChange = (index: number, v: string) => {
    updateItem(index, 'name', v);
    const trimmed = String(v).trim();
    if (!trimmed) return;
    const match = data.products.find((p) => String(p.name || '').toLowerCase() === trimmed.toLowerCase());
    if (match && match.price) {
      setItems((prev) => {
        const next = [...prev];
        // Only auto-fill price if it hasn't been manually set (still 0)
        if (num(next[index].price) === 0) {
          next[index] = { ...next[index], price: num(match.price) };
        }
        return next;
      });
    }
  };

  const save = () => {
    setError('');
    if (!custName.trim()) return setError('Customer name is required.');
    if (items.some((it) => !it.name.trim())) return setError('All service names are required.');
    if (items.some((it) => num(it.price) < 0 || num(it.qty) < 0)) return setError('Quantity and price cannot be negative.');
    if (grandTotal <= 0) {
      if (wasFuture) {
        // Future work with no amounts stays future
      } else {
        return setError('Enter at least one service with an amount.');
      }
    }

    let savedId = invoiceId;
    updateData((d) => {
      items.forEach((it) => rememberService(d, it.name));
      const cid = upsertCustomer(d, custName, custMobile);
      const cust = d.customers.find((c) => c.id === cid);
      const firstPayment = editing?.payments?.[0];
      const paidUnchanged = !!editing && initial && num(firstPayment?.amount || 0) === num(items.reduce((s, it) => s + it.price * it.qty, 0));
      
      const payments = wasFuture && grandTotal <= 0
        ? []
        : (editing?.payments || []).length > 0
          ? (editing?.payments || [])
          : [];

      const payload = {
        customerId: cid,
        customerName: custName.trim(),
        customerMobile: custMobile.trim(),
        customerAddress: editing?.customerAddress || cust?.address || '',
        customerGstin: '',
        business: editing?.business || { ...d.settings },
        date: editing?.date || todayISO(),
        dueDate: editing?.dueDate || '',
        items: items.map((it) => ({
          id: it.id,
          name: it.name.trim(),
          qty: it.qty,
          price: it.price,
          discount: it.discount,
          gst: it.gst,
        })),
        notes: note.trim(),
        paymentMethod: editing?.paymentMethod || 'Cash',
        payments,
        workType: (wasFuture && grandTotal <= 0 ? 'future' : 'invoice') as 'future' | 'invoice',
        serviceType: items.map((it) => it.name.trim()).join(', '),
        workStatus: wasFuture ? undefined : workStatus,
      };
      if (editing) {
        const idx = d.invoices.findIndex((i) => i.id === editing.id);
        if (idx < 0) return;
        let number = d.invoices[idx].number || '';
        if (!number && payload.workType === 'invoice') {
          const nxt = nextInvoiceNumber(d.invoices, d.settings);
          number = nxt.number;
          d.settings.nextSeq = nxt.seq + 1;
        }
        d.invoices[idx] = { ...d.invoices[idx], ...payload, number };
      } else {
        const nxt = nextInvoiceNumber(d.invoices, d.settings);
        d.settings.nextSeq = nxt.seq + 1;
        savedId = uid();
        d.invoices.unshift({
          id: savedId,
          number: nxt.number,
          createdAt: new Date().toISOString(),
          ...payload,
        });
      }
    });
    setTimeout(() => go('invoiceView', { invoiceId: savedId }), 60);
  };

  const title = editing
    ? wasFuture
      ? 'Start Future Work'
      : `Edit Invoice${editing.number ? ' ' + editing.number : ''}`
    : 'Add Customer / Invoice';

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      <ScreenHeader
        title={title}
        subtitle={wasFuture ? 'Enter services and amounts — saving creates the invoice.' : editing ? 'Update services, amounts or note.' : 'Saving creates the customer and invoice together.'}
        T={T}
        onBack={() => go(editing ? 'invoiceView' : 'invoices', editing ? { invoiceId: editing.id } : {})}
      />
      {error && (
        <View style={{ backgroundColor: T.red + '22', borderColor: T.red, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 }}>
          <Text style={{ color: T.red, fontWeight: '700' }}>{error}</Text>
        </View>
      )}

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 }}>
        <Text style={{ color: T.text, fontWeight: '800', marginBottom: 10 }}>Customer</Text>
        {data.customers.length > 0 && (
          <>
            <Text style={{ color: T.muted, fontSize: 11, fontWeight: '600', marginBottom: 5 }}>SAVED CUSTOMERS — TAP TO USE</Text>
            <Chips
              options={data.customers.slice(0, 20).map((c) => c.name)}
              selected={customerId ? custName : ''}
              onSelect={(v) => {
                const c = data.customers.find((x) => x.name === String(v));
                if (c) pickCustomer(c);
              }}
              T={T}
            />
          </>
        )}
        <Field label="Customer Name *" value={custName} onChangeText={(v) => { setCustName(v); setCustomerId(''); }} T={T} />
        <Field label="Mobile Number" value={custMobile} onChangeText={(v) => { setCustMobile(v); setCustomerId(''); }} T={T} keyboardType="phone-pad" />
      </View>

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <Text style={{ color: T.text, fontWeight: '800' }}>Services</Text>
          <TouchableOpacity onPress={addItem} activeOpacity={0.8} style={{ backgroundColor: T.accent + '26', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="add" size={16} color={T.accent} />
            <Text style={{ color: T.accent, fontSize: 12, fontWeight: '700' }}>Add Service</Text>
          </TouchableOpacity>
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
                        onChangeText={(v) => handleServiceNameChange(index, v)}
                        services={services}
                        T={T}
                        placeholder={`Service ${index + 1}`}
                        hint={isLegacyMulti ? 'Older multi-item invoice: saving keeps all service lines.' : undefined}
                      />
                    </View>
                    <View style={{ width: 70 }}>
                      <Field label="Qty" value={item.qty} onChangeText={(v) => updateItem(index, 'qty', v)} T={T} keyboardType="numeric" />
                    </View>
                    <View style={{ flex: 1, minWidth: 100 }}>
                      <Field label="Price (₹)" value={item.price} onChangeText={(v) => updateItem(index, 'price', v)} T={T} keyboardType="decimal-pad" placeholder="0" />
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                    <View style={{ flex: 1, minWidth: 100 }}>
                      <Field label="Discount %" value={item.discount} onChangeText={(v) => updateItem(index, 'discount', v)} T={T} keyboardType="decimal-pad" placeholder="0" />
                    </View>
                    <View style={{ flex: 1, minWidth: 100 }}>
                      <Field label="GST %" value={item.gst} onChangeText={(v) => updateItem(index, 'gst', v)} T={T} keyboardType="decimal-pad" placeholder="0" />
                    </View>
                  </View>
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
        {wasFuture && grandTotal <= 0 && (
          <Text style={{ color: T.muted, fontSize: 12 }}>Leave all amounts at 0 to keep this as Future Work.</Text>
        )}
      </View>

      {!wasFuture && (
        <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 }}>
          <Text style={{ color: T.muted, fontSize: 11, fontWeight: '600', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>Work Status</Text>
          <Chips
            options={[
              { label: 'Pending', value: 'pending' },
              { label: 'In Progress', value: 'in_progress' },
              { label: 'Completed', value: 'completed' },
            ]}
            selected={workStatus}
            onSelect={(v) => setWorkStatus(v as 'pending' | 'in_progress' | 'completed')}
            T={T}
          />
        </View>
      )}

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14 }}>
        <Field label="Note / Tip (optional)" value={note} onChangeText={setNote} T={T} multiline />
      </View>

      <Btn title={wasFuture && grandTotal <= 0 ? 'Save Future Work' : editing ? 'Save Changes' : 'Add Customer & Create Invoice'} T={T} onPress={save} style={{ marginTop: 14, paddingVertical: 15 }} />
      <Btn title="Cancel" variant="ghost" T={T} onPress={() => go(editing ? 'invoiceView' : 'invoices', editing ? { invoiceId: editing.id } : {})} style={{ marginTop: 8 }} />
      {data.customers.length > 0 && !editing && (
        <TouchableOpacity onPress={() => go('customers', {})} style={{ alignItems: 'center', marginTop: 4 }}>
          <Text style={{ color: T.muted, fontSize: 12 }}>Just saving a future customer/work? Use Customers → + → Future Work.</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}
