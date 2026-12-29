import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const current = await Notifications.getPermissionsAsync();
  const permission =
    current.status === 'granted'
      ? current
      : await Notifications.requestPermissionsAsync();
  return permission.status === 'granted';
}

export async function scheduleDailyLoggingReminder(
  enabled: boolean,
  hour: number,
  minute: number
): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter(
        (notification) =>
          notification.content.data?.sinopType === 'daily-logging-reminder'
      )
      .map((notification) =>
        Notifications.cancelScheduledNotificationAsync(notification.identifier)
      )
  );
  if (!enabled) return;

  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'A gentle Sinop check-in',
      body: "Take a moment to log today's spending.",
      data: { sinopType: 'daily-logging-reminder' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
    },
  });
}

export async function sendBudgetThresholdNotification(
  categoryName: string,
  threshold: 75 | 80 | 90 | 100,
  detail?: { title?: string; body?: string }
): Promise<void> {
  const defaultTitle =
    threshold >= 100
      ? `${categoryName} exceeded`
      : threshold >= 90
        ? `${categoryName} near limit`
        : 'Budget heads up';
  const defaultBody =
    threshold >= 100
      ? `${categoryName} has reached its budget limit.`
      : `${categoryName} spending has reached ${threshold}% of its budget.`;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: detail?.title ?? defaultTitle,
      body: detail?.body ?? defaultBody,
      data: { sinopType: 'budget-alert', categoryName, threshold },
    },
    trigger: null,
  });
}

export async function sendTestNotification(): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Sinop notifications are ready',
      body: 'Your local reminder settings are working.',
      data: { sinopType: 'test-notification' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 1,
    },
  });
}
