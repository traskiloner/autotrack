import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth';
import prisma from '../db';
import { sendNewAlertEmail } from '../services/emailService';
import { logger } from '../logger';

export async function getUserAlerts(req: AuthenticatedRequest, res: Response) {
  const userId = req.user?.id;

  try {
    const alerts = await prisma.maintenanceAlert.findMany({
      where: {
        is_completed: false,
        car: {
          OR: [
            { user_id: userId },
            { shares: { some: { user_id: userId } } },
          ],
        },
      },
      include: {
        car: {
          select: {
            brand: true,
            model: true,
            license_plate: true,
            mileage: true,
          },
        },
      },
      orderBy: [
        { target_date: 'asc' },
        { target_mileage: 'asc' },
      ],
    });

    const flattened = alerts.map((a) => ({
      id: a.id,
      car_id: a.car_id,
      description: a.description,
      target_date: a.target_date,
      target_mileage: a.target_mileage,
      is_periodic: a.is_periodic,
      interval_km: a.interval_km,
      interval_months: a.interval_months,
      is_completed: a.is_completed,
      created_at: a.created_at,
      brand: a.car?.brand,
      model: a.car?.model,
      license_plate: a.car?.license_plate,
      current_mileage: a.car?.mileage,
    }));

    res.json(flattened);
  } catch (err) {
    logger.error({ err }, 'Error fetching global alerts');
    res.status(500).json({ message: 'Error al obtener las alertas globales' });
  }
}

export async function getCarAlerts(req: AuthenticatedRequest, res: Response) {
  const userId = req.user?.id;
  const carId = req.params.carId;

  try {
    const carCheck = await prisma.car.findFirst({
      where: {
        id: Number(carId),
        OR: [
          { user_id: userId },
          { shares: { some: { user_id: userId } } },
        ],
      },
    });

    if (!carCheck) {
      return res.status(403).json({ message: 'No tienes permiso para ver este coche' });
    }

    const alerts = await prisma.maintenanceAlert.findMany({
      where: {
        car_id: Number(carId),
      },
      orderBy: [
        { is_completed: 'asc' },
        { target_date: 'asc' },
        { target_mileage: 'asc' },
      ],
    });
    res.json(alerts);
  } catch (err) {
    logger.error({ err }, 'Error fetching car alerts');
    res.status(500).json({ message: 'Error al obtener las alertas' });
  }
}

function addMonthsUtc(base: Date, months: number): Date {
  const d = new Date(base.getTime());
  d.setUTCMonth(d.getUTCMonth() + months);
  return d;
}

