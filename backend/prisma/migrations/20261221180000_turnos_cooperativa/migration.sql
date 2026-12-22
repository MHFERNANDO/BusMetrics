-- AlterTable
ALTER TABLE "Bus" ADD COLUMN     "choferPlantaId" INTEGER;

-- CreateTable
CREATE TABLE "HojaRuta" (
    "id" SERIAL NOT NULL,
    "busId" INTEGER NOT NULL,
    "fecha" DATE NOT NULL,
    "ruta" TEXT NOT NULL,
    "descansa" BOOLEAN NOT NULL DEFAULT false,
    "paradas" TEXT[],
    "vueltas" JSONB NOT NULL,
    "choferId" INTEGER,
    "nota" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HojaRuta_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HojaRuta_choferId_fecha_idx" ON "HojaRuta"("choferId", "fecha");

-- CreateIndex
CREATE UNIQUE INDEX "HojaRuta_busId_fecha_key" ON "HojaRuta"("busId", "fecha");

-- AddForeignKey
ALTER TABLE "Bus" ADD CONSTRAINT "Bus_choferPlantaId_fkey" FOREIGN KEY ("choferPlantaId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HojaRuta" ADD CONSTRAINT "HojaRuta_busId_fkey" FOREIGN KEY ("busId") REFERENCES "Bus"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HojaRuta" ADD CONSTRAINT "HojaRuta_choferId_fkey" FOREIGN KEY ("choferId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
