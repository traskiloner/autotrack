-- Add periodicity fields to maintenance_alerts so revisions/alerts can be scheduled
-- for a specific date and/or mileage and optionally repeated periodically by km, months, or both.
ALTER TABLE "maintenance_alerts"
  ADD COLUMN "is_periodic" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "interval_km" INTEGER,
  ADD COLUMN "interval_months" INTEGER;

