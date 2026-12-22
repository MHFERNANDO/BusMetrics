import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthService } from '../auth/auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { PlanService } from '../plan/plan.service';
import { RiesgoService } from '../riesgo/riesgo.service';
import {
  AjustarPiezaDto, CrearBusDto, CrearChoferDto, CrearMantenimientoDto, EditarBusDto, EditarChoferDto,
} from './admin.dto';

@Injectable()
export class AdminService {
  constructor(private prisma: PrismaService, private riesgo: RiesgoService, private plan: PlanService) {}

  // ---------- Flota ----------

  async resumenFlota(empresaId: number) {
    const buses = await this.riesgo.flota(empresaId);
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
    return { ...(await this.riesgo.salud(bus)), activo: bus.activo, reportes, mantenimientos, turnos };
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
              kmAlCambio: kmTotal - Math.min(kmTotal, inicial.get(p.id) ?? 0),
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
    try {
      return await this.prisma.bus.update({
        where: { id: busId },
        data: { ...dto, codigo: dto.codigo?.trim().toUpperCase(), placa: dto.placa?.trim().toUpperCase() },
      });
    } catch (e) {
      throw this.duplicado(e, 'Ya existe un bus con ese código');
    }
  }

  /** Corrige desde cuántos km lleva puesta una pieza (por ejemplo, al dar de alta un bus usado). */
  async ajustarPieza(empresaId: number, busId: number, piezaId: number, dto: AjustarPiezaDto) {
    const bus = await this.busDeEmpresa(empresaId, busId);
    return this.prisma.busPieza.update({
      where: { busId_piezaId: { busId, piezaId } },
      data: { kmAlCambio: bus.kmTotal - Math.min(bus.kmTotal, dto.kmDesdeCambio) },
    });
  }

  piezas() {
    return this.prisma.pieza.findMany({ orderBy: { id: 'asc' } });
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
    const actual = pieza
      ? await this.prisma.busPieza.findUnique({ where: { busId_piezaId: { busId: bus.id, piezaId: pieza.id } } })
      : null;
    const kmPieza = actual ? Math.max(0, bus.kmTotal - actual.kmAlCambio) : null;

    return this.prisma.$transaction(async (tx) => {
      const m = await tx.mantenimiento.create({
        data: {
          busId: bus.id, piezaId: pieza?.id, tipo: dto.tipo, descripcion: dto.descripcion.trim(),
          repuesto: dto.repuesto?.trim(), costo: dto.costo, kmBus: bus.kmTotal, kmPieza, registradoPorId: usuarioId,
        },
      });
      if (pieza) {
        // Pieza nueva: su contador de desgaste vuelve a cero
        await tx.busPieza.upsert({
          where: { busId_piezaId: { busId: bus.id, piezaId: pieza.id } },
          update: { kmAlCambio: bus.kmTotal },
          create: { busId: bus.id, piezaId: pieza.id, kmAlCambio: bus.kmTotal },
        });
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
