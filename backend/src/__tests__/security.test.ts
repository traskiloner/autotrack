import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app } from '../index';
import { escapeHtml } from '../services/emailService';
import { hashRefreshToken } from '../controllers/authController';
import { setSecretsForTesting } from '../config';
import {
  registerSchema,
  carSchema,
  maintenanceSchema,
  fuelLogSchema,
  alertSchema,
  sharePermissionSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  fixedExpenseSchema,
  publicBookShareConfigSchema,
  inventoryPartSchema,
  calculateAverageDailyMileage,
  evaluateAlertRemaining,
  getNextVehicleRevisionSummary,
  parseReceiptOcrText,
} from '@autotrack/shared';

describe('Security & Validation Tests', () => {
  beforeAll(() => {
    setSecretsForTesting({
      jwt: 'test_jwt_secret_value_for_unit_testing_1234567890',
      files: 'test_file_signing_secret_for_unit_testing_1234567890',
    });
  });

  describe('HTML Escaping (Email injection prevention)', () => {
    it('escapes HTML tags, quotes and ampersands properly', () => {
      const malicious = '<script>alert("xss")</script> & "foo" \'bar\'';
      const safe = escapeHtml(malicious);
      expect(safe).not.toContain('<script>');
      expect(safe).toContain('&lt;script&gt;');
      expect(safe).toContain('&quot;xss&quot;');
      expect(safe).toContain('&amp;');
      expect(safe).toContain('&#39;bar&#39;');
    });

    it('handles empty or null inputs safely', () => {
      expect(escapeHtml('')).toBe('');
      expect(escapeHtml(null as any)).toBe('');
      expect(escapeHtml(undefined as any)).toBe('');
    });
  });

  describe('Refresh Token Hashing', () => {
    it('hashes tokens deterministically with SHA-256', () => {
      const token = 'sample_opaque_refresh_token_string';
      const hash1 = hashRefreshToken(token);
      const hash2 = hashRefreshToken(token);
      expect(hash1).toBe(hash2);
      expect(hash1).toHaveLength(64); // 64 hex characters
    });
  });

  describe('Shared Zod Schemas Validation', () => {
    it('rejects passwords shorter than 8 characters', () => {
      const result = registerSchema.safeParse({
        username: 'validuser',
        email: 'test@example.com',
        password: '123',
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0].message).toContain('al menos 8 caracteres');
      }
    });

    it('rejects invalid email formats', () => {
      const result = registerSchema.safeParse({
        username: 'validuser',
        email: 'not-an-email',
        password: 'validPassword123',
      });
      expect(result.success).toBe(false);
    });

    it('validates car schema and rejects missing required fields', () => {
      const result = carSchema.safeParse({
        brand: 'Toyota',
      });
      expect(result.success).toBe(false);
    });

    it('validates maintenance checklist as array and normalizes', () => {
      const result = maintenanceSchema.safeParse({
        description: 'Cambio de aceite',
        mileage: 120000,
        date: '2026-05-10',
        checklist: ['Aceite', 'Filtro'],
      });
      expect(result.success).toBe(true);
    });

    it('rejects negative liters or price in fuel logs', () => {
      const result = fuelLogSchema.safeParse({
        date: '2026-05-10',
        mileage: 120000,
        liters: -5,
        pricePerLiter: 1.5,
      });
      expect(result.success).toBe(false);
    });

    it('validates share permission schema correctly', () => {
      expect(sharePermissionSchema.safeParse({ canEdit: true }).success).toBe(true);
      expect(sharePermissionSchema.safeParse({ canEdit: false }).success).toBe(true);
      expect(sharePermissionSchema.safeParse({ canEdit: 'yes' }).success).toBe(false);
      expect(sharePermissionSchema.safeParse({}).success).toBe(false);
    });

    it('validates alert schema with specific date, mileage and periodic intervals', () => {
      // Specific mileage + periodic by km
      expect(
        alertSchema.safeParse({
          description: 'Cambio de aceite',
          targetMileage: 150000,
          isPeriodic: true,
          intervalKm: 15000,
        }).success
      ).toBe(true);

      // Specific date + periodic by months
      expect(
        alertSchema.safeParse({
          description: 'Revisión anual',
          targetDate: '2027-06-01',
          isPeriodic: true,
          intervalMonths: 12,
        }).success
      ).toBe(true);

      // Both date and mileage + periodic by both
      expect(
        alertSchema.safeParse({
          description: 'Revisión completa',
          targetDate: '2027-06-01',
          targetMileage: 150000,
          isPeriodic: true,
          intervalKm: 15000,
          intervalMonths: 12,
        }).success
      ).toBe(true);

      // Rejects periodic without intervalKm or intervalMonths
      expect(
        alertSchema.safeParse({
          description: 'Revisión sin intervalo',
          targetMileage: 150000,
          isPeriodic: true,
        }).success
      ).toBe(false);
    });
  });

  describe('HTTP Endpoints Authorization & Protection', () => {
    it('returns 401 when accessing protected /api/cars without token', async () => {
      const res = await request(app).get('/api/cars');
      expect(res.status).toBe(401);
      expect(res.body.message).toContain('No token provided');
    });

    it('returns 401 when accessing protected /api/inventory without token', async () => {
      const res = await request(app).get('/api/inventory');
      expect(res.status).toBe(401);
    });

    it('returns 401 when updating share role without token', async () => {
      const res = await request(app)
        .put('/api/cars/1/share/2')
        .send({ canEdit: true });
      expect(res.status).toBe(401);
    });

    it('returns 401 when accessing /uploads/:filename without token', async () => {
      const res = await request(app).get('/uploads/document.pdf');
      expect(res.status).toBe(401);
      expect(res.body.message).toContain('Se requiere autenticación');
    });

    it('returns 401 when accessing /uploads/:filename with invalid token query', async () => {
      const res = await request(app).get('/uploads/document.pdf?token=invalid_jwt_token');
      expect(res.status).toBe(401);
    });

    it('rejects registration with invalid payload (Zod validation in express)', async () => {
      const res = await request(app).post('/api/auth/register').send({
        username: 'ab', // too short (< 3 chars)
        email: 'bad-email',
        password: 'short',
      });
      expect(res.status).toBe(400);
      expect(res.body.message).toBeDefined();
    });
  });

  describe('Vehicle Revision & Oil Change Remaining Summary', () => {
    const fixedNow = new Date(2026, 11, 9, 12, 0, 0); // 2026-12-09

    it('computes average daily mileage and estimated remaining time from km', () => {
      const dailyKm = calculateAverageDailyMileage(
        105000,
        [
          { date: '2026-09-09', mileage: 100450 }, // 91 days ago -> 4550 km -> ~50 km/day
        ],
        fixedNow
      );
      expect(dailyKm).toBeGreaterThan(48);
      expect(dailyKm).toBeLessThan(52);

      const summary = evaluateAlertRemaining(
        {
          id: 1,
          description: 'Cambio de aceite y filtro',
          target_date: null,
          target_mileage: 111000,
          is_periodic: true,
          interval_km: 15000,
          is_completed: false,
        },
        105000,
        50,
        fixedNow
      );

      expect(summary.remainingKm).toBe(6000);
      expect(summary.estimatedDaysByKm).toBe(120);
      expect(summary.primaryValue).toBe('6.000 km');
      expect(summary.kmLabel).toBe('Faltan 6.000 km');
      expect(summary.timeLabel).toBe('~4 meses est.');
      expect(summary.severity).toBe('normal');
    });

    it('handles date-only and overdue alerts accurately', () => {
      const dateOnly = evaluateAlertRemaining(
        {
          id: 2,
          description: 'Revisión anual',
          target_date: '2027-03-09',
          target_mileage: null,
          is_completed: false,
        },
        80000,
        0,
        fixedNow
      );
      expect(dateOnly.remainingKm).toBeNull();
      expect(dateOnly.remainingDaysByDate).toBe(90);
      expect(dateOnly.primaryValue).toBe('3 meses');
      expect(dateOnly.timeLabel).toBe('Faltan 3 meses');

      const overdueKm = evaluateAlertRemaining(
        {
          id: 3,
          description: 'Cambio de aceite',
          target_date: null,
          target_mileage: 99500,
          is_completed: false,
        },
        100000,
        40,
        fixedNow
      );
      expect(overdueKm.severity).toBe('overdue');
      expect(overdueKm.remainingKm).toBe(-500);
      expect(overdueKm.kmLabel).toBe('Superado en 500 km');
    });

    it('selects the soonest oil change or revision alert for the vehicle summary', () => {
      const picked = getNextVehicleRevisionSummary(
        [
          {
            id: 10,
            description: 'Revisión anual',
            target_date: '2027-11-09',
            target_mileage: null,
            is_completed: false,
          },
          {
            id: 11,
            description: 'Cambio de aceite y revisión periódica',
            target_date: null,
            target_mileage: 121500,
            is_periodic: true,
            is_completed: false,
          },
        ],
        120000,
        50,
        fixedNow
      );

      expect(picked).not.toBeNull();
      expect(picked?.alert.id).toBe(11);
      expect(picked?.remainingKm).toBe(1500);
      expect(picked?.timeLabel).toBe('~1 mes est.');
    });
  });

  describe('OCR Receipt Parser, TCO Expenses, Password Reset & Public Book Validation', () => {
    it('extracts fuel liters, price/L, total cost and date from Spanish gas station receipt text', () => {
      const ticketText = `
        ESTACION DE SERVICIO AUTOTRACK
        FECHA: 08/12/2026  18:42
        PRODUCTO: GASOLEO A
        VOLUMEN: 42,50 L
        PRECIO/L: 1,489 EUR/L
        TOTAL A PAGAR: 63,28 EUR
      `;
      const parsed = parseReceiptOcrText(ticketText);
      expect(parsed.date).toBe('2026-12-08');
      expect(parsed.liters).toBe(42.5);
      expect(parsed.pricePerLiter).toBe(1.489);
      expect(parsed.totalCost).toBe(63.28);
    });

    it('extracts workshop invoice mileage, date and total cost', () => {
      const invoiceText = `
        TALLERES MECANICOS
        Fecha factura: 2026-11-25
        Kilometros: 142.850
        Cambio kit distribucion y bomba
        IMPORTE TOTAL: 540,90 €
      `;
      const parsed = parseReceiptOcrText(invoiceText);
      expect(parsed.date).toBe('2026-11-25');
      expect(parsed.mileage).toBe(142850);
      expect(parsed.totalCost).toBe(540.9);
    });

    it('validates fixed expenses, inventory compatibility, car photo path and password reset schemas', () => {
      expect(
        fixedExpenseSchema.safeParse({
          category: 'Seguro',
          description: 'Póliza anual Todo Riesgo',
          amount: 485.5,
          date: '2026-12-01',
          validUntil: '2027-12-01',
          documentPath: '/uploads/173000-poliza.pdf',
        }).success
      ).toBe(true);

      // Reject path traversal in car imagePath
      expect(
        carSchema.safeParse({
          brand: 'Seat',
          model: 'León',
          year: 2021,
          licensePlate: '1234BBB',
          imagePath: '../../etc/passwd',
        }).success
      ).toBe(false);

      // Allow clearing imagePath with empty string -> null
      const clearedCar = carSchema.safeParse({
        brand: 'Seat',
        model: 'León',
        year: 2021,
        licensePlate: '1234BBB',
        imagePath: '',
      });
      expect(clearedCar.success).toBe(true);
      if (clearedCar.success) {
        expect(clearedCar.data.imagePath).toBeNull();
      }

      // Inventory with minStock and compatibleCarIds
      expect(
        inventoryPartSchema.safeParse({
          name: 'Filtro Aceite',
          stock: 2,
          minStock: 1,
          compatibleCarIds: [1, 3],
        }).success
      ).toBe(true);

      // Public book config
      expect(
        publicBookShareConfigSchema.safeParse({
          enabled: true,
          hidePrices: true,
          expiresInDays: 30,
        }).success
      ).toBe(true);

      // Password recovery schemas
      expect(forgotPasswordSchema.safeParse({ email: 'user@example.com' }).success).toBe(true);
      expect(resetPasswordSchema.safeParse({ token: 'short', password: 'validPassword123' }).success).toBe(false);
      expect(
        resetPasswordSchema.safeParse({
          token: 'a'.repeat(48),
          password: 'validPassword123',
        }).success
      ).toBe(true);
    });

    it('protects fixed expenses and public book configuration endpoints', async () => {
      const expRes = await request(app).get('/api/expenses');
      expect(expRes.status).toBe(401);

      const pubCfgRes = await request(app)
        .put('/api/cars/1/public-book')
        .send({ enabled: true, hidePrices: true });
      expect(pubCfgRes.status).toBe(401);

      const invalidPublicBook = await request(app).get('/api/public/car/short');
      expect(invalidPublicBook.status).toBe(404);

      const badResetRes = await request(app)
        .post('/api/auth/reset-password')
        .send({ token: 'bad', password: '123' });
      expect(badResetRes.status).toBe(400);
    });
  });
});
