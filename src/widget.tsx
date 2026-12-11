import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';

export interface BillBookWidgetData {
  businessName: string;
  pending: number;
  receivedToday: number;
  followDue: number;
  futureCount: number;
  totalSales: number;
  pendingCustomers: number;
  invoicesCount: number;
}

const money = (n: number) =>
  `\u20B9${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const compactMoney = (n: number) => {
  const v = Number(n || 0);
  if (v >= 10000000) return `\u20B9${(v / 10000000).toFixed(1)}Cr`;
  if (v >= 100000) return `\u20B9${(v / 100000).toFixed(1)}L`;
  if (v >= 1000) return `\u20B9${(v / 1000).toFixed(1)}k`;
  return `\u20B9${v.toLocaleString('en-IN')}`;
};

/**
 * 1. PENDING WIDGET - Shows pending amount, received today, follow-ups
 */
export function PendingWidgetView({ data }: { data: BillBookWidgetData }) {
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        backgroundColor: '#0F172A',
        borderRadius: 16,
        padding: 14,
        width: 'match_parent',
        height: 'match_parent',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: 'match_parent' }}>
        <TextWidget text={data.businessName || 'BillBook'} style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '800' }} />
        <TextWidget text="PENDING" style={{ color: '#FBBF24', fontSize: 11, fontWeight: '700' }} />
      </FlexWidget>
      <TextWidget text={money(data.pending)} style={{ color: '#FBBF24', fontSize: 27, fontWeight: '800', marginTop: 4 }} />
      <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: 'match_parent', marginTop: 4 }}>
        <TextWidget text={`Received today ${money(data.receivedToday)}`} style={{ color: '#34D399', fontSize: 12, fontWeight: '700' }} />
        <TextWidget
          text={`Follow-ups: ${data.followDue}`}
          style={{ color: data.followDue > 0 ? '#F87171' : '#94A3B8', fontSize: 12, fontWeight: '700' }}
        />
      </FlexWidget>
      <TextWidget
        text={data.futureCount > 0 ? `Future work: ${data.futureCount} • Tap to open` : 'Tap to open BillBook'}
        style={{ color: '#94A3B8', fontSize: 11, marginTop: 4 }}
      />
    </FlexWidget>
  );
}

/**
 * 2. SALES WIDGET - Shows total sales, today's sales
 */
export function SalesWidgetView({ data }: { data: BillBookWidgetData }) {
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        backgroundColor: '#064E3B',
        borderRadius: 16,
        padding: 14,
        width: 'match_parent',
        height: 'match_parent',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: 'match_parent' }}>
        <TextWidget text={data.businessName || 'BillBook'} style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '800' }} />
        <TextWidget text="SALES" style={{ color: '#34D399', fontSize: 11, fontWeight: '700' }} />
      </FlexWidget>
      <TextWidget text={money(data.totalSales)} style={{ color: '#34D399', fontSize: 27, fontWeight: '800', marginTop: 4 }} />
      <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: 'match_parent', marginTop: 4 }}>
        <TextWidget text={`Today: ${money(data.receivedToday)}`} style={{ color: '#A7F3D0', fontSize: 12, fontWeight: '700' }} />
        <TextWidget
          text={`Invoices: ${data.invoicesCount}`}
          style={{ color: '#94A3B8', fontSize: 12, fontWeight: '700' }}
        />
      </FlexWidget>
      <TextWidget text="Total sales all-time • Tap for details" style={{ color: '#94A3B8', fontSize: 11, marginTop: 4 }} />
    </FlexWidget>
  );
}

/**
 * 3. PENDING CUSTOMERS WIDGET - Shows customers with pending amounts
 */
export function PendingCustomersWidgetView({ data }: { data: BillBookWidgetData }) {
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        backgroundColor: '#7F1D1D',
        borderRadius: 16,
        padding: 14,
        width: 'match_parent',
        height: 'match_parent',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: 'match_parent' }}>
        <TextWidget text={data.businessName || 'BillBook'} style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '800' }} />
        <TextWidget text="DUE CUSTOMERS" style={{ color: '#F87171', fontSize: 11, fontWeight: '700' }} />
      </FlexWidget>
      <TextWidget text={String(data.pendingCustomers)} style={{ color: '#F87171', fontSize: 27, fontWeight: '800', marginTop: 4 }} />
      <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: 'match_parent', marginTop: 4 }}>
        <TextWidget text={`Total due: ${money(data.pending)}`} style={{ color: '#FBBF24', fontSize: 12, fontWeight: '700' }} />
        <TextWidget
          text={`Follow-ups: ${data.followDue}`}
          style={{ color: data.followDue > 0 ? '#F87171' : '#94A3B8', fontSize: 12, fontWeight: '700' }}
        />
      </FlexWidget>
      <TextWidget text="Customers with pending payments • Tap to view" style={{ color: '#94A3B8', fontSize: 11, marginTop: 4 }} />
    </FlexWidget>
  );
}

/**
 * 4. REPORTS WIDGET - Quick summary
 */
export function ReportsWidgetView({ data }: { data: BillBookWidgetData }) {
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        backgroundColor: '#1E1B4B',
        borderRadius: 16,
        padding: 14,
        width: 'match_parent',
        height: 'match_parent',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: 'match_parent' }}>
        <TextWidget text={data.businessName || 'BillBook'} style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '800' }} />
        <TextWidget text="REPORTS" style={{ color: '#A5B4FC', fontSize: 11, fontWeight: '700' }} />
      </FlexWidget>
      <FlexWidget style={{ flexDirection: 'column', marginTop: 4 }}>
        <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', width: 'match_parent', marginBottom: 6 }}>
          <TextWidget text="Total Sales" style={{ color: '#94A3B8', fontSize: 11 }} />
          <TextWidget text={money(data.totalSales)} style={{ color: '#34D399', fontSize: 13, fontWeight: '800' }} />
        </FlexWidget>
        <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', width: 'match_parent', marginBottom: 6 }}>
          <TextWidget text="Pending" style={{ color: '#94A3B8', fontSize: 11 }} />
          <TextWidget text={money(data.pending)} style={{ color: '#FBBF24', fontSize: 13, fontWeight: '800' }} />
        </FlexWidget>
        <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', width: 'match_parent', marginBottom: 6 }}>
          <TextWidget text="Received Today" style={{ color: '#94A3B8', fontSize: 11 }} />
          <TextWidget text={money(data.receivedToday)} style={{ color: '#A7F3D0', fontSize: 13, fontWeight: '800' }} />
        </FlexWidget>
        <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', width: 'match_parent' }}>
          <TextWidget text="Invoices" style={{ color: '#94A3B8', fontSize: 11 }} />
          <TextWidget text={String(data.invoicesCount)} style={{ color: '#A5B4FC', fontSize: 13, fontWeight: '800' }} />
        </FlexWidget>
      </FlexWidget>
      <TextWidget text="Tap for full reports & analytics" style={{ color: '#94A3B8', fontSize: 11, marginTop: 4 }} />
    </FlexWidget>
  );
}

/**
 * 5. COMBINED WIDGET - All in one (larger size)
 */
export function CombinedWidgetView({ data }: { data: BillBookWidgetData }) {
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        backgroundColor: '#0F172A',
        borderRadius: 16,
        padding: 16,
        width: 'match_parent',
        height: 'match_parent',
        flexDirection: 'column',
      }}
    >
      <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: 'match_parent', marginBottom: 8 }}>
        <TextWidget text={data.businessName || 'BillBook'} style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }} />
        <TextWidget text="DASHBOARD" style={{ color: '#06B6D4', fontSize: 10, fontWeight: '700' }} />
      </FlexWidget>
      
      <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', width: 'match_parent', marginBottom: 12 }}>
        <FlexWidget style={{ flex: 1, backgroundColor: '#1E293B', borderRadius: 10, padding: 10, marginRight: 4 }}>
          <TextWidget text="PENDING" style={{ color: '#FBBF24', fontSize: 10, fontWeight: '700' }} />
          <TextWidget text={money(data.pending)} style={{ color: '#FBBF24', fontSize: 18, fontWeight: '800', marginTop: 2 }} />
        </FlexWidget>
        <FlexWidget style={{ flex: 1, backgroundColor: '#1E293B', borderRadius: 10, padding: 10, marginLeft: 4 }}>
          <TextWidget text="SALES" style={{ color: '#34D399', fontSize: 10, fontWeight: '700' }} />
          <TextWidget text={compactMoney(data.totalSales)} style={{ color: '#34D399', fontSize: 18, fontWeight: '800', marginTop: 2 }} />
        </FlexWidget>
      </FlexWidget>
      
      <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', width: 'match_parent', marginBottom: 12 }}>
        <FlexWidget style={{ flex: 1, backgroundColor: '#1E293B', borderRadius: 10, padding: 10, marginRight: 4 }}>
          <TextWidget text="TODAY" style={{ color: '#A7F3D0', fontSize: 10, fontWeight: '700' }} />
          <TextWidget text={money(data.receivedToday)} style={{ color: '#A7F3D0', fontSize: 18, fontWeight: '800', marginTop: 2 }} />
        </FlexWidget>
        <FlexWidget style={{ flex: 1, backgroundColor: '#1E293B', borderRadius: 10, padding: 10, marginLeft: 4 }}>
          <TextWidget text="INVOICES" style={{ color: '#A5B4FC', fontSize: 10, fontWeight: '700' }} />
          <TextWidget text={String(data.invoicesCount)} style={{ color: '#A5B4FC', fontSize: 18, fontWeight: '800', marginTop: 2 }} />
        </FlexWidget>
      </FlexWidget>
      
      <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: 'match_parent' }}>
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TextWidget text={`\u{1F514} ${data.followDue}`} style={{ color: data.followDue > 0 ? '#F87171' : '#94A3B8', fontSize: 12, fontWeight: '700', marginRight: 6 }} />
          <TextWidget text={`\u{1F4C5} ${data.futureCount}`} style={{ color: '#94A3B8', fontSize: 12, fontWeight: '700' }} />
        </FlexWidget>
        <TextWidget text={`\u{1F465} ${data.pendingCustomers}`} style={{ color: '#F87171', fontSize: 12, fontWeight: '700' }} />
      </FlexWidget>
    </FlexWidget>
  );
}