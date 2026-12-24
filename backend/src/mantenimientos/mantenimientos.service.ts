import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma, TipoMantenimiento } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { kmParaRiesgo, UMBRAL_CRITICO } from '../riesgo/riesgo';
import { RiesgoService } from '../riesgo/riesgo.service';

export interface FiltrosHistorial {
  busId?: number;
  piezaId?: number;
  tipo?: TipoMantenimiento;
  desde?: string; // AAAA-MM-DD
  hasta?: string; // AAAA-MM-DD (incluido)
}

const DIA = /^\d{4}-\d{2}-\d{2}$/;
/** "Taller Pérez " y "taller perez" son el mismo: se agrupan sin tildes, mayúsculas ni espacios de más. */
const claveNombre = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

interface FilaTaller { tipo: TipoMantenimiento; costo: number; kmPieza: number | null }

/** Agrupa mantenimientos por un texto libre (repuesto, taller o proveedor), de mayor a menor gasto. */
export function agruparPorNombre<T extends FilaTaller>(filas: T[], campo: (f: T) => string | null) {
  const grupos = new Map<string, { nombre: string; cantidad: number; correctivos: number; gasto: number; vidas: number[] }>();
  for (const f of filas) {
    const nombre = campo(f)?.trim();
    if (!nombre) continue;
    const g = grupos.get(claveNombre(nombre)) ?? { nombre, cantidad: 0, correctivos: 0, gasto: 0, vidas: [] };
    g.cantidad++;
    if (f.tipo === 'CORRECTIVO') g.correctivos++;
    g.gasto = redondear(g.gasto + f.costo);
    if (f.kmPieza && f.kmPieza > 0) g.vidas.push(f.kmPieza);
    grupos.set(claveNombre(nombre), g);
  }
  return [...grupos.values()]
    .map(({ vidas, ...g }) => ({
      ...g,
      costoPromedio: redondear(g.gasto / g.cantidad),
      vidaPromedio: vidas.length ? Math.round(vidas.reduce((s, v) => s + v, 0) / vidas.length) : null,
    }))
    .sort((a, b) => b.gasto - a.gasto);
}

const redondear = (n: number) => Math.round(n * 100) / 100;

@Injectable()
export class MantenimientosService {
  constructor(private prisma: PrismaService, private riesgo: RiesgoService) {}

  /** Historial de taller de la flota (incluye buses dados de baja) con sus totales. */
  async historial(empresaId: number, f: FiltrosHistorial) {
    for (const d of [f.desde, f.hasta]) {
      if (d && !DIA.test(d)) throw new BadRequestException('Las fechas deben tener el formato AAAA-MM-DD');
    }
    const fecha: Prisma.DateTimeFilter = {};
    if (f.desde) fecha.gte = new Date(`${f.desde}T00:00:00-05:00`);
    if (f.hasta) fecha.lt = new Date(new Date(`${f.hasta}T00:00:00-05:00`).getTime() + 86_400_000);

    const filas = await this.prisma.mantenimiento.findMany({
      where: {
        bus: { empresaId },
        ...(f.busId ? { busId: f.busId } : {}),
        // Al filtrar por un sistema entran también los cambios de sus partes
        ...(f.piezaId ? { pieza: { OR: [{ id: f.piezaId }, { sistemaPadreId: f.piezaId }] } } : {}),
        ...(f.tipo ? { tipo: f.tipo } : {}),
        ...(f.desde || f.hasta ? { fecha } : {}),
      },
      orderBy: { fecha: 'desc' },
      take: 1000,
      include: {
        bus: { select: { id: true, codigo: true, activo: true } },
        pieza: { select: { id: true, nombre: true } },
        registradoPor: { select: { nombre: true } },
      },
    });

    const items = filas.map((m) => ({ ...m, costo: Number(m.costo) }));
    const suma = (lista: typeof items) => redondear(lista.reduce((s, m) => s + m.costo, 0));
    const prev = items.filter((m) => m.tipo === 'PREVENTIVO');
    const corr = items.filter((m) => m.tipo === 'CORRECTIVO');

    // Gasto por mes (hora de Ecuador)
    const meses = new Map<string, { mes: string; preventivo: number; correctivo: number }>();
    for (const m of items) {
      const mes = new Date(m.fecha.getTime() - 5 * 3_600_000).toISOString().slice(0, 7);
      const fila = meses.get(mes) ?? { mes, preventivo: 0, correctivo: 0 };
      if (m.tipo === 'PREVENTIVO') fila.preventivo = redondear(fila.preventivo + m.costo);
      else fila.correctivo = redondear(fila.correctivo + m.costo);
      meses.set(mes, fila);
    }

    // Por pieza: cuántas veces se cambió, cuántas por falla y cuánto duró en promedio
    const piezas = new Map<number, { piezaId: number; nombre: string; cambios: number; fallas: number; gasto: number; vidas: number[] }>();
    for (const m of items) {
      if (!m.pieza) continue;
      const p = piezas.get(m.pieza.id) ?? { piezaId: m.pieza.id, nombre: m.pieza.nombre, cambios: 0, fallas: 0, gasto: 0, vidas: [] };
      p.cambios++;
      if (m.tipo === 'CORRECTIVO') p.fallas++;
      p.gasto = redondear(p.gasto + m.costo);
      if (m.kmPieza && m.kmPieza > 0) p.vidas.push(m.kmPieza);
      piezas.set(m.pieza.id, p);
    }

    const buses = new Map<number, { busId: number; codigo: string; activo: boolean; cantidad: number; gasto: number }>();
    for (const m of items) {
      const b = buses.get(m.bus.id) ?? { busId: m.bus.id, codigo: m.bus.codigo, activo: m.bus.activo, cantidad: 0, gasto: 0 };
      b.cantidad++;
      b.gasto = redondear(b.gasto + m.costo);
      buses.set(m.bus.id, b);
    }

    return {
      items,
      resumen: {
        cantidad: items.length,
        gastoTotal: suma(items),
        costoPromedio: items.length ? redondear(suma(items) / items.length) : 0,
        preventivos: { cantidad: prev.length, gasto: suma(prev) },
        correctivos: { cantidad: corr.length, gasto: suma(corr) },
        porMes: [...meses.values()].sort((a, b) => a.mes.localeCompare(b.mes)),
        porPieza: [...piezas.values()]
          .map(({ vidas, ...p }) => ({ ...p, vidaPromedio: vidas.length ? Math.round(vidas.reduce((s, v) => s + v, 0) / vidas.length) : null }))
          .sort((a, b) => b.gasto - a.gasto),
        porRepuesto: agruparPorNombre(items, (m) => m.repuesto),
        porTaller: agruparPorNombre(items, (m) => m.taller),
        porProveedor: agruparPorNombre(items, (m) => m.proveedor),
        porBus: [...buses.values()].sort((a, b) => b.gasto - a.gasto),
      },
    };
  }

