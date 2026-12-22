import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { cotizar } from './precios';

@Injectable()
export class PlanService {
  constructor(private prisma: PrismaService) {}

  private busesActivos(empresaId: number) {
    return this.prisma.bus.count({ where: { empresaId, activo: true } });
  }

  async resumen(empresaId: number) {
    const empresa = await this.prisma.empresa.findUniqueOrThrow({ where: { id: empresaId } });
    return {
      estado: empresa.planEstado,
      busesActivos: await this.busesActivos(empresaId),
      ...cotizar(empresa.busesPlan),
    };
  }

  /** Cambia cuántos buses cubre el plan. Todavía no cobra: el pago en línea se agregará después. */
  async cambiar(empresaId: number, buses: number) {
    const activos = await this.busesActivos(empresaId);
    if (buses < activos) {
      throw new BadRequestException(
        `Tiene ${activos} buses activos. Desactive alguno antes de bajar el plan a ${buses}.`,
      );
    }
    await this.prisma.empresa.update({ where: { id: empresaId }, data: { busesPlan: buses } });
    return this.resumen(empresaId);
  }

  /** Lanza un error si el plan ya no tiene cupo para otro bus activo. */
  async verificarCupo(empresaId: number) {
    const empresa = await this.prisma.empresa.findUniqueOrThrow({ where: { id: empresaId } });
    const activos = await this.busesActivos(empresaId);
    if (activos >= empresa.busesPlan) {
      const n = empresa.busesPlan;
      throw new ForbiddenException(
        `Su plan cubre ${n} ${n === 1 ? 'bus' : 'buses'} y ya ${n === 1 ? 'lo está usando' : 'los está usando'}. Amplíe su plan en "Mi plan" para agregar otro.`,
      );
    }
  }
}
