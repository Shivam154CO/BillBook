import React from 'react';
import { loadData, emptyData, dashboardStats, moneyReceivedOn, todayISO, followUpAttentionCount, customerTotals, calcInvoice } from './store';
import { AppData } from './types';
import type { BillBookWidgetData } from './widget';

export const WIDGET_NAME = 'PendingWidget';
export const SALES_WIDGET_NAME = 'SalesWidget';
export const PENDING_CUSTOMERS_WIDGET_NAME = 'PendingCustomersWidget';
export const REPORTS_WIDGET_NAME = 'ReportsWidget';
export const COMBINED_WIDGET_NAME = 'CombinedWidget';

export function widgetDataFrom(data: AppData): BillBookWidgetData {
  const invoices = data.invoices || [];
  const stats = dashboardStats(invoices);
  
  // Count customers with pending amounts
  const customersWithPending = new Set<string>();
  invoices.forEach((inv) => {
    if (!inv.workType || inv.workType !== 'future') {
      const c = calcInvoice(inv);
      if (c.pending > 0 && inv.customerId) {
        customersWithPending.add(inv.customerId);
      }
    }
  });
  
  return {
    businessName: data.settings?.businessName || 'BillBook',
    pending: stats.pending,
    receivedToday: moneyReceivedOn(invoices, todayISO()),
    followDue: followUpAttentionCount(invoices),
    futureCount: invoices.filter((i) => i.workType === 'future').length,
    totalSales: stats.sales,
    pendingCustomers: customersWithPending.size,
    invoicesCount: invoices.filter((i) => i.workType !== 'future').length,
  };
}

async function loadWidgetData(): Promise<BillBookWidgetData> {
  try {
    return widgetDataFrom(await loadData());
  } catch {
    return widgetDataFrom(emptyData());
  }
}

/**
 * Registers all Android home-screen widget task handlers.
 * The native widget module is loaded lazily inside try/catch: in Expo Go the native module does
 * not exist, so registration silently skips — the widget works in the
 * installed APK/development build.
 */
export function registerBillBookWidgets(): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const lib = require('react-native-android-widget');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const widgetViews = require('./widget');
    
    const widgetConfigs = [
      { name: WIDGET_NAME, View: widgetViews.PendingWidgetView },
      { name: SALES_WIDGET_NAME, View: widgetViews.SalesWidgetView },
      { name: PENDING_CUSTOMERS_WIDGET_NAME, View: widgetViews.PendingCustomersWidgetView },
      { name: REPORTS_WIDGET_NAME, View: widgetViews.ReportsWidgetView },
      { name: COMBINED_WIDGET_NAME, View: widgetViews.CombinedWidgetView },
    ];
    
    widgetConfigs.forEach(({ name, View }) => {
      lib.registerWidgetTaskHandler(async ({ widgetInfo, renderWidget }: any) => {
        if (!widgetInfo || widgetInfo.widgetName !== name) return;
        // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
        renderWidget(React.createElement(View, { data: await loadWidgetData() }));
      });
    });
  } catch {
    // Widget unavailable in this runtime (e.g. Expo Go) — app continues normally.
  }
}

/** Refreshes all placed widgets with the latest numbers (call after data changes). */
export async function refreshBillBookWidgets(data?: AppData): Promise<void> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const lib = require('react-native-android-widget');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const widgetViews = require('./widget');
    
    const widgetData = data ? widgetDataFrom(data) : await loadWidgetData();
    
    const widgetConfigs = [
      { name: WIDGET_NAME, View: widgetViews.PendingWidgetView },
      { name: SALES_WIDGET_NAME, View: widgetViews.SalesWidgetView },
      { name: PENDING_CUSTOMERS_WIDGET_NAME, View: widgetViews.PendingCustomersWidgetView },
      { name: REPORTS_WIDGET_NAME, View: widgetViews.ReportsWidgetView },
      { name: COMBINED_WIDGET_NAME, View: widgetViews.CombinedWidgetView },
    ];
    
    await Promise.all(
      widgetConfigs.map(({ name, View }) =>
        lib.requestWidgetUpdate({
          widgetName: name,
          // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
          renderWidget: async () => React.createElement(View, { data: widgetData }),
        })
      )
    );
  } catch {
    // Widget unavailable in this runtime — ignore.
  }
}
