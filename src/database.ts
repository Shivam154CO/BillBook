import { loadData, saveData, emptyData, STORAGE_KEY } from './store';
import { AppData } from './types';

let supabase: any = null;
let supabaseReady = false;

function getSupabase() {
  if (supabaseReady) return supabase;
  supabaseReady = true;
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL || '';
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';
  if (!url || !key) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createClient } = require('@supabase/supabase-js');
    supabase = createClient(url, key);
    return supabase;
  } catch {
    return null;
  }
}

export const DB_TABLE = 'billbook_data';

export function isDbConfigured(): boolean {
  return Boolean(getSupabase());
}

/** Pull latest app data from Supabase, falling back to local storage. */
export async function loadDbData(): Promise<AppData> {
  const sb = getSupabase();
  if (sb) {
    try {
      const { data, error } = await sb
        .from(DB_TABLE)
        .select('payload')
        .eq('id', 'app_data')
        .single();
      if (!error && data?.payload) return data.payload as AppData;
    } catch {
      // fall through to local
    }
  }
  return loadData();
}

/** Push app data to Supabase, keeping local storage in sync. */
export async function saveDbData(data: AppData): Promise<void> {
  await saveData(data);
  const sb = getSupabase();
  if (sb) {
    try {
      await sb.from(DB_TABLE).upsert({ id: 'app_data', payload: data, updated_at: new Date().toISOString() });
    } catch {
      // local-only persistence remains
    }
  }
}

/** Record a money transaction (credit/debit) for a QR/customer. */
export interface MoneyTransaction {
  id: string;
  customerId: string;
  customerName: string;
  qrLabel: string; // e.g. "Shivam's QR" / "Suraj's QR"
  type: 'credit' | 'debit';
  amount: number;
  date: string;
  note?: string;
  invoiceId?: string;
}

export async function recordTransaction(tx: Omit<MoneyTransaction, 'id'>): Promise<void> {
  const sb = getSupabase();
  const payload = { ...tx, id: `${Date.now()}` };
  if (sb) {
    try {
      await sb.from('money_transactions').insert(payload);
      return;
    } catch {
      // fall through
    }
  }
  // Local fallback: append to a transactions file under storage
  const existing = await loadJson<MoneyTransaction[]>(STORAGE_KEY + '_txns', []);
  existing.push(payload);
  await saveJson(STORAGE_KEY + '_txns', existing);
}

export async function listTransactions(customerId?: string): Promise<MoneyTransaction[]> {
  const sb = getSupabase();
  if (sb) {
    try {
      let q = sb.from('money_transactions').select('*').order('date', { ascending: false });
      if (customerId) q = q.eq('customerId', customerId);
      const { data } = await q;
      return (data || []) as MoneyTransaction[];
    } catch {
      // fall through
    }
  }
  return (await loadJson<MoneyTransaction[]>(STORAGE_KEY + '_txns', [])).filter((t) => !customerId || t.customerId === customerId);
}

async function loadJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const storage = (await import('@react-native-async-storage/async-storage')).default;
    const raw = await storage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function saveJson<T>(key: string, value: T): Promise<void> {
  try {
    const storage = (await import('@react-native-async-storage/async-storage')).default;
    await storage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}
