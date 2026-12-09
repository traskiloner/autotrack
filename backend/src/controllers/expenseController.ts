import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth';
import prisma from '../db';
import { deleteUploadedFile } from './uploadController';
import { logger } from '../logger';

export async function getAllFixedExpenses(req: AuthenticatedRequest, res: Response) {
  const userId = req.user?.id;

  try {
    const expenses = await prisma.fixedExpense.findMany({
      where: {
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
          },
        },
      },
      orderBy: [{ date: 'desc' }, { created_at: 'desc' }],
    });

    const flattened = expenses.map((e) => ({
      id: e.id,
      car_id: e.car_id,
      category: e.category,
      description: e.description,
      amount: Number(e.amount),
      date: e.date,
      valid_until: e.valid_until,
      document_path: e.document_path,
      created_at: e.created_at,
      brand: e.car?.brand,
      model: e.car?.model,
      license_plate: e.car?.license_plate,
    }));

    res.json(flattened);
  } catch (err) {
    logger.error({ err }, 'Error fetching all fixed expenses');
    res.status(500).json({ message: 'Error al obtener los gastos fijos' });
  }
}

export async function getCarFixedExpenses(req: AuthenticatedRequest, res: Response) {
  const userId = req.user?.id;
  const carId = Number(req.params.carId);

  try {
    const carCheck = await prisma.car.findFirst({
      where: {
        id: carId,
        OR: [
          { user_id: userId },
          { shares: { some: { user_id: userId } } },
        ],
      },
    });

    if (!carCheck) {
      return res.status(403).json({ message: 'No tienes permiso para ver este coche' });
    }

    const expenses = await prisma.fixedExpense.findMany({
      where: { car_id: carId },
      orderBy: [{ date: 'desc' }, { created_at: 'desc' }],
    });

    res.json(
      expenses.map((e) => ({
        ...e,
        amount: Number(e.amount),
      }))
    );
  } catch (err) {
    logger.error({ err }, 'Error fetching car fixed expenses');
    res.status(500).json({ message: 'Error al obtener los gastos fijos del coche' });
  }
}

export async function createFixedExpense(req: AuthenticatedRequest, res: Response) {
  const userId = req.user?.id;
  const carId = Number(req.params.carId);
  const { category, description, amount, date, validUntil, documentPath } = req.body;

  try {
    const carCheck = await prisma.car.findFirst({
      where: {
        id: carId,
        OR: [
          { user_id: userId },
          { shares: { some: { user_id: userId, can_edit: true } } },
        ],
      },
    });

    if (!carCheck) {
      return res.status(403).json({ message: 'No tienes permiso para modificar este coche' });
    }

    const created = await prisma.fixedExpense.create({
      data: {
        car_id: carId,
        category: category || 'Seguro',
        description,
        amount: Number(amount),
        date: new Date(date),
        valid_until: validUntil ? new Date(validUntil) : null,
        document_path: documentPath || null,
      },
    });

    res.status(201).json({
      ...created,
      amount: Number(created.amount),
    });
  } catch (err) {
    logger.error({ err }, 'Error creating fixed expense');
    res.status(500).json({ message: 'Error al registrar el gasto fijo' });
  }
}

export async function updateFixedExpense(req: AuthenticatedRequest, res: Response) {
  const userId = req.user?.id;
  const expenseId = Number(req.params.id);
  const { category, description, amount, date, validUntil, documentPath } = req.body;

  try {
    const existing = await prisma.fixedExpense.findFirst({
      where: {
        id: expenseId,
        car: {
          OR: [
            { user_id: userId },
            { shares: { some: { user_id: userId, can_edit: true } } },
          ],
        },
      },
    });

    if (!existing) {
      return res.status(403).json({ message: 'No autorizado para editar este gasto fijo' });
    }

    const nextDocPath = documentPath === undefined ? existing.document_path : documentPath || null;

    const updated = await prisma.fixedExpense.update({
      where: { id: expenseId },
      data: {
        category: category || 'Seguro',
        description,
        amount: Number(amount),
        date: new Date(date),
        valid_until: validUntil ? new Date(validUntil) : null,
        document_path: nextDocPath,
      },
    });

    if (existing.document_path && existing.document_path !== nextDocPath) {
      deleteUploadedFile(existing.document_path);
    }

    res.json({
      ...updated,
      amount: Number(updated.amount),
    });
  } catch (err) {
    logger.error({ err }, 'Error updating fixed expense');
    res.status(500).json({ message: 'Error al actualizar el gasto fijo' });
  }
}

export async function deleteFixedExpense(req: AuthenticatedRequest, res: Response) {
  const userId = req.user?.id;
  const expenseId = Number(req.params.id);

  try {
    const existing = await prisma.fixedExpense.findFirst({
      where: {
        id: expenseId,
        car: {
          OR: [
            { user_id: userId },
            { shares: { some: { user_id: userId, can_edit: true } } },
          ],
        },
      },
    });

    if (!existing) {
      return res.status(403).json({ message: 'No autorizado para eliminar este gasto fijo' });
    }

    await prisma.fixedExpense.delete({
      where: { id: expenseId },
    });

    deleteUploadedFile(existing.document_path);

    res.json({ message: 'Gasto fijo eliminado correctamente' });
  } catch (err) {
    logger.error({ err }, 'Error deleting fixed expense');
    res.status(500).json({ message: 'Error al eliminar el gasto fijo' });
  }
}
