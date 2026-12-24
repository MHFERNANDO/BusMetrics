-- Sub-piezas: cada pieza puede pertenecer a un sistema padre (ej. FRENOS -> pastillas, discos...)
-- Solo agrega columnas; no borra ninguna de las existentes.

-- AlterTable
ALTER TABLE "Pieza" ADD COLUMN     "pesoCritico" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
ADD COLUMN     "sistemaPadreId" INTEGER;

-- AddForeignKey
ALTER TABLE "Pieza" ADD CONSTRAINT "Pieza_sistemaPadreId_fkey" FOREIGN KEY ("sistemaPadreId") REFERENCES "Pieza"("id") ON DELETE SET NULL ON UPDATE CASCADE;
