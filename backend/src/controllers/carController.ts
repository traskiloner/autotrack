import { Request, Response } from 'express';
import crypto from 'crypto';
import { AuthenticatedRequest } from '../middlewares/auth';
import prisma from '../db';
import { sendCarSharedEmail, sendCarUnsharedEmail } from '../services/emailService';
import { deleteUploadedFile } from './uploadController';
import { logger } from '../logger';
import { calculateAverageDailyMileage } from '@autotrack/shared';

export async function getCars(req: AuthenticatedRequest, res: Response) {
  const userId = req.user?.id;

  try {
    const cars = await prisma.car.findMany({
      where: {
        OR: [
          { user_id: userId },
          { shares: { some: { user_id: userId } } },
        ],
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            email: true,
          },
        },
        shares: {
          where: { user_id: userId },
          select: { can_edit: true },
        },
        maintenances: {
          select: { date: true, mileage: true },
        },
        fuel_logs: {
          select: { date: true, mileage: true, total_cost: true },
        },
        fixed_expenses: {
          select: { amount: true },
        },
      },
      orderBy: { created_at: 'desc' },
    });

    const mapped = cars.map((car) => {
      let access: 'owner' | 'editor' | 'viewer' = 'owner';
      if (car.user_id !== userId) {
        access = car.shares[0]?.can_edit ? 'editor' : 'viewer';
      }
      const avgDailyKm = calculateAverageDailyMileage(car.mileage || 0, [
        ...car.maintenances,
        ...car.fuel_logs,
      ]);
      const totalFuelCost = car.fuel_logs.reduce((acc, f) => acc + Number(f.total_cost || 0), 0);
      const totalFixedCost = car.fixed_expenses.reduce((acc, e) => acc + Number(e.amount || 0), 0);
      const { maintenances: _m, fuel_logs: _f, fixed_expenses: _e, ...carRest } = car;
      return {
        ...carRest,
        public_share_token: car.user_id === userId ? car.public_share_token : null,
        access,
        avg_daily_km: Number(avgDailyKm.toFixed(2)),
        total_fuel_cost: Number(totalFuelCost.toFixed(2)),
        total_fixed_expenses_cost: Number(totalFixedCost.toFixed(2)),
      };
    });

    res.json(mapped);
  } catch (err) {
    logger.error({ err }, 'Error fetching cars');
    res.status(500).json({ message: 'Error al obtener los coches' });
  }
}

export async function getCarById(req: AuthenticatedRequest, res: Response) {
  const userId = req.user?.id;
  const carId = req.params.id;

  try {
    const car = await prisma.car.findFirst({
      where: {
        id: Number(carId),
        OR: [
          { user_id: userId },
          { shares: { some: { user_id: userId } } },
        ],
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            email: true,
          },
        },
        shares: {
          where: { user_id: userId },
          select: { can_edit: true },
        },
        maintenances: {
          select: { date: true, mileage: true },
        },
        fuel_logs: {
          select: { date: true, mileage: true, total_cost: true },
        },
        fixed_expenses: {
          select: { amount: true },
        },
      },
    });

    if (!car) {
      return res.status(404).json({ message: 'Coche no encontrado' });
    }

    let access: 'owner' | 'editor' | 'viewer' = 'owner';
    if (car.user_id !== userId) {
      access = car.shares[0]?.can_edit ? 'editor' : 'viewer';
    }

    const avgDailyKm = calculateAverageDailyMileage(car.mileage || 0, [
      ...car.maintenances,
      ...car.fuel_logs,
    ]);
    const totalFuelCost = car.fuel_logs.reduce((acc, f) => acc + Number(f.total_cost || 0), 0);
    const totalFixedCost = car.fixed_expenses.reduce((acc, e) => acc + Number(e.amount || 0), 0);
    const { maintenances: _m, fuel_logs: _f, fixed_expenses: _e, ...carRest } = car;

    res.json({
      ...carRest,
      public_share_token: car.user_id === userId ? car.public_share_token : null,
      access,
      avg_daily_km: Number(avgDailyKm.toFixed(2)),
      total_fuel_cost: Number(totalFuelCost.toFixed(2)),
      total_fixed_expenses_cost: Number(totalFixedCost.toFixed(2)),
    });
  } catch (err) {
    logger.error({ err }, 'Error fetching car');
    res.status(500).json({ message: 'Error al obtener el coche' });
  }
}

