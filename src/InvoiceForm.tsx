import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import {
  calcInvoice,
  num,
  todayISO,
  uid,
  nextInvoiceNumber,
  pastServiceTypes,
  serviceNameOf,
  isFutureWork,
  upsertCustomer,
} from './store';
import { Btn, Field, Chips, ScreenHeader, Row, ThemeColors } from './ui';
import { AppData, ScreenName } from './types';
import { inr } from './store';

interface InvoiceFormProps {
  data: AppData;
  updateData: (mutator: (draft: AppData) => void) => void;
  T: ThemeColors;
  go: (name: ScreenName, params?: Record<string, unknown>) => void;
  invoiceId?: string;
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
  const [service, setService] = useState(editing ? serviceNameOf(editing) : '');
  const [paid, setPaid] = useState(editing && initial ? String(initial.paid || '') : '');
  const [pending, setPending] = useState(editing && initial ? String(initial.pending || '') : '');
  const [note, setNote] = useState(editing?.notes || '');
  const [error, setError] = useState('');

  const services = useMemo(() => pastServiceTypes(data), [data]);
  const total = roundAmt(num(paid) + num(pending));
  const isLegacyMulti = !!editing && (editing.items?.length || 0) > 1;

  const pickCustomer = (c: { id: string; name: string; mobile?: string }) => {
    setCustomerId(c.id);
    setCustName(c.name);
    setCustMobile(c.mobile || '');
  };

  const save = () => {
    setError('');
    if (!custName.trim()) return setError('Customer name is required.');
    if (!service.trim()) return setError('Service type is required.');
    if (num(paid) < 0 || num(pending) < 0) return setError('Paid and pending amounts cannot be negative.');
    const paidAmt = roundAmt(paid);
    const pendingAmt = roundAmt(pending);
    const totalAmt = roundAmt(paidAmt + pendingAmt);
    // A future work saved with no amounts stays future; anything else needs an amount.
    const staysFuture = wasFuture && totalAmt <= 0;
    if (!staysFuture && totalAmt <= 0) {
      return setError('Enter Paid Amount or Pending Amount \u2014 or save this customer as Future Work from Add Customer.');
    }

    let savedId = invoiceId;
    updateData((d) => {
      const cid = upsertCustomer(d, custName, custMobile);
      const cust = d.customers.find((c) => c.id === cid);
      const firstPayment = editing?.payments?.[0];
      const paidUnchanged = !!editing && initial && paidAmt === roundAmt(initial.paid);
      const payments = staysFuture
        ? []
        : paidAmt > 0
          ? paidUnchanged && editing
            ? editing.payments || []
            : [{ id: firstPayment?.id || uid(), date: firstPayment?.date || todayISO(), amount: paidAmt, method: firstPayment?.method || 'Cash', note: firstPayment?.note || '' }]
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
        items: [{ id: editing?.items?.[0]?.id || uid(), name: service.trim(), qty: 1, price: totalAmt, discount: 0, gst: 0 }],
        notes: note.trim(),
        paymentMethod: editing?.paymentMethod || 'Cash',
        payments,
        workType: (staysFuture ? 'future' : 'invoice') as 'future' | 'invoice',
        serviceType: service.trim(),
      };
      if (editing) {
        const idx = d.invoices.findIndex((i) => i.id === editing.id);
        if (idx < 0) return;
        let number = d.invoices[idx].number || '';
        if (!staysFuture && !number) {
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
        subtitle={wasFuture ? 'Enter the amounts now \u2014 saving creates the invoice.' : editing ? 'Update service, paid/pending amounts or note.' : 'Saving creates the customer and invoice together.'}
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
            <Text style={{ color: T.muted, fontSize: 11, fontWeight: '600', marginBottom: 5 }}>SAVED CUSTOMERS \u2014 TAP TO USE</Text>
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
        <Field label="Customer Name *" value={custName} onChangeText={(v) => { setCustName(v); setCustomerId(''); }} T={T} placeholder="Customer full name" />
        <Field label="Mobile Number" value={custMobile} onChangeText={(v) => { setCustMobile(v); setCustomerId(''); }} T={T} placeholder="98765 43210" keyboardType="phone-pad" />
      </View>

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 }}>
        <Text style={{ color: T.text, fontWeight: '800', marginBottom: 10 }}>Service &amp; Money</Text>
        <Field label="Service Type *" value={service} onChangeText={setService} T={T} placeholder="e.g. Haircut, AC Repair, Consultation" hint={isLegacyMulti ? 'Older multi-item invoice: saving keeps one service line with the total amount.' : undefined} />
        {services.length > 0 && (
          <>
            <Text style={{ color: T.muted, fontSize: 11, fontWeight: '600', marginBottom: 5 }}>PREVIOUS SERVICES \u2014 TAP TO USE</Text>
            <Chips options={services.slice(0, 16)} selected={service} onSelect={(v) => setService(String(v))} T={T} />
          </>
        )}
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          <View style={{ flex: 1, minWidth: 140 }}>
            <Field label="Paid Amount (₹)" value={paid} onChangeText={setPaid} T={T} keyboardType="decimal-pad" placeholder="0" />
          </View>
          <View style={{ flex: 1, minWidth: 140 }}>
            <Field label="Pending Amount (₹)" value={pending} onChangeText={setPending} T={T} keyboardType="decimal-pad" placeholder="0" />
          </View>
        </View>
        <Row label="Invoice Total (Paid + Pending)" value={inr(total)} T={T} bold color={T.accent} />
        {wasFuture && total <= 0 && (
          <Text style={{ color: T.muted, fontSize: 12 }}>Leave both amounts at 0 to keep this as Future Work.</Text>
        )}
      </View>

      <View style={{ backgroundColor: T.card, borderColor: T.border, borderWidth: 1, borderRadius: 16, padding: 14 }}>
        <Field label="Note / Tip (optional)" value={note} onChangeText={setNote} T={T} placeholder="Any note for this customer/work..." multiline />
      </View>

      <Btn title={wasFuture && total <= 0 ? 'Save Future Work' : editing ? 'Save Changes' : 'Add Customer & Create Invoice'} T={T} onPress={save} style={{ marginTop: 14, paddingVertical: 15 }} />
      <Btn title="Cancel" variant="ghost" T={T} onPress={() => go(editing ? 'invoiceView' : 'invoices', editing ? { invoiceId: editing.id } : {})} style={{ marginTop: 8 }} />
      {data.customers.length > 0 && !editing && (
        <TouchableOpacity onPress={() => go('customers', {})} style={{ alignItems: 'center', marginTop: 4 }}>
          <Text style={{ color: T.muted, fontSize: 12 }}>Just saving a future customer/work? Use Customers \u2192 + \u2192 Future Work.</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}
