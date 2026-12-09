BEGIN;

-- 1. Password reset tokens table
CREATE TABLE "password_reset_tokens" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "expires_at" TIMESTAMP NOT NULL,
    "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "password_reset_tokens_token_hash_key" ON "password_reset_tokens"("token_hash");
CREATE INDEX "password_reset_tokens_user_id_idx" ON "password_reset_tokens"("user_id");
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 2. Vehicle photo and public digital maintenance book fields
ALTER TABLE "cars"
  ADD COLUMN "image_path" VARCHAR(255),
  ADD COLUMN "public_share_token" VARCHAR(64),
  ADD COLUMN "public_share_hide_prices" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "public_share_expires_at" TIMESTAMP;

CREATE UNIQUE INDEX "cars_public_share_token_key" ON "cars"("public_share_token");
CREATE INDEX "cars_image_path_idx" ON "cars"("image_path");

-- 3. Inventory minimum stock alert threshold & compatible vehicles join table
ALTER TABLE "inventory_parts"
  ADD COLUMN "min_stock" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "inventory_part_cars" (
    "inventory_part_id" INTEGER NOT NULL,
    "car_id" INTEGER NOT NULL,

    CONSTRAINT "inventory_part_cars_pkey" PRIMARY KEY ("inventory_part_id", "car_id")
);

CREATE INDEX "inventory_part_cars_car_id_idx" ON "inventory_part_cars"("car_id");
ALTER TABLE "inventory_part_cars" ADD CONSTRAINT "inventory_part_cars_inventory_part_id_fkey" FOREIGN KEY ("inventory_part_id") REFERENCES "inventory_parts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "inventory_part_cars" ADD CONSTRAINT "inventory_part_cars_car_id_fkey" FOREIGN KEY ("car_id") REFERENCES "cars"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 4. Proactive alert notification tracking
ALTER TABLE "maintenance_alerts"
  ADD COLUMN "last_notified_at" TIMESTAMP,
  ADD COLUMN "last_notified_state" VARCHAR(20);

-- 5. Fixed expenses / TCO table (insurance, road tax, ITV fees, parking, tolls)
CREATE TABLE "fixed_expenses" (
    "id" SERIAL NOT NULL,
    "car_id" INTEGER NOT NULL,
    "category" VARCHAR(50) NOT NULL DEFAULT 'Seguro',
    "description" VARCHAR(255) NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "date" DATE NOT NULL,
    "valid_until" DATE,
    "document_path" VARCHAR(255),
    "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fixed_expenses_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "fixed_expenses_car_id_idx" ON "fixed_expenses"("car_id");
CREATE INDEX "fixed_expenses_document_path_idx" ON "fixed_expenses"("document_path");
ALTER TABLE "fixed_expenses" ADD CONSTRAINT "fixed_expenses_car_id_fkey" FOREIGN KEY ("car_id") REFERENCES "cars"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
