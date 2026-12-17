import { Injectable } from '@nestjs/common';
import { Bus, BusPieza, Pieza, Prisma, Reporte } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { Estado, estadoBus, evaluarPieza, ResultadoPieza } from './riesgo';

type BusConDatos = Bus & { piezas: (BusPieza & { pieza: Pieza })[]; reportes: Reporte[] };

export interface SaludPieza extends ResultadoPieza {
  piezaId: number;
  clave: string;
  nombre: string;
  kmAlCambio: number;
}

export interface SaludBus {
  id: number;
  codigo: string;
  placa: string | null;
  linea: string | null;
  kmTotal: number;
  estado: Estado;
  riesgoMax: number;
  reportesPendientes: number;
  piezas: SaludPieza[];
}

@Injectable()
export class RiesgoService {
  constructor(private prisma: PrismaService) {}

  /** Incluye lo necesario para calcular la salud de un bus. */
  static readonly include = {
    piezas: { include: { pieza: true }, orderBy: { piezaId: 'asc' } },
    reportes: { where: { atendido: false } },
  } as const satisfies Prisma.BusInclude;

  calcular(bus: BusConDatos): SaludBus {
    const pendientes = bus.reportes.filter((r) => !r.atendido);
    const piezas: SaludPieza[] = bus.piezas.map((bp) => {
      const kmUso = bus.kmTotal - bp.kmAlCambio;
      // Solo cuenta un síntoma reportado después del último cambio de la pieza
      const sintoma =
        bp.pieza.sintoma != null &&
        pendientes.some((r) => r.sintoma === bp.pieza.sintoma && r.kmBus >= bp.kmAlCambio);
      return {
        piezaId: bp.piezaId,
        clave: bp.pieza.clave,
        nombre: bp.pieza.nombre,
        kmAlCambio: bp.kmAlCambio,
        ...evaluarPieza(kmUso, bp.pieza, sintoma),
      };
    });
    const riesgos = piezas.map((p) => p.riesgo);
    return {
      id: bus.id,
      codigo: bus.codigo,
      placa: bus.placa,
      linea: bus.linea,
      kmTotal: bus.kmTotal,
      estado: estadoBus(riesgos),
      riesgoMax: riesgos.length ? Math.max(...riesgos) : 0,
      reportesPendientes: pendientes.filter((r) => r.sintoma !== 'TODO_NORMAL').length,
      piezas,
    };
  }

  async flota(empresaId: number): Promise<SaludBus[]> {
    const buses = await this.prisma.bus.findMany({
      where: { empresaId, activo: true },
      include: RiesgoService.include,
      orderBy: { codigo: 'asc' },
    });
    return buses.map((b) => this.calcular(b)).sort((a, b) => b.riesgoMax - a.riesgoMax);
  }
}
