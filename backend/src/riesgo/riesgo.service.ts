import { Injectable } from '@nestjs/common';
import { Bus, BusPieza, Pieza, Prisma, Reporte } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  AjusteEta,
  ajustarEta,
  Estado,
  estadoBus,
  evaluarPieza,
  evaluarSistemaEnSerie,
  Observacion,
  ResultadoPieza,
  SubPiezaEvaluada,
} from './riesgo';

type BusConDatos = Bus & { piezas: (BusPieza & { pieza: Pieza })[]; reportes: Reporte[] };

export interface SaludPieza extends ResultadoPieza {
  piezaId: number;
  clave: string;
  nombre: string;
  kmAlCambio: number;
  modelo: AjusteEta;
  sistemaPadreId: number | null;
  pesoCritico: number;
  subPiezas?: SaludPieza[];
  subPiezaCritica?: { clave: string; nombre: string; riesgo: number } | null;
}

export interface SaludBus {
  id: number;
  codigo: string;
  placa: string | null;
  linea: string | null;
  kmTotal: number;
  kmDia: number | null;
  estado: Estado;
  riesgoMax: number;
  reportesPendientes: number;
  piezas: SaludPieza[];
}

export type AjustesFlota = Map<number, AjusteEta>;

const DIAS_RITMO = 30;

@Injectable()
export class RiesgoService {
  constructor(private prisma: PrismaService) {}

  static readonly include = {
    piezas: { include: { pieza: true }, orderBy: { piezaId: 'asc' } },
    reportes: { where: { atendido: false } },
  } as const satisfies Prisma.BusInclude;

    async observaciones(empresaId: number) {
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
    const [piezas, obs] = await Promise.all([
      this.prisma.pieza.findMany(),
      this.observaciones(empresaId),
    ]);
    return new Map(piezas.map((p) => [p.id, ajustarEta(p.beta, p.eta, obs.get(p.id) ?? [])]));
  }

    async ritmos(busIds: number[]) {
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

    const evaluadas: SaludPieza[] = bus.piezas.map((bp) => {
      const kmUso = bus.kmTotal - bp.kmAlCambio;
      const modelo = ajustes?.get(bp.piezaId) ?? ajustarEta(bp.pieza.beta, bp.pieza.eta, []);
      const sintoma =
        bp.pieza.sintoma != null &&
        pendientes.some((r) => r.sintoma === bp.pieza.sintoma && r.kmBus >= bp.kmAlCambio);
      return {
        piezaId: bp.piezaId,
        clave: bp.pieza.clave,
        nombre: bp.pieza.nombre,
        kmAlCambio: bp.kmAlCambio,
        modelo,
        sistemaPadreId: bp.pieza.sistemaPadreId ?? null,
        pesoCritico: bp.pieza.pesoCritico ?? 1,
        ...evaluarPieza(kmUso, { ...bp.pieza, eta: modelo.eta }, sintoma, { kmDia: ritmo }),
      };
    });

    const subPorPadre = new Map<number, SaludPieza[]>();
    for (const p of evaluadas) {
      if (p.sistemaPadreId != null) {
        const lista = subPorPadre.get(p.sistemaPadreId) ?? [];
        lista.push(p);
        subPorPadre.set(p.sistemaPadreId, lista);
      }
    }

    const piezas: SaludPieza[] = evaluadas
      .filter((p) => p.sistemaPadreId == null)
      .map((padre) => {
        const hijas = subPorPadre.get(padre.piezaId);
        if (!hijas || hijas.length === 0) {
          return padre;
        }

        const subEvaluadas: SubPiezaEvaluada[] = hijas.map((h) => ({
          clave: h.clave,
          nombre: h.nombre,
          resultado: h,
        }));

        const sys = evaluarSistemaEnSerie(subEvaluadas);
        const riesgoProximoSistema = 1 - hijas.reduce((acc, h) => acc * (1 - h.riesgoProximo), 1);

        // Desempate por pesoCritico cuando dos sub-piezas tienen el mismo riesgo
        const ordenadas = [...hijas].sort((a, b) => {
          const diffRiesgo = b.riesgo - a.riesgo;
          if (Math.abs(diffRiesgo) > 0.0001) return diffRiesgo;
          return b.pesoCritico - a.pesoCritico;
        });
        const critica = ordenadas[0] ?? null;

        return {
          ...padre,
          riesgo: sys.riesgoSistema,
          riesgoProximo: riesgoProximoSistema,
          estado: sys.estado,
          kmRestantes: critica ? critica.kmRestantes : padre.kmRestantes,
          diasRestantes: critica ? critica.diasRestantes : padre.diasRestantes,
          subPiezas: hijas,
          subPiezaCritica: critica
            ? { clave: critica.clave, nombre: critica.nombre, riesgo: critica.riesgo }
            : null,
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
    const [ajustes, ritmos] = await Promise.all([
      this.ajustes(empresaId),
      this.ritmos(buses.map((b) => b.id)),
    ]);
    return buses
      .map((b) => this.calcular(b, ajustes, ritmos.get(b.id) ?? null))
      .sort((a, b) => b.riesgoMax - a.riesgoMax);
  }
}
