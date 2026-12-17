import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UsuarioSesion } from '../common/decoradores';
import { ReporteDto, SumarKmDto } from './chofer.dto';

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
      return tx.turno.create({ data: { choferId: u.id, busId }, include: conBus });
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

  async finalizarTurno(u: UsuarioSesion, turnoId: number) {
    await this.turnoAbierto(u, turnoId);
    return this.prisma.turno.update({ where: { id: turnoId }, data: { fin: new Date() } });
  }

  async reportar(u: UsuarioSesion, dto: ReporteDto) {
    const turno = await this.turnoAbierto(u);
    const bus = await this.prisma.bus.findUniqueOrThrow({ where: { id: turno.busId } });
    return this.prisma.reporte.create({
      data: { busId: bus.id, choferId: u.id, turnoId: turno.id, sintoma: dto.sintoma, kmBus: bus.kmTotal },
    });
  }
}
