import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { aFecha, hoyEc } from '../hojas/fechas';
import { Sintoma } from '@prisma/client';
import { AvisosService } from '../avisos/avisos.service';
import { VigilanteService } from '../avisos/vigilante.service';
import { RiesgoService } from '../riesgo/riesgo.service';
import { PrismaService } from '../prisma/prisma.service';
import { UsuarioSesion } from '../common/decoradores';
import { FinalizarTurnoDto, ReporteDto, SumarKmDto } from './chofer.dto';

/** Un bus urbano no recorre más que esto en un turno; sirve para detectar lecturas mal escritas. */
const KM_MAX_TURNO = 600;

const REPORTE_TEXTO: Record<Sintoma, string> = {
  VIBRACION_FRENOS: 'vibra al frenar',
  FUGA_AIRE: 'fuga o ruido de aire',
  FALLA_PUERTA: 'falla la puerta',
  TODO_NORMAL: 'todo normal',
};

const conBus = {
  bus: { select: { id: true, codigo: true, linea: true, kmTotal: true } },
  hojaRuta: { select: { id: true, fecha: true, ruta: true, paradas: true, vueltas: true, nota: true } },
  marcas: { orderBy: { vuelta: 'asc' as const } },
};

/** Minutos de una hora H:MM, o null. */
function minutos(hora: string | undefined) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hora ?? '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** Diferencia en minutos entre la salida real y la hora programada de ese día (hora de Ecuador). */
export function retrasoMinutos(fechaHoja: Date, horaProgramada: string | undefined, salida: Date): number | null {
  const prog = minutos(horaProgramada);
  if (prog == null) return null;
  // La fecha de la hoja es medianoche UTC del día; en Ecuador (UTC-5) esa medianoche son las 05:00 UTC
  const programada = fechaHoja.getTime() + (prog + 5 * 60) * 60_000;
  return Math.round((salida.getTime() - programada) / 60_000);
}

@Injectable()
export class ChoferService {
  constructor(
    private prisma: PrismaService,
    private riesgo: RiesgoService,
    private avisos: AvisosService,
    private vigilante: VigilanteService,
  ) {}

  buses(u: UsuarioSesion) {
    return this.prisma.bus.findMany({
      where: { empresaId: u.empresaId, activo: true },
      select: { id: true, codigo: true, linea: true, placa: true },
      orderBy: { codigo: 'asc' },
    });
  }

  turnoActivo(u: UsuarioSesion) {
    return this.prisma.turno.findFirst({ where: { choferId: u.id, fin: null }, include: conBus });
  }

  private async turnoAbierto(u: UsuarioSesion, turnoId?: number) {
    const turno = await this.prisma.turno.findFirst({
      where: { choferId: u.id, fin: null, ...(turnoId ? { id: turnoId } : {}) },
    });
    if (!turno) throw new NotFoundException('No tiene un turno abierto. Elija su bus para empezar.');
    return turno;
  }

  /** Turno de la cooperativa que el chofer tiene hoy en ese bus (suyo o como chofer de planta). */
  private hojaDeHoy(u: UsuarioSesion, busId: number) {
    return this.prisma.hojaRuta.findFirst({
      where: {
        busId,
        fecha: aFecha(hoyEc()),
        descansa: false,
        OR: [{ choferId: u.id }, { choferId: null, bus: { choferPlantaId: u.id } }],
      },
    });
  }

  async iniciarTurno(u: UsuarioSesion, busId: number) {
    const bus = await this.prisma.bus.findFirst({ where: { id: busId, empresaId: u.empresaId, activo: true } });
    if (!bus) throw new BadRequestException('Ese bus no está disponible');
    // Solo se maneja con un turno asignado por la cooperativa para hoy
    const hoja = await this.hojaDeHoy(u, busId);
    if (!hoja) {
      throw new BadRequestException(
        `Hoy no tiene un turno asignado en el bus ${bus.codigo}. Pida al propietario que cargue la hoja de turnos de hoy.`,
      );
    }
    return this.prisma.$transaction(async (tx) => {
      // Un chofer solo puede tener un turno abierto
      await tx.turno.updateMany({ where: { choferId: u.id, fin: null }, data: { fin: new Date() } });
      return tx.turno.create({
        data: { choferId: u.id, busId, odometroInicio: bus.kmTotal, hojaRutaId: hoja.id },
        include: conBus,
      });
    });
  }

  /** Guarda el momento en que el chofer sale en una vuelta. Si ya estaba marcada, devuelve la marca anterior. */
  async marcarVuelta(u: UsuarioSesion, turnoId: number, vuelta: number) {
    const turno = await this.turnoAbierto(u, turnoId);
    if (!turno.hojaRutaId) throw new BadRequestException('Este turno no tiene hoja de la cooperativa');
    const hoja = await this.prisma.hojaRuta.findUniqueOrThrow({ where: { id: turno.hojaRutaId } });
    const vueltas = hoja.vueltas as string[][];
    if (vuelta < 1 || vuelta > vueltas.length) throw new BadRequestException('Esa vuelta no está en la hoja de hoy');

    const existente = await this.prisma.marcaVuelta.findUnique({ where: { turnoId_vuelta: { turnoId, vuelta } } });
    if (existente) return existente;
    const salida = new Date();
    const programada = vueltas[vuelta - 1].find((h) => h);
    return this.prisma.marcaVuelta.create({
      data: { turnoId, vuelta, salida, retrasoMin: retrasoMinutos(hoja.fecha, programada, salida) },
    });
  }

