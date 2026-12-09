export interface MileageHistoryPoint {
  date?: string | Date | null;
  mileage?: number | null;
}

export interface SchedulableAlertLike {
  id: number;
  description: string;
  target_date: string | Date | null;
  target_mileage: number | null;
  is_periodic?: boolean | null;
  interval_km?: number | null;
  interval_months?: number | null;
  is_completed?: boolean | null;
}

export type AlertUrgencySeverity = 'normal' | 'warning' | 'overdue';

export interface AlertRemainingSummary<T extends SchedulableAlertLike = SchedulableAlertLike> {
  alert: T;
  severity: AlertUrgencySeverity;
  /** Positive = km remaining, 0 = exact target reached, negative = km exceeded */
  remainingKm: number | null;
  /** Calendar days until target_date (0 = today, negative = days past due) */
  remainingDaysByDate: number | null;
  /** Estimated days until target_mileage based on avgDailyKm (null if avgDailyKm <= 0) */
  estimatedDaysByKm: number | null;
  /** Main compact value for stat cards, e.g. "11.600 km", "3 meses", "Hoy", "Vencida" */
  primaryValue: string;
  /** Formatted remaining km label, e.g. "Faltan 11.600 km" or "Superado en 1.200 km" */
  kmLabel: string | null;
  /** Formatted remaining/estimated time label, e.g. "~5 meses est." or "Faltan 3 meses" */
  timeLabel: string | null;
  /** Effective days score used to rank urgency (smaller = sooner/more urgent) */
  effectiveDaysScore: number;
}

const MS_PER_DAY = 1000 * 60 * 60 * 24;
const AVG_DAYS_PER_MONTH = 30.4375;

