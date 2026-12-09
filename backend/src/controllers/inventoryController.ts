import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth';
import prisma from '../db';
import { logger } from '../logger';

function formatInventoryPartResponse(part: any) {
  const { compatible_cars, ...rest } = part;
  return {
    ...rest,
    price: Number(rest.price || 0),
    stock: rest.stock ?? 0,
    min_stock: rest.min_stock ?? 0,
    compatible_cars: Array.isArray(compatible_cars)
      ? compatible_cars
          .map((link: any) => link.car)
          .filter(Boolean)
      : [],
  };
}

async function resolveValidCompatibleCarIds(userId: number, rawCarIds?: number[]): Promise<number[]> {
  if (!Array.isArray(rawCarIds) || rawCarIds.length === 0) return [];
  const uniqueIds = Array.from(new Set(rawCarIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0)));
  if (uniqueIds.length === 0) return [];

  const accessibleCars = await prisma.car.findMany({
    where: {
      id: { in: uniqueIds },
      OR: [
        { user_id: userId },
        { shares: { some: { user_id: userId } } },
      ],
    },
    select: { id: true },
  });

  return accessibleCars.map((c) => c.id);
}

const compatibleCarsInclude = {
  compatible_cars: {
    include: {
      car: {
        select: {
          id: true,
          brand: true,
          model: true,
          license_plate: true,
        },
      },
    },
  },
};

export async function getInventory(req: AuthenticatedRequest, res: Response) {
  const userId = req.user?.id;

  try {
    const parts = await prisma.inventoryPart.findMany({
      where: {
        user_id: userId,
      },
      include: compatibleCarsInclude,
      orderBy: {
        name: 'asc',
      },
    });
    res.json(parts.map(formatInventoryPartResponse));
  } catch (err) {
    logger.error({ err }, 'Error fetching inventory');
    res.status(500).json({ message: 'Error al obtener el inventario' });
  }
}

export async function createInventoryPart(req: AuthenticatedRequest, res: Response) {
  const userId = req.user?.id;
  const { name, brand, partNumber, price, stock, minStock, purchaseUrl, compatibleCarIds } = req.body;

  if (!name) {
    return res.status(400).json({ message: 'El nombre de la pieza es obligatorio' });
  }

  try {
    const validCarIds = await resolveValidCompatibleCarIds(userId!, compatibleCarIds);

    const part = await prisma.inventoryPart.create({
      data: {
        user_id: userId!,
        name,
        brand: brand || null,
        part_number: partNumber || null,
        price: price !== undefined ? Number(price) : 0,
        stock: stock !== undefined ? Number(stock) : 0,
        min_stock: minStock !== undefined ? Number(minStock) : 0,
        purchase_url: purchaseUrl || null,
        compatible_cars:
          validCarIds.length > 0
            ? {
                create: validCarIds.map((carId) => ({ car_id: carId })),
              }
            : undefined,
      },
      include: compatibleCarsInclude,
    });
    res.status(201).json(formatInventoryPartResponse(part));
  } catch (err) {
    logger.error({ err }, 'Error creating inventory part');
    res.status(500).json({ message: 'Error al registrar la pieza en el inventario' });
  }
}

export async function updateInventoryPart(req: AuthenticatedRequest, res: Response) {
  const userId = req.user?.id;
  const partId = Number(req.params.id);
  const { name, brand, partNumber, price, stock, minStock, purchaseUrl, compatibleCarIds } = req.body;

  try {
    const checkOwnership = await prisma.inventoryPart.findFirst({
      where: {
        id: partId,
        user_id: userId,
      },
    });

    if (!checkOwnership) {
      return res.status(404).json({ message: 'Pieza no encontrada o no autorizada' });
    }

    const validCarIds =
      compatibleCarIds !== undefined ? await resolveValidCompatibleCarIds(userId!, compatibleCarIds) : undefined;

    const updated = await prisma.$transaction(async (tx) => {
      if (validCarIds !== undefined) {
        await tx.inventoryPartCar.deleteMany({
          where: { inventory_part_id: partId },
        });
        if (validCarIds.length > 0) {
          await tx.inventoryPartCar.createMany({
            data: validCarIds.map((carId) => ({
              inventory_part_id: partId,
              car_id: carId,
            })),
          });
        }
      }

      return tx.inventoryPart.update({
        where: {
          id: partId,
        },
        data: {
          name: name !== undefined ? name : undefined,
          brand: brand !== undefined ? brand : undefined,
          part_number: partNumber !== undefined ? partNumber : undefined,
          price: price !== undefined ? Number(price) : undefined,
          stock: stock !== undefined ? Number(stock) : undefined,
          min_stock: minStock !== undefined ? Number(minStock) : undefined,
          purchase_url: purchaseUrl !== undefined ? purchaseUrl || null : undefined,
        },
        include: compatibleCarsInclude,
      });
    });

    res.json(formatInventoryPartResponse(updated));
  } catch (err) {
    logger.error({ err }, 'Error updating inventory part');
    res.status(500).json({ message: 'Error al actualizar la pieza del inventario' });
  }
}

export async function deleteInventoryPart(req: AuthenticatedRequest, res: Response) {
  const userId = req.user?.id;
  const partId = Number(req.params.id);

  try {
    const checkOwnership = await prisma.inventoryPart.findFirst({
      where: {
        id: partId,
        user_id: userId,
      },
    });

    if (!checkOwnership) {
      return res.status(404).json({ message: 'Pieza no encontrada o no autorizada' });
    }

    await prisma.inventoryPart.delete({
      where: {
        id: partId,
      },
    });

    res.json({ message: 'Pieza eliminada correctamente del inventario' });
  } catch (err) {
    logger.error({ err }, 'Error deleting inventory part');
    res.status(500).json({ message: 'Error al eliminar la pieza' });
  }
}
