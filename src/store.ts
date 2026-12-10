import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AppData,
  Settings,
  Customer,
  Product,
  Invoice,
  InvoiceItem,
  Payment,
  InvoiceCalculation,
  DashboardStats,
  MonthData,
  CustomerTotals,
  TopCustomer,
  BucketData,
  GstRate,
  PaymentMethod,
  StatusFilter,
  DATE_FILTERS,
  PAYMENT_METHODS,
  GST_RATES,
} from './types';

export const STORAGE_KEY = 'mybillbook_v1';
export const GST_RATES_VALUES = GST_RATES;
export const PAYMENT_METHODS_VALUES = PAYMENT_METHODS;

export const defaultSettings = (): Settings => ({
  businessName: '',
  address: '',
  mobile: '',
  gstin: '',
  logoBase64: '',
  defaultGst: 18,
  prefix: 'INV',
  nextSeq: 1,
  currency: 'INR',
  terms: 'Payment due within 7 days. Please quote invoice number with payment.',
  theme: 'dark',
});

export const emptyData = (): AppData => ({
  version: 1,
  settings: defaultSettings(),
  customers: [],
  products: [],
  invoices: [],
});

export async function loadData(): Promise<AppData> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyData();
    const parsed = JSON.parse(raw);
    const base = emptyData();
    return {
      version: 1,
      settings: { ...base.settings, ...(parsed.settings || {}) },
      customers: Array.isArray(parsed.customers) ? parsed.customers : [],
      products: Array.isArray(parsed.products) ? parsed.products : [],
      invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
    };
  } catch {
    return emptyData();
  }
}

