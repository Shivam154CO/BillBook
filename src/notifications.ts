import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { calcInvoice, inr, parseISODate, serviceNameOf } from './store';
import { FollowUpItem } from './types';

const CHANNEL_ID = 'followups';
let handlerSet = false;

export function ensureNotificationHandler(): void {
  if (handlerSet) return;
  handlerSet = true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // Notification handler unsupported in this environment (e.g. some Expo Go cases) — in-app reminders still work.
  }
}

export async function requestNotificationPermission(): Promise<{ granted: boolean; status: string }> {
  try {
    ensureNotificationHandler();
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'Follow-up reminders',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#06B6D4',
      });
    }
    const existing = await Notifications.getPermissionsAsync();
    let status = existing.status;
    if (status !== 'granted') {
      const res = await Notifications.requestPermissionsAsync();
      status = res.status;
    }
    return { granted: status === 'granted', status: String(status) };
  } catch {
    return { granted: false, status: 'error' };
  }
}

export interface ScheduledReminder {
  invoiceId: string;
  title: string;
  body: string;
  dateISO: string;
}

/** Turn follow-up queue items with a future reminder date into notification reminders (max 20, at 10:00 AM). */
export function buildReminders(items: FollowUpItem[]): ScheduledReminder[] {
  const out: ScheduledReminder[] = [];
  for (const item of items) {
    const inv = item.invoice;
    const dateISO = inv.nextFollowUp || '';
    if (!dateISO || !parseISODate(dateISO)) continue;
    const service = serviceNameOf(inv) || (item.kind === 'future' ? 'future work' : 'service');
    if (item.kind === 'future') {
      out.push({
        invoiceId: inv.id,
        title: `Future work follow-up \u2014 ${inv.customerName}`,
        body: `${service}${inv.followUpNote ? ` \u2022 ${inv.followUpNote}` : ' \u2014 discuss and start the work.'}`,
        dateISO,
      });
    } else {
      const pending = calcInvoice(inv).pending;
      out.push({
        invoiceId: inv.id,
        title: `Pending money follow-up \u2014 ${inv.customerName}`,
        body: `${service} \u2022 ${inr(pending)} pending${inv.followUpNote ? ` \u2022 ${inv.followUpNote}` : ''}`,
        dateISO,
      });
    }
  }
  return out;
}

/** Cancel previously scheduled follow-up notifications and schedule the given reminders. Returns how many were scheduled. */
export async function scheduleFollowUpReminders(reminders: ScheduledReminder[]): Promise<number> {
  ensureNotificationHandler();
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const n of scheduled) {
      if (String(n.identifier).startsWith('followup-')) {
        await Notifications.cancelScheduledNotificationAsync(n.identifier);
      }
    }
    let count = 0;
    for (const r of reminders.slice(0, 20)) {
      const base = parseISODate(r.dateISO);
      if (!base) continue;
      const at = new Date(base);
      at.setHours(10, 0, 0, 0);
      if (at.getTime() <= Date.now() + 60000) continue;
      await Notifications.scheduleNotificationAsync({
        identifier: `followup-${r.invoiceId}`,
        content: { title: r.title, body: r.body, data: { invoiceId: r.invoiceId } },
        trigger:
          Platform.OS === 'android'
            ? { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL_ID }
            : { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
      });
      count += 1;
    }
    return count;
  } catch {
    return 0;
  }
}

export async function cancelFollowUpReminders(): Promise<void> {
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const n of scheduled) {
      if (String(n.identifier).startsWith('followup-')) {
        await Notifications.cancelScheduledNotificationAsync(n.identifier);
      }
    }
  } catch {
    // ignore
  }
}
