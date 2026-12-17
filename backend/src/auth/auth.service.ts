import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { UsuarioSesion } from '../common/decoradores';
import { PrismaService } from '../prisma/prisma.service';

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
