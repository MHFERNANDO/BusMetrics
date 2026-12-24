import { Injectable } from '@nestjs/common';
import { Bus, BusPieza, Pieza, Prisma, Reporte } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  AjusteEta,
  ajustarEta,
  DIAS_RITMO,
  Estado,
  estadoBus,
  evaluarPieza,
  evaluarSistemaEnSerie,
  kmParaRiesgoSerie,
  Observacion,
  ResultadoPieza,
  ritmoDiario,
  SubPiezaEvaluada,
  UMBRAL_CRITICO,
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

/** Lo que ve el propietario de una pieza: resultados, no cómo se calculan. */
export interface PiezaVisible {
  piezaId: number;
  nombre: string;
  kmUso: number;
  riesgo: number;
  riesgoProximo: number;
  conSintoma: boolean;
  estado: Estado;
  kmRestantes: number;
  diasRestantes: number | null;
  horizonteDias: number | null;
  horizonteKm: number;
  /** Ajuste periódico (alineación): se muestra, pero no suma al riesgo del sistema. */
  esAjuste: boolean;
  subPiezas?: PiezaVisible[];
  subPiezaCritica?: { nombre: string; riesgo: number } | null;
}

/** El método es de BusMetrics: se copian solo estos campos, así un parámetro nuevo tampoco se filtra. */
export function piezaVisible(p: SaludPieza): PiezaVisible {
  return {
    piezaId: p.piezaId, nombre: p.nombre, kmUso: p.kmUso, riesgo: p.riesgo, riesgoProximo: p.riesgoProximo,
    conSintoma: p.conSintoma, estado: p.estado, kmRestantes: p.kmRestantes, diasRestantes: p.diasRestantes,
    horizonteDias: p.horizonteDias, horizonteKm: p.horizonteKm, esAjuste: p.pesoCritico === 0,
    ...(p.subPiezas ? { subPiezas: p.subPiezas.map(piezaVisible) } : {}),
    ...(p.subPiezaCritica ? { subPiezaCritica: { nombre: p.subPiezaCritica.nombre, riesgo: p.subPiezaCritica.riesgo } } : {}),
  };
}

export const saludVisible = (s: SaludBus) => ({ ...s, piezas: s.piezas.map(piezaVisible) });

export type AjustesFlota = Map<number, AjusteEta>;

/** Partes principales de un sistema: las de mayor pesoCritico. Vacío si la pieza no es un sistema. */
export function partesPrincipales<T extends { id: number; sistemaPadreId: number | null; pesoCritico: number }>(
  piezas: T[],
  sistemaId: number,
): T[] {
  const partes = piezas.filter((p) => p.sistemaPadreId === sistemaId);
  const mayor = Math.max(...partes.map((p) => p.pesoCritico));
  return partes.filter((p) => p.pesoCritico === mayor);
}

@Injectable()
export class RiesgoService {
  constructor(private prisma: PrismaService) {}

  static readonly include = {
    piezas: { include: { pieza: true }, orderBy: { piezaId: 'asc' } },
    reportes: { where: { atendido: false } },
  } as const satisfies Prisma.BusInclude;

  /**
   * Vidas observadas por pieza. Un cambio registrado al sistema completo ("Frenos y zapatas")
   * enseña a su parte principal (la de mayor pesoCritico: las zapatas), que es la que se gasta primero.
   */
  async observaciones(empresaId: number, piezas: Pieza[]) {
    const cambios = await this.prisma.mantenimiento.findMany({
      where: { bus: { empresaId }, piezaId: { not: null }, kmPieza: { gt: 0 } },
      select: { piezaId: true, kmPieza: true, tipo: true },
    });
    const porPieza = new Map<number, Observacion[]>();
    for (const c of cambios) {
      const principales = partesPrincipales(piezas, c.piezaId!);
      for (const id of principales.length ? principales.map((p) => p.id) : [c.piezaId!]) {
        const lista = porPieza.get(id) ?? [];
        lista.push({ km: c.kmPieza!, falla: c.tipo === 'CORRECTIVO' });
        porPieza.set(id, lista);
      }
    }
    return porPieza;
  }

  async ajustes(empresaId: number): Promise<AjustesFlota> {
    const piezas = await this.prisma.pieza.findMany();
    const obs = await this.observaciones(empresaId, piezas);
    return new Map(piezas.map((p) => [p.id, ajustarEta(p.beta, p.eta, obs.get(p.id) ?? [])]));
  }

  /** Km por día de cada bus, con los km del tablero cuando el chofer los registró. */
  async ritmos(busIds: number[]): Promise<Map<number, number>> {
    const ritmos = new Map<number, number>();
    if (!busIds.length) return ritmos;
    const desde = new Date(Date.now() - DIAS_RITMO * 86_400_000);
    const [turnos, primeros] = await Promise.all([
      this.prisma.turno.findMany({
        where: { busId: { in: busIds }, inicio: { gte: desde } },
        select: { busId: true, kmRecorridos: true, kmDiferencia: true },
      }),
      this.prisma.turno.groupBy({ by: ['busId'], where: { busId: { in: busIds } }, _min: { inicio: true } }),
    ]);
    const km = new Map<number, number>();
    for (const t of turnos) km.set(t.busId, (km.get(t.busId) ?? 0) + t.kmRecorridos + (t.kmDiferencia ?? 0));
    for (const p of primeros) {
      const ritmo = p._min.inicio ? ritmoDiario(km.get(p.busId) ?? 0, p._min.inicio) : null;
      if (ritmo) ritmos.set(p.busId, ritmo);
    }
    return ritmos;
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

        // pesoCritico 0 = ajuste periódico (alineación): se muestra, pero no deja varado al bus
        const enSerie = hijas.filter((h) => h.pesoCritico > 0);
        const partes = enSerie.length ? enSerie : hijas;
        const subEvaluadas: SubPiezaEvaluada[] = partes.map((h) => ({ clave: h.clave, nombre: h.nombre, resultado: h }));
        const sys = evaluarSistemaEnSerie(subEvaluadas);

        // Desempate por pesoCritico cuando dos sub-piezas tienen el mismo riesgo
        const critica = [...partes].sort((a, b) => {
          const diffRiesgo = b.riesgo - a.riesgo;
          return Math.abs(diffRiesgo) > 0.0001 ? diffRiesgo : b.pesoCritico - a.pesoCritico;
        })[0];
        const kmRestantes = sys.riesgoSistema >= UMBRAL_CRITICO ? 0 : kmParaRiesgoSerie(UMBRAL_CRITICO, partes);

        return {
          ...padre,
          kmUso: critica.kmUso,
          kmAlCambio: critica.kmAlCambio,
          riesgoBase: 1 - partes.reduce((acc, h) => acc * (1 - h.riesgoBase), 1),
          riesgo: sys.riesgoSistema,
          conSintoma: partes.some((h) => h.conSintoma),
          riesgoProximo: 1 - partes.reduce((acc, h) => acc * (1 - h.riesgoProximo), 1),
          estado: sys.estado,
          kmRestantes,
          diasRestantes: ritmo ? Math.round(kmRestantes / ritmo) : null,
          subPiezas: hijas,
          subPiezaCritica: { clave: critica.clave, nombre: critica.nombre, riesgo: critica.riesgo },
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