export async function createCar(req: AuthenticatedRequest, res: Response) {
  const userId = req.user?.id;
  const { brand, model, year, licensePlate, color, mileage, engineCode, vin, tireSize, oilType, imagePath } = req.body;

  if (!brand || !model || !year || !licensePlate) {
    return res.status(400).json({ message: 'Faltan campos obligatorios' });
  }

  try {
    const car = await prisma.car.create({
      data: {
        user_id: userId!,
        brand,
        model,
        year: Number(year),
        license_plate: licensePlate,
        color: color || null,
        mileage: Number(mileage) || 0,
        engine_code: engineCode || null,
        vin: vin || null,
        tire_size: tireSize || null,
        oil_type: oilType || null,
        image_path: imagePath || null,
      },
    });

    // Create default customizable periodic oil change & maintenance milestone (every 15.000 km)
    const baseMileage = Number(mileage) || 0;
    await prisma.maintenanceAlert.create({
      data: {
        car_id: car.id,
        description: 'Cambio de aceite y revisión periódica (cada 15.000 km)',
        target_mileage: baseMileage + 15000,
        is_periodic: true,
        interval_km: 15000,
      },
    }).catch((alertErr) => {
      logger.error({ alertErr }, 'Error creating default oil change alert');
    });

    res.status(201).json({
      ...car,
      access: 'owner',
    });
  } catch (err) {
    logger.error({ err }, 'Error creating car');
    res.status(500).json({ message: 'Error al registrar el coche' });
  }
}

export async function updateCar(req: AuthenticatedRequest, res: Response) {
  const userId = req.user?.id;
  const carId = req.params.id;
  const { brand, model, year, licensePlate, color, mileage, engineCode, vin, tireSize, oilType, imagePath } = req.body;

  try {
    // Owner or shared user with can_edit: true can update car metadata
    const checkAccess = await prisma.car.findFirst({
      where: {
        id: Number(carId),
        OR: [
          { user_id: userId },
          { shares: { some: { user_id: userId, can_edit: true } } },
        ],
      },
    });

    if (!checkAccess) {
      return res.status(403).json({ message: 'Coche no encontrado o no tienes permiso para editarlo' });
    }

    const updatedCar = await prisma.car.update({
      where: {
        id: Number(carId),
      },
      data: {
        brand: brand !== undefined ? brand : undefined,
        model: model !== undefined ? model : undefined,
        year: year !== undefined ? Number(year) : undefined,
        license_plate: licensePlate !== undefined ? licensePlate : undefined,
        color: color !== undefined ? color : undefined,
        mileage: mileage !== undefined ? Number(mileage) : undefined,
        engine_code: engineCode !== undefined ? engineCode : undefined,
        vin: vin !== undefined ? vin : undefined,
        tire_size: tireSize !== undefined ? tireSize : undefined,
        oil_type: oilType !== undefined ? oilType : undefined,
        image_path: imagePath !== undefined ? imagePath : undefined,
      },
    });

    if (imagePath !== undefined && checkAccess.image_path && checkAccess.image_path !== imagePath) {
      deleteUploadedFile(checkAccess.image_path);
    }

    const access: 'owner' | 'editor' = checkAccess.user_id === userId ? 'owner' : 'editor';
    res.json({
      ...updatedCar,
      public_share_token: checkAccess.user_id === userId ? updatedCar.public_share_token : null,
      access,
    });
  } catch (err) {
    logger.error({ err }, 'Error updating car');
    res.status(500).json({ message: 'Error al actualizar el coche' });
  }
}

export async function deleteCar(req: AuthenticatedRequest, res: Response) {
  const userId = req.user?.id;
  const carId = req.params.id;

  try {
    const checkOwnership = await prisma.car.findFirst({
      where: {
        id: Number(carId),
        user_id: userId,
      },
    });

    if (!checkOwnership) {
      return res.status(404).json({ message: 'Coche no encontrado o no autorizado' });
    }

    // Clean up uploaded documents and car photo belonging to this car
    const [docs, expenseDocs] = await Promise.all([
      prisma.maintenance.findMany({
        where: { car_id: Number(carId), document_path: { not: null } },
        select: { document_path: true },
      }),
      prisma.fixedExpense.findMany({
        where: { car_id: Number(carId), document_path: { not: null } },
        select: { document_path: true },
      }),
    ]);

    deleteUploadedFile(checkOwnership.image_path);
    for (const d of docs) {
      deleteUploadedFile(d.document_path);
    }
    for (const e of expenseDocs) {
      deleteUploadedFile(e.document_path);
    }

    await prisma.car.delete({
      where: {
        id: Number(carId),
      },
    });

    res.json({ message: 'Coche eliminado correctamente' });
  } catch (err) {
    logger.error({ err }, 'Error deleting car');
    res.status(500).json({ message: 'Error al eliminar el coche' });
  }
}

