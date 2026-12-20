-- Nombres con los que figuran los productos en las facturas de compra
-- CreateTable
CREATE TABLE "product_aliases" (
    "id" UUID NOT NULL,
    "text" TEXT NOT NULL,
    "product_id" UUID NOT NULL,
    "factor" DECIMAL(12,2) NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_aliases_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "product_aliases_text_key" ON "product_aliases"("text");

-- CreateIndex
CREATE INDEX "product_aliases_product_id_idx" ON "product_aliases"("product_id");

-- AddForeignKey
ALTER TABLE "product_aliases" ADD CONSTRAINT "product_aliases_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

