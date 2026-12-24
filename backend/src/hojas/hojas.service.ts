import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { HojaRuta, Prisma } from '@prisma/client';
import { UsuarioSesion } from '../common/decoradores';
import { AvisosService } from '../avisos/avisos.service';
import { PrismaService } from '../prisma/prisma.service';
import { aFecha, aTexto, FORMATO_DIA, hoyEc, sumarDias } from './fechas';
import { GuardarHojasDto, HojaDto } from './hojas.dto';
import { HojaLeida, LectorFotoService } from './lector-foto.service';

const HORA = /^([01]?\d|2[0-3]):[0-5]\d$/;

/** Deja una hora como H:MM o vacía si no es válida. */
function limpiarHora(h: unknown): string {
  const t = String(h ?? '').trim().replace('.', ':');
  return HORA.test(t) ? t.replace(/^0(\d):/, '$1:') : '';
}

/** Ajusta las vueltas al número de paradas y descarta filas vacías. */
function limpiarVueltas(paradas: string[], vueltas: unknown): string[][] {
  if (!Array.isArray(vueltas)) return [];
  return vueltas
    .filter(Array.isArray)
    .map((v: unknown[]) => paradas.map((_, i) => limpiarHora(v[i])))
    .filter((v) => v.some((h) => h !== ''))
    .slice(0, 40);
}

function limpiarHoja<T extends HojaDto | HojaLeida>(h: T) {
  const paradas = (h.paradas ?? []).map((p) => String(p).trim()).filter(Boolean).slice(0, 20);
  const descansa = Boolean(h.descansa);
  return {
    ...h,
    ruta: String(h.ruta ?? '').trim().slice(0, 120),
    descansa,
    paradas: descansa ? [] : paradas,
    vueltas: descansa ? [] : limpiarVueltas(paradas, h.vueltas),
    nota: h.nota?.trim().slice(0, 200) || undefined,
  };
}

function vista(h: HojaRuta) {
  return { ...h, fecha: aTexto(h.fecha), vueltas: h.vueltas as string[][] };
}

@Injectable()
export class HojasService {
  constructor(private prisma: PrismaService, private lector: LectorFotoService, private avisos?: AvisosService) {}

  private async busDeEmpresa(empresaId: number, busId: number) {
    const bus = await this.prisma.bus.findFirst({ where: { id: busId, empresaId } });
    if (!bus) throw new NotFoundException('No encontramos ese bus');
    return bus;
  }

  private async validarChofer(empresaId: number, choferId: number | null | undefined) {
    if (choferId == null) return;
    const c = await this.prisma.usuario.findFirst({ where: { id: choferId, empresaId, rol: 'CHOFER' } });
    if (!c) throw new BadRequestException('Ese chofer no pertenece a su empresa');
  }

  // ---------- Propietario ----------

  async semana(empresaId: number, busId: number, desde?: string, dias = 7) {
    const bus = await this.busDeEmpresa(empresaId, busId);
    const inicio = desde && FORMATO_DIA.test(desde) ? desde : hoyEc();
    const n = Math.min(Math.max(dias, 1), 31);
    const hojas = await this.prisma.hojaRuta.findMany({
      where: { busId, fecha: { gte: aFecha(inicio), lt: aFecha(sumarDias(inicio, n)) } },
      orderBy: { fecha: 'asc' },
    });
    return {
      bus: { id: bus.id, codigo: bus.codigo, linea: bus.linea, choferPlantaId: bus.choferPlantaId },
      desde: inicio,
      dias: n,
      hojas: hojas.map(vista),
    };
  }

