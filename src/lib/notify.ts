// Local reminders: one notification on the morning a bill falls due. Best-effort, never throws.
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { Repo } from '../db/repo';
import { Fmt } from './format';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export async function ensureNotifyPermission(): Promise<boolean> {
  try {
    if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('dues', { name: 'Payment reminders', importance: Notifications.AndroidImportance.DEFAULT });
    const cur = await Notifications.getPermissionsAsync();
    if (cur.granted) return true;
    return (await Notifications.requestPermissionsAsync()).granted;
  } catch { return false; }
}

export async function syncReminders() {
  try {
    const s = await Repo.getSettings();
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (!s.notifyEnabled) return;
    if (!(await Notifications.getPermissionsAsync()).granted) return;
    const open = (await Repo.listBills({ status: 'all' })).filter((b) => b.paid < b.total && b.dueDate);
    const now = Date.now();
    const jobs = open.map((b) => { const [y, m, d] = b.dueDate.split('-').map(Number); return { b, at: new Date(y, m - 1, d, s.reminderHour, 0, 0).getTime() }; })
      .filter((j) => j.at > now).sort((a, b) => a.at - b.at).slice(0, 60); // platforms cap pending local notifications
    for (const { b, at } of jobs) {
      await Notifications.scheduleNotificationAsync({
        content: { title: 'Payment due today', body: `${b.customerName} owes ${Fmt.money(b.total - b.paid)} on ${b.number}` },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at), channelId: 'dues' },
      });
    }
  } catch { /* reminders are best-effort */ }
}