export async function createAlert(req: AuthenticatedRequest, res: Response) {
  const userId = req.user?.id;
  const carId = req.params.carId;
  const { description, targetDate, targetMileage, isPeriodic, intervalKm, intervalMonths } = req.body;

  if (!description) {
    return res.status(400).json({ message: 'La descripción de la alerta es obligatoria' });
  }

  if (!targetDate && (targetMileage === undefined || targetMileage === null || targetMileage === '')) {
    return res.status(400).json({ message: 'Debes introducir una fecha o un kilometraje objetivo' });
  }

  const parsedIntervalKm = intervalKm !== undefined && intervalKm !== null && intervalKm !== '' ? Number(intervalKm) : null;
  const parsedIntervalMonths =
    intervalMonths !== undefined && intervalMonths !== null && intervalMonths !== '' ? Number(intervalMonths) : null;
  const periodic = Boolean(isPeriodic) && (Boolean(parsedIntervalKm) || Boolean(parsedIntervalMonths));

  try {
    const carCheck = await prisma.car.findFirst({
      where: {
        id: Number(carId),
        OR: [
          { user_id: userId },
          { shares: { some: { user_id: userId, can_edit: true } } },
        ],
      },
      include: {
        user: true,
        shares: {
          include: {
            user: true,
          },
        },
      },
    });

    if (!carCheck) {
      return res.status(403).json({ message: 'No tienes permiso para modificar este coche' });
    }

    let finalTargetDate: Date | null = targetDate ? new Date(targetDate) : null;
    if (!finalTargetDate && periodic && parsedIntervalMonths) {
      finalTargetDate = addMonthsUtc(new Date(), parsedIntervalMonths);
    }

    let finalTargetMileage: number | null =
      targetMileage !== undefined && targetMileage !== null && targetMileage !== '' ? Number(targetMileage) : null;
    if (finalTargetMileage === null && periodic && parsedIntervalKm) {
      finalTargetMileage = (carCheck.mileage || 0) + parsedIntervalKm;
    }

    const alert = await prisma.maintenanceAlert.create({
      data: {
        car_id: Number(carId),
        description,
        target_date: finalTargetDate,
        target_mileage: finalTargetMileage,
        is_periodic: periodic,
        interval_km: periodic ? parsedIntervalKm : null,
        interval_months: periodic ? parsedIntervalMonths : null,
      },
    });

    // Send email notifications asynchronously
    const carInfo = `${carCheck.brand} ${carCheck.model} (${carCheck.license_plate})`;
    const targetDateStr = finalTargetDate ? finalTargetDate.toLocaleDateString('es-ES') : '';
    const targetMileageStr = finalTargetMileage !== null ? `${finalTargetMileage} km` : '';

    let criteria = '';
    if (targetDateStr && targetMileageStr) {
      criteria = ` (Para: ${targetDateStr} o ${targetMileageStr})`;
    } else if (targetDateStr) {
      criteria = ` (Para: ${targetDateStr})`;
    } else if (targetMileageStr) {
      criteria = ` (Para: ${targetMileageStr})`;
    }

    if (periodic) {
      const parts: string[] = [];
      if (parsedIntervalKm) parts.push(`cada ${parsedIntervalKm} km`);
      if (parsedIntervalMonths) parts.push(`cada ${parsedIntervalMonths} meses`);
      if (parts.length > 0) {
        criteria += ` [Periódica: ${parts.join(' / ')}]`;
      }
    }

    const alertInfo = `${description}${criteria}`;

    // Notify owner
    if (carCheck.user && carCheck.user.id !== userId) {
      sendNewAlertEmail(carCheck.user.email, carCheck.user.username, carInfo, alertInfo).catch((err) => {
        logger.error({ err }, 'Error sending alert email to owner');
      });
    }

    // Notify shared users
    if (carCheck.shares) {
      for (const share of carCheck.shares) {
        if (share.user && share.user.id !== userId) {
          sendNewAlertEmail(share.user.email, share.user.username, carInfo, alertInfo).catch((err) => {
            logger.error({ err }, 'Error sending alert email to shared user');
          });
        }
      }
    }

    res.status(201).json(alert);
  } catch (err) {
    logger.error({ err }, 'Error creating alert');
    res.status(500).json({ message: 'Error al registrar la alerta' });
  }
}

