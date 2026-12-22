-- CreateEnum
CREATE TYPE "EstadoPlan" AS ENUM ('PENDIENTE_PAGO', 'ACTIVO');

-- AlterTable
ALTER TABLE "Empresa" ADD COLUMN     "busesPlan" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "planEstado" "EstadoPlan" NOT NULL DEFAULT 'PENDIENTE_PAGO';

-- Las cuentas que ya existían conservan todos sus buses activos y quedan activas
UPDATE "Empresa" e
SET "busesPlan" = GREATEST(1, (SELECT COUNT(*) FROM "Bus" b WHERE b."empresaId" = e."id" AND b."activo")),
    "planEstado" = 'ACTIVO';
