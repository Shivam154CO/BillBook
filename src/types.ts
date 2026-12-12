export interface Settings {
  businessName: string;
  address: string;
  mobile: string;
  gstin: string;
  logoBase64: string;
  defaultGst: number;
  prefix: string;
  nextSeq: number;
  currency: string;
  terms: string;
  theme: 'light' | 'dark';
  notificationsEnabled?: boolean;
  securityPinEnabled?: boolean;
  secretKeyEnabled?: boolean;
}

export interface Customer {
  id: string;
  name: string;
  mobile: string;
  address: string;
  gstin: string;
  createdAt: string;
}

export interface Product {
  id: string;
  name: string;
  desc: string;
  price: number;
  gst: number;
  unit: string;
  createdAt: string;
}

export interface Payment {
  id: string;
  date: string;
  amount: number;
  method: string;
  note: string;
}

export interface Attachment {
  id: string;
  uri: string;
  type: 'image' | 'document';
  name: string;
  addedAt: string;
}

export interface MoneyTransaction {
  id: string;
  customerId: string;
  customerName: string;
  qrLabel: string;
  type: 'credit' | 'debit';
  amount: number;
  date: string;
  note?: string;
  invoiceId?: string;
}

export interface InvoiceItem {
  id: string;
  name: string;
  qty: number;
  price: number;
  discount: number;
  gst: number;
}

export interface Invoice {
  id: string;
  number: string;
  customerId: string;
  customerName: string;
  customerMobile: string;
  customerAddress: string;
  customerGstin: string;
  business: Settings;
  date: string;
  dueDate: string;
  items: InvoiceItem[];
  notes: string;
  paymentMethod: string;
  payments: Payment[];
  createdAt: string;
  /** 'invoice' = normal bill with amounts; 'future' = saved customer's upcoming work, no amount yet. Legacy invoices have neither. */
  workType?: 'invoice' | 'future';
  /** Primary service name/type (mirrors items[0].name for new records). */
  serviceType?: string;
  /** Date (YYYY-MM-DD) to follow up on pending money / future work discussion. */
  nextFollowUp?: string;
  /** Discussion note recorded for the follow-up. */
  followUpNote?: string;
  /** Date (YYYY-MM-DD) the customer was last followed up with. */
  lastFollowUp?: string;
  /** Work completion status. */
  workStatus?: 'pending' | 'in_progress' | 'completed';
  /** Attachments (images/PDFs) linked to this work/invoice. */
  attachments?: Attachment[];
}

export interface AppData {
  version: number;
  settings: Settings;
  customers: Customer[];
  products: Product[];
  invoices: Invoice[];
  transactions: MoneyTransaction[];
  security?: {
    pinEnabled: boolean;
    pinHash: string;
    biometricEnabled: boolean;
    secretKeyEnabled: boolean;
    secretKeyHash: string;
    failedAttempts: number;
    lockoutUntil: number;
  };
}

export interface ThemeColors {
  bg: string;
  card: string;
  card2: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accent2: string;
  input: string;
  green: string;
  amber: string;
  red: string;
  chip: string;
  onAccent: string;
}

export interface InvoiceCalculation {
  items: Array<InvoiceItem & {
    gross: number;
    discountAmt: number;
    net: number;
    tax: number;
    amount: number;
  }>;
  subtotal: number;
  totalDiscount: number;
  taxable: number;
  taxTotal: number;
  grand: number;
  paid: number;
  pending: number;
  gstBreakdown: Record<string, { rate: number; taxable: number; tax: number }>;
  status: 'Paid' | 'Partially Paid' | 'Unpaid';
}

export interface DashboardStats {
  sales: number;
  received: number;
  pending: number;
  count: number;
  monthSales: number;
}

export interface MonthData {
  label: string;
  ym: string;
  total: number;
}

export interface CustomerTotals {
  purchases: number;
  outstanding: number;
  count: number;
}

export interface TopCustomer {
  name: string;
  purchases: number;
  pending: number;
  count: number;
}

export interface BucketData {
  label: string;
  total: number;
}

export type ScreenName =
  | 'home'
  | 'invoices'
  | 'invoiceForm'
  | 'invoiceView'
  | 'customers'
  | 'customerForm'
  | 'customerDetail'
  | 'products'
  | 'productForm'
  | 'reports'
  | 'followups'
  | 'settings'
  | 'moneyTracker';

export interface NavScreen {
  name: ScreenName;
  invoiceId?: string;
  customerId?: string;
  productId?: string;
  /** Prefill "Add Work" form for this existing customer (distinct from editing the customer). */
  workCustomerId?: string;
  /** Open the invoice screen with the "Add Money" payment form already expanded. */
  openPay?: boolean;
  /** Open the invoice screen with the follow-up section already expanded. */
  openFollow?: boolean;
  /** Restrict the invoice list to a date range (from Reports day/week rows). */
  focusFrom?: string;
  focusTo?: string;
  /** Prefill the service type when adding a customer (from Services list "Use"). */
  prefillService?: string;
  /** Prefill the default price for the prefilled service (from Services list "Use"). */
  prefillServicePrice?: number;
}

export interface DayReport {
  date: string;
  label: string;
  sales: number;
  received: number;
  pending: number;
  count: number;
}

export interface WeekReport {
  from: string;
  to: string;
  label: string;
  sales: number;
  received: number;
  pending: number;
  count: number;
}

export interface FollowUpItem {
  invoice: Invoice;
  kind: 'pending' | 'future';
  /** Effective reminder date (nextFollowUp, else dueDate for pending, else saved date). */
  reminderDate: string;
  overdue: boolean;
  attention: boolean;
  daysSince: number;
}

export const PAYMENT_METHODS = [
  'Cash',
  'UPI',
  'Bank Transfer',
  'Card',
  'Cheque',
  'Other',
];

export type PaymentMethod = typeof PAYMENT_METHODS[number];

export const GST_RATES = [0, 5, 12, 18, 28];

export type GstRate = typeof GST_RATES[number];

export const STATUS_FILTERS = ['All', 'Paid', 'Partially Paid', 'Unpaid'];

export type StatusFilter = typeof STATUS_FILTERS[number];

export interface DateFilterOption {
  label: string;
  value: string;
}

export const DATE_FILTERS: DateFilterOption[] = [
  { label: 'All Dates', value: 'all' },
  { label: 'Today', value: 'today' },
  { label: 'This Month', value: 'month' },
  { label: 'This Year', value: 'year' },
  { label: 'Custom', value: 'custom' },
];