  /** Nombres ya usados, para sugerirlos al registrar y no escribir el mismo taller de tres formas. */
  async sugerencias(empresaId: number) {
    const filas = await this.prisma.mantenimiento.findMany({
      where: { bus: { empresaId } },
      select: { repuesto: true, taller: true, proveedor: true },
      orderBy: { fecha: 'desc' },
      take: 1000,
    });
    const unicos = (campo: 'repuesto' | 'taller' | 'proveedor') => {
      const m = new Map<string, string>();
      for (const f of filas) {
        const t = f[campo]?.trim();
        if (t && !m.has(claveNombre(t))) m.set(claveNombre(t), t);
      }
      return [...m.values()].sort((a, b) => a.localeCompare(b, 'es'));
    };
    return { repuestos: unicos('repuesto'), talleres: unicos('taller'), proveedores: unicos('proveedor') };
  }

  /** Cuánto duran las piezas en esta flota frente a lo normal, en palabras del propietario. */
  async duracion(empresaId: number) {
    const aCientos = (n: number) => Math.round(n / 100) * 100;
    return (await this.modelo(empresaId)).map((p) => ({
      piezaId: p.piezaId,
      nombre: p.nombre,
      sistema: p.sistema,
      revisarKm: aCientos(p.km70),
      normalKm: aCientos(p.km70Base),
      cambios: p.observaciones,
      fallas: p.fallas,
    }));
  }

  /** Vista técnica del equipo: parámetros y vidas de cada pieza. No se muestra a los clientes. */
  async modelo(empresaId: number) {
    const piezas = await this.prisma.pieza.findMany({ orderBy: { id: 'asc' } });
    const [ajustes, obs] = await Promise.all([
      this.riesgo.ajustes(empresaId),
      this.riesgo.observaciones(empresaId, piezas),
    ]);
    // El riesgo de un sistema sale de sus partes, así que solo se muestran las partes
    const sistemas = new Map(piezas.map((p) => [p.id, p]));
    const conPartes = new Set(piezas.map((p) => p.sistemaPadreId));
    return piezas.filter((p) => !conPartes.has(p.id)).sort((a, b) => (a.sistemaPadreId ?? a.id) - (b.sistemaPadreId ?? b.id)).map((p) => {
      const a = ajustes.get(p.id)!;
      const vidas = obs.get(p.id) ?? [];
      return {
        piezaId: p.id,
        clave: p.clave,
        nombre: p.nombre,
        sistema: p.sistemaPadreId ? sistemas.get(p.sistemaPadreId)?.nombre ?? null : null,
        beta: p.beta,
        ...a,
        km70Base: Math.round(kmParaRiesgo(UMBRAL_CRITICO, p.beta, a.etaBase)),
        km70: Math.round(kmParaRiesgo(UMBRAL_CRITICO, p.beta, a.eta)),
        vidaPromedio: vidas.length ? Math.round(vidas.reduce((s, v) => s + v.km, 0) / vidas.length) : null,
        vidas,
        sintoma: p.sintoma,
        pSintomaFalla: p.pSintomaFalla,
        pSintomaSinFalla: p.pSintomaSinFalla,
      };
    });
  }
}