export async function saveData(data: AppData): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export const uid = (): string =>
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 9)}`;

export const num = (v: unknown): number => {
  const n = parseFloat(String(v ?? '').replace(/[^0-9.\-]/g, ''));
  return Number.isFinite(n) ? n : 0;
};

export const round2 = (n: number): number =>
  Math.round((n + Number.EPSILON) * 100) / 100;

export function inr(n: unknown): string {
  const v = round2(num(n));
  return v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export const todayISO = (): string => {
  const d = new Date();
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export const addDaysISO = (iso: string, days: number): string => {
  const d = parseISODate(iso) || new Date();
  d.setDate(d.getDate() + days);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export function parseISODate(iso: string): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(String(iso))) return null;
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function fmtDate(iso: string): string {
  const d = parseISODate(iso);
  if (!d) return iso || '-';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function isValidISODate(iso: string): boolean {
  return !!parseISODate(iso);
}

export function calcItem(item: Partial<InvoiceItem>): InvoiceItem & {
  gross: number;
  discountAmt: number;
  net: number;
  tax: number;
  amount: number;
} {
  const qty = Math.max(0, num(item.qty));
  const price = Math.max(0, num(item.price));
  const discount = Math.min(100, Math.max(0, num(item.discount)));
  const gst = num(item.gst);
  const gross = qty * price;
  const discountAmt = round2((gross * discount) / 100);
  const net = round2(gross - discountAmt);
  const tax = round2((net * gst) / 100);
  return {
    id: item.id || uid(),
    name: item.name || '',
    qty,
    price,
    discount,
    gst,
    gross: round2(gross),
    discountAmt,
    net,
    tax,
    amount: round2(net + tax),
  };
}

export function calcInvoice(invoice: Partial<Invoice>): InvoiceCalculation {
  const items = (invoice.items || []).map((it) => ({
    ...it,
    ...calcItem(it),
  }));
  const subtotal = round2(items.reduce((s, i) => s + i.gross, 0));
  const totalDiscount = round2(items.reduce((s, i) => s + i.discountAmt, 0));
  const taxable = round2(items.reduce((s, i) => s + i.net, 0));
  const taxTotal = round2(items.reduce((s, i) => s + i.tax, 0));
  const grand = round2(taxable + taxTotal);
  const paid = round2((invoice.payments || []).reduce((s, p) => s + num(p.amount), 0));
  const pending = round2(Math.max(0, grand - paid));
  const gstBreakdown: Record<string, { rate: number; taxable: number; tax: number }> = {};
  items.forEach((i) => {
    const r = String(i.gst);
    if (!gstBreakdown[r]) gstBreakdown[r] = { rate: i.gst, taxable: 0, tax: 0 };
    gstBreakdown[r].taxable = round2(gstBreakdown[r].taxable + i.net);
    gstBreakdown[r].tax = round2(gstBreakdown[r].tax + i.tax);
  });
  let status: InvoiceCalculation['status'] = 'Unpaid';
  if (grand <= 0) status = paid > 0 ? 'Paid' : 'Unpaid';
  else if (paid >= grand) status = 'Paid';
  else if (paid > 0) status = 'Partially Paid';
  return {
    items,
    subtotal,
    totalDiscount,
    taxable,
    taxTotal,
    grand,
    paid,
    pending,
    gstBreakdown,
    status,
  };
}

export const isFutureWork = (inv: Partial<Invoice> | null | undefined): boolean => !!inv && inv.workType === 'future';

export const serviceNameOf = (inv: Partial<Invoice> | null | undefined): string =>
  (inv?.serviceType || inv?.items?.[0]?.name || '').trim();

/** Distinct service names/types already used (saved services first, then past invoices), for quick-pick chips. */
export function pastServiceTypes(data: AppData): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const add = (raw: string | undefined | null) => {
    const name = String(raw || '').trim();
    const key = name.toLowerCase();
    if (name && !seen.has(key)) { seen.add(key); out.push(name); }
  };
  (data.products || []).forEach((p) => add(p.name));
  (data.invoices || []).forEach((inv) => {
    add(inv.serviceType);
    (inv.items || []).forEach((it) => add(it.name));
  });
  return out;
}

/**
 * Find a saved customer by mobile (preferred) or name, updating their details,
 * otherwise create them. Mutates the draft. Returns the customer id.
 */
export function upsertCustomer(draft: AppData, name: string, mobile: string): string {
  const cleanName = name.trim();
  const cleanMobile = mobile.trim();
  const digits = cleanMobile.replace(/[^0-9]/g, '');
  let found = digits
    ? draft.customers.find((c) => (c.mobile || '').replace(/[^0-9]/g, '') === digits)
    : undefined;
  if (!found && cleanName) {
    found = draft.customers.find((c) => c.name.trim().toLowerCase() === cleanName.toLowerCase());
  }
  if (found) {
    if (cleanName) found.name = cleanName;
    if (cleanMobile) found.mobile = cleanMobile;
    return found.id;
  }
  const id = uid();
  draft.customers.unshift({
    id,
    name: cleanName,
    mobile: cleanMobile,
    address: '',
    gstin: '',
    createdAt: new Date().toISOString(),
  });
  return id;
}

export function nextInvoiceNumber(invoices: Invoice[], settings: Settings): { number: string; seq: number } {
  const prefix = (settings.prefix || 'INV').trim() || 'INV';
  let seq = Math.max(1, Math.floor(num(settings.nextSeq)) || 1);
  const taken = new Set((invoices || []).map((i) => i.number));
  let number = `${prefix}-${String(seq).padStart(4, '0')}`;
  while (taken.has(number)) {
    seq += 1;
    number = `${prefix}-${String(seq).padStart(4, '0')}`;
  }
  return { number, seq };
}

export function dashboardStats(invoices: Invoice[]): DashboardStats {
  const list = invoices || [];
  let sales = 0;
  let received = 0;
  let pending = 0;
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  let monthSales = 0;
  list.forEach((inv) => {
    if (isFutureWork(inv)) return;
    const c = calcInvoice(inv);
    sales += c.grand;
    received += c.paid;
    pending += c.pending;
    if (String(inv.date || '').startsWith(ym)) monthSales += c.grand;
  });
  return {
    sales: round2(sales),
    received: round2(received),
    pending: round2(pending),
    count: list.filter((i) => !isFutureWork(i)).length,
    monthSales: round2(monthSales),
  };
}

export function last6Months(invoices: Invoice[]): MonthData[] {
  const out: MonthData[] = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-IN', { month: 'short' });
    let total = 0;
    (invoices || []).forEach((inv) => {
      if (!isFutureWork(inv) && String(inv.date || '').startsWith(ym)) total += calcInvoice(inv).grand;
    });
    out.push({ label, ym, total: round2(total) });
  }
  return out;
}

export function customerTotals(invoices: Invoice[], customerId: string, customerName?: string): CustomerTotals {
  let purchases = 0;
  let outstanding = 0;
  let count = 0;
  (invoices || []).forEach((inv) => {
    if (isFutureWork(inv)) return;
    const match = customerId ? inv.customerId === customerId : false;
    const matchByName = !customerId && customerName && inv.customerName === customerName;
    if (match || matchByName) {
      const c = calcInvoice(inv);
      purchases += c.grand;
      outstanding += c.pending;
      count += 1;
    }
  });
  return { purchases: round2(purchases), outstanding: round2(outstanding), count };
}

export function topCustomers(invoices: Invoice[], limit = 5): TopCustomer[] {
  const map: Record<string, TopCustomer> = {};
  (invoices || []).forEach((inv) => {
    if (isFutureWork(inv)) return;
    const k = inv.customerId || inv.customerName || 'Unknown';
    if (!map[k]) map[k] = { name: inv.customerName || 'Unknown', purchases: 0, pending: 0, count: 0 };
    const c = calcInvoice(inv);
    map[k].purchases = round2(map[k].purchases + c.grand);
    map[k].pending = round2(map[k].pending + c.pending);
    map[k].count += 1;
  });
  return Object.values(map).sort((a, b) => b.purchases - a.purchases).slice(0, limit);
}

export function filterByRange(invoices: Invoice[], range: string): Invoice[] {
  const list = invoices || [];
  if (range === 'all') return list;
  const now = new Date();
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  let from: string | null = null;
  let to: string | null = null;
  if (range === 'today') {
    from = iso(now);
    to = from;
  } else if (range === 'week') {
    const s = new Date(now);
    s.setDate(now.getDate() - 6);
    from = iso(s);
    to = iso(now);
  } else if (range === 'month') {
    from = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    to = iso(now);
  } else if (range === 'year') {
    from = `${now.getFullYear()}-01-01`;
    to = iso(now);
  }
  if (!from || !to) return list;
  return list.filter((i) => i.date >= from && i.date <= to);
}

export function bucketsByRange(invoices: Invoice[], range: string): BucketData[] {
  if (range === 'today' || range === 'week') {
    const out: BucketData[] = [];
    const now = new Date();
    const days = range === 'today' ? 1 : 7;
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      let total = 0;
      (invoices || []).forEach((inv) => {
        if (!isFutureWork(inv) && inv.date === key) total += calcInvoice(inv).grand;
      });
      out.push({ label: d.toLocaleDateString('en-IN', { weekday: 'short' }), total: round2(total) });
    }
    return out;
  }
  if (range === 'year') {
    const out: BucketData[] = [];
    const y = new Date().getFullYear();
    for (let m = 0; m < 12; m++) {
      const ym = `${y}-${String(m + 1).padStart(2, '0')}`;
      const label = new Date(y, m, 1).toLocaleDateString('en-IN', { month: 'short' });
      let total = 0;
      (invoices || []).forEach((inv) => {
        if (!isFutureWork(inv) && String(inv.date || '').startsWith(ym)) total += calcInvoice(inv).grand;
      });
      out.push({ label, total: round2(total) });
    }
    return out;
  }
  return last6Months(invoices).map((x) => ({ label: x.label, total: x.total }));
}