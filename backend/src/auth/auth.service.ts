import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Empresa, Usuario } from '@prisma/client';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { UsuarioSesion } from '../common/decoradores';
import { PrismaService } from '../prisma/prisma.service';
import { RegistroDto } from './auth.dto';

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private jwt: JwtService) {}

  async login(email: string, password: string) {
    const usuario = await this.prisma.usuario.findUnique({
      where: { email: email.toLowerCase().trim() },
      include: { empresa: true },
    });
    if (!usuario || !usuario.activo || !(await bcrypt.compare(password, usuario.passwordHash))) {
      throw new UnauthorizedException('Correo o contraseña incorrectos');
    }
    return this.sesionDe(usuario);
  }

  /** Crea la cuenta de un propietario nuevo. El pago todavía no se cobra: el plan queda pendiente de pago. */
  async registro(dto: RegistroDto) {
    const email = dto.email.toLowerCase().trim();
    if (await this.prisma.usuario.findUnique({ where: { email } })) {
      throw new ConflictException('Ya existe una cuenta con ese correo. Inicie sesión.');
    }
    const passwordHash = await AuthService.hash(dto.password);
    const usuario = await this.prisma.$transaction(async (tx) => {
      const empresa = await tx.empresa.create({
        data: { nombre: dto.empresa.trim(), busesPlan: dto.buses, planEstado: 'PENDIENTE_PAGO' },
      });
      return tx.usuario.create({
        data: { nombre: dto.nombre.trim(), email, passwordHash, rol: 'ADMIN', empresaId: empresa.id },
        include: { empresa: true },
      });
    });
    return this.sesionDe(usuario);
  }

  private async sesionDe(usuario: Usuario & { empresa: Empresa }) {
    const sesion: UsuarioSesion = {
      id: usuario.id,
      empresaId: usuario.empresaId,
      rol: usuario.rol,
      nombre: usuario.nombre,
    };
    return {
      token: await this.jwt.signAsync(sesion),
      usuario: { ...sesion, email: usuario.email, empresa: usuario.empresa.nombre },
    };
  }

  static hash(password: string) {
    return bcrypt.hash(password, 10);
  }
}