function formatKmInt(value: number): string {
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Computes average daily mileage (km/day) from historical maintenance & fuel points
 * plus current car odometer reading. Returns 0 when there is not enough history (< 2 points >= 1 day apart).
 */
export function calculateAverageDailyMileage(
  currentMileage: number,
  historyPoints: MileageHistoryPoint[],
  now: Date = new Date()
): number {
  const points: { date: Date; mileage: number }[] = [];

  for (const p of historyPoints) {
    if (p.date && typeof p.mileage === 'number' && p.mileage > 0) {
      const parsed = p.date instanceof Date ? p.date : new Date(p.date);
      if (!isNaN(parsed.getTime())) {
        points.push({ date: parsed, mileage: p.mileage });
      }
    }
  }

  points.push({ date: now, mileage: currentMileage || 0 });
  points.sort((a, b) => a.date.getTime() - b.date.getTime());

  const uniquePoints: { date: Date; mileage: number }[] = [];
  for (const p of points) {
    if (uniquePoints.length === 0) {
      uniquePoints.push(p);
    } else {
      const last = uniquePoints[uniquePoints.length - 1];
      const dayDiff = Math.abs(p.date.getTime() - last.date.getTime()) / MS_PER_DAY;
      if (dayDiff >= 1 && p.mileage > last.mileage) {
        uniquePoints.push(p);
      }
    }
  }

  if (uniquePoints.length < 2) return 0;

  const earliest = uniquePoints[0];
  const latest = uniquePoints[uniquePoints.length - 1];
  const totalDays = (latest.date.getTime() - earliest.date.getTime()) / MS_PER_DAY;
  const totalKm = latest.mileage - earliest.mileage;

  if (totalDays <= 0 || totalKm <= 0) return 0;
  return totalKm / totalDays;
}

/**
 * Formats a positive duration in days into concise Spanish ("14 días", "1,5 meses", "4 meses", "1 año y 2 meses").
 */
export function formatRemainingDuration(days: number, options?: { approximate?: boolean }): string {
  const approx = Boolean(options?.approximate);
  const prefix = approx ? '~' : '';

  if (days <= 0) return 'Hoy';
  const roundedDays = Math.round(days);
  if (roundedDays <= 1) return `${prefix}1 día`;
  if (roundedDays < 30) return `${prefix}${roundedDays} días`;

  if (roundedDays < 60) {
    const rem = Math.max(0, roundedDays - 30);
    if (approx) {
      if (rem >= 12 && rem <= 18) return '~1,5 meses';
      if (rem > 18) return '~2 meses';
      return '~1 mes';
    }
    if (rem === 0) return '1 mes';
    return `1 mes y ${rem} ${rem === 1 ? 'día' : 'días'}`;
  }

  const totalMonths = Math.round(roundedDays / AVG_DAYS_PER_MONTH);
  if (totalMonths < 12) {
    const m = Math.max(2, totalMonths);
    return `${prefix}${m} meses`;
  }

  const years = Math.floor(totalMonths / 12);
  const remMonths = totalMonths % 12;
  const yearsStr = `${years} ${years === 1 ? 'año' : 'años'}`;
  if (remMonths === 0) {
    return `${prefix}${yearsStr}`;
  }
  return `${prefix}${yearsStr} y ${remMonths} ${remMonths === 1 ? 'mes' : 'meses'}`;
}

/**
 * Evaluates remaining kilometers and remaining / estimated time for a scheduled maintenance/oil alert.
 */
export function evaluateAlertRemaining<T extends SchedulableAlertLike>(
  alert: T,
  currentMileage: number,
  avgDailyKm: number = 0,
  now: Date = new Date()
): AlertRemainingSummary<T> {
  const hasKm = alert.target_mileage !== null && alert.target_mileage !== undefined;
  const remainingKm = hasKm ? Number(alert.target_mileage) - (currentMileage || 0) : null;

  let estimatedDaysByKm: number | null = null;
  if (remainingKm !== null) {
    if (remainingKm <= 0) {
      estimatedDaysByKm = 0;
    } else if (avgDailyKm > 0) {
      estimatedDaysByKm = Math.max(1, Math.round(remainingKm / avgDailyKm));
    }
  }

  let remainingDaysByDate: number | null = null;
  if (alert.target_date) {
    const d = alert.target_date instanceof Date ? alert.target_date : new Date(alert.target_date);
    if (!isNaN(d.getTime())) {
      const targetUtc = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
      const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
      remainingDaysByDate = Math.round((targetUtc - todayUtc) / MS_PER_DAY);
    }
  }

  const isKmOverdue = remainingKm !== null && remainingKm <= 0;
  const isDateOverdue = remainingDaysByDate !== null && remainingDaysByDate < 0;
  const isOverdue = isKmOverdue || isDateOverdue;

  const isWarning =
    !isOverdue &&
    ((remainingKm !== null && remainingKm <= 1000) ||
      (remainingDaysByDate !== null && remainingDaysByDate <= 15) ||
      (estimatedDaysByKm !== null && estimatedDaysByKm <= 15));

  const severity: AlertUrgencySeverity = isOverdue ? 'overdue' : isWarning ? 'warning' : 'normal';

  let kmLabel: string | null = null;
  if (remainingKm !== null) {
    if (remainingKm < 0) {
      kmLabel = `Superado en ${formatKmInt(Math.abs(remainingKm))} km`;
    } else if (remainingKm === 0) {
      kmLabel = 'Kilometraje límite alcanzado';
    } else {
      kmLabel = `Faltan ${formatKmInt(remainingKm)} km`;
    }
  }

  let timeLabel: string | null = null;
  if (remainingDaysByDate !== null && remainingDaysByDate < 0) {
    timeLabel = `Vencida hace ${formatRemainingDuration(Math.abs(remainingDaysByDate))}`;
  } else if (remainingDaysByDate === 0) {
    timeLabel = 'Vence hoy';
  } else if (remainingDaysByDate !== null && remainingDaysByDate > 0) {
    if (estimatedDaysByKm !== null && estimatedDaysByKm > 0 && estimatedDaysByKm < remainingDaysByDate) {
      timeLabel = `${formatRemainingDuration(estimatedDaysByKm, { approximate: true })} est.`;
    } else {
      timeLabel = hasKm
        ? `o ${formatRemainingDuration(remainingDaysByDate)}`
        : `Faltan ${formatRemainingDuration(remainingDaysByDate)}`;
    }
  } else if (estimatedDaysByKm !== null && estimatedDaysByKm > 0) {
    timeLabel = `${formatRemainingDuration(estimatedDaysByKm, { approximate: true })} est.`;
  }

  let primaryValue = 'Programada';
  if (isOverdue) {
    if (isKmOverdue && remainingKm !== null && remainingKm < 0) {
      primaryValue = `-${formatKmInt(Math.abs(remainingKm))} km`;
    } else if (isKmOverdue) {
      primaryValue = '0 km';
    } else {
      primaryValue = 'Vencida';
    }
  } else if (remainingDaysByDate === 0) {
    primaryValue = 'Hoy';
  } else if (remainingKm !== null && remainingKm > 0) {
    primaryValue = `${formatKmInt(remainingKm)} km`;
  } else if (remainingDaysByDate !== null && remainingDaysByDate > 0) {
    primaryValue = formatRemainingDuration(remainingDaysByDate);
  }

  // Urgency score in days (smaller = sooner)
  const fallbackDailyRate = avgDailyKm > 0 ? avgDailyKm : 40;
  const kmScore =
    remainingKm !== null
      ? remainingKm <= 0
        ? remainingKm / 50 - 0.5
        : remainingKm / fallbackDailyRate
      : Number.POSITIVE_INFINITY;
  const dateScore = remainingDaysByDate !== null ? remainingDaysByDate : Number.POSITIVE_INFINITY;
  const effectiveDaysScore = Math.min(kmScore, dateScore);

  return {
    alert,
    severity,
    remainingKm,
    remainingDaysByDate,
    estimatedDaysByKm,
    primaryValue,
    kmLabel,
    timeLabel,
    effectiveDaysScore,
  };
}

const OIL_OR_REVISION_REGEX = /aceite|revisi[oó]n|mantenimiento|filtro|servicio|itv|inspecci[oó]n/i;

/**
 * Selects the primary upcoming (or overdue) revision / oil change summary for a vehicle.
 * Prioritizes active oil/revision/periodic alerts ordered by soonest due, falling back to any active alert.
 */
export function getNextVehicleRevisionSummary<T extends SchedulableAlertLike>(
  alerts: T[],
  currentMileage: number,
  avgDailyKm: number = 0,
  now: Date = new Date()
): AlertRemainingSummary<T> | null {
  const active = alerts.filter((a) => !a.is_completed);
  if (active.length === 0) return null;

  const evaluated = active.map((a) => evaluateAlertRemaining(a, currentMileage, avgDailyKm, now));
  const oilOrRevision = evaluated.filter(
    (e) => Boolean(e.alert.is_periodic) || OIL_OR_REVISION_REGEX.test(e.alert.description)
  );

  const pool = oilOrRevision.length > 0 ? oilOrRevision : evaluated;
  pool.sort((a, b) => a.effectiveDaysScore - b.effectiveDaysScore);
  return pool[0];
}
