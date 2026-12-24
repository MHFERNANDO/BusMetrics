import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { aFecha, hoyEc, sumarDias } from '../hojas/fechas';
import { PrismaService } from '../prisma/prisma.service';
import { Estado } from '../riesgo/riesgo';
import { RiesgoService, SaludBus } from '../riesgo/riesgo.service';
import { AvisosService } from './avisos.service';

const CADA_MS = 10 * 60_000;
/** Los recordatorios del día siguiente salen entre las 19:00 y las 21:59, hora de Ecuador. */
const HORA_INICIO = 19;
const HORA_FIN = 22;
const GRAVEDAD: Record<Estado, number> = { OPTIMO: 0, PREVENTIVO: 1, CRITICO: 2 };

const pct = (r: number) => `${Math.round(r * 100)} %`;

/** "BUS-01", "BUS-01 y BUS-02", "BUS-01, BUS-02 y 3 más" */
export function enLista(codigos: string[]) {
  if (codigos.length <= 1) return codigos[0] ?? '';
  if (codigos.length <= 3) return `${codigos.slice(0, -1).join(', ')} y ${codigos[codigos.length - 1]}`;
  return `${codigos.slice(0, 2).join(', ')} y ${codigos.length - 2} más`;
}

/** Revisa los buses cada cierto tiempo y avisa solo cuando algo empeora. */
@Injectable()
export class VigilanteService implements OnModuleInit, OnModuleDestroy {
  private log = new Logger('Vigilante');
  private reloj?: ReturnType<typeof setInterval>;
  private ocupado = false;

  constructor(private prisma: PrismaService, private riesgo: RiesgoService, private avisos: AvisosService) {}

  onModuleInit() {
    this.reloj = setInterval(() => this.ronda(), CADA_MS);
    setTimeout(() => this.ronda(), 15_000).unref();
  }

  onModuleDestroy() {
    clearInterval(this.reloj);
  }

  async ronda(ahora = new Date()) {
    if (this.ocupado) return;
    this.ocupado = true;
    try {
      for (const { id } of await this.prisma.empresa.findMany({ select: { id: true } })) {
        for (const bus of await this.riesgo.flota(id)) await this.revisarBus(id, bus);
      }
      const hora = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Guayaquil', hour: '2-digit', hourCycle: 'h23' }).format(ahora));
      if (hora >= HORA_INICIO && hora < HORA_FIN) await this.recordarManana();
    } catch (e) {
      this.log.error((e as Error).message);
    } finally {
      this.ocupado = false;
    }
  }

  /** Avisa si el bus empeoró desde la última vez. Si mejoró (se hizo el mantenimiento), solo lo anota. */
  async revisarBus(empresaId: number, bus: SaludBus) {
    const { estadoAvisado } = await this.prisma.bus.findUniqueOrThrow({ where: { id: bus.id }, select: { estadoAvisado: true } });
    if (estadoAvisado === bus.estado) return;
    // Solo una revisión se queda con el cambio, aunque coincidan dos a la vez
    const { count } = await this.prisma.bus.updateMany({
      where: { id: bus.id, estadoAvisado },
      data: { estadoAvisado: bus.estado },
    });
    if (!count || GRAVEDAD[bus.estado] <= GRAVEDAD[estadoAvisado]) return;
    const peor = [...bus.piezas].sort((a, b) => b.riesgo - a.riesgo)[0];
    const pieza = `${peor.nombre}: ${pct(peor.riesgo)} de riesgo.`;
    await this.avisos.notificarPropietarios(empresaId, {
      tipo: 'ESTADO_BUS',
      ruta: `/panel/buses/${bus.id}`,
      ...(bus.estado === 'CRITICO'
        ? { titulo: `Mande el ${bus.codigo} al taller`, cuerpo: `${pieza} Revíselo antes del próximo turno.` }
        : { titulo: `${bus.codigo}: programe una revisión`, cuerpo: `${pieza} Todavía puede circular.` }),
    });
  }

  /** Por la noche: a cada conductor su turno de mañana, y al propietario los buses que no tienen hoja. */
  async recordarManana() {
    const manana = sumarDias(hoyEc(), 1);
    const hojas = await this.prisma.hojaRuta.findMany({
      where: { fecha: aFecha(manana), bus: { activo: true } },
      include: { bus: { select: { codigo: true, choferPlantaId: true } } },
    });
    for (const h of hojas) {
      const choferId = h.choferId ?? h.bus.choferPlantaId;
      if (!choferId || h.descansa) continue;
      const vueltas = h.vueltas as string[][];
      const sale = vueltas[0]?.find((x) => x);
      await this.avisos.notificar([choferId], {
        tipo: 'TURNO',
        titulo: `Mañana maneja el ${h.bus.codigo}`,
        cuerpo: `${h.ruta}${sale ? `. Primera salida: ${sale}` : ''}.`,
        ruta: '/bus',
        clave: `turno:${h.id}:${manana}`,
      });
    }

    // Solo a quien usa las hojas: algún bus suyo tuvo turno cargado en las últimas dos semanas
    const conHoja = new Set(hojas.map((h) => h.busId));
    const usados = await this.prisma.bus.findMany({
      where: { activo: true, hojasRuta: { some: { fecha: { gte: aFecha(sumarDias(manana, -14)), lt: aFecha(manana) } } } },
      select: { id: true, codigo: true, empresaId: true },
      orderBy: { codigo: 'asc' },
    });
    const faltan = new Map<number, string[]>();
    for (const b of usados) if (!conHoja.has(b.id)) faltan.set(b.empresaId, [...(faltan.get(b.empresaId) ?? []), b.codigo]);
    for (const [empresaId, codigos] of faltan) {
      await this.avisos.notificarPropietarios(empresaId, {
        tipo: 'TURNO',
        titulo: 'Falta cargar turnos para mañana',
        cuerpo: `${enLista(codigos)} no ${codigos.length === 1 ? 'tiene' : 'tienen'} hoja. Sin ella, el conductor no puede empezar.`,
        ruta: '/panel/turnos',
        clave: `sin-turno:${manana}`,
      });
    }
  }
}
