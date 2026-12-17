import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UsuarioSesion } from '../common/decoradores';
import { FinalizarTurnoDto, ReporteDto, SumarKmDto } from './chofer.dto';

const conBus = { bus: { select: { id: true, codigo: true, linea: true, kmTotal: true } } };

@Injectable()
export class ChoferService {
  constructor(private prisma: PrismaService) {}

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

  async iniciarTurno(u: UsuarioSesion, busId: number) {
    const bus = await this.prisma.bus.findFirst({ where: { id: busId, empresaId: u.empresaId, activo: true } });
    if (!bus) throw new BadRequestException('Ese bus no está disponible');
    return this.prisma.$transaction(async (tx) => {
      // Un chofer solo puede tener un turno abierto
      await tx.turno.updateMany({ where: { choferId: u.id, fin: null }, data: { fin: new Date() } });
      return tx.turno.create({
        data: { choferId: u.id, busId, odometroInicio: bus.kmTotal },
        include: conBus,
      });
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
      kmDiferencia = Number((kmReal - turno.kmRecorridos).toFixed(2));
      if (dto.odometroFin >= bus.kmTotal) {
        nuevoKmTotal = dto.odometroFin;
      }
    }

    return this.prisma.$transaction(async (tx) => {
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
  }

  async reportar(u: UsuarioSesion, dto: ReporteDto) {
    const turno = await this.turnoAbierto(u);
    const bus = await this.prisma.bus.findUniqueOrThrow({ where: { id: turno.busId } });
    return this.prisma.reporte.create({
      data: { busId: bus.id, choferId: u.id, turnoId: turno.id, sintoma: dto.sintoma, kmBus: bus.kmTotal },
    });
  }
}
