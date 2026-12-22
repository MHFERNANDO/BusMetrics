import { Injectable } from '@nestjs/common';
import { Bus, BusPieza, Pieza, Prisma, Reporte } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AjusteEta, ajustarEta, Estado, estadoBus, evaluarPieza, Observacion, ResultadoPieza } from './riesgo';

type BusConDatos = Bus & { piezas: (BusPieza & { pieza: Pieza })[]; reportes: Reporte[] };

export interface SaludPieza extends ResultadoPieza {
  piezaId: number;
  clave: string;
  nombre: string;
  kmAlCambio: number;
  modelo: AjusteEta;
}

export interface SaludBus {
  id: number;
  codigo: string;
  placa: string | null;
  linea: string | null;
  kmTotal: number;
  /** Km por día del bus en los últimos 30 días (null si no tiene turnos). */
  kmDia: number | null;
  estado: Estado;
  riesgoMax: number;
  reportesPendientes: number;
  piezas: SaludPieza[];
}

/** Lo que el modelo aprendió de la flota: η ajustado por pieza. */
export type AjustesFlota = Map<number, AjusteEta>;

const DIAS_RITMO = 30;

@Injectable()
export class RiesgoService {
  constructor(private prisma: PrismaService) {}

  /** Incluye lo necesario para calcular la salud de un bus. */
  static readonly include = {
    piezas: { include: { pieza: true }, orderBy: { piezaId: 'asc' } },
    reportes: { where: { atendido: false } },
  } as const satisfies Prisma.BusInclude;

  /**
   * Vidas observadas de cada pieza en toda la flota de la empresa (incluye buses dados de baja).
   * Correctivo = la pieza falló; preventivo = se cambió antes de fallar.
   */
  async observaciones(empresaId: number): Promise<Map<number, Observacion[]>> {
    const cambios = await this.prisma.mantenimiento.findMany({
      where: { bus: { empresaId }, piezaId: { not: null }, kmPieza: { gt: 0 } },
      select: { piezaId: true, kmPieza: true, tipo: true },
    });
    const porPieza = new Map<number, Observacion[]>();
    for (const c of cambios) {
      const lista = porPieza.get(c.piezaId!) ?? [];
      lista.push({ km: c.kmPieza!, falla: c.tipo === 'CORRECTIVO' });
      porPieza.set(c.piezaId!, lista);
    }
    return porPieza;
  }

  async ajustes(empresaId: number): Promise<AjustesFlota> {
    const [piezas, obs] = await Promise.all([this.prisma.pieza.findMany(), this.observaciones(empresaId)]);
    return new Map(piezas.map((p) => [p.id, ajustarEta(p.beta, p.eta, obs.get(p.id) ?? [])]));
  }

  /** Promedio de km por día de cada bus en los últimos 30 días, según los turnos. */
  async ritmos(busIds: number[]): Promise<Map<number, number>> {
    if (!busIds.length) return new Map();
    const desde = new Date(Date.now() - DIAS_RITMO * 86_400_000);
    const filas = await this.prisma.turno.groupBy({
      by: ['busId'],
      where: { busId: { in: busIds }, inicio: { gte: desde } },
      _sum: { kmRecorridos: true },
    });
    return new Map(
      filas
        .filter((f) => (f._sum.kmRecorridos ?? 0) > 0)
        .map((f) => [f.busId, Number(((f._sum.kmRecorridos ?? 0) / DIAS_RITMO).toFixed(1))]),
    );
  }

  calcular(bus: BusConDatos, ajustes?: AjustesFlota, kmDia?: number | null): SaludBus {
    const pendientes = bus.reportes.filter((r) => !r.atendido);
    const ritmo = kmDia && kmDia > 0 ? kmDia : null;
    const piezas: SaludPieza[] = bus.piezas.map((bp) => {
      const kmUso = bus.kmTotal - bp.kmAlCambio;
      const modelo = ajustes?.get(bp.piezaId) ?? ajustarEta(bp.pieza.beta, bp.pieza.eta, []);
      // Solo cuenta un síntoma reportado después del último cambio de la pieza
      const sintoma =
        bp.pieza.sintoma != null &&
        pendientes.some((r) => r.sintoma === bp.pieza.sintoma && r.kmBus >= bp.kmAlCambio);
      return {
        piezaId: bp.piezaId,
        clave: bp.pieza.clave,
        nombre: bp.pieza.nombre,
        kmAlCambio: bp.kmAlCambio,
        modelo,
        ...evaluarPieza(kmUso, { ...bp.pieza, eta: modelo.eta }, sintoma, { kmDia: ritmo }),
      };
    });
    const riesgos = piezas.map((p) => p.riesgo);
    return {
      id: bus.id,
      codigo: bus.codigo,
      placa: bus.placa,
      linea: bus.linea,
      kmTotal: bus.kmTotal,
      kmDia: ritmo,
      estado: estadoBus(riesgos),
      riesgoMax: riesgos.length ? Math.max(...riesgos) : 0,
      reportesPendientes: pendientes.filter((r) => r.sintoma !== 'TODO_NORMAL').length,
      piezas,
    };
  }

  /** Salud de un bus ya cargado con RiesgoService.include, usando lo aprendido de su flota. */
  async salud(bus: BusConDatos): Promise<SaludBus> {
    const [ajustes, ritmos] = await Promise.all([this.ajustes(bus.empresaId), this.ritmos([bus.id])]);
    return this.calcular(bus, ajustes, ritmos.get(bus.id) ?? null);
  }

  async flota(empresaId: number): Promise<SaludBus[]> {
    const buses = await this.prisma.bus.findMany({
      where: { empresaId, activo: true },
      include: RiesgoService.include,
      orderBy: { codigo: 'asc' },
    });
    const [ajustes, ritmos] = await Promise.all([this.ajustes(empresaId), this.ritmos(buses.map((b) => b.id))]);
    return buses.map((b) => this.calcular(b, ajustes, ritmos.get(b.id) ?? null)).sort((a, b) => b.riesgoMax - a.riesgoMax);
  }
}
