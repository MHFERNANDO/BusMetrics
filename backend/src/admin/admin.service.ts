import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthService } from '../auth/auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { PlanService } from '../plan/plan.service';
import { partesPrincipales, RiesgoService, saludVisible } from '../riesgo/riesgo.service';
import {
  AjustarPiezaDto, CrearBusDto, CrearChoferDto, CrearMantenimientoDto, EditarBusDto, EditarChoferDto,
} from './admin.dto';

@Injectable()
export class AdminService {
  constructor(private prisma: PrismaService, private riesgo: RiesgoService, private plan: PlanService) {}

  // ---------- Flota ----------

  async resumenFlota(empresaId: number) {
    const buses = (await this.riesgo.flota(empresaId)).map(saludVisible);
    return {
      totalBuses: buses.length,
      criticos: buses.filter((b) => b.estado === 'CRITICO').length,
      preventivos: buses.filter((b) => b.estado === 'PREVENTIVO').length,
      kmTotal: buses.reduce((s, b) => s + b.kmTotal, 0),
      buses,
    };
  }

  private async busDeEmpresa(empresaId: number, busId: number) {
    const bus = await this.prisma.bus.findFirst({ where: { id: busId, empresaId } });
    if (!bus) throw new NotFoundException('No encontramos ese bus');
    return bus;
  }

  async detalleBus(empresaId: number, busId: number) {
    await this.busDeEmpresa(empresaId, busId);
    const bus = await this.prisma.bus.findUniqueOrThrow({ where: { id: busId }, include: RiesgoService.include });
    const [reportes, mantenimientos, turnos] = await Promise.all([
      this.prisma.reporte.findMany({
        where: { busId }, orderBy: { fecha: 'desc' }, take: 30,
        include: { chofer: { select: { nombre: true } } },
      }),
      this.prisma.mantenimiento.findMany({
        where: { busId }, orderBy: { fecha: 'desc' }, take: 200,
        include: { pieza: { select: { nombre: true } }, registradoPor: { select: { nombre: true } } },
      }),
      this.prisma.turno.findMany({
        where: { busId }, orderBy: { inicio: 'desc' }, take: 15,
        include: {
          chofer: { select: { nombre: true } },
          hojaRuta: { select: { ruta: true, vueltas: true } },
          marcas: { orderBy: { vuelta: 'asc' } },
        },
      }),
    ]);
    return { ...saludVisible(await this.riesgo.salud(bus)), activo: bus.activo, reportes, mantenimientos, turnos };
  }

  async crearBus(empresaId: number, dto: CrearBusDto) {
    await this.plan.verificarCupo(empresaId);
    const kmTotal = dto.kmTotal ?? 0;
    const piezas = await this.prisma.pieza.findMany();
    const inicial = new Map((dto.piezas ?? []).map((p) => [p.piezaId, p.kmDesdeCambio]));
    try {
      return await this.prisma.bus.create({
        data: {
          empresaId, codigo: dto.codigo.trim().toUpperCase(), placa: dto.placa?.trim().toUpperCase(),
          linea: dto.linea?.trim(), kmTotal,
          piezas: {
            create: piezas.map((p) => ({
              piezaId: p.id,
              // Si no sabemos desde cuándo, asumimos que la pieza se cambió hoy
              // (una parte sin dato propio toma el de su sistema)
              kmAlCambio: kmTotal - Math.min(kmTotal, inicial.get(p.id) ?? inicial.get(p.sistemaPadreId ?? 0) ?? 0),
            })),
          },
        },
      });
    } catch (e) {
      throw this.duplicado(e, 'Ya existe un bus con ese código');
    }
  }

  async editarBus(empresaId: number, busId: number, dto: EditarBusDto) {
    const actual = await this.busDeEmpresa(empresaId, busId);
    // Volver a activar un bus ocupa un cupo del plan
    if (dto.activo === true && !actual.activo) await this.plan.verificarCupo(empresaId);
    const { kmTotal, ...datos } = dto;
    try {
      return await this.prisma.$transaction(async (tx) => {
        const delta = kmTotal == null ? 0 : kmTotal - actual.kmTotal;
        if (delta !== 0) {
          // Es una corrección de la lectura, no km recorridos: todo el bus se mueve a la nueva escala
          // y cada pieza conserva los km que lleva de uso.
          const mover = { increment: delta };
          await tx.busPieza.updateMany({ where: { busId }, data: { kmAlCambio: mover } });
          await tx.reporte.updateMany({ where: { busId }, data: { kmBus: mover } });
          await tx.mantenimiento.updateMany({ where: { busId }, data: { kmBus: mover } });
          await tx.turno.updateMany({ where: { busId, fin: null }, data: { odometroInicio: mover } });
        }
        return tx.bus.update({
          where: { id: busId },
          data: {
            ...datos, codigo: dto.codigo?.trim().toUpperCase(), placa: dto.placa?.trim().toUpperCase(),
            ...(delta !== 0 ? { kmTotal: { increment: delta } } : {}),
          },
        });
      });
    } catch (e) {
      throw this.duplicado(e, 'Ya existe un bus con ese código');
    }
  }

