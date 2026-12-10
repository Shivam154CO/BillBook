import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, StatusBar } from 'react-native';
import { loadData, saveData, emptyData } from './src/store';
import { getTheme } from './src/ui';
import Dashboard from './src/Dashboard';
import InvoiceList from './src/InvoiceList';
import InvoiceForm from './src/InvoiceForm';
import InvoiceView from './src/InvoiceView';
import { CustomerList, CustomerForm, CustomerDetail } from './src/Customers';
import { ProductList, ProductForm } from './src/Products';
import Reports from './src/Reports';
import Settings from './src/Settings';
import { AppData, ThemeColors, NavScreen } from './src/types';

const TABS = [
  { id: 'home', label: 'Home', icon: 'H' },
  { id: 'invoices', label: 'Invoices', icon: 'I' },
  { id: 'customers', label: 'Customers', icon: 'C' },
  { id: 'products', label: 'Services', icon: 'P' },
  { id: 'settings', label: 'Settings', icon: 'S' },
];

const TAB_FOR_SCREEN: Record<string, string> = {
  home: 'home', reports: 'home',
  invoices: 'invoices', invoiceForm: 'invoices', invoiceView: 'invoices',
  customers: 'customers', customerForm: 'customers', customerDetail: 'customers',
  products: 'products', productForm: 'products',
  settings: 'settings',
};

export default function App() {
  const [data, setData] = useState<AppData>(emptyData());
  const [loaded, setLoaded] = useState(false);
  const [screen, setScreen] = useState<NavScreen>({ name: 'home' });
  const dataRef = useRef<AppData>(data);
  dataRef.current = data;

  useEffect(() => {
    (async () => {
      const d = await loadData();
      setData(d);
      setLoaded(true);
    })();
  }, []);

  const updateData = (mutator: (draft: AppData) => void) => {
    setData((prev) => {
      const draft = JSON.parse(JSON.stringify(prev));
      mutator(draft);
      saveData(draft).catch(() => {});
      return draft;
    });
  };

  const go = (name: string, params: Record<string, unknown> = {}) => setScreen({ name, ...params } as NavScreen);
  const themeMode = data.settings?.theme || 'dark';
  const T = getTheme(themeMode);
  const activeTab = TAB_FOR_SCREEN[screen.name] || 'home';

  const setThemeMode = (mode: 'light' | 'dark') => {
    updateData((d) => { d.settings.theme = mode; });
  };

  if (!loaded) {
    return (
      <View style={{ flex: 1, backgroundColor: '#0F172A', alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#06B6D4', fontSize: 28, fontWeight: '800' }}>My BillBook</Text>
        <ActivityIndicator color="#06B6D4" style={{ marginTop: 16 }} />
        <Text style={{ color: '#94A3B8', marginTop: 10 }}>Loading your records...</Text>
      </View>
    );
  }

  const common = { data, updateData, T, go };

  let body: React.ReactNode = null;
  switch (screen.name) {
    case 'invoices': body = <InvoiceList {...common} />; break;
    case 'invoiceForm': body = <InvoiceForm {...common} invoiceId={screen.invoiceId as string | undefined} />; break;
    case 'invoiceView': body = <InvoiceView {...common} invoiceId={screen.invoiceId as string} openPay={screen.openPay} />; break;
    case 'customers': body = <CustomerList {...common} />; break;
    case 'customerForm': body = <CustomerForm {...common} customerId={screen.customerId as string | undefined} workCustomerId={screen.workCustomerId as string | undefined} />; break;
    case 'customerDetail': body = <CustomerDetail {...common} customerId={screen.customerId as string} />; break;
    case 'products': body = <ProductList {...common} />; break;
    case 'productForm': body = <ProductForm {...common} productId={screen.productId as string | undefined} />; break;
    case 'reports': body = <Reports {...common} />; break;
    case 'settings': body = (
      <View style={{ flex: 1 }}>
        <Settings {...common} setThemeMode={setThemeMode} />
      </View>
    ); break;
    case 'home':
    default: body = <Dashboard {...common} />; break;
  }

  return (
    <View style={{ flex: 1, backgroundColor: T.bg, paddingTop: StatusBar.currentHeight || 0 }}>
      <StatusBar barStyle={themeMode === 'light' ? 'dark-content' : 'light-content'} />
      <View style={{ flex: 1 }}>{body}</View>
      <View style={[styles.tabBar, { backgroundColor: T.card, borderTopColor: T.border }]}>
        {TABS.map((t) => {
          const active = activeTab === t.id;
          return (
            <TouchableOpacity key={t.id} onPress={() => go(t.id, {})} style={styles.tab} activeOpacity={0.75}>
              <Text style={{ fontSize: 19, color: active ? T.accent : T.muted }}>{t.icon}</Text>
              <Text style={{ fontSize: 10, fontWeight: active ? '800' : '500', color: active ? T.accent : T.muted, marginTop: 2 }}>{t.label}</Text>
              {active && <View style={{ width: 18, height: 3, borderRadius: 2, backgroundColor: T.accent, marginTop: 3 }} />}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tabBar: { flexDirection: 'row', borderTopWidth: 1, paddingTop: 8, paddingBottom: 10, paddingHorizontal: 6 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});