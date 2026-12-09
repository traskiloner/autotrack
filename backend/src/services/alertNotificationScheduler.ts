import prisma from '../db';
import { logger } from '../logger';
import { sendProactiveAlertReminderEmail } from './emailService';
import { calculateAverageDailyMileage, evaluateAlertRemaining } from '@autotrack/shared';

const CHECK_INTERVAL_MS = 12 * 60 * 60 * 1000; // Every 12 hours

/**
 * Checks all active maintenance alerts across vehicles and sends proactive email reminders
 * once when entering the 'warning' window (<= 1.000 km or <= 15 days) and once when 'overdue'.
 */
export async function runProactiveAlertNotificationsCheck(): Promise<number> {
  let notificationsSent = 0;

  try {
    const activeAlerts = await prisma.maintenanceAlert.findMany({
      where: {
        is_completed: false,
      },
      include: {
        car: {
          include: {
            user: {
              select: { id: true, username: true, email: true, is_active: true },
            },
            shares: {
              include: {
                user: {
                  select: { id: true, username: true, email: true, is_active: true },
                },
              },
            },
            maintenances: {
              select: { date: true, mileage: true },
            },
            fuel_logs: {
              select: { date: true, mileage: true },
            },
          },
        },
      },
    });

    for (const alert of activeAlerts) {
      const car = alert.car;
      if (!car) continue;

      const avgDailyKm = calculateAverageDailyMileage(car.mileage || 0, [
        ...car.maintenances,
        ...car.fuel_logs,
      ]);
      const summary = evaluateAlertRemaining(alert, car.mileage || 0, avgDailyKm);

      if (summary.severity === 'normal') {
        continue;
      }

      if (summary.severity === 'warning' && (alert.last_notified_state === 'warning' || alert.last_notified_state === 'overdue')) {
        continue;
      }

      if (summary.severity === 'overdue' && alert.last_notified_state === 'overdue') {
        continue;
      }

      const detailsParts = [summary.kmLabel, summary.timeLabel].filter(Boolean);
      const remainingDetails = detailsParts.join(' • ') || summary.primaryValue;
      const carInfo = `${car.brand} ${car.model} (${car.license_plate})`;

      const recipients = new Map<number, { email: string; username: string }>();
      if (car.user && car.user.is_active) {
        recipients.set(car.user.id, { email: car.user.email, username: car.user.username });
      }
      for (const share of car.shares) {
        if (share.user && share.user.is_active) {
          recipients.set(share.user.id, { email: share.user.email, username: share.user.username });
        }
      }

      for (const recipient of recipients.values()) {
        await sendProactiveAlertReminderEmail(
          recipient.email,
          recipient.username,
          carInfo,
          alert.description,
          summary.severity,
          remainingDetails
        );
        notificationsSent += 1;
      }

      await prisma.maintenanceAlert.update({
        where: { id: alert.id },
        data: {
          last_notified_at: new Date(),
          last_notified_state: summary.severity,
        },
      });
    }

    if (notificationsSent > 0) {
      logger.info({ notificationsSent }, 'Sent proactive maintenance alert reminder emails');
    }
  } catch (err) {
    logger.error({ err }, 'Error running proactive alert notifications check');
  }

  return notificationsSent;
}

export function startAlertNotificationScheduler(): NodeJS.Timeout {
  const initialTimer = setTimeout(() => {
    runProactiveAlertNotificationsCheck().catch((err) => {
      logger.error({ err }, 'Initial proactive alert check failed');
    });
  }, 15_000);
  initialTimer.unref();

  const interval = setInterval(() => {
    runProactiveAlertNotificationsCheck().catch((err) => {
      logger.error({ err }, 'Scheduled proactive alert check failed');
    });
  }, CHECK_INTERVAL_MS);
  interval.unref();

  return interval;
}