export async function getCarShares(req: AuthenticatedRequest, res: Response) {
  const userId = req.user?.id;
  const carId = req.params.carId;

  try {
    const car = await prisma.car.findFirst({
      where: {
        id: Number(carId),
        user_id: userId,
      },
    });

    if (!car) {
      return res.status(403).json({ message: 'No tienes permiso para ver los compartidos de este coche' });
    }

    const shares = await prisma.carShare.findMany({
      where: {
        car_id: Number(carId),
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            email: true,
          },
        },
      },
    });

    const users = shares.map((s) => ({
      ...s.user,
      can_edit: s.can_edit,
    }));
    res.json(users);
  } catch (err) {
    logger.error({ err }, 'Error fetching car shares');
    res.status(500).json({ message: 'Error al obtener los usuarios compartidos' });
  }
}

export async function shareCar(req: AuthenticatedRequest, res: Response) {
  const userId = req.user?.id;
  const carId = req.params.carId;
  const { identifier, canEdit } = req.body;

  if (!identifier) {
    return res.status(400).json({ message: 'Se requiere el nombre de usuario o email' });
  }

  try {
    const car = await prisma.car.findFirst({
      where: {
        id: Number(carId),
        user_id: userId,
      },
    });

    if (!car) {
      return res.status(403).json({ message: 'No tienes permiso para compartir este coche' });
    }

    const targetUser = await prisma.user.findFirst({
      where: {
        OR: [
          { username: { equals: identifier, mode: 'insensitive' } },
          { email: { equals: identifier, mode: 'insensitive' } },
        ],
      },
    });

    if (!targetUser) {
      return res.status(404).json({ message: 'Usuario no encontrado' });
    }

    if (targetUser.id === userId) {
      return res.status(400).json({ message: 'No puedes compartir un coche contigo mismo' });
    }

    const existingShare = await prisma.carShare.findUnique({
      where: {
        car_id_user_id: {
          car_id: Number(carId),
          user_id: targetUser.id,
        },
      },
    });

    if (existingShare) {
      return res.status(400).json({ message: 'El coche ya está compartido con este usuario' });
    }

    const newShare = await prisma.carShare.create({
      data: {
        car_id: Number(carId),
        user_id: targetUser.id,
        can_edit: canEdit !== undefined ? Boolean(canEdit) : true,
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            email: true,
          },
        },
      },
    });

    const ownerName = req.user?.username || 'Un usuario';
    const carDetails = `${car.brand} ${car.model} (${car.license_plate})`;
    sendCarSharedEmail(targetUser.email, targetUser.username, ownerName, carDetails).catch((err) => {
      logger.error({ err }, 'Error sending car shared email');
    });

    res.status(201).json({
      ...newShare.user,
      can_edit: newShare.can_edit,
    });
  } catch (err) {
    logger.error({ err }, 'Error sharing car');
    res.status(500).json({ message: 'Error al compartir el coche' });
  }
}

export async function unshareCar(req: AuthenticatedRequest, res: Response) {
  const userId = req.user?.id;
  const carId = req.params.carId;
  const targetUserId = req.params.userId;

  try {
    const car = await prisma.car.findFirst({
      where: {
        id: Number(carId),
        user_id: userId,
      },
    });

    if (!car) {
      return res.status(403).json({ message: 'No tienes permiso para gestionar los compartidos de este coche' });
    }

    const shareToDelete = await prisma.carShare.findUnique({
      where: {
        car_id_user_id: {
          car_id: Number(carId),
          user_id: Number(targetUserId),
        },
      },
      include: {
        user: true,
      },
    });

    if (!shareToDelete) {
      return res.status(404).json({ message: 'El coche no está compartido con este usuario' });
    }

    await prisma.carShare.delete({
      where: {
        car_id_user_id: {
          car_id: Number(carId),
          user_id: Number(targetUserId),
        },
      },
    });

    const ownerName = req.user?.username || 'Un usuario';
    const carDetails = `${car.brand} ${car.model} (${car.license_plate})`;
    sendCarUnsharedEmail(shareToDelete.user.email, shareToDelete.user.username, ownerName, carDetails).catch((err) => {
      logger.error({ err }, 'Error sending car unshared email');
    });

    res.json({ message: 'Acceso revocado correctamente' });
  } catch (err) {
    logger.error({ err }, 'Error unsharing car');
    res.status(500).json({ message: 'Error al revocar el acceso' });
  }
}

