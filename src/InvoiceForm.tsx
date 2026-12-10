import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert } from 'react-native';
import {
  GST_RATES_VALUES,
  PAYMENT_METHODS_VALUES,
  calcInvoice,
  calcItem,
  num,
  todayISO,
  addDaysISO,
  isValidISODate,
  uid,
  nextInvoiceNumber,
} from './store';
import { Btn, Field, Chips, ScreenHeader, Row, ThemeColors } from './ui';
import { AppData, Invoice, InvoiceItem, Settings, ScreenName } from './types';

interface InvoiceFormProps {
  data: AppData;
  updateData: (mutator: (draft: AppData) => void) => void;
  T: ThemeColors;
  go: (name: ScreenName, params?: Record<string, unknown>) => void;
  invoiceId?: string;
}

const blankItem = (gst: number): InvoiceItem => ({
  id: uid(),
  name: '',
  qty: 1,
  price: 0,
  discount: 0,
  gst: gst ?? 18,
});

export default function InvoiceForm({ data, updateData, T, go, invoiceId }: InvoiceFormProps) {
  const editing = invoiceId ? data.invoices.find((i) => i.id === invoiceId) : null;
  const s = data.settings;
  const [biz, setBiz] = useState<Settings>(() =>
    editing?.business || {
      businessName: s.businessName,
      address: s.address,
      mobile: s.mobile,
      gstin: s.gstin,
      logoBase64: s.logoBase64 || '',
      defaultGst: s.defaultGst,
      prefix: s.prefix,
      nextSeq: s.nextSeq,
      currency: s.currency,
      terms: s.terms,
      theme: s.theme,
    }
  );
  const [customerId, setCustomerId] = useState(editing?.customerId || '');
  const [custName, setCustName] = useState(editing?.customerName || '');
  const [custMobile, setCustMobile] = useState(editing?.customerMobile || '');
  const [custAddr, setCustAddr] = useState(editing?.customerAddress || '');
  const [custGstin, setCustGstin] = useState(editing?.customerGstin || '');
  const [date, setDate] = useState(editing?.date || todayISO());
  const [dueDate, setDueDate] = useState(editing?.dueDate || addDaysISO(todayISO(), 7));
  const [items, setItems] = useState<InvoiceItem[]>(() =>
    editing?.items?.length
      ? editing.items.map((it) => ({ ...it, qty: it.qty, price: it.price, discount: it.discount ?? 0 }))
      : [blankItem(s.defaultGst)]
  );
  const [notes, setNotes] = useState(editing?.notes || '');
  const [payMethod, setPayMethod] = useState<string>(editing?.paymentMethod || 'Cash');
  const [saveCustomer, setSaveCustomer] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [custSearch, setCustSearch] = useState('');
  const [error, setError] = useState('');

  const preview = useMemo(() => calcInvoice({ items, payments: editing?.payments || [] }), [items, editing]);
  const previewNumber = useMemo(
    () => (editing ? editing.number : nextInvoiceNumber(data.invoices, data.settings).number),
    [editing, data.invoices, data.settings]
  );

  const pickCustomer = (c: { id: string; name: string; mobile?: string; address?: string; gstin?: string }) => {
    setCustomerId(c.id);
    setCustName(c.name);
    setCustMobile(c.mobile || '');
    setCustAddr(c.address || '');
    setCustGstin(c.gstin || '');
    setPickerOpen(false);
  };
  const setItem = (id: string, patch: Partial<InvoiceItem>) =>
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  const applyProduct = (itemId: string, p: { name: string; price: number; gst: number }) =>
    setItem(itemId, { name: p.name, price: p.price, gst: p.gst });

  const save = () => {
    setError('');
    if (!custName.trim()) return setError('Customer name is required.');
    if (!isValidISODate(date)) return setError('Invoice date must be in YYYY-MM-DD format.');
    if (dueDate && !isValidISODate(dueDate)) return setError('Due date must be in YYYY-MM-DD format (or leave blank).');
    const cleanItems = items.filter((it) => String(it.name).trim() || num(it.price) > 0);
    if (cleanItems.length === 0) return setError('Add at least one product or service with a name.');
    for (const it of cleanItems) {
      if (!String(it.name).trim()) return setError('Every item needs a name.');
      if (num(it.qty) <= 0) return setError(`Quantity for "${it.name}" must be above 0.`);
      if (num(it.price) < 0) return setError(`Price for "${it.name}" cannot be negative.`);
      if (num(it.discount) < 0 || num(it.discount) > 100) return setError(`Discount for "${it.name}" must be between 0 and 100%.`);
    }

    let savedId = invoiceId;
    updateData((d) => {
      let cid = customerId;
      if (!cid && saveCustomer && custName.trim()) {
        cid = uid();
        d.customers.unshift({
          id: cid,
          name: custName.trim(),
          mobile: custMobile.trim(),
          address: custAddr.trim(),
          gstin: custGstin.trim(),
          createdAt: new Date().toISOString(),
        });
      } else if (cid) {
        const existing = d.customers.find((c) => c.id === cid);
        if (existing && saveCustomer) {
          existing.name = custName.trim();
          existing.mobile = custMobile.trim();
          existing.address = custAddr.trim();
          existing.gstin = custGstin.trim();
        }
      }
      const payload = {
        customerId: cid || '',
        customerName: custName.trim(),
        customerMobile: custMobile.trim(),
        customerAddress: custAddr.trim(),
        customerGstin: custGstin.trim(),
        business: { ...biz },
        date,
        dueDate: dueDate || '',
        items: cleanItems.map((it) => ({
          id: it.id || uid(),
          name: String(it.name).trim(),
          qty: num(it.qty),
          price: roundPrice(it.price),
          discount: num(it.discount),
          gst: num(it.gst),
        })),
        notes: notes.trim(),
        paymentMethod: payMethod,
      };
      if (editing) {
        const idx = d.invoices.findIndex((i) => i.id === editing.id);
        if (idx >= 0) d.invoices[idx] = { ...d.invoices[idx], ...payload };
      } else {
        const { number, seq } = nextInvoiceNumber(d.invoices, d.settings);
        d.settings.nextSeq = seq + 1;
        savedId = uid();
        d.invoices.unshift({ id: savedId, number, payments: [], createdAt: new Date().toISOString(), ...payload });
      }
    });
    setTimeout(() => go('invoiceView', { invoiceId: savedId }), 60);
  };

  const roundPrice = (v: string | number) => Math.round(num(v) * 100) / 100;

  const filteredCustomers = data.customers.filter(
    (c) => !custSearch || c.name.toLowerCase().includes(custSearch.toLowerCase()) || (c.mobile || '').includes(custSearch)
  );

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      <ScreenHeader
        title={editing ? `Edit ${editing.number}` : 'Create Invoice'}
        subtitle={`Invoice No: ${previewNumber}`}
        T={T}
        onBack={() => go(editing ? 'invoiceView' : 'invoices', editing ? { invoiceId: editing.id } : {})}
      />
      {error && (
        <View style={{ backgroundColor: T.red + '22', borderColor: T.red, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 }}>
          <Text style={{ color: T.red, fontWeight: '700' }}>{error}</Text>
        </View>
      )}

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 }}>
        <Text style={{ color: T.text, fontWeight: '800', marginBottom: 10 }}>Business Details</Text>
        <Field label="Business / Shop Name" value={biz.businessName} onChangeText={(v) => setBiz({ ...biz, businessName: v })} T={T} placeholder="e.g. Sharma Traders" />
        <Field label="Address" value={biz.address} onChangeText={(v) => setBiz({ ...biz, address: v })} T={T} placeholder="Shop address" multiline />
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          <View style={{ flex: 1, minWidth: 140 }}>
            <Field label="Mobile" value={biz.mobile} onChangeText={(v) => setBiz({ ...biz, mobile: v })} T={T} placeholder="98765 43210" keyboardType="phone-pad" />
          </View>
          <View style={{ flex: 1, minWidth: 140 }}>
            <Field label="GSTIN (optional)" value={biz.gstin} onChangeText={(v) => setBiz({ ...biz, gstin: v })} T={T} placeholder="22AAAAA0000A1Z5" />
          </View>
        </View>
        <Text style={{ color: T.muted, fontSize: 11 }}>Logo is managed in Settings \u2192 Business Profile.</Text>
      </View>

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 }}>
        <Text style={{ color: T.text, fontWeight: '800', marginBottom: 10 }}>Customer Details</Text>
        {data.customers.length > 0 && (
          <>
            <Btn
              title={customerId ? `Change customer (${custName})` : 'Pick saved customer'}
              variant="outline"
              T={T}
              onPress={() => setPickerOpen(!pickerOpen)}
              style={{ marginBottom: 10 }}
            />
            {pickerOpen && (
              <View style={{ marginBottom: 10 }}>
                <Field label="" value={custSearch} onChangeText={setCustSearch} T={T} placeholder="Search saved customers..." />
                {filteredCustomers.length === 0 ? (
                  <Text style={{ color: T.muted }}>No matching customers.</Text>
                ) : (
                  filteredCustomers.map((c) => (
                    <TouchableOpacity key={c.id} onPress={() => pickCustomer(c)} style={{ paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: T.border }}>
                      <Text style={{ color: T.text, fontWeight: '600' }}>{c.name}</Text>
                      <Text style={{ color: T.muted, fontSize: 12 }}>{c.mobile || ''}</Text>
                    </TouchableOpacity>
                  ))
                )}
              </View>
            )}
          </>
        )}
        <Field label="Customer Name *" value={custName} onChangeText={(v) => { setCustName(v); setCustomerId(''); }} T={T} placeholder="Customer full name" />
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          <View style={{ flex: 1, minWidth: 140 }}>
            <Field label="Mobile" value={custMobile} onChangeText={setCustMobile} T={T} placeholder="98765 43210" keyboardType="phone-pad" />
          </View>
          <View style={{ flex: 1, minWidth: 140 }}>
            <Field label="GSTIN (optional)" value={custGstin} onChangeText={setCustGstin} T={T} placeholder="GSTIN" />
          </View>
        </View>
        <Field label="Address" value={custAddr} onChangeText={setCustAddr} T={T} placeholder="Customer address" multiline />
        <TouchableOpacity onPress={() => setSaveCustomer(!saveCustomer)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View
            style={{
              width: 22,
              height: 22,
              borderRadius: 6,
              borderWidth: 1,
              borderColor: T.border,
              backgroundColor: saveCustomer ? T.accent : 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {saveCustomer && <Text style={{ color: T.onAccent, fontWeight: '900' }}>Yes</Text>}
          </View>
          <Text style={{ color: T.text, fontSize: 13 }}>Save this customer for next time</Text>
        </TouchableOpacity>
      </View>

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 }}>
        <Text style={{ color: T.text, fontWeight: '800', marginBottom: 10 }}>Invoice Details</Text>
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          <View style={{ flex: 1, minWidth: 140 }}>
            <Field label="Invoice Date *" value={date} onChangeText={setDate} T={T} placeholder="YYYY-MM-DD" hint="Format: 2026-12-10" />
          </View>
          <View style={{ flex: 1, minWidth: 140 }}>
            <Field label="Due Date" value={dueDate} onChangeText={setDueDate} T={T} placeholder="YYYY-MM-DD" hint="Optional" />
          </View>
        </View>
        <Text style={{ color: T.muted, fontSize: 12, fontWeight: '600', marginBottom: 6 }}>PAYMENT METHOD</Text>
        <Chips options={PAYMENT_METHODS_VALUES} selected={payMethod} onSelect={(v) => setPayMethod(v as string)} T={T} />
      </View>

      <Text style={{ color: T.text, fontWeight: '800', fontSize: 16, marginBottom: 8 }}>Items</Text>
      {items.map((it, idx) => {
        const c = calcItem(it);
        return (
          <View key={it.id} style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: T.text, fontWeight: '700' }}>Item {idx + 1}</Text>
              {items.length > 1 && (
                <TouchableOpacity onPress={() => setItems(items.filter((x) => x.id !== it.id))}>
                  <Text style={{ color: T.red, fontWeight: '700' }}>Remove</Text>
                </TouchableOpacity>
              )}
            </View>
            {data.products.length > 0 && (
              <View style={{ marginTop: 10 }}>
                <Text style={{ color: T.muted, fontSize: 11, fontWeight: '600', marginBottom: 5 }}>TAP A SAVED PRODUCT TO FILL PRICE + GST</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
                  {data.products.slice(0, 12).map((p) => (
                    <TouchableOpacity key={p.id} onPress={() => applyProduct(it.id, p)} style={{ backgroundColor: T.chip, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, borderColor: T.border }}>
                      <Text style={{ color: T.text, fontSize: 12 }}>{p.name} \u2022 {p.price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}
            <View style={{ marginTop: 10 }}>
              <Field label="Product / Service Name *" value={it.name} onChangeText={(v) => setItem(it.id, { name: v })} T={T} placeholder="e.g. Wheat Flour 10kg" />
              <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                <View style={{ flex: 1, minWidth: 100 }}>
                  <Field label="Qty *" value={it.qty} onChangeText={(v) => setItem(it.id, { qty: Number(v) || 1 })} T={T} keyboardType="numeric" />
                </View>
                <View style={{ flex: 1, minWidth: 100 }}>
                  <Field label="Unit Price" value={it.price} onChangeText={(v) => setItem(it.id, { price: Number(v) || 0 })} T={T} keyboardType="numeric" placeholder="0" />
                </View>
                <View style={{ flex: 1, minWidth: 100 }}>
                  <Field label="Discount %" value={it.discount} onChangeText={(v) => setItem(it.id, { discount: Number(v) || 0 })} T={T} keyboardType="numeric" />
                </View>
              </View>
              <Text style={{ color: T.muted, fontSize: 11, fontWeight: '600', marginBottom: 5 }}>GST %</Text>
              <Chips
                options={GST_RATES_VALUES.map((r) => `${r}%`)}
                selected={`${num(it.gst)}%`}
                onSelect={(v) => setItem(it.id, { gst: parseInt(v as string, 10) || 0 })}
                T={T}
              />
              <View style={{ backgroundColor: T.card2, borderRadius: 10, padding: 10 }}>
                <Row label="Taxable" value={c.net.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} T={T} />
                <Row label="GST" value={c.tax.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} T={T} />
                <Row label="Line Total" value={c.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} T={T} bold color={T.accent} />
              </View>
            </View>
          </View>
        );
      })}

      <Btn title="Add Item" variant="blue" T={T} onPress={() => setItems([...items, blankItem(s.defaultGst)])} style={{ marginBottom: 12 }} />

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 }}>
        <Field label="Notes" value={notes} onChangeText={setNotes} T={T} placeholder="Any notes for this invoice..." multiline />
        <Row label="Subtotal (before discount/tax)" value={preview.subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} T={T} />
        {preview.totalDiscount > 0 && <Row label="Discount" value={'- ' + preview.totalDiscount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} T={T} color={T.green} />}
        <Row label="Taxable Amount" value={preview.taxable.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} T={T} />
        <Row label="GST" value={preview.taxTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} T={T} />
        <View style={{ borderTopWidth: 1, borderTopColor: T.border, marginTop: 6, paddingTop: 6 }}>
          <Row label="Grand Total" value={preview.grand.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} T={T} bold color={T.accent} />
          {editing && <Row label="Already Paid" value={preview.paid.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} T={T} color={T.green} />}
          {editing && <Row label="Balance" value={preview.pending.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} T={T} bold color={preview.pending > 0 ? T.amber : T.green} />}
        </View>
      </View>

      <Btn title={editing ? 'Save Changes' : 'Save Invoice'} T={T} onPress={save} style={{ paddingVertical: 15 }} />
      <Btn title="Cancel" variant="ghost" T={T} onPress={() => go(editing ? 'invoiceView' : 'invoices', editing ? { invoiceId: editing.id } : {})} style={{ marginTop: 8 }} />
    </ScrollView>
  );
}