-- Stock de bebidas: productos, depósitos Salón/Rancho y movimientos
-- CreateEnum
CREATE TYPE "Warehouse" AS ENUM ('SALON', 'RANCHO');

-- CreateEnum
CREATE TYPE "StockOpType" AS ENUM ('PURCHASE', 'PREP', 'CLOSE', 'TRANSFER', 'ADJUST');

-- CreateEnum
CREATE TYPE "StockReason" AS ENUM ('PURCHASE', 'TRANSFER', 'CONSUMPTION', 'ADJUST');

-- CreateTable
CREATE TABLE "products" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT,
    "unit" TEXT NOT NULL DEFAULT 'unidad',
    "unit_cost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "salon_target" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "rancho_min" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "stock_salon" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "stock_rancho" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_operations" (
    "id" UUID NOT NULL,
    "type" "StockOpType" NOT NULL,
    "event_id" UUID,
    "user_id" UUID,
    "actor" TEXT NOT NULL,
    "notes" TEXT,
    "voided_at" TIMESTAMP(3),
    "voided_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_operations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_movements" (
    "id" UUID NOT NULL,
    "operation_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "warehouse" "Warehouse" NOT NULL,
    "reason" "StockReason" NOT NULL,
    "delta" DECIMAL(12,2) NOT NULL,
    "unit_cost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "counted" DECIMAL(12,2),

    CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "products_active_name_idx" ON "products"("active", "name");

-- CreateIndex
CREATE INDEX "stock_operations_event_id_type_idx" ON "stock_operations"("event_id", "type");

-- CreateIndex
CREATE INDEX "stock_operations_created_at_idx" ON "stock_operations"("created_at");

-- CreateIndex
CREATE INDEX "stock_movements_operation_id_idx" ON "stock_movements"("operation_id");

-- CreateIndex
CREATE INDEX "stock_movements_product_id_idx" ON "stock_movements"("product_id");

-- AddForeignKey
ALTER TABLE "stock_operations" ADD CONSTRAINT "stock_operations_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_operations" ADD CONSTRAINT "stock_operations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_operation_id_fkey" FOREIGN KEY ("operation_id") REFERENCES "stock_operations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

