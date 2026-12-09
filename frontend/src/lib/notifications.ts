import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { CarData, AlertData } from '@autotrack/shared';
import { evaluateAlertRemaining } from '@autotrack/shared/maintenanceSummary';

const NOTIF_ENABLED_KEY = 'autotrack_notifications_enabled';
const NOTIFIED_STATE_PREFIX = 'autotrack_local_notif_state_';

export function areDeviceNotificationsEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(NOTIF_ENABLED_KEY) !== 'false';
}

export function setDeviceNotificationsEnabled(enabled: boolean) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(NOTIF_ENABLED_KEY, enabled ? 'true' : 'false');
}

export async function getDeviceNotificationsPermission(): Promise<'granted' | 'denied' | 'prompt' | 'unsupported'> {
  try {
    if (Capacitor.isNativePlatform()) {
      const status = await LocalNotifications.checkPermissions();
      if (status.display === 'granted') return 'granted';
      if (status.display === 'denied') return 'denied';
      return 'prompt';
    }
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'granted') return 'granted';
      if (Notification.permission === 'denied') return 'denied';
      return 'prompt';
    }
  } catch {
    // Ignore permission probe error
  }
  return 'unsupported';
}

export async function requestDeviceNotificationsPermission(): Promise<'granted' | 'denied' | 'unsupported'> {
  try {
    if (Capacitor.isNativePlatform()) {
      const res = await LocalNotifications.requestPermissions();
      return res.display === 'granted' ? 'granted' : 'denied';
    }
    if (typeof window !== 'undefined' && 'Notification' in window) {
      const res = await Notification.requestPermission();
      return res === 'granted' ? 'granted' : 'denied';
    }
  } catch {
    return 'denied';
  }
  return 'unsupported';
}

/**
 * Synchronizes upcoming and due maintenance notifications on Android (via Capacitor LocalNotifications)
 * and Web (via Notification API), deduplicating already-alerted states in localStorage.
 */
export async function syncDeviceMaintenanceNotifications(
  cars: CarData[],
  alerts: AlertData[]
): Promise<void> {
  if (!areDeviceNotificationsEnabled()) return;

  const perm = await getDeviceNotificationsPermission();
  if (perm !== 'granted') return;

  const carMap = new Map<number, CarData>();
  for (const c of cars) {
    carMap.set(c.id, c);
  }

  const activeAlerts = alerts.filter((a) => !a.is_completed);

  if (Capacitor.isNativePlatform()) {
    try {
      const pending = await LocalNotifications.getPending();
      if (pending.notifications.length > 0) {
        await LocalNotifications.cancel({
          notifications: pending.notifications.map((n) => ({ id: n.id })),
        });
      }

      const notificationsToSchedule: Array<{
        id: number;
        title: string;
        body: string;
        schedule: { at: Date };
      }> = [];

      const now = Date.now();

      for (const alert of activeAlerts) {
        const car = carMap.get(alert.car_id);
        const currentMileage = car?.mileage ?? alert.current_mileage ?? 0;
        const avgDailyKm = car?.avg_daily_km ?? 0;
        const summary = evaluateAlertRemaining(alert, currentMileage, avgDailyKm);
        const carLabel = `${alert.brand || car?.brand || ''} ${alert.model || car?.model || ''}`.trim();
        const details = [summary.kmLabel, summary.timeLabel].filter(Boolean).join(' • ');

        const stateKey = `${NOTIFIED_STATE_PREFIX}${alert.id}`;
        const prevNotifiedState = localStorage.getItem(stateKey);

        // Immediate notification (5s delay) if newly entered warning or overdue
        if (
          (summary.severity === 'overdue' && prevNotifiedState !== 'overdue') ||
          (summary.severity === 'warning' && prevNotifiedState !== 'warning' && prevNotifiedState !== 'overdue')
        ) {
          notificationsToSchedule.push({
            id: alert.id * 10 + 1,
            title:
              summary.severity === 'overdue'
                ? `⚠️ Revisión vencida: ${carLabel}`
                : `🔔 Próxima revisión: ${carLabel}`,
            body: `${alert.description}${details ? ` (${details})` : ''}`,
            schedule: { at: new Date(now + 4000) },
          });
          localStorage.setItem(stateKey, summary.severity);
        }

        // Future scheduled reminder for target_date or estimated km date
        let futureTargetDate: Date | null = null;
        if (alert.target_date) {
          const parsed = new Date(alert.target_date);
          if (!isNaN(parsed.getTime())) {
            futureTargetDate = new Date(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate(), 9, 30, 0);
          }
        } else if (summary.estimatedDaysByKm && summary.estimatedDaysByKm > 1) {
          const est = new Date(now + summary.estimatedDaysByKm * 24 * 60 * 60 * 1000);
          est.setHours(9, 30, 0, 0);
          futureTargetDate = est;
        }

        if (futureTargetDate && futureTargetDate.getTime() > now + 60_000) {
          notificationsToSchedule.push({
            id: alert.id * 10 + 2,
            title: `🔧 Revisión programada hoy: ${carLabel}`,
            body: alert.description,
            schedule: { at: futureTargetDate },
          });

          const sevenDaysBefore = new Date(futureTargetDate.getTime() - 7 * 24 * 60 * 60 * 1000);
          if (sevenDaysBefore.getTime() > now + 60_000) {
            notificationsToSchedule.push({
              id: alert.id * 10 + 3,
              title: `🔔 Revisión en 7 días: ${carLabel}`,
              body: `${alert.description}${summary.kmLabel ? ` (${summary.kmLabel})` : ''}`,
              schedule: { at: sevenDaysBefore },
            });
          }
        }
      }

      if (notificationsToSchedule.length > 0) {
        await LocalNotifications.schedule({ notifications: notificationsToSchedule });
      }
    } catch (err) {
      console.warn('Could not schedule local notifications:', err);
    }
    return;
  }

  // Web Notification API fallback for newly warning/overdue alerts
  if (typeof window !== 'undefined' && 'Notification' in window) {
    for (const alert of activeAlerts) {
      const car = carMap.get(alert.car_id);
      const currentMileage = car?.mileage ?? alert.current_mileage ?? 0;
      const avgDailyKm = car?.avg_daily_km ?? 0;
      const summary = evaluateAlertRemaining(alert, currentMileage, avgDailyKm);
      if (summary.severity === 'normal') continue;

      const stateKey = `${NOTIFIED_STATE_PREFIX}${alert.id}`;
      const prevNotifiedState = localStorage.getItem(stateKey);
      if (
        (summary.severity === 'overdue' && prevNotifiedState === 'overdue') ||
        (summary.severity === 'warning' && (prevNotifiedState === 'warning' || prevNotifiedState === 'overdue'))
      ) {
        continue;
      }

      const carLabel = `${alert.brand || car?.brand || ''} ${alert.model || car?.model || ''}`.trim();
      const details = [summary.kmLabel, summary.timeLabel].filter(Boolean).join(' • ');
      try {
        new Notification(
          summary.severity === 'overdue'
            ? `Revisión vencida: ${carLabel}`
            : `Próxima revisión: ${carLabel}`,
          {
            body: `${alert.description}${details ? ` — ${details}` : ''}`,
          }
        );
        localStorage.setItem(stateKey, summary.severity);
      } catch {
        // Ignore browsers blocking constructor notifications
      }
    }
  }
}