  async guardar(empresaId: number, dto: GuardarHojasDto) {
    await this.busDeEmpresa(empresaId, dto.busId);
    const fechas = new Set<string>();
    for (const h of dto.hojas) {
      if (fechas.has(h.fecha)) throw new BadRequestException(`El día ${h.fecha} está repetido`);
      fechas.add(h.fecha);
      if (!h.descansa && !h.ruta.trim()) throw new BadRequestException(`Escriba la ruta del día ${h.fecha}`);
      await this.validarChofer(empresaId, h.choferId);
    }

    const guardadas = await this.prisma.$transaction(
      dto.hojas.map((original) => {
        const h = limpiarHoja(original);
        const datos = {
          ruta: h.ruta || 'Descanso',
          descansa: h.descansa,
          paradas: h.paradas,
          vueltas: h.vueltas as Prisma.InputJsonValue,
          nota: h.nota ?? null,
        };
        return this.prisma.hojaRuta.upsert({
          where: { busId_fecha: { busId: dto.busId, fecha: aFecha(h.fecha) } },
          create: { ...datos, busId: dto.busId, fecha: aFecha(h.fecha), choferId: original.choferId ?? null },
          // Si no se envía choferId se respeta el que el propietario ya había puesto ese día
          update: { ...datos, ...(original.choferId !== undefined ? { choferId: original.choferId } : {}) },
        });
      }),
    );
    return guardadas.map(vista);
  }

  async asignarChofer(empresaId: number, hojaId: number, choferId: number | null) {
    const hoja = await this.prisma.hojaRuta.findFirst({ where: { id: hojaId, bus: { empresaId } }, include: { bus: true } });
    if (!hoja) throw new NotFoundException('No encontramos ese turno');
    await this.validarChofer(empresaId, choferId);
    const { bus, ...antes } = hoja;
    const nueva = await this.prisma.hojaRuta.update({ where: { id: hojaId }, data: { choferId } });
    const dia = aTexto(nueva.fecha);
    // Le avisa al conductor que recibe el turno, si el día no pasó
    if (choferId && choferId !== antes.choferId && dia >= hoyEc() && !nueva.descansa) {
      const cuando = dia === hoyEc() ? 'hoy' : dia === sumarDias(hoyEc(), 1) ? 'mañana'
        : `el ${new Intl.DateTimeFormat('es-EC', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(nueva.fecha)}`;
      void this.avisos?.notificar([choferId], {
        tipo: 'TURNO', titulo: `Le asignaron el ${bus.codigo} para ${cuando}`, cuerpo: `Ruta: ${nueva.ruta}.`, ruta: '/bus',
      });
    }
    return vista(nueva);
  }

  async eliminar(empresaId: number, hojaId: number) {
    const r = await this.prisma.hojaRuta.deleteMany({ where: { id: hojaId, bus: { empresaId } } });
    if (!r.count) throw new NotFoundException('No encontramos ese turno');
    return { ok: true };
  }

  async choferPlanta(empresaId: number, busId: number, choferId: number | null) {
    await this.busDeEmpresa(empresaId, busId);
    await this.validarChofer(empresaId, choferId);
    const bus = await this.prisma.bus.update({ where: { id: busId }, data: { choferPlantaId: choferId } });
    return { id: bus.id, choferPlantaId: bus.choferPlantaId };
  }

  /** Lee la foto y devuelve las hojas para que el propietario las revise antes de guardar. */
  async leerFoto(imagen: string, tipo: string) {
    const r = await this.lector.leer(imagen.replace(/^data:[^,]+,/, ''), tipo);
    const hojas = r.hojas
      .filter((h) => FORMATO_DIA.test(String(h.fecha)))
      .map((h) => limpiarHoja(h))
      .sort((a, b) => a.fecha.localeCompare(b.fecha));
    return { codigoBus: r.codigoBus, hojas };
  }

  // ---------- Chofer ----------

  /** Turnos del chofer desde hoy: los asignados a él y los de los buses donde es chofer de planta. */
  async misTurnos(u: UsuarioSesion, dias = 7) {
    const hoy = hoyEc();
    const n = Math.min(Math.max(dias, 1), 14);
    const hojas = await this.prisma.hojaRuta.findMany({
      where: {
        fecha: { gte: aFecha(hoy), lt: aFecha(sumarDias(hoy, n)) },
        bus: { empresaId: u.empresaId, activo: true },
        OR: [{ choferId: u.id }, { choferId: null, bus: { choferPlantaId: u.id } }],
      },
      include: { bus: { select: { id: true, codigo: true, linea: true } } },
      orderBy: [{ fecha: 'asc' }, { busId: 'asc' }],
    });
    return { hoy, dias: n, turnos: hojas.map((h) => ({ ...vista(h), esPlanta: h.choferId == null })) };
  }
}