export async function updateAlert(req: AuthenticatedRequest, res: Response) {
  const userId = req.user?.id;
  const alertId = req.params.id;
  const { description, targetDate, targetMileage, isPeriodic, intervalKm, intervalMonths } = req.body;

  if (!description) {
    return res.status(400).json({ message: 'La descripción de la alerta es obligatoria' });
  }

  if (!targetDate && (targetMileage === undefined || targetMileage === null || targetMileage === '')) {
    return res.status(400).json({ message: 'Debes introducir una fecha o un kilometraje objetivo' });
  }

  const parsedIntervalKm = intervalKm !== undefined && intervalKm !== null && intervalKm !== '' ? Number(intervalKm) : null;
  const parsedIntervalMonths =
    intervalMonths !== undefined && intervalMonths !== null && intervalMonths !== '' ? Number(intervalMonths) : null;
  const periodic = Boolean(isPeriodic) && (Boolean(parsedIntervalKm) || Boolean(parsedIntervalMonths));

  try {
    const alert = await prisma.maintenanceAlert.findFirst({
      where: {
        id: Number(alertId),
        car: {
          OR: [
            { user_id: userId },
            { shares: { some: { user_id: userId, can_edit: true } } },
          ],
        },
      },
      include: { car: true },
    });

    if (!alert) {
      return res.status(403).json({ message: 'No autorizado para modificar esta alerta' });
    }

    let finalTargetDate: Date | null = targetDate ? new Date(targetDate) : null;
    if (!finalTargetDate && periodic && parsedIntervalMonths) {
      finalTargetDate = addMonthsUtc(new Date(), parsedIntervalMonths);
    }

    let finalTargetMileage: number | null =
      targetMileage !== undefined && targetMileage !== null && targetMileage !== '' ? Number(targetMileage) : null;
    if (finalTargetMileage === null && periodic && parsedIntervalKm) {
      finalTargetMileage = (alert.car?.mileage || 0) + parsedIntervalKm;
    }

    const updated = await prisma.maintenanceAlert.update({
      where: { id: Number(alertId) },
      data: {
        description,
        target_date: finalTargetDate,
        target_mileage: finalTargetMileage,
        is_periodic: periodic,
        interval_km: periodic ? parsedIntervalKm : null,
        interval_months: periodic ? parsedIntervalMonths : null,
        last_notified_at: null,
        last_notified_state: null,
      },
    });

    res.json(updated);
  } catch (err) {
    logger.error({ err }, 'Error updating alert');
    res.status(500).json({ message: 'Error al actualizar la alerta' });
  }
}

export async function completeAlert(req: AuthenticatedRequest, res: Response) {
  const userId = req.user?.id;
  const alertId = req.params.id;

  try {
    const alert = await prisma.maintenanceAlert.findFirst({
      where: {
        id: Number(alertId),
        car: {
          OR: [
            { user_id: userId },
            { shares: { some: { user_id: userId, can_edit: true } } },
          ],
        },
      },
      include: {
        car: true,
      },
    });

    if (!alert) {
      return res.status(403).json({ message: 'No autorizado para modificar esta alerta' });
    }

    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.maintenanceAlert.update({
        where: {
          id: Number(alertId),
        },
        data: {
          is_completed: true,
        },
      });

      let nextAlert = null;
      if (!alert.is_completed && alert.is_periodic && (alert.interval_km || alert.interval_months)) {
        const nextDate =
          alert.interval_months && alert.interval_months > 0
            ? addMonthsUtc(alert.target_date ? new Date(alert.target_date) : new Date(), alert.interval_months)
            : null;

        const baseMileage =
          alert.target_mileage !== null && alert.target_mileage !== undefined
            ? alert.target_mileage
            : alert.car?.mileage || 0;
        const nextMileage =
          alert.interval_km && alert.interval_km > 0 ? baseMileage + alert.interval_km : null;

        if (nextDate || nextMileage !== null) {
          nextAlert = await tx.maintenanceAlert.create({
            data: {
              car_id: alert.car_id,
              description: alert.description,
              target_date: nextDate,
              target_mileage: nextMileage,
              is_periodic: true,
              interval_km: alert.interval_km,
              interval_months: alert.interval_months,
              is_completed: false,
            },
          });
        }
      }

      return { ...updated, nextAlert };
    });

    res.json(result);
  } catch (err) {
    logger.error({ err }, 'Error completing alert');
    res.status(500).json({ message: 'Error al completar la alerta' });
  }
}

export async function deleteAlert(req: AuthenticatedRequest, res: Response) {
  const userId = req.user?.id;
  const alertId = req.params.id;

  try {
    const alert = await prisma.maintenanceAlert.findFirst({
      where: {
        id: Number(alertId),
        car: {
          OR: [
            { user_id: userId },
            { shares: { some: { user_id: userId, can_edit: true } } },
          ],
        },
      },
    });

    if (!alert) {
      return res.status(403).json({ message: 'No autorizado para eliminar esta alerta' });
    }

    await prisma.maintenanceAlert.delete({
      where: {
        id: Number(alertId),
      },
    });

    res.json({ message: 'Alerta eliminada correctamente' });
  } catch (err) {
    logger.error({ err }, 'Error deleting alert');
    res.status(500).json({ message: 'Error al eliminar la alerta' });
  }
}