  async sumarKm(u: UsuarioSesion, turnoId: number, dto: SumarKmDto) {
    const turno = await this.turnoAbierto(u, turnoId);
    const [, t] = await this.prisma.$transaction([
      this.prisma.registroKm.create({ data: { turnoId, km: dto.km, lat: dto.lat, lng: dto.lng } }),
      this.prisma.turno.update({ where: { id: turnoId }, data: { kmRecorridos: { increment: dto.km } } }),
      this.prisma.bus.update({ where: { id: turno.busId }, data: { kmTotal: { increment: dto.km } } }),
    ]);
    return { kmTurno: t.kmRecorridos };
  }

  async finalizarTurno(u: UsuarioSesion, turnoId: number, dto: FinalizarTurnoDto) {
    const turno = await this.turnoAbierto(u, turnoId);
    const bus = await this.prisma.bus.findUniqueOrThrow({ where: { id: turno.busId } });

    const odometroInicio = turno.odometroInicio ?? Math.max(0, bus.kmTotal - turno.kmRecorridos);
    let kmDiferencia: number | null = null;
    let nuevoKmTotal = bus.kmTotal;

    if (dto.odometroFin != null && Number.isFinite(dto.odometroFin)) {
      const kmReal = dto.odometroFin - odometroInicio;
      if (kmReal < 0) {
        throw new BadRequestException(
          `El odómetro final (${dto.odometroFin}) es menor que el del inicio del turno (${odometroInicio}).`,
        );
      }
      // Un error de tipeo (un cero de más) dispararía el riesgo de todas las piezas
      if (kmReal > KM_MAX_TURNO) {
        throw new BadRequestException(
          `El odómetro indica ${Math.round(kmReal)} km en un solo turno. Revise la lectura del tablero.`,
        );
      }
      kmDiferencia = Number((kmReal - turno.kmRecorridos).toFixed(2));
      // El tablero manda: corrige el total aunque el GPS haya contado de más o de menos
      nuevoKmTotal = dto.odometroFin;
    }

    const cerrado = await this.prisma.$transaction(async (tx) => {
      const turnoCerrado = await tx.turno.update({
        where: { id: turnoId },
        data: {
          fin: new Date(),
          odometroInicio,
          odometroFin: dto.odometroFin ?? null,
          kmDiferencia,
        },
      });

      if (nuevoKmTotal !== bus.kmTotal) {
        await tx.bus.update({
          where: { id: turno.busId },
          data: { kmTotal: nuevoKmTotal },
        });
      }

      return turnoCerrado;
    });
    // Los km del turno pudieron cambiar el estado del bus. No se hace esperar al conductor.
    void this.salud(turno.busId)
      .then((s) => this.vigilante.revisarBus(u.empresaId, s))
      .catch(() => {});
    return cerrado;
  }

  async reportar(u: UsuarioSesion, dto: ReporteDto) {
    const turno = await this.turnoAbierto(u);
    const bus = await this.prisma.bus.findUniqueOrThrow({ where: { id: turno.busId } });
    const reporte = await this.prisma.reporte.create({
      data: { busId: bus.id, choferId: u.id, turnoId: turno.id, sintoma: dto.sintoma, kmBus: bus.kmTotal },
    });
    if (dto.sintoma !== 'TODO_NORMAL') void this.avisarReporte(u, reporte.id, bus.id, dto.sintoma).catch(() => {});
    return reporte;
  }

  private async salud(busId: number) {
    return this.riesgo.salud(await this.prisma.bus.findUniqueOrThrow({ where: { id: busId }, include: RiesgoService.include }));
  }

  /** Un solo aviso por reporte, con el riesgo ya actualizado. */
  private async avisarReporte(u: UsuarioSesion, reporteId: number, busId: number, sintoma: Sintoma) {
    // Si el conductor toca el botón varias veces, se avisa una sola vez por hora
    const repetido = await this.prisma.reporte.count({
      where: { busId, sintoma, atendido: false, id: { lt: reporteId }, fecha: { gte: new Date(Date.now() - 3_600_000) } },
    });
    if (repetido) return;
    const s = await this.salud(busId);
    const critico = s.estado === 'CRITICO';
    // Este aviso ya cuenta el cambio de estado; se anota para que el vigilante no lo repita
    await this.prisma.bus.update({ where: { id: busId }, data: { estadoAvisado: s.estado } });
    await this.avisos.notificarPropietarios(u.empresaId, {
      tipo: 'REPORTE',
      titulo: `${s.codigo}: ${REPORTE_TEXTO[sintoma]}`,
      cuerpo: `Lo reportó ${u.nombre}. ${critico ? 'Revíselo antes del próximo turno' : 'Mírelo en cuanto pueda'}: riesgo del ${Math.round(s.riesgoMax * 100)} %.`,
      ruta: `/panel/buses/${busId}`,
    });
  }
}
