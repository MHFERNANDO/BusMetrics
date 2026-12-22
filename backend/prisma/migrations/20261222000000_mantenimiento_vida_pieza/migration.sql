-- AlterTable
ALTER TABLE "Mantenimiento" ADD COLUMN     "kmPieza" DOUBLE PRECISION;

-- CreateIndex
CREATE INDEX "Mantenimiento_busId_fecha_idx" ON "Mantenimiento"("busId", "fecha");

