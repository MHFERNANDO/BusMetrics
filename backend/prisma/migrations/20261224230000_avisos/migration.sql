-- CreateEnum
CREATE TYPE "EstadoBus" AS ENUM ('OPTIMO', 'PREVENTIVO', 'CRITICO');

-- CreateEnum
CREATE TYPE "TipoAviso" AS ENUM ('REPORTE', 'ESTADO_BUS', 'TURNO', 'PRUEBA');

-- AlterTable
ALTER TABLE "Bus" ADD COLUMN     "estadoAvisado" "EstadoBus" NOT NULL DEFAULT 'OPTIMO';

-- CreateTable
CREATE TABLE "Aviso" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "tipo" "TipoAviso" NOT NULL,
    "titulo" TEXT NOT NULL,
    "cuerpo" TEXT NOT NULL,
    "ruta" TEXT,
    "clave" TEXT,
    "leido" BOOLEAN NOT NULL DEFAULT false,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Aviso_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Dispositivo" (
    "id" SERIAL NOT NULL,
    "token" TEXT NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Dispositivo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Aviso_usuarioId_fecha_idx" ON "Aviso"("usuarioId", "fecha");

-- CreateIndex
CREATE UNIQUE INDEX "Aviso_usuarioId_clave_key" ON "Aviso"("usuarioId", "clave");

-- CreateIndex
CREATE UNIQUE INDEX "Dispositivo_token_key" ON "Dispositivo"("token");

-- CreateIndex
CREATE INDEX "Dispositivo_usuarioId_idx" ON "Dispositivo"("usuarioId");

-- AddForeignKey
ALTER TABLE "Aviso" ADD CONSTRAINT "Aviso_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dispositivo" ADD CONSTRAINT "Dispositivo_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