export async function updateCarShare(req: AuthenticatedRequest, res: Response) {
  const userId = req.user?.id;
  const carId = req.params.carId;
  const targetUserId = req.params.userId;
  const { canEdit } = req.body;

  try {
    const car = await prisma.car.findFirst({
      where: {
        id: Number(carId),
        user_id: userId,
      },
    });

    if (!car) {
      return res.status(403).json({ message: 'No tienes permiso para gestionar los permisos de este coche' });
    }

    const share = await prisma.carShare.findUnique({
      where: {
        car_id_user_id: {
          car_id: Number(carId),
          user_id: Number(targetUserId),
        },
      },
    });

    if (!share) {
      return res.status(404).json({ message: 'El usuario no tiene acceso compartido a este coche' });
    }

    const updated = await prisma.carShare.update({
      where: {
        car_id_user_id: {
          car_id: Number(carId),
          user_id: Number(targetUserId),
        },
      },
      data: {
        can_edit: Boolean(canEdit),
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            email: true,
          },
        },
      },
    });

    res.json({
      ...updated.user,
      can_edit: updated.can_edit,
    });
  } catch (err) {
    logger.error({ err }, 'Error updating car share permission');
    res.status(500).json({ message: 'Error al actualizar el permiso de acceso' });
  }
}

export async function configurePublicCarBook(req: AuthenticatedRequest, res: Response) {
  const userId = req.user?.id;
  const carId = Number(req.params.carId);
  const { enabled, hidePrices, expiresInDays } = req.body;

  try {
    const car = await prisma.car.findFirst({
      where: {
        id: carId,
        user_id: userId,
      },
    });

    if (!car) {
      return res.status(403).json({
        message: 'Solo el propietario puede configurar el libro de mantenimiento público',
      });
    }

    if (!enabled) {
      await prisma.car.update({
        where: { id: carId },
        data: {
          public_share_token: null,
          public_share_expires_at: null,
          public_share_hide_prices: false,
        },
      });
      return res.json({
        public_share_token: null,
        public_share_hide_prices: false,
        public_share_expires_at: null,
      });
    }

    const token = car.public_share_token || crypto.randomBytes(24).toString('hex');
    const expiresAt =
      expiresInDays && Number(expiresInDays) > 0
        ? new Date(Date.now() + Number(expiresInDays) * 24 * 60 * 60 * 1000)
        : null;

    const updated = await prisma.car.update({
      where: { id: carId },
      data: {
        public_share_token: token,
        public_share_hide_prices: Boolean(hidePrices),
        public_share_expires_at: expiresAt,
      },
      select: {
        public_share_token: true,
        public_share_hide_prices: true,
        public_share_expires_at: true,
      },
    });

    res.json(updated);
  } catch (err) {
    logger.error({ err }, 'Error configuring public car book');
    res.status(500).json({ message: 'Error al configurar el enlace público del libro de mantenimiento' });
  }
}

export async function getPublicCarBook(req: Request, res: Response) {
  const rawToken = req.params.token;
  if (!rawToken || typeof rawToken !== 'string' || rawToken.length < 16 || rawToken.length > 128) {
    return res.status(404).json({ message: 'Libro de mantenimiento no encontrado o enlace caducado' });
  }

  try {
    const car = await prisma.car.findUnique({
      where: { public_share_token: rawToken },
      include: {
        maintenances: {
          include: { parts: true },
          orderBy: [{ date: 'desc' }, { created_at: 'desc' }],
        },
      },
    });

    if (!car) {
      return res.status(404).json({ message: 'Libro de mantenimiento no encontrado o enlace revocado' });
    }

    if (car.public_share_expires_at && car.public_share_expires_at < new Date()) {
      return res.status(410).json({ message: 'Este enlace temporal del libro de mantenimiento ha caducado' });
    }

    const hidePrices = Boolean(car.public_share_hide_prices);

    const maintenances = car.maintenances.map((m) => {
      const checklist = Array.isArray(m.checklist)
        ? m.checklist.filter((item): item is string => typeof item === 'string')
        : [];
      return {
        id: m.id,
        description: m.description,
        details: m.details,
        mileage: m.mileage,
        cost: hidePrices ? null : Number(m.cost || 0),
        date: m.date,
        category: m.category,
        checklist,
        parts: m.parts.map((p) => ({
          id: p.id,
          part_name: p.part_name,
          brand: p.brand,
          part_number: p.part_number,
          quantity: p.quantity || 1,
          price: hidePrices ? null : Number(p.price || 0),
        })),
      };
    });

    res.json({
      car: {
        brand: car.brand,
        model: car.model,
        year: car.year,
        license_plate: car.license_plate,
        color: car.color,
        mileage: car.mileage || 0,
        engine_code: car.engine_code,
        vin: car.vin,
        tire_size: car.tire_size,
        oil_type: car.oil_type,
        image_path: car.image_path,
      },
      hide_prices: hidePrices,
      expires_at: car.public_share_expires_at,
      generated_at: new Date().toISOString(),
      maintenances,
    });
  } catch (err) {
    logger.error({ err }, 'Error fetching public car book');
    res.status(500).json({ message: 'Error al cargar el libro de mantenimiento digital' });
  }
}

