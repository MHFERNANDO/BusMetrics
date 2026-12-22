-- AlterTable
ALTER TABLE "Turno" ADD COLUMN     "hojaRutaId" INTEGER;

-- CreateTable
CREATE TABLE "MarcaVuelta" (
    "id" SERIAL NOT NULL,
    "turnoId" INTEGER NOT NULL,
    "vuelta" INTEGER NOT NULL,
    "salida" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "retrasoMin" INTEGER,

    CONSTRAINT "MarcaVuelta_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MarcaVuelta_turnoId_vuelta_key" ON "MarcaVuelta"("turnoId", "vuelta");

-- AddForeignKey
ALTER TABLE "Turno" ADD CONSTRAINT "Turno_hojaRutaId_fkey" FOREIGN KEY ("hojaRutaId") REFERENCES "HojaRuta"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarcaVuelta" ADD CONSTRAINT "MarcaVuelta_turnoId_fkey" FOREIGN KEY ("turnoId") REFERENCES "Turno"("id") ON DELETE CASCADE ON UPDATE CASCADE;

