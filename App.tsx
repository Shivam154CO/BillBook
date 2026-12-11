import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, StatusBar, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { loadData, saveData, emptyData, followUpAttentionCount, getFollowUpItems } from './src/store';
import { buildReminders, scheduleFollowUpReminders } from './src/notifications';
import { registerBillBookWidgets, refreshBillBookWidgets } from './src/widgetSetup';
import { getTheme } from './src/ui';
import { checkAppLock, isPinEnabled } from './src/security';
import { PinEntryScreen } from './src/PinEntry';
import Dashboard from './src/Dashboard';
import InvoiceList from './src/InvoiceList';
import InvoiceForm from './src/InvoiceForm';
import InvoiceView from './src/InvoiceView';
import FollowUps from './src/FollowUps';
import { CustomerList, CustomerForm, CustomerDetail } from './src/Customers';
import { ProductList, ProductForm } from './src/Products';
import Reports from './src/Reports';
import Settings from './src/Settings';
import { AppData, NavScreen } from './src/types';

const TABS = [
  { id: 'home', label: 'Home', icon: 'home-outline' as const, iconActive: 'home' as const },
  { id: 'invoices', label: 'Bills', icon: 'receipt-outline' as const, iconActive: 'receipt' as const },
  { id: 'customers', label: 'Customers', icon: 'people-outline' as const, iconActive: 'people' as const },
  { id: 'products', label: 'Services', icon: 'briefcase-outline' as const, iconActive: 'briefcase' as const },
  { id: 'followups', label: 'Follow', icon: 'notifications-outline' as const, iconActive: 'notifications' as const, badge: true },
  { id: 'settings', label: 'Settings', icon: 'settings-outline' as const, iconActive: 'settings' as const },
];

const TAB_FOR_SCREEN: Record<string, string> = {
  home: 'home', reports: 'home',
  invoices: 'invoices', invoiceForm: 'invoices', invoiceView: 'invoices',
  customers: 'customers', customerForm: 'customers', customerDetail: 'customers',
  products: 'products', productForm: 'products',
  followups: 'followups',
  settings: 'settings',
};

export default function App() {
  const [data, setData] = useState<AppData>(emptyData());
  const [loaded, setLoaded] = useState(false);
  const [appLocked, setAppLocked] = useState(true);
  const [screen, setScreen] = useState<NavScreen>({ name: 'home' });
  const dataRef = useRef<AppData>(data);
  dataRef.current = data;
  const fade = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    (async () => {
      const d = await loadData();
      setData(d);
      setLoaded(true);
      // Register all home-screen widgets
      registerBillBookWidgets();
      // Re-schedule device follow-up reminders on launch when enabled.
      if (d.settings?.notificationsEnabled) {
        scheduleFollowUpReminders(buildReminders(getFollowUpItems(d.invoices))).catch(() => {});
      }
      refreshBillBookWidgets(d).catch(() => {});
      // Check if app should be locked
      const { locked } = await checkAppLock();
      setAppLocked(locked);
    })();
  }, []);

  const handleUnlock = () => {
    setAppLocked(false);
  };

  const screenKey = `${screen.name}-${screen.invoiceId || ''}-${screen.customerId || ''}-${screen.workCustomerId || ''}-${screen.focusFrom || ''}`;
  useEffect(() => {
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }).start();
  }, [screenKey, fade]);

  const updateData = (mutator: (draft: AppData) => void) => {
    setData((prev) => {
      const draft = JSON.parse(JSON.stringify(prev));
      mutator(draft);
      saveData(draft).catch(() => {});
      refreshBillBookWidgets(draft).catch(() => {});
      return draft;
    });
  };

  const go = (name: string, params: Record<string, unknown> = {}) => setScreen({ name, ...params } as NavScreen);
  const themeMode = data.settings?.theme || 'dark';
  const T = getTheme(themeMode);
  const activeTab = TAB_FOR_SCREEN[screen.name] || 'home';
  const followBadge = loaded ? followUpAttentionCount(data.invoices || []) : 0;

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

  if (appLocked) {
    return (
      <PinEntryScreen T={T} onUnlock={handleUnlock} />
    );
  }

  const common = { data, updateData, T, go };

  let body: React.ReactNode = null;
  switch (screen.name) {
    case 'invoices': body = <InvoiceList {...common} focusFrom={screen.focusFrom} focusTo={screen.focusTo} />; break;
    case 'invoiceForm': body = <InvoiceForm {...common} invoiceId={screen.invoiceId as string | undefined} />; break;
    case 'invoiceView': body = <InvoiceView {...common} invoiceId={screen.invoiceId as string} openPay={screen.openPay} openFollow={screen.openFollow} />; break;
    case 'customers': body = <CustomerList {...common} />; break;
    case 'customerForm': body = <CustomerForm {...common} customerId={screen.customerId as string | undefined} workCustomerId={screen.workCustomerId as string | undefined} prefillService={screen.prefillService} />; break;
    case 'customerDetail': body = <CustomerDetail {...common} customerId={screen.customerId as string} />; break;
    case 'products': body = <ProductList {...common} />; break;
    case 'productForm': body = <ProductForm {...common} productId={screen.productId as string | undefined} />; break;
    case 'reports': body = <Reports {...common} />; break;
    case 'followups': body = <FollowUps {...common} />; break;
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
      <Animated.View key={screenKey} style={{ flex: 1, opacity: fade }}>{body}</Animated.View>

      {/* Floating rounded menu bar */}
      <View style={styles.tabOuter}>
        <View style={[styles.tabBar, { backgroundColor: T.card, borderColor: T.border, shadowColor: T.text }]}>
          {TABS.map((t) => {
            const active = activeTab === t.id;
            const showBadge = !!t.badge && followBadge > 0;
            return (
              <TouchableOpacity key={t.id} onPress={() => go(t.id, {})} style={styles.tab} activeOpacity={0.7}>
                <View style={[styles.iconPill, active && styles.iconPillActive]}>
                  <View>
                    <Ionicons name={active ? t.iconActive : t.icon} size={21} color={active ? T.accent : T.muted} />
                    {showBadge && (
                      <View style={[styles.badge, { backgroundColor: T.red }]}>
                        <Text style={styles.badgeText}>{followBadge > 99 ? '99+' : followBadge}</Text>
                      </View>
                    )}
                  </View>
                </View>
                <Text numberOfLines={1} style={{ fontSize: 10, fontWeight: active ? '800' : '600', color: active ? T.accent : T.muted, marginTop: 3 }}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tabOuter: { paddingHorizontal: 10, paddingTop: 2, paddingBottom: 10 },
  tabBar: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 26,
    paddingVertical: 8,
    paddingHorizontal: 4,
    elevation: 8,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  iconPill: { borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6, alignItems: 'center', justifyContent: 'center' },
  iconPillActive: { backgroundColor: 'rgba(3, 105, 161, 0.15)' },
  badge: {
    position: 'absolute',
    top: -5,
    right: -11,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
});