  /** Corrige desde cuántos km lleva puesta una pieza (por ejemplo, al dar de alta un bus usado). */
  async ajustarPieza(empresaId: number, busId: number, piezaId: number, dto: AjustarPiezaDto) {
    const bus = await this.busDeEmpresa(empresaId, busId);
    // Si es un sistema, se corrigen también todas sus partes
    const r = await this.prisma.busPieza.updateMany({
      where: { busId, pieza: { OR: [{ id: piezaId }, { sistemaPadreId: piezaId }] } },
      data: { kmAlCambio: bus.kmTotal - Math.min(bus.kmTotal, dto.kmDesdeCambio) },
    });
    if (!r.count) throw new NotFoundException('No encontramos esa pieza en el bus');
    return { ok: true };
  }

  piezas() {
    return this.prisma.pieza.findMany({
      select: { id: true, nombre: true, sistemaPadreId: true },
      orderBy: { id: 'asc' },
    });
  }

  // ---------- Choferes ----------

  choferes(empresaId: number) {
    return this.prisma.usuario.findMany({
      where: { empresaId, rol: 'CHOFER' },
      select: { id: true, nombre: true, email: true, activo: true, creadoEn: true },
      orderBy: { nombre: 'asc' },
    });
  }

  async crearChofer(empresaId: number, dto: CrearChoferDto) {
    try {
      const u = await this.prisma.usuario.create({
        data: {
          empresaId, rol: 'CHOFER', nombre: dto.nombre.trim(), email: dto.email.toLowerCase().trim(),
          passwordHash: await AuthService.hash(dto.password),
        },
      });
      return { id: u.id, nombre: u.nombre, email: u.email, activo: u.activo };
    } catch (e) {
      throw this.duplicado(e, 'Ese correo ya está registrado');
    }
  }

  async editarChofer(empresaId: number, id: number, dto: EditarChoferDto) {
    const chofer = await this.prisma.usuario.findFirst({ where: { id, empresaId, rol: 'CHOFER' } });
    if (!chofer) throw new NotFoundException('No encontramos ese chofer');
    const u = await this.prisma.usuario.update({
      where: { id },
      data: {
        nombre: dto.nombre?.trim(), activo: dto.activo,
        passwordHash: dto.password ? await AuthService.hash(dto.password) : undefined,
      },
    });
    return { id: u.id, nombre: u.nombre, email: u.email, activo: u.activo };
  }

  // ---------- Reportes ----------

  reportes(empresaId: number, soloPendientes: boolean) {
    return this.prisma.reporte.findMany({
      where: { bus: { empresaId }, ...(soloPendientes ? { atendido: false, sintoma: { not: 'TODO_NORMAL' } } : {}) },
      include: { bus: { select: { codigo: true } }, chofer: { select: { nombre: true } } },
      orderBy: { fecha: 'desc' },
      take: 100,
    });
  }

  async atenderReporte(empresaId: number, id: number) {
    const r = await this.prisma.reporte.findFirst({ where: { id, bus: { empresaId } } });
    if (!r) throw new NotFoundException('No encontramos ese reporte');
    return this.prisma.reporte.update({ where: { id }, data: { atendido: true } });
  }

  // ---------- Mantenimientos ----------

  async crearMantenimiento(empresaId: number, usuarioId: number, dto: CrearMantenimientoDto) {
    const bus = await this.busDeEmpresa(empresaId, dto.busId);
    const pieza = dto.piezaId ? await this.prisma.pieza.findUnique({ where: { id: dto.piezaId } }) : null;
    if (dto.piezaId && !pieza) throw new BadRequestException('Esa pieza no existe');
    // Cuántos km duró la pieza que se está cambiando: es el dato con el que aprende el modelo
    const partes = pieza ? await this.prisma.pieza.findMany({ where: { sistemaPadreId: pieza.id } }) : [];
    // En un sistema completo, lo que duró es lo que duró su parte principal
    const medida = pieza ? partesPrincipales(partes, pieza.id)[0] ?? pieza : null;
    const actual = medida
      ? await this.prisma.busPieza.findUnique({ where: { busId_piezaId: { busId: bus.id, piezaId: medida.id } } })
      : null;
    const kmPieza = actual ? Math.max(0, bus.kmTotal - actual.kmAlCambio) : null;

    return this.prisma.$transaction(async (tx) => {
      const m = await tx.mantenimiento.create({
        data: {
          busId: bus.id, piezaId: pieza?.id, tipo: dto.tipo, descripcion: dto.descripcion.trim(),
          repuesto: dto.repuesto?.trim() || null, taller: dto.taller?.trim() || null, proveedor: dto.proveedor?.trim() || null,
          costo: dto.costo, kmBus: bus.kmTotal, kmPieza, registradoPorId: usuarioId,
        },
      });
      if (pieza) {
        // Pieza nueva: su contador de desgaste vuelve a cero. Si es un sistema, el de todas sus partes.
        for (const piezaId of [pieza.id, ...partes.map((p) => p.id)]) {
          await tx.busPieza.upsert({
            where: { busId_piezaId: { busId: bus.id, piezaId } },
            update: { kmAlCambio: bus.kmTotal },
            create: { busId: bus.id, piezaId, kmAlCambio: bus.kmTotal },
          });
        }
        if (pieza.sintoma) {
          await tx.reporte.updateMany({
            where: { busId: bus.id, sintoma: pieza.sintoma, atendido: false },
            data: { atendido: true },
          });
        }
      }
      return m;
    });
  }

  private duplicado(e: unknown, mensaje: string) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return new ConflictException(mensaje);
    return e;
  }
}
