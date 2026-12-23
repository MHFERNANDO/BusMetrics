
-- 1. Agregar columna codigo sin fallar con las 4 filas existentes
ALTER TABLE "Pieza" ADD COLUMN "codigo" TEXT;
UPDATE "Pieza" SET "codigo" = 'PIEZA_' || "id" WHERE "codigo" IS NULL;
ALTER TABLE "Pieza" ALTER COLUMN "codigo" SET NOT NULL;
CREATE UNIQUE INDEX "Pieza_codigo_key" ON "Pieza"("codigo");

-- 2. Agregar nuevos campos y auto-relación
ALTER TABLE "Pieza"
  ADD COLUMN "etaPriorKm" DOUBLE PRECISION,
  ADD COLUMN "pesoCritico" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  ADD COLUMN "sistemaPadreId" INTEGER;

ALTER TABLE "Pieza" ALTER COLUMN "beta" DROP NOT NULL;

-- 3. Llave foránea para sistemaPadre -> subPiezas
ALTER TABLE "Pieza"
  ADD CONSTRAINT "Pieza_sistemaPadreId_fkey"
  FOREIGN KEY ("sistemaPadreId") REFERENCES "Pieza"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- 4. Quitar columnas antiguas que ya no están en schema.prisma
ALTER TABLE "Pieza"
  DROP COLUMN IF EXISTS "clave",
  DROP COLUMN IF EXISTS "eta",
  DROP COLUMN IF EXISTS "pSintomaFalla",
  DROP COLUMN IF EXISTS "pSintomaSinFalla",
  DROP COLUMN IF EXISTS "sintoma";